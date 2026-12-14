import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { buildStarterPipelineGraph, INITIAL_PIPELINE } from './src/data/initialPipeline.ts';
import { ManifoldRepository } from './src/db/repository.ts';
import {
  clearSessionCookie,
  createAuthMiddleware,
  createAuthRateLimiter,
  encryptSecret,
  hashPassword,
  requirePermission,
  setSessionCookie,
  signSessionToken,
  timingSafeEqualText,
  verifyPassword,
  type AuthedRequest,
} from './src/server/auth.ts';
import {
  dispatchToElasticsearchSink,
  dispatchToKafkaSink,
  dispatchToPostgresSink,
  dispatchToRabbitMqSink,
  testStackConnection,
} from './src/server/connectors.ts';
import {
  buildRealTelemetrySnapshot,
  enrichGraphWithRealState,
  evaluateEventThroughPipeline,
  validatePipelineDag,
} from './src/server/pipelineEngine.ts';
import type { PermissionKey, PipelineGraph, StreamRecord } from './src/types/pipeline.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const repo = new ManifoldRepository();
const requireAuth = createAuthMiddleware((userId) => repo.resolveAuthContext(userId));

const authRateLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 12,
});

function asyncHandler(
  fn: (req: AuthedRequest, res: express.Response, next: express.NextFunction) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    void fn(req as AuthedRequest, res, next).catch(next);
  };
}

