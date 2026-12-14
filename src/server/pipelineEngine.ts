import { validateWireConnection } from '../data/initialPipeline.ts';
import type {
  DlqMessage,
  ExecutionLogEntry,
  NodeStatusTone,
  PipelineEdge,
  PipelineGraph,
  PipelineNode,
  SchemaField,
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
    estimatedLatencyMs: 0,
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
  sourceNodeId?: string;
}

export interface IngestEvaluationResult {
  validRecord: Omit<StreamRecord, 'id'> | null;
  dlqMessage: DlqMessage | null;
  logs: ExecutionLogEntry[];
  traversedNodeIds: string[];
  targetSinkNodeIds: string[];
  matchedSourceNodeId: string | null;
}

const SINK_NODE_KINDS = new Set([
  'postgres-upsert',
  'elasticsearch-bulk',
  'kafka-producer',
  'rabbitmq-publish',
  'webhook-http-sink',
]);

function isDataSourceNode(node: PipelineNode): boolean {
  return (
    node.inputs.length === 0 &&
    (node.kind === 'kafka-consumer' ||
      node.kind === 'rabbitmq-ingest' ||
      node.kind === 'postgres-cdc' ||
      node.kind === 'kafka-connect-cdc')
  );
}

function getNodeSourceKey(node: PipelineNode): string {
  return (node.config.topicOrTable || node.subtitle || node.id).trim();
}

function resolveStartSourceNode(event: IngestInputEvent, graph: PipelineGraph): PipelineNode | null {
  const sources = graph.nodes.filter(isDataSourceNode);
  if (sources.length === 0) return null;

  if (event.sourceNodeId) {
    const byId = sources.find((n) => n.id === event.sourceNodeId);
    if (byId) return byId;
  }

  if (event.source) {
    const normalized = event.source.trim();
    const byTopic = sources.find(
      (n) =>
        getNodeSourceKey(n) === normalized ||
        n.subtitle.trim() === normalized ||
        n.id === normalized
    );
    if (byTopic) return byTopic;
  }

  return sources[0];
}

function traverseDataPath(
  startNode: PipelineNode,
  graph: PipelineGraph
): {
  traversedNodes: PipelineNode[];
  validatorNodes: PipelineNode[];
  sinkNodes: PipelineNode[];
  computeNodes: PipelineNode[];
} {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, PipelineEdge[]>();
  for (const edge of graph.edges) {
    // Follow forward stream data edges; exclude error/DLQ & config broadcast side-channels
    if (edge.dataType === 'DLQ_ERRORS' || edge.dataType === 'CONFIG_STREAM') continue;
    const list = adj.get(edge.source) ?? [];
    list.push(edge);
    adj.set(edge.source, list);
  }

  const visited = new Set<string>([startNode.id]);
  const queue: PipelineNode[] = [startNode];
  const traversedNodes: PipelineNode[] = [];
  const validatorNodes: PipelineNode[] = [];
  const sinkNodes: PipelineNode[] = [];
  const computeNodes: PipelineNode[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    traversedNodes.push(curr);

    if (curr.kind === 'schema-validator') {
      validatorNodes.push(curr);
    } else if (SINK_NODE_KINDS.has(curr.kind)) {
      sinkNodes.push(curr);
    } else if (
      curr.kind === 'custom-function' ||
      curr.kind === 'stream-router' ||
      curr.kind === 'spark-streaming' ||
      curr.kind === 'pyspark-sql' ||
      curr.kind === 'window-watermark' ||
      curr.kind === 'spark-ml-scoring' ||
      curr.kind === 'spark-dedup' ||
      curr.kind === 'stream-filter' ||
      curr.kind === 'pii-masker' ||
      curr.kind === 'backpressure-buffer' ||
      curr.kind === 'rate-limiter' ||
      curr.kind === 'micro-batch-coalescer' ||
      curr.kind === 'circuit-breaker' ||
      curr.kind === 'cdc-transform-mapper' ||
      curr.kind === 'json-unnester' ||
      curr.kind === 'idempotent-checkpoint' ||
      curr.kind === 'postgres-lookup' ||
      curr.kind === 'elasticsearch-percolator' ||
      curr.kind === 'rabbitmq-dlx-router'
    ) {
      computeNodes.push(curr);
    }

    for (const edge of adj.get(curr.id) ?? []) {
      if (visited.has(edge.target)) continue;
      const targetNode = nodeMap.get(edge.target);
      if (targetNode) {
        visited.add(targetNode.id);
        queue.push(targetNode);
      }
    }
  }

  return { traversedNodes, validatorNodes, sinkNodes, computeNodes };
}

