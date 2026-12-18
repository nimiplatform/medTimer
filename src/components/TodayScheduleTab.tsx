import { useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  PackagePlus,
  Plus,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { AdherenceRing } from '@/components/AdherenceRing';
import { MedicationBadge } from '@/components/MedicationBadge';
import {
  computeDailyAdherence,
  computePeriodAdherence,
  formatDisplayDate,
  formatDosageLine,
  formatTime12h,
  formatTimestampTime,
  getScheduledDosesForDate,
  groupDosesByTimeOfDay,
  isLowStock,
  pluralizeUnit,
  shiftLocalDate,
  TIME_OF_DAY_META,
  TIME_OF_DAY_ORDER,
} from '@/lib/schedule';
import type { DoseLog, DoseStatus, Medication, TimeOfDayGroup } from '@/lib/types';

interface TodayScheduleTabProps {
  medications: readonly Medication[];
  logs: readonly DoseLog[];
  selectedDate: string;
  todayDate: string;
  onSelectDate: (dateStr: string) => void;
  onRecordDose: (input: {
    medicationId: string;
    scheduledDate: string;
    scheduledTime: string;
    status: DoseStatus;
    snoozeMinutes?: number;
  }) => void;
  onUndoDose: (logId: string) => void;
  onQuickRefill: (medicationId: string, addUnits: number) => void;
  onLogExtraDose: (input: {
    medicationId: string;
    doseQuantity: number;
    scheduledDate: string;
    note?: string;
  }) => void;
}

function GroupIcon({ group }: { group: TimeOfDayGroup }) {
  switch (group) {
    case 'morning':
      return <Sunrise className="h-4 w-4 text-amber-500" aria-hidden="true" />;
    case 'afternoon':
      return <Sun className="h-4 w-4 text-sky-500" aria-hidden="true" />;
    case 'evening':
      return <Sunset className="h-4 w-4 text-orange-500" aria-hidden="true" />;
    case 'bedtime':
      return <Moon className="h-4 w-4 text-indigo-500" aria-hidden="true" />;
  }
}

export function TodayScheduleTab({
  medications,
  logs,
  selectedDate,
  todayDate,
  onSelectDate,
  onRecordDose,
  onUndoDose,
  onQuickRefill,
  onLogExtraDose,
}: TodayScheduleTabProps) {
  const [showExtraForm, setShowExtraForm] = useState(false);
  const [extraMedId, setExtraMedId] = useState(medications[0]?.id ?? '');
  const [extraQty, setExtraQty] = useState('1');
  const [extraNote, setExtraNote] = useState('');

  const daily = useMemo(
    () => computeDailyAdherence(medications, logs, selectedDate),
    [medications, logs, selectedDate],
  );

  const period14 = useMemo(
    () => computePeriodAdherence(medications, logs, todayDate, 14),
    [medications, logs, todayDate],
  );

  const doses = useMemo(
    () => getScheduledDosesForDate(medications, logs, selectedDate),
    [medications, logs, selectedDate],
  );

  const grouped = useMemo(() => groupDosesByTimeOfDay(doses), [doses]);

  const lowStockMeds = useMemo(
    () => medications.filter((m) => m.active && isLowStock(m)),
    [medications],
  );

  const isToday = selectedDate === todayDate;

  const handleOpenExtraForm = () => {
    const firstActive = medications.find((m) => m.active) ?? medications[0];
    if (firstActive) {
      setExtraMedId(firstActive.id);
      setExtraQty(String(firstActive.doseQuantity));
    }
    setExtraNote('');
    setShowExtraForm(true);
  };

  const handleSubmitExtra = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = extraMedId || medications[0]?.id;
    if (!targetId) return;
    const qty = Math.max(0.25, Number(extraQty) || 1);
    onLogExtraDose({
      medicationId: targetId,
      doseQuantity: qty,
      scheduledDate: selectedDate,
      note: extraNote,
    });
    setShowExtraForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Adherence Summary & Day Navigation */}
      <section className="rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-5 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <AdherenceRing
              percent={daily.percent}
              taken={daily.taken}
              scheduledTotal={daily.scheduledTotal}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  {isToday ? "Today's Dose Check-In" : 'Scheduled Dose Check-In'}
                </h2>
                <span className="rounded-full bg-[var(--mt-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--mt-primary)]">
                  14-day avg: {period14.overallPercent}%
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--mt-text-muted)]">
                {formatDisplayDate(selectedDate)}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-taken-soft)] px-2.5 py-1 font-semibold text-[var(--mt-taken)]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">{daily.taken} Taken</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-surface-subtle)] px-2.5 py-1 font-semibold text-[var(--mt-text-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">
                    {daily.pending + daily.snoozed} Remaining
                  </span>
                </span>
                {daily.skipped > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-skipped-soft)] px-2.5 py-1 font-semibold text-[var(--mt-skipped)]">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">{daily.skipped} Skipped</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-1">
              <button
                type="button"
                aria-label="Previous day"
                data-testid="day-prev-btn"
                onClick={() => onSelectDate(shiftLocalDate(selectedDate, -1))}
                className="rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface)] hover:text-[var(--mt-text)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="day-today-btn"
                onClick={() => onSelectDate(todayDate)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  isToday
                    ? 'bg-[var(--mt-primary)] text-white'
                    : 'text-[var(--mt-text)] hover:bg-[var(--mt-surface)]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next day"
                data-testid="day-next-btn"
                onClick={() => onSelectDate(shiftLocalDate(selectedDate, 1))}
                className="rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface)] hover:text-[var(--mt-text)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {medications.length > 0 && (
              <button
                type="button"
                data-testid="log-extra-dose-btn"
                onClick={handleOpenExtraForm}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Log Extra Dose</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Extra Dose Form */}
        {showExtraForm && (
          <form
            onSubmit={handleSubmitExtra}
            data-testid="extra-dose-form"
            className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5"
          >
            <div className="min-w-[180px] flex-1">
              <label
                htmlFor="extra-med-select"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Medication
              </label>
              <select
                id="extra-med-select"
                value={extraMedId}
                onChange={(e) => {
                  setExtraMedId(e.target.value);
                  const found = medications.find((m) => m.id === e.target.value);
                  if (found) setExtraQty(String(found.doseQuantity));
                }}
                className="w-full rounded-lg border border-[var(--mt-border)] bg-[var(--mt-surface)] px-2.5 py-1.5 text-xs"
              >
                {medications.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.dosage})
                  </option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label
                htmlFor="extra-qty-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Quantity
              </label>
              <input
                id="extra-qty-input"
                type="number"
                step="0.25"
                min="0.25"
                value={extraQty}
                onChange={(e) => setExtraQty(e.target.value)}
                className="w-full rounded-lg border border-[var(--mt-border)] bg-[var(--mt-surface)] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="min-w-[180px] flex-1">
              <label
                htmlFor="extra-note-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Note (optional)
              </label>
              <input
                id="extra-note-input"
                type="text"
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="e.g. As-needed dose"
                className="w-full rounded-lg border border-[var(--mt-border)] bg-[var(--mt-surface)] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-testid="extra-dose-submit-btn"
                className="rounded-lg bg-[var(--mt-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--mt-primary-hover)]"
              >
                Record Taken
              </button>
              <button
                type="button"
                onClick={() => setShowExtraForm(false)}
                className="rounded-lg border border-[var(--mt-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface)]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Low-Stock Refill Alert Strip */}
      {lowStockMeds.length > 0 && (
        <section
          data-testid="low-stock-alert-banner"
          className="rounded-2xl border border-[var(--mt-warn)]/35 bg-[var(--mt-warn-soft)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--mt-warn)]"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-bold text-[var(--mt-warn)]">
                  Refill Reminder ({lowStockMeds.length} low-stock medication
                  {lowStockMeds.length === 1 ? '' : 's'})
                </h3>
                <p className="mt-0.5 text-xs text-[var(--mt-text)]">
                  {lowStockMeds
                    .map(
                      (m) =>
                        `${m.name}: ${m.stockCount} ${pluralizeUnit(m.stockCount, m.unit)} left (alert at ≤ ${m.refillThreshold})`,
                    )
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {lowStockMeds.map((med) => (
                <button
                  key={med.id}
                  type="button"
                  data-testid={`quick-refill-${med.id}`}
                  onClick={() => onQuickRefill(med.id, 30)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--mt-text)] shadow-xs transition hover:opacity-90"
                >
                  <PackagePlus className="h-3.5 w-3.5 text-[var(--mt-warn)]" />
                  <span>Refill {med.name.split(' ')[0]} (+30)</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Time-of-Day Grouped Check-In Cards */}
      {doses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--mt-border-strong)] bg-[var(--mt-surface)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--mt-text)]">
            No scheduled doses for {formatDisplayDate(selectedDate)}.
          </p>
          <p className="mt-1 text-xs text-[var(--mt-text-muted)]">
            Add medications in the Medications Cabinet or choose another day.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {TIME_OF_DAY_ORDER.map((groupKey) => {
            const items = grouped[groupKey];
            if (items.length === 0) return null;
            const meta = TIME_OF_DAY_META[groupKey];

            return (
              <section
                key={groupKey}
                data-testid={`schedule-group-${groupKey}`}
                className="overflow-hidden rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-[var(--mt-border)] bg-[var(--mt-surface-subtle)] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <GroupIcon group={groupKey} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--mt-text)]">
                      {meta.label}
                    </h3>
                    <span className="text-[11px] text-[var(--mt-text-muted)]">
                      {meta.rangeLabel}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[var(--mt-text-muted)]">
                    {items.filter((i) => i.log?.status === 'taken').length}/{items.length} taken
                  </span>
                </div>

                <ul className="divide-y divide-[var(--mt-border)]">
                  {items.map((item) => {
                    const { medication: med, log, scheduledTime, isLowStock: low } = item;
                    const status = log?.status ?? null;
                    const timeId = scheduledTime.replace(':', '');

                    return (
                      <li
                        key={item.key}
                        data-testid={`dose-card-${med.id}-${timeId}`}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <MedicationBadge color={med.color} icon={med.icon} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tabular-nums text-xs font-bold text-[var(--mt-primary)]">
                                {formatTime12h(scheduledTime)}
                              </span>
                              <span className="truncate text-sm font-bold text-[var(--mt-text)]">
                                {med.name}
                              </span>
                              {item.isExtraDose && (
                                <span className="rounded-md bg-[var(--mt-primary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--mt-primary)]">
                                  Extra Dose
                                </span>
                              )}
                              {low && (
                                <span
                                  data-testid={`low-stock-badge-${med.id}`}
                                  className="inline-flex items-center gap-1 rounded-md bg-[var(--mt-warn-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--mt-warn)]"
                                >
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    Low stock: {med.stockCount}{' '}
                                    {pluralizeUnit(med.stockCount, med.unit)}
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--mt-text-muted)]">
                              <span>{formatDosageLine(med)}</span>
                              <span>·</span>
                              <span
                                className="tabular-nums"
                                data-testid={`dose-stock-${med.id}-${timeId}`}
                              >
                                {med.stockCount} {pluralizeUnit(med.stockCount, med.unit)} left
                              </span>
                            </div>

                            {med.instructions && (
                              <p className="mt-1 text-xs text-[var(--mt-text-muted)]">
                                {med.instructions}
                              </p>
                            )}

                            {/* Recorded Action Timestamp */}
                            {log && (
                              <div
                                data-testid={`dose-status-${med.id}-${timeId}`}
                                className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold"
                              >
                                {status === 'taken' && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--mt-taken-soft)] px-2 py-0.5 text-[var(--mt-taken)]">
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    <span>
                                      Taken at {formatTimestampTime(log.actionTimestamp)}
                                    </span>
                                  </span>
                                )}
                                {status === 'skipped' && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--mt-skipped-soft)] px-2 py-0.5 text-[var(--mt-skipped)]">
                                    <X className="h-3 w-3" aria-hidden="true" />
                                    <span>
                                      Skipped at {formatTimestampTime(log.actionTimestamp)}
                                    </span>
                                  </span>
                                )}
                                {status === 'snoozed' && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--mt-snooze-soft)] px-2 py-0.5 text-[var(--mt-snooze)]">
                                    <AlarmClock className="h-3 w-3" aria-hidden="true" />
                                    <span>
                                      Snoozed until{' '}
                                      {log.snoozedUntil
                                        ? formatTime12h(log.snoozedUntil)
                                        : 'later'}
                                    </span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 1-Click Action Buttons */}
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {!item.isExtraDose && (
                            <>
                              <button
                                type="button"
                                data-testid={`dose-taken-${med.id}-${timeId}`}
                                onClick={() =>
                                  onRecordDose({
                                    medicationId: med.id,
                                    scheduledDate: selectedDate,
                                    scheduledTime,
                                    status: 'taken',
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                                  status === 'taken'
                                    ? 'bg-[var(--mt-taken)] text-white shadow-xs'
                                    : 'border border-[var(--mt-taken)]/40 bg-[var(--mt-taken-soft)] text-[var(--mt-taken)] hover:bg-[var(--mt-taken)] hover:text-white'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Taken</span>
                              </button>

                              <button
                                type="button"
                                data-testid={`dose-skipped-${med.id}-${timeId}`}
                                onClick={() =>
                                  onRecordDose({
                                    medicationId: med.id,
                                    scheduledDate: selectedDate,
                                    scheduledTime,
                                    status: 'skipped',
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                                  status === 'skipped'
                                    ? 'bg-[var(--mt-skipped)] text-white shadow-xs'
                                    : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-text-muted)] hover:border-[var(--mt-skipped)]/40 hover:bg-[var(--mt-skipped-soft)] hover:text-[var(--mt-skipped)]'
                                }`}
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Skipped</span>
                              </button>

                              <button
                                type="button"
                                data-testid={`dose-snooze-${med.id}-${timeId}`}
                                onClick={() =>
                                  onRecordDose({
                                    medicationId: med.id,
                                    scheduledDate: selectedDate,
                                    scheduledTime,
                                    status: 'snoozed',
                                    snoozeMinutes: 30,
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                                  status === 'snoozed'
                                    ? 'bg-[var(--mt-snooze)] text-white shadow-xs'
                                    : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-text-muted)] hover:border-[var(--mt-snooze)]/40 hover:bg-[var(--mt-snooze-soft)] hover:text-[var(--mt-snooze)]'
                                }`}
                              >
                                <AlarmClock className="h-3.5 w-3.5" />
                                <span>Snooze</span>
                              </button>
                            </>
                          )}

                          {log && (
                            <button
                              type="button"
                              aria-label={`Undo ${med.name} log`}
                              data-testid={`dose-undo-${med.id}-${timeId}`}
                              onClick={() => onUndoDose(log.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--mt-border)] px-2 py-1.5 text-xs font-medium text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface-subtle)] hover:text-[var(--mt-text)]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
