import React from 'react';
import {
  BarChart2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  GitFork,
  LogOut,
  Pause,
  Play,
  Plug,
  RotateCcw,
  Settings,
  Shield,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { CLUSTERS } from '../data/initialPipeline';
import type {
  AuthUser,
  PipelineExecutionState,
  TelemetrySnapshot,
} from '../types/pipeline';

interface TopHeaderProps {
  activeView: 'pipelines' | 'studio';
  breadcrumb: string[];
  version: string;
  cluster: string;
  executionState: PipelineExecutionState;
  telemetry: TelemetrySnapshot;
  alertThresholdPct: number;
  currentUser: AuthUser;
  onOpenPipelinesList: () => void;
  onClusterChange: (cluster: string) => void;
  onRunFlow: () => void;
  onPauseFlow: () => void;
  onDryRun: () => void;
  onDeploy: () => void;
  onResetPipeline: () => void;
  onLogout: () => void;
  onOpenModal: (
    modal:
      | 'metrics'
      | 'schema-registry'
      | 'settings'
      | 'dlq'
      | 'connections'
      | 'rbac'
  ) => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeView,
  breadcrumb,
  version,
  cluster,
  executionState,
  telemetry,
  alertThresholdPct,
  currentUser,
  onOpenPipelinesList,
  onClusterChange,
  onRunFlow,
  onPauseFlow,
  onDryRun,
  onDeploy,
  onResetPipeline,
  onLogout,
  onOpenModal,
}) => {
  const isRunning = executionState === 'RUNNING';
  const isDeploying = executionState === 'DEPLOYING';

  const canExecute = currentUser.permissions.includes('pipelines:execute');
  const canDeploy = currentUser.permissions.includes('pipelines:deploy');
  const canEdit = currentUser.permissions.includes('pipelines:edit');

  const initials = currentUser.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'OP';

  return (
    <header className="shrink-0 select-none border-b border-[#E0E0E0] bg-[#FFFFFF]">
      {/* Top Primary Header Bar */}
      <div className="flex h-12 items-center justify-between gap-4 border-b border-[#E0E0E0] bg-[#F5F3FA] px-4">
        {/* Left: Manifold Brand + Breadcrumb */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#D9D2F2] bg-[#EDE9FE] text-[#6B4CE6]">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="5" cy="7" r="2.2" />
                <circle cx="5" cy="17" r="2.2" />
                <circle cx="12" cy="12" r="2.4" />
                <circle cx="19" cy="7" r="2.2" />
                <circle cx="19" cy="17" r="2.2" />
                <path d="M7 8.2 10 10.6" />
                <path d="M7 15.8 10 13.4" />
                <path d="M14 10.6 17 8.2" />
                <path d="M14 13.4 17 15.8" />
              </svg>
            </div>
            <div className="leading-tight">
              <div className="text-[14px] font-semibold tracking-tight text-[#1F1F1F] whitespace-nowrap">
                Manifold
              </div>
              <div className="text-[11px] text-[#66617B] whitespace-nowrap">
                Unified Streaming Studio
              </div>
            </div>
          </div>

          <div className="hidden h-5 w-px bg-[#DDD8EA] md:block" />

          <nav
            aria-label="Pipeline breadcrumb"
            className="hidden min-w-0 items-center gap-1.5 text-[13px] xl:flex"
          >
            {activeView === 'pipelines' ? (
              <span className="font-semibold text-[#1F1F1F]">Pipelines Directory</span>
            ) : (
              breadcrumb.map((segment, index) => {
                const isLast = index === breadcrumb.length - 1;
                const isRoot = index === 0;
                return (
                  <React.Fragment key={`${segment}-${index}`}>
                    {index > 0 && (
                      <ChevronRight
                        size={14}
                        className="shrink-0 text-[#8B859E]"
                        aria-hidden="true"
                      />
                    )}
                    {isRoot ? (
                      <button
                        type="button"
                        onClick={onOpenPipelinesList}
                        className="whitespace-nowrap font-medium text-[#5C5C5C] transition-colors hover:text-[#6B4CE6] hover:underline cursor-pointer"
                      >
                        {segment}
                      </button>
                    ) : (
                      <span
                        className={
                          isLast
                            ? 'truncate font-semibold text-[#1F1F1F]'
                            : 'whitespace-nowrap text-[#5C5C5C]'
                        }
                      >
                        {segment}
                      </span>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </nav>
        </div>

        {/* Right: Pipelines Directory, Cluster Selector, Management Actions, Operator Profile */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenPipelinesList}
            className={`flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'pipelines'
                ? 'bg-[#E7E0FA] text-[#4A2FC5]'
                : 'text-[#424242] hover:bg-[#EAE5F6] hover:text-[#1F1F1F]'
            }`}
          >
            <FolderKanban size={14} className="text-[#6B4CE6]" />
            <span>Pipelines</span>
          </button>

          {activeView === 'studio' && (
            <div className="relative">
              <select
                aria-label="Select target cluster"
                disabled={!canEdit}
                value={cluster}
                onChange={(e) => onClusterChange(e.target.value)}
                className="h-8 appearance-none rounded-[4px] border border-[#D6D2E3] bg-white pr-7 pl-2.5 text-[12px] font-medium text-[#1F1F1F] transition-colors hover:border-[#6B4CE6] focus:border-[#6B4CE6] focus:outline-none"
              >
                {CLUSTERS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={13}
                className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[#5C5C5C]"
                aria-hidden="true"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenModal('connections')}
            className="flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium text-[#424242] transition-colors hover:bg-[#EAE5F6] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plug size={14} className="text-[#6B4CE6]" />
            <span>Connections</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('rbac')}
            className="flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium text-[#424242] transition-colors hover:bg-[#EAE5F6] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shield size={14} className="text-[#6B4CE6]" />
            <span>RBAC</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('metrics')}
            className="hidden h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium text-[#424242] transition-colors hover:bg-[#EAE5F6] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer lg:flex"
          >
            <BarChart2 size={14} className="text-[#616161]" />
            <span>Metrics</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('schema-registry')}
            className="hidden h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium text-[#424242] transition-colors hover:bg-[#EAE5F6] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer lg:flex"
          >
            <GitFork size={14} className="text-[#616161]" />
            <span>Schema Registry</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="flex h-8 items-center gap-1.5 rounded-[4px] px-2 text-[12px] font-medium text-[#424242] transition-colors hover:bg-[#EAE5F6] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer"
            title="Studio Settings"
            aria-label="Settings"
          >
            <Settings size={14} className="text-[#616161]" />
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#DDD8EA]" />

          <button
            type="button"
            onClick={() => onOpenModal('rbac')}
            title={`${currentUser.displayName} (${currentUser.roleName})`}
            className="flex items-center gap-2 rounded-[4px] px-1.5 py-1 hover:bg-[#EAE5F6] cursor-pointer"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#C9BFE8] bg-[#6B4CE6] text-[11px] font-semibold text-white">
              {initials}
            </span>
            <span className="hidden text-left leading-tight md:block">
              <span className="block text-[11.5px] font-semibold text-[#1F1F1F]">
                {currentUser.displayName}
              </span>
              <span className="block text-[10px] text-[#66617B]">
                {currentUser.roleName}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[#5C5C5C] hover:bg-[#EAE5F6] hover:text-[#DC2626] cursor-pointer"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>

      {/* Sub-bar: Live Status, DB-Backed Summary & Execution Actions (Studio view only) */}
      {activeView === 'studio' && (
        <div className="flex min-h-[42px] flex-wrap items-center justify-between gap-3 bg-white px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-4 text-[12px]">
          <div
            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 font-semibold tracking-wide ${
              isRunning
                ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                : executionState === 'DRY_RUN'
                  ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#6B4CE6]'
                  : executionState === 'DEPLOYING'
                    ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                    : 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isRunning
                  ? 'bg-[#16A34A]'
                  : executionState === 'DRY_RUN'
                    ? 'bg-[#6B4CE6]'
                    : executionState === 'DEPLOYING'
                      ? 'bg-[#D97706]'
                      : 'bg-[#6B7280]'
              }`}
            />
            <span className="whitespace-nowrap">{executionState}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[#5C5C5C]">
            <span className="whitespace-nowrap">
              Records:{' '}
              <strong className="font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.throughputPerSec.toLocaleString()}
              </strong>
            </span>

            <span className="whitespace-nowrap">
              Probe Latency:{' '}
              <strong className="font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.latencyMs > 0 ? `${telemetry.latencyMs}ms` : '—'}
              </strong>
            </span>

            <button
              type="button"
              onClick={() => onOpenModal('dlq')}
              className={`whitespace-nowrap text-left transition-colors hover:text-[#DC2626] cursor-pointer ${
                telemetry.dlqRatePerSec > 0 && telemetry.dlqAlertPercent >= alertThresholdPct
                  ? 'text-[#DC2626]'
                  : ''
              }`}
              title={`Open DLQ Manager (Alert threshold: ${alertThresholdPct}%)`}
            >
              DLQ Quarantine:{' '}
              <strong
                className={`font-semibold tabular-nums ${
                  telemetry.dlqRatePerSec > 0 && telemetry.dlqAlertPercent >= alertThresholdPct
                    ? 'text-[#DC2626]'
                    : 'text-[#1F1F1F]'
                }`}
              >
                {telemetry.dlqRatePerSec} ({telemetry.dlqAlertPercent.toFixed(1)}%)
              </strong>
            </button>

            <button
              type="button"
              onClick={() => onOpenModal('connections')}
              className="whitespace-nowrap text-left transition-colors hover:text-[#6B4CE6] cursor-pointer"
            >
              Connectors:{' '}
              <strong className="font-semibold text-[#1F1F1F] tabular-nums">
                {telemetry.uptimeLabel}
              </strong>
            </button>
          </div>
        </div>

        {/* Execution Action Controls (RBAC-aware) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onRunFlow}
            disabled={isRunning || !canExecute}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-3 text-[12px] font-medium text-white shadow-xs transition-colors hover:bg-[#5B3CD4] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play size={13} className="fill-current" />
            <span>{isRunning ? 'Run flow' : 'Resume flow'}</span>
          </button>

          <button
            type="button"
            onClick={onPauseFlow}
            disabled={!isRunning || !canExecute}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pause size={13} />
            <span>Pause</span>
          </button>

          <button
            type="button"
            onClick={onDryRun}
            disabled={!canExecute}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap size={13} className="text-[#6B4CE6]" />
            <span>Dry Run / Test</span>
          </button>

          <button
            type="button"
            onClick={onDeploy}
            disabled={isDeploying || !canDeploy}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UploadCloud size={13} className="text-[#424242]" />
            <span>{isDeploying ? 'Deploying…' : 'Deploy to Cluster'}</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={onResetPipeline}
              title="Reset pipeline graph to default E-Commerce Order Flow"
              className="inline-flex h-8 items-center gap-1 rounded-[4px] px-2 text-[12px] font-mono text-[#616161] transition-colors hover:bg-[#F5F3FA] hover:text-[#1F1F1F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>{version}</span>
            </button>
          )}
        </div>
        </div>
      )}
    </header>
  );
};
