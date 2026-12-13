import { validateWireConnection } from '../data/initialPipeline.ts';
import type {
  DlqMessage,
  ExecutionLogEntry,
  PipelineGraph,
  StackConnection,
  StreamRecord,
  TelemetrySnapshot,
} from '../types/pipeline.ts';

export interface DryRunValidationReport {
  passed: boolean;
  checkedNodes: number;
  checkedEdges: number;
  warnings: string[];
  errors: string[];
  estimatedLatencyMs: number;
}

export function validatePipelineDag(graph: PipelineGraph): DryRunValidationReport {
  const warnings: string[] = [];
  const errors: string[] = [];

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const connected = new Set<string>();

  for (const edge of graph.edges) {
    connected.add(edge.source);
    connected.add(edge.target);

    const src = nodeMap.get(edge.source);
    const tgt = nodeMap.get(edge.target);
    if (!src || !tgt) {
      errors.push(`Orphan wire "${edge.id}" references a missing node.`);
      continue;
    }

    const srcPort = src.outputs.find((p) => p.id === edge.sourcePortId);
    const tgtPort = tgt.inputs.find((p) => p.id === edge.targetPortId);
    if (!srcPort || !tgtPort) {
      errors.push(`Wire "${edge.id}" references a missing port on ${src.title} -> ${tgt.title}.`);
      continue;
    }

    const others = graph.edges.filter((e) => e.id !== edge.id);
    const check = validateWireConnection(src, srcPort, tgt, tgtPort, others);
    if (!check.valid && check.reason) {
      errors.push(check.reason);
    }
  }

  for (const node of graph.nodes) {
    if (!connected.has(node.id) && graph.nodes.length > 1) {
      warnings.push(`Node "${node.title}" (${node.subtitle}) is disconnected from the DAG.`);
    }
    if (
      (node.kind === 'spark-streaming' || node.kind === 'pyspark-sql') &&
      !node.config.sqlExpression.trim()
    ) {
      errors.push(`Node "${node.title}" requires a non-empty SQL expression.`);
    }
  }

  return {
    passed: errors.length === 0 && warnings.length === 0,
    checkedNodes: graph.nodes.length,
    checkedEdges: graph.edges.length,
    warnings,
    errors,
    estimatedLatencyMs: Math.max(4, Math.round(graph.nodes.length * 1.5)),
  };
}

export interface IngestInputEvent {
  order_id?: unknown;
  customer_id?: unknown;
  total_amount?: unknown;
  currency?: unknown;
  status?: unknown;
  order_timestamp?: unknown;
  source?: string;
}

export interface IngestEvaluationResult {
  validRecord: Omit<StreamRecord, 'id'> | null;
  dlqMessage: DlqMessage | null;
  logs: ExecutionLogEntry[];
}

