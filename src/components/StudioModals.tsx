import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { DatabaseEngineStatus, StudioSettings } from '../types/pipeline';

export type ActiveModalKind = null | 'settings' | 'help';

interface StudioModalsProps {
  modal: ActiveModalKind;
  onClose: () => void;
  dbStatus: DatabaseEngineStatus | null;
  settings: StudioSettings;
  onSaveSettings: (next: StudioSettings) => void;
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  modal,
  onClose,
  dbStatus,
  settings,
  onSaveSettings,
}) => {
  const [draftSettings, setDraftSettings] = useState<StudioSettings>(settings);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings, modal]);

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
        className="w-full max-w-[620px] overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E0E0E0] bg-[#F5F3FA] px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-[#1F1F1F]">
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
                <strong>Real Event Testing & Connections:</strong> Use <em>Stack Connections</em> in the left menu to configure and probe live Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL endpoints, and use <em>Ingest Event</em> in the bottom dock to test Schema Validator & DLQ routing.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
