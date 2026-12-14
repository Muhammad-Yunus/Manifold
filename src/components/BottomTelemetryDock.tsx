import React, { useMemo, useState } from 'react';
import { ChevronUp, RotateCw, Send, Trash2, X } from 'lucide-react';
import type {
  DlqMessage,
  ExecutionLogEntry,
  PipelineNode,
  StreamRecord,
  TelemetrySnapshot,
} from '../types/pipeline';

export type TelemetryDockTab =
  | 'Live Data Inspector'
  | 'Execution Logs'
  | 'Metrics & Latency'
  | 'DLQ Manager';

interface BottomTelemetryDockProps {
  isOpen: boolean;
  activeTab: TelemetryDockTab;
  onChangeTab: (tab: TelemetryDockTab) => void;
  onToggleOpen: () => void;
  records: StreamRecord[];
  logs: ExecutionLogEntry[];
  dlqMessages: DlqMessage[];
  telemetry: TelemetrySnapshot;
  nodes: PipelineNode[];
  canExecute: boolean;
  canReplayDlq: boolean;
  onIngestTestEvent: (payload: {
    order_id: string;
    customer_id: string;
    total_amount: number | string;
    currency: string;
    status: string;
    source: string;
    sourceNodeId?: string;
  }) => Promise<void>;
  onReplayDlq: (msg: DlqMessage) => void;
  onDiscardDlq: (id: string) => void;
}

