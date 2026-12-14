import fs from 'node:fs';
import path from 'node:path';
import { desc, eq, sql } from 'drizzle-orm';
import { INITIAL_PIPELINE, STARTER_PIPELINES } from '../data/initialPipeline.ts';
import type {
  AuditEvent,
  AuthUser,
  DatabaseEngineStatus,
  DlqMessage,
  ExecutionLogEntry,
  PermissionKey,
  PipelineGraph,
  PipelineSummary,
  RoleDefinition,
  StackConnection,
  StreamRecord,
} from '../types/pipeline.ts';
import { getDrizzleDb, getPgPool, isPostgresConfigured } from '../db/index.ts';
import {
  auditEvents,
  dlqMessages,
  executionLogs,
  pipelines,
  roles,
  stackConnections,
  streamRecords,
  users,
} from '../db/schema.ts';
import type { AuthenticatedContext } from '../server/auth.ts';

interface StoredUserRow {
  id: number;
  email: string;
  displayName: string;
  passwordHash: string;
  roleId: number;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface StoredConnectionRow extends StackConnection {
  secretCiphertext: string;
}

interface StoredStreamRecord extends StreamRecord {
  pipelineId: string;
}

interface FallbackState {
  nextUserId: number;
  nextRoleId: number;
  nextRecordId: number;
  nextAuditId: number;
  roles: RoleDefinition[];
  users: StoredUserRow[];
  pipelines: PipelineGraph[];
  connections: StoredConnectionRow[];
  streamRecords: StoredStreamRecord[];
  dlqMessages: DlqMessage[];
  executionLogs: ExecutionLogEntry[];
  auditEvents: AuditEvent[];
}

const DEFAULT_ROLES: Omit<RoleDefinition, 'id'>[] = [
  {
    name: 'Super Admin',
    description: 'Full platform control including RBAC, user provisioning, stack connections, and cluster deployments.',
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
    isSystem: true,
  },
  {
    name: 'Pipeline Architect',
    description: 'Design streaming DAGs, edit SQL/Window transforms, validate schemas, and test stack connections.',
    permissions: [
      'pipelines:read',
      'pipelines:edit',
      'pipelines:execute',
      'connections:read',
      'connections:test',
      'dlq:read',
      'audit:read',
    ],
    isSystem: true,
  },
  {
    name: 'Stream Operator',
    description: 'Run/pause active flows, ingest test batches, replay quarantined DLQ messages, and monitor telemetry.',
    permissions: [
      'pipelines:read',
      'pipelines:execute',
      'connections:read',
      'connections:test',
      'dlq:read',
      'dlq:replay',
    ],
    isSystem: true,
  },
  {
    name: 'Security Auditor',
    description: 'Read-only access to pipelines, connections, RBAC matrix, and security audit trail.',
    permissions: [
      'pipelines:read',
      'connections:read',
      'dlq:read',
      'users:read',
      'roles:read',
      'audit:read',
    ],
    isSystem: true,
  },
];

const INITIAL_CONNECTIONS: StoredConnectionRow[] = [
  {
    id: 'conn-kafka-prod',
    name: 'Prod Kafka Brokers',
    technology: 'kafka',
    environment: 'Production',
    host: 'kafka-prod.internal',
    port: 9092,
    protocol: 'SASL_SSL',
    databaseOrTopic: 'orders.ecom.prod',
    authMethod: 'SCRAM-SHA-512',
    username: 'manifold-consumer',
    hasSecret: false,
    secretCiphertext: '',
    tlsEnabled: true,
    healthStatus: 'UNCONFIGURED',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastError: 'Awaiting live broker endpoint configuration & probe.',
  },
  {
    id: 'conn-rabbitmq-prod',
    name: 'Partner RabbitMQ Cluster',
    technology: 'rabbitmq',
    environment: 'Production',
    host: 'rmq-east.internal',
    port: 5672,
    protocol: 'AMQPS',
    databaseOrTopic: 'partner_order_events',
    authMethod: 'AMQP_PLAIN',
    username: 'partner-ingest',
    hasSecret: false,
    secretCiphertext: '',
    tlsEnabled: true,
    healthStatus: 'UNCONFIGURED',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastError: 'Awaiting live AMQP endpoint configuration & probe.',
  },
  {
    id: 'conn-spark-prod',
    name: 'K8s Spark Structured Streaming',
    technology: 'spark',
    environment: 'Production',
    host: 'spark-master.internal',
    port: 6066,
    protocol: 'HTTPS',
    databaseOrTopic: 'k8s-spark-cluster-02',
    authMethod: 'BEARER_TOKEN',
    username: 'spark-submit-sa',
    hasSecret: false,
    secretCiphertext: '',
    tlsEnabled: true,
    healthStatus: 'UNCONFIGURED',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastError: 'Awaiting Spark Master REST endpoint probe.',
  },
  {
    id: 'conn-postgres-prod',
    name: 'Analytics PostgreSQL Sink',
    technology: 'postgresql',
    environment: 'Production',
    host: 'pg-rds-prod.internal',
    port: 5432,
    protocol: 'POSTGRES',
    databaseOrTopic: 'public.orders_summary',
    authMethod: 'SCRAM-SHA-256',
    username: 'manifold_sink',
    hasSecret: false,
    secretCiphertext: '',
    tlsEnabled: true,
    healthStatus: 'UNCONFIGURED',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastError: 'Awaiting PostgreSQL sink credentials & probe.',
  },
  {
    id: 'conn-elastic-prod',
    name: 'Order Analytics Elasticsearch',
    technology: 'elasticsearch',
    environment: 'Production',
    host: 'es-analytics.internal',
    port: 9200,
    protocol: 'HTTPS',
    databaseOrTopic: 'order-analytics-v2',
    authMethod: 'API_KEY',
    username: 'elastic-ingest',
    hasSecret: false,
    secretCiphertext: '',
    tlsEnabled: true,
    healthStatus: 'UNCONFIGURED',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastError: 'Awaiting Elasticsearch REST endpoint probe.',
  },
];

const INITIAL_RECORDS: StoredStreamRecord[] = [
  {
    id: 1,
    pipelineId: INITIAL_PIPELINE.id,
    order_id: 'ORD-9421',
    customer_id: 'CUST-941',
    total_amount: 120.5,
    currency: 'USD',
    status: 'SUCCESS',
    timestamp: '2026-12-13 19:42:01',
    source: 'orders.ecom.prod',
  },
  {
    id: 2,
    pipelineId: INITIAL_PIPELINE.id,
    order_id: 'ORD-9422',
    customer_id: 'CUST-113',
    total_amount: 45.0,
    currency: 'USD',
    status: 'SUCCESS',
    timestamp: '2026-12-13 19:42:02',
    source: 'partner_order_events',
  },
];

const INITIAL_DLQ: DlqMessage[] = [
  {
    id: 'dlq-msg-901',
    timestamp: '2026-12-13 19:42:01',
    sourceTopic: 'partner_order_events',
    errorCode: 'SCHEMA_MISSING_FIELD',
    reason: 'Required field "currency" missing in order_v2_schema (rev 14)',
    payload: {
      order_id: 'ORD-9419',
      customer_id: 'CUST-712',
      total_amount: 149.0,
      status: 'SUCCESS',
      order_timestamp: '2026-12-13T19:41:58Z',
    },
  },
  {
    id: 'dlq-msg-902',
    timestamp: '2026-12-13 19:41:56',
    sourceTopic: 'orders.ecom.prod',
    errorCode: 'TYPE_MISMATCH',
    reason: 'Field "total_amount" expected positive DECIMAL(12,2), received -12.00',
    payload: {
      order_id: 'ORD-9408',
      customer_id: 'CUST-404',
      total_amount: -12.0,
      currency: 'USD',
      status: 'REJECTED',
      order_timestamp: '2026-12-13T19:41:55Z',
    },
  },
];

const INITIAL_LOGS: ExecutionLogEntry[] = [
  {
    id: 'log-init-1',
    timestamp: '19:42:02',
    level: 'INFO',
    component: 'ManifoldPlatform',
    message: 'Initialized E-Commerce Order Flow [PROD] DAG topology and typed port contracts.',
  },
  {
    id: 'log-init-2',
    timestamp: '19:42:01',
    level: 'WARN',
    component: 'SchemaValidator',
    message: '2 persisted quarantine records present in order-dlq-quarantine awaiting operator review.',
  },
];

const DATA_DIR = path.resolve(process.cwd(), '.manifold-data');
const DATA_FILE = path.join(DATA_DIR, 'manifold-db.json');

export class ManifoldRepository {
  private pgReady: boolean | null = null;
  private pgError: string | null = null;
  private fallback: FallbackState;