function validateAgainstDynamicSchema(
  eventMap: Record<string, unknown>,
  schema: SchemaField[],
  schemaName: string
): { errorCode: string; reason: string } | null {
  for (const field of schema) {
    const rawVal = eventMap[field.name];
    const upperType = field.type.toUpperCase();
    const desc = field.description || '';
    const descLower = desc.toLowerCase();

    const isMissing =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === 'string' && rawVal.trim().length === 0);

    if (isMissing) {
      if (!field.nullable) {
        return {
          errorCode: 'SCHEMA_MISSING_FIELD',
          reason: `Required field "${field.name}" (${field.type}) missing in ${schemaName}.`,
        };
      }
      continue;
    }

    if (
      upperType.includes('DECIMAL') ||
      upperType.includes('NUMERIC') ||
      upperType.includes('DOUBLE') ||
      upperType.includes('FLOAT') ||
      upperType.includes('INT')
    ) {
      const num = Number(rawVal);
      if (!Number.isFinite(num)) {
        return {
          errorCode: 'TYPE_MISMATCH',
          reason: `Field "${field.name}" expected ${field.type}, received "${String(rawVal)}".`,
        };
      }
      if (descLower.includes('positive') && num <= 0) {
        return {
          errorCode: 'TYPE_MISMATCH',
          reason: `Field "${field.name}" expected positive ${field.type}, received ${num}.`,
        };
      }
    } else if (upperType.includes('ENUM')) {
      const candidate = String(rawVal).trim().toUpperCase();
      if (desc.includes('|')) {
        const allowed = desc
          .split('|')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        if (allowed.length > 0 && !allowed.includes(candidate)) {
          return {
            errorCode: 'INVALID_ENUM',
            reason: `Field "${field.name}" expected ${allowed.join(' | ')}, received "${candidate}".`,
          };
        }
      }
    } else if (upperType.includes('TIMESTAMP')) {
      if (Number.isNaN(Date.parse(String(rawVal)))) {
        return {
          errorCode: 'TYPE_MISMATCH',
          reason: `Field "${field.name}" expected valid ISO timestamp, received "${String(rawVal)}".`,
        };
      }
    }

    if (field.name === 'currency' || desc.includes('ISO 4217')) {
      const code = String(rawVal).trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) {
        return {
          errorCode: 'SCHEMA_MISSING_FIELD',
          reason: `Field "${field.name}" expected 3-letter ISO 4217 code, received "${String(rawVal)}".`,
        };
      }
    }
  }

  return null;
}

