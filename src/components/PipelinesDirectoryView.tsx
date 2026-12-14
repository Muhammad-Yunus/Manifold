import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FolderKanban,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CLUSTERS } from '../data/initialPipeline';
import type {
  PipelineEnvironment,
  PipelineSummary,
  PipelineTemplateId,
} from '../types/pipeline';

interface PipelinesDirectoryViewProps {
  pipelines: PipelineSummary[];
  activePipelineId: string;
  loading: boolean;
  canEdit: boolean;
  onRefresh: () => void;
  onOpenPipeline: (pipelineId: string) => void;
  onCreatePipeline: (payload: {
    name: string;
    environment: PipelineEnvironment;
    cluster: string;
    template: PipelineTemplateId;
  }) => Promise<void>;
  onDeletePipeline: (pipelineId: string) => Promise<void>;
  onBackToStudio: () => void;
}

const TEMPLATE_OPTIONS: {
  id: PipelineTemplateId;
  label: string;
  description: string;
}[] = [
  {
    id: 'blank',
    label: 'Minimal Starter (Kafka → Validator → PostgreSQL)',
    description: 'Clean 3-node typed DAG ready for custom brokers and sinks.',
  },
  {
    id: 'ecom-flow',
    label: 'Multi-Ingest Order Flow (Kafka + RabbitMQ → Spark → PG + ES)',
    description: 'Full dual-ingress streaming topology with DLQ quarantine.',
  },
  {
    id: 'fraud-scoring',
    label: 'Payment Risk & Fraud Scoring (Kafka → Spark → Kafka + PG)',
    description: 'Windowed anomaly scoring with dual alert and relational sinks.',
  },
  {
    id: 'cdc-sync',
    label: 'PostgreSQL CDC Mirror (PG WAL → PySpark SQL → ES + RabbitMQ)',
    description: 'Change data capture projection into search and queue consumers.',
  },
  {
    id: 'db-sync',
    label: 'DB-to-DB Sync via Kafka + Backpressure (CDC → Function → Buffer → PG)',
    description: 'High-pressure CDC replication paced safely into target PostgreSQL.',
  },
];

const ENV_ORDER: string[] = ['Production', 'Staging', 'Development'];

