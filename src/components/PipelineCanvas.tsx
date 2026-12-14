import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Maximize2, Minus, Plus, Trash2, Unlink } from 'lucide-react';
import { validateWireConnection } from '../data/initialPipeline';
import {
  STREAM_DATA_TYPE_META,
  type NodeKind,
  type NodePort,
  type PipelineEdge,
  type PipelineExecutionState,
  type PipelineNode,
} from '../types/pipeline';
import { NodeIcon } from './NodeIcon';

interface PipelineCanvasProps {
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  executionState: PipelineExecutionState;
  showEdgeThroughput: boolean;
  snapToGrid: boolean;
  canEdit: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onMoveNode: (nodeId: string, position: { x: number; y: number }) => void;
  onDropNewNode: (kind: NodeKind, position: { x: number; y: number }) => void;
  onConnectPorts: (
    sourceId: string,
    sourcePort: NodePort,
    targetId: string,
    targetPort: NodePort
  ) => void;
  onConnectionRejected: (reason: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onInspectDlq: () => void;
}

const DEFAULT_NODE_WIDTH = 236;

function getCubicPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): { path: string; midX: number; midY: number } {
  const dist = Math.abs(tx - sx);
  const dx = Math.max(52, dist * 0.48);
  const c1x = sx + dx;
  const c1y = sy;
  const c2x = tx - dx;
  const c2y = ty;
  const path = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;
  const midX = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * tx;
  const midY = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ty;
  return { path, midX, midY };
}

