import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  DatabaseEngineStatus,
  PipelineGraph,
  StackConnection,
  StudioSettings,
  TelemetrySnapshot,
} from '../types/pipeline';

export type ActiveModalKind =
  | null
  | 'metrics'
  | 'schema-registry'
  | 'settings'
  | 'help';

interface StudioModalsProps {
  modal: ActiveModalKind;
  onClose: () => void;
  graph: PipelineGraph;
  connections: StackConnection[];
  telemetry: TelemetrySnapshot;
  dbStatus: DatabaseEngineStatus | null;
  settings: StudioSettings;
  onSaveSettings: (next: StudioSettings) => void;
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  modal,
  onClose,
  graph,
  connections,
  telemetry,
  dbStatus,
  settings,
  onSaveSettings,
}) => {
  const [draftSettings, setDraftSettings] = useState<StudioSettings>(settings);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings, modal]);

  const contractNodes = useMemo(
    () => graph.nodes.filter((n) => n.schema && n.schema.length > 0),
    [graph.nodes]
  );

  const defaultSchemaNode = useMemo(
    () =>
      contractNodes.find((n) => n.kind === 'schema-validator') ??
      contractNodes[0] ??
      null,
    [contractNodes]
  );

  const [selectedSchemaNodeId, setSelectedSchemaNodeId] = useState<string>('');
  const activeSchemaNode =
    contractNodes.find((n) => n.id === selectedSchemaNodeId) ?? defaultSchemaNode;

  if (!modal) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181526]/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E0E0E0] bg-[#F5F3FA] px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-[#1F1F1F]">
            {modal === 'metrics' && 'Platform & Pipeline Telemetry Overview'}
            {modal === 'schema-registry' &&
              `Schema Registry — ${activeSchemaNode?.subtitle || 'Pipeline Contracts'}`}
            {modal === 'settings' && 'Studio Preferences & PostgreSQL Drizzle Engine'}
            {modal === 'help' && 'Manifold Studio Shortcuts & Guide'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[#5C5C5C] hover:bg-[#EAE5F6] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[72vh] overflow-y-auto p-5 text-[12.5px]">
          {modal === 'metrics' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
                  <div className="text-[11px] text-[#66617B]">Persisted Records</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold text-[#1F1F1F] tabular-nums">
                    {telemetry.throughputPerSec.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
                  <div className="text-[11px] text-[#66617B]">Avg Probe Latency</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold text-[#1F1F1F] tabular-nums">
                    {telemetry.latencyMs > 0 ? `${telemetry.latencyMs}ms` : 'Unprobed'}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
                  <div className="text-[11px] text-[#66617B]">DLQ Quarantined</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold text-[#DC2626] tabular-nums">
                    {telemetry.dlqRatePerSec}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
                  <div className="text-[11px] text-[#66617B]">Stack Health</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold text-[#1F1F1F] tabular-nums">
                    {telemetry.sparkCpuPct}%
                  </div>
                </div>
              </div>

              {connections.length > 0 && (
                <div className="rounded-[6px] border border-[#E2DFEC] p-3.5">
                  <div className="mb-2 text-[12px] font-semibold text-[#1F1F1F]">
                    Infrastructure Stack Connectors ({telemetry.uptimeLabel})
                  </div>
                  <table className="w-full text-left text-[11.5px]">
                    <thead className="border-b border-[#E5E2EE] text-[#66617B]">
                      <tr>
                        <th className="py-1.5">Technology</th>
                        <th className="py-1.5">Endpoint</th>
                        <th className="py-1.5 text-right">Probe RTT</th>
                        <th className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EFF6]">
                      {connections.map((c) => (
                        <tr key={c.id}>
                          <td className="py-1.5 font-medium text-[#1F1F1F]">
                            {c.technology.toUpperCase()} · {c.name}
                          </td>
                          <td className="py-1.5 font-mono text-[#5C5C5C]">
                            {c.host}:{c.port}
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {c.lastLatencyMs ? `${c.lastLatencyMs}ms` : '—'}
                          </td>
                          <td
                            className={`py-1.5 text-right font-mono font-semibold ${
                              c.healthStatus === 'CONNECTED'
                                ? 'text-[#15803D]'
                                : c.healthStatus === 'UNREACHABLE'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {c.healthStatus}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rounded-[6px] border border-[#E2DFEC] p-3.5">
                <div className="mb-2 text-[12px] font-semibold text-[#1F1F1F]">
                  Execution Topology ({graph.cluster})
                </div>
                <table className="w-full text-left text-[11.5px]">
                  <thead className="border-b border-[#E5E2EE] text-[#66617B]">
                    <tr>
                      <th className="py-1.5">Node</th>
                      <th className="py-1.5">Resource</th>
                      <th className="py-1.5 text-right">Ports</th>
                      <th className="py-1.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF6]">
                    {graph.nodes.map((n) => (
                      <tr key={n.id}>
                        <td className="py-1.5 font-medium text-[#1F1F1F]">{n.title}</td>
                        <td className="py-1.5 font-mono text-[#5C5C5C]">{n.subtitle}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums">
                          {n.inputs.length} in / {n.outputs.length} out
                        </td>
                        <td
                          className={`py-1.5 text-right font-medium ${
                            n.statusTone === 'green'
                              ? 'text-[#15803D]'
                              : n.statusTone === 'red'
                                ? 'text-[#DC2626]'
                                : n.statusTone === 'amber'
                                  ? 'text-[#B45309]'
                                  : 'text-[#5C5C5C]'
                          }`}
                        >
                          {n.statusLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {modal === 'schema-registry' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] px-3.5 py-2.5 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#1F1F1F]">Node Contract:</span>
                  <select
                    value={activeSchemaNode?.id ?? ''}
                    onChange={(e) => setSelectedSchemaNodeId(e.target.value)}
                    aria-label="Select node schema contract"
                    className="h-7 rounded-[4px] border border-[#D4D0E0] bg-white px-2 font-mono text-[11.5px] text-[#4A2FC5]"
                  >
                    {contractNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title} ({n.config.schemaSubject || n.subtitle})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="font-mono text-[#15803D]">
                  {activeSchemaNode?.config.windowRule || 'Avro / Arrow Contract'}
                </div>
              </div>

              {activeSchemaNode ? (
                <div className="overflow-hidden rounded-[6px] border border-[#E2DFEC]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE] text-[11px] text-[#5C5C5C]">
                      <tr>
                        <th className="px-3 py-2">Field</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Required</th>
                        <th className="px-3 py-2">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EFF6]">
                      {activeSchemaNode.schema.map((f) => (
                        <tr key={f.name}>
                          <td className="px-3 py-2 font-mono font-medium text-[#1F1F1F]">
                            {f.name}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#6B4CE6]">{f.type}</td>
                          <td className="px-3 py-2">{f.nullable ? 'No' : 'Yes'}</td>
                          <td className="px-3 py-2 text-[#5C5C5C]">{f.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-[6px] border border-[#E2DFEC] p-6 text-center text-[#5C5C5C]">
                  No schema contracts defined on current pipeline nodes.
                </div>
              )}
            </div>
          )}

          {modal === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveSettings(draftSettings);
                onClose();
              }}
              className="space-y-3.5"
            >
              {dbStatus && (
                <div className="rounded-[6px] border border-[#E2DFEC] bg-[#FAF9FE] p-3">
                  <div className="font-semibold text-[#1F1F1F]">
                    Primary Platform Database (PostgreSQL + Drizzle ORM)
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-[#5C5C5C]">
                    Engine: {dbStatus.engine} · Host: {dbStatus.host}:{dbStatus.port} · DB:{' '}
                    {dbStatus.database}
                  </div>
                  {dbStatus.error && (
                    <div className="mt-1 text-[11px] text-[#B45309]">{dbStatus.error}</div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#242424]">
                    Backend Poll Interval (ms)
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={30000}
                    step={500}
                    value={draftSettings.autoRefreshMs}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        autoRefreshMs: Number(e.target.value),
                      })
                    }
                    className="h-8 w-full rounded-[4px] border border-[#D4D0E0] px-2.5 font-mono text-[12px] focus:border-[#6B4CE6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#242424]">
                    DLQ Alert Threshold (%)
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    max={100}
                    step={0.05}
                    value={draftSettings.alertThresholdPct}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        alertThresholdPct: Number(e.target.value),
                      })
                    }
                    className="h-8 w-full rounded-[4px] border border-[#D4D0E0] px-2.5 font-mono text-[12px] focus:border-[#6B4CE6] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftSettings.showEdgeThroughput}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        showEdgeThroughput: e.target.checked,
                      })
                    }
                    className="accent-[#6B4CE6]"
                  />
                  <span>Show stream data type badges on connecting wires</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftSettings.snapToGrid}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        snapToGrid: e.target.checked,
                      })
                    }
                    className="accent-[#6B4CE6]"
                  />
                  <span>Snap dragged pipeline nodes to 10px studio grid</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EAE8F0] pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 rounded-[4px] border border-[#D8D4E4] px-3 text-[12px] font-medium text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 rounded-[4px] bg-[#6B4CE6] px-4 text-[12px] font-semibold text-white hover:bg-[#5B3CD4] cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </form>
          )}

          {modal === 'help' && (
            <div className="space-y-3 text-[12.5px] text-[#424242]">
              <p>
                <strong>Scroll-Wheel Zoom & Pan:</strong> Use your mouse wheel anywhere on the canvas to zoom smoothly toward the cursor, or drag empty canvas space to pan.
              </p>
              <p>
                <strong>Typed Multi-Port Interconnects:</strong> Every node exposes typed input and output pins (<span className="font-mono">RAW_EVENTS</span>, <span className="font-mono">VALIDATED_RECORDS</span>, <span className="font-mono">AGGREGATED_METRICS</span>, <span className="font-mono">DLQ_ERRORS</span>, <span className="font-mono">CONFIG_STREAM</span>, <span className="font-mono">CDC_CHANGELOG</span>). Incompatible connections are blocked with real-time validation feedback.
              </p>
              <p>
                <strong>Real Event Testing & Connections:</strong> Use <em>Connections</em> to configure and probe live Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL endpoints, and use <em>Ingest Event</em> in the bottom dock to test Schema Validator & DLQ routing.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