async function dispatchRecordToBoundSinks(
  pipelineId: string,
  graph: PipelineGraph,
  record: StreamRecord,
  targetSinkNodeIds: string[]
) {
  if (targetSinkNodeIds.length === 0) return;

  const targetSet = new Set(targetSinkNodeIds);
  const sinkNodes = graph.nodes.filter((n) => targetSet.has(n.id) && n.config.connectionId);

  const tasks = sinkNodes.map(async (sinkNode) => {
    const conn = await repo.getConnectionWithSecret(sinkNode.config.connectionId!);
    if (!conn || conn.healthStatus !== 'CONNECTED') return;

    let outcome:
      | Awaited<ReturnType<typeof dispatchToPostgresSink>>
      | null = null;
    let component = 'SinkDispatcher';

    if (sinkNode.kind === 'postgres-upsert') {
      component = 'PostgreSQLSink';
      const table = sinkNode.config.topicOrTable || sinkNode.subtitle || 'public.orders_summary';
      outcome = await dispatchToPostgresSink(conn, record, table);
    } else if (sinkNode.kind === 'elasticsearch-bulk') {
      component = 'ElasticsearchSink';
      const indexName =
        sinkNode.config.indexTemplate ||
        sinkNode.config.topicOrTable ||
        sinkNode.subtitle ||
        'order-analytics-v2';
      outcome = await dispatchToElasticsearchSink(conn, record, indexName);
    } else if (sinkNode.kind === 'kafka-producer') {
      component = 'KafkaProducer';
      const topic = sinkNode.config.topicOrTable || sinkNode.subtitle || 'orders.enriched.out';
      outcome = await dispatchToKafkaSink(conn, record, topic);
    } else if (sinkNode.kind === 'rabbitmq-publish') {
      component = 'RabbitMQPublish';
      const queue = sinkNode.config.topicOrTable || sinkNode.subtitle || 'notifications.dispatch';
      outcome = await dispatchToRabbitMqSink(conn, record, queue);
    }

    if (outcome?.attempted) {
      await repo.appendLog(pipelineId, {
        id: `log-sink-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        level: outcome.ok ? 'INFO' : 'ERROR',
        component,
        message: outcome.detail,
      });
    }
  });

  await Promise.all(tasks);
}

// ---- Validation Schemas ----
const bootstrapSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(80),
  password: z.string().min(8).max(128),
  passcode: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const createUserSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(80),
  password: z.string().min(8).max(128),
  roleId: z.number().int().positive(),
});

const updateUserSchema = z.object({
  roleId: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
  displayName: z.string().min(2).max(80).optional(),
});

const roleSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().min(2).max(240),
  permissions: z.array(z.string()).min(1),
});

const connectionSchema = z.object({
  id: z.string().min(2).max(80).optional(),
  name: z.string().min(2).max(100),
  technology: z.enum(['kafka', 'rabbitmq', 'spark', 'elasticsearch', 'postgresql']),
  environment: z.string().min(2).max(40),
  host: z.string().min(1).max(253),
  port: z.number().int().min(1).max(65535),
  protocol: z.string().min(2).max(32),
  databaseOrTopic: z.string().min(1).max(160),
  authMethod: z.string().min(1).max(40),
  username: z.string().max(120).default(''),
  secret: z.string().max(512).optional(),
  tlsEnabled: z.boolean().default(true),
});

const ingestSchema = z.object({
  order_id: z.string().optional(),
  customer_id: z.string().optional(),
  total_amount: z.union([z.number(), z.string()]).optional(),
  currency: z.string().optional(),
  status: z.string().optional(),
  source: z.string().optional(),
  sourceNodeId: z.string().optional(),
});

const createPipelineSchema = z.object({
  name: z.string().min(2).max(100),
  environment: z.string().min(2).max(40),
  cluster: z.string().min(2).max(80),
  template: z.enum(['blank', 'ecom-flow', 'fraud-scoring', 'cdc-sync']).default('blank'),
});

// ---- Health & System Routes ----
app.get('/api/health', async (_req, res, next) => {
  try {
    const dbStatus = await repo.checkPostgresEngine();
    res.json({ ok: true, dbStatus });
  } catch (err) {
    next(err);
  }
});

app.get('/api/system/db-status', requireAuth, asyncHandler(async (_req, res) => {
  const dbStatus = await repo.checkPostgresEngine();
  res.json(dbStatus);
}));

// ---- Auth Routes ----
function getBootstrapPasscode(): string {
  let raw = (process.env.ADMIN_BOOTSTRAP_PASSCODE ?? '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) ||
    (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2)
  ) {
    raw = raw.slice(1, -1).trim();
  }
  if (
    !raw ||
    raw === 'MY_ADMIN_BOOTSTRAP_PASSCODE' ||
    raw === 'CHANGE_ME' ||
    raw === 'OPTIONAL'
  ) {
    return '';
  }
  return raw;
}

app.get('/api/auth/status', async (_req, res, next) => {
  try {
    const userCount = await repo.getUserCount();
    res.json({
      needsBootstrap: userCount === 0,
      requiresPasscode: Boolean(getBootstrapPasscode()),
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/bootstrap', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid admin setup input.', details: parsed.error.flatten() });
      return;
    }

    const userCount = await repo.getUserCount();
    if (userCount > 0) {
      res.status(409).json({
        error: 'Platform admin is already initialized. Please sign in.',
        needsBootstrap: false,
      });
      return;
    }

    const configuredPasscode = getBootstrapPasscode();
    const submittedPasscode = (parsed.data.passcode ?? '').trim();
    if (configuredPasscode && !timingSafeEqualText(submittedPasscode, configuredPasscode)) {
      res.status(401).json({
        error:
          'Invalid Admin Bootstrap Passcode. Enter the exact value of ADMIN_BOOTSTRAP_PASSCODE configured in your server Secrets (or unset it in Secrets to register without a passcode).',
        requiresPasscode: true,
      });
      return;
    }

    let allRoles = await repo.listRoles();
    if (allRoles.length === 0) {
      await repo.checkPostgresEngine();
      allRoles = await repo.listRoles();
    }
    const superAdminRole =
      allRoles.find((r) => r.name === 'Super Admin') ??
      allRoles[0] ??
      (await repo.createRole({
        name: 'Super Admin',
        description: 'Full platform control.',
        permissions: [
          'pipelines:read',
          'pipelines:edit',
          'pipelines:execute',
          'pipelines:deploy',
          'connections:read',
          'connections:manage',
          'connections:test',
          'dlq:read',
          'dlq:replay',
          'users:read',
          'users:manage',
          'roles:read',
          'roles:manage',
          'audit:read',
        ],
      }));

    const created = await repo.createUser({
      email: parsed.data.email,
      displayName: parsed.data.displayName,
      passwordHash: hashPassword(parsed.data.password),
      roleId: superAdminRole.id,
    });

    await repo.touchUserLogin(created.id);
    await repo.recordAudit({
      actorEmail: created.email,
      actorRole: created.roleName,
      action: 'ADMIN_BOOTSTRAPPED',
      resourceType: 'user',
      resourceId: String(created.id),
      details: 'Initialized primary Super Admin account.',
    });

    const token = signSessionToken(created);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: created });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const stored = await repo.findUserByEmail(parsed.data.email);
    if (!stored || !stored.isActive || !verifyPassword(parsed.data.password, stored.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await repo.touchUserLogin(stored.id);
    const ctx = await repo.resolveAuthContext(stored.id);
    if (!ctx) {
      res.status(401).json({ error: 'Account role unavailable or disabled.' });
      return;
    }

    await repo.recordAudit({
      actorEmail: ctx.email,
      actorRole: ctx.roleName,
      action: 'USER_LOGIN',
      resourceType: 'session',
      resourceId: String(ctx.userId),
      details: 'Signed in with scrypt-verified credentials.',
    });

    const token = signSessionToken({
      id: ctx.userId,
      email: ctx.email,
      displayName: ctx.displayName,
      roleId: ctx.roleId,
    });

    setSessionCookie(req, res, token);
    res.json({
      token,
      user: {
        id: ctx.userId,
        email: ctx.email,
        displayName: ctx.displayName,
        roleId: ctx.roleId,
        roleName: ctx.roleName,
        permissions: ctx.permissions,
        isActive: true,
        lastLoginAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  res.json({
    user: {
      id: req.auth!.userId,
      email: req.auth!.email,
      displayName: req.auth!.displayName,
      roleId: req.auth!.roleId,
      roleName: req.auth!.roleName,
      permissions: req.auth!.permissions,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
    },
  });
});

// ---- Users, Roles & Granular RBAC ----
app.get('/api/users', requireAuth, requirePermission('users:read'), asyncHandler(async (_req, res) => {
  const list = await repo.listUsers();
  res.json({ users: list });
}));

app.post('/api/users', requireAuth, requirePermission('users:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user payload.', details: parsed.error.flatten() });
    return;
  }

  const existing = await repo.findUserByEmail(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'A user with that email already exists.' });
    return;
  }

  const created = await repo.createUser({
    email: parsed.data.email,
    displayName: parsed.data.displayName,
    passwordHash: hashPassword(parsed.data.password),
    roleId: parsed.data.roleId,
  });

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'USER_CREATED',
    resourceType: 'user',
    resourceId: String(created.id),
    details: `Created user ${created.email} with role ${created.roleName}.`,
  });

  res.status(201).json({ user: created });
}));

app.patch('/api/users/:id', requireAuth, requirePermission('users:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const userId = Number(req.params.id);
  const parsed = updateUserSchema.safeParse(req.body);
  if (!Number.isInteger(userId) || !parsed.success) {
    res.status(400).json({ error: 'Invalid user update request.' });
    return;
  }
  const updated = await repo.updateUser(userId, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'USER_UPDATED',
    resourceType: 'user',
    resourceId: String(userId),
    details: `Updated user ${updated.email} (role=${updated.roleName}, active=${updated.isActive}).`,
  });

  res.json({ user: updated });
}));

app.get('/api/roles', requireAuth, requirePermission('roles:read'), asyncHandler(async (_req, res) => {
  const list = await repo.listRoles();
  res.json({ roles: list });
}));

app.post('/api/roles', requireAuth, requirePermission('roles:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role definition.' });
    return;
  }
  const created = await repo.createRole({
    name: parsed.data.name,
    description: parsed.data.description,
    permissions: parsed.data.permissions as PermissionKey[],
  });
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'ROLE_CREATED',
    resourceType: 'role',
    resourceId: String(created.id),
    details: `Created custom role "${created.name}" (${created.permissions.length} permissions).`,
  });
  res.status(201).json({ role: created });
}));

app.patch('/api/roles/:id', requireAuth, requirePermission('roles:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const roleId = Number(req.params.id);
  const body = z
    .object({
      permissions: z.array(z.string()),
      description: z.string().optional(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(roleId) || !body.success) {
    res.status(400).json({ error: 'Invalid role permissions update.' });
    return;
  }
  const updated = await repo.updateRolePermissions(
    roleId,
    body.data.permissions as PermissionKey[],
    body.data.description
  );
  if (!updated) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'ROLE_PERMISSIONS_UPDATED',
    resourceType: 'role',
    resourceId: String(roleId),
    details: `Updated permissions for role "${updated.name}" (${updated.permissions.length} granted).`,
  });
  res.json({ role: updated });
}));

app.get('/api/audit', requireAuth, requirePermission('audit:read'), asyncHandler(async (_req, res) => {
  const events = await repo.listAuditEvents(80);
  res.json({ events });
}));

// ---- Stack Connection Management (Kafka, RabbitMQ, Spark, Elasticsearch, PostgreSQL) ----
app.get('/api/connections', requireAuth, requirePermission('connections:read'), asyncHandler(async (_req, res) => {
  const list = await repo.listConnections();
  res.json({ connections: list });
}));

app.post('/api/connections', requireAuth, requirePermission('connections:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const parsed = connectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid connection settings.', details: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  const id = data.id || `conn-${data.technology}-${Date.now().toString(36)}`;
  const secretCiphertext = data.secret ? encryptSecret(data.secret) : undefined;

  const saved = await repo.upsertConnection(
    {
      id,
      name: data.name,
      technology: data.technology,
      environment: data.environment,
      host: data.host.trim(),
      port: data.port,
      protocol: data.protocol,
      databaseOrTopic: data.databaseOrTopic,
      authMethod: data.authMethod,
      username: data.username,
      tlsEnabled: data.tlsEnabled,
      healthStatus: 'UNCONFIGURED',
    },
    secretCiphertext
  );

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'CONNECTION_SAVED',
    resourceType: 'connection',
    resourceId: saved.id,
    details: `Saved ${saved.technology.toUpperCase()} connection "${saved.name}" (${saved.host}:${saved.port}).`,
  });

  res.status(201).json({ connection: saved });
}));

app.post('/api/connections/:id/test', requireAuth, requirePermission('connections:test'), asyncHandler(async (req: AuthedRequest, res) => {
  const connId = String(req.params.id);
  const conn = await repo.getConnectionWithSecret(connId);
  if (!conn) {
    res.status(404).json({ error: 'Connection not found.' });
    return;
  }

  const probe = await testStackConnection(conn);
  const updated = await repo.updateConnectionProbeResult(conn.id, {
    healthStatus: probe.healthStatus,
    lastLatencyMs: probe.latencyMs,
    lastError: probe.healthStatus === 'CONNECTED' ? null : probe.detail,
  });

  await repo.appendLog(INITIAL_PIPELINE.id, {
    id: `log-probe-${Date.now()}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level: probe.healthStatus === 'CONNECTED' ? 'INFO' : 'WARN',
    component: conn.technology.toUpperCase(),
    message: `Connection probe "${conn.name}" -> ${probe.healthStatus}: ${probe.detail}`,
  });

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'CONNECTION_TESTED',
    resourceType: 'connection',
    resourceId: conn.id,
    details: `${conn.name}: ${probe.healthStatus} (${probe.detail})`,
  });

  res.json({ connection: updated, probe });
}));