export const PipelineCanvas: React.FC<PipelineCanvasProps> = ({
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeId,
  executionState,
  showEdgeThroughput,
  snapToGrid,
  canEdit,
  onSelectNode,
  onSelectEdge,
  onMoveNode,
  onDropNewNode,
  onConnectPorts,
  onConnectionRejected,
  onDeleteNode,
  onDeleteEdge,
  onInspectDlq,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const portElRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const nodeElRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [zoom, setZoom] = useState(0.86);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [portCoords, setPortCoords] = useState<Record<string, { x: number; y: number }>>({});

  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [connectingFrom, setConnectingFrom] = useState<{
    sourceNode: PipelineNode;
    sourcePort: NodePort;
    mouseX: number;
    mouseY: number;
    hoveredValidation: { valid: boolean; reason?: string } | null;
  } | null>(null);

  const nodeMap = useMemo(() => {
    const map = new Map<string, PipelineNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const toCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  // Measure exact rendered port pin center coordinates relative to the transformed world layer
  const measureAllPorts = useCallback(() => {
    const worldEl = worldRef.current;
    if (!worldEl) return;
    const worldRect = worldEl.getBoundingClientRect();
    if (worldRect.width === 0) return;

    const nextCoords: Record<string, { x: number; y: number }> = {};
    portElRefs.current.forEach((btnEl, key) => {
      const r = btnEl.getBoundingClientRect();
      nextCoords[key] = {
        x: (r.left + r.width / 2 - worldRect.left) / zoom,
        y: (r.top + r.height / 2 - worldRect.top) / zoom,
      };
    });
    setPortCoords(nextCoords);
  }, [zoom]);

  useLayoutEffect(() => {
    measureAllPorts();
  }, [nodes, edges, zoom, pan, measureAllPorts]);

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      measureAllPorts();
    });
    nodeElRefs.current.forEach((el) => ro.observe(el));
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [nodes, measureAllPorts]);

  // Smooth scroll-wheel zoom centered around mouse cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      const delta = -e.deltaY;
      const zoomFactor = delta > 0 ? 1.08 : 0.92;

      setZoom((prevZoom) => {
        const nextZoom = Math.min(1.75, Math.max(0.35, Number((prevZoom * zoomFactor).toFixed(3))));
        if (nextZoom === prevZoom) return prevZoom;

        setPan((prevPan) => {
          const worldX = (pointerX - prevPan.x) / prevZoom;
          const worldY = (pointerY - prevPan.y) / prevZoom;
          return {
            x: pointerX - worldX * nextZoom,
            y: pointerY - worldY * nextZoom,
          };
        });
        return nextZoom;
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startClientX) / zoom;
        const dy = (e.clientY - draggingNode.startClientY) / zoom;
        let nextX = Math.max(8, draggingNode.origX + dx);
        let nextY = Math.max(8, draggingNode.origY + dy);
        if (snapToGrid) {
          nextX = Math.round(nextX / 10) * 10;
          nextY = Math.round(nextY / 10) * 10;
        }
        onMoveNode(draggingNode.id, { x: nextX, y: nextY });
      } else if (panning) {
        setPan({
          x: panning.origPanX + (e.clientX - panning.startClientX),
          y: panning.origPanY + (e.clientY - panning.startClientY),
        });
      } else if (connectingFrom) {
        const coords = toCanvasCoords(e.clientX, e.clientY);
        setConnectingFrom((prev) =>
          prev ? { ...prev, mouseX: coords.x, mouseY: coords.y } : null
        );
      }
    };

    const handleMouseUp = () => {
      setDraggingNode(null);
      setPanning(null);
      setConnectingFrom(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingNode, panning, connectingFrom, zoom, snapToGrid, onMoveNode, toCanvasCoords]);

  const handleFitView = () => {
    if (!containerRef.current || nodes.length === 0) {
      setZoom(0.86);
      setPan({ x: 24, y: 24 });
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      const domRect = nodeElRefs.current.get(node.id)?.getBoundingClientRect();
      const w = domRect ? domRect.width / zoom : DEFAULT_NODE_WIDTH;
      const h = domRect ? domRect.height / zoom : 180;
      minX = Math.min(minX, node.position.x);
      minY = Math.min(minY, node.position.y);
      maxX = Math.max(maxX, node.position.x + w);
      maxY = Math.max(maxY, node.position.y + h);
    }
    const graphW = maxX - minX + 80;
    const graphH = maxY - minY + 80;
    const fitZoom = Math.min(1.1, Math.max(0.45, Math.min(rect.width / graphW, rect.height / graphH)));
    setZoom(Number(fitZoom.toFixed(2)));
    setPan({
      x: Math.max(16, (rect.width - (maxX - minX) * fitZoom) / 2 - minX * fitZoom),
      y: Math.max(16, (rect.height - (maxY - minY) * fitZoom) / 2 - minY * fitZoom),
    });
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!canEdit) return;
    if (e.dataTransfer.types.includes('application/manifold-node-kind')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const kind = e.dataTransfer.getData('application/manifold-node-kind') as NodeKind;
    if (!kind) return;
    const coords = toCanvasCoords(e.clientX, e.clientY);
    onDropNewNode(kind, {
      x: Math.max(20, Math.round((coords.x - DEFAULT_NODE_WIDTH / 2) / 10) * 10),
      y: Math.max(20, Math.round((coords.y - 80) / 10) * 10),
    });
  };

  const isRunning = executionState === 'RUNNING';

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseDown={(e) => {
        if (
          e.target === e.currentTarget ||
          (e.target as HTMLElement).dataset.canvasLayer === 'true'
        ) {
          onSelectNode(null);
          onSelectEdge(null);
          setPanning({
            startClientX: e.clientX,
            startClientY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          });
        }
      }}
      className="canvas-dot-grid relative flex-1 overflow-hidden select-none"
    >
      {/* Transformed Viewport Layer */}
      <div
        ref={worldRef}
        data-canvas-layer="true"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute inset-0 h-[1800px] w-[2400px]"
      >
        {/* SVG Edge Layer */}
        <svg
          data-canvas-layer="true"
          width="2400"
          height="1800"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            {Object.entries(STREAM_DATA_TYPE_META).map(([typeKey, meta]) => (
              <marker
                key={typeKey}
                id={`arrow-${typeKey}`}
                markerWidth="8"
                markerHeight="8"
                refX="6.5"
                refY="4"
                orient="auto"
              >
                <path d="M 1 1 L 7 4 L 1 7 z" fill={meta.color} />
              </marker>
            ))}
            <marker
              id="arrow-active-preview"
              markerWidth="8"
              markerHeight="8"
              refX="6.5"
              refY="4"
              orient="auto"
            >
              <path d="M 1 1 L 7 4 L 1 7 z" fill="#6B4CE6" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const source = nodeMap.get(edge.source);
            const target = nodeMap.get(edge.target);
            if (!source || !target) return null;

            const srcCoord = portCoords[`${edge.source}::${edge.sourcePortId}`];
            const tgtCoord = portCoords[`${edge.target}::${edge.targetPortId}`];

            const sx = srcCoord?.x ?? source.position.x + DEFAULT_NODE_WIDTH;
            const sy = srcCoord?.y ?? source.position.y + 80;
            const tx = tgtCoord?.x ?? target.position.x;
            const ty = tgtCoord?.y ?? target.position.y + 80;

            const { path, midX, midY } = getCubicPath(sx, sy, tx, ty);
            const meta = STREAM_DATA_TYPE_META[edge.dataType] ?? STREAM_DATA_TYPE_META.RAW_EVENTS;
            const isHighlighted =
              selectedEdgeId === edge.id ||
              selectedNodeId === edge.source ||
              selectedNodeId === edge.target;

            return (
              <g key={edge.id} className="pointer-events-auto cursor-pointer">
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="16"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={meta.color}
                  strokeOpacity={isHighlighted ? 1 : 0.78}
                  strokeWidth={isHighlighted ? 2.4 : 1.8}
                  markerEnd={`url(#arrow-${edge.dataType})`}
                  className={isRunning && edge.animated !== false ? 'animate-flow-dash' : ''}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                />

                {showEdgeThroughput && (() => {
                  const pillW = Math.max(76, edge.throughputLabel.length * 6.4 + 14);
                  return (
                    <g
                      transform={`translate(${midX}, ${midY})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEdge(edge.id);
                        onSelectNode(null);
                      }}
                    >
                      <rect
                        x={-pillW / 2}
                        y="-10"
                        width={pillW}
                        height="20"
                        rx="4"
                        fill="#FFFFFF"
                        stroke={isHighlighted ? meta.color : '#DCD9E6'}
                        strokeWidth={isHighlighted ? '1.4' : '1'}
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        className="font-mono text-[9.5px] font-semibold tabular-nums"
                        fill={meta.color}
                      >
                        {edge.throughputLabel}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* Live connection wire preview while dragging */}
          {connectingFrom && (() => {
            const srcCoord =
              portCoords[`${connectingFrom.sourceNode.id}::${connectingFrom.sourcePort.id}`];
            const sx = srcCoord?.x ?? connectingFrom.sourceNode.position.x + DEFAULT_NODE_WIDTH;
            const sy = srcCoord?.y ?? connectingFrom.sourceNode.position.y + 80;
            const { path } = getCubicPath(sx, sy, connectingFrom.mouseX, connectingFrom.mouseY);
            const previewColor =
              connectingFrom.hoveredValidation?.valid === false
                ? '#DC2626'
                : STREAM_DATA_TYPE_META[connectingFrom.sourcePort.dataType].color;
            return (
              <path
                d={path}
                fill="none"
                stroke={previewColor}
                strokeWidth="2.2"
                strokeDasharray="5 4"
                markerEnd="url(#arrow-active-preview)"
              />
            );
          })()}
        </svg>

        {/* HTML Node Cards Layer */}
        {nodes.map((node) => {
          const isSelected = selectedNodeId === node.id;
          const isDlq = node.kind === 'dlq';
          const isSpark = node.kind === 'spark-streaming';
          const isValidator = node.kind === 'schema-validator';
          const isRouter = node.kind === 'stream-router';

          return (
            <div
              key={node.id}
              ref={(el) => {
                if (el) nodeElRefs.current.set(node.id, el);
                else nodeElRefs.current.delete(node.id);
              }}
              style={{
                left: node.position.x,
                top: node.position.y,
                width: DEFAULT_NODE_WIDTH,
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                onSelectNode(node.id);
                onSelectEdge(null);
                if (canEdit) {
                  setDraggingNode({
                    id: node.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: node.position.x,
                    origY: node.position.y,
                  });
                }
              }}
              className={`group absolute rounded-[8px] bg-white transition-shadow ${
                canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              } ${
                isSelected
                  ? 'border-2 border-[#6B4CE6] shadow-[0_6px_20px_rgba(107,76,230,0.18)] z-20'
                  : 'border border-[#DCD9E6] shadow-[0_2px_8px_rgba(18,16,32,0.05)] hover:border-[#ABA1CF] z-10'
              }`}
            >
              {/* Top Color Accent Strip */}
              <div
                style={{ backgroundColor: node.accentColor }}
                className="h-[4px] w-full rounded-t-[6px]"
              />

              <div className="px-3 pt-2.5 pb-2">
                {/* Node Header */}
                <div className="flex items-start gap-2">
                  <NodeIcon kind={node.kind} size={15} variant="tile" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold leading-tight text-[#1F1F1F]">
                      {node.title}
                    </div>
                    <span
                      style={{
                        color: node.accentColor,
                        backgroundColor: `${node.accentColor}14`,
                      }}
                      className="mt-1 inline-block rounded-[4px] px-1.5 py-0.5 text-[9px] font-semibold tracking-wide uppercase"
                    >
                      {node.badgeText}
                    </span>
                  </div>
                </div>

                {/* Primary Resource Identifier */}
                <div className="mt-2 truncate font-mono text-[11.5px] font-semibold text-[#1F1F1F]">
                  {node.subtitle}
                </div>

                {(isSpark || isRouter) && (
                  <div className="mt-0.5 truncate text-[11px] text-[#5C5C5C]">
                    {isSpark ? node.metrics.secondaryMetricValue : node.statusLabel}
                  </div>
                )}

                {(node.kind === 'postgres-upsert' || node.kind === 'elasticsearch-bulk') && (
                  <div className="mt-0.5 truncate text-[10.5px] font-medium text-[#5C5C5C]">
                    {node.metrics.secondaryMetricValue}
                  </div>
                )}

                {/* Metrics & Action Area */}
                {isValidator ? (
                  <div className="mt-2 flex items-center justify-between gap-1.5 text-[10.5px]">
                    <span className="rounded-[4px] bg-[#ECFDF5] px-1.5 py-0.5 font-medium text-[#15803D]">
                      {node.statusLabel}
                    </span>
                    <span className="font-mono text-[#5C5C5C] tabular-nums">
                      {node.metrics.secondaryMetricValue}
                    </span>
                  </div>
                ) : isDlq ? (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span
                        className={`rounded-[4px] px-1.5 py-0.5 font-medium tabular-nums ${
                          node.statusTone === 'red'
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#ECFDF5] text-[#15803D]'
                        }`}
                      >
                        {node.metrics.primaryRateLabel}
                      </span>
                      <span
                        className={`font-medium ${
                          node.statusTone === 'red' ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        {node.statusLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectDlq();
                      }}
                      className="w-full rounded-[4px] border border-[#D8D4E4] bg-[#FAFAFA] py-1 text-[11px] font-medium text-[#1F1F1F] transition-colors hover:border-[#6B4CE6] hover:bg-[#F5F3FA] hover:text-[#4A2FC5] cursor-pointer"
                    >
                      Inspect / Replay
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                    <div className="flex items-center gap-1">
                      <span className="rounded-[4px] bg-[#F4F3F8] px-1.5 py-0.5 font-mono font-medium text-[#2A2835] tabular-nums">
                        {node.metrics.primaryRateLabel}
                      </span>
                      {node.metrics.latencyMs !== undefined && node.metrics.latencyMs > 0 && (
                        <span className="rounded-[4px] bg-[#F4F3F8] px-1.5 py-0.5 font-mono text-[#5C5C5C] tabular-nums">
                          {node.metrics.latencyMs}ms
                        </span>
                      )}
                    </div>
                    {node.config.connectionId && (
                      <span
                        className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                          node.statusTone === 'green'
                            ? 'bg-[#ECFDF5] text-[#15803D]'
                            : node.statusTone === 'red'
                              ? 'bg-[#FEF2F2] text-[#DC2626]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {node.statusLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Typed Multi-Port Pins Row (Exact DOM-measured pin centers) */}
              {(node.inputs.length > 0 || node.outputs.length > 0) && (
                <div className="relative border-t border-[#EFEBF7] bg-[#FCFBFE] py-1.5 rounded-b-[6px]">
                  <div className="flex items-start justify-between gap-2">
                    {/* Input Ports (Left Edge) */}
                    <div className="flex flex-1 flex-col gap-1">
                      {node.inputs.map((port) => {
                        const meta = STREAM_DATA_TYPE_META[port.dataType];
                        const portKey = `${node.id}::${port.id}`;
                        const validation = connectingFrom
                          ? validateWireConnection(
                              connectingFrom.sourceNode,
                              connectingFrom.sourcePort,
                              node,
                              port,
                              edges
                            )
                          : null;
                        const isCompatible = validation?.valid === true;
                        const isIncompatible =
                          connectingFrom !== null && validation?.valid === false;

                        return (
                          <div
                            key={port.id}
                            className={`relative flex h-5 items-center pl-3 pr-1 transition-opacity ${
                              isIncompatible ? 'opacity-35' : 'opacity-100'
                            }`}
                          >
                            <button
                              type="button"
                              ref={(el) => {
                                if (el) portElRefs.current.set(portKey, el);
                                else portElRefs.current.delete(portKey);
                              }}
                              data-port-key={portKey}
                              title={`Input "${port.label}" accepts: ${(port.acceptedTypes ?? [port.dataType]).join(', ')}`}
                              aria-label={`Input port ${port.label} on ${node.title}`}
                              onMouseEnter={() => {
                                if (connectingFrom && validation) {
                                  setConnectingFrom((prev) =>
                                    prev ? { ...prev, hoveredValidation: validation } : null
                                  );
                                }
                              }}
                              onMouseLeave={() => {
                                if (connectingFrom) {
                                  setConnectingFrom((prev) =>
                                    prev ? { ...prev, hoveredValidation: null } : null
                                  );
                                }
                              }}
                              onMouseDown={(e) => e.stopPropagation()}
                              onMouseUp={(e) => {
                                e.stopPropagation();
                                if (!connectingFrom) return;
                                if (!canEdit) {
                                  onConnectionRejected('Your role does not permit editing DAG wires.');
                                  setConnectingFrom(null);
                                  return;
                                }
                                const check = validateWireConnection(
                                  connectingFrom.sourceNode,
                                  connectingFrom.sourcePort,
                                  node,
                                  port,
                                  edges
                                );
                                if (check.valid) {
                                  onConnectPorts(
                                    connectingFrom.sourceNode.id,
                                    connectingFrom.sourcePort,
                                    node.id,
                                    port
                                  );
                                } else {
                                  onConnectionRejected(check.reason ?? 'Incompatible port types.');
                                }
                                setConnectingFrom(null);
                              }}
                              style={{
                                borderColor: isCompatible ? '#16A34A' : meta.color,
                                backgroundColor: isCompatible ? '#DCFCE7' : '#FFFFFF',
                              }}
                              className={`absolute -left-[6.5px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 rounded-full border-2 transition-transform cursor-crosshair ${
                                isCompatible ? 'scale-125 ring-2 ring-[#16A34A]/30' : 'hover:scale-125'
                              }`}
                            />
                            <span
                              style={{ color: meta.color }}
                              className="mr-1 font-mono text-[8.5px] font-bold"
                            >
                              {meta.shortTag}
                            </span>
                            <span className="truncate font-mono text-[10px] text-[#424242]">
                              {port.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Output Ports (Right Edge) */}
                    <div className="flex flex-1 flex-col items-end gap-1">
                      {node.outputs.map((port) => {
                        const meta = STREAM_DATA_TYPE_META[port.dataType];
                        const portKey = `${node.id}::${port.id}`;
                        return (
                          <div
                            key={port.id}
                            className="relative flex h-5 items-center justify-end pl-1 pr-3"
                          >
                            <span className="truncate font-mono text-[10px] text-[#424242]">
                              {port.label}
                            </span>
                            <span
                              style={{ color: meta.color }}
                              className="ml-1 font-mono text-[8.5px] font-bold"
                            >
                              {meta.shortTag}
                            </span>
                            <button
                              type="button"
                              ref={(el) => {
                                if (el) portElRefs.current.set(portKey, el);
                                else portElRefs.current.delete(portKey);
                              }}
                              data-port-key={portKey}
                              title={`Output "${port.label}" emits ${port.dataType}. Drag to a compatible input port.`}
                              aria-label={`Output port ${port.label} on ${node.title}`}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                if (!canEdit) {
                                  onConnectionRejected('Your role does not permit wiring nodes.');
                                  return;
                                }
                                const coords = toCanvasCoords(e.clientX, e.clientY);
                                setConnectingFrom({
                                  sourceNode: node,
                                  sourcePort: port,
                                  mouseX: coords.x,
                                  mouseY: coords.y,
                                  hoveredValidation: null,
                                });
                              }}
                              style={{ borderColor: meta.color }}
                              className="absolute -right-[6.5px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 rounded-full border-2 bg-white transition-transform hover:scale-125 cursor-crosshair"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Wire Validation Status Banner while connecting */}
      {connectingFrom && (
        <div
          className={`pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-[6px] border px-3 py-1.5 text-[11.5px] font-medium shadow-md ${
            connectingFrom.hoveredValidation?.valid === false
              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#DC2626]'
              : connectingFrom.hoveredValidation?.valid === true
                ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#15803D]'
                : 'border-[#D8D4E4] bg-white text-[#424242]'
          }`}
        >
          {connectingFrom.hoveredValidation?.valid === false
            ? connectingFrom.hoveredValidation.reason
            : connectingFrom.hoveredValidation?.valid === true
              ? `Valid connection (${connectingFrom.sourcePort.dataType}) — release to wire`
              : `Wiring ${connectingFrom.sourcePort.dataType} from ${connectingFrom.sourceNode.title}.${connectingFrom.sourcePort.label}`}
        </div>
      )}

      {/* Selected Edge Action Bar */}
      {selectedEdgeId && !connectingFrom && (
        <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[6px] border border-[#D8D4E4] bg-white px-3 py-1.5 text-[12px] shadow-md">
          {(() => {
            const edge = edges.find((e) => e.id === selectedEdgeId);
            const meta = edge ? STREAM_DATA_TYPE_META[edge.dataType] : null;
            return (
              <>
                <span className="font-medium text-[#1F1F1F]">
                  Wire: <span className="font-mono">{edge?.sourcePortId}</span> →{' '}
                  <span className="font-mono">{edge?.targetPortId}</span>
                </span>
                {meta && (
                  <span
                    style={{ color: meta.color, backgroundColor: `${meta.color}14` }}
                    className="rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                  >
                    {edge?.dataType}
                  </span>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(selectedEdgeId)}
                    className="inline-flex items-center gap-1 rounded-[4px] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Unlink size={12} />
                    <span>Disconnect</span>
                  </button>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* Selected Node Action */}
      {selectedNodeId && nodes.length > 1 && canEdit && (
        <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onDeleteNode(selectedNodeId)}
            title="Remove selected node from canvas"
            className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[#E0E0E0] bg-white/95 px-2.5 text-[11px] font-medium text-[#5C5C5C] shadow-xs transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
          >
            <Trash2 size={12} />
            <span>Remove Node</span>
          </button>
        </div>
      )}

      {/* Bottom-Right Canvas Zoom Controls */}
      <div className="absolute right-3 bottom-3 z-30 flex items-center gap-1 rounded-[4px] border border-[#D8D4E4] bg-white/95 p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
          title="Zoom out (or scroll wheel down)"
          aria-label="Zoom out"
          className="flex h-6 w-6 items-center justify-center rounded-[3px] text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
        >
          <Minus size={13} />
        </button>
        <span className="min-w-[44px] text-center font-mono text-[11px] text-[#424242] tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.75, Number((z + 0.1).toFixed(2))))}
          title="Zoom in (or scroll wheel up)"
          aria-label="Zoom in"
          className="flex h-6 w-6 items-center justify-center rounded-[3px] text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
        >
          <Plus size={13} />
        </button>
        <div className="mx-0.5 h-4 w-px bg-[#E0E0E0]" />
        <button
          type="button"
          onClick={handleFitView}
          title="Fit pipeline to view"
          aria-label="Fit pipeline to view"
          className="flex h-6 w-6 items-center justify-center rounded-[3px] text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
        >
          <Maximize2 size={12} />
        </button>
      </div>
    </div>
  );
};
