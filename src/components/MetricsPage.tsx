import React from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import type {
  ExecutionLogEntry,
  PipelineGraph,
  StackConnection,
  TelemetrySnapshot,
} from '../types/pipeline';
import { NodeIcon, TechProductLogo } from './NodeIcon';

interface MetricsPageProps {
  graph: PipelineGraph;
  connections: StackConnection[];
  telemetry: TelemetrySnapshot;
  logs: ExecutionLogEntry[];
  onRefresh: () => void;
  onOpenConnections: () => void;
  onBackToStudio: () => void;
}

export const MetricsPage: React.FC<MetricsPageProps> = ({
  graph,
  connections,
  telemetry,
  logs,
  onRefresh,
  onOpenConnections,
  onBackToStudio,
}) => {
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAFAFA]">
      {/* Page Header */}
      <div className="shrink-0 border-b border-[#E0E0E0] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1F]">
              Metrics & Telemetry
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#5C5C5C]">
              <span>
                Active Pipeline:{' '}
                <strong className="font-semibold text-[#1F1F1F]">{graph.name}</strong>
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>{graph.environment}</span>
              <span className="text-[#CBC6DA]">·</span>
              <span className="font-mono">{graph.cluster}</span>
              <span className="text-[#CBC6DA]">·</span>
              <span
                className={`font-semibold ${
                  graph.state === 'RUNNING'
                    ? 'text-[#15803D]'
                    : graph.state === 'DRY_RUN'
                      ? 'text-[#6B4CE6]'
                      : 'text-[#5C5C5C]'
                }`}
              >
                {graph.state}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>Back to Studio</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1320px] space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-4">
              <div className="text-[11.5px] font-medium text-[#66617B]">Persisted Records</div>
              <div className="mt-1.5 font-mono text-[22px] font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.throughputPerSec.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-[#767676]">
                Committed stream records in database
              </div>
            </div>

            <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-4">
              <div className="text-[11.5px] font-medium text-[#66617B]">Avg Probe Latency</div>
              <div className="mt-1.5 font-mono text-[22px] font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.latencyMs > 0 ? `${telemetry.latencyMs}ms` : 'Unprobed'}
              </div>
              <div className="mt-1 text-[11px] text-[#767676]">
                TCP / protocol health check RTT
              </div>
            </div>

            <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-4">
              <div className="text-[11.5px] font-medium text-[#66617B]">DLQ Quarantined</div>
              <div
                className={`mt-1.5 font-mono text-[22px] font-semibold tabular-nums ${
                  telemetry.dlqRatePerSec > 0 ? 'text-[#DC2626]' : 'text-[#1F1F1F]'
                }`}
              >
                {telemetry.dlqRatePerSec}
              </div>
              <div className="mt-1 text-[11px] text-[#767676] tabular-nums">
                {telemetry.dlqAlertPercent.toFixed(1)}% of total events
              </div>
            </div>

            <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-4">
              <div className="text-[11.5px] font-medium text-[#66617B]">Stack Health</div>
              <div className="mt-1.5 font-mono text-[22px] font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.sparkCpuPct}%
              </div>
              <div className="mt-1 text-[11px] text-[#767676]">{telemetry.uptimeLabel}</div>
            </div>
          </div>

          {/* Two-Column Breakdown */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Connectors RTT */}
            <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white lg:col-span-6">
              <div className="flex items-center justify-between border-b border-[#E5E2EE] bg-[#FAF9FE] px-4 py-3">
                <div className="text-[13px] font-semibold text-[#1F1F1F]">
                  Infrastructure Stack Connectors ({telemetry.uptimeLabel})
                </div>
                <button
                  type="button"
                  onClick={onOpenConnections}
                  className="text-[11.5px] font-medium text-[#6B4CE6] hover:underline cursor-pointer"
                >
                  Manage connections
                </button>
              </div>
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-[#E5E2EE] bg-white text-[11px] font-semibold text-[#5C5C5C]">
                  <tr>
                    <th className="px-4 py-2">Technology & Name</th>
                    <th className="px-4 py-2">Endpoint</th>
                    <th className="px-4 py-2 text-right">Probe RTT</th>
                    <th className="px-4 py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF6]">
                  {connections.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FAF9FE]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <TechProductLogo technology={c.technology} size={14} />
                          <span className="font-medium text-[#1F1F1F]">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#5C5C5C]">
                        {c.host}:{c.port}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11.5px] tabular-nums">
                        {c.lastLatencyMs ? `${c.lastLatencyMs}ms` : '—'}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono text-[11px] font-semibold ${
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
                  {connections.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-[#66617B]">
                        No stack connections configured.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Execution Topology */}
            <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white lg:col-span-6">
              <div className="flex items-center justify-between border-b border-[#E5E2EE] bg-[#FAF9FE] px-4 py-3">
                <div className="text-[13px] font-semibold text-[#1F1F1F]">
                  Execution Topology ({graph.nodes.length} nodes · {graph.edges.length} edges)
                </div>
                <span className="font-mono text-[11px] text-[#66617B]">{graph.version}</span>
              </div>
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-[#E5E2EE] bg-white text-[11px] font-semibold text-[#5C5C5C]">
                  <tr>
                    <th className="px-4 py-2">Node</th>
                    <th className="px-4 py-2">Resource</th>
                    <th className="px-4 py-2 text-right">Ports</th>
                    <th className="px-4 py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF6]">
                  {graph.nodes.map((n) => (
                    <tr key={n.id} className="hover:bg-[#FAF9FE]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <NodeIcon kind={n.kind} size={14} variant="plain" />
                          <span className="font-medium text-[#1F1F1F]">{n.title}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#5C5C5C]">
                        {n.subtitle}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11.5px] tabular-nums">
                        {n.inputs.length} in / {n.outputs.length} out
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-medium text-[11.5px] ${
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

          {/* Recent Execution Logs */}
          <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white">
            <div className="border-b border-[#E5E2EE] bg-[#FAF9FE] px-4 py-3 text-[13px] font-semibold text-[#1F1F1F]">
              Recent Execution Events ({logs.length})
            </div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-[11.5px]">
                <thead className="border-b border-[#E5E2EE] bg-white text-[11px] font-semibold text-[#5C5C5C]">
                  <tr>
                    <th className="px-4 py-2">Timestamp</th>
                    <th className="px-4 py-2">Level</th>
                    <th className="px-4 py-2">Source</th>
                    <th className="px-4 py-2">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF6]">
                  {logs.slice(0, 25).map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF9FE]">
                      <td className="px-4 py-2 font-mono text-[#66617B] tabular-nums whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td
                        className={`px-4 py-2 font-mono font-semibold whitespace-nowrap ${
                          log.level === 'ERROR'
                            ? 'text-[#DC2626]'
                            : log.level === 'WARN'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {log.level}
                      </td>
                      <td className="px-4 py-2 font-medium text-[#1F1F1F] whitespace-nowrap">
                        {log.component}
                      </td>
                      <td className="px-4 py-2 text-[#424242]">{log.message}</td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[#66617B]">
                        No execution logs recorded yet for this pipeline.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
