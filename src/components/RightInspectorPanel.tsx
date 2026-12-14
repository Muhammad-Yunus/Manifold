import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, Maximize2, Minimize2, Plus, X } from 'lucide-react';
import {
  STREAM_DATA_TYPE_META,
  type NodeConfig,
  type PipelineNode,
  type SchemaField,
  type StackConnection,
} from '../types/pipeline';
import { NodeIcon } from './NodeIcon';
import { SqlCodeEditor } from './SqlCodeEditor';

interface RightInspectorPanelProps {
  node: PipelineNode | null;
  connections: StackConnection[];
  isOpen: boolean;
  canEdit: boolean;
  onClose: () => void;
  onSaveConfig: (nodeId: string, updatedConfig: NodeConfig) => void;
  onUpdateSchema: (nodeId: string, schema: SchemaField[]) => void;
}

type InspectorTab = 'Configuration' | 'Schema' | 'Metrics' | 'Cluster';

const TRIGGER_OPTIONS = [
  'Micro-batch (2s interval)',
  'Micro-batch (5s interval)',
  'Continuous (Low-latency)',
  'AMQP Prefetch (2500)',
  'Bulk Flush (5MB / 1s)',
  'Immediate Quarantine',
  'Once (Trigger.AvailableNow)',
];

const EVENT_TIME_OPTIONS = [
  'order_timestamp',
  'ingested_at',
  'created_at',
  'updated_at',
];

const WINDOW_RULE_OPTIONS = [
  'SlidingWindow(5 min, 1 min)',
  'TumblingWindow(5 min)',
  'TumblingWindow(1 min)',
  'SessionWindow(10 min gap)',
  'UnionByName(allowMissingColumns=true)',
  'Strict Avro Compatibility (BACKWARD)',
  'Batch Upsert (size: 2,000)',
  'ILM Hot-Warm Rollover (50GB)',
  'Preserve Raw Envelope + Error Trace',
  'N/A (Source)',
  'N/A (Queue Source)',
  'Default Pass-through',
];

