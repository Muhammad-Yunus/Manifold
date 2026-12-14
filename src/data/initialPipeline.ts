import type {
  NodeKind,
  NodePort,
  PaletteItem,
  PipelineEdge,
  PipelineGraph,
  PipelineNode,
  PipelineTemplateId,
  SchemaField,
  StudioSettings,
} from '../types/pipeline';

export const CLUSTERS = [
  '[Production-K8s]',
  '[Staging-EKS-West]',
  '[EU-Central-Spark]',
  '[Dev-Local-Minikube]',
];

export const PALETTE_GROUPS: {
  id: string;
  label: string;
  items: PaletteItem[];
}[] = [
  {
    id: 'brokers',
    label: 'LOG STREAMS & BROKERS',
    items: [
      {
        kind: 'kafka-consumer',
        category: 'brokers',
        label: 'Kafka Consumer',
        badgeText: 'LOG STREAM',
        accentColor: '#7C3AED',
        defaultSubtitle: 'events.stream.in',
        defaultStatusLabel: 'Bound to Connector',
        defaultStatusTone: 'green',
        inputs: [],
        outputs: [
          { id: 'raw_events', label: 'raw_events', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'decode_dlq', label: 'decode_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'rabbitmq-ingest',
        category: 'brokers',
        label: 'RabbitMQ Ingest',
        badgeText: 'MESSAGE QUEUE',
        accentColor: '#EA580C',
        defaultSubtitle: 'partner_queue_events',
        defaultStatusLabel: 'Bound to Connector',
        defaultStatusTone: 'green',
        inputs: [],
        outputs: [
          { id: 'raw_events', label: 'raw_events', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'decode_dlq', label: 'decode_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'kafka-producer',
        category: 'brokers',
        label: 'Kafka Producer',
        badgeText: 'LOG SINK',
        accentColor: '#7C3AED',
        defaultSubtitle: 'orders.enriched.out',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'events_in',
            label: 'events_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [],
      },
      {
        kind: 'rabbitmq-publish',
        category: 'brokers',
        label: 'RabbitMQ Publish',
        badgeText: 'QUEUE SINK',
        accentColor: '#EA580C',
        defaultSubtitle: 'notifications.dispatch',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'messages_in',
            label: 'messages_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS'],
          },
        ],
        outputs: [],
      },
      {
        kind: 'kafka-connect-cdc',
        category: 'brokers',
        label: 'Kafka Connect CDC',
        badgeText: 'DEBEZIUM SOURCE',
        accentColor: '#7C3AED',
        defaultSubtitle: 'dbserver1.public.orders',
        defaultStatusLabel: 'Connector Ready',
        defaultStatusTone: 'green',
        inputs: [],
        outputs: [
          { id: 'cdc_events', label: 'cdc_events', direction: 'output', dataType: 'CDC_CHANGELOG' },
          { id: 'raw_snapshot', label: 'snapshot_raw', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'connect_dlq', label: 'connect_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'rabbitmq-dlx-router',
        category: 'brokers',
        label: 'RabbitMQ DLX Retry',
        badgeText: 'RETRY EXCHANGE',
        accentColor: '#EA580C',
        defaultSubtitle: 'orders.dlx.retry_5m',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'amber',
        inputs: [
          {
            id: 'dlq_in',
            label: 'dlq_in',
            direction: 'input',
            dataType: 'DLQ_ERRORS',
            acceptedTypes: ['DLQ_ERRORS'],
          },
        ],
        outputs: [
          { id: 'retry_out', label: 'retry_raw', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'exhausted_dlq', label: 'exhausted_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
    ],
  },
  {
    id: 'compute',
    label: 'COMPUTE & CUSTOM LOGIC',
    items: [
      {
        kind: 'custom-function',
        category: 'compute',
        label: 'Custom Script / Function',
        badgeText: 'FUNCTION BRIDGE',
        accentColor: '#D97706',
        defaultSubtitle: 'transform_and_bridge',
        defaultStatusLabel: 'Script Ready',
        defaultStatusTone: 'amber',
        inputs: [
          {
            id: 'msg_in',
            label: 'msg_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: [
              'RAW_EVENTS',
              'VALIDATED_RECORDS',
              'AGGREGATED_METRICS',
              'CDC_CHANGELOG',
              'DLQ_ERRORS',
            ],
          },
          {
            id: 'cfg_in',
            label: 'cfg_in',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'out_valid', label: 'out_1 (valid)', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'out_raw', label: 'out_2 (raw)', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'out_metrics', label: 'out_3 (agg)', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'out_cdc', label: 'out_4 (cdc)', direction: 'output', dataType: 'CDC_CHANGELOG' },
          { id: 'out_dlq', label: 'err_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'spark-streaming',
        category: 'compute',
        label: 'Spark Structured Streaming',
        badgeText: 'STATEFUL COMPUTE',
        accentColor: '#6B4CE6',
        defaultSubtitle: 'Streaming Aggregator',
        defaultStatusLabel: 'Configured (Spark K8s)',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'records_in',
            label: 'records_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['VALIDATED_RECORDS', 'RAW_EVENTS', 'CDC_CHANGELOG'],
          },
          {
            id: 'rules_cfg',
            label: 'rules_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'agg_metrics', label: 'agg_metrics', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'enriched_events', label: 'enriched_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'late_dlq', label: 'late_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'window-watermark',
        category: 'compute',
        label: 'Window & Watermark',
        badgeText: 'TIME WINDOW',
        accentColor: '#4F46E5',
        defaultSubtitle: '5m tumbling / 2m late',
        defaultStatusLabel: 'Active',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'stream_in',
            label: 'stream_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['VALIDATED_RECORDS', 'RAW_EVENTS'],
          },
        ],
        outputs: [
          { id: 'windowed_out', label: 'windowed_out', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'late_events', label: 'late_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'pyspark-sql',
        category: 'compute',
        label: 'PySpark SQL Transform',
        badgeText: 'SQL ENGINE',
        accentColor: '#7C3AED',
        defaultSubtitle: 'sql_projection_stage',
        defaultStatusLabel: 'Compiled',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'df_in',
            label: 'df_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'CDC_CHANGELOG'],
          },
          {
            id: 'config_in',
            label: 'config_in',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'df_out', label: 'df_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'agg_out', label: 'agg_out', direction: 'output', dataType: 'AGGREGATED_METRICS' },
        ],
      },
      {
        kind: 'stream-router',
        category: 'compute',
        label: 'Stream Joiner / Router',
        badgeText: 'UNION',
        accentColor: '#5B46E0',
        defaultSubtitle: 'Multi-Stream Router',
        defaultStatusLabel: 'Active',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'primary_in',
            label: 'primary_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
          },
          {
            id: 'secondary_in',
            label: 'secondary_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
          },
          {
            id: 'route_cfg',
            label: 'route_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'unified_out', label: 'unified_stream', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'audit_tap', label: 'audit_tap', direction: 'output', dataType: 'RAW_EVENTS' },
        ],
      },
      {
        kind: 'schema-validator',
        category: 'compute',
        label: 'Schema Validator',
        badgeText: 'CONTRACT',
        accentColor: '#0D9488',
        defaultSubtitle: 'avro_contract_v2',
        defaultStatusLabel: 'Contract Active',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'raw_in',
            label: 'raw_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
          },
          {
            id: 'schema_cfg',
            label: 'schema_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'valid_out', label: 'valid_records', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'rejected_dlq', label: 'rejected_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'spark-ml-scoring',
        category: 'compute',
        label: 'Spark MLlib Scoring',
        badgeText: 'ML INFERENCE',
        accentColor: '#E25A1C',
        defaultSubtitle: 'fraud_risk_gbt_v3',
        defaultStatusLabel: 'Model Loaded',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'features_in',
            label: 'features_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['VALIDATED_RECORDS', 'AGGREGATED_METRICS'],
          },
          {
            id: 'model_cfg',
            label: 'model_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'scored_out', label: 'scored_records', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'risk_metrics', label: 'risk_metrics', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'high_risk_dlq', label: 'high_risk_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'spark-dedup',
        category: 'compute',
        label: 'Spark Deduplicator',
        badgeText: 'WATERMARK DEDUP',
        accentColor: '#E25A1C',
        defaultSubtitle: 'dedup_order_id_15m',
        defaultStatusLabel: 'State Store Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'events_in',
            label: 'events_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'unique_out', label: 'unique_stream', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'dup_dlq', label: 'duplicate_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'stream-filter',
        category: 'compute',
        label: 'Stream Filter / Split',
        badgeText: 'PREDICATE SPLIT',
        accentColor: '#7C3AED',
        defaultSubtitle: 'amount_gt_zero_filter',
        defaultStatusLabel: 'Active',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'stream_in',
            label: 'stream_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
          {
            id: 'filter_cfg',
            label: 'filter_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'matched_out', label: 'matched_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'unmatched_dlq', label: 'dropped_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'pii-masker',
        category: 'compute',
        label: 'PII Field Masker',
        badgeText: 'PRIVACY GUARD',
        accentColor: '#0F766E',
        defaultSubtitle: 'sha256_customer_pii',
        defaultStatusLabel: 'Masking Enforced',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'records_in',
            label: 'records_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'masked_out', label: 'masked_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
        ],
      },
    ],
  },
  {
    id: 'resilience',
    label: 'FLOW CONTROL & BACKPRESSURE',
    items: [
      {
        kind: 'backpressure-buffer',
        category: 'resilience',
        label: 'Backpressure Buffer / Spill',
        badgeText: 'FLOW CONTROL',
        accentColor: '#6B4CE6',
        defaultSubtitle: 'bounded_ring_50k',
        defaultStatusLabel: 'Pacing Active',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'burst_in',
            label: 'burst_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'paced_out', label: 'paced_valid', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'spill_raw', label: 'spill_raw', direction: 'output', dataType: 'RAW_EVENTS' },
          { id: 'overflow_dlq', label: 'overflow_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'rate-limiter',
        category: 'resilience',
        label: 'Token Bucket Rate Limiter',
        badgeText: 'THROTTLE',
        accentColor: '#4F46E5',
        defaultSubtitle: 'max_500_eps_sink',
        defaultStatusLabel: 'Throttling Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'stream_in',
            label: 'stream_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'CDC_CHANGELOG'],
          },
          {
            id: 'quota_cfg',
            label: 'quota_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'throttled_out', label: 'throttled_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'shed_dlq', label: 'shed_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'micro-batch-coalescer',
        category: 'resilience',
        label: 'Micro-Batch Coalescer',
        badgeText: 'BATCH BUFFER',
        accentColor: '#2563EB',
        defaultSubtitle: 'flush_2000rows_or_1s',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'events_in',
            label: 'events_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'batch_metrics', label: 'batch_metrics', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'batch_valid', label: 'batch_records', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'flush_dlq', label: 'flush_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'circuit-breaker',
        category: 'resilience',
        label: 'Sink Circuit Breaker',
        badgeText: 'RESILIENCE',
        accentColor: '#E11D48',
        defaultSubtitle: 'cb_5errors_open_30s',
        defaultStatusLabel: 'Closed (Healthy)',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'traffic_in',
            label: 'traffic_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'protected_out', label: 'protected_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'fallback_dlq', label: 'fallback_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
    ],
  },
  {
    id: 'etl',
    label: 'ETL & DB-TO-DB BRIDGES',
    items: [
      {
        kind: 'cdc-transform-mapper',
        category: 'etl',
        label: 'CDC-to-SQL Upsert Mapper',
        badgeText: 'DB SYNC BRIDGE',
        accentColor: '#0D9488',
        defaultSubtitle: 'debezium_to_target_row',
        defaultStatusLabel: 'Mapper Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'cdc_in',
            label: 'cdc_in',
            direction: 'input',
            dataType: 'CDC_CHANGELOG',
            acceptedTypes: ['CDC_CHANGELOG', 'RAW_EVENTS'],
          },
          {
            id: 'mapping_cfg',
            label: 'mapping_cfg',
            direction: 'input',
            dataType: 'CONFIG_STREAM',
            acceptedTypes: ['CONFIG_STREAM'],
          },
        ],
        outputs: [
          { id: 'mapped_rows', label: 'mapped_rows', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'tombstone_cdc', label: 'deletes_cdc', direction: 'output', dataType: 'CDC_CHANGELOG' },
          { id: 'map_dlq', label: 'map_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'json-unnester',
        category: 'etl',
        label: 'JSON Flattener / Explode',
        badgeText: 'ETL UNNEST',
        accentColor: '#059669',
        defaultSubtitle: 'explode_line_items',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'nested_in',
            label: 'nested_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'flat_out', label: 'flat_records', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'parse_dlq', label: 'parse_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'idempotent-checkpoint',
        category: 'etl',
        label: 'Idempotent Key Guard',
        badgeText: 'EXACTLY-ONCE',
        accentColor: '#4338CA',
        defaultSubtitle: 'tx_id_dedup_ledger',
        defaultStatusLabel: 'Fence Active',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'events_in',
            label: 'events_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'committed_out', label: 'committed_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'dup_dlq', label: 'replayed_dup_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
    ],
  },
  {
    id: 'storage',
    label: 'DATABASES, SEARCH & SINKS',
    items: [
      {
        kind: 'postgres-upsert',
        category: 'storage',
        label: 'PostgreSQL Upsert Sink',
        badgeText: 'RELATIONAL STORE',
        accentColor: '#2563EB',
        defaultSubtitle: 'analytics_orders',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'upsert_in',
            label: 'upsert_rows',
            direction: 'input',
            dataType: 'AGGREGATED_METRICS',
            acceptedTypes: ['AGGREGATED_METRICS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
          },
        ],
        outputs: [
          { id: 'write_dlq', label: 'write_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'elasticsearch-bulk',
        category: 'storage',
        label: 'Elasticsearch Bulk Sink',
        badgeText: 'SEARCH INDEX',
        accentColor: '#0891B2',
        defaultSubtitle: 'orders-search-v2',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'green',
        inputs: [
          {
            id: 'bulk_in',
            label: 'bulk_docs',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['VALIDATED_RECORDS', 'AGGREGATED_METRICS'],
          },
        ],
        outputs: [
          { id: 'bulk_dlq', label: 'bulk_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'postgres-cdc',
        category: 'storage',
        label: 'PostgreSQL Source (CDC)',
        badgeText: 'DEBEZIUM CDC',
        accentColor: '#2563EB',
        defaultSubtitle: 'public.customers_wal',
        defaultStatusLabel: 'Awaiting Probe',
        defaultStatusTone: 'neutral',
        inputs: [],
        outputs: [
          { id: 'wal_stream', label: 'wal_events', direction: 'output', dataType: 'CDC_CHANGELOG' },
          { id: 'config_sync', label: 'config_sync', direction: 'output', dataType: 'CONFIG_STREAM' },
        ],
      },
      {
        kind: 'postgres-lookup',
        category: 'storage',
        label: 'PostgreSQL Enrichment Lookup',
        badgeText: 'JDBC LOOKUP',
        accentColor: '#336791',
        defaultSubtitle: 'public.customers_dim',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'stream_in',
            label: 'stream_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS'],
          },
        ],
        outputs: [
          { id: 'enriched_out', label: 'enriched_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
          { id: 'miss_dlq', label: 'lookup_miss_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'elasticsearch-percolator',
        category: 'storage',
        label: 'Elasticsearch Percolator',
        badgeText: 'ALERT QUERY',
        accentColor: '#0891B2',
        defaultSubtitle: 'fraud-percolate-rules',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'docs_in',
            label: 'docs_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['VALIDATED_RECORDS', 'AGGREGATED_METRICS'],
          },
        ],
        outputs: [
          { id: 'alerts_out', label: 'matched_alerts', direction: 'output', dataType: 'AGGREGATED_METRICS' },
          { id: 'percolate_dlq', label: 'percolate_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'webhook-http-sink',
        category: 'storage',
        label: 'HTTP / Webhook Dispatch Sink',
        badgeText: 'API SINK',
        accentColor: '#0284C7',
        defaultSubtitle: 'https://api.internal/webhooks/orders',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'payload_in',
            label: 'payload_in',
            direction: 'input',
            dataType: 'VALIDATED_RECORDS',
            acceptedTypes: ['RAW_EVENTS', 'VALIDATED_RECORDS', 'AGGREGATED_METRICS', 'DLQ_ERRORS'],
          },
        ],
        outputs: [
          { id: 'http_dlq', label: 'http_retry_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
      {
        kind: 'config-source',
        category: 'compute',
        label: 'Rules / Config Broadcast',
        badgeText: 'CONFIG STREAM',
        accentColor: '#D97706',
        defaultSubtitle: 'routing_and_fraud_rules',
        defaultStatusLabel: 'Broadcast Ready',
        defaultStatusTone: 'amber',
        inputs: [],
        outputs: [
          { id: 'rules_cfg', label: 'rules_cfg', direction: 'output', dataType: 'CONFIG_STREAM' },
          { id: 'schema_cfg', label: 'schema_cfg', direction: 'output', dataType: 'CONFIG_STREAM' },
        ],
      },
    ],
  },
  {
    id: 'observability',
    label: 'OBSERVABILITY',
    items: [
      {
        kind: 'dlq',
        category: 'observability',
        label: 'Dead Letter Queue (DLQ)',
        badgeText: 'QUARANTINE',
        accentColor: '#DC2626',
        defaultSubtitle: 'pipeline-dlq-topic',
        defaultStatusLabel: 'Monitoring',
        defaultStatusTone: 'red',
        inputs: [
          {
            id: 'quarantine_in',
            label: 'quarantine_in',
            direction: 'input',
            dataType: 'DLQ_ERRORS',
            acceptedTypes: ['DLQ_ERRORS'],
          },
        ],
        outputs: [
          { id: 'replay_out', label: 'replay_out', direction: 'output', dataType: 'RAW_EVENTS' },
        ],
      },
      {
        kind: 'live-tap',
        category: 'observability',
        label: 'Live Data Inspector / Tap',
        badgeText: 'WIRE TAP',
        accentColor: '#6B4CE6',
        defaultSubtitle: 'sample_stream_tap',
        defaultStatusLabel: 'Ready',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'tap_in',
            label: 'tap_in',
            direction: 'input',
            dataType: 'RAW_EVENTS',
            acceptedTypes: [
              'RAW_EVENTS',
              'VALIDATED_RECORDS',
              'AGGREGATED_METRICS',
              'DLQ_ERRORS',
              'CONFIG_STREAM',
              'CDC_CHANGELOG',
            ],
          },
        ],
        outputs: [],
      },
      {
        kind: 'latency-slo-probe',
        category: 'observability',
        label: 'Latency & SLO Probe',
        badgeText: 'SLO MONITOR',
        accentColor: '#2563EB',
        defaultSubtitle: 'p99_under_150ms',
        defaultStatusLabel: 'Monitoring',
        defaultStatusTone: 'blue',
        inputs: [
          {
            id: 'probe_in',
            label: 'probe_in',
            direction: 'input',
            dataType: 'AGGREGATED_METRICS',
            acceptedTypes: [
              'RAW_EVENTS',
              'VALIDATED_RECORDS',
              'AGGREGATED_METRICS',
              'CDC_CHANGELOG',
            ],
          },
        ],
        outputs: [
          { id: 'slo_breach_dlq', label: 'slo_breach_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
        ],
      },
    ],
  },
];

export const ORDER_V2_SCHEMA: SchemaField[] = [
  { name: 'order_id', type: 'STRING', nullable: false, description: 'Unique order identifier (ORD-*)' },
  { name: 'customer_id', type: 'STRING', nullable: false, description: 'Primary customer key (CUST-*)' },
  { name: 'total_amount', type: 'DECIMAL(12,2)', nullable: false, description: 'Positive order amount in USD' },
  { name: 'currency', type: 'STRING', nullable: false, description: 'ISO 4217 currency code (e.g. USD)' },
  { name: 'status', type: 'ENUM', nullable: false, description: 'SUCCESS | PENDING | REJECTED' },
  { name: 'order_timestamp', type: 'TIMESTAMP', nullable: false, description: 'Event time watermark column' },
];

export const INITIAL_PIPELINE: PipelineGraph = {
  id: 'ecom-order-flow-prod',
  name: 'E-Commerce Order Flow [PROD]',
  environment: 'Production',
  breadcrumb: ['Pipelines', 'Production', 'E-Commerce Order Flow [PROD]'],
  version: 'v2.4.1',
  cluster: '[Production-K8s]',
  state: 'RUNNING',
  updatedAt: '2026-12-13T05:20:00Z',
  nodes: [
    {
      id: 'kafka-in-1',
      kind: 'kafka-consumer',
      category: 'brokers',
      title: 'Kafka Consumer',
      subtitle: 'orders.ecom.prod',
      badgeText: 'LOG STREAM',
      accentColor: '#7C3AED',
      position: { x: 32, y: 72 },
      statusLabel: 'UNCONFIGURED',
      statusTone: 'amber',
      inputs: [],
      outputs: [
        { id: 'raw_events', label: 'raw_events', direction: 'output', dataType: 'RAW_EVENTS' },
        { id: 'decode_dlq', label: 'decode_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 events',
        primaryRateValue: 0,
        primaryRateUnit: 'events',
        secondaryMetricLabel: 'Topic',
        secondaryMetricValue: 'orders.ecom.prod',
      },
      config: {
        trigger: 'Continuous (Low-latency)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'N/A (Source)',
        sqlExpression:
          '-- Kafka source subscription\nSUBSCRIBE TOPIC "orders.ecom.prod"\nWITH (startingOffsets = "latest", maxOffsetsPerTrigger = 50000);',
        clusterTarget: 'kafka-prod-brokers-01..06',
        connectionId: 'conn-kafka-prod',
        topicOrTable: 'orders.ecom.prod',
        consumerGroup: 'manifold-ecom-ingest-v2',
        parallelism: 12,
      },
      schema: ORDER_V2_SCHEMA,
    },
    {
      id: 'rabbit-in-1',
      kind: 'rabbitmq-ingest',
      category: 'brokers',
      title: 'RabbitMQ Ingest',
      subtitle: 'partner_order_events',
      badgeText: 'MESSAGE QUEUE',
      accentColor: '#EA580C',
      position: { x: 32, y: 312 },
      statusLabel: 'UNCONFIGURED',
      statusTone: 'amber',
      inputs: [],
      outputs: [
        { id: 'raw_events', label: 'raw_events', direction: 'output', dataType: 'RAW_EVENTS' },
        { id: 'decode_dlq', label: 'decode_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 events',
        primaryRateValue: 0,
        primaryRateUnit: 'events',
        secondaryMetricLabel: 'Queue',
        secondaryMetricValue: 'partner_order_events',
      },
      config: {
        trigger: 'AMQP Prefetch (2500)',
        eventTimeColumn: 'order_timestamp',
        watermark: '5 minutes',
        windowRule: 'N/A (Queue Source)',
        sqlExpression:
          '-- RabbitMQ AMQP consumer binding\nCONSUME QUEUE "partner_order_events"\nEXCHANGE "ecom.partners.topic" ROUTING_KEY "order.#";',
        clusterTarget: 'rmq-cluster-prod-east',
        connectionId: 'conn-rabbitmq-prod',
        topicOrTable: 'partner_order_events',
        consumerGroup: 'rmq-partner-bridge',
        parallelism: 6,
      },
      schema: ORDER_V2_SCHEMA,
    },
    {
      id: 'router-1',
      kind: 'stream-router',
      category: 'compute',
      title: 'Stream Router',
      subtitle: 'Ingest Router',
      badgeText: 'UNION',
      accentColor: '#5B46E0',
      position: { x: 306, y: 184 },
      statusLabel: 'Kafka + RabbitMQ',
      statusTone: 'neutral',
      inputs: [
        {
          id: 'primary_in',
          label: 'kafka_in',
          direction: 'input',
          dataType: 'RAW_EVENTS',
          acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
        },
        {
          id: 'secondary_in',
          label: 'rmq_in',
          direction: 'input',
          dataType: 'RAW_EVENTS',
          acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
        },
        {
          id: 'route_cfg',
          label: 'route_cfg',
          direction: 'input',
          dataType: 'CONFIG_STREAM',
          acceptedTypes: ['CONFIG_STREAM'],
        },
      ],
      outputs: [
        { id: 'unified_out', label: 'unified_stream', direction: 'output', dataType: 'RAW_EVENTS' },
      ],
      metrics: {
        primaryRateLabel: '0 events',
        primaryRateValue: 0,
        primaryRateUnit: 'events',
        secondaryMetricLabel: 'Inputs',
        secondaryMetricValue: '2 streams',
      },
      config: {
        trigger: 'Micro-batch (2s interval)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'UnionByName(allowMissingColumns=true)',
        sqlExpression:
          'SELECT order_id, customer_id, total_amount, currency, status, order_timestamp\nFROM kafka_orders\nUNION ALL\nSELECT order_id, customer_id, total_amount, currency, status, order_timestamp\nFROM rabbitmq_partner_orders;',
        clusterTarget: 'k8s-spark-cluster-02',
        connectionId: 'conn-spark-prod',
        parallelism: 8,
      },
      schema: ORDER_V2_SCHEMA,
    },
    {
      id: 'validator-1',
      kind: 'schema-validator',
      category: 'compute',
      title: 'Schema Validator',
      subtitle: 'order_v2_schema',
      badgeText: 'CONTRACT',
      accentColor: '#0D9488',
      position: { x: 584, y: 184 },
      statusLabel: 'Contract Enforced',
      statusTone: 'green',
      inputs: [
        {
          id: 'raw_in',
          label: 'raw_in',
          direction: 'input',
          dataType: 'RAW_EVENTS',
          acceptedTypes: ['RAW_EVENTS', 'CDC_CHANGELOG'],
        },
        {
          id: 'schema_cfg',
          label: 'schema_cfg',
          direction: 'input',
          dataType: 'CONFIG_STREAM',
          acceptedTypes: ['CONFIG_STREAM'],
        },
      ],
      outputs: [
        { id: 'valid_out', label: 'valid_records', direction: 'output', dataType: 'VALIDATED_RECORDS' },
        { id: 'rejected_dlq', label: 'rejected_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 validated',
        primaryRateValue: 0,
        primaryRateUnit: 'validated',
        secondaryMetricLabel: 'Rejected',
        secondaryMetricValue: '0 quarantined',
        errorCountPerSec: 0,
      },
      config: {
        trigger: 'Micro-batch (2s interval)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'Strict Avro Compatibility (BACKWARD)',
        sqlExpression:
          '-- Enforce schema contract order_v2_schema (rev 14)\nVALIDATE RECORD AGAINST SCHEMA "order_v2_schema"\nON VIOLATION ROUTE TO "order-dlq-quarantine";',
        clusterTarget: 'schema-registry-prod-01',
        schemaSubject: 'orders.ecom.prod-value',
        parallelism: 8,
      },
      schema: ORDER_V2_SCHEMA,
    },
    {
      id: 'spark-agg-1',
      kind: 'spark-streaming',
      category: 'compute',
      title: 'Spark Streaming Aggregator',
      subtitle: 'Order Aggregator & Fraud Scan',
      badgeText: 'STATEFUL COMPUTE',
      accentColor: '#6B4CE6',
      position: { x: 868, y: 74 },
      statusLabel: 'UNCONFIGURED',
      statusTone: 'amber',
      inputs: [
        {
          id: 'records_in',
          label: 'valid_records',
          direction: 'input',
          dataType: 'VALIDATED_RECORDS',
          acceptedTypes: ['VALIDATED_RECORDS', 'RAW_EVENTS', 'CDC_CHANGELOG'],
        },
        {
          id: 'rules_cfg',
          label: 'fraud_rules',
          direction: 'input',
          dataType: 'CONFIG_STREAM',
          acceptedTypes: ['CONFIG_STREAM'],
        },
      ],
      outputs: [
        { id: 'agg_metrics', label: 'agg_metrics', direction: 'output', dataType: 'AGGREGATED_METRICS' },
        { id: 'enriched_events', label: 'enriched_out', direction: 'output', dataType: 'VALIDATED_RECORDS' },
        { id: 'late_dlq', label: 'late_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 records',
        primaryRateValue: 0,
        primaryRateUnit: 'records',
        secondaryMetricLabel: 'Window',
        secondaryMetricValue: 'Window: 5m sliding | Watermark: 10m',
      },
      config: {
        trigger: 'Micro-batch (2s interval)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'SlidingWindow(5 min, 1 min)',
        sqlExpression: `SELECT customer_id,\n  sum(total_amount) AS total,\n  count(*) AS count\nFROM stream\nGROUP BY customer_id, window`,
        clusterTarget: 'k8s-spark-cluster-02',
        connectionId: 'conn-spark-prod',
        parallelism: 16,
        checkpointInterval: '10s (S3 RocksDB)',
      },
      schema: [
        { name: 'customer_id', type: 'STRING', nullable: false, description: 'Partition aggregation key' },
        { name: 'window', type: 'STRUCT<start, end>', nullable: false, description: '5m sliding / 1m slide interval' },
        { name: 'total', type: 'DECIMAL(14,2)', nullable: false, description: 'Windowed total order spend' },
        { name: 'count', type: 'BIGINT', nullable: false, description: 'Order velocity per customer window' },
      ],
    },
    {
      id: 'dlq-1',
      kind: 'dlq',
      category: 'observability',
      title: 'Dead Letter Queue',
      subtitle: 'order-dlq-quarantine',
      badgeText: 'QUARANTINE',
      accentColor: '#DC2626',
      position: { x: 874, y: 344 },
      statusLabel: 'Quarantine Active',
      statusTone: 'red',
      hasActionButton: 'Inspect / Replay',
      inputs: [
        {
          id: 'quarantine_in',
          label: 'dlq_errors',
          direction: 'input',
          dataType: 'DLQ_ERRORS',
          acceptedTypes: ['DLQ_ERRORS'],
        },
      ],
      outputs: [
        { id: 'replay_out', label: 'replay_raw', direction: 'output', dataType: 'RAW_EVENTS' },
      ],
      metrics: {
        primaryRateLabel: '2 quarantined',
        primaryRateValue: 2,
        primaryRateUnit: 'quarantined',
        secondaryMetricLabel: 'Retention',
        secondaryMetricValue: '14 days encrypted',
        errorCountPerSec: 2,
      },
      config: {
        trigger: 'Immediate Quarantine',
        eventTimeColumn: 'order_timestamp',
        watermark: 'N/A',
        windowRule: 'Preserve Raw Envelope + Error Trace',
        sqlExpression:
          '-- Quarantine topic sink\nINSERT INTO dlq_order_quarantine\nSELECT raw_payload, validation_error, ingested_at\nFROM invalid_stream;',
        clusterTarget: 'kafka-prod-brokers-01..06',
        connectionId: 'conn-kafka-prod',
        topicOrTable: 'order-dlq-quarantine',
        retentionPolicy: '14 days (compact + delete)',
      },
      schema: [
        { name: 'raw_payload', type: 'JSON', nullable: false, description: 'Unmodified malformed payload' },
        { name: 'validation_error', type: 'STRING', nullable: false, description: 'Schema or type violation reason' },
        { name: 'ingested_at', type: 'TIMESTAMP', nullable: false, description: 'Quarantine arrival timestamp' },
      ],
    },
    {
      id: 'pg-sink-1',
      kind: 'postgres-upsert',
      category: 'storage',
      title: 'PostgreSQL Sink',
      subtitle: 'orders_summary',
      badgeText: 'RELATIONAL STORE',
      accentColor: '#2563EB',
      position: { x: 1188, y: 42 },
      statusLabel: 'UNCONFIGURED',
      statusTone: 'amber',
      inputs: [
        {
          id: 'upsert_in',
          label: 'agg_rows',
          direction: 'input',
          dataType: 'AGGREGATED_METRICS',
          acceptedTypes: ['AGGREGATED_METRICS', 'VALIDATED_RECORDS', 'CDC_CHANGELOG'],
        },
      ],
      outputs: [
        { id: 'write_dlq', label: 'write_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 rows',
        primaryRateValue: 0,
        primaryRateUnit: 'rows',
        secondaryMetricLabel: 'Mode',
        secondaryMetricValue: 'UPSERT ON CONFLICT',
      },
      config: {
        trigger: 'Micro-batch (2s interval)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'Batch Upsert (size: 2,000)',
        sqlExpression: `INSERT INTO public.orders_summary (customer_id, window_start, total, order_count)\nVALUES ($1, $2, $3, $4)\nON CONFLICT (customer_id, window_start)\nDO UPDATE SET total = EXCLUDED.total, order_count = EXCLUDED.order_count;`,
        clusterTarget: 'pg-prod-primary-rds.internal:5432',
        connectionId: 'conn-postgres-prod',
        topicOrTable: 'public.orders_summary',
        upsertConflictKey: 'customer_id, window_start',
        batchSize: 2000,
      },
      schema: [
        { name: 'customer_id', type: 'VARCHAR(32)', nullable: false, description: 'Primary composite key' },
        { name: 'window_start', type: 'TIMESTAMPTZ', nullable: false, description: 'Window start composite key' },
        { name: 'total', type: 'NUMERIC(14,2)', nullable: false, description: 'Upserted customer window spend' },
        { name: 'order_count', type: 'INTEGER', nullable: false, description: 'Upserted order count' },
      ],
    },
    {
      id: 'es-sink-1',
      kind: 'elasticsearch-bulk',
      category: 'storage',
      title: 'Elasticsearch Bulk',
      subtitle: 'order-analytics-v2',
      badgeText: 'SEARCH INDEX',
      accentColor: '#0891B2',
      position: { x: 1188, y: 244 },
      statusLabel: 'UNCONFIGURED',
      statusTone: 'amber',
      inputs: [
        {
          id: 'bulk_in',
          label: 'bulk_docs',
          direction: 'input',
          dataType: 'VALIDATED_RECORDS',
          acceptedTypes: ['VALIDATED_RECORDS', 'AGGREGATED_METRICS'],
        },
      ],
      outputs: [
        { id: 'bulk_dlq', label: 'bulk_dlq', direction: 'output', dataType: 'DLQ_ERRORS' },
      ],
      metrics: {
        primaryRateLabel: '0 docs',
        primaryRateValue: 0,
        primaryRateUnit: 'docs',
        secondaryMetricLabel: 'Mode',
        secondaryMetricValue: 'Bulk Write',
      },
      config: {
        trigger: 'Bulk Flush (5MB / 1s)',
        eventTimeColumn: 'order_timestamp',
        watermark: '10 minutes',
        windowRule: 'ILM Hot-Warm Rollover (50GB)',
        sqlExpression: `POST /order-analytics-v2/_bulk\n{ "index": { "_id": "{{order_id}}" } }\n{ "customer_id": "{{customer_id}}", "total": {{total}}, "status": "{{status}}" }`,
        clusterTarget: 'es-analytics-prod.internal:9200',
        connectionId: 'conn-elastic-prod',
        indexTemplate: 'order-analytics-v2',
        batchSize: 5000,
      },
      schema: ORDER_V2_SCHEMA,
    },
  ],
  edges: [
    {
      id: 'e-kafka-router',
      source: 'kafka-in-1',
      sourcePortId: 'raw_events',
      target: 'router-1',
      targetPortId: 'primary_in',
      dataType: 'RAW_EVENTS',
      throughputLabel: 'RAW_EVENTS',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
    {
      id: 'e-rabbit-router',
      source: 'rabbit-in-1',
      sourcePortId: 'raw_events',
      target: 'router-1',
      targetPortId: 'secondary_in',
      dataType: 'RAW_EVENTS',
      throughputLabel: 'RAW_EVENTS',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
    {
      id: 'e-router-validator',
      source: 'router-1',
      sourcePortId: 'unified_out',
      target: 'validator-1',
      targetPortId: 'raw_in',
      dataType: 'RAW_EVENTS',
      throughputLabel: 'RAW_EVENTS',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
    {
      id: 'e-validator-spark',
      source: 'validator-1',
      sourcePortId: 'valid_out',
      target: 'spark-agg-1',
      targetPortId: 'records_in',
      dataType: 'VALIDATED_RECORDS',
      throughputLabel: 'VALIDATED',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
    {
      id: 'e-validator-dlq',
      source: 'validator-1',
      sourcePortId: 'rejected_dlq',
      target: 'dlq-1',
      targetPortId: 'quarantine_in',
      dataType: 'DLQ_ERRORS',
      throughputLabel: 'DLQ_ERRORS',
      ratePerSec: 0,
      variant: 'error',
      animated: true,
    },
    {
      id: 'e-spark-pg',
      source: 'spark-agg-1',
      sourcePortId: 'agg_metrics',
      target: 'pg-sink-1',
      targetPortId: 'upsert_in',
      dataType: 'AGGREGATED_METRICS',
      throughputLabel: 'AGG_METRICS',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
    {
      id: 'e-spark-es',
      source: 'spark-agg-1',
      sourcePortId: 'enriched_events',
      target: 'es-sink-1',
      targetPortId: 'bulk_in',
      dataType: 'VALIDATED_RECORDS',
      throughputLabel: 'VALIDATED',
      ratePerSec: 0,
      variant: 'normal',
      animated: true,
    },
  ],
};

export const DEFAULT_SETTINGS: StudioSettings = {
  autoRefreshMs: 5000,
  showEdgeThroughput: true,
  snapToGrid: true,
  alertThresholdPct: 0.5,
};

export interface WireValidationResult {
  valid: boolean;
  reason?: string;
}

function createsCycle(
  edges: PipelineEdge[],
  sourceNodeId: string,
  targetNodeId: string
): boolean {
  // Check if targetNodeId can already reach sourceNodeId
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.source) ?? [];
    list.push(e.target);
    adj.set(e.source, list);
  }
  const visited = new Set<string>();
  const stack = [targetNodeId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === sourceNodeId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of adj.get(curr) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export function validateWireConnection(
  sourceNode: PipelineNode,
  sourcePort: NodePort,
  targetNode: PipelineNode,
  targetPort: NodePort,
  existingEdges: PipelineEdge[]
): WireValidationResult {
  if (sourceNode.id === targetNode.id) {
    return { valid: false, reason: 'Cannot connect a node to itself.' };
  }
  if (sourcePort.direction !== 'output' || targetPort.direction !== 'input') {
    return { valid: false, reason: 'Connections must flow from an output port to an input port.' };
  }

  const accepted = targetPort.acceptedTypes ?? [targetPort.dataType];
  if (!accepted.includes(sourcePort.dataType)) {
    return {
      valid: false,
      reason: `Type mismatch: ${sourcePort.dataType} cannot connect to ${targetPort.label} (accepts ${accepted.join(', ')}).`,
    };
  }

  const duplicate = existingEdges.some(
    (e) =>
      e.source === sourceNode.id &&
      e.sourcePortId === sourcePort.id &&
      e.target === targetNode.id &&
      e.targetPortId === targetPort.id
  );
  if (duplicate) {
    return { valid: false, reason: 'This exact wire connection already exists.' };
  }

  // Allow DLQ replay_out -> upstream only if explicitly marked, otherwise enforce DAG acyclicity
  const isDlqReplay = sourceNode.kind === 'dlq' && sourcePort.id === 'replay_out';
  if (!isDlqReplay && createsCycle(existingEdges, sourceNode.id, targetNode.id)) {
    return { valid: false, reason: 'Cycle detected: streaming DAG connections must remain acyclic.' };
  }

  return { valid: true };
}

export function createNodeFromPalette(
  kind: NodeKind,
  position: { x: number; y: number }
): PipelineNode {
  const allItems = PALETTE_GROUPS.flatMap((g) => g.items);
  const template = allItems.find((item) => item.kind === kind) ?? allItems[0];
  const uid = `${kind}-${Math.random().toString(36).slice(2, 6)}`;

  const isSink = template.category === 'storage';
  const isDlq = kind === 'dlq';

  return {
    id: uid,
    kind: template.kind,
    category: template.category,
    title: template.label,
    subtitle: template.defaultSubtitle,
    badgeText: template.badgeText,
    accentColor: template.accentColor,
    position,
    statusLabel: template.defaultStatusLabel,
    statusTone: template.defaultStatusTone,
    inputs: template.inputs.map((p) => ({ ...p })),
    outputs: template.outputs.map((p) => ({ ...p })),
    hasActionButton: isDlq ? 'Inspect / Replay' : undefined,
    metrics: {
      primaryRateLabel: isDlq ? '0 quarantined' : isSink ? '0 rows' : '0 events',
      primaryRateValue: 0,
      primaryRateUnit: isDlq ? 'quarantined' : isSink ? 'rows' : 'events',
      secondaryMetricLabel: 'Mode',
      secondaryMetricValue: isSink ? 'Batch Ready' : 'Ready',
    },
    config: {
      trigger: 'Micro-batch (2s interval)',
      eventTimeColumn: 'order_timestamp',
      watermark: '10 minutes',
      windowRule:
        kind === 'spark-streaming' || kind === 'window-watermark' || kind === 'spark-dedup'
          ? 'SlidingWindow(5 min, 1 min)'
          : 'Default Pass-through',
      sqlExpression:
        kind === 'custom-function'
          ? `// Node-RED style programmable bridge function\nfunction process(msg, ctx) {\n  const payload = msg.payload || {};\n  if (!payload.order_id || Number(payload.total_amount) <= 0) {\n    return [null, null, null, null, { ...msg, error: 'INVALID_PAYLOAD' }];\n  }\n  const enriched = {\n    ...payload,\n    normalized_usd: Number(payload.total_amount),\n    processed_at: new Date().toISOString(),\n  };\n  // Outputs: [out_valid, out_raw, out_metrics, out_cdc, err_dlq]\n  return [enriched, null, null, null, null];\n}`
          : kind === 'backpressure-buffer'
            ? '-- High-pressure ingress -> paced low-pressure egress\nCONFIGURE BUFFER "bounded_ring_50k"\nSET capacity = 50000, spill_to_disk = true, drain_rate_eps = 1200;'
            : kind === 'rate-limiter'
              ? '-- Token bucket rate limiter for slow downstream DB\nTHROTTLE STREAM\nSET tokens_per_sec = 500, burst_capacity = 1500, on_exceed = "SPILL_DLQ";'
              : kind === 'micro-batch-coalescer'
                ? '-- Coalesce high-frequency events before bulk DB upsert\nCOALESCE BATCH\nWITH (max_rows = 2000, max_wait_ms = 1000, order_by = "order_timestamp");'
                : kind === 'circuit-breaker'
                  ? '-- Downstream sink resilience guard\nCIRCUIT BREAKER\nSET failure_threshold = 5, reset_timeout_sec = 30, fallback = "fallback_dlq";'
                  : kind === 'cdc-transform-mapper'
                    ? '-- Convert Debezium WAL before/after envelope into target SQL upsert\nSELECT\n  after.order_id AS order_id,\n  after.customer_id AS customer_id,\n  CAST(after.total_amount AS DECIMAL(12,2)) AS total_amount,\n  COALESCE(after.currency, \'USD\') AS currency,\n  CASE WHEN op = \'d\' THEN \'DELETED\' ELSE after.status END AS status\nFROM cdc_changelog;'
                    : kind === 'json-unnester'
                      ? '-- Flatten nested order line items into relational rows\nSELECT order_id, customer_id, item.sku, item.qty * item.price AS total_amount\nFROM stream\nLATERAL VIEW EXPLODE(payload.items) t AS item;'
                      : kind === 'idempotent-checkpoint'
                        ? '-- Exactly-once offset + idempotency key fence\nDEDUPLICATE BY (order_id, source_lsn)\nWITH (ttl = \'24 hours\', store = \'rocksdb\');'
                        : kind === 'webhook-http-sink'
                          ? 'POST https://api.internal/webhooks/orders\n{\n  "order_id": "{{order_id}}",\n  "customer_id": "{{customer_id}}",\n  "total_amount": {{total_amount}},\n  "status": "{{status}}"\n}'
                          : kind === 'pyspark-sql' || kind === 'spark-streaming'
                            ? 'SELECT customer_id, count(*) AS events, sum(total_amount) AS spend\nFROM stream\nGROUP BY customer_id, window'
                            : kind === 'spark-ml-scoring'
                              ? '-- Spark MLlib PipelineModel inference\nSELECT *, gbt_fraud_score(customer_id, total_amount, velocity_5m) AS risk_score\nFROM stream;'
                              : kind === 'spark-dedup'
                                ? '-- Stateful event deduplication\nSELECT *\nFROM stream\nQUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY order_timestamp DESC) = 1;'
                                : kind === 'stream-filter'
                                  ? 'SELECT *\nFROM stream\nWHERE total_amount > 0 AND status <> \'REJECTED\';'
                                  : kind === 'pii-masker'
                                    ? 'SELECT order_id,\n  sha2(customer_id, 256) AS customer_hash,\n  total_amount,\n  currency,\n  order_timestamp\nFROM stream;'
                                    : kind === 'postgres-lookup'
                                      ? 'SELECT s.*, c.tier, c.risk_segment\nFROM stream s\nLEFT JOIN public.customers_dim c\n  ON s.customer_id = c.customer_id;'
                                      : kind === 'elasticsearch-percolator'
                                        ? 'POST /fraud-percolate-rules/_search\n{\n  "query": { "percolate": { "field": "query", "document": { "total_amount": "{{total_amount}}" } } }\n}'
                                        : kind === 'config-source'
                                          ? '-- Broadcast dynamic routing & fraud thresholds\nBROADCAST CONFIG "routing_and_fraud_rules"\nSET max_amount_usd = 25000, strict_avro = true;'
                                          : `-- ${template.label} configuration\nCONNECT "${template.defaultSubtitle}";`,
      clusterTarget: 'k8s-spark-cluster-02',
      topicOrTable: template.defaultSubtitle,
      parallelism: 4,
    },
    schema: ORDER_V2_SCHEMA,
  };
}

export function buildStarterPipelineGraph(input: {
  id: string;
  name: string;
  environment: string;
  cluster: string;
  template: PipelineTemplateId;
}): PipelineGraph {
  const nowIso = new Date().toISOString();
  const breadcrumb = ['Pipelines', input.environment, input.name];

  if (input.template === 'ecom-flow') {
    return {
      ...INITIAL_PIPELINE,
      id: input.id,
      name: input.name,
      environment: input.environment,
      breadcrumb,
      cluster: input.cluster,
      state: 'PAUSED',
      version: 'v1.0.0',
      updatedAt: nowIso,
    };
  }

  if (input.template === 'fraud-scoring') {
    const kafkaSrc = {
      ...createNodeFromPalette('kafka-consumer', { x: 48, y: 140 }),
      id: `${input.id}-kafka-src`,
      subtitle: 'payments.auth.events',
      config: {
        ...createNodeFromPalette('kafka-consumer', { x: 48, y: 140 }).config,
        topicOrTable: 'payments.auth.events',
        connectionId: 'conn-kafka-prod',
        sqlExpression:
          'SUBSCRIBE TOPIC "payments.auth.events"\nWITH (startingOffsets = "latest");',
      },
    };
    const validator = {
      ...createNodeFromPalette('schema-validator', { x: 340, y: 140 }),
      id: `${input.id}-validator`,
      subtitle: 'payment_v1_schema',
    };
    const spark = {
      ...createNodeFromPalette('spark-streaming', { x: 640, y: 80 }),
      id: `${input.id}-spark`,
      subtitle: 'Fraud Velocity Scoring',
      config: {
        ...createNodeFromPalette('spark-streaming', { x: 640, y: 80 }).config,
        connectionId: 'conn-spark-prod',
        sqlExpression:
          'SELECT customer_id, count(*) AS tx_count, sum(total_amount) AS risk_spend\nFROM stream\nWHERE total_amount > 0\nGROUP BY customer_id, window(order_timestamp, "5 minutes")',
      },
    };
    const dlq = {
      ...createNodeFromPalette('dlq', { x: 640, y: 340 }),
      id: `${input.id}-dlq`,
      subtitle: 'payments-dlq-quarantine',
    };
    const kafkaOut = {
      ...createNodeFromPalette('kafka-producer', { x: 960, y: 40 }),
      id: `${input.id}-kafka-out`,
      subtitle: 'payments.risk.alerts',
      config: {
        ...createNodeFromPalette('kafka-producer', { x: 960, y: 40 }).config,
        topicOrTable: 'payments.risk.alerts',
        connectionId: 'conn-kafka-prod',
      },
    };
    const pgOut = {
      ...createNodeFromPalette('postgres-upsert', { x: 960, y: 230 }),
      id: `${input.id}-pg-out`,
      subtitle: 'public.fraud_alerts',
      config: {
        ...createNodeFromPalette('postgres-upsert', { x: 960, y: 230 }).config,
        topicOrTable: 'public.fraud_alerts',
        connectionId: 'conn-postgres-prod',
      },
    };

    return {
      id: input.id,
      name: input.name,
      environment: input.environment,
      breadcrumb,
      version: 'v1.2.0',
      cluster: input.cluster,
      state: 'RUNNING',
      updatedAt: nowIso,
      nodes: [kafkaSrc, validator, spark, dlq, kafkaOut, pgOut],
      edges: [
        {
          id: `${input.id}-e1`,
          source: kafkaSrc.id,
          sourcePortId: 'raw_events',
          target: validator.id,
          targetPortId: 'raw_in',
          dataType: 'RAW_EVENTS',
          throughputLabel: 'RAW',
          ratePerSec: 0,
          variant: 'normal',
          animated: true,
        },
        {
          id: `${input.id}-e2`,
          source: validator.id,
          sourcePortId: 'valid_out',
          target: spark.id,
          targetPortId: 'records_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: true,
        },
        {
          id: `${input.id}-e3`,
          source: validator.id,
          sourcePortId: 'rejected_dlq',
          target: dlq.id,
          targetPortId: 'quarantine_in',
          dataType: 'DLQ_ERRORS',
          throughputLabel: 'DLQ',
          ratePerSec: 0,
          variant: 'error',
          animated: true,
        },
        {
          id: `${input.id}-e4`,
          source: spark.id,
          sourcePortId: 'enriched_events',
          target: kafkaOut.id,
          targetPortId: 'events_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: true,
        },
        {
          id: `${input.id}-e5`,
          source: spark.id,
          sourcePortId: 'agg_metrics',
          target: pgOut.id,
          targetPortId: 'upsert_in',
          dataType: 'AGGREGATED_METRICS',
          throughputLabel: 'AGG',
          ratePerSec: 0,
          variant: 'normal',
          animated: true,
        },
      ],
    };
  }

  if (input.template === 'cdc-sync') {
    const pgCdc = {
      ...createNodeFromPalette('postgres-cdc', { x: 60, y: 150 }),
      id: `${input.id}-pg-cdc`,
      subtitle: 'public.orders_wal',
      config: {
        ...createNodeFromPalette('postgres-cdc', { x: 60, y: 150 }).config,
        topicOrTable: 'public.orders_wal',
        connectionId: 'conn-postgres-prod',
      },
    };
    const pyspark = {
      ...createNodeFromPalette('pyspark-sql', { x: 380, y: 150 }),
      id: `${input.id}-pyspark`,
      subtitle: 'cdc_denormalizer',
      config: {
        ...createNodeFromPalette('pyspark-sql', { x: 380, y: 150 }).config,
        connectionId: 'conn-spark-prod',
        sqlExpression:
          'SELECT order_id, customer_id, total_amount, currency, status\nFROM wal_events\nWHERE op IN ("c", "u");',
      },
    };
    const esOut = {
      ...createNodeFromPalette('elasticsearch-bulk', { x: 720, y: 70 }),
      id: `${input.id}-es-out`,
      subtitle: 'orders-search-dev',
      config: {
        ...createNodeFromPalette('elasticsearch-bulk', { x: 720, y: 70 }).config,
        indexTemplate: 'orders-search-dev',
        topicOrTable: 'orders-search-dev',
        connectionId: 'conn-elastic-prod',
      },
    };
    const rmqOut = {
      ...createNodeFromPalette('rabbitmq-publish', { x: 720, y: 250 }),
      id: `${input.id}-rmq-out`,
      subtitle: 'cdc.sync.notifications',
      config: {
        ...createNodeFromPalette('rabbitmq-publish', { x: 720, y: 250 }).config,
        topicOrTable: 'cdc.sync.notifications',
        connectionId: 'conn-rabbitmq-prod',
      },
    };

    return {
      id: input.id,
      name: input.name,
      environment: input.environment,
      breadcrumb,
      version: 'v0.9.4',
      cluster: input.cluster,
      state: 'PAUSED',
      updatedAt: nowIso,
      nodes: [pgCdc, pyspark, esOut, rmqOut],
      edges: [
        {
          id: `${input.id}-e1`,
          source: pgCdc.id,
          sourcePortId: 'wal_stream',
          target: pyspark.id,
          targetPortId: 'df_in',
          dataType: 'CDC_CHANGELOG',
          throughputLabel: 'CDC',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e2`,
          source: pyspark.id,
          sourcePortId: 'df_out',
          target: esOut.id,
          targetPortId: 'bulk_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e3`,
          source: pyspark.id,
          sourcePortId: 'df_out',
          target: rmqOut.id,
          targetPortId: 'messages_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
      ],
    };
  }

  if (input.template === 'db-sync') {
    const cdcSrc = {
      ...createNodeFromPalette('kafka-connect-cdc', { x: 40, y: 150 }),
      id: `${input.id}-cdc-src`,
      subtitle: 'source_db.public.orders',
      config: {
        ...createNodeFromPalette('kafka-connect-cdc', { x: 40, y: 150 }).config,
        topicOrTable: 'source_db.public.orders',
        connectionId: 'conn-kafka-prod',
      },
    };
    const cdcMapper = {
      ...createNodeFromPalette('cdc-transform-mapper', { x: 330, y: 150 }),
      id: `${input.id}-cdc-map`,
      subtitle: 'wal_to_target_schema',
    };
    const fnBridge = {
      ...createNodeFromPalette('custom-function', { x: 630, y: 150 }),
      id: `${input.id}-fn`,
      subtitle: 'normalize_and_route',
    };
    const buffer = {
      ...createNodeFromPalette('backpressure-buffer', { x: 930, y: 150 }),
      id: `${input.id}-buf`,
      subtitle: 'pace_500eps_for_pg',
    };
    const pgTarget = {
      ...createNodeFromPalette('postgres-upsert', { x: 1230, y: 80 }),
      id: `${input.id}-pg-target`,
      subtitle: 'replica.public.orders_sync',
      config: {
        ...createNodeFromPalette('postgres-upsert', { x: 1230, y: 80 }).config,
        topicOrTable: 'replica.public.orders_sync',
        connectionId: 'conn-postgres-prod',
      },
    };
    const dlqSink = {
      ...createNodeFromPalette('dlq', { x: 930, y: 370 }),
      id: `${input.id}-dlq`,
      subtitle: 'db-sync-dlq-quarantine',
    };

    return {
      id: input.id,
      name: input.name,
      environment: input.environment,
      breadcrumb,
      version: 'v1.0.0',
      cluster: input.cluster,
      state: 'PAUSED',
      updatedAt: nowIso,
      nodes: [cdcSrc, cdcMapper, fnBridge, buffer, pgTarget, dlqSink],
      edges: [
        {
          id: `${input.id}-e1`,
          source: cdcSrc.id,
          sourcePortId: 'cdc_events',
          target: cdcMapper.id,
          targetPortId: 'cdc_in',
          dataType: 'CDC_CHANGELOG',
          throughputLabel: 'CDC',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e2`,
          source: cdcMapper.id,
          sourcePortId: 'mapped_rows',
          target: fnBridge.id,
          targetPortId: 'msg_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e3`,
          source: fnBridge.id,
          sourcePortId: 'out_valid',
          target: buffer.id,
          targetPortId: 'burst_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e4`,
          source: buffer.id,
          sourcePortId: 'paced_out',
          target: pgTarget.id,
          targetPortId: 'upsert_in',
          dataType: 'VALIDATED_RECORDS',
          throughputLabel: 'VALID',
          ratePerSec: 0,
          variant: 'normal',
          animated: false,
        },
        {
          id: `${input.id}-e5`,
          source: fnBridge.id,
          sourcePortId: 'out_dlq',
          target: dlqSink.id,
          targetPortId: 'quarantine_in',
          dataType: 'DLQ_ERRORS',
          throughputLabel: 'DLQ',
          ratePerSec: 0,
          variant: 'error',
          animated: false,
        },
      ],
    };
  }

  // 'blank': minimal 2-node starter canvas (Kafka Consumer -> PostgreSQL Upsert)
  const src = {
    ...createNodeFromPalette('kafka-consumer', { x: 80, y: 160 }),
    id: `${input.id}-src`,
    subtitle: 'events.stream.in',
  };
  const validator = {
    ...createNodeFromPalette('schema-validator', { x: 380, y: 160 }),
    id: `${input.id}-val`,
    subtitle: 'order_v2_schema',
  };
  const sink = {
    ...createNodeFromPalette('postgres-upsert', { x: 690, y: 160 }),
    id: `${input.id}-sink`,
    subtitle: 'public.orders_summary',
  };

  return {
    id: input.id,
    name: input.name,
    environment: input.environment,
    breadcrumb,
    version: 'v0.1.0',
    cluster: input.cluster,
    state: 'PAUSED',
    updatedAt: nowIso,
    nodes: [src, validator, sink],
    edges: [
      {
        id: `${input.id}-e1`,
        source: src.id,
        sourcePortId: 'raw_events',
        target: validator.id,
        targetPortId: 'raw_in',
        dataType: 'RAW_EVENTS',
        throughputLabel: 'RAW',
        ratePerSec: 0,
        variant: 'normal',
        animated: false,
      },
      {
        id: `${input.id}-e2`,
        source: validator.id,
        sourcePortId: 'valid_out',
        target: sink.id,
        targetPortId: 'upsert_in',
        dataType: 'VALIDATED_RECORDS',
        throughputLabel: 'VALID',
        ratePerSec: 0,
        variant: 'normal',
        animated: false,
      },
    ],
  };
}

export const STARTER_PIPELINES: PipelineGraph[] = [
  INITIAL_PIPELINE,
  buildStarterPipelineGraph({
    id: 'payment-fraud-flow-stg',
    name: 'Payment Risk & Fraud Scoring [STG]',
    environment: 'Staging',
    cluster: '[Staging-EKS-West]',
    template: 'fraud-scoring',
  }),
  buildStarterPipelineGraph({
    id: 'cdc-customer-sync-dev',
    name: 'CDC Customer Sync Sandbox [DEV]',
    environment: 'Development',
    cluster: '[Dev-Local-Minikube]',
    template: 'cdc-sync',
  }),
];
