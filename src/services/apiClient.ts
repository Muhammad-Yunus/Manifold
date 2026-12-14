import type {
  AuditEvent,
  AuthUser,
  DatabaseEngineStatus,
  DlqMessage,
  ExecutionLogEntry,
  PermissionKey,
  PipelineGraph,
  PipelineSummary,
  PipelineTemplateId,
  RoleDefinition,
  StackConnection,
  StackTechnology,
  StreamRecord,
  TelemetrySnapshot,
} from '../types/pipeline';

let inMemoryBearerToken: string | null = null;
let unauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryBearerToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryBearerToken;
}

export function setUnauthorizedHandler(cb: (() => void) | null) {
  unauthorizedCallback = cb;
}

export class ApiError extends Error {
  status: number;
  requiresPasscode?: boolean;
  needsBootstrap?: boolean;

  constructor(
    message: string,
    status: number,
    meta?: { requiresPasscode?: boolean; needsBootstrap?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requiresPasscode = meta?.requiresPasscode;
    this.needsBootstrap = meta?.needsBootstrap;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemoryBearerToken) {
    headers.set('Authorization', `Bearer ${inMemoryBearerToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });
  const rawText = await res.text();
  let data: ({ error?: string; requiresPasscode?: boolean; needsBootstrap?: boolean } & T) | null =
    null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as {
        error?: string;
        requiresPasscode?: boolean;
        needsBootstrap?: boolean;
      } & T;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      inMemoryBearerToken = null;
      unauthorizedCallback?.();
    }
    const fallbackSnippet =
      rawText && !rawText.trim().startsWith('<') ? rawText.trim().slice(0, 180) : '';
    const message =
      data?.error ||
      fallbackSnippet ||
      (res.status === 403
        ? 'Access denied (403): insufficient role permissions or blocked by proxy.'
        : res.status >= 502
          ? `Server is restarting (${res.status}). Please retry in a moment.`
          : `Request failed (${res.status})`);
    throw new ApiError(message, res.status, {
      requiresPasscode: data?.requiresPasscode,
      needsBootstrap: data?.needsBootstrap,
    });
  }

  if (data === null) {
    const isAuthRedirect =
      rawText.includes('cookie_check') || rawText.includes('applet-auth-bridge');
    throw new ApiError(
      isAuthRedirect
        ? 'Session verification expired in the preview frame. Please refresh the page and try again.'
        : 'Unexpected non-JSON response from server. Please refresh or retry in a moment.',
      res.status
    );
  }

  return data as T;
}

export const apiClient = {
  getAuthStatus: () =>
    apiRequest<{ needsBootstrap: boolean; requiresPasscode: boolean }>('/api/auth/status'),

  bootstrapAdmin: (payload: {
    email: string;
    displayName: string;
    password: string;
    passcode?: string;
  }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiRequest<{ user: AuthUser }>('/api/auth/me'),

  logout: () =>
    apiRequest<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getDbStatus: () => apiRequest<DatabaseEngineStatus>('/api/system/db-status'),

  listPipelines: () => apiRequest<{ pipelines: PipelineSummary[] }>('/api/pipelines'),

  createPipeline: (payload: {
    name: string;
    environment: string;
    cluster: string;
    template: PipelineTemplateId;
  }) =>
    apiRequest<{ pipeline?: PipelineSummary; graph: PipelineGraph }>('/api/pipelines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePipeline: (pipelineId: string) =>
    apiRequest<{ ok: boolean }>(`/api/pipelines/${encodeURIComponent(pipelineId)}`, {
      method: 'DELETE',
    }),

  loadPipelineBundle: (pipelineId: string) =>
    apiRequest<{
      graph: PipelineGraph;
      records: StreamRecord[];
      logs: ExecutionLogEntry[];
      dlqMessages: DlqMessage[];
      telemetry: TelemetrySnapshot;
    }>(`/api/pipelines/${encodeURIComponent(pipelineId)}`),

  savePipeline: (pipelineId: string, graph: PipelineGraph) =>
    apiRequest<{ graph: PipelineGraph }>(`/api/pipelines/${encodeURIComponent(pipelineId)}`, {
      method: 'PUT',
      body: JSON.stringify({ graph }),
    }),

  setPipelineState: (pipelineId: string, state: 'RUNNING' | 'PAUSED') =>
    apiRequest<{ graph: PipelineGraph }>(
      `/api/pipelines/${encodeURIComponent(pipelineId)}/state`,
      {
        method: 'POST',
        body: JSON.stringify({ state }),
      }
    ),

  dryRunPipeline: (pipelineId: string, graph: PipelineGraph) =>
    apiRequest<{
      report: {
        passed: boolean;
        checkedNodes: number;
        checkedEdges: number;
        warnings: string[];
        errors: string[];
        estimatedLatencyMs: number;
      };
    }>(`/api/pipelines/${encodeURIComponent(pipelineId)}/dry-run`, {
      method: 'POST',
      body: JSON.stringify({ graph }),
    }),

  deployPipeline: (pipelineId: string) =>
    apiRequest<{
      deploymentId: string;
      cluster: string;
      version: string;
      timestamp: string;
    }>(`/api/pipelines/${encodeURIComponent(pipelineId)}/deploy`, {
      method: 'POST',
    }),

  resetPipeline: (pipelineId: string) =>
    apiRequest<{ graph: PipelineGraph }>(
      `/api/pipelines/${encodeURIComponent(pipelineId)}/reset`,
      { method: 'POST' }
    ),

  ingestOrderEvent: (
    pipelineId: string,
    payload: {
      order_id: string;
      customer_id: string;
      total_amount: number | string;
      currency: string;
      status: string;
      source: string;
      sourceNodeId?: string;
    }
  ) =>
    apiRequest<{
      outcome: 'ACCEPTED' | 'QUARANTINED';
      record: StreamRecord | null;
      dlqMessage: DlqMessage | null;
      graph?: PipelineGraph;
      records: StreamRecord[];
      logs: ExecutionLogEntry[];
      dlqMessages: DlqMessage[];
      telemetry: TelemetrySnapshot;
    }>(`/api/pipelines/${encodeURIComponent(pipelineId)}/ingest`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replayDlq: (pipelineId: string, msgId: string) =>
    apiRequest<{
      replayedRecord: StreamRecord;
      graph?: PipelineGraph;
      records: StreamRecord[];
      logs: ExecutionLogEntry[];
      dlqMessages: DlqMessage[];
      telemetry: TelemetrySnapshot;
    }>(
      `/api/pipelines/${encodeURIComponent(pipelineId)}/dlq/${encodeURIComponent(msgId)}/replay`,
      { method: 'POST' }
    ),

  discardDlq: (pipelineId: string, msgId: string) =>
    apiRequest<{
      graph?: PipelineGraph;
      dlqMessages: DlqMessage[];
      telemetry: TelemetrySnapshot;
    }>(
      `/api/pipelines/${encodeURIComponent(pipelineId)}/dlq/${encodeURIComponent(msgId)}`,
      { method: 'DELETE' }
    ),

  listConnections: () =>
    apiRequest<{ connections: StackConnection[] }>('/api/connections'),

  saveConnection: (payload: {
    id?: string;
    name: string;
    technology: StackTechnology;
    environment: string;
    host: string;
    port: number;
    protocol: string;
    databaseOrTopic: string;
    authMethod: string;
    username: string;
    secret?: string;
    tlsEnabled: boolean;
  }) =>
    apiRequest<{ connection: StackConnection }>('/api/connections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testConnection: (id: string) =>
    apiRequest<{
      connection: StackConnection;
      probe: { healthStatus: string; latencyMs: number | null; detail: string };
    }>(`/api/connections/${encodeURIComponent(id)}/test`, {
      method: 'POST',
    }),

  deleteConnection: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/connections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listUsers: () => apiRequest<{ users: AuthUser[] }>('/api/users'),

  createUser: (payload: {
    email: string;
    displayName: string;
    password: string;
    roleId: number;
  }) =>
    apiRequest<{ user: AuthUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUser: (
    userId: number,
    patch: { roleId?: number; isActive?: boolean; displayName?: string }
  ) =>
    apiRequest<{ user: AuthUser }>(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  listRoles: () => apiRequest<{ roles: RoleDefinition[] }>('/api/roles'),

  createRole: (payload: {
    name: string;
    description: string;
    permissions: PermissionKey[];
  }) =>
    apiRequest<{ role: RoleDefinition }>('/api/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRolePermissions: (roleId: number, permissions: PermissionKey[]) =>
    apiRequest<{ role: RoleDefinition }>(`/api/roles/${roleId}`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions }),
    }),

  listAuditEvents: () => apiRequest<{ events: AuditEvent[] }>('/api/audit'),
};