app.delete('/api/connections/:id', requireAuth, requirePermission('connections:manage'), asyncHandler(async (req: AuthedRequest, res) => {
  const connId = String(req.params.id);
  const ok = await repo.deleteConnection(connId);
  if (!ok) {
    res.status(404).json({ error: 'Connection not found.' });
    return;
  }
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'CONNECTION_DELETED',
    resourceType: 'connection',
    resourceId: connId,
    details: `Deleted stack connection ${connId}.`,
  });
  res.json({ ok: true });
}));

// ---- Pipeline Directory, DAG, Execution, Ingestion & Telemetry ----
app.get('/api/pipelines', requireAuth, requirePermission('pipelines:read'), asyncHandler(async (_req, res) => {
  const list = await repo.listPipelines();
  res.json({ pipelines: list });
}));

app.post('/api/pipelines', requireAuth, requirePermission('pipelines:edit'), asyncHandler(async (req: AuthedRequest, res) => {
  const parsed = createPipelineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid pipeline configuration.', details: parsed.error.flatten() });
    return;
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  const id = `${slug || 'pipeline'}-${Date.now().toString(36).slice(-4)}`;

  const draftGraph = buildStarterPipelineGraph({
    id,
    name: parsed.data.name.trim(),
    environment: parsed.data.environment.trim(),
    cluster: parsed.data.cluster.trim(),
    template: parsed.data.template,
  });

  const savedRaw = await repo.savePipeline(draftGraph, req.auth!.email);
  await repo.appendLog(savedRaw.id, {
    id: `log-create-${Date.now()}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level: 'INFO',
    component: 'ManifoldPlatform',
    message: `Created pipeline "${savedRaw.name}" (${savedRaw.environment}) by ${req.auth!.email}.`,
  });
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'PIPELINE_CREATED',
    resourceType: 'pipeline',
    resourceId: savedRaw.id,
    details: `Created pipeline "${savedRaw.name}" in ${savedRaw.environment} using template "${parsed.data.template}".`,
  });

  const pipelinesList = await repo.listPipelines();
  const createdSummary = pipelinesList.find((p) => p.id === savedRaw.id);
  res.status(201).json({ pipeline: createdSummary, graph: savedRaw });
}));

app.delete('/api/pipelines/:id', requireAuth, requirePermission('pipelines:edit'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const all = await repo.listPipelines();
  if (all.length <= 1) {
    res.status(400).json({ error: 'Cannot delete the only remaining pipeline in the workspace.' });
    return;
  }
  const ok = await repo.deletePipeline(pipelineId);
  if (!ok) {
    res.status(404).json({ error: 'Pipeline not found.' });
    return;
  }
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'PIPELINE_DELETED',
    resourceType: 'pipeline',
    resourceId: pipelineId,
    details: `Deleted pipeline ${pipelineId}.`,
  });
  res.json({ ok: true });
}));

app.get('/api/pipelines/:id', requireAuth, requirePermission('pipelines:read'), asyncHandler(async (req, res) => {
  const pipelineId = String(req.params.id);
  const rawGraph = await repo.findPipeline(pipelineId);
  if (!rawGraph) {
    res.status(404).json({ error: 'Pipeline not found.' });
    return;
  }
  const [records, logs, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listLogs(pipelineId, 50),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);
  const graph = enrichGraphWithRealState(rawGraph, records, dlq, connections);
  const telemetry = buildRealTelemetrySnapshot(records, dlq, connections);
  res.json({ graph, records, logs, dlqMessages: dlq, telemetry });
}));

app.put('/api/pipelines/:id', requireAuth, requirePermission('pipelines:edit'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const graph = req.body?.graph as PipelineGraph | undefined;
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    res.status(400).json({ error: 'Valid pipeline graph payload is required.' });
    return;
  }

  // Server-side typed wire & acyclic DAG enforcement
  const wireReport = validatePipelineDag(graph);
  if (wireReport.errors.length > 0) {
    res.status(422).json({
      error: `DAG validation rejected save: ${wireReport.errors[0]}`,
      validation: wireReport,
    });
    return;
  }

  const savedRaw = await repo.savePipeline({ ...graph, id: pipelineId }, req.auth!.email);
  const [records, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);
  const saved = enrichGraphWithRealState(savedRaw, records, dlq, connections);

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'PIPELINE_UPDATED',
    resourceType: 'pipeline',
    resourceId: pipelineId,
    details: `Saved DAG (${saved.nodes.length} nodes, ${saved.edges.length} typed wires).`,
  });
  res.json({ graph: saved });
}));

app.post('/api/pipelines/:id/state', requireAuth, requirePermission('pipelines:execute'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const parsed = z.object({ state: z.enum(['RUNNING', 'PAUSED']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid execution state.' });
    return;
  }
  const current = await repo.getPipeline(pipelineId);
  const updatedRaw = await repo.savePipeline({ ...current, state: parsed.data.state }, req.auth!.email);
  await repo.appendLog(pipelineId, {
    id: `log-state-${Date.now()}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level: 'INFO',
    component: 'PipelineController',
    message: `Pipeline state changed to ${parsed.data.state} by ${req.auth!.email}`,
  });
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: `PIPELINE_${parsed.data.state}`,
    resourceType: 'pipeline',
    resourceId: pipelineId,
    details: `Transitioned pipeline execution to ${parsed.data.state}.`,
  });
  const [records, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);
  const updated = enrichGraphWithRealState(updatedRaw, records, dlq, connections);
  res.json({ graph: updated });
}));