const CLUSTER_TARGETS = [
  'k8s-spark-cluster-02',
  'k8s-spark-cluster-01',
  'eks-stream-prod-west',
  'kafka-prod-brokers-01..06',
  'rmq-cluster-prod-east',
  'schema-registry-prod-01',
  'pg-prod-primary-rds.internal:5432',
  'es-analytics-prod.internal:9200',
];

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({
  node,
  connections,
  isOpen,
  canEdit,
  onClose,
  onSaveConfig,
  onUpdateSchema,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('Configuration');
  const [draft, setDraft] = useState<NodeConfig | null>(null);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState('STRING');
  const [justSaved, setJustSaved] = useState(false);
  const [isSqlTall, setIsSqlTall] = useState(false);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (node) {
      setDraft({ ...node.config });
      setJustSaved(false);
    } else {
      setDraft(null);
    }
  }, [node?.id, node?.config]);

  if (!isOpen) return null;

  if (!node || !draft) {
    return (
      <aside className="flex w-[340px] shrink-0 flex-col border-l border-[#E0E0E0] bg-white">
        <div className="flex items-center justify-between border-b border-[#EAE8F0] px-4 py-3">
          <h2 className="text-[13px] font-semibold text-[#1F1F1F]">Node Inspector</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#616161] hover:bg-[#F5F3FA] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="text-[13px] font-medium text-[#1F1F1F]">No node selected</div>
          <p className="mt-1 text-[12px] text-[#767676]">
            Select any streaming node on the canvas to inspect its typed ports, SQL syntax, schema contract, or bound stack connector.
          </p>
        </div>
      </aside>
    );
  }

  const panelTitle =
    node.kind === 'spark-streaming'
      ? 'Spark Aggregator Node Config'
      : `${node.title} Config`;

  const boundConnection = connections.find((c) => c.id === draft.connectionId);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    onSaveConfig(node.id, draft);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const handleAddSchemaField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const cleaned = newFieldName.trim();
    if (!cleaned) return;
    const nextSchema: SchemaField[] = [
      ...node.schema,
      {
        name: cleaned,
        type: newFieldType,
        nullable: true,
        description: 'Custom added field',
      },
    ];
    onUpdateSchema(node.id, nextSchema);
    setNewFieldName('');
  };

  return (
    <aside className="flex w-[348px] shrink-0 flex-col border-l border-[#E0E0E0] bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h2 className="truncate text-[13.5px] font-semibold text-[#1F1F1F]">
          {panelTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#616161] hover:bg-[#F5F3FA] hover:text-[#1F1F1F] cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Fluent 2 Tab Bar */}
      <div className="flex items-center gap-4 border-b border-[#E0E0E0] px-4">
        {(['Configuration', 'Schema', 'Metrics', 'Cluster'] as InspectorTab[]).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`relative pb-2.5 pt-1 text-[12px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'font-semibold text-[#1F1F1F]'
                  : 'font-medium text-[#616161] hover:text-[#1F1F1F]'
              }`}
            >
              {tab}
              {isActive && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-t bg-[#6B4CE6]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'Configuration' && (
        <form onSubmit={handleApply} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
            {/* Bound Stack Connection */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Stack Connection Binding
              </label>
              <div className="relative">
                <select
                  disabled={!canEdit}
                  value={draft.connectionId ?? ''}
                  onChange={(e) => setDraft({ ...draft, connectionId: e.target.value || undefined })}
                  className="h-8 w-full appearance-none rounded-[4px] border border-[#D4D0E0] bg-white pr-8 pl-2.5 text-[12px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none disabled:bg-[#F5F3FA]"
                >
                  <option value="">-- Select infrastructure connector --</option>
                  {connections.map((conn) => (
                    <option key={conn.id} value={conn.id}>
                      [{conn.technology.toUpperCase()}] {conn.name} ({conn.healthStatus})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#616161]"
                />
              </div>
              {boundConnection && (
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#5C5C5C]">
                  <span className="font-mono">
                    {boundConnection.host}:{boundConnection.port}
                  </span>
                  <span
                    className={
                      boundConnection.healthStatus === 'CONNECTED'
                        ? 'font-semibold text-[#15803D]'
                        : boundConnection.healthStatus === 'UNREACHABLE'
                          ? 'font-semibold text-[#DC2626]'
                          : 'font-semibold text-[#B45309]'
                    }
                  >
                    {boundConnection.healthStatus}
                  </span>
                </div>
              )}
            </div>

            {/* Resource Target (Topic / Queue / Table / Index) */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Topic / Queue / Table / Index
              </label>
              <input
                type="text"
                readOnly={!canEdit}
                value={draft.topicOrTable ?? draft.indexTemplate ?? node.subtitle}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    topicOrTable: e.target.value,
                    ...(draft.indexTemplate !== undefined ? { indexTemplate: e.target.value } : {}),
                  })
                }
                className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[12px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none read-only:bg-[#F5F3FA]"
              />
            </div>

            {/* Trigger */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Trigger
              </label>
              <div className="relative">
                <select
                  disabled={!canEdit}
                  value={draft.trigger}
                  onChange={(e) => setDraft({ ...draft, trigger: e.target.value })}
                  className="h-8 w-full appearance-none rounded-[4px] border border-[#D4D0E0] bg-white pr-8 pl-2.5 text-[12.5px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none disabled:bg-[#F5F3FA]"
                >
                  {!TRIGGER_OPTIONS.includes(draft.trigger) && (
                    <option value={draft.trigger}>{draft.trigger}</option>
                  )}
                  {TRIGGER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#616161]"
                />
              </div>
            </div>

            {/* Event Time Column */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Event Time Column
              </label>
              <div className="relative">
                <select
                  disabled={!canEdit}
                  value={draft.eventTimeColumn}
                  onChange={(e) =>
                    setDraft({ ...draft, eventTimeColumn: e.target.value })
                  }
                  className="h-8 w-full appearance-none rounded-[4px] border border-[#D4D0E0] bg-white pr-8 pl-2.5 font-mono text-[12px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none disabled:bg-[#F5F3FA]"
                >
                  {!EVENT_TIME_OPTIONS.includes(draft.eventTimeColumn) && (
                    <option value={draft.eventTimeColumn}>{draft.eventTimeColumn}</option>
                  )}
                  {EVENT_TIME_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#616161]"
                />
              </div>
            </div>

            {/* Watermark */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Watermark
              </label>
              <input
                type="text"
                readOnly={!canEdit}
                value={draft.watermark}
                onChange={(e) => setDraft({ ...draft, watermark: e.target.value })}
                className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[12.5px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none read-only:bg-[#F5F3FA]"
              />
            </div>

            {/* Window Rule */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Window Rule
              </label>
              <div className="relative">
                <select
                  disabled={!canEdit}
                  value={draft.windowRule}
                  onChange={(e) => setDraft({ ...draft, windowRule: e.target.value })}
                  className="h-8 w-full appearance-none rounded-[4px] border border-[#D4D0E0] bg-white pr-8 pl-2.5 text-[12.5px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none disabled:bg-[#F5F3FA]"
                >
                  {!WINDOW_RULE_OPTIONS.includes(draft.windowRule) && (
                    <option value={draft.windowRule}>{draft.windowRule}</option>
                  )}
                  {WINDOW_RULE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#616161]"
                />
              </div>
            </div>

            {/* SQL / Expression with Syntax Highlighting & Expand Mode */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[12px] font-semibold text-[#242424]">
                  {node.kind === 'custom-function' ? 'Function Script / Code' : 'SQL / Expression'}
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsSqlTall((v) => !v)}
                    title={isSqlTall ? 'Compact editor height' : 'Tall editor height'}
                    className="inline-flex h-5 items-center gap-1 rounded-[3px] border border-[#E0DCEB] bg-[#FAF9FE] px-1.5 text-[10.5px] font-medium text-[#5C5C5C] hover:border-[#6B4CE6] hover:text-[#4A2FC5] cursor-pointer"
                  >
                    {isSqlTall ? <Minimize2 size={10} /> : null}
                    <span>{isSqlTall ? 'Compact' : 'Tall'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSqlModalOpen(true)}
                    title="Expand SQL / Expression editor"
                    className="inline-flex h-5 items-center gap-1 rounded-[3px] border border-[#D4CEE8] bg-[#F5F3FF] px-1.5 text-[10.5px] font-semibold text-[#4A2FC5] hover:border-[#6B4CE6] hover:bg-[#EDE9FE] cursor-pointer"
                  >
                    <Maximize2 size={10} />
                    <span>Expand</span>
                  </button>
                </div>
              </div>
              <SqlCodeEditor
                value={draft.sqlExpression}
                readOnly={!canEdit}
                rows={isSqlTall ? 14 : 6}
                onChange={(sqlExpression) => setDraft({ ...draft, sqlExpression })}
              />
            </div>

            {/* Cluster Target */}
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
                Cluster Target
              </label>
              <div className="relative">
                <select
                  disabled={!canEdit}
                  value={draft.clusterTarget}
                  onChange={(e) => setDraft({ ...draft, clusterTarget: e.target.value })}
                  className="h-8 w-full appearance-none rounded-[4px] border border-[#D4D0E0] bg-white pr-8 pl-2.5 font-mono text-[12px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none disabled:bg-[#F5F3FA]"
                >
                  {!CLUSTER_TARGETS.includes(draft.clusterTarget) && (
                    <option value={draft.clusterTarget}>{draft.clusterTarget}</option>
                  )}
                  {CLUSTER_TARGETS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#616161]"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#EAE8F0] bg-white px-4 py-3">
            <button
              type="submit"
              disabled={!canEdit}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-4 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#5B3CD4] disabled:opacity-50 cursor-pointer"
            >
              {justSaved ? (
                <>
                  <Check size={14} />
                  <span>Changes Applied</span>
                </>
              ) : (
                <>
                  <Plus size={14} />
                  <span>{canEdit ? 'Apply & Save Changes' : 'Read-Only Role'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'Schema' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {/* Typed Ports Summary */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-[#5C5C5C]">
                Typed Stream Ports
              </div>
              <div className="space-y-1.5 rounded-[4px] border border-[#E0E0E0] bg-[#FAF9FE] p-2.5 text-[11px]">
                {node.inputs.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[#1F1F1F]">IN · {p.label}</span>
                    <span
                      style={{ color: STREAM_DATA_TYPE_META[p.dataType].color }}
                      className="font-mono text-[10px] font-semibold"
                    >
                      {(p.acceptedTypes ?? [p.dataType]).join(' | ')}
                    </span>
                  </div>
                ))}
                {node.outputs.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[#1F1F1F]">OUT · {p.label}</span>
                    <span
                      style={{ color: STREAM_DATA_TYPE_META[p.dataType].color }}
                      className="font-mono text-[10px] font-semibold"
                    >
                      {p.dataType}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#5C5C5C]">
                <span>Contract fields ({node.schema.length})</span>
                <span className="font-mono text-[#6B4CE6]">Avro / Arrow</span>
              </div>
              <div className="divide-y divide-[#EAE8F0] rounded-[4px] border border-[#E0E0E0]">
                {node.schema.map((field) => (
                  <div key={field.name} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-medium text-[#1F1F1F]">
                        {field.name}
                      </span>
                      <span className="font-mono text-[10.5px] font-semibold text-[#6B4CE6]">
                        {field.type}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#66617B]">
                      <span className="truncate">{field.description}</span>
                      <span className="ml-2 shrink-0 text-[10px] text-[#8A8894]">
                        {field.nullable ? 'nullable' : 'required'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {canEdit && (
            <form
              onSubmit={handleAddSchemaField}
              className="border-t border-[#EAE8F0] bg-[#FAF9FE] p-3"
            >
              <div className="mb-1.5 text-[11px] font-semibold text-[#242424]">
                Append Output Column
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="column_name"
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  className="h-7 flex-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2 font-mono text-[11px] focus:border-[#6B4CE6] focus:outline-none"
                />
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value)}
                  className="h-7 rounded-[4px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[11px] focus:border-[#6B4CE6] focus:outline-none"
                >
                  <option value="STRING">STRING</option>
                  <option value="BIGINT">BIGINT</option>
                  <option value="DECIMAL(12,2)">DECIMAL</option>
                  <option value="TIMESTAMP">TIMESTAMP</option>
                  <option value="BOOLEAN">BOOLEAN</option>
                </select>
                <button
                  type="submit"
                  className="h-7 rounded-[4px] bg-[#6B4CE6] px-2.5 text-[11px] font-medium text-white hover:bg-[#5B3CD4] cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'Metrics' && (
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[12px]">
          <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
            <div className="text-[11px] text-[#66617B]">Observed Rate</div>
            <div className="mt-1 font-mono text-[18px] font-semibold text-[#1F1F1F] tabular-nums">
              {node.metrics.primaryRateLabel}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[6px] border border-[#E2DFEC] p-2.5">
              <div className="text-[11px] text-[#66617B]">Probe Latency</div>
              <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#1F1F1F] tabular-nums">
                {node.metrics.latencyMs !== undefined && node.metrics.latencyMs > 0
                  ? `${node.metrics.latencyMs} ms`
                  : 'Unprobed'}
              </div>
            </div>
            <div className="rounded-[6px] border border-[#E2DFEC] p-2.5">
              <div className="text-[11px] text-[#66617B]">Connector State</div>
              <div
                className={`mt-0.5 text-[13px] font-semibold ${
                  (boundConnection?.healthStatus ?? node.statusLabel) === 'CONNECTED' ||
                  node.statusTone === 'green'
                    ? 'text-[#15803D]'
                    : (boundConnection?.healthStatus ?? node.statusLabel) === 'UNREACHABLE' ||
                        node.statusTone === 'red'
                      ? 'text-[#DC2626]'
                      : 'text-[#B45309]'
                }`}
              >
                {boundConnection?.healthStatus ?? node.statusLabel}
              </div>
            </div>
          </div>

          <div className="rounded-[6px] border border-[#E2DFEC] p-3">
            <div className="mb-2 text-[11px] font-semibold text-[#242424]">
              Runtime Diagnostics
            </div>
            <dl className="space-y-1.5 text-[11.5px]">
              <div className="flex justify-between">
                <dt className="text-[#66617B]">Node ID</dt>
                <dd className="font-mono text-[#1F1F1F]">{node.id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#66617B]">Category</dt>
                <dd className="text-[#1F1F1F]">{node.badgeText}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#66617B]">Ports (In / Out)</dt>
                <dd className="font-mono text-[#1F1F1F]">
                  {node.inputs.length} / {node.outputs.length}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === 'Cluster' && (
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[12px]">
          <div className="rounded-[6px] border border-[#E2DFEC] p-3">
            <div className="text-[11px] text-[#66617B]">Assigned Execution Target</div>
            <div className="mt-1 font-mono text-[13px] font-semibold text-[#4A2FC5]">
              {draft.clusterTarget}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
              Parallelism / Partitions
            </label>
            <input
              type="number"
              min={1}
              max={128}
              readOnly={!canEdit}
              value={draft.parallelism ?? 8}
              onChange={(e) =>
                setDraft({ ...draft, parallelism: Math.max(1, Number(e.target.value)) })
              }
              className="h-8 w-full rounded-[4px] border border-[#D4D0E0] px-2.5 font-mono text-[12px] focus:border-[#6B4CE6] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[#242424]">
              Checkpoint Location & Interval
            </label>
            <input
              type="text"
              readOnly={!canEdit}
              value={draft.checkpointInterval ?? '10s (S3 RocksDB)'}
              onChange={(e) =>
                setDraft({ ...draft, checkpointInterval: e.target.value })
              }
              className="h-8 w-full rounded-[4px] border border-[#D4D0E0] px-2.5 font-mono text-[12px] focus:border-[#6B4CE6] focus:outline-none"
            />
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => onSaveConfig(node.id, draft)}
              className="h-8 w-full rounded-[4px] border border-[#6B4CE6] bg-[#F5F3FF] text-[12px] font-semibold text-[#4A2FC5] hover:bg-[#EDE9FE] cursor-pointer"
            >
              Update Cluster Allocation
            </button>
          )}
        </div>
      )}

      {/* Expanded Full-Screen Code Editor Dialog */}
      {isSqlModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded SQL and Expression Editor"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181526]/45 p-4 backdrop-blur-[1px]"
          onClick={() => setIsSqlModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[82vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0E0E0] bg-[#F5F3FA] px-5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <NodeIcon kind={node.kind} size={15} variant="tile" />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[#1F1F1F]">
                    {node.title} — SQL / Expression Script
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#66617B]">
                    <span className="font-mono text-[#4A2FC5]">
                      {draft.topicOrTable ?? draft.indexTemplate ?? node.subtitle}
                    </span>
                    <span className="text-[#CBC6DA]">·</span>
                    <span className="tabular-nums">
                      {draft.sqlExpression.split('\n').length} lines
                    </span>
                    <span className="text-[#CBC6DA]">·</span>
                    <span className="tabular-nums">
                      {draft.sqlExpression.length} chars
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(draft.sqlExpression);
                    setCopiedSql(true);
                    setTimeout(() => setCopiedSql(false), 1500);
                  }}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[11.5px] font-medium text-[#242424] hover:bg-[#FAF9FE] cursor-pointer"
                >
                  {copiedSql ? (
                    <>
                      <Check size={12} className="text-[#16A34A]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSqlModalOpen(false)}
                  aria-label="Close expanded editor"
                  className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[#5C5C5C] hover:bg-[#EAE5F6] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Modal Code Area */}
            <div className="flex min-h-0 flex-1 flex-col bg-white p-4">
              <SqlCodeEditor
                value={draft.sqlExpression}
                readOnly={!canEdit}
                fillContainer
                fontSize="md"
                onChange={(sqlExpression) => setDraft({ ...draft, sqlExpression })}
              />
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE8F0] bg-[#FAF9FE] px-5 py-3">
              <span className="text-[11.5px] text-[#66617B]">
                Press <span className="font-mono font-semibold text-[#1F1F1F]">Tab</span> to indent · Syntax highlighting supports SQL, PySpark &amp; Elasticsearch JSON
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSqlModalOpen(false)}
                  className="h-8 rounded-[4px] border border-[#D8D4E4] bg-white px-3.5 text-[12px] font-medium text-[#242424] hover:bg-[#F5F3FA] cursor-pointer"
                >
                  Done
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveConfig(node.id, draft);
                      setJustSaved(true);
                      setTimeout(() => setJustSaved(false), 1800);
                      setIsSqlModalOpen(false);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-4 text-[12px] font-semibold text-white hover:bg-[#5B3CD4] cursor-pointer"
                  >
                    <Check size={13} />
                    <span>Apply &amp; Save Node Config</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