function buildSparklinePoints(
  values: number[],
  width: number,
  height: number,
  padding = 4
): { linePoints: string; areaPoints: string } {
  if (values.length === 0) return { linePoints: '', areaPoints: '' };
  const normalized = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...normalized);
  const max = Math.max(...normalized);
  const range = Math.max(1, max - min);
  const stepX = (width - padding * 2) / Math.max(1, normalized.length - 1);

  const coords = normalized.map((val, idx) => {
    const x = padding + idx * stepX;
    const y =
      height - padding - ((val - min) / range) * (height - padding * 2);
    return { x, y };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints = `${padding},${height - padding} ${linePoints} ${
    coords[coords.length - 1].x.toFixed(1)
  },${height - padding}`;
  return { linePoints, areaPoints };
}

export const BottomTelemetryDock: React.FC<BottomTelemetryDockProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onToggleOpen,
  records,
  logs,
  dlqMessages,
  telemetry,
  nodes,
  canExecute,
  canReplayDlq,
  onIngestTestEvent,
  onReplayDlq,
  onDiscardDlq,
}) => {
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'PENDING'>('ALL');

  const [orderIdInput, setOrderIdInput] = useState('ORD-9501');
  const [custIdInput, setCustIdInput] = useState('CUST-320');
  const [amountInput, setAmountInput] = useState('148.50');
  const [currencyInput, setCurrencyInput] = useState('USD');
  const [submitting, setSubmitting] = useState(false);

  const sourceNodes = useMemo(
    () =>
      nodes.filter(
        (n) =>
          n.inputs.length === 0 &&
          (n.kind === 'kafka-consumer' ||
            n.kind === 'rabbitmq-ingest' ||
            n.kind === 'postgres-cdc')
      ),
    [nodes]
  );

  const [selectedSourceId, setSelectedSourceId] = useState<string>('');

  const activeSourceNode = useMemo(() => {
    if (sourceNodes.length === 0) return null;
    return sourceNodes.find((n) => n.id === selectedSourceId) ?? sourceNodes[0];
  }, [sourceNodes, selectedSourceId]);

  const throughputSvg = useMemo(
    () => buildSparklinePoints(telemetry.throughputSeries, 300, 62, 4),
    [telemetry.throughputSeries]
  );

  const filteredRecords = useMemo(() => {
    if (statusFilter === 'ALL') return records;
    return records.filter((r) => r.status === statusFilter);
  }, [records, statusFilter]);

  const filteredLogs = useMemo(() => {
    if (logLevelFilter === 'ALL') return logs;
    return logs.filter((l) => l.level === logLevelFilter);
  }, [logs, logLevelFilter]);

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecute) return;
    setSubmitting(true);
    try {
      const sourceTopic =
        activeSourceNode?.config.topicOrTable ||
        activeSourceNode?.subtitle ||
        'orders.ecom.prod';
      await onIngestTestEvent({
        order_id: orderIdInput,
        customer_id: custIdInput,
        total_amount: amountInput,
        currency: currencyInput,
        status: 'SUCCESS',
        source: sourceTopic,
        sourceNodeId: activeSourceNode?.id,
      });
      const numMatch = orderIdInput.match(/(\d+)$/);
      if (numMatch) {
        const nextNum = Number(numMatch[1]) + 1;
        setOrderIdInput(`ORD-${nextNum}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return (
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-[#E0E0E0] bg-white px-4">
        <div className="flex items-center gap-3 text-[12px]">
          <span className="font-semibold text-[#1F1F1F]">Metrics & Live Data</span>
          <span className="text-[#767676] tabular-nums">
            Persisted Records: {records.length} · DLQ Quarantine: {dlqMessages.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium text-[#6B4CE6] hover:bg-[#F5F3FA] cursor-pointer"
        >
          <ChevronUp size={14} />
          <span>Expand Dock</span>
        </button>
      </div>
    );
  }

  return (
    <section className="flex h-[242px] shrink-0 flex-col border-t border-[#E0E0E0] bg-white">
      {/* Dock Title & Tabs */}
      <div className="flex items-center justify-between border-b border-[#E0E0E0] px-4 pt-2">
        <div className="flex items-center gap-6">
          <h3 className="pb-2 text-[13px] font-semibold text-[#1F1F1F] whitespace-nowrap">
            Metrics & Live Data
          </h3>

          <div className="flex items-center gap-5">
            {(
              [
                'Live Data Inspector',
                'Execution Logs',
                'Metrics & Latency',
                'DLQ Manager',
              ] as TelemetryDockTab[]
            ).map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onChangeTab(tab)}
                  className={`relative pb-2 text-[12px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'font-semibold text-[#6B4CE6]'
                      : 'font-medium text-[#5C5C5C] hover:text-[#1F1F1F]'
                  }`}
                >
                  {tab}
                  {tab === 'DLQ Manager' && dlqMessages.length > 0 && (
                    <span className="ml-1.5 font-mono text-[10.5px] font-semibold text-[#DC2626] tabular-nums">
                      ({dlqMessages.length})
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-t bg-[#6B4CE6]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pb-1.5">
          {activeTab === 'Live Data Inspector' && (
            <div className="hidden items-center gap-1 rounded-[4px] border border-[#E2DFEC] bg-[#FAF9FE] p-0.5 sm:flex">
              {(['ALL', 'SUCCESS', 'PENDING'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-[3px] px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-[#1F1F1F] shadow-2xs'
                      : 'text-[#66617B] hover:text-[#1F1F1F]'
                  }`}
                >
                  {status === 'ALL' ? 'All' : status}
                </button>
              ))}
            </div>
          )}

          {activeTab === 'Execution Logs' && (
            <div className="flex items-center gap-1 rounded-[4px] border border-[#E2DFEC] bg-[#FAF9FE] p-0.5">
              {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogLevelFilter(lvl)}
                  className={`rounded-[3px] px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                    logLevelFilter === lvl
                      ? 'bg-white text-[#1F1F1F] shadow-2xs'
                      : 'text-[#66617B] hover:text-[#1F1F1F]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse Metrics & Live Data dock"
            aria-label="Close Metrics & Live Data dock"
            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#616161] hover:bg-[#F5F3FA] hover:text-[#1F1F1F] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-hidden px-4 py-2.5">
        {activeTab === 'Live Data Inspector' && (
          <div className="grid h-full grid-cols-12 gap-3.5">
            {/* Left: Persisted Records Table + Real Event Dispatch Bar */}
            <div className="col-span-12 flex flex-col overflow-hidden rounded-[6px] border border-[#E2DFEC] bg-white lg:col-span-7">
              {canExecute && (
                <form
                  onSubmit={handleIngest}
                  className="flex flex-wrap items-center gap-1.5 border-b border-[#EAE8F0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-[#4A2FC5]">Ingest Event:</span>
                  {sourceNodes.length > 0 && (
                    <select
                      aria-label="Source Node"
                      value={activeSourceNode?.id ?? ''}
                      onChange={(e) => setSelectedSourceId(e.target.value)}
                      className="h-6 max-w-40 rounded-[3px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[10.5px] text-[#1F1F1F]"
                    >
                      {sourceNodes.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.title.split(' ')[0]}: {src.config.topicOrTable || src.subtitle}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    value={orderIdInput}
                    onChange={(e) => setOrderIdInput(e.target.value)}
                    placeholder="order_id"
                    aria-label="Order ID"
                    className="h-6 w-22 rounded-[3px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[11px]"
                  />
                  <input
                    value={custIdInput}
                    onChange={(e) => setCustIdInput(e.target.value)}
                    placeholder="customer_id"
                    aria-label="Customer ID"
                    className="h-6 w-22 rounded-[3px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[11px]"
                  />
                  <input
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="amount"
                    aria-label="Total amount"
                    className="h-6 w-20 rounded-[3px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[11px]"
                  />
                  <input
                    value={currencyInput}
                    onChange={(e) => setCurrencyInput(e.target.value)}
                    placeholder="USD"
                    aria-label="Currency"
                    className="h-6 w-12 rounded-[3px] border border-[#D4D0E0] bg-white px-1.5 font-mono text-[11px]"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-6 items-center gap-1 rounded-[3px] bg-[#6B4CE6] px-2.5 font-medium text-white hover:bg-[#5B3CD4] disabled:opacity-50 cursor-pointer"
                  >
                    <Send size={10} />
                    <span>{submitting ? 'Validating…' : 'Send Through DAG'}</span>
                  </button>
                </form>
              )}

              <div className="flex-1 overflow-y-auto">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#FAF9FE] text-[11px] font-semibold text-[#424242]">
                    <tr className="border-b border-[#E5E2EE]">
                      <th className="px-3 py-1.5">order_id</th>
                      <th className="px-3 py-1.5">customer_id</th>
                      <th className="px-3 py-1.5">total_amount</th>
                      <th className="px-3 py-1.5">status</th>
                      <th className="px-3 py-1.5">timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF6]">
                    {filteredRecords.map((row, i) => (
                      <tr
                        key={`${row.order_id}-${row.timestamp}-${i}`}
                        className="transition-colors hover:bg-[#FAF9FE]"
                      >
                        <td className="px-3 py-1.5 font-mono text-[11.5px] font-medium text-[#1F1F1F] tabular-nums">
                          {row.order_id}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-[11.5px] text-[#424242] tabular-nums">
                          {row.customer_id}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-[11.5px] text-[#1F1F1F] tabular-nums">
                          {row.total_amount.toFixed(2)}{' '}
                          <span className="text-[10px] text-[#66617B]">{row.currency || 'USD'}</span>
                        </td>
                        <td className="px-3 py-1.5 font-mono text-[11px] font-semibold">
                          <span
                            className={
                              row.status === 'SUCCESS'
                                ? 'text-[#15803D]'
                                : row.status === 'PENDING'
                                  ? 'text-[#B45309]'
                                  : 'text-[#DC2626]'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono text-[11px] text-[#5C5C5C] tabular-nums">
                          {row.timestamp}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right: Deterministic DB-Backed Sparkline & Telemetry */}
            <div className="col-span-6 hidden flex-col justify-between rounded-[6px] border border-[#E2DFEC] bg-[#FCFBFE] p-3 lg:col-span-3 lg:flex">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[#5C5C5C]">
                  Order Value Trend ($)
                </span>
                <span className="font-mono text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                  {records.length} rows
                </span>
              </div>
              <svg
                viewBox="0 0 300 62"
                className="mt-1 h-[76px] w-full overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="throughputArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6B4CE6" stopOpacity="0.20" />
                    <stop offset="100%" stopColor="#6B4CE6" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <polygon points={throughputSvg.areaPoints} fill="url(#throughputArea)" />
                <polyline
                  fill="none"
                  stroke="#6B4CE6"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={throughputSvg.linePoints}
                />
              </svg>
            </div>

            <div className="col-span-6 hidden flex-col gap-2 lg:col-span-2 lg:flex">
              <div className="flex flex-1 flex-col justify-center rounded-[6px] border border-[#E2DFEC] bg-[#FCFBFE] px-3 py-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#5C5C5C]">DLQ Quarantine</span>
                  <span className="font-mono font-semibold text-[#DC2626] tabular-nums">
                    {dlqMessages.length}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10.5px] text-[#767676]">
                  <span>Probe Latency</span>
                  <span className="font-mono font-medium text-[#1F1F1F] tabular-nums">
                    {telemetry.latencyMs > 0 ? `${telemetry.latencyMs}ms` : 'Unprobed'}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-center gap-1.5 rounded-[6px] border border-[#E2DFEC] bg-[#FCFBFE] px-3 py-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#5C5C5C]">Stack Health</span>
                  <span className="font-mono text-[11px] font-semibold text-[#1F1F1F] tabular-nums">
                    {telemetry.sparkCpuPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8E5F2]">
                  <div
                    style={{ width: `${telemetry.sparkCpuPct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      telemetry.sparkCpuPct === 100
                        ? 'bg-[#16A34A]'
                        : telemetry.sparkCpuPct > 0
                          ? 'bg-[#6B4CE6]'
                          : 'bg-[#CBD5E1]'
                    }`}
                  />
                </div>
                <div className="text-[10px] text-[#767676]">{telemetry.uptimeLabel}</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Execution Logs' && (
          <div className="h-full overflow-y-auto rounded-[6px] border border-[#E2DFEC] bg-[#FCFBFE] font-mono text-[11.5px]">
            <div className="divide-y divide-[#EFEBF7]">
              {filteredLogs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 px-3 py-1.5 hover:bg-white">
                  <span className="shrink-0 text-[#767676] tabular-nums">
                    {entry.timestamp}
                  </span>
                  <span
                    className={`w-11 shrink-0 font-semibold ${
                      entry.level === 'ERROR'
                        ? 'text-[#DC2626]'
                        : entry.level === 'WARN'
                          ? 'text-[#D97706]'
                          : 'text-[#6B4CE6]'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="w-36 shrink-0 truncate font-medium text-[#1F1F1F]">
                    {entry.component}
                  </span>
                  <span className="text-[#424242]">{entry.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'Metrics & Latency' && (
          <div className="grid h-full grid-cols-2 gap-2.5 overflow-y-auto pr-1 md:grid-cols-4">
            {nodes.map((node) => {
              const toneClass =
                node.statusTone === 'green'
                  ? 'text-[#15803D]'
                  : node.statusTone === 'red'
                    ? 'text-[#DC2626]'
                    : node.statusTone === 'amber'
                      ? 'text-[#B45309]'
                      : node.statusTone === 'blue'
                        ? 'text-[#4A2FC5]'
                        : 'text-[#5C5C5C]';
              return (
                <div
                  key={node.id}
                  className="flex flex-col justify-between rounded-[6px] border border-[#E2DFEC] bg-[#FCFBFE] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] font-semibold text-[#1F1F1F]">
                      {node.title}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#6B4CE6] tabular-nums">
                      {node.metrics.latencyMs !== undefined && node.metrics.latencyMs > 0
                        ? `${node.metrics.latencyMs}ms`
                        : '—'}
                    </span>
                  </div>
                  <div className="truncate font-mono text-[10.5px] text-[#66617B]">
                    {node.subtitle}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between border-t border-[#ECE9F4] pt-1.5 text-[11px]">
                    <span className="font-mono font-medium text-[#1F1F1F] tabular-nums">
                      {node.metrics.primaryRateLabel}
                    </span>
                    <span className={`font-medium ${toneClass}`}>{node.statusLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'DLQ Manager' && (
          <div className="h-full overflow-y-auto rounded-[6px] border border-[#E2DFEC] bg-white">
            {dlqMessages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[12px] text-[#5C5C5C]">
                Quarantine queue is empty. All persisted streaming events passed schema validation.
              </div>
            ) : (
              <div className="divide-y divide-[#EFEBF7]">
                {dlqMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 hover:bg-[#FAF9FE]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <span className="font-mono font-semibold text-[#DC2626]">
                          {msg.errorCode}
                        </span>
                        <span className="text-[#767676]">·</span>
                        <span className="font-mono text-[#1F1F1F]">{msg.sourceTopic}</span>
                        <span className="text-[#767676]">·</span>
                        <span className="font-mono text-[#767676] tabular-nums">
                          {msg.timestamp}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#424242]">{msg.reason}</div>
                      <pre className="mt-1 truncate font-mono text-[10.5px] text-[#66617B]">
                        {JSON.stringify(msg.payload)}
                      </pre>
                    </div>
                    {canReplayDlq && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onReplayDlq(msg)}
                          className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[#6B4CE6] px-2.5 text-[11px] font-medium text-white hover:bg-[#5B3CD4] cursor-pointer"
                        >
                          <RotateCw size={11} />
                          <span>Replay</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDiscardDlq(msg.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#D8D4E4] bg-white px-2 text-[11px] font-medium text-[#5C5C5C] hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={11} />
                          <span>Discard</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