app.post('/api/pipelines/:id/dry-run', requireAuth, requirePermission('pipelines:execute'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const graph = (req.body?.graph as PipelineGraph | undefined) ?? (await repo.getPipeline(pipelineId));
  const report = validatePipelineDag(graph);

  await repo.appendLog(pipelineId, {
    id: `log-dry-${Date.now()}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level: report.errors.length > 0 ? 'ERROR' : report.warnings.length > 0 ? 'WARN' : 'INFO',
    component: 'DAGValidator',
    message: report.passed
      ? `Dry run passed (${report.checkedNodes} nodes, ${report.checkedEdges} typed wires).`
      : `Dry run found ${report.errors.length} error(s), ${report.warnings.length} warning(s).`,
  });

  res.json({ report });
}));

app.post('/api/pipelines/:id/deploy', requireAuth, requirePermission('pipelines:deploy'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const graph = await repo.getPipeline(pipelineId);
  const validation = validatePipelineDag(graph);
  if (validation.errors.length > 0) {
    res.status(422).json({
      error: `Deployment blocked by DAG validation: ${validation.errors[0]}`,
      validation,
    });
    return;
  }

  const deploymentId = `dep-${Date.now().toString(36)}`;
  await repo.appendLog(pipelineId, {
    id: `log-dep-${Date.now()}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level: 'INFO',
    component: 'ClusterDeployer',
    message: `Deployed ${graph.version} (${deploymentId}) to ${graph.cluster}.`,
  });
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'PIPELINE_DEPLOYED',
    resourceType: 'pipeline',
    resourceId: pipelineId,
    details: `Deployed ${graph.version} to ${graph.cluster} (${deploymentId}).`,
  });

  res.json({
    deploymentId,
    cluster: graph.cluster,
    version: graph.version,
    timestamp: new Date().toISOString(),
  });
}));

