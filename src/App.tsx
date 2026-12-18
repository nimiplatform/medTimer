import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClockCheck,
  BarChart3,
  CalendarCheck2,
  Download,
  Pill,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AdherenceHistoryTab } from '@/components/AdherenceHistoryTab';
import { LocalVisitPrepDrawer } from '@/components/LocalVisitPrepDrawer';
import { MedicationModal } from '@/components/MedicationModal';
import { MedicationsCabinetTab } from '@/components/MedicationsCabinetTab';
import { TodayScheduleTab } from '@/components/TodayScheduleTab';
import { attachPassiveNimiLifecycle } from '@/lib/nimi-adapter';
import { getTodayDateString, isLowStock } from '@/lib/schedule';
import {
  addMedication,
  deleteMedication,
  deletePrepNote,
  exportStateJson,
  importStateJson,
  loadStateFromStorage,
  logExtraDose,
  recordDoseAction,
  refillMedication,
  savePrepNote,
  saveStateToStorage,
  toggleMedicationActive,
  undoDoseAction,
  updateMedication,
} from '@/lib/store';
import type { Medication, MedTimerState, NavTab, PharmacistMode } from '@/lib/types';

const NAV_ITEMS: ReadonlyArray<{
  id: NavTab;
  label: string;
  subtitle: string;
  icon: typeof CalendarCheck2;
}> = [
  {
    id: 'today',
    label: "Today's Schedule",
    subtitle: 'Daily dose check-in & refill alerts',
    icon: CalendarCheck2,
  },
  {
    id: 'medications',
    label: 'Medications Cabinet',
    subtitle: 'Manage doses, schedules & pill stock',
    icon: Pill,
  },
  {
    id: 'history',
    label: 'Adherence History',
    subtitle: '30-day heatmap, streaks & doctor summary',
    icon: BarChart3,
  },
];

