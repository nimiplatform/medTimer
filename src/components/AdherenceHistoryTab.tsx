import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Download,
  Flame,
  Printer,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MedicationBadge } from '@/components/MedicationBadge';
import {
  buildAdherenceCsv,
  computePeriodAdherence,
  formatDisplayDate,
  formatTime12h,
  formatTimestampTime,
  pluralizeUnit,
} from '@/lib/schedule';
import type { DoseLog, DoseStatus, Medication, SavedPrepNote } from '@/lib/types';

interface AdherenceHistoryTabProps {
  medications: readonly Medication[];
  logs: readonly DoseLog[];
  savedPrepNotes: readonly SavedPrepNote[];
  todayDate: string;
  onDeletePrepNote: (noteId: string) => void;
  onOpenVisitPrep: () => void;
}

const HEATMAP_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--mt-surface-subtle)] text-[var(--mt-text-muted)] border-[var(--mt-border)]',
  1: 'bg-rose-200/80 text-rose-950 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800',
  2: 'bg-amber-200/80 text-amber-950 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
  3: 'bg-emerald-200/80 text-emerald-950 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200 dark:border-emerald-700',
  4: 'bg-emerald-500 text-white border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500',
};

export function AdherenceHistoryTab({
  medications,
  logs,
  savedPrepNotes,
  todayDate,
  onDeletePrepNote,
  onOpenVisitPrep,
}: AdherenceHistoryTabProps) {
  const [selectedDay, setSelectedDay] = useState<string>(todayDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DoseStatus>('all');

  const summary30 = useMemo(
    () => computePeriodAdherence(medications, logs, todayDate, 30),
    [medications, logs, todayDate],
  );

  const selectedDayLogs = useMemo(
    () =>
      logs
        .filter((l) => l.scheduledDate === selectedDay)
        .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)),
    [logs, selectedDay],
  );

  const filteredTableLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...logs]
      .filter((log) => {
        if (statusFilter !== 'all' && log.status !== statusFilter) return false;
        if (!q) return true;
        return (
          log.medicationName.toLowerCase().includes(q) ||
          log.dosageLabel.toLowerCase().includes(q) ||
          log.scheduledDate.includes(q) ||
          (log.note?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        const d = b.scheduledDate.localeCompare(a.scheduledDate);
        if (d !== 0) return d;
        return b.scheduledTime.localeCompare(a.scheduledTime);
      })
      .slice(0, 80);
  }, [logs, searchQuery, statusFilter]);

  const handleExportCsv = () => {
    const csv = buildAdherenceCsv(logs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medtimer-adherence-${todayDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Header & Doctor Summary Exports */}
      <section className="print-summary-only rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              30-Day Adherence Summary &amp; Doctor Report
            </h2>
            <p className="mt-0.5 text-xs text-[var(--mt-text-muted)]">
              Window: {summary30.startDate} through {summary30.endDate} · Generated locally
              on this device
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="export-csv-btn"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              data-testid="print-summary-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Doctor Summary</span>
            </button>
            <button
              type="button"
              onClick={onOpenVisitPrep}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-primary)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--mt-primary-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Visit Prep Brief</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3">
            <div className="text-[11px] font-semibold text-[var(--mt-text-muted)]">
              Overall Adherence
            </div>
            <div
              data-testid="history-overall-percent"
              className="mt-1 tabular-nums text-2xl font-extrabold text-[var(--mt-taken)]"
            >
              {summary30.overallPercent}%
            </div>
          </div>
          <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3">
            <div className="text-[11px] font-semibold text-[var(--mt-text-muted)]">
              Doses Taken
            </div>
            <div className="mt-1 tabular-nums text-2xl font-extrabold text-[var(--mt-text)]">
              {summary30.totalTaken}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3">
            <div className="text-[11px] font-semibold text-[var(--mt-text-muted)]">
              Doses Skipped
            </div>
            <div className="mt-1 tabular-nums text-2xl font-extrabold text-[var(--mt-skipped)]">
              {summary30.totalSkipped}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3">
            <div className="text-[11px] font-semibold text-[var(--mt-text-muted)]">
              Active Medications
            </div>
            <div className="mt-1 tabular-nums text-2xl font-extrabold text-[var(--mt-primary)]">
              {medications.filter((m) => m.active).length}
            </div>
          </div>
        </div>
      </section>

      {/* 30-Day Adherence Heatmap */}
      <section className="print-summary-only rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--mt-primary)]" aria-hidden="true" />
            <h3 className="text-sm font-bold">30-Day Adherence Heatmap</h3>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--mt-text-muted)]">
            <span>No log</span>
            <span className="h-3 w-3 rounded border border-[var(--mt-border)] bg-[var(--mt-surface-subtle)]" />
            <span className="h-3 w-3 rounded border border-amber-300 bg-amber-200/80" />
            <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-200/80" />
            <span className="h-3 w-3 rounded border border-emerald-600 bg-emerald-500" />
            <span>100%</span>
          </div>
        </div>

        <div
          data-testid="adherence-heatmap"
          className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-10"
        >
          {summary30.heatmap.map((cell) => {
            const isSelected = cell.date === selectedDay;
            return (
              <button
                key={cell.date}
                type="button"
                data-testid={`heatmap-day-${cell.date}`}
                onClick={() => setSelectedDay(cell.date)}
                title={`${cell.date}: ${cell.taken}/${cell.scheduled} taken (${cell.percent ?? 0}%)`}
                className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition ${
                  HEATMAP_LEVEL_CLASSES[cell.level]
                } ${isSelected ? 'ring-2 ring-[var(--mt-primary)] ring-offset-1' : ''}`}
              >
                <span className="tabular-nums text-xs font-bold leading-none">
                  {cell.dayOfMonth}
                </span>
                <span className="mt-1 tabular-nums text-[10px] font-medium opacity-85">
                  {cell.percent !== null ? `${cell.percent}%` : '—'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected day detail breakdown */}
        <div className="mt-4 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5">
          <div className="text-xs font-bold text-[var(--mt-text)]">
            Selected Day: {formatDisplayDate(selectedDay)}
          </div>
          {selectedDayLogs.length === 0 ? (
            <p className="mt-1 text-xs text-[var(--mt-text-muted)]">
              No dose check-ins recorded on this date.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {selectedDayLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="tabular-nums font-semibold text-[var(--mt-primary)]">
                      {formatTime12h(log.scheduledTime)}
                    </span>{' '}
                    <span className="font-semibold text-[var(--mt-text)]">
                      {log.medicationName}
                    </span>{' '}
                    <span className="text-[var(--mt-text-muted)]">
                      ({log.dosageLabel})
                    </span>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold capitalize ${
                      log.status === 'taken'
                        ? 'bg-[var(--mt-taken-soft)] text-[var(--mt-taken)]'
                        : log.status === 'skipped'
                          ? 'bg-[var(--mt-skipped-soft)] text-[var(--mt-skipped)]'
                          : 'bg-[var(--mt-snooze-soft)] text-[var(--mt-snooze)]'
                    }`}
                  >
                    {log.status} · {formatTimestampTime(log.actionTimestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Per-Medicine Adherence & Streaks */}
      <section
        data-testid="per-medication-stats"
        className="print-summary-only rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs"
      >
        <h3 className="text-sm font-bold">Per-Medication Adherence &amp; Streaks</h3>
        <div className="mt-4 space-y-3">
          {summary30.perMedication.map((stat) => (
            <div
              key={stat.medication.id}
              className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <MedicationBadge
                    color={stat.medication.color}
                    icon={stat.medication.icon}
                    size="sm"
                  />
                  <div>
                    <div className="text-sm font-bold text-[var(--mt-text)]">
                      {stat.medication.name}
                    </div>
                    <div className="text-xs text-[var(--mt-text-muted)]">
                      {stat.medication.dosage} · {stat.taken} taken / {stat.skipped}{' '}
                      skipped
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-primary-soft)] px-2.5 py-1 text-xs font-bold text-[var(--mt-primary)]">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">{stat.streakDays}-day streak</span>
                  </span>
                  {stat.isLowStock && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-warn-soft)] px-2 py-1 text-xs font-bold text-[var(--mt-warn)]">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {stat.medication.stockCount}{' '}
                        {pluralizeUnit(stat.medication.stockCount, stat.medication.unit)}{' '}
                        left
                      </span>
                    </span>
                  )}
                  <span className="tabular-nums text-sm font-extrabold text-[var(--mt-text)]">
                    {stat.adherencePercent}%
                  </span>
                </div>
              </div>

              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--mt-border)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${stat.adherencePercent}%`,
                    backgroundColor: stat.medication.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Saved Local Visit Prep Briefs */}
      {savedPrepNotes.length > 0 && (
        <section className="print-summary-only rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs">
          <h3 className="text-sm font-bold">Saved Local Visit Prep Notes</h3>
          <div className="mt-3 space-y-3">
            {savedPrepNotes.map((note) => (
              <article
                key={note.id}
                data-testid="saved-prep-note"
                className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[var(--mt-text)]">
                      {note.title}
                    </h4>
                    <p className="text-[11px] text-[var(--mt-text-muted)]">
                      Saved {formatDisplayDate(note.createdAt.slice(0, 10))} · On-device AI
                      prep note (informational only)
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete saved prep note"
                    onClick={() => onDeletePrepNote(note.id)}
                    className="no-print rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-skipped-soft)] hover:text-[var(--mt-skipped)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--mt-text)]">
                  {note.content}
                </pre>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Filterable Dose Log Table */}
      <section className="no-print rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold">Recent Dose History Log</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mt-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter medicine or date..."
                aria-label="Filter dose history"
                className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[var(--mt-primary)]"
              />
            </div>

            <select
              aria-label="Filter by dose status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | DoseStatus)}
              className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="taken">Taken</option>
              <option value="skipped">Skipped</option>
              <option value="snoozed">Snoozed</option>
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table
            data-testid="dose-history-table"
            className="w-full border-collapse text-left text-xs"
          >
            <thead>
              <tr className="border-b border-[var(--mt-border)] text-[11px] uppercase tracking-wider text-[var(--mt-text-muted)]">
                <th className="py-2 pr-3 font-semibold">Date</th>
                <th className="py-2 pr-3 font-semibold">Scheduled</th>
                <th className="py-2 pr-3 font-semibold">Medication</th>
                <th className="py-2 pr-3 font-semibold">Dosage</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mt-border)]">
              {filteredTableLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--mt-bg)]">
                  <td className="tabular-nums py-2.5 pr-3 font-medium">
                    {log.scheduledDate}
                  </td>
                  <td className="tabular-nums py-2.5 pr-3 text-[var(--mt-text-muted)]">
                    {formatTime12h(log.scheduledTime)}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-[var(--mt-text)]">
                    {log.medicationName}
                  </td>
                  <td className="py-2.5 pr-3 text-[var(--mt-text-muted)]">
                    {log.dosageLabel}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold capitalize ${
                        log.status === 'taken'
                          ? 'bg-[var(--mt-taken-soft)] text-[var(--mt-taken)]'
                          : log.status === 'skipped'
                            ? 'bg-[var(--mt-skipped-soft)] text-[var(--mt-skipped)]'
                            : 'bg-[var(--mt-snooze-soft)] text-[var(--mt-snooze)]'
                      }`}
                    >
                      {log.status === 'taken' && (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      )}
                      {log.status}
                    </span>
                  </td>
                  <td className="tabular-nums py-2.5 text-[var(--mt-text-muted)]">
                    {formatTimestampTime(log.actionTimestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