app.post('/api/pipelines/:id/ingest', requireAuth, requirePermission('pipelines:execute'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const parsed = ingestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event payload.' });
    return;
  }

  const graph = await repo.getPipeline(pipelineId);
  if (graph.state !== 'RUNNING') {
    res.status(409).json({
      error: `Pipeline is currently ${graph.state}. Click "Run flow" before ingesting events.`,
    });
    return;
  }

  const result = evaluateEventThroughPipeline(parsed.data, graph);

  let savedRecord = null;
  let savedDlq = null;

  if (result.validRecord) {
    savedRecord = await repo.insertStreamRecord(pipelineId, result.validRecord);
  }
  if (result.dlqMessage) {
    savedDlq = await repo.insertDlqMessage(pipelineId, result.dlqMessage);
  }
  for (const log of result.logs) {
    await repo.appendLog(pipelineId, log);
  }
  if (savedRecord) {
    await dispatchRecordToBoundSinks(pipelineId, graph, savedRecord, result.targetSinkNodeIds);
  }

  const [records, logs, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listLogs(pipelineId, 50),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);

  res.status(201).json({
    outcome: savedRecord ? 'ACCEPTED' : 'QUARANTINED',
    record: savedRecord,
    dlqMessage: savedDlq,
    graph: enrichGraphWithRealState(graph, records, dlq, connections),
    records,
    logs,
    dlqMessages: dlq,
    telemetry: buildRealTelemetrySnapshot(records, dlq, connections),
  });
}));