export const PipelinesDirectoryView: React.FC<PipelinesDirectoryViewProps> = ({
  pipelines,
  activePipelineId,
  loading,
  canEdit,
  onRefresh,
  onOpenPipeline,
  onCreatePipeline,
  onDeletePipeline,
  onBackToStudio,
}) => {
  const [envFilter, setEnvFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newEnv, setNewEnv] = useState<PipelineEnvironment>('Staging');
  const [newCluster, setNewCluster] = useState<string>(CLUSTERS[1] ?? CLUSTERS[0]);
  const [newTemplate, setNewTemplate] = useState<PipelineTemplateId>('blank');
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const environments = useMemo(() => {
    const found = new Set<string>(ENV_ORDER);
    for (const p of pipelines) {
      if (p.environment) found.add(p.environment);
    }
    return Array.from(found);
  }, [pipelines]);

  const envCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of pipelines) {
      map.set(p.environment, (map.get(p.environment) ?? 0) + 1);
    }
    return map;
  }, [pipelines]);

  const filteredPipelines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pipelines.filter((p) => {
      if (envFilter !== 'ALL' && p.environment !== envFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.environment.toLowerCase().includes(q) ||
        p.cluster.toLowerCase().includes(q)
      );
    });
  }, [pipelines, envFilter, searchQuery]);

  const groupedByEnv = useMemo(() => {
    const groups = new Map<string, PipelineSummary[]>();
    for (const p of filteredPipelines) {
      const list = groups.get(p.environment) ?? [];
      list.push(p);
      groups.set(p.environment, list);
    }

    const orderedKeys = Array.from(groups.keys()).sort((a, b) => {
      const ia = ENV_ORDER.indexOf(a);
      const ib = ENV_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b);
    });

    return orderedKeys.map((env) => ({
      environment: env,
      items: groups.get(env) ?? [],
    }));
  }, [filteredPipelines]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !canEdit) return;
    setCreating(true);
    try {
      await onCreatePipeline({
        name: newName.trim(),
        environment: newEnv,
        cluster: newCluster,
        template: newTemplate,
      });
      setNewName('');
      setIsCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!canEdit || pipelines.length <= 1) return;
    setDeletingId(id);
    try {
      await onDeletePipeline(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#FAFAFA] px-6 py-6">
      <div className="mx-auto max-w-[1200px] space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E2EE] pb-5">
          <div>
            <div className="flex items-center gap-2 text-[12px] text-[#66617B]">
              <span>Workspace Directory</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{pipelines.length} persisted pipelines</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {pipelines.filter((p) => p.state === 'RUNNING').length} running
              </span>
            </div>
            <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-[#1F1F1F]">
              Streaming Pipelines by Environment
            </h1>
            <p className="mt-1 text-[13px] text-[#5C5C5C]">
              Select any pipeline across Production, Staging, or Development to open its DAG topology, live telemetry, and stack bindings.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3.5 text-[12.5px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Return to Active Canvas</span>
              <ArrowRight size={13} />
            </button>

            <button
              type="button"
              onClick={onRefresh}
              title="Refresh pipeline list"
              aria-label="Refresh pipeline list"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#D8D4E4] bg-white text-[#5C5C5C] transition-colors hover:bg-[#F5F3FA] hover:text-[#1F1F1F] cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-4 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#5B3CD4] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={14} />
                <span>New Pipeline</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Bar: Environment Segmented Control + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-[6px] border border-[#E2DFEC] bg-[#F3F1F8] p-1">
            <button
              type="button"
              onClick={() => setEnvFilter('ALL')}
              className={`rounded-[4px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                envFilter === 'ALL'
                  ? 'bg-white text-[#1F1F1F] shadow-2xs'
                  : 'text-[#5C5C5C] hover:text-[#1F1F1F]'
              }`}
            >
              All Environments ({pipelines.length})
            </button>
            {environments.map((env) => {
              const count = envCounts.get(env) ?? 0;
              const isActive = envFilter === env;
              return (
                <button
                  key={env}
                  type="button"
                  onClick={() => setEnvFilter(env)}
                  className={`rounded-[4px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    isActive
                      ? 'bg-white text-[#1F1F1F] shadow-2xs'
                      : 'text-[#5C5C5C] hover:text-[#1F1F1F]'
                  }`}
                >
                  {env} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by pipeline name, ID, or cluster..."
              aria-label="Filter pipelines"
              className="h-9 w-full rounded-[4px] border border-[#D8D4E4] bg-white pr-8 pl-3 text-[12.5px] text-[#1F1F1F] placeholder-[#8A8894] focus:border-[#6B4CE6] focus:outline-none"
            />
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#767676]"
            />
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && pipelines.length === 0 ? (
          <div className="space-y-4">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-36 animate-pulse rounded-[8px] border border-[#E2DFEC] bg-white"
              />
            ))}
          </div>
        ) : groupedByEnv.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#D4D0E0] bg-white px-6 py-14 text-center">
            <FolderKanban size={24} className="text-[#8A8894]" />
            <h2 className="mt-3 text-[14px] font-semibold text-[#1F1F1F]">
              No pipelines match this filter
            </h2>
            <p className="mt-1 text-[12.5px] text-[#5C5C5C]">
              Adjust your environment selection or search query, or create a new streaming pipeline.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEnvFilter('ALL');
                  setSearchQuery('');
                }}
                className="h-8 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#1F1F1F] hover:bg-[#F5F3FA] cursor-pointer"
              >
                Reset Filters
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(true)}
                  className="h-8 rounded-[4px] bg-[#6B4CE6] px-3 text-[12px] font-semibold text-white hover:bg-[#5B3CD4] cursor-pointer"
                >
                  New Pipeline
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByEnv.map(({ environment, items }) => {
              const runningCount = items.filter((i) => i.state === 'RUNNING').length;
              return (
                <section key={environment} className="space-y-2.5">
                  {/* Environment Category Header */}
                  <div className="flex items-baseline justify-between px-0.5">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="text-[15px] font-semibold text-[#1F1F1F]">
                        {environment}
                      </h2>
                      <span className="text-[12px] text-[#66617B] tabular-nums">
                        {items.length} {items.length === 1 ? 'pipeline' : 'pipelines'}
                        {' · '}
                        {runningCount} running
                      </span>
                    </div>
                  </div>

                  {/* Pipelines Table inside Single Clean Container */}
                  <div className="overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#EAE8F0] bg-[#FAF9FE] text-[11px] font-semibold text-[#5C5C5C]">
                          <th className="px-4 py-2.5">Pipeline Name & Version</th>
                          <th className="px-4 py-2.5">State</th>
                          <th className="px-4 py-2.5">Target Cluster</th>
                          <th className="px-4 py-2.5 text-right">Topology</th>
                          <th className="px-4 py-2.5 text-right">Records / DLQ</th>
                          <th className="px-4 py-2.5">Last Updated</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EEF6] text-[12.5px]">
                        {items.map((item) => {
                          const isCurrent = item.id === activePipelineId;
                          const isRunning = item.state === 'RUNNING';
                          return (
                            <tr
                              key={item.id}
                              onClick={() => onOpenPipeline(item.id)}
                              className={`transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#F7F4FD] hover:bg-[#F2EDFC]'
                                  : 'hover:bg-[#FAF9FE]'
                              }`}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-[#1F1F1F]">
                                    {item.name}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[11px] font-semibold text-[#6B4CE6]">
                                      · Active in Studio
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[#66617B]">
                                  <span>{item.id}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.version}</span>
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold ${
                                    isRunning ? 'text-[#15803D]' : 'text-[#5C5C5C]'
                                  }`}
                                >
                                  {isRunning ? <Play size={11} className="fill-current" /> : <Pause size={11} />}
                                  <span>{item.state}</span>
                                </span>
                              </td>

                              <td className="px-4 py-3 font-mono text-[11.5px] text-[#424242]">
                                {item.cluster}
                              </td>

                              <td className="px-4 py-3 text-right font-mono text-[11.5px] text-[#424242] tabular-nums">
                                {item.nodeCount} nodes · {item.edgeCount} wires
                              </td>

                              <td className="px-4 py-3 text-right font-mono text-[11.5px] tabular-nums">
                                <span className="text-[#1F1F1F]">{item.recordCount} rec</span>
                                <span className="mx-1 text-[#A19CB0]">/</span>
                                <span
                                  className={
                                    item.dlqCount > 0 ? 'font-semibold text-[#DC2626]' : 'text-[#5C5C5C]'
                                  }
                                >
                                  {item.dlqCount} dlq
                                </span>
                              </td>

                              <td className="px-4 py-3 text-[11.5px] text-[#5C5C5C]">
                                <div className="truncate max-w-[160px]">{item.updatedBy}</div>
                                <div className="font-mono text-[10.5px] text-[#767676] tabular-nums">
                                  {item.updatedAt.slice(0, 16).replace('T', ' ')}
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenPipeline(item.id);
                                    }}
                                    className={`inline-flex h-7 items-center gap-1 rounded-[4px] px-2.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      isCurrent
                                        ? 'bg-[#6B4CE6] text-white hover:bg-[#5B3CD4]'
                                        : 'border border-[#D4D0E0] bg-white text-[#1F1F1F] hover:border-[#6B4CE6] hover:text-[#4A2FC5]'
                                    }`}
                                  >
                                    <span>{isCurrent ? 'Open Canvas' : 'Navigate'}</span>
                                    <ArrowRight size={11} />
                                  </button>

                                  {canEdit && pipelines.length > 1 && (
                                    <button
                                      type="button"
                                      disabled={deletingId === item.id}
                                      onClick={(e) => handleDelete(e, item.id)}
                                      title={`Delete ${item.name}`}
                                      aria-label={`Delete ${item.name}`}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#E2DFEC] bg-white text-[#616161] transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50 cursor-pointer"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Pipeline Modal */}
      {isCreateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181526]/40 p-4 backdrop-blur-[1px]"
          onClick={() => setIsCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E0E0E0] bg-[#F5F3FA] px-5 py-3.5">
              <h2 className="text-[14.5px] font-semibold text-[#1F1F1F]">
                Create New Streaming Pipeline
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close modal"
                className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[#5C5C5C] hover:bg-[#EAE5F6] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 p-5 text-[12.5px]">
              <div>
                <label className="mb-1 block font-semibold text-[#242424]">
                  Pipeline Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Clickstream Attribution [PROD]"
                  className="h-9 w-full rounded-[4px] border border-[#D4D0E0] px-3 text-[13px] focus:border-[#6B4CE6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#242424]">
                    Environment Category
                  </label>
                  <select
                    value={newEnv}
                    onChange={(e) => setNewEnv(e.target.value as PipelineEnvironment)}
                    className="h-9 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[12.5px] focus:border-[#6B4CE6] focus:outline-none"
                  >
                    <option value="Production">Production</option>
                    <option value="Staging">Staging</option>
                    <option value="Development">Development</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#242424]">
                    Target Cluster
                  </label>
                  <select
                    value={newCluster}
                    onChange={(e) => setNewCluster(e.target.value)}
                    className="h-9 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[12px] focus:border-[#6B4CE6] focus:outline-none"
                  >
                    {CLUSTERS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-[#242424]">
                  Initial DAG Topology
                </label>
                <div className="space-y-1.5">
                  {TEMPLATE_OPTIONS.map((tpl) => (
                    <label
                      key={tpl.id}
                      className={`flex items-start gap-2.5 rounded-[5px] border p-2.5 transition-colors cursor-pointer ${
                        newTemplate === tpl.id
                          ? 'border-[#6B4CE6] bg-[#FAF9FE]'
                          : 'border-[#E2DFEC] hover:border-[#C6BEDD]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="pipelineTemplate"
                        checked={newTemplate === tpl.id}
                        onChange={() => setNewTemplate(tpl.id)}
                        className="mt-0.5 accent-[#6B4CE6]"
                      />
                      <div>
                        <div className="font-medium text-[#1F1F1F]">{tpl.label}</div>
                        <div className="text-[11px] text-[#66617B]">{tpl.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#EAE8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="h-8 rounded-[4px] border border-[#D4D0E0] bg-white px-3.5 text-[12px] font-medium text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="h-8 rounded-[4px] bg-[#6B4CE6] px-4 text-[12px] font-semibold text-white hover:bg-[#5B3CD4] disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Creating…' : 'Create & Open Studio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
