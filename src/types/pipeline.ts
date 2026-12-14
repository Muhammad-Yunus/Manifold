export type NodeCategory =
  | 'brokers'
  | 'compute'
  | 'resilience'
  | 'etl'
  | 'storage'
  | 'observability';

export type NodeKind =
  | 'kafka-consumer'
  | 'rabbitmq-ingest'
  | 'kafka-producer'
  | 'rabbitmq-publish'
  | 'kafka-connect-cdc'
  | 'rabbitmq-dlx-router'
  | 'custom-function'
  | 'spark-streaming'
  | 'window-watermark'
  | 'pyspark-sql'
  | 'spark-ml-scoring'
  | 'spark-dedup'
  | 'stream-router'
  | 'stream-filter'
  | 'pii-masker'
  | 'schema-validator'
  | 'backpressure-buffer'
  | 'rate-limiter'
  | 'micro-batch-coalescer'
  | 'circuit-breaker'
  | 'cdc-transform-mapper'
  | 'json-unnester'
  | 'idempotent-checkpoint'
  | 'postgres-upsert'
  | 'elasticsearch-bulk'
  | 'postgres-cdc'
  | 'postgres-lookup'
  | 'elasticsearch-percolator'
  | 'webhook-http-sink'
  | 'config-source'
  | 'dlq'
  | 'live-tap'
  | 'latency-slo-probe';

export type StreamDataType =
  | 'RAW_EVENTS'
  | 'VALIDATED_RECORDS'
  | 'AGGREGATED_METRICS'
  | 'DLQ_ERRORS'
  | 'CONFIG_STREAM'
  | 'CDC_CHANGELOG';

export interface NodePort {
  id: string;
  label: string;
  direction: 'input' | 'output';
  dataType: StreamDataType;
  acceptedTypes?: StreamDataType[];
  description?: string;
}

export const STREAM_DATA_TYPE_META: Record<
  StreamDataType,
  { label: string; color: string; shortTag: string }
> = {
  RAW_EVENTS: { label: 'Raw Events', color: '#7C3AED', shortTag: 'RAW' },
  VALIDATED_RECORDS: { label: 'Validated Records', color: '#0D9488', shortTag: 'VALID' },
  AGGREGATED_METRICS: { label: 'Aggregated Metrics', color: '#4F46E5', shortTag: 'AGG' },
  DLQ_ERRORS: { label: 'DLQ Errors', color: '#DC2626', shortTag: 'DLQ' },
  CONFIG_STREAM: { label: 'Config / Rules', color: '#D97706', shortTag: 'CFG' },
  CDC_CHANGELOG: { label: 'CDC Changelog', color: '#2563EB', shortTag: 'CDC' },
};

export type PipelineExecutionState = 'RUNNING' | 'PAUSED' | 'DEPLOYING' | 'DRY_RUN';
export type NodeStatusTone = 'green' | 'blue' | 'amber' | 'red' | 'neutral';

export interface SchemaField {
  name: string;
  type: string;
  nullable: boolean;
  description: string;
}

export interface NodeConfig {
  trigger: string;
  eventTimeColumn: string;
  watermark: string;
  windowRule: string;
  sqlExpression: string;
  clusterTarget: string;
  connectionId?: string;
  parallelism?: number;
  checkpointInterval?: string;
  topicOrTable?: string;
  consumerGroup?: string;
  batchSize?: number;
  schemaSubject?: string;
  upsertConflictKey?: string;
  indexTemplate?: string;
  retentionPolicy?: string;
}

export interface NodeMetricSummary {
  primaryRateLabel: string;
  primaryRateValue: number;
  primaryRateUnit: string;
  secondaryMetricLabel?: string;
  secondaryMetricValue?: string;
  latencyMs?: number;
  errorCountPerSec?: number;
}

export interface PipelineNode {
  id: string;
  kind: NodeKind;
  category: NodeCategory;
  title: string;
  subtitle: string;
  badgeText: string;
  accentColor: string;
  position: { x: number; y: number };
  statusLabel: string;
  statusTone: NodeStatusTone;
  inputs: NodePort[];
  outputs: NodePort[];
  metrics: NodeMetricSummary;
  config: NodeConfig;
  schema: SchemaField[];
  hasActionButton?: string;
}

export interface PipelineEdge {
  id: string;
  source: string;
  sourcePortId: string;
  target: string;
  targetPortId: string;
  dataType: StreamDataType;
  throughputLabel: string;
  ratePerSec: number;
  variant: 'normal' | 'error';
  animated?: boolean;
}

export interface PipelineGraph {
  id: string;
  name: string;
  environment: string;
  breadcrumb: string[];
  version: string;
  cluster: string;
  state: PipelineExecutionState;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  updatedAt: string;
}

