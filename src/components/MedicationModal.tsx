import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  MEDICATION_ICON_OPTIONS,
  renderMedicationIcon,
} from '@/components/MedicationBadge';
import { WEEKDAY_LABELS } from '@/lib/schedule';
import { MEDICATION_COLOR_SWATCHES, MEDICATION_UNITS } from '@/lib/seed-data';
import type {
  Medication,
  MedicationIconId,
  MedicationInput,
  ScheduleKind,
} from '@/lib/types';

interface MedicationModalProps {
  initial?: Medication | null;
  onClose: () => void;
  onSave: (input: MedicationInput) => void;
}

export function MedicationModal({
  initial,
  onClose,
  onSave,
}: MedicationModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [dosage, setDosage] = useState(initial?.dosage ?? '');
  const [doseQuantity, setDoseQuantity] = useState(String(initial?.doseQuantity ?? 1));
  const [unit, setUnit] = useState(initial?.unit ?? 'tablet');
  const [color, setColor] = useState(initial?.color ?? MEDICATION_COLOR_SWATCHES[5]);
  const [icon, setIcon] = useState<MedicationIconId>(initial?.icon ?? 'pill');
  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>(
    initial?.scheduleKind ?? 'daily',
  );
  const [times, setTimes] = useState<string[]>(
    initial?.times && initial.times.length > 0 ? [...initial.times] : ['08:00'],
  );
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    initial?.daysOfWeek && initial.daysOfWeek.length > 0
      ? [...initial.daysOfWeek]
      : [0, 1, 2, 3, 4, 5, 6],
  );
  const [intervalHours, setIntervalHours] = useState(
    String(initial?.intervalHours ?? 12),
  );
  const [stockCount, setStockCount] = useState(String(initial?.stockCount ?? 30));
  const [refillThreshold, setRefillThreshold] = useState(
    String(initial?.refillThreshold ?? 7),
  );
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleTimeChange = (idx: number, value: string) => {
    setTimes((prev) => prev.map((t, i) => (i === idx ? value : t)));
  };

  const handleAddTime = () => {
    setTimes((prev) => [...prev, '20:00']);
  };

  const handleRemoveTime = (idx: number) => {
    setTimes((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a medication name.');
      return;
    }
    const validTimes = times.filter((t) => /^\d{2}:\d{2}$/.test(t));
    if (validTimes.length === 0) {
      setError('Add at least one valid schedule time.');
      return;
    }

    onSave({
      name: name.trim(),
      dosage: dosage.trim(),
      doseQuantity: Math.max(0.25, Number(doseQuantity) || 1),
      unit: unit.trim() || 'tablet',
      color,
      icon,
      scheduleKind,
      times: validTimes,
      daysOfWeek,
      intervalHours:
        scheduleKind === 'interval' ? Math.max(1, Number(intervalHours) || 12) : undefined,
      stockCount: Math.max(0, Number(stockCount) || 0),
      refillThreshold: Math.max(0, Number(refillThreshold) || 0),
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      instructions: instructions.trim(),
      active: initial?.active ?? true,
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? 'Edit Medication' : 'Add Medication'}
      data-testid="medication-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--mt-border)] px-5 py-4">
          <h2 className="text-base font-bold">
            {initial ? 'Edit Medication' : 'Add Medication'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close medication form"
            className="rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-[var(--mt-skipped)]/40 bg-[var(--mt-skipped-soft)] px-3 py-2 text-xs font-medium text-[var(--mt-skipped)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="med-name-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Medication Name *
              </label>
              <input
                id="med-name-input"
                data-testid="med-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Vitamin B12"
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="med-dosage-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Dosage Strength
              </label>
              <input
                id="med-dosage-input"
                data-testid="med-dosage-input"
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g. 500 mg, 2000 IU"
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label
                htmlFor="med-qty-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Dose Qty
              </label>
              <input
                id="med-qty-input"
                data-testid="med-qty-input"
                type="number"
                step="0.25"
                min="0.25"
                value={doseQuantity}
                onChange={(e) => setDoseQuantity(e.target.value)}
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="med-unit-select"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Unit
              </label>
              <select
                id="med-unit-select"
                data-testid="med-unit-select"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-2.5 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              >
                {MEDICATION_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="med-stock-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Stock Count
              </label>
              <input
                id="med-stock-input"
                data-testid="med-stock-input"
                type="number"
                step="1"
                min="0"
                value={stockCount}
                onChange={(e) => setStockCount(e.target.value)}
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="med-threshold-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Refill Alert ≤
              </label>
              <input
                id="med-threshold-input"
                data-testid="med-threshold-input"
                type="number"
                step="1"
                min="0"
                value={refillThreshold}
                onChange={(e) => setRefillThreshold(e.target.value)}
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>
          </div>

          {/* Schedule Pattern */}
          <div className="space-y-3 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--mt-text)]">
                Schedule &amp; Times
              </span>
              <div className="flex gap-1">
                {(['daily', 'weekly', 'interval'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setScheduleKind(kind)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${
                      scheduleKind === kind
                        ? 'bg-[var(--mt-primary)] text-white'
                        : 'text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface)]'
                    }`}
                  >
                    {kind === 'weekly' ? 'Specific Days' : kind}
                  </button>
                ))}
              </div>
            </div>

            {scheduleKind === 'weekly' && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((label, idx) => {
                  const active = daysOfWeek.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--mt-primary)] text-white'
                          : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-text-muted)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {scheduleKind === 'interval' && (
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="med-interval-input" className="font-semibold">
                  Repeat every
                </label>
                <input
                  id="med-interval-input"
                  type="number"
                  min="1"
                  max="168"
                  value={intervalHours}
                  onChange={(e) => setIntervalHours(e.target.value)}
                  className="w-20 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-surface)] px-2.5 py-1 text-xs"
                />
                <span className="text-[var(--mt-text-muted)]">hours</span>
              </div>
            )}

            <div className="space-y-2">
              {times.map((t, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label={`Reminder time ${idx + 1}`}
                    data-testid={`med-time-input-${idx}`}
                    value={t}
                    onChange={(e) => handleTimeChange(idx, e.target.value)}
                    className="rounded-lg border border-[var(--mt-border)] bg-[var(--mt-surface)] px-2.5 py-1.5 text-sm"
                  />
                  {times.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTime(idx)}
                      aria-label="Remove time"
                      className="rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-skipped-soft)] hover:text-[var(--mt-skipped)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddTime}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--mt-primary)] hover:bg-[var(--mt-primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add another time</span>
              </button>
            </div>
          </div>

          {/* Color & Icon Badge */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--mt-text-muted)]">
                Badge Color
              </span>
              <div className="flex flex-wrap gap-2">
                {MEDICATION_COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Select color ${swatch}`}
                    onClick={() => setColor(swatch)}
                    className={`h-7 w-7 rounded-full transition ${
                      color === swatch ? 'ring-2 ring-[var(--mt-text)] ring-offset-2' : ''
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--mt-text-muted)]">
                Icon Badge
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MEDICATION_ICON_OPTIONS.map((opt) => {
                  const selected = icon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      onClick={() => setIcon(opt.id)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                        selected
                          ? 'border-[var(--mt-primary)] bg-[var(--mt-primary-soft)] text-[var(--mt-primary)]'
                          : 'border-[var(--mt-border)] bg-[var(--mt-bg)] text-[var(--mt-text-muted)]'
                      }`}
                    >
                      {renderMedicationIcon(opt.id, 'h-4 w-4')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="med-tags-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Tags (comma-separated)
              </label>
              <input
                id="med-tags-input"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Vitamins, Morning"
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="med-instructions-input"
                className="mb-1 block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                Dosing Notes
              </label>
              <input
                id="med-instructions-input"
                data-testid="med-instructions-input"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Take with food"
                className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--mt-primary)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--mt-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--mt-border)] px-4 py-2 text-xs font-semibold text-[var(--mt-text)] hover:bg-[var(--mt-surface-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="med-save-btn"
              className="rounded-xl bg-[var(--mt-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--mt-primary-hover)]"
            >
              {initial ? 'Save Changes' : 'Add Medication'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
