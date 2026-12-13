import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('manifold_roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull(),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('manifold_users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  roleId: integer('role_id')
    .references(() => roles.id)
    .notNull(),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pipelines = pgTable('manifold_pipelines', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  environment: text('environment').notNull(),
  version: text('version').notNull(),
  cluster: text('cluster').notNull(),
  state: text('state').notNull(),
  graphJson: jsonb('graph_json').$type<Record<string, unknown>>().notNull(),
  updatedBy: text('updated_by').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stackConnections = pgTable('manifold_stack_connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  technology: text('technology').notNull(), // kafka | rabbitmq | spark | elasticsearch | postgresql
  environment: text('environment').notNull(),
  host: text('host').notNull(),
  port: integer('port').notNull(),
  protocol: text('protocol').notNull(),
  databaseOrTopic: text('database_or_topic').notNull(),
  authMethod: text('auth_method').notNull(),
  username: text('username').notNull().default(''),
  secretCiphertext: text('secret_ciphertext').notNull().default(''),
  tlsEnabled: boolean('tls_enabled').notNull().default(true),
  healthStatus: text('health_status').notNull().default('UNCONFIGURED'),
  lastLatencyMs: integer('last_latency_ms'),
  lastCheckedAt: timestamp('last_checked_at'),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const streamRecords = pgTable('manifold_stream_records', {
  id: serial('id').primaryKey(),
  pipelineId: text('pipeline_id').notNull(),
  orderId: text('order_id').notNull(),
  customerId: text('customer_id').notNull(),
  totalAmount: text('total_amount').notNull(),
  currency: text('currency').notNull().default('USD'),
  status: text('status').notNull(),
  sourceNode: text('source_node').notNull(),
  eventTimestamp: text('event_timestamp').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const dlqMessages = pgTable('manifold_dlq_messages', {
  id: text('id').primaryKey(),
  pipelineId: text('pipeline_id').notNull(),
  sourceTopic: text('source_topic').notNull(),
  errorCode: text('error_code').notNull(),
  reason: text('reason').notNull(),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull(),
  replayed: boolean('replayed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const executionLogs = pgTable('manifold_execution_logs', {
  id: text('id').primaryKey(),
  pipelineId: text('pipeline_id').notNull(),
  level: text('level').notNull(),
  component: text('component').notNull(),
  message: text('message').notNull(),
  timestampLabel: text('timestamp_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditEvents = pgTable('manifold_audit_events', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id').notNull(),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
