import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  FileScan,
  PackagePlus,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { MedicationBadge } from '@/components/MedicationBadge';
import {
  estimateDaysOfStockRemaining,
  formatDosageLine,
  getScheduleSummary,
  isLowStock,
  pluralizeUnit,
} from '@/lib/schedule';
import type { Medication } from '@/lib/types';

interface MedicationsCabinetTabProps {
  medications: readonly Medication[];
  onAddClick: () => void;
  onEditClick: (med: Medication) => void;
  onToggleActive: (medicationId: string) => void;
  onRefill: (medicationId: string, addUnits: number) => void;
  onDelete: (medicationId: string) => void;
  onOpenParseLabel: () => void;
}

export function MedicationsCabinetTab({
  medications,
  onAddClick,
  onEditClick,
  onToggleActive,
  onRefill,
  onDelete,
  onOpenParseLabel,
}: MedicationsCabinetTabProps) {
  const [selectedTag, setSelectedTag] = useState<string>('ALL');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const m of medications) {
      for (const t of m.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [medications]);

  const lowStockCount = useMemo(
    () => medications.filter((m) => m.active && isLowStock(m)).length,
    [medications],
  );

  const filtered = useMemo(() => {
    if (selectedTag === 'ALL') return medications;
    if (selectedTag === 'LOW_STOCK') {
      return medications.filter((m) => isLowStock(m));
    }
    return medications.filter((m) => m.tags.includes(selectedTag));
  }, [medications, selectedTag]);

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mt-border)] bg-[var(--mt-surface)] p-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold tracking-tight">
            Medications Cabinet ({medications.length})
          </h2>
          <p className="mt-0.5 text-xs text-[var(--mt-text-muted)]">
            Stock automatically decrements each time a scheduled dose is marked Taken.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="open-parse-label-btn"
            onClick={onOpenParseLabel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] px-3 py-2 text-xs font-semibold text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)]"
          >
            <FileScan className="h-4 w-4 text-[var(--mt-primary)]" />
            <span>Parse Prescription Label</span>
          </button>

          <button
            type="button"
            data-testid="add-medication-btn"
            onClick={onAddClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-primary)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--mt-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Medication</span>
          </button>
        </div>
      </div>

      {/* Tag Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedTag('ALL')}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
            selectedTag === 'ALL'
              ? 'bg-[var(--mt-primary)] text-white'
              : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-text-muted)] hover:text-[var(--mt-text)]'
          }`}
        >
          All ({medications.length})
        </button>

        <button
          type="button"
          data-testid="filter-low-stock"
          onClick={() => setSelectedTag('LOW_STOCK')}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
            selectedTag === 'LOW_STOCK'
              ? 'bg-[var(--mt-warn)] text-white'
              : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-warn)] hover:bg-[var(--mt-warn-soft)]'
          }`}
        >
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          <span>Low Stock ({lowStockCount})</span>
        </button>

        {allTags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              selectedTag === tag
                ? 'bg-[var(--mt-primary)] text-white'
                : 'border border-[var(--mt-border)] bg-[var(--mt-surface)] text-[var(--mt-text-muted)] hover:text-[var(--mt-text)]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Medication Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--mt-border-strong)] bg-[var(--mt-surface)] p-8 text-center text-sm text-[var(--mt-text-muted)]">
          No medications match the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((med) => {
            const low = isLowStock(med);
            const estDays = estimateDaysOfStockRemaining(med);
            const barMax = Math.max(med.refillThreshold * 3, med.stockCount, 30);
            const barPercent = Math.min(100, Math.round((med.stockCount / barMax) * 100));

            return (
              <article
                key={med.id}
                data-testid={`cabinet-card-${med.id}`}
                className={`flex flex-col justify-between rounded-2xl border bg-[var(--mt-surface)] p-4 shadow-xs transition ${
                  low
                    ? 'border-[var(--mt-warn)]/50'
                    : 'border-[var(--mt-border)]'
                } ${med.active ? '' : 'opacity-70'}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <MedicationBadge color={med.color} icon={med.icon} size="lg" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-[var(--mt-text)]">
                            {med.name}
                          </h3>
                          {!med.active && (
                            <span className="rounded-md bg-[var(--mt-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--mt-text-muted)]">
                              Paused
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[var(--mt-text-muted)]">
                          {formatDosageLine(med)}
                        </p>
                      </div>
                    </div>

                    {low && (
                      <span
                        data-testid={`cabinet-low-badge-${med.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--mt-warn-soft)] px-2 py-1 text-[11px] font-bold text-[var(--mt-warn)]"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Refill Soon</span>
                      </span>
                    )}
                  </div>

                  {/* Schedule summary */}
                  <div className="flex items-center gap-1.5 text-xs text-[var(--mt-text)]">
                    <Clock
                      className="h-3.5 w-3.5 shrink-0 text-[var(--mt-primary)]"
                      aria-hidden="true"
                    />
                    <span>{getScheduleSummary(med)}</span>
                  </div>

                  {med.instructions && (
                    <p className="text-xs leading-relaxed text-[var(--mt-text-muted)]">
                      {med.instructions}
                    </p>
                  )}

                  {/* Tags */}
                  {med.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {med.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-[var(--mt-primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mt-primary)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Stock bar */}
                  <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--mt-text)]">
                        Remaining Stock
                      </span>
                      <span
                        data-testid={`cabinet-stock-${med.id}`}
                        className={`tabular-nums font-bold ${
                          low ? 'text-[var(--mt-warn)]' : 'text-[var(--mt-text)]'
                        }`}
                      >
                        {med.stockCount} {pluralizeUnit(med.stockCount, med.unit)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--mt-border)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${barPercent}%`,
                          backgroundColor: low ? 'var(--mt-warn)' : 'var(--mt-taken)',
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--mt-text-muted)]">
                      <span>Alert threshold: ≤ {med.refillThreshold}</span>
                      <span className="tabular-nums">
                        {estDays !== null
                          ? `~${estDays} day${estDays === 1 ? '' : 's'} supply`
                          : 'Paused'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mt-border)] pt-3">
                  <button
                    type="button"
                    data-testid={`cabinet-refill-${med.id}`}
                    onClick={() => onRefill(med.id, 30)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--mt-taken-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--mt-taken)] transition hover:opacity-85"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    <span>+30 Refill</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid={`cabinet-edit-${med.id}`}
                      onClick={() => onEditClick(med)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--mt-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--mt-text)] hover:bg-[var(--mt-surface-subtle)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleActive(med.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--mt-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface-subtle)] hover:text-[var(--mt-text)]"
                    >
                      {med.active ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete ${med.name}`}
                      data-testid={`cabinet-delete-${med.id}`}
                      onClick={() => onDelete(med.id)}
                      className="rounded-lg border border-[var(--mt-border)] p-1.5 text-[var(--mt-text-muted)] hover:border-[var(--mt-skipped)]/40 hover:bg-[var(--mt-skipped-soft)] hover:text-[var(--mt-skipped)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