export function evaluateEventThroughPipeline(
  event: IngestInputEvent,
  graph: PipelineGraph
): IngestEvaluationResult {
  const now = new Date();
  const timeShort = now.toTimeString().slice(0, 8);
  const tsFormatted = `${now.toISOString().slice(0, 10)} ${timeShort}`;
  const logs: ExecutionLogEntry[] = [];

  const startNode = resolveStartSourceNode(event, graph);
  const sourceTopic = startNode
    ? getNodeSourceKey(startNode)
    : event.source?.trim() || 'unwired-source';

  const path = startNode
    ? traverseDataPath(startNode, graph)
    : {
        traversedNodes: [],
        validatorNodes: graph.nodes.filter((n) => n.kind === 'schema-validator'),
        sinkNodes: [],
        computeNodes: [],
      };

  const eventMap: Record<string, unknown> = {
    order_id: event.order_id,
    customer_id: event.customer_id,
    total_amount: event.total_amount,
    currency: event.currency,
    status: event.status,
    order_timestamp: event.order_timestamp ?? now.toISOString(),
  };

  for (const validatorNode of path.validatorNodes) {
    const schemaName = validatorNode.config.schemaSubject || validatorNode.subtitle || 'order_v2_schema';
    const violation = validateAgainstDynamicSchema(eventMap, validatorNode.schema, schemaName);

    if (violation) {
      const dlqEdge = graph.edges.find(
        (e) => e.source === validatorNode.id && e.dataType === 'DLQ_ERRORS'
      );
      const dlqNode = dlqEdge ? graph.nodes.find((n) => n.id === dlqEdge.target) : undefined;
      const dlqDest = dlqNode
        ? dlqNode.config.topicOrTable || dlqNode.subtitle
        : 'platform-quarantine (no DLQ node wired)';

      const dlq: DlqMessage = {
        id: `dlq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: tsFormatted,
        sourceTopic,
        errorCode: violation.errorCode,
        reason: violation.reason,
        payload: eventMap,
      };

      logs.push({
        id: `log-dlq-${Date.now()}`,
        timestamp: timeShort,
        level: 'WARN',
        component: validatorNode.title.replace(/\s+/g, ''),
        message: `Quarantined (${violation.errorCode}) from ${sourceTopic} -> ${dlqDest}: ${violation.reason}`,
      });

      return {
        validRecord: null,
        dlqMessage: dlq,
        logs,
        traversedNodeIds: path.traversedNodes.map((n) => n.id),
        targetSinkNodeIds: [],
        matchedSourceNodeId: startNode?.id ?? null,
      };
    }
  }

  // Fallback baseline typing check when no schema-validator node is wired on the active path
  const orderId = typeof event.order_id === 'string' ? event.order_id.trim() : '';
  const customerId = typeof event.customer_id === 'string' ? event.customer_id.trim() : '';
  const currency = typeof event.currency === 'string' ? event.currency.trim().toUpperCase() : 'USD';
  const rawStatus = typeof event.status === 'string' ? event.status.trim().toUpperCase() : 'SUCCESS';
  const status: StreamRecord['status'] =
    rawStatus === 'PENDING' || rawStatus === 'REJECTED' ? rawStatus : 'SUCCESS';
  const amountNum = Number(event.total_amount);

  if (!orderId || !customerId || !Number.isFinite(amountNum) || amountNum <= 0) {
    const dlq: DlqMessage = {
      id: `dlq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: tsFormatted,
      sourceTopic,
      errorCode: !orderId || !customerId ? 'SCHEMA_MISSING_FIELD' : 'TYPE_MISMATCH',
      reason: 'Event failed baseline record validation (missing order_id/customer_id or non-positive amount).',
      payload: eventMap,
    };
    logs.push({
      id: `log-dlq-${Date.now()}`,
      timestamp: timeShort,
      level: 'WARN',
      component: 'StreamEngine',
      message: `Quarantined malformed event from ${sourceTopic} (no downstream acceptance).`,
    });
    return {
      validRecord: null,
      dlqMessage: dlq,
      logs,
      traversedNodeIds: path.traversedNodes.map((n) => n.id),
      targetSinkNodeIds: [],
      matchedSourceNodeId: startNode?.id ?? null,
    };
  }

  const validRecord: Omit<StreamRecord, 'id'> = {
    order_id: orderId,
    customer_id: customerId,
    total_amount: Number(amountNum.toFixed(2)),
    currency,
    status,
    timestamp: tsFormatted,
    source: sourceTopic,
  };

  const sinkNames = path.sinkNodes.map((n) => n.title);
  const pathSummary = path.traversedNodes.map((n) => n.title).join(' -> ');
  const primaryComponent =
    path.computeNodes[path.computeNodes.length - 1]?.title.replace(/\s+/g, '') ||
    startNode?.title.replace(/\s+/g, '') ||
    'StreamEngine';

  logs.push({
    id: `log-ok-${Date.now()}`,
    timestamp: timeShort,
    level: path.sinkNodes.length > 0 ? 'INFO' : 'WARN',
    component: primaryComponent,
    message:
      path.sinkNodes.length > 0
        ? `Routed ${orderId} ($${validRecord.total_amount.toFixed(2)} ${currency}) via [${pathSummary}] -> Sinks: ${sinkNames.join(', ')}.`
        : `Persisted ${orderId} to platform DB, but source "${sourceTopic}" has no downstream sink wired in DAG.`,
  });

  return {
    validRecord,
    dlqMessage: null,
    logs,
    traversedNodeIds: path.traversedNodes.map((n) => n.id),
    targetSinkNodeIds: path.sinkNodes.map((n) => n.id),
    matchedSourceNodeId: startNode?.id ?? null,
  };
}

function connectionTone(health: StackConnection['healthStatus']): NodeStatusTone {
  if (health === 'CONNECTED') return 'green';
  if (health === 'UNREACHABLE') return 'red';
  if (health === 'DEGRADED' || health === 'UNCONFIGURED') return 'amber';
  return 'neutral';
}

function matchesSourceNode(sourceStr: string | undefined, node: PipelineNode): boolean {
  if (!sourceStr) return false;
  const s = sourceStr.trim();
  const topic = getNodeSourceKey(node);
  const sub = node.subtitle.trim();
  return (
    s === topic ||
    s === sub ||
    s === node.id ||
    s === `replayed:${topic}` ||
    s === `replayed:${sub}`
  );
}

export function enrichGraphWithRealState(
  graph: PipelineGraph,
  records: StreamRecord[],
  dlqMessages: DlqMessage[],
  connections: StackConnection[]
): PipelineGraph {
  const connMap = new Map(connections.map((c) => [c.id, c]));
  const totalRecords = records.length;
  const totalDlq = dlqMessages.length;

  const sourceCountByNodeId = new Map<string, number>();
  for (const node of graph.nodes) {
    if (isDataSourceNode(node)) {
      const cnt =
        records.filter((r) => matchesSourceNode(r.source, node)).length +
        dlqMessages.filter((d) => matchesSourceNode(d.sourceTopic, node)).length;
      sourceCountByNodeId.set(node.id, cnt);
    }
  }

  const validatorCount = graph.nodes.filter((n) => n.kind === 'schema-validator').length;

  const nodes: PipelineNode[] = graph.nodes.map((node) => {
    const bound = node.config.connectionId ? connMap.get(node.config.connectionId) : undefined;
    const nextMetrics = { ...node.metrics };
    let statusLabel = node.statusLabel;
    let statusTone: NodeStatusTone = node.statusTone;

    if (bound) {
      statusLabel = bound.healthStatus;
      statusTone = connectionTone(bound.healthStatus);
      nextMetrics.latencyMs = bound.lastLatencyMs ?? undefined;
    } else if (
      node.kind !== 'schema-validator' &&
      node.kind !== 'dlq' &&
      node.kind !== 'config-source'
    ) {
      delete nextMetrics.latencyMs;
    }

    if (isDataSourceNode(node)) {
      const srcCount = sourceCountByNodeId.get(node.id) ?? 0;
      nextMetrics.primaryRateValue = srcCount;
      nextMetrics.primaryRateLabel = `${srcCount} events`;
    } else if (node.kind === 'stream-router') {
      const routed = totalRecords + totalDlq;
      nextMetrics.primaryRateValue = routed;
      nextMetrics.primaryRateLabel = `${routed} routed`;
      if (!bound) {
        statusLabel = graph.state === 'RUNNING' ? 'Routing Active' : 'Paused';
        statusTone = graph.state === 'RUNNING' ? 'green' : 'neutral';
      }
    } else if (node.kind === 'schema-validator') {
      nextMetrics.primaryRateValue = totalRecords;
      nextMetrics.primaryRateLabel = `${totalRecords} valid`;
      nextMetrics.secondaryMetricValue = `${totalDlq} quarantined`;
      nextMetrics.errorCountPerSec = totalDlq;
      statusLabel = totalDlq > 0 ? 'Contract Enforced' : 'Schema Clean';
      statusTone = 'green';
    } else if (
      node.kind === 'custom-function' ||
      node.kind === 'spark-streaming' ||
      node.kind === 'pyspark-sql' ||
      node.kind === 'window-watermark' ||
      node.kind === 'spark-ml-scoring' ||
      node.kind === 'spark-dedup' ||
      node.kind === 'stream-filter' ||
      node.kind === 'pii-masker' ||
      node.kind === 'backpressure-buffer' ||
      node.kind === 'rate-limiter' ||
      node.kind === 'micro-batch-coalescer' ||
      node.kind === 'circuit-breaker' ||
      node.kind === 'cdc-transform-mapper' ||
      node.kind === 'json-unnester' ||
      node.kind === 'idempotent-checkpoint' ||
      node.kind === 'postgres-lookup' ||
      node.kind === 'elasticsearch-percolator' ||
      node.kind === 'rabbitmq-dlx-router'
    ) {
      nextMetrics.primaryRateValue = totalRecords;
      nextMetrics.primaryRateLabel = `${totalRecords} records`;
      if (node.kind === 'spark-streaming') {
        const shortWin = node.config.windowRule.includes('Sliding')
          ? '5m sliding'
          : node.config.windowRule.split('(')[0];
        nextMetrics.secondaryMetricValue = `Window: ${shortWin} | Watermark: ${node.config.watermark.replace(' minutes', 'm')}`;
      }
    } else if (SINK_NODE_KINDS.has(node.kind)) {
      const unitLabel =
        node.kind === 'postgres-upsert'
          ? 'rows'
          : node.kind === 'elasticsearch-bulk'
            ? 'docs'
            : 'msgs';
      nextMetrics.primaryRateValue = totalRecords;
      nextMetrics.primaryRateLabel = `${totalRecords} ${unitLabel}`;
      nextMetrics.secondaryMetricLabel = 'Delivery';
      if (!bound) {
        nextMetrics.secondaryMetricValue = 'Platform DB only (No connector)';
      } else if (bound.healthStatus === 'CONNECTED') {
        nextMetrics.secondaryMetricValue = `External Sink LIVE (${bound.host})`;
      } else {
        nextMetrics.secondaryMetricValue = `Platform DB only (${bound.healthStatus})`;
      }
    } else if (node.kind === 'dlq') {
      nextMetrics.primaryRateValue = totalDlq;
      nextMetrics.primaryRateLabel = `${totalDlq} quarantined`;
      nextMetrics.errorCountPerSec = totalDlq;
      statusLabel = totalDlq > 0 ? 'Quarantine Active' : 'Queue Clear';
      statusTone = totalDlq > 0 ? 'red' : 'green';
    } else if (node.kind === 'live-tap' || node.kind === 'latency-slo-probe') {
      nextMetrics.primaryRateValue = totalRecords;
      nextMetrics.primaryRateLabel =
        node.kind === 'latency-slo-probe' ? `${totalRecords} probed` : `${totalRecords} sampled`;
    }

    return {
      ...node,
      subtitle: node.config.topicOrTable || node.config.indexTemplate || node.subtitle,
      statusLabel,
      statusTone,
      metrics: nextMetrics,
    };
  });

  const isRunning = graph.state === 'RUNNING';
  const edges = graph.edges.map((edge) => {
    let count = totalRecords;
    if (edge.dataType === 'DLQ_ERRORS') {
      count = totalDlq;
    } else if (edge.dataType === 'CONFIG_STREAM') {
      count = validatorCount;
    } else if (sourceCountByNodeId.has(edge.source)) {
      count = sourceCountByNodeId.get(edge.source) ?? 0;
    } else if (edge.dataType === 'RAW_EVENTS' || edge.dataType === 'CDC_CHANGELOG') {
      count = totalRecords + totalDlq;
    }

    const baseTag =
      edge.dataType === 'VALIDATED_RECORDS'
        ? 'VALID'
        : edge.dataType === 'AGGREGATED_METRICS'
          ? 'AGG'
          : edge.dataType === 'DLQ_ERRORS'
            ? 'DLQ'
            : edge.dataType === 'CONFIG_STREAM'
              ? 'CFG'
              : edge.dataType === 'CDC_CHANGELOG'
                ? 'CDC'
                : 'RAW';

    return {
      ...edge,
      ratePerSec: count,
      throughputLabel: count > 0 ? `${baseTag} · ${count}` : baseTag,
      animated: isRunning,
    };
  });

  return {
    ...graph,
    nodes,
    edges,
  };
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

  const recentAmounts = records
    .slice(0, 12)
    .reverse()
    .map((r) => Math.round(r.total_amount));
  const series = recentAmounts.length >= 2 ? recentAmounts : [0, totalProcessed];

  const connectedCount = connections.filter((c) => c.healthStatus === 'CONNECTED').length;
  const totalConnectors = connections.length;
  const connectorCoveragePct =
    totalConnectors > 0 ? Math.round((connectedCount / totalConnectors) * 100) : 0;
  const validAcceptancePct =
    totalProcessed + totalDlq > 0 ? Math.round((totalProcessed / totalObserved) * 100) : 0;

  return {
    throughputPerSec: totalProcessed,
    latencyMs: avgLatency,
    dlqAlertPercent: dlqPct,
    dlqRatePerSec: totalDlq,
    uptimeLabel: `${connectedCount}/${totalConnectors} connectors online`,
    consumerLag: totalDlq,
    sparkMemoryPct: validAcceptancePct,
    sparkCpuPct: connectorCoveragePct,
    throughputSeries: series,
    lagSeries: [totalDlq, totalDlq],
  };
}
