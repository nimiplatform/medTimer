export type TimeOfDayGroup = 'morning' | 'afternoon' | 'evening' | 'bedtime';

export type MedicationIconId =
  | 'pill'
  | 'capsule'
  | 'droplet'
  | 'sun'
  | 'shield'
  | 'heart'
  | 'leaf'
  | 'sparkles';

export type ScheduleKind = 'daily' | 'weekly' | 'interval';

export type DoseStatus = 'taken' | 'skipped' | 'snoozed';

export type PharmacistMode = 'visit-prep' | 'spacing-check' | 'parse-label';

export type NavTab = 'today' | 'medications' | 'history';

export interface Medication {
  id: string;
  name: string;
  /** Strength label printed on package, e.g. "2000 IU", "1000 mg", "10 mg". */
  dosage: string;
  /** Units consumed per scheduled dose; decremented from stockCount when marked Taken. */
  doseQuantity: number;
  /** Display unit matching stockCount, e.g. "softgel", "tablet", "capsule", "mL". */
  unit: string;
  color: string;
  icon: MedicationIconId;
  tags: string[];
  scheduleKind: ScheduleKind;
  /** Sorted 24h HH:mm reminder times, e.g. ["08:00", "20:00"]. */
  times: string[];
  /** Day-of-week indices (0=Sun..6=Sat), used when scheduleKind is 'weekly'. */
  daysOfWeek: number[];
  /** Optional interval hours when scheduleKind is 'interval' (e.g., 12, 24, 48). */
  intervalHours?: number;
  instructions: string;
  /** Remaining units in stock; auto-decremented when doses are marked Taken. */
  stockCount: number;
  /** Refill alert triggers whenever stockCount <= refillThreshold. */
  refillThreshold: number;
  active: boolean;
  createdAt: string;
}

export interface MedicationInput {
  name: string;
  dosage: string;
  doseQuantity: number;
  unit: string;
  color: string;
  icon: MedicationIconId;
  tags: string[];
  scheduleKind: ScheduleKind;
  times: string[];
  daysOfWeek: number[];
  intervalHours?: number;
  instructions: string;
  stockCount: number;
  refillThreshold: number;
  active?: boolean;
}

export interface DoseLog {
  id: string;
  medicationId: string;
  medicationName: string;
  dosageLabel: string;
  doseQuantity: number;
  unit: string;
  /** Local calendar date YYYY-MM-DD. */
  scheduledDate: string;
  /** Scheduled 24h time HH:mm (or actual time for extra doses). */
  scheduledTime: string;
  status: DoseStatus;
  /** ISO timestamp when user marked Taken, Skipped, or Snoozed. */
  actionTimestamp: string;
  /** Optional HH:mm postponed target time when snoozed. */
  snoozedUntil?: string;
  isExtraDose?: boolean;
  note?: string;
}

export interface SavedPrepNote {
  id: string;
  createdAt: string;
  title: string;
  mode: PharmacistMode;
  content: string;
}

export interface MedTimerState {
  schemaVersion: 1;
  medications: Medication[];
  logs: DoseLog[];
  savedPrepNotes: SavedPrepNote[];
  updatedAt: string;
}

export interface ScheduledDoseItem {
  key: string;
  medication: Medication;
  scheduledDate: string;
  scheduledTime: string;
  group: TimeOfDayGroup;
  log: DoseLog | null;
  isLowStock: boolean;
  isExtraDose: boolean;
}

export interface HeatmapDayCell {
  date: string;
  dayOfMonth: number;
  weekday: number;
  scheduled: number;
  taken: number;
  skipped: number;
  pending: number;
  percent: number | null;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface MedicationAdherenceStat {
  medication: Medication;
  scheduled: number;
  taken: number;
  skipped: number;
  adherencePercent: number;
  streakDays: number;
  isLowStock: boolean;
  estimatedDaysRemaining: number | null;
}

export interface PeriodAdherenceSummary {
  days: number;
  startDate: string;
  endDate: string;
  totalScheduled: number;
  totalTaken: number;
  totalSkipped: number;
  overallPercent: number;
  heatmap: HeatmapDayCell[];
  perMedication: MedicationAdherenceStat[];
}

export type ParsedMedicationDraft = MedicationInput;