export type PipelineEnvironment = 'Production' | 'Staging' | 'Development';

export type PipelineTemplateId =
  | 'blank'
  | 'ecom-flow'
  | 'fraud-scoring'
  | 'cdc-sync'
  | 'db-sync';

export interface PipelineSummary {
  id: string;
  name: string;
  environment: string;
  version: string;
  cluster: string;
  state: PipelineExecutionState;
  nodeCount: number;
  edgeCount: number;
  recordCount: number;
  dlqCount: number;
  updatedBy: string;
  updatedAt: string;
}

export interface PaletteItem {
  kind: NodeKind;
  category: NodeCategory;
  label: string;
  badgeText: string;
  accentColor: string;
  defaultSubtitle: string;
  defaultStatusLabel: string;
  defaultStatusTone: NodeStatusTone;
  inputs: NodePort[];
  outputs: NodePort[];
}

export interface StreamRecord {
  id?: number;
  order_id: string;
  customer_id: string;
  total_amount: number;
  currency?: string;
  status: 'SUCCESS' | 'PENDING' | 'REJECTED';
  timestamp: string;
  source?: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  component: string;
  message: string;
}

export interface DlqMessage {
  id: string;
  timestamp: string;
  sourceTopic: string;
  errorCode: string;
  reason: string;
  payload: Record<string, unknown>;
  replayed?: boolean;
}

export interface TelemetrySnapshot {
  throughputPerSec: number;
  latencyMs: number;
  dlqAlertPercent: number;
  dlqRatePerSec: number;
  uptimeLabel: string;
  consumerLag: number;
  sparkMemoryPct: number;
  sparkCpuPct: number;
  throughputSeries: number[];
  lagSeries: number[];
}

export interface StudioSettings {
  autoRefreshMs: number;
  showEdgeThroughput: boolean;
  snapToGrid: boolean;
  alertThresholdPct: number;
}

export type StackTechnology =
  | 'kafka'
  | 'rabbitmq'
  | 'spark'
  | 'elasticsearch'
  | 'postgresql';

export type ConnectionHealthStatus =
  | 'CONNECTED'
  | 'UNREACHABLE'
  | 'UNCONFIGURED'
  | 'DEGRADED';

export interface StackConnection {
  id: string;
  name: string;
  technology: StackTechnology;
  environment: string;
  host: string;
  port: number;
  protocol: string;
  databaseOrTopic: string;
  authMethod: string;
  username: string;
  hasSecret: boolean;
  tlsEnabled: boolean;
  healthStatus: ConnectionHealthStatus;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export const ALL_PERMISSIONS = [
  { key: 'pipelines:read', label: 'View Pipelines & Telemetry', group: 'Pipelines' },
  { key: 'pipelines:edit', label: 'Edit DAG Nodes, Ports & SQL', group: 'Pipelines' },
  { key: 'pipelines:execute', label: 'Run, Pause, Dry Run & Ingest', group: 'Pipelines' },
  { key: 'pipelines:deploy', label: 'Deploy Pipelines to Cluster', group: 'Pipelines' },
  { key: 'connections:read', label: 'View Stack Connections', group: 'Connections' },
  { key: 'connections:manage', label: 'Create/Edit/Delete Connections', group: 'Connections' },
  { key: 'connections:test', label: 'Probe Stack Connectivity', group: 'Connections' },
  { key: 'dlq:read', label: 'Inspect DLQ Quarantine', group: 'Observability' },
  { key: 'dlq:replay', label: 'Replay or Discard DLQ Events', group: 'Observability' },
  { key: 'users:read', label: 'View Platform Users', group: 'Identity & RBAC' },
  { key: 'users:manage', label: 'Create & Manage Users', group: 'Identity & RBAC' },
  { key: 'roles:read', label: 'View Roles & Matrix', group: 'Identity & RBAC' },
  { key: 'roles:manage', label: 'Edit Granular Role Permissions', group: 'Identity & RBAC' },
  { key: 'audit:read', label: 'View Security Audit Trail', group: 'Identity & RBAC' },
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number]['key'];

export interface RoleDefinition {
  id: number;
  name: string;
  description: string;
  permissions: PermissionKey[];
  isSystem: boolean;
}

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  roleId: number;
  roleName: string;
  permissions: PermissionKey[];
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface AuditEvent {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  createdAt: string;
}

export interface DatabaseEngineStatus {
  engine: 'postgresql' | 'embedded-fallback';
  configured: boolean;
  connected: boolean;
  host: string;
  port: number;
  database: string;
  error: string | null;
}