export function App() {
  const todayDate = useMemo(() => getTodayDateString(), []);
  const [state, setState] = useState<MedTimerState>(() =>
    loadStateFromStorage(todayDate),
  );
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [showMedModal, setShowMedModal] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<PharmacistMode>('visit-prep');
  const [abortGenerationToken, setAbortGenerationToken] = useState(0);
  const [importNotice, setImportNotice] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  // Persist medications, dose logs, and prep notes strictly in browser localStorage.
  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

  // Passive Nimi lifecycle listener: NEVER calls requireNimiRuntime on mount and
  // NEVER clears local medications/logs on transient `nimi:scope-change({ scope: null, retained: true })`.
  useEffect(() => {
    return attachPassiveNimiLifecycle({
      onAbortInFlightWork: () => {
        setAbortGenerationToken((n) => n + 1);
      },
    });
  }, []);

  const lowStockCount = useMemo(
    () => state.medications.filter((m) => m.active && isLowStock(m)).length,
    [state.medications],
  );

  const handleOpenDrawer = (mode: PharmacistMode = 'visit-prep') => {
    setDrawerMode(mode);
    setDrawerOpen(true);
  };

  const handleExportJson = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medtimer-backup-${todayDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = importStateJson(text);
      if (!result.ok) {
        setImportNotice({ type: 'error', text: result.error });
        return;
      }
      setState(result.state);
      setImportNotice({
        type: 'ok',
        text: `Imported ${result.state.medications.length} medication(s) and ${result.state.logs.length} log entry(s) from ${file.name}.`,
      });
    } catch {
      setImportNotice({
        type: 'error',
        text: 'Could not read the selected backup file.',
      });
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--mt-bg)] text-[var(--mt-text)] lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="no-print flex w-full flex-col border-b border-[var(--mt-border)] bg-[var(--mt-surface)] lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex items-center gap-2.5 border-b border-[var(--mt-border)] px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--mt-primary)] text-white shadow-xs">
            <AlarmClockCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight leading-none">
              medTimer
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-[var(--mt-text-muted)]">
              Private Medication Schedule
            </div>
          </div>
        </div>

        <nav
          aria-label="medTimer navigation"
          className="flex flex-row gap-1 overflow-x-auto px-3 py-2.5 lg:flex-1 lg:flex-col lg:py-3"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`tab-${id}`}
                onClick={() => setActiveTab(id)}
                className={`inline-flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[var(--mt-primary)] text-white shadow-xs'
                    : 'text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface-subtle)] hover:text-[var(--mt-text)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {id === 'medications' && lowStockCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--mt-warn-soft)] text-[var(--mt-warn)]'
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-[var(--mt-border)] px-4 py-3 text-[11px] leading-relaxed text-[var(--mt-text-muted)] lg:block">
          Stored privately on this device. Export JSON anytime for offline backup.
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Workspace Header — ZERO permanent Nimi status bars or badges */}
        <header className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--mt-border)] bg-[var(--mt-surface)] px-5 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight">{activeNav.label}</h1>
            <p className="text-xs text-[var(--mt-text-muted)]">{activeNav.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="export-json-btn"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              data-testid="import-json-btn"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />

            <button
              type="button"
              data-testid="nimi-medtimer-ai-btn"
              onClick={() =>
                handleOpenDrawer(
                  activeTab === 'medications'
                    ? 'parse-label'
                    : activeTab === 'today'
                      ? 'spacing-check'
                      : 'visit-prep',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-primary)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--mt-primary-hover)]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Local Visit Prep</span>
            </button>
          </div>
        </header>

        {/* Transient JSON import notice */}
        {importNotice && (
          <div
            data-testid="import-notice"
            className={`no-print mx-5 mt-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
              importNotice.type === 'ok'
                ? 'border-emerald-600/35 bg-[var(--mt-taken-soft)] text-[var(--mt-taken)]'
                : 'border-rose-600/35 bg-[var(--mt-skipped-soft)] text-[var(--mt-skipped)]'
            }`}
          >
            <span>{importNotice.text}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="ml-3 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 p-5">
          {activeTab === 'today' && (
            <TodayScheduleTab
              medications={state.medications}
              logs={state.logs}
              selectedDate={selectedDate}
              todayDate={todayDate}
              onSelectDate={setSelectedDate}
              onRecordDose={(input) =>
                setState((prev) => recordDoseAction(prev, input))
              }
              onUndoDose={(logId) => setState((prev) => undoDoseAction(prev, logId))}
              onQuickRefill={(medId, units) =>
                setState((prev) => refillMedication(prev, medId, units))
              }
              onLogExtraDose={(input) =>
                setState((prev) => logExtraDose(prev, input))
              }
            />
          )}

          {activeTab === 'medications' && (
            <MedicationsCabinetTab
              medications={state.medications}
              onAddClick={() => {
                setEditingMed(null);
                setShowMedModal(true);
              }}
              onEditClick={(med) => {
                setEditingMed(med);
                setShowMedModal(true);
              }}
              onToggleActive={(medId) =>
                setState((prev) => toggleMedicationActive(prev, medId))
              }
              onRefill={(medId, units) =>
                setState((prev) => refillMedication(prev, medId, units))
              }
              onDelete={(medId) =>
                setState((prev) => deleteMedication(prev, medId))
              }
              onOpenParseLabel={() => handleOpenDrawer('parse-label')}
            />
          )}

          {activeTab === 'history' && (
            <AdherenceHistoryTab
              medications={state.medications}
              logs={state.logs}
              savedPrepNotes={state.savedPrepNotes}
              todayDate={todayDate}
              onDeletePrepNote={(noteId) =>
                setState((prev) => deletePrepNote(prev, noteId))
              }
              onOpenVisitPrep={() => handleOpenDrawer('visit-prep')}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Medication Modal */}
      {showMedModal && (
        <MedicationModal
          initial={editingMed}
          onClose={() => {
            setShowMedModal(false);
            setEditingMed(null);
          }}
          onSave={(input) => {
            if (editingMed) {
              setState((prev) => updateMedication(prev, editingMed.id, input));
            } else {
              setState((prev) => addMedication(prev, input).state);
            }
          }}
        />
      )}

      {/* Strictly On-Demand Local Visit Prep Drawer (`local_only: true`, `<nimi-model-pill>` ONLY here) */}
      {drawerOpen && (
        <LocalVisitPrepDrawer
          state={state}
          todayDate={todayDate}
          initialMode={drawerMode}
          abortGenerationToken={abortGenerationToken}
          onClose={() => setDrawerOpen(false)}
          onSavePrepNote={(input) =>
            setState((prev) => savePrepNote(prev, input))
          }
          onAddParsedMedication={(draft) =>
            setState((prev) => addMedication(prev, draft).state)
          }
          onOpenCabinet={() => setActiveTab('medications')}
        />
      )}
    </div>
  );
}
