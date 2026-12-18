import type {
  DoseLog,
  HeatmapDayCell,
  Medication,
  MedicationAdherenceStat,
  PeriodAdherenceSummary,
  ScheduledDoseItem,
  TimeOfDayGroup,
} from '@/lib/types';

export const TIME_OF_DAY_META: Record<
  TimeOfDayGroup,
  { label: string; rangeLabel: string; order: number }
> = {
  morning: { label: 'Morning', rangeLabel: '05:00 – 11:59', order: 0 },
  afternoon: { label: 'Afternoon', rangeLabel: '12:00 – 16:59', order: 1 },
  evening: { label: 'Evening', rangeLabel: '17:00 – 20:59', order: 2 },
  bedtime: { label: 'Bedtime', rangeLabel: '21:00 – 04:59', order: 3 },
};

export const TIME_OF_DAY_ORDER: readonly TimeOfDayGroup[] = [
  'morning',
  'afternoon',
  'evening',
  'bedtime',
];

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDate(dt);
}

export function formatDisplayDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimestampTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function addMinutesToTime(time24: string, minutesToAdd: number): string {
  const [hStr, mStr] = time24.split(':');
  const baseMins = (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
  const wrapped = ((baseMins + minutesToAdd) % 1440 + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTimeOfDayGroup(time24: string): TimeOfDayGroup {
  const hour = Number(time24.split(':')[0]);
  if (!Number.isFinite(hour)) return 'morning';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'bedtime';
}

export function pluralizeUnit(quantity: number, unit: string): string {
  const trimmed = unit.trim() || 'dose';
  if (Math.abs(quantity - 1) < 1e-9) return trimmed;
  if (/^(mL|mg|mcg|IU|g|%)$/i.test(trimmed) || trimmed.endsWith('s')) return trimmed;
  return `${trimmed}s`;
}

export function formatDosageLine(med: Pick<Medication, 'dosage' | 'doseQuantity' | 'unit'>): string {
  const qty = `${med.doseQuantity} ${pluralizeUnit(med.doseQuantity, med.unit)}`;
  return med.dosage.trim() ? `${med.dosage.trim()} · ${qty}` : qty;
}

export function isLowStock(med: Pick<Medication, 'stockCount' | 'refillThreshold'>): boolean {
  return med.stockCount <= med.refillThreshold;
}

export function estimateDailyDoseUnits(med: Medication): number {
  if (!med.active || med.doseQuantity <= 0) return 0;
  if (med.scheduleKind === 'interval' && med.intervalHours && med.intervalHours > 0) {
    return (24 / med.intervalHours) * med.doseQuantity;
  }
  const timesPerScheduledDay = Math.max(med.times.length, 1);
  if (med.scheduleKind === 'weekly') {
    const activeDays = Math.max(med.daysOfWeek.length, 0);
    return ((timesPerScheduledDay * activeDays) / 7) * med.doseQuantity;
  }
  return timesPerScheduledDay * med.doseQuantity;
}

export function estimateDaysOfStockRemaining(med: Medication): number | null {
  const dailyUnits = estimateDailyDoseUnits(med);
  if (dailyUnits <= 0) return null;
  return Math.max(0, Math.floor(med.stockCount / dailyUnits));
}

export function getScheduleSummary(med: Medication): string {
  const formattedTimes = med.times.map(formatTime12h).join(', ');
  if (med.scheduleKind === 'interval' && med.intervalHours) {
    return `Every ${med.intervalHours}h${formattedTimes ? ` · ${formattedTimes}` : ''}`;
  }
  if (med.scheduleKind === 'weekly') {
    const days = med.daysOfWeek
      .slice()
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_LABELS[d] ?? '')
      .filter(Boolean)
      .join(', ');
    return `${days || 'Selected days'} · ${formattedTimes}`;
  }
  return `Daily · ${formattedTimes}`;
}

export function isMedicationScheduledOnDate(med: Medication, dateStr: string): boolean {
  if (!med.active) return false;
  if (med.scheduleKind === 'weekly') {
    const weekday = parseLocalDate(dateStr).getDay();
    return med.daysOfWeek.includes(weekday);
  }
  if (med.scheduleKind === 'interval' && med.intervalHours && med.intervalHours >= 48) {
    const stepDays = Math.max(1, Math.round(med.intervalHours / 24));
    const anchorStr = med.createdAt ? med.createdAt.slice(0, 10) : dateStr;
    const diffMs =
      parseLocalDate(dateStr).getTime() - parseLocalDate(anchorStr).getTime();
    const diffDays = Math.round(diffMs / 86_400_000);
    return ((diffDays % stepDays) + stepDays) % stepDays === 0;
  }
  return true;
}

export function getScheduledDosesForDate(
  medications: readonly Medication[],
  logs: readonly DoseLog[],
  dateStr: string,
): ScheduledDoseItem[] {
  const items: ScheduledDoseItem[] = [];
  const usedLogIds = new Set<string>();

  for (const med of medications) {
    if (!isMedicationScheduledOnDate(med, dateStr)) continue;
    const sortedTimes = [...med.times].sort();
    for (const time of sortedTimes) {
      const matchingLog =
        logs.find(
          (l) =>
            !l.isExtraDose &&
            l.medicationId === med.id &&
            l.scheduledDate === dateStr &&
            l.scheduledTime === time,
        ) ?? null;
      if (matchingLog) {
        usedLogIds.add(matchingLog.id);
      }
      items.push({
        key: `${med.id}::${dateStr}::${time}`,
        medication: med,
        scheduledDate: dateStr,
        scheduledTime: time,
        group: getTimeOfDayGroup(time),
        log: matchingLog,
        isLowStock: isLowStock(med),
        isExtraDose: false,
      });
    }
  }

  // Include extra doses logged on this date
  for (const log of logs) {
    if (log.scheduledDate !== dateStr || usedLogIds.has(log.id) || !log.isExtraDose) {
      continue;
    }
    const med = medications.find((m) => m.id === log.medicationId);
    if (!med) continue;
    items.push({
      key: `extra::${log.id}`,
      medication: med,
      scheduledDate: dateStr,
      scheduledTime: log.scheduledTime,
      group: getTimeOfDayGroup(log.scheduledTime),
      log,
      isLowStock: isLowStock(med),
      isExtraDose: true,
    });
  }

  return items.sort((a, b) => {
    const groupDiff = TIME_OF_DAY_ORDER.indexOf(a.group) - TIME_OF_DAY_ORDER.indexOf(b.group);
    if (groupDiff !== 0) return groupDiff;
    const timeDiff = a.scheduledTime.localeCompare(b.scheduledTime);
    if (timeDiff !== 0) return timeDiff;
    return a.medication.name.localeCompare(b.medication.name);
  });
}

export function groupDosesByTimeOfDay(
  items: readonly ScheduledDoseItem[],
): Record<TimeOfDayGroup, ScheduledDoseItem[]> {
  const grouped: Record<TimeOfDayGroup, ScheduledDoseItem[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    bedtime: [],
  };
  for (const item of items) {
    grouped[item.group].push(item);
  }
  return grouped;
}

export interface DailyAdherenceSummary {
  taken: number;
  skipped: number;
  snoozed: number;
  pending: number;
  scheduledTotal: number;
  percent: number;
}

export function computeDailyAdherence(
  medications: readonly Medication[],
  logs: readonly DoseLog[],
  dateStr: string,
): DailyAdherenceSummary {
  const items = getScheduledDosesForDate(medications, logs, dateStr).filter(
    (item) => !item.isExtraDose,
  );
  let taken = 0;
  let skipped = 0;
  let snoozed = 0;
  let pending = 0;

  for (const item of items) {
    if (!item.log) {
      pending += 1;
    } else if (item.log.status === 'taken') {
      taken += 1;
    } else if (item.log.status === 'skipped') {
      skipped += 1;
    } else {
      snoozed += 1;
    }
  }

  const scheduledTotal = items.length;
  const percent =
    scheduledTotal === 0 ? 100 : Math.round((taken / scheduledTotal) * 100);

  return { taken, skipped, snoozed, pending, scheduledTotal, percent };
}

function adherenceLevel(percent: number | null): 0 | 1 | 2 | 3 | 4 {
  if (percent === null || percent === 0) return 0;
  if (percent < 50) return 1;
  if (percent < 80) return 2;
  if (percent < 100) return 3;
  return 4;
}

export function computeMedicationStreak(
  med: Medication,
  logs: readonly DoseLog[],
  todayDateStr: string,
  lookbackDays = 60,
): number {
  if (!med.active || med.times.length === 0) return 0;

  let streak = 0;
  for (let offset = 0; offset < lookbackDays; offset += 1) {
    const dateStr = shiftLocalDate(todayDateStr, -offset);
    if (!isMedicationScheduledOnDate(med, dateStr)) continue;

    const scheduledTimes = med.times;
    const takenCount = scheduledTimes.filter((time) =>
      logs.some(
        (l) =>
          !l.isExtraDose &&
          l.medicationId === med.id &&
          l.scheduledDate === dateStr &&
          l.scheduledTime === time &&
          l.status === 'taken',
      ),
    ).length;

    if (takenCount === scheduledTimes.length) {
      streak += 1;
    } else if (offset === 0) {
      // Today may still have pending doses — don't break streak until a dose is skipped or day passes.
      const hasSkippedToday = logs.some(
        (l) =>
          !l.isExtraDose &&
          l.medicationId === med.id &&
          l.scheduledDate === dateStr &&
          l.status === 'skipped',
      );
      if (hasSkippedToday) break;
      continue;
    } else {
      break;
    }
  }

  return streak;
}

export function computePeriodAdherence(
  medications: readonly Medication[],
  logs: readonly DoseLog[],
  endDateStr: string,
  days = 30,
): PeriodAdherenceSummary {
  const startDate = shiftLocalDate(endDateStr, -(days - 1));
  const heatmap: HeatmapDayCell[] = [];
  let totalScheduled = 0;
  let totalTaken = 0;
  let totalSkipped = 0;

  for (let i = days - 1; i >= 0; i -= 1) {
    const date = shiftLocalDate(endDateStr, -i);
    const dt = parseLocalDate(date);
    const daily = computeDailyAdherence(medications, logs, date);
    const hasActivity = daily.taken + daily.skipped > 0;
    const isToday = i === 0;
    const resolved = daily.taken + daily.skipped;

    // Only count days that have recorded logs (or today's resolved doses) into the aggregate rate
    // so brand-new days before seed history don't unfairly drag down 30-day adherence.
    if (hasActivity) {
      const denom = isToday ? resolved : daily.scheduledTotal;
      totalScheduled += denom;
      totalTaken += daily.taken;
      totalSkipped += daily.skipped;
    }

    const dayPercent =
      daily.scheduledTotal === 0
        ? null
        : hasActivity
          ? Math.round((daily.taken / daily.scheduledTotal) * 100)
          : null;

    heatmap.push({
      date,
      dayOfMonth: dt.getDate(),
      weekday: dt.getDay(),
      scheduled: daily.scheduledTotal,
      taken: daily.taken,
      skipped: daily.skipped,
      pending: daily.pending + daily.snoozed,
      percent: dayPercent,
      level: adherenceLevel(dayPercent),
    });
  }

  const perMedication: MedicationAdherenceStat[] = medications.map((med) => {
    const medLogs = logs.filter(
      (l) =>
        !l.isExtraDose &&
        l.medicationId === med.id &&
        l.scheduledDate >= startDate &&
        l.scheduledDate <= endDateStr &&
        (l.status === 'taken' || l.status === 'skipped'),
    );
    const taken = medLogs.filter((l) => l.status === 'taken').length;
    const skipped = medLogs.filter((l) => l.status === 'skipped').length;
    const scheduled = taken + skipped;
    const adherencePercent =
      scheduled === 0 ? 100 : Math.round((taken / scheduled) * 100);

    return {
      medication: med,
      scheduled,
      taken,
      skipped,
      adherencePercent,
      streakDays: computeMedicationStreak(med, logs, endDateStr),
      isLowStock: isLowStock(med),
      estimatedDaysRemaining: estimateDaysOfStockRemaining(med),
    };
  });

  const overallPercent =
    totalScheduled === 0 ? 100 : Math.round((totalTaken / totalScheduled) * 100);

  return {
    days,
    startDate,
    endDate: endDateStr,
    totalScheduled,
    totalTaken,
    totalSkipped,
    overallPercent,
    heatmap,
    perMedication,
  };
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAdherenceCsv(logs: readonly DoseLog[]): string {
  const header = [
    'Scheduled Date',
    'Scheduled Time',
    'Medicine',
    'Dosage',
    'Quantity',
    'Unit',
    'Status',
    'Recorded Timestamp',
    'Extra Dose',
    'Note',
  ];

  const sorted = [...logs].sort((a, b) => {
    const dateDiff = b.scheduledDate.localeCompare(a.scheduledDate);
    if (dateDiff !== 0) return dateDiff;
    return b.scheduledTime.localeCompare(a.scheduledTime);
  });

  const rows = sorted.map((log) =>
    [
      log.scheduledDate,
      log.scheduledTime,
      log.medicationName,
      log.dosageLabel,
      log.doseQuantity,
      log.unit,
      log.status,
      log.actionTimestamp,
      log.isExtraDose ? 'yes' : 'no',
      log.note ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header.join(','), ...rows].join('\n');
}
