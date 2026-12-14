import React, { useMemo, useState } from 'react';
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GitFork,
  HelpCircle,
  LayoutGrid,
  Plug,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { PALETTE_GROUPS } from '../data/initialPipeline';
import type { NodeKind, PaletteItem } from '../types/pipeline';
import { NodeIcon } from './NodeIcon';

interface LeftRailAndPaletteProps {
  isPaletteOpen: boolean;
  showPaletteDrawer?: boolean;
  canEdit: boolean;
  onTogglePalette: () => void;
  onAddNodeFromPalette: (kind: NodeKind) => void;
  activeNavRail: string;
  onSelectNavRail: (id: string) => void;
}

const RAIL_ITEMS = [
  { id: 'pipelines', label: 'Pipelines Directory (By Environment)', icon: FolderKanban },
  { id: 'studio', label: 'Pipeline Studio Canvas', icon: LayoutGrid },
  { id: 'connections', label: 'Stack Connections (Kafka / RMQ / Spark / ES / PG)', icon: Plug },
  { id: 'schemas', label: 'Schema Registry', icon: GitFork },
  { id: 'metrics', label: 'Metrics & Telemetry', icon: BarChart2 },
  { id: 'governance', label: 'RBAC & Audit', icon: ShieldCheck },
];

export const LeftRailAndPalette: React.FC<LeftRailAndPaletteProps> = ({
  isPaletteOpen,
  showPaletteDrawer = true,
  canEdit,
  onTogglePalette,
  onAddNodeFromPalette,
  activeNavRail,
  onSelectNavRail,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PALETTE_GROUPS;
    return PALETTE_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.badgeText.toLowerCase().includes(q) ||
          item.defaultSubtitle.toLowerCase().includes(q)
      ),
    })).filter((group) => group.items.length > 0);
  }, [searchQuery]);

  const handleDragStart = (e: React.DragEvent, item: PaletteItem) => {
    if (!canEdit) return;
    e.dataTransfer.setData('application/manifold-node-kind', item.kind);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="flex shrink-0 select-none">
      {/* Far-left Fluent 2 Mica Icon Rail */}
      <div className="flex w-12 flex-col items-center justify-between border-r border-[#E0E0E0] bg-[#F5F3FA] py-2.5">
        <div className="flex flex-col items-center gap-1.5">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNavRail === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => onSelectNavRail(item.id)}
                className={`relative flex h-9 w-9 items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#E7E0FA] text-[#6B4CE6]'
                    : 'text-[#5C5C5C] hover:bg-[#ECE8F6] hover:text-[#1F1F1F]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#6B4CE6]"
                  />
                )}
                <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            title="Studio & Platform DB Settings"
            aria-label="Settings"
            onClick={() => onSelectNavRail('settings')}
            className={`relative flex h-9 w-9 items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
              activeNavRail === 'settings'
                ? 'bg-[#E7E0FA] text-[#6B4CE6]'
                : 'text-[#5C5C5C] hover:bg-[#ECE8F6] hover:text-[#1F1F1F]'
            }`}
          >
            {activeNavRail === 'settings' && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#6B4CE6]"
              />
            )}
            <Settings size={17} strokeWidth={activeNavRail === 'settings' ? 2.2 : 1.8} />
          </button>
          <button
            type="button"
            title="Shortcuts & Help"
            aria-label="Help"
            onClick={() => onSelectNavRail('help')}
            className={`relative flex h-9 w-9 items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
              activeNavRail === 'help'
                ? 'bg-[#E7E0FA] text-[#6B4CE6]'
                : 'text-[#5C5C5C] hover:bg-[#ECE8F6] hover:text-[#1F1F1F]'
            }`}
          >
            <HelpCircle size={17} strokeWidth={1.8} />
          </button>
          {showPaletteDrawer && (
            <button
              type="button"
              title={isPaletteOpen ? 'Collapse Component Palette' : 'Expand Component Palette'}
              aria-label={isPaletteOpen ? 'Collapse Component Palette' : 'Expand Component Palette'}
              onClick={onTogglePalette}
              className="flex h-9 w-9 items-center justify-center rounded-[4px] text-[#5C5C5C] transition-colors hover:bg-[#ECE8F6] hover:text-[#1F1F1F] cursor-pointer"
            >
              {isPaletteOpen ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Component Palette */}
      {showPaletteDrawer && isPaletteOpen && (
        <div className="flex w-[252px] flex-col border-r border-[#E0E0E0] bg-white">
          <div className="flex items-center justify-between px-3.5 pt-3 pb-2">
            <h2 className="text-[13px] font-semibold text-[#1F1F1F]">
              Component Palette
            </h2>
            <button
              type="button"
              onClick={onTogglePalette}
              title="Collapse palette"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#616161] hover:bg-[#F5F3FA] hover:text-[#1F1F1F] cursor-pointer"
            >
              <ChevronLeft size={14} />
            </button>
          </div>

          <div className="px-3 pb-2.5">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search nodes..."
                aria-label="Search component palette"
                className="h-8 w-full rounded-[4px] border border-[#D8D4E4] bg-white pr-8 pl-2.5 text-[12px] text-[#1F1F1F] placeholder-[#8A8894] focus:border-[#6B4CE6] focus:outline-none"
              />
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#767676]"
              />
            </div>
          </div>

          <div className="flex-1 space-y-3.5 overflow-y-auto px-3 pb-4">
            {filteredGroups.map((group) => (
              <div key={group.id}>
                <div className="mb-1.5 px-0.5 text-[10px] font-semibold tracking-wider text-[#66617B]">
                  {group.label}
                </div>
                <div className="space-y-1.5">
                  {group.items.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      disabled={!canEdit}
                      draggable={canEdit}
                      onDragStart={(e) => handleDragStart(e, item)}
                      onClick={() => canEdit && onAddNodeFromPalette(item.kind)}
                      title={
                        canEdit
                          ? `Drag onto canvas or click to add ${item.label}`
                          : 'Read-only role'
                      }
                      className="group flex w-full items-center gap-2.5 rounded-[4px] border border-[#E2DFEC] bg-white px-2.5 py-2 text-left transition-all hover:border-[#6B4CE6] hover:bg-[#FAF9FE] hover:shadow-xs disabled:opacity-60 cursor-grab active:cursor-grabbing"
                    >
                      <NodeIcon kind={item.kind} size={15} variant="plain" />
                      <span className="truncate text-[12px] font-medium text-[#1F1F1F] group-hover:text-[#4A2FC5]">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {filteredGroups.length === 0 && (
              <div className="rounded-[4px] border border-dashed border-[#D8D4E4] p-4 text-center text-[12px] text-[#767676]">
                No components match “{searchQuery}”.
              </div>
            )}
          </div>

          <div className="border-t border-[#EAE8F0] bg-[#FAF9FE] px-3 py-2 text-[11px] text-[#66617B]">
            Scroll wheel zooms canvas · Drag typed output ports to compatible inputs.
          </div>
        </div>
      )}
    </aside>
  );
};