  constructor() {
    this.fallback = this.loadOrInitFallback();
  }

  private loadOrInitFallback(): FallbackState {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as FallbackState;
        if (parsed && Array.isArray(parsed.roles) && Array.isArray(parsed.pipelines)) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt fallback file and recreate
    }

    const seeded: FallbackState = {
      nextUserId: 1,
      nextRoleId: DEFAULT_ROLES.length + 1,
      nextRecordId: INITIAL_RECORDS.length + 1,
      nextAuditId: 1,
      roles: DEFAULT_ROLES.map((r, idx) => ({ ...r, id: idx + 1 })),
      users: [],
      pipelines: STARTER_PIPELINES,
      connections: INITIAL_CONNECTIONS,
      streamRecords: INITIAL_RECORDS,
      dlqMessages: INITIAL_DLQ,
      executionLogs: INITIAL_LOGS,
      auditEvents: [],
    };
    this.persistFallback(seeded);
    return seeded;
  }

  private persistFallback(state: FallbackState = this.fallback) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist local platform state:', err);
    }
  }

  async checkPostgresEngine(): Promise<DatabaseEngineStatus> {
    const host = process.env.DB_HOST || '';
    const port = Number(process.env.DB_PORT || '5432');
    const database = process.env.DB_NAME || 'manifold_studio';
    const configured = isPostgresConfigured();

    if (!configured) {
      this.pgReady = false;
      this.pgError = 'DB_HOST/DB_NAME/DB_USER not configured in environment.';
      return {
        engine: 'embedded-fallback',
        configured: false,
        connected: false,
        host: host || 'unconfigured',
        port,
        database,
        error: this.pgError,
      };
    }

    const pool = getPgPool();
    const db = getDrizzleDb();
    if (!pool || !db) {
      return {
        engine: 'embedded-fallback',
        configured: false,
        connected: false,
        host,
        port,
        database,
        error: 'PostgreSQL pool not initialized.',
      };
    }

    try {
      await pool.query('SELECT 1');
      // Verify core Drizzle tables exist; auto-initialize idempotently if fresh DB
      const tableCheck = await pool.query(
        `SELECT count(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('manifold_roles', 'manifold_users', 'manifold_pipelines', 'manifold_stack_connections', 'manifold_stream_records', 'manifold_dlq_messages', 'manifold_execution_logs', 'manifold_audit_events')`
      );
      const count = Number(tableCheck.rows[0]?.cnt ?? 0);
      if (count < 8) {
        await this.bootstrapPostgresSchema(pool);
      }

      this.pgReady = true;
      this.pgError = null;
      await this.seedPostgresIfEmpty();
      return {
        engine: 'postgresql',
        configured: true,
        connected: true,
        host,
        port,
        database,
        error: null,
      };
    } catch (err) {
      this.pgReady = false;
      this.pgError = err instanceof Error ? err.message : 'PostgreSQL connection failed.';
      return {
        engine: 'embedded-fallback',
        configured: true,
        connected: false,
        host,
        port,
        database,
        error: this.pgError,
      };
    }
  }

  private async bootstrapPostgresSchema(pool: NonNullable<ReturnType<typeof getPgPool>>) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "manifold_roles" (
        "id" serial PRIMARY KEY NOT NULL,
        "name" text NOT NULL UNIQUE,
        "description" text NOT NULL,
        "permissions" jsonb NOT NULL,
        "is_system" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_users" (
        "id" serial PRIMARY KEY NOT NULL,
        "email" text NOT NULL UNIQUE,
        "display_name" text NOT NULL,
        "password_hash" text NOT NULL,
        "role_id" integer NOT NULL REFERENCES "manifold_roles"("id"),
        "is_active" boolean DEFAULT true NOT NULL,
        "last_login_at" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_pipelines" (
        "id" text PRIMARY KEY NOT NULL,
        "name" text NOT NULL,
        "environment" text NOT NULL,
        "version" text NOT NULL,
        "cluster" text NOT NULL,
        "state" text NOT NULL,
        "graph_json" jsonb NOT NULL,
        "updated_by" text NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_stack_connections" (
        "id" text PRIMARY KEY NOT NULL,
        "name" text NOT NULL,
        "technology" text NOT NULL,
        "environment" text NOT NULL,
        "host" text NOT NULL,
        "port" integer NOT NULL,
        "protocol" text NOT NULL,
        "database_or_topic" text NOT NULL,
        "auth_method" text NOT NULL,
        "username" text DEFAULT '' NOT NULL,
        "secret_ciphertext" text DEFAULT '' NOT NULL,
        "tls_enabled" boolean DEFAULT true NOT NULL,
        "health_status" text DEFAULT 'UNCONFIGURED' NOT NULL,
        "last_latency_ms" integer,
        "last_checked_at" timestamp,
        "last_error" text,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_stream_records" (
        "id" serial PRIMARY KEY NOT NULL,
        "pipeline_id" text NOT NULL,
        "order_id" text NOT NULL,
        "customer_id" text NOT NULL,
        "total_amount" text NOT NULL,
        "currency" text DEFAULT 'USD' NOT NULL,
        "status" text NOT NULL,
        "source_node" text NOT NULL,
        "event_timestamp" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_dlq_messages" (
        "id" text PRIMARY KEY NOT NULL,
        "pipeline_id" text NOT NULL,
        "source_topic" text NOT NULL,
        "error_code" text NOT NULL,
        "reason" text NOT NULL,
        "payload_json" jsonb NOT NULL,
        "replayed" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_execution_logs" (
        "id" text PRIMARY KEY NOT NULL,
        "pipeline_id" text NOT NULL,
        "level" text NOT NULL,
        "component" text NOT NULL,
        "message" text NOT NULL,
        "timestamp_label" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "manifold_audit_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "actor_email" text NOT NULL,
        "actor_role" text NOT NULL,
        "action" text NOT NULL,
        "resource_type" text NOT NULL,
        "resource_id" text NOT NULL,
        "details" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );
    `);
  }

  private async seedPostgresIfEmpty() {
    const db = getDrizzleDb();
    if (!db) return;

    const existingRoles = await db.select().from(roles).limit(1);
    if (existingRoles.length === 0) {
      await db.insert(roles).values(
        DEFAULT_ROLES.map((r) => ({
          name: r.name,
          description: r.description,
          permissions: r.permissions,
          isSystem: r.isSystem,
        }))
      );
    }

    const existingPipelines = await db.select({ id: pipelines.id }).from(pipelines);
    if (existingPipelines.length === 0) {
      await db.insert(pipelines).values(
        STARTER_PIPELINES.map((p) => ({
          id: p.id,
          name: p.name,
          environment: p.environment,
          version: p.version,
          cluster: p.cluster,
          state: p.state,
          graphJson: p as unknown as Record<string, unknown>,
          updatedBy: 'system',
        }))
      );
    } else if (existingPipelines.length === 1 && existingPipelines[0].id === INITIAL_PIPELINE.id) {
      const deletedAudit = await db
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(eq(auditEvents.action, 'PIPELINE_DELETED'))
        .limit(1);
      if (deletedAudit.length === 0) {
        const extraStarters = STARTER_PIPELINES.filter((p) => p.id !== INITIAL_PIPELINE.id);
        if (extraStarters.length > 0) {
          await db
            .insert(pipelines)
            .values(
              extraStarters.map((p) => ({
                id: p.id,
                name: p.name,
                environment: p.environment,
                version: p.version,
                cluster: p.cluster,
                state: p.state,
                graphJson: p as unknown as Record<string, unknown>,
                updatedBy: 'system',
              }))
            )
            .onConflictDoNothing();
        }
      }
    }

    const existingConnections = await db.select().from(stackConnections).limit(1);
    if (existingConnections.length === 0) {
      await db.insert(stackConnections).values(
        INITIAL_CONNECTIONS.map((c) => ({
          id: c.id,
          name: c.name,
          technology: c.technology,
          environment: c.environment,
          host: c.host,
          port: c.port,
          protocol: c.protocol,
          databaseOrTopic: c.databaseOrTopic,
          authMethod: c.authMethod,
          username: c.username,
          secretCiphertext: c.secretCiphertext,
          tlsEnabled: c.tlsEnabled,
          healthStatus: c.healthStatus,
          lastError: c.lastError,
        }))
      );
    }

    const existingDlq = await db.select().from(dlqMessages).limit(1);
    if (existingDlq.length === 0) {
      await db.insert(dlqMessages).values(
        INITIAL_DLQ.map((d) => ({
          id: d.id,
          pipelineId: INITIAL_PIPELINE.id,
          sourceTopic: d.sourceTopic,
          errorCode: d.errorCode,
          reason: d.reason,
          payloadJson: d.payload,
          replayed: false,
        }))
      );
    }

    const existingRecords = await db.select().from(streamRecords).limit(1);
    if (existingRecords.length === 0) {
      await db.insert(streamRecords).values(
        INITIAL_RECORDS.map((r) => ({
          pipelineId: INITIAL_PIPELINE.id,
          orderId: r.order_id,
          customerId: r.customer_id,
          totalAmount: r.total_amount.toFixed(2),
          currency: r.currency ?? 'USD',
          status: r.status,
          sourceNode: r.source ?? 'orders.ecom.prod',
          eventTimestamp: r.timestamp,
        }))
      );
    }

    const existingLogs = await db.select().from(executionLogs).limit(1);
    if (existingLogs.length === 0) {
      await db.insert(executionLogs).values(
        INITIAL_LOGS.map((l) => ({
          id: l.id,
          pipelineId: INITIAL_PIPELINE.id,
          level: l.level,
          component: l.component,
          message: l.message,
          timestampLabel: l.timestamp,
        }))
      );
    }
  }

  private async usePg(): Promise<boolean> {
    if (this.pgReady === null) {
      await this.checkPostgresEngine();
    }
    return this.pgReady === true;
  }

  // ---- Auth & Users ----

  async getUserCount(): Promise<number> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users);
      return Number(rows[0]?.count ?? 0);
    }
    return this.fallback.users.length;
  }

  async findUserByEmail(email: string): Promise<StoredUserRow | null> {
    const normalized = email.trim().toLowerCase();
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
      if (!rows[0]) return null;
      const u = rows[0];
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        passwordHash: u.passwordHash,
        roleId: u.roleId,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
      };
    }
    return this.fallback.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async resolveAuthContext(userId: number): Promise<AuthenticatedContext | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select({
          userId: users.id,
          email: users.email,
          displayName: users.displayName,
          isActive: users.isActive,
          roleId: roles.id,
          roleName: roles.name,
          permissions: roles.permissions,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.id, userId))
        .limit(1);

      const row = rows[0];
      if (!row || !row.isActive) return null;
      return {
        userId: row.userId,
        email: row.email,
        displayName: row.displayName,
        roleId: row.roleId,
        roleName: row.roleName,
        permissions: row.permissions as PermissionKey[],
      };
    }

    const u = this.fallback.users.find((item) => item.id === userId && item.isActive);
    if (!u) return null;
    const role = this.fallback.roles.find((r) => r.id === u.roleId);
    if (!role) return null;
    return {
      userId: u.id,
      email: u.email,
      displayName: u.displayName,
      roleId: role.id,
      roleName: role.name,
      permissions: role.permissions,
    };
  }

  async createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string;
    roleId: number;
  }): Promise<AuthUser> {
    const email = input.email.trim().toLowerCase();
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const inserted = await db
        .insert(users)
        .values({
          email,
          displayName: input.displayName.trim(),
          passwordHash: input.passwordHash,
          roleId: input.roleId,
          isActive: true,
        })
        .returning();
      const row = inserted[0];
      const ctx = await this.resolveAuthContext(row.id);
      return {
        id: row.id,
        email: row.email,
        displayName: row.displayName,
        roleId: row.roleId,
        roleName: ctx?.roleName ?? 'User',
        permissions: ctx?.permissions ?? [],
        isActive: row.isActive,
        lastLoginAt: null,
      };
    }

    const role = this.fallback.roles.find((r) => r.id === input.roleId) ?? this.fallback.roles[0];
    const id = this.fallback.nextUserId++;
    const stored: StoredUserRow = {
      id,
      email,
      displayName: input.displayName.trim(),
      passwordHash: input.passwordHash,
      roleId: role.id,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    this.fallback.users.push(stored);
    this.persistFallback();
    return {
      id: stored.id,
      email: stored.email,
      displayName: stored.displayName,
      roleId: role.id,
      roleName: role.name,
      permissions: role.permissions,
      isActive: stored.isActive,
      lastLoginAt: null,
    };
  }

  async touchUserLogin(userId: number) {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
      return;
    }
    const user = this.fallback.users.find((u) => u.id === userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      this.persistFallback();
    }
  }

  async listUsers(): Promise<AuthUser[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          roleId: users.roleId,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          roleName: roles.name,
          permissions: roles.permissions,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id));
      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.displayName,
        roleId: r.roleId,
        roleName: r.roleName,
        permissions: r.permissions as PermissionKey[],
        isActive: r.isActive,
        lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
      }));
    }

    return this.fallback.users.map((u) => {
      const role = this.fallback.roles.find((r) => r.id === u.roleId);
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        roleId: u.roleId,
        roleName: role?.name ?? 'Unknown',
        permissions: role?.permissions ?? [],
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt,
      };
    });
  }

  async updateUser(
    userId: number,
    patch: { roleId?: number; isActive?: boolean; displayName?: string }
  ): Promise<AuthUser | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db.update(users).set(patch).where(eq(users.id, userId));
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          roleId: users.roleId,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          roleName: roles.name,
          permissions: roles.permissions,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.id, userId))
        .limit(1);
      const r = rows[0];
      if (!r) return null;
      return {
        id: r.id,
        email: r.email,
        displayName: r.displayName,
        roleId: r.roleId,
        roleName: r.roleName,
        permissions: r.permissions as PermissionKey[],
        isActive: r.isActive,
        lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
      };
    }

    const user = this.fallback.users.find((u) => u.id === userId);
    if (!user) return null;
    if (patch.roleId !== undefined) user.roleId = patch.roleId;
    if (patch.isActive !== undefined) user.isActive = patch.isActive;
    if (patch.displayName !== undefined) user.displayName = patch.displayName;
    this.persistFallback();
    const role = this.fallback.roles.find((r) => r.id === user.roleId);
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      roleId: user.roleId,
      roleName: role?.name ?? 'Unknown',
      permissions: role?.permissions ?? [],
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
    };
  }

  // ---- Roles ----

  async listRoles(): Promise<RoleDefinition[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db.select().from(roles);
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions as PermissionKey[],
        isSystem: r.isSystem,
      }));
    }
    return this.fallback.roles;
  }

  async createRole(input: {
    name: string;
    description: string;
    permissions: PermissionKey[];
  }): Promise<RoleDefinition> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const inserted = await db
        .insert(roles)
        .values({
          name: input.name.trim(),
          description: input.description.trim(),
          permissions: input.permissions,
          isSystem: false,
        })
        .returning();
      const r = inserted[0];
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions as PermissionKey[],
        isSystem: r.isSystem,
      };
    }

    const created: RoleDefinition = {
      id: this.fallback.nextRoleId++,
      name: input.name.trim(),
      description: input.description.trim(),
      permissions: input.permissions,
      isSystem: false,
    };
    this.fallback.roles.push(created);
    this.persistFallback();
    return created;
  }

  async updateRolePermissions(
    roleId: number,
    permissions: PermissionKey[],
    description?: string
  ): Promise<RoleDefinition | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const updateSet: { permissions: string[]; description?: string } = { permissions };
      if (description !== undefined) updateSet.description = description;
      const updated = await db
        .update(roles)
        .set(updateSet)
        .where(eq(roles.id, roleId))
        .returning();
      const r = updated[0];
      if (!r) return null;
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions as PermissionKey[],
        isSystem: r.isSystem,
      };
    }

    const role = this.fallback.roles.find((r) => r.id === roleId);
    if (!role) return null;
    role.permissions = permissions;
    if (description !== undefined) role.description = description;
    this.persistFallback();
    return role;
  }

  // ---- Pipelines ----

  async listPipelines(): Promise<PipelineSummary[]> {
    const envRank = (env: string) => {
      const lower = env.toLowerCase();
      if (lower === 'production' || lower === 'prod') return 0;
      if (lower === 'staging' || lower === 'stg') return 1;
      if (lower === 'development' || lower === 'dev') return 2;
      return 3;
    };

    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const [rows, recordCounts, dlqCounts] = await Promise.all([
        db.select().from(pipelines),
        db
          .select({
            pipelineId: streamRecords.pipelineId,
            cnt: sql<number>`count(*)::int`,
          })
          .from(streamRecords)
          .groupBy(streamRecords.pipelineId),
        db
          .select({
            pipelineId: dlqMessages.pipelineId,
            cnt: sql<number>`count(*)::int`,
          })
          .from(dlqMessages)
          .where(eq(dlqMessages.replayed, false))
          .groupBy(dlqMessages.pipelineId),
      ]);

      const recMap = new Map(recordCounts.map((r) => [r.pipelineId, Number(r.cnt)]));
      const dlqMap = new Map(dlqCounts.map((d) => [d.pipelineId, Number(d.cnt)]));

      return rows
        .map((row) => {
          const graph = row.graphJson as unknown as PipelineGraph;
          return {
            id: row.id,
            name: row.name,
            environment: row.environment,
            version: row.version,
            cluster: row.cluster,
            state: row.state as PipelineSummary['state'],
            nodeCount: Array.isArray(graph?.nodes) ? graph.nodes.length : 0,
            edgeCount: Array.isArray(graph?.edges) ? graph.edges.length : 0,
            recordCount: recMap.get(row.id) ?? 0,
            dlqCount: dlqMap.get(row.id) ?? 0,
            updatedBy: row.updatedBy,
            updatedAt: row.updatedAt.toISOString(),
          };
        })
        .sort(
          (a, b) =>
            envRank(a.environment) - envRank(b.environment) ||
            b.updatedAt.localeCompare(a.updatedAt)
        );
    }

    return this.fallback.pipelines
      .map((p) => ({
        id: p.id,
        name: p.name,
        environment: p.environment,
        version: p.version,
        cluster: p.cluster,
        state: p.state,
        nodeCount: p.nodes.length,
        edgeCount: p.edges.length,
        recordCount: this.fallback.streamRecords.filter((r) => r.pipelineId === p.id).length,
        dlqCount: this.fallback.dlqMessages.filter((d) => !d.replayed).length,
        updatedBy: 'system',
        updatedAt: p.updatedAt,
      }))
      .sort(
        (a, b) =>
          envRank(a.environment) - envRank(b.environment) ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }

  async findPipeline(id: string): Promise<PipelineGraph | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db.select().from(pipelines).where(eq(pipelines.id, id)).limit(1);
      if (rows[0]) {
        return rows[0].graphJson as unknown as PipelineGraph;
      }
      return null;
    }
    return this.fallback.pipelines.find((p) => p.id === id) ?? null;
  }

  async getPipeline(id: string): Promise<PipelineGraph> {
    const found = await this.findPipeline(id);
    if (found) return found;
    return INITIAL_PIPELINE;
  }

  async deletePipeline(id: string): Promise<boolean> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const deleted = await db
        .delete(pipelines)
        .where(eq(pipelines.id, id))
        .returning({ id: pipelines.id });
      if (deleted.length === 0) return false;
      await Promise.all([
        db.delete(streamRecords).where(eq(streamRecords.pipelineId, id)),
        db.delete(dlqMessages).where(eq(dlqMessages.pipelineId, id)),
        db.delete(executionLogs).where(eq(executionLogs.pipelineId, id)),
      ]);
      return true;
    }
    const before = this.fallback.pipelines.length;
    this.fallback.pipelines = this.fallback.pipelines.filter((p) => p.id !== id);
    if (this.fallback.pipelines.length < before) {
      this.fallback.streamRecords = this.fallback.streamRecords.filter((r) => r.pipelineId !== id);
      this.persistFallback();
      return true;
    }
    return false;
  }

  async savePipeline(graph: PipelineGraph, updatedBy: string): Promise<PipelineGraph> {
    const nextGraph: PipelineGraph = {
      ...graph,
      breadcrumb: ['Pipelines', graph.environment, graph.name],
      updatedAt: new Date().toISOString(),
    };
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db
        .insert(pipelines)
        .values({
          id: nextGraph.id,
          name: nextGraph.name,
          environment: nextGraph.environment,
          version: nextGraph.version,
          cluster: nextGraph.cluster,
          state: nextGraph.state,
          graphJson: nextGraph as unknown as Record<string, unknown>,
          updatedBy,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: pipelines.id,
          set: {
            name: nextGraph.name,
            environment: nextGraph.environment,
            version: nextGraph.version,
            cluster: nextGraph.cluster,
            state: nextGraph.state,
            graphJson: nextGraph as unknown as Record<string, unknown>,
            updatedBy,
            updatedAt: new Date(),
          },
        });
      return nextGraph;
    }

    const idx = this.fallback.pipelines.findIndex((p) => p.id === nextGraph.id);
    if (idx >= 0) {
      this.fallback.pipelines[idx] = nextGraph;
    } else {
      this.fallback.pipelines.push(nextGraph);
    }
    this.persistFallback();
    return nextGraph;
  }

  // ---- Stack Connections ----

  async listConnections(): Promise<StackConnection[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db.select().from(stackConnections);
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        technology: r.technology as StackConnection['technology'],
        environment: r.environment,
        host: r.host,
        port: r.port,
        protocol: r.protocol,
        databaseOrTopic: r.databaseOrTopic,
        authMethod: r.authMethod,
        username: r.username,
        hasSecret: Boolean(r.secretCiphertext),
        tlsEnabled: r.tlsEnabled,
        healthStatus: r.healthStatus as StackConnection['healthStatus'],
        lastLatencyMs: r.lastLatencyMs,
        lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
        lastError: r.lastError,
      }));
    }

    return this.fallback.connections.map(({ secretCiphertext, ...rest }) => ({
      ...rest,
      hasSecret: Boolean(secretCiphertext),
    }));
  }

  async getConnectionWithSecret(id: string): Promise<StoredConnectionRow | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select()
        .from(stackConnections)
        .where(eq(stackConnections.id, id))
        .limit(1);
      const r = rows[0];
      if (!r) return null;
      return {
        id: r.id,
        name: r.name,
        technology: r.technology as StackConnection['technology'],
        environment: r.environment,
        host: r.host,
        port: r.port,
        protocol: r.protocol,
        databaseOrTopic: r.databaseOrTopic,
        authMethod: r.authMethod,
        username: r.username,
        hasSecret: Boolean(r.secretCiphertext),
        secretCiphertext: r.secretCiphertext,
        tlsEnabled: r.tlsEnabled,
        healthStatus: r.healthStatus as StackConnection['healthStatus'],
        lastLatencyMs: r.lastLatencyMs,
        lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
        lastError: r.lastError,
      };
    }

    return this.fallback.connections.find((c) => c.id === id) ?? null;
  }

  async upsertConnection(
    conn: Omit<StackConnection, 'hasSecret' | 'lastLatencyMs' | 'lastCheckedAt' | 'lastError'>,
    secretCiphertext?: string
  ): Promise<StackConnection> {
    const existing = await this.getConnectionWithSecret(conn.id);
    const finalCipher = secretCiphertext !== undefined ? secretCiphertext : existing?.secretCiphertext ?? '';

    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db
        .insert(stackConnections)
        .values({
          id: conn.id,
          name: conn.name,
          technology: conn.technology,
          environment: conn.environment,
          host: conn.host,
          port: conn.port,
          protocol: conn.protocol,
          databaseOrTopic: conn.databaseOrTopic,
          authMethod: conn.authMethod,
          username: conn.username,
          secretCiphertext: finalCipher,
          tlsEnabled: conn.tlsEnabled,
          healthStatus: conn.healthStatus,
        })
        .onConflictDoUpdate({
          target: stackConnections.id,
          set: {
            name: conn.name,
            technology: conn.technology,
            environment: conn.environment,
            host: conn.host,
            port: conn.port,
            protocol: conn.protocol,
            databaseOrTopic: conn.databaseOrTopic,
            authMethod: conn.authMethod,
            username: conn.username,
            secretCiphertext: finalCipher,
            tlsEnabled: conn.tlsEnabled,
            healthStatus: conn.healthStatus,
          },
        });
      const list = await this.listConnections();
      return list.find((c) => c.id === conn.id)!;
    }

    const row: StoredConnectionRow = {
      ...conn,
      hasSecret: Boolean(finalCipher),
      secretCiphertext: finalCipher,
      lastLatencyMs: existing?.lastLatencyMs ?? null,
      lastCheckedAt: existing?.lastCheckedAt ?? null,
      lastError: existing?.lastError ?? null,
    };

    const idx = this.fallback.connections.findIndex((c) => c.id === conn.id);
    if (idx >= 0) {
      this.fallback.connections[idx] = row;
    } else {
      this.fallback.connections.push(row);
    }
    this.persistFallback();
    const { secretCiphertext: _hidden, ...publicConn } = row;
    return publicConn;
  }

  async updateConnectionProbeResult(
    id: string,
    result: {
      healthStatus: StackConnection['healthStatus'];
      lastLatencyMs: number | null;
      lastError: string | null;
    }
  ): Promise<StackConnection | null> {
    const checkedAt = new Date();
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db
        .update(stackConnections)
        .set({
          healthStatus: result.healthStatus,
          lastLatencyMs: result.lastLatencyMs,
          lastError: result.lastError,
          lastCheckedAt: checkedAt,
        })
        .where(eq(stackConnections.id, id));
      const list = await this.listConnections();
      return list.find((c) => c.id === id) ?? null;
    }

    const conn = this.fallback.connections.find((c) => c.id === id);
    if (!conn) return null;
    conn.healthStatus = result.healthStatus;
    conn.lastLatencyMs = result.lastLatencyMs;
    conn.lastError = result.lastError;
    conn.lastCheckedAt = checkedAt.toISOString();
    this.persistFallback();
    const { secretCiphertext: _hidden, ...publicConn } = conn;
    return publicConn;
  }

  async deleteConnection(id: string): Promise<boolean> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const deleted = await db
        .delete(stackConnections)
        .where(eq(stackConnections.id, id))
        .returning({ id: stackConnections.id });
      return deleted.length > 0;
    }
    const before = this.fallback.connections.length;
    this.fallback.connections = this.fallback.connections.filter((c) => c.id !== id);
    this.persistFallback();
    return this.fallback.connections.length < before;
  }

  // ---- Stream Records, DLQ, Logs, Audit ----

  async listStreamRecords(pipelineId: string, limitCount = 40): Promise<StreamRecord[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select()
        .from(streamRecords)
        .where(eq(streamRecords.pipelineId, pipelineId))
        .orderBy(desc(streamRecords.id))
        .limit(limitCount);
      return rows.map((r) => ({
        id: r.id,
        order_id: r.orderId,
        customer_id: r.customerId,
        total_amount: Number(r.totalAmount),
        currency: r.currency,
        status: r.status as StreamRecord['status'],
        timestamp: r.eventTimestamp,
        source: r.sourceNode,
      }));
    }
    return this.fallback.streamRecords
      .filter((r) => r.pipelineId === pipelineId)
      .slice(0, limitCount)
      .map(({ pipelineId: _pid, ...rest }) => rest);
  }

  async insertStreamRecord(pipelineId: string, rec: Omit<StreamRecord, 'id'>): Promise<StreamRecord> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const inserted = await db
        .insert(streamRecords)
        .values({
          pipelineId,
          orderId: rec.order_id,
          customerId: rec.customer_id,
          totalAmount: rec.total_amount.toFixed(2),
          currency: rec.currency ?? 'USD',
          status: rec.status,
          sourceNode: rec.source ?? 'ingest',
          eventTimestamp: rec.timestamp,
        })
        .returning();
      const r = inserted[0];
      return {
        id: r.id,
        order_id: r.orderId,
        customer_id: r.customerId,
        total_amount: Number(r.totalAmount),
        currency: r.currency,
        status: r.status as StreamRecord['status'],
        timestamp: r.eventTimestamp,
        source: r.sourceNode,
      };
    }

    const created: StoredStreamRecord = {
      ...rec,
      pipelineId,
      id: this.fallback.nextRecordId++,
    };
    this.fallback.streamRecords.unshift(created);
    this.fallback.streamRecords = this.fallback.streamRecords.slice(0, 100);
    this.persistFallback();
    const { pipelineId: _pid, ...publicRec } = created;
    return publicRec;
  }

  async listDlqMessages(pipelineId: string): Promise<DlqMessage[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select()
        .from(dlqMessages)
        .where(eq(dlqMessages.pipelineId, pipelineId))
        .orderBy(desc(dlqMessages.createdAt));
      return rows
        .filter((r) => !r.replayed)
        .map((r) => ({
          id: r.id,
          timestamp: r.createdAt.toISOString().slice(0, 19).replace('T', ' '),
          sourceTopic: r.sourceTopic,
          errorCode: r.errorCode,
          reason: r.reason,
          payload: r.payloadJson,
        }));
    }
    return this.fallback.dlqMessages.filter((d) => !d.replayed);
  }

  async insertDlqMessage(pipelineId: string, msg: DlqMessage): Promise<DlqMessage> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db.insert(dlqMessages).values({
        id: msg.id,
        pipelineId,
        sourceTopic: msg.sourceTopic,
        errorCode: msg.errorCode,
        reason: msg.reason,
        payloadJson: msg.payload,
        replayed: false,
      });
      return msg;
    }
    this.fallback.dlqMessages.unshift(msg);
    this.persistFallback();
    return msg;
  }

  async markDlqReplayedOrDelete(id: string): Promise<DlqMessage | null> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db.select().from(dlqMessages).where(eq(dlqMessages.id, id)).limit(1);
      if (!rows[0]) return null;
      await db.delete(dlqMessages).where(eq(dlqMessages.id, id));
      return {
        id: rows[0].id,
        timestamp: rows[0].createdAt.toISOString().slice(0, 19).replace('T', ' '),
        sourceTopic: rows[0].sourceTopic,
        errorCode: rows[0].errorCode,
        reason: rows[0].reason,
        payload: rows[0].payloadJson,
      };
    }

    const idx = this.fallback.dlqMessages.findIndex((m) => m.id === id);
    if (idx < 0) return null;
    const [removed] = this.fallback.dlqMessages.splice(idx, 1);
    this.persistFallback();
    return removed;
  }

  async listLogs(pipelineId: string, limitCount = 50): Promise<ExecutionLogEntry[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select()
        .from(executionLogs)
        .where(eq(executionLogs.pipelineId, pipelineId))
        .orderBy(desc(executionLogs.createdAt))
        .limit(limitCount);
      return rows.map((r) => ({
        id: r.id,
        timestamp: r.timestampLabel,
        level: r.level as ExecutionLogEntry['level'],
        component: r.component,
        message: r.message,
      }));
    }
    return this.fallback.executionLogs.slice(0, limitCount);
  }

  async appendLog(pipelineId: string, entry: ExecutionLogEntry) {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db.insert(executionLogs).values({
        id: entry.id,
        pipelineId,
        level: entry.level,
        component: entry.component,
        message: entry.message,
        timestampLabel: entry.timestamp,
      });
      return;
    }
    this.fallback.executionLogs.unshift(entry);
    this.fallback.executionLogs = this.fallback.executionLogs.slice(0, 100);
    this.persistFallback();
  }

  async recordAudit(event: Omit<AuditEvent, 'id' | 'createdAt'>) {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      await db.insert(auditEvents).values(event);
      return;
    }
    this.fallback.auditEvents.unshift({
      ...event,
      id: this.fallback.nextAuditId++,
      createdAt: new Date().toISOString(),
    });
    this.fallback.auditEvents = this.fallback.auditEvents.slice(0, 200);
    this.persistFallback();
  }

  async listAuditEvents(limitCount = 60): Promise<AuditEvent[]> {
    if (await this.usePg()) {
      const db = getDrizzleDb()!;
      const rows = await db
        .select()
        .from(auditEvents)
        .orderBy(desc(auditEvents.id))
        .limit(limitCount);
      return rows.map((r) => ({
        id: r.id,
        actorEmail: r.actorEmail,
        actorRole: r.actorRole,
        action: r.action,
        resourceType: r.resourceType,
        resourceId: r.resourceId,
        details: r.details,
        createdAt: r.createdAt.toISOString(),
      }));
    }
    return this.fallback.auditEvents.slice(0, limitCount);
  }
}
