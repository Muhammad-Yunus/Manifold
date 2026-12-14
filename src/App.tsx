import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import {
  BottomTelemetryDock,
  type TelemetryDockTab,
} from './components/BottomTelemetryDock';
import { ConnectionsPage } from './components/ConnectionsPage';
import { GovernanceRbacPage } from './components/GovernanceRbacPage';
import { LeftRailAndPalette } from './components/LeftRailAndPalette';
import { MetricsPage } from './components/MetricsPage';
import { PipelineCanvas } from './components/PipelineCanvas';
import { PipelinesDirectoryView } from './components/PipelinesDirectoryView';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { SchemaRegistryPage } from './components/SchemaRegistryPage';
import { StudioModals, type ActiveModalKind } from './components/StudioModals';
import { TopHeader, type WorkspaceView } from './components/TopHeader';
import {
  createNodeFromPalette,
  DEFAULT_SETTINGS,
  INITIAL_PIPELINE,
} from './data/initialPipeline';
import { apiClient, setAuthToken, setUnauthorizedHandler } from './services/apiClient';
import {
  STREAM_DATA_TYPE_META,
  type AuthUser,
  type DatabaseEngineStatus,
  type DlqMessage,
  type ExecutionLogEntry,
  type NodeConfig,
  type NodeKind,
  type NodePort,
  type PipelineEnvironment,
  type PipelineGraph,
  type PipelineSummary,
  type PipelineTemplateId,
  type SchemaField,
  type StackConnection,
  type StreamRecord,
  type StudioSettings,
  type TelemetrySnapshot,
} from './types/pipeline';

const EMPTY_TELEMETRY: TelemetrySnapshot = {
  throughputPerSec: 0,
  latencyMs: 0,
  dlqAlertPercent: 0,
  dlqRatePerSec: 0,
  uptimeLabel: '0/5 connectors online',
  consumerLag: 0,
  sparkMemoryPct: 0,
  sparkCpuPct: 0,
  throughputSeries: [0, 0],
  lagSeries: [0, 0],
};

const SETTINGS_STORAGE_KEY = 'manifold_studio_settings_v1';

function loadSavedSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return {
      autoRefreshMs:
        typeof parsed.autoRefreshMs === 'number' && parsed.autoRefreshMs >= 2000
          ? parsed.autoRefreshMs
          : DEFAULT_SETTINGS.autoRefreshMs,
      showEdgeThroughput:
        typeof parsed.showEdgeThroughput === 'boolean'
          ? parsed.showEdgeThroughput
          : DEFAULT_SETTINGS.showEdgeThroughput,
      snapToGrid:
        typeof parsed.snapToGrid === 'boolean' ? parsed.snapToGrid : DEFAULT_SETTINGS.snapToGrid,
      alertThresholdPct:
        typeof parsed.alertThresholdPct === 'number' && parsed.alertThresholdPct > 0
          ? parsed.alertThresholdPct
          : DEFAULT_SETTINGS.alertThresholdPct,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [activePipelineId, setActivePipelineId] = useState<string>(INITIAL_PIPELINE.id);
  const [pipelinesList, setPipelinesList] = useState<PipelineSummary[]>([]);
  const [pipelinesLoading, setPipelinesLoading] = useState(false);

  const [graph, setGraph] = useState<PipelineGraph>(INITIAL_PIPELINE);
  const [connections, setConnections] = useState<StackConnection[]>([]);
  const [dbStatus, setDbStatus] = useState<DatabaseEngineStatus | null>(null);
  const [settings, setSettings] = useState<StudioSettings>(loadSavedSettings);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('spark-agg-1');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const [isPaletteOpen, setIsPaletteOpen] = useState(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isDockOpen, setIsDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<TelemetryDockTab>('Live Data Inspector');
  const [activeNavRail, setActiveNavRail] = useState('studio');
  const [activeModal, setActiveModal] = useState<ActiveModalKind>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(EMPTY_TELEMETRY);
  const [records, setRecords] = useState<StreamRecord[]>([]);
  const [logs, setLogs] = useState<ExecutionLogEntry[]>([]);
  const [dlqMessages, setDlqMessages] = useState<DlqMessage[]>([]);

  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);

  const saveTimeoutRef = useRef<number | null>(null);
  const lastPersistedGraphRef = useRef<PipelineGraph>(INITIAL_PIPELINE);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  // Check initial auth bootstrap state and restore existing HttpOnly cookie session if present
  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await apiClient.getAuthStatus();
      setNeedsBootstrap(status.needsBootstrap);
      setRequiresPasscode(status.requiresPasscode);
      if (!status.needsBootstrap) {
        const me = await apiClient.getMe().catch(() => null);
        if (me?.user) {
          setCurrentUser(me.user);
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to reach Manifold API server.',
        'error'
      );
    } finally {
      setAuthChecked(true);
    }
  }, [showToast]);

  useEffect(() => {
    void refreshAuthStatus();
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      showToast('Session expired. Please sign in again.', 'info');
    });
    return () => setUnauthorizedHandler(null);
  }, [refreshAuthStatus, showToast]);

  const refreshPipelinesList = useCallback(async () => {
    if (!currentUser) return;
    setPipelinesLoading(true);
    try {
      const res = await apiClient.listPipelines();
      setPipelinesList(res.pipelines);
    } catch {
      // Handled gracefully by UI
    } finally {
      setPipelinesLoading(false);
    }
  }, [currentUser]);

  // Load real pipeline, directory, connections, records, logs, and DB status after login
  const loadWorkspaceData = useCallback(
    async (targetId?: string) => {
      if (!currentUser) return;
      const pipelineId = targetId ?? activePipelineId;
      try {
        const [bundle, dirRes, connRes, dbRes] = await Promise.all([
          apiClient.loadPipelineBundle(pipelineId),
          apiClient.listPipelines(),
          currentUser.permissions.includes('connections:read')
            ? apiClient.listConnections()
            : Promise.resolve({ connections: [] }),
          apiClient.getDbStatus(),
        ]);

        lastPersistedGraphRef.current = bundle.graph;
        setGraph(bundle.graph);
        setRecords(bundle.records);
        setLogs(bundle.logs);
        setDlqMessages(bundle.dlqMessages);
        setTelemetry(bundle.telemetry);
        setPipelinesList(dirRes.pipelines);
        setConnections(connRes.connections);
        setDbStatus(dbRes);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to load workspace data.',
          'error'
        );
      }
    },
    [activePipelineId, currentUser, showToast]
  );

  useEffect(() => {
    if (currentUser) {
      void loadWorkspaceData(activePipelineId);
    }
  }, [currentUser, activePipelineId, loadWorkspaceData]);

  // Real DB polling when pipeline is RUNNING (no random numbers)
  useEffect(() => {
    if (!currentUser || activeView !== 'studio' || graph.state !== 'RUNNING') return;
    const timer = window.setInterval(() => {
      void apiClient
        .loadPipelineBundle(graph.id)
        .then((bundle) => {
          setGraph((prev) => ({
            ...prev,
            nodes: bundle.graph.nodes,
            edges: bundle.graph.edges,
          }));
          setRecords(bundle.records);
          setLogs(bundle.logs);
          setDlqMessages(bundle.dlqMessages);
          setTelemetry(bundle.telemetry);
        })
        .catch(() => {
          // Ignore transient background poll errors
        });
    }, settings.autoRefreshMs);
    return () => window.clearInterval(timer);
  }, [activeView, currentUser, graph.id, graph.state, settings.autoRefreshMs]);

  const persistGraphImmediate = useCallback(
    async (nextGraph: PipelineGraph, errorPrefix = 'Failed to save DAG'): Promise<boolean> => {
      try {
        const res = await apiClient.savePipeline(nextGraph.id, nextGraph);
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
        return true;
      } catch (err) {
        setGraph(lastPersistedGraphRef.current);
        showToast(err instanceof Error ? `${errorPrefix}: ${err.message}` : errorPrefix, 'error');
        return false;
      }
    },
    [showToast]
  );

  const persistGraphDebounced = useCallback(
    (nextGraph: PipelineGraph) => {
      if (saveTimeoutRef.current) {
        window.clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = window.setTimeout(() => {
        void persistGraphImmediate(nextGraph, 'Failed to save layout');
      }, 400);
    },
    [persistGraphImmediate]
  );

  const canEdit = currentUser?.permissions.includes('pipelines:edit') ?? false;
  const canExecute = currentUser?.permissions.includes('pipelines:execute') ?? false;
  const canReplayDlq = currentUser?.permissions.includes('dlq:replay') ?? false;

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  );

  const handleSelectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (nodeId) {
      setIsInspectorOpen(true);
    }
  }, []);

  const handleMoveNode = useCallback(
    (nodeId: string, position: { x: number; y: number }) => {
      if (!canEdit) return;
      setGraph((prev) => {
        const next = {
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, position } : n)),
        };
        persistGraphDebounced(next);
        return next;
      });
    },
    [canEdit, persistGraphDebounced]
  );

  const handleAddNode = useCallback(
    (kind: NodeKind, position?: { x: number; y: number }) => {
      if (!canEdit) {
        showToast('Your role lacks pipelines:edit permission.', 'error');
        return;
      }
      const offsetCount = graph.nodes.length % 5;
      const targetPos = position ?? {
        x: 340 + offsetCount * 42,
        y: 80 + offsetCount * 38,
      };
      const created = createNodeFromPalette(kind, targetPos);
      setGraph((prev) => {
        const next = {
          ...prev,
          nodes: [...prev.nodes, created],
        };
        void persistGraphImmediate(next, 'Failed to add node');
        return next;
      });
      setSelectedNodeId(created.id);
      setSelectedEdgeId(null);
      setIsInspectorOpen(true);
      showToast(`Added "${created.title}" with typed ports to canvas.`, 'info');
    },
    [canEdit, graph.nodes.length, persistGraphImmediate, showToast]
  );

  const handleConnectPorts = useCallback(
    (sourceId: string, sourcePort: NodePort, targetId: string, targetPort: NodePort) => {
      if (!canEdit) return;
      const newEdgeId = `e-${sourceId}-${sourcePort.id}-${targetId}-${targetPort.id}`;
      const dataType = sourcePort.dataType;
      const meta = STREAM_DATA_TYPE_META[dataType];

      setGraph((prev) => {
        const next: PipelineGraph = {
          ...prev,
          edges: [
            ...prev.edges,
            {
              id: newEdgeId,
              source: sourceId,
              sourcePortId: sourcePort.id,
              target: targetId,
              targetPortId: targetPort.id,
              dataType,
              throughputLabel: meta.shortTag,
              ratePerSec: 0,
              variant: dataType === 'DLQ_ERRORS' ? 'error' : 'normal',
              animated: true,
            },
          ],
        };
        void persistGraphImmediate(next, 'Wire rejected').then((ok) => {
          if (ok) {
            showToast(`Connected ${sourcePort.label} → ${targetPort.label} (${dataType}).`);
          }
        });
        return next;
      });
    },
    [canEdit, persistGraphImmediate, showToast]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (!canEdit) return;
      const target = graph.nodes.find((n) => n.id === nodeId);
      setGraph((prev) => {
        const next = {
          ...prev,
          nodes: prev.nodes.filter((n) => n.id !== nodeId),
          edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        };
        void persistGraphImmediate(next, 'Failed to remove node').then((ok) => {
          if (ok && target) {
            showToast(`Removed "${target.title}" from DAG.`, 'info');
          }
        });
        return next;
      });
      if (selectedNodeId === nodeId) {
        setSelectedNodeId(null);
      }
    },
    [canEdit, graph.nodes, persistGraphImmediate, selectedNodeId, showToast]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      if (!canEdit) return;
      setGraph((prev) => {
        const next = {
          ...prev,
          edges: prev.edges.filter((e) => e.id !== edgeId),
        };
        void persistGraphImmediate(next, 'Failed to remove wire').then((ok) => {
          if (ok) {
            showToast('Disconnected stream wire.', 'info');
          }
        });
        return next;
      });
      setSelectedEdgeId(null);
    },
    [canEdit, persistGraphImmediate, showToast]
  );

  const handleSaveNodeConfig = useCallback(
    async (nodeId: string, updatedConfig: NodeConfig) => {
      if (!canEdit) return;
      const nextGraph: PipelineGraph = {
        ...graph,
        nodes: graph.nodes.map((node) => {
          if (node.id !== nodeId) return node;
          const nextMetrics = { ...node.metrics };
          if (node.kind === 'spark-streaming') {
            const shortWin = updatedConfig.windowRule.includes('Sliding')
              ? '5m sliding'
              : updatedConfig.windowRule.split('(')[0];
            nextMetrics.secondaryMetricValue = `Window: ${shortWin} | Watermark: ${updatedConfig.watermark.replace(' minutes', 'm')}`;
          }
          return {
            ...node,
            config: updatedConfig,
            metrics: nextMetrics,
          };
        }),
      };

      try {
        const res = await apiClient.savePipeline(nextGraph.id, nextGraph);
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
        showToast('Node configuration persisted to platform database.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
      }
    },
    [canEdit, graph, showToast]
  );

  const handleUpdateSchema = useCallback(
    async (nodeId: string, schema: SchemaField[]) => {
      if (!canEdit) return;
      const nextGraph: PipelineGraph = {
        ...graph,
        nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, schema } : n)),
      };
      try {
        const res = await apiClient.savePipeline(nextGraph.id, nextGraph);
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
        showToast('Updated node schema contract.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Schema update failed.', 'error');
      }
    },
    [canEdit, graph, showToast]
  );

  const handleRunFlow = async () => {
    try {
      const res = await apiClient.setPipelineState(graph.id, 'RUNNING');
      lastPersistedGraphRef.current = res.graph;
      setGraph(res.graph);
      await loadWorkspaceData();
      showToast('Streaming pipeline state set to RUNNING.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action denied.', 'error');
    }
  };

  const handlePauseFlow = async () => {
    try {
      const res = await apiClient.setPipelineState(graph.id, 'PAUSED');
      lastPersistedGraphRef.current = res.graph;
      setGraph(res.graph);
      await loadWorkspaceData();
      showToast('Pipeline execution paused.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action denied.', 'error');
    }
  };

  const handleDryRun = async () => {
    const prevState = graph.state;
    setGraph((prev) => ({ ...prev, state: 'DRY_RUN' }));
    try {
      const res = await apiClient.dryRunPipeline(graph.id, graph);
      const bundle = await apiClient.loadPipelineBundle(graph.id);
      setLogs(bundle.logs);
      if (res.report.errors.length > 0) {
        showToast(`Dry Run failed: ${res.report.errors[0]}`, 'error');
      } else if (res.report.warnings.length > 0) {
        showToast(`Dry Run warning: ${res.report.warnings[0]}`, 'info');
      } else {
        showToast(
          `Dry Run passed: ${res.report.checkedNodes} nodes & ${res.report.checkedEdges} typed wires validated.`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dry Run failed.', 'error');
    } finally {
      setGraph((prev) => ({ ...prev, state: prevState }));
    }
  };

  const handleDeploy = async () => {
    const prevState = graph.state;
    setGraph((prev) => ({ ...prev, state: 'DEPLOYING' }));
    try {
      const res = await apiClient.deployPipeline(graph.id);
      const bundle = await apiClient.loadPipelineBundle(graph.id);
      setLogs(bundle.logs);
      showToast(`Deployed ${res.version} to ${res.cluster} (${res.deploymentId}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Deployment blocked.', 'error');
    } finally {
      setGraph((prev) => ({ ...prev, state: prevState }));
    }
  };

  const handleResetPipeline = async () => {
    try {
      const res = await apiClient.resetPipeline(graph.id);
      lastPersistedGraphRef.current = res.graph;
      setGraph(res.graph);
      setSelectedNodeId('spark-agg-1');
      setSelectedEdgeId(null);
      await loadWorkspaceData();
      showToast('Reset pipeline DAG to default production topology.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reset failed.', 'error');
    }
  };

  const handleIngestTestEvent = async (payload: {
    order_id: string;
    customer_id: string;
    total_amount: number | string;
    currency: string;
    status: string;
    source: string;
    sourceNodeId?: string;
  }) => {
    try {
      const res = await apiClient.ingestOrderEvent(graph.id, payload);
      if (res.graph) {
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
      }
      setRecords(res.records);
      setLogs(res.logs);
      setDlqMessages(res.dlqMessages);
      setTelemetry(res.telemetry);
      if (res.outcome === 'QUARANTINED') {
        showToast(
          `Schema Validator quarantined event to DLQ: ${res.dlqMessage?.reason}`,
          'info'
        );
      } else {
        showToast(`Processed ${res.record?.order_id} through DAG & persisted to DB.`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Event ingestion failed.', 'error');
    }
  };

  const handleReplayDlq = async (msg: DlqMessage) => {
    try {
      const res = await apiClient.replayDlq(graph.id, msg.id);
      if (res.graph) {
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
      }
      setRecords(res.records);
      setLogs(res.logs);
      setDlqMessages(res.dlqMessages);
      setTelemetry(res.telemetry);
      showToast(`Replayed ${res.replayedRecord.order_id} through pipeline.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Replay failed.', 'error');
    }
  };

  const handleDiscardDlq = async (id: string) => {
    try {
      const res = await apiClient.discardDlq(graph.id, id);
      if (res.graph) {
        lastPersistedGraphRef.current = res.graph;
        setGraph(res.graph);
      }
      setDlqMessages(res.dlqMessages);
      setTelemetry(res.telemetry);
      showToast('Discarded quarantined message from DLQ.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Discard failed.', 'error');
    }
  };

  const handleOpenPipeline = useCallback(
    (pipelineId: string) => {
      setActivePipelineId(pipelineId);
      setActiveView('studio');
      setActiveNavRail('studio');
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      if (pipelineId === activePipelineId) {
        void loadWorkspaceData(pipelineId);
      }
    },
    [activePipelineId, loadWorkspaceData]
  );

  const handleOpenPipelinesList = useCallback(() => {
    setActiveView('pipelines');
    setActiveNavRail('pipelines');
    void refreshPipelinesList();
  }, [refreshPipelinesList]);

  const handleCreatePipeline = useCallback(
    async (payload: {
      name: string;
      environment: PipelineEnvironment;
      cluster: string;
      template: PipelineTemplateId;
    }) => {
      const res = await apiClient.createPipeline(payload);
      await refreshPipelinesList();
      setActivePipelineId(res.graph.id);
      setActiveView('studio');
      setActiveNavRail('studio');
      setSelectedNodeId(res.graph.nodes[0]?.id ?? null);
      setSelectedEdgeId(null);
      showToast(`Created pipeline "${res.graph.name}" in ${res.graph.environment}.`);
    },
    [refreshPipelinesList, showToast]
  );

  const handleDeletePipeline = useCallback(
    async (pipelineId: string) => {
      try {
        await apiClient.deletePipeline(pipelineId);
        const listRes = await apiClient.listPipelines();
        setPipelinesList(listRes.pipelines);
        if (pipelineId === activePipelineId && listRes.pipelines[0]) {
          setActivePipelineId(listRes.pipelines[0].id);
        }
        showToast('Deleted pipeline from platform database.', 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete pipeline.', 'error');
      }
    },
    [activePipelineId, showToast]
  );

  const handleNavigateView = useCallback(
    (view: WorkspaceView) => {
      setActiveView(view);
      setActiveNavRail(view);
      if (view === 'pipelines') {
        void refreshPipelinesList();
      }
    },
    [refreshPipelinesList]
  );

  const handleNavRailSelect = (railId: string) => {
    setActiveNavRail(railId);
    if (
      railId === 'pipelines' ||
      railId === 'studio' ||
      railId === 'connections' ||
      railId === 'schemas' ||
      railId === 'metrics' ||
      railId === 'governance'
    ) {
      handleNavigateView(railId);
      return;
    }
    if (railId === 'settings' || railId === 'storage') setActiveModal('settings');
    if (railId === 'help') setActiveModal('help');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    void apiClient.logout().catch(() => {});
    void refreshAuthStatus();
  };

  if (!authChecked) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F5F3FA] text-[13px] text-[#5C5C5C]">
        Loading Manifold Studio…
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGate
        needsBootstrap={needsBootstrap}
        requiresPasscode={requiresPasscode}
        onRefreshStatus={refreshAuthStatus}
        onAuthenticated={(user) => {
          if (!user || !user.id) return;
          setCurrentUser(user);
          setNeedsBootstrap(false);
        }}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#FAFAFA] text-[#1F1F1F]">
      <TopHeader
        activeView={activeView}
        breadcrumb={graph.breadcrumb}
        version={graph.version}
        cluster={graph.cluster}
        executionState={graph.state}
        telemetry={telemetry}
        alertThresholdPct={settings.alertThresholdPct}
        currentUser={currentUser}
        onOpenPipelinesList={handleOpenPipelinesList}
        onNavigateView={handleNavigateView}
        onClusterChange={(cluster) => {
          if (!canEdit) return;
          const next = { ...graph, cluster };
          setGraph(next);
          void persistGraphImmediate(next, 'Failed to switch cluster').then((ok) => {
            if (ok) {
              showToast(`Switched active cluster target to ${cluster}.`, 'info');
            }
          });
        }}
        onRunFlow={handleRunFlow}
        onPauseFlow={handlePauseFlow}
        onDryRun={handleDryRun}
        onDeploy={handleDeploy}
        onResetPipeline={handleResetPipeline}
        onLogout={handleLogout}
        onOpenDlqDock={() => {
          setIsDockOpen(true);
          setDockTab('DLQ Manager');
        }}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftRailAndPalette
          isPaletteOpen={isPaletteOpen}
          showPaletteDrawer={activeView === 'studio'}
          canEdit={canEdit}
          onTogglePalette={() => setIsPaletteOpen((v) => !v)}
          onAddNodeFromPalette={(kind) => handleAddNode(kind)}
          activeNavRail={activeNavRail}
          onSelectNavRail={handleNavRailSelect}
        />

        {activeView === 'pipelines' ? (
          <PipelinesDirectoryView
            pipelines={pipelinesList}
            activePipelineId={activePipelineId}
            loading={pipelinesLoading}
            canEdit={canEdit}
            onRefresh={() => void refreshPipelinesList()}
            onOpenPipeline={handleOpenPipeline}
            onCreatePipeline={handleCreatePipeline}
            onDeletePipeline={handleDeletePipeline}
            onBackToStudio={() => handleNavigateView('studio')}
          />
        ) : activeView === 'connections' ? (
          <ConnectionsPage
            currentUser={currentUser}
            connections={connections}
            dbStatus={dbStatus}
            onConnectionsUpdated={(next) => {
              setConnections(next);
              void loadWorkspaceData();
            }}
            onNotify={(msg, tone) => showToast(msg, tone ?? 'success')}
            onBackToStudio={() => handleNavigateView('studio')}
          />
        ) : activeView === 'schemas' ? (
          <SchemaRegistryPage
            graph={graph}
            onSelectNodeInStudio={(nodeId) => {
              setSelectedNodeId(nodeId);
              setIsInspectorOpen(true);
              handleNavigateView('studio');
            }}
            onBackToStudio={() => handleNavigateView('studio')}
          />
        ) : activeView === 'metrics' ? (
          <MetricsPage
            graph={graph}
            connections={connections}
            telemetry={telemetry}
            logs={logs}
            onRefresh={() => void loadWorkspaceData()}
            onOpenConnections={() => handleNavigateView('connections')}
            onBackToStudio={() => handleNavigateView('studio')}
          />
        ) : activeView === 'governance' ? (
          <GovernanceRbacPage
            currentUser={currentUser}
            dbStatus={dbStatus}
            onNotify={(msg, tone) => showToast(msg, tone ?? 'success')}
            onBackToStudio={() => handleNavigateView('studio')}
          />
        ) : (
          <>
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <PipelineCanvas
                nodes={graph.nodes}
                edges={graph.edges}
                selectedNodeId={selectedNodeId}
                selectedEdgeId={selectedEdgeId}
                executionState={graph.state}
                showEdgeThroughput={settings.showEdgeThroughput}
                snapToGrid={settings.snapToGrid}
                canEdit={canEdit}
                onSelectNode={handleSelectNode}
                onSelectEdge={setSelectedEdgeId}
                onMoveNode={handleMoveNode}
                onDropNewNode={handleAddNode}
                onConnectPorts={handleConnectPorts}
                onConnectionRejected={(reason) => showToast(reason, 'error')}
                onDeleteNode={handleDeleteNode}
                onDeleteEdge={handleDeleteEdge}
                onInspectDlq={() => {
                  setIsDockOpen(true);
                  setDockTab('DLQ Manager');
                }}
              />

              <BottomTelemetryDock
                isOpen={isDockOpen}
                activeTab={dockTab}
                onChangeTab={setDockTab}
                onToggleOpen={() => setIsDockOpen((v) => !v)}
                records={records}
                logs={logs}
                dlqMessages={dlqMessages}
                telemetry={telemetry}
                nodes={graph.nodes}
                canExecute={canExecute}
                canReplayDlq={canReplayDlq}
                onIngestTestEvent={handleIngestTestEvent}
                onReplayDlq={handleReplayDlq}
                onDiscardDlq={handleDiscardDlq}
              />
            </div>

            <RightInspectorPanel
              node={selectedNode}
              connections={connections}
              isOpen={isInspectorOpen}
              canEdit={canEdit}
              onClose={() => setIsInspectorOpen(false)}
              onSaveConfig={handleSaveNodeConfig}
              onUpdateSchema={handleUpdateSchema}
            />
          </>
        )}
      </div>

      <StudioModals
        modal={activeModal}
        onClose={() => {
          setActiveModal(null);
          setActiveNavRail(activeView);
        }}
        dbStatus={dbStatus}
        settings={settings}
        onSaveSettings={(next) => {
          setSettings(next);
          try {
            window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore localStorage quota failures
          }
          showToast('Updated studio preferences.');
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-6 z-50 flex items-center gap-2 rounded-[6px] border bg-white px-3.5 py-2.5 text-[12.5px] font-medium shadow-[0_8px_24px_rgba(31,27,58,0.14)] ${
            toast.tone === 'error'
              ? 'border-[#FCA5A5] text-[#DC2626]'
              : 'border-[#D4CEE8] text-[#1F1F1F]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 size={15} className="shrink-0 text-[#16A34A]" />
          ) : toast.tone === 'error' ? (
            <AlertCircle size={15} className="shrink-0 text-[#DC2626]" />
          ) : (
            <Info size={15} className="shrink-0 text-[#6B4CE6]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