app.post('/api/pipelines/:id/dlq/:msgId/replay', requireAuth, requirePermission('dlq:replay'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const msgId = String(req.params.msgId);
  const removed = await repo.markDlqReplayedOrDelete(msgId);
  if (!removed) {
    res.status(404).json({ error: 'DLQ message not found.' });
    return;
  }

  const now = new Date();
  const ts = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 8)}`;
  const rawOrderId = String(removed.payload.order_id ?? `ORD-REPLAY-${Date.now().toString().slice(-4)}`);
  const rawCustId = String(removed.payload.customer_id ?? 'CUST-000');
  const rawAmt = Math.abs(Number(removed.payload.total_amount ?? 0)) || 1.0;

  const replayedRecord = await repo.insertStreamRecord(pipelineId, {
    order_id: rawOrderId,
    customer_id: rawCustId,
    total_amount: Number(rawAmt.toFixed(2)),
    currency: String(removed.payload.currency ?? 'USD'),
    status: 'SUCCESS',
    timestamp: ts,
    source: `replayed:${removed.sourceTopic}`,
  });

  const graph = await repo.getPipeline(pipelineId);
  const replayEval = evaluateEventThroughPipeline(
    {
      order_id: rawOrderId,
      customer_id: rawCustId,
      total_amount: rawAmt,
      currency: String(removed.payload.currency ?? 'USD'),
      status: 'SUCCESS',
      source: removed.sourceTopic,
    },
    graph
  );
  await dispatchRecordToBoundSinks(
    pipelineId,
    graph,
    replayedRecord,
    replayEval.targetSinkNodeIds
  );

  await repo.appendLog(pipelineId, {
    id: `log-replay-${Date.now()}`,
    timestamp: now.toTimeString().slice(0, 8),
    level: 'INFO',
    component: 'DLQManager',
    message: `Operator ${req.auth!.email} replayed ${msgId} (${rawOrderId}) back into Stream Router.`,
  });

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'DLQ_MESSAGE_REPLAYED',
    resourceType: 'dlq',
    resourceId: msgId,
    details: `Replayed ${rawOrderId} from ${removed.sourceTopic}.`,
  });

  const [records, logs, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listLogs(pipelineId, 50),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);

  res.json({
    replayedRecord,
    graph: enrichGraphWithRealState(graph, records, dlq, connections),
    records,
    logs,
    dlqMessages: dlq,
    telemetry: buildRealTelemetrySnapshot(records, dlq, connections),
  });
}));

app.delete('/api/pipelines/:id/dlq/:msgId', requireAuth, requirePermission('dlq:replay'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const msgId = String(req.params.msgId);
  const removed = await repo.markDlqReplayedOrDelete(msgId);
  if (!removed) {
    res.status(404).json({ error: 'DLQ message not found.' });
    return;
  }

  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'DLQ_MESSAGE_DISCARDED',
    resourceType: 'dlq',
    resourceId: msgId,
    details: `Discarded quarantined message ${msgId}.`,
  });

  const [graph, records, dlq, connections] = await Promise.all([
    repo.getPipeline(pipelineId),
    repo.listStreamRecords(pipelineId, 40),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);
  res.json({
    graph: enrichGraphWithRealState(graph, records, dlq, connections),
    dlqMessages: dlq,
    telemetry: buildRealTelemetrySnapshot(records, dlq, connections),
  });
}));

app.post('/api/pipelines/:id/reset', requireAuth, requirePermission('pipelines:edit'), asyncHandler(async (req: AuthedRequest, res) => {
  const pipelineId = String(req.params.id);
  const resetRaw = await repo.savePipeline({ ...INITIAL_PIPELINE, id: pipelineId }, req.auth!.email);
  await repo.recordAudit({
    actorEmail: req.auth!.email,
    actorRole: req.auth!.roleName,
    action: 'PIPELINE_RESET',
    resourceType: 'pipeline',
    resourceId: pipelineId,
    details: 'Reset pipeline DAG to default production topology.',
  });
  const [records, dlq, connections] = await Promise.all([
    repo.listStreamRecords(pipelineId, 40),
    repo.listDlqMessages(pipelineId),
    repo.listConnections(),
  ]);
  res.json({ graph: enrichGraphWithRealState(resetRaw, records, dlq, connections) });
}));

app.all('/api/{*splat}', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const errObj = err as {
      message?: string;
      code?: string;
      detail?: string;
      cause?: { message?: string; code?: string; detail?: string };
    };
    const rootMessage =
      errObj?.cause?.message || errObj?.message || 'Internal server error.';
    const detail = errObj?.cause?.detail || errObj?.detail || '';
    const code = errObj?.cause?.code || errObj?.code || '';
    console.error('Unhandled API error:', {
      message: rootMessage,
      code,
      detail,
    });
    if (!res.headersSent) {
      const safeMessage = rootMessage.startsWith('Failed query:')
        ? 'Database operation failed.'
        : rootMessage;
      res.status(500).json({
        error: detail ? `${safeMessage} (${detail})` : safeMessage,
      });
    }
  }
);

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  const dbStatus = await repo.checkPostgresEngine();
  console.log(
    `Manifold database engine: ${dbStatus.engine} (${dbStatus.connected ? 'connected' : 'fallback'}${dbStatus.error ? ` - ${dbStatus.error}` : ''})`
  );

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Manifold Streaming Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Manifold server:', err);
  process.exit(1);
});