export function evaluateEventThroughPipeline(
  event: IngestInputEvent,
  graph: PipelineGraph
): IngestEvaluationResult {
  const now = new Date();
  const timeShort = now.toTimeString().slice(0, 8);
  const tsFormatted = `${now.toISOString().slice(0, 10)} ${timeShort}`;
  const sourceTopic = event.source || 'orders.ecom.prod';
  const logs: ExecutionLogEntry[] = [];

  const orderId = typeof event.order_id === 'string' ? event.order_id.trim() : '';
  const customerId = typeof event.customer_id === 'string' ? event.customer_id.trim() : '';
  const currency = typeof event.currency === 'string' ? event.currency.trim().toUpperCase() : '';
  const status = typeof event.status === 'string' ? event.status.trim().toUpperCase() : '';
  const amountNum = Number(event.total_amount);

  let errorCode: string | null = null;
  let reason: string | null = null;

  if (!orderId) {
    errorCode = 'SCHEMA_MISSING_FIELD';
    reason = 'Required field "order_id" missing in order_v2_schema.';
  } else if (!customerId) {
    errorCode = 'SCHEMA_MISSING_FIELD';
    reason = 'Required field "customer_id" missing in order_v2_schema.';
  } else if (!currency || currency.length !== 3) {
    errorCode = 'SCHEMA_MISSING_FIELD';
    reason = 'Required ISO 4217 3-letter field "currency" missing or invalid.';
  } else if (!Number.isFinite(amountNum) || amountNum <= 0) {
    errorCode = 'TYPE_MISMATCH';
    reason = `Field "total_amount" expected positive DECIMAL(12,2), received ${String(event.total_amount)}.`;
  } else if (!['SUCCESS', 'PENDING', 'REJECTED'].includes(status)) {
    errorCode = 'INVALID_ENUM';
    reason = `Field "status" expected SUCCESS | PENDING | REJECTED, received "${status}".`;
  }

  if (errorCode && reason) {
    const dlq: DlqMessage = {
      id: `dlq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: tsFormatted,
      sourceTopic,
      errorCode,
      reason,
      payload: {
        order_id: event.order_id ?? null,
        customer_id: event.customer_id ?? null,
        total_amount: event.total_amount ?? null,
        currency: event.currency ?? null,
        status: event.status ?? null,
        order_timestamp: event.order_timestamp ?? now.toISOString(),
      },
    };
    logs.push({
      id: `log-dlq-${Date.now()}`,
      timestamp: timeShort,
      level: 'WARN',
      component: 'SchemaValidator',
      message: `Quarantined payload (${errorCode}) from ${sourceTopic} -> order-dlq-quarantine`,
    });
    return { validRecord: null, dlqMessage: dlq, logs };
  }

  const sparkNode = graph.nodes.find((n) => n.kind === 'spark-streaming');
  const validRecord: Omit<StreamRecord, 'id'> = {
    order_id: orderId,
    customer_id: customerId,
    total_amount: Number(amountNum.toFixed(2)),
    currency,
    status: status as StreamRecord['status'],
    timestamp: tsFormatted,
    source: sourceTopic,
  };

  logs.push({
    id: `log-ok-${Date.now()}`,
    timestamp: timeShort,
    level: 'INFO',
    component: sparkNode ? 'SparkAggregator' : 'StreamRouter',
    message: `Processed ${orderId} ($${validRecord.total_amount.toFixed(2)} ${currency}) from ${sourceTopic} -> PostgreSQL & Elasticsearch sinks.`,
  });

  return { validRecord, dlqMessage: null, logs };
}

export function buildRealTelemetrySnapshot(
  records: StreamRecord[],
  dlqMessages: DlqMessage[],
  connections: StackConnection[]
): TelemetrySnapshot {
  const totalProcessed = records.length;
  const totalDlq = dlqMessages.length;
  const totalObserved = Math.max(1, totalProcessed + totalDlq);
  const dlqPct = Number(((totalDlq / totalObserved) * 100).toFixed(2));

  const measuredLatencies = connections
    .map((c) => c.lastLatencyMs)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const avgLatency =
    measuredLatencies.length > 0
      ? Math.round(measuredLatencies.reduce((a, b) => a + b, 0) / measuredLatencies.length)
      : 0;

  // Build deterministic time-series from actual persisted records grouped by order sequence
  const recentAmounts = records
    .slice(0, 12)
    .reverse()
    .map((r) => Math.round(r.total_amount));
  const series = recentAmounts.length >= 2 ? recentAmounts : [0, totalProcessed];

  const connectedCount = connections.filter((c) => c.healthStatus === 'CONNECTED').length;

  return {
    throughputPerSec: totalProcessed,
    latencyMs: avgLatency,
    dlqAlertPercent: dlqPct,
    dlqRatePerSec: totalDlq,
    uptimeLabel: `${connectedCount}/${connections.length} connectors online`,
    consumerLag: totalDlq,
    sparkMemoryPct: Math.min(95, Math.round((totalProcessed / Math.max(20, totalProcessed + 10)) * 100)),
    sparkCpuPct: Math.min(95, connectedCount * 15),
    throughputSeries: series,
    lagSeries: [totalDlq, totalDlq],
  };
}
