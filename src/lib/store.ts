import {
  addMinutesToTime,
  formatDosageLine,
  getTodayDateString,
} from '@/lib/schedule';
import { createStarterState } from '@/lib/seed-data';
import type {
  DoseLog,
  DoseStatus,
  Medication,
  MedicationIconId,
  MedicationInput,
  MedTimerState,
  PharmacistMode,
  SavedPrepNote,
  ScheduleKind,
} from '@/lib/types';

export const STORAGE_KEY = 'nimi.medtimer.state.v1';

const VALID_ICONS = new Set<MedicationIconId>([
  'pill',
  'capsule',
  'droplet',
  'sun',
  'shield',
  'heart',
  'leaf',
  'sparkles',
]);

const VALID_SCHEDULE_KINDS = new Set<ScheduleKind>(['daily', 'weekly', 'interval']);
const VALID_DOSE_STATUSES = new Set<DoseStatus>(['taken', 'skipped', 'snoozed']);
const TIME_24H_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function roundStock(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}

function normalizeTimes(times: readonly string[]): string[] {
  const cleaned = Array.from(
    new Set(times.map((t) => t.trim()).filter((t) => TIME_24H_RE.test(t))),
  ).sort();
  return cleaned.length > 0 ? cleaned : ['08:00'];
}

function normalizeDaysOfWeek(days: readonly number[]): number[] {
  const cleaned = Array.from(
    new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
  ).sort((a, b) => a - b);
  return cleaned.length > 0 ? cleaned : [0, 1, 2, 3, 4, 5, 6];
}

export function loadStateFromStorage(todayDateStr?: string): MedTimerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createStarterState(todayDateStr);
    }
    const parsed = importStateJson(raw);
    if (parsed.ok) {
      return parsed.state;
    }
  } catch {
    // Fall back safely to starter data if storage is unavailable or corrupted.
  }
  return createStarterState(todayDateStr);
}

export function saveStateToStorage(state: MedTimerState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

export interface RecordDoseActionInput {
  medicationId: string;
  scheduledDate: string;
  scheduledTime: string;
  status: DoseStatus;
  snoozeMinutes?: number;
  note?: string;
  nowIso?: string;
}

/**
 * Records Taken / Skipped / Snoozed for a scheduled dose and automatically updates
 * medication stock without ever double-decrementing:
 * - non-taken -> taken: stockCount -= doseQuantity (clamped >= 0)
 * - taken -> skipped/snoozed: stockCount += doseQuantity (restores deducted dose)
 * - taken -> taken: stock unchanged (updates timestamp/note only)
 */
export function recordDoseAction(
  state: MedTimerState,
  input: RecordDoseActionInput,
): MedTimerState {
  const med = state.medications.find((m) => m.id === input.medicationId);
  if (!med) return state;

  const nowIso = input.nowIso ?? new Date().toISOString();
  const existingIndex = state.logs.findIndex(
    (l) =>
      !l.isExtraDose &&
      l.medicationId === input.medicationId &&
      l.scheduledDate === input.scheduledDate &&
      l.scheduledTime === input.scheduledTime,
  );

  const previousLog = existingIndex >= 0 ? state.logs[existingIndex] : null;
  const wasTaken = previousLog?.status === 'taken';
  const willBeTaken = input.status === 'taken';

  let stockDelta = 0;
  if (!wasTaken && willBeTaken) {
    stockDelta = -med.doseQuantity;
  } else if (wasTaken && !willBeTaken) {
    stockDelta = previousLog.doseQuantity;
  }

  const snoozedUntil =
    input.status === 'snoozed'
      ? addMinutesToTime(input.scheduledTime, input.snoozeMinutes ?? 30)
      : undefined;

  const nextLog: DoseLog = {
    id: previousLog?.id ?? createId('log'),
    medicationId: med.id,
    medicationName: med.name,
    dosageLabel: formatDosageLine(med),
    doseQuantity: med.doseQuantity,
    unit: med.unit,
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
    status: input.status,
    actionTimestamp: nowIso,
    ...(snoozedUntil ? { snoozedUntil } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };

  const nextLogs =
    existingIndex >= 0
      ? state.logs.map((l, idx) => (idx === existingIndex ? nextLog : l))
      : [nextLog, ...state.logs];

  const nextMedications =
    stockDelta === 0
      ? state.medications
      : state.medications.map((m) =>
          m.id === med.id
            ? { ...m, stockCount: roundStock(m.stockCount + stockDelta) }
            : m,
        );

  return {
    ...state,
    medications: nextMedications,
    logs: nextLogs,
    updatedAt: nowIso,
  };
}

export function undoDoseAction(state: MedTimerState, logId: string): MedTimerState {
  const target = state.logs.find((l) => l.id === logId);
  if (!target) return state;

  const nextLogs = state.logs.filter((l) => l.id !== logId);
  const nextMedications =
    target.status === 'taken'
      ? state.medications.map((m) =>
          m.id === target.medicationId
            ? { ...m, stockCount: roundStock(m.stockCount + target.doseQuantity) }
            : m,
        )
      : state.medications;

  return {
    ...state,
    medications: nextMedications,
    logs: nextLogs,
    updatedAt: new Date().toISOString(),
  };
}

export function logExtraDose(
  state: MedTimerState,
  input: {
    medicationId: string;
    doseQuantity?: number;
    scheduledDate?: string;
    scheduledTime?: string;
    note?: string;
    nowIso?: string;
  },
): MedTimerState {
  const med = state.medications.find((m) => m.id === input.medicationId);
  if (!med) return state;

  const now = input.nowIso ? new Date(input.nowIso) : new Date();
  const nowIso = input.nowIso ?? now.toISOString();
  const qty =
    input.doseQuantity && input.doseQuantity > 0
      ? input.doseQuantity
      : med.doseQuantity;
  const scheduledDate = input.scheduledDate ?? getTodayDateString(now);
  const scheduledTime =
    input.scheduledTime ??
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const log: DoseLog = {
    id: createId('extra'),
    medicationId: med.id,
    medicationName: med.name,
    dosageLabel: formatDosageLine({
      dosage: med.dosage,
      doseQuantity: qty,
      unit: med.unit,
    }),
    doseQuantity: qty,
    unit: med.unit,
    scheduledDate,
    scheduledTime,
    status: 'taken',
    actionTimestamp: nowIso,
    isExtraDose: true,
    note: input.note?.trim() || 'Additional dose',
  };

  return {
    ...state,
    medications: state.medications.map((m) =>
      m.id === med.id ? { ...m, stockCount: roundStock(m.stockCount - qty) } : m,
    ),
    logs: [log, ...state.logs],
    updatedAt: nowIso,
  };
}

export function addMedication(
  state: MedTimerState,
  input: MedicationInput,
): { state: MedTimerState; medication: Medication } {
  const nowIso = new Date().toISOString();
  const medication: Medication = {
    id: createId('med'),
    name: input.name.trim(),
    dosage: input.dosage.trim(),
    doseQuantity: Math.max(0.25, Number(input.doseQuantity) || 1),
    unit: input.unit.trim() || 'tablet',
    color: input.color || '#3b4fa3',
    icon: VALID_ICONS.has(input.icon) ? input.icon : 'pill',
    tags: Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))),
    scheduleKind: VALID_SCHEDULE_KINDS.has(input.scheduleKind)
      ? input.scheduleKind
      : 'daily',
    times: normalizeTimes(input.times),
    daysOfWeek: normalizeDaysOfWeek(input.daysOfWeek),
    ...(input.scheduleKind === 'interval' && input.intervalHours
      ? { intervalHours: Math.max(1, Math.round(input.intervalHours)) }
      : {}),
    instructions: input.instructions.trim(),
    stockCount: roundStock(Number(input.stockCount) || 0),
    refillThreshold: roundStock(Number(input.refillThreshold) || 0),
    active: input.active ?? true,
    createdAt: nowIso,
  };

  return {
    medication,
    state: {
      ...state,
      medications: [medication, ...state.medications],
      updatedAt: nowIso,
    },
  };
}

export function updateMedication(
  state: MedTimerState,
  medicationId: string,
  input: MedicationInput,
): MedTimerState {
  const nowIso = new Date().toISOString();
  return {
    ...state,
    medications: state.medications.map((med) => {
      if (med.id !== medicationId) return med;
      return {
        ...med,
        name: input.name.trim() || med.name,
        dosage: input.dosage.trim(),
        doseQuantity: Math.max(0.25, Number(input.doseQuantity) || 1),
        unit: input.unit.trim() || med.unit,
        color: input.color || med.color,
        icon: VALID_ICONS.has(input.icon) ? input.icon : med.icon,
        tags: Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))),
        scheduleKind: VALID_SCHEDULE_KINDS.has(input.scheduleKind)
          ? input.scheduleKind
          : med.scheduleKind,
        times: normalizeTimes(input.times),
        daysOfWeek: normalizeDaysOfWeek(input.daysOfWeek),
        intervalHours:
          input.scheduleKind === 'interval' && input.intervalHours
            ? Math.max(1, Math.round(input.intervalHours))
            : undefined,
        instructions: input.instructions.trim(),
        stockCount: roundStock(Number(input.stockCount) || 0),
        refillThreshold: roundStock(Number(input.refillThreshold) || 0),
        active: input.active ?? med.active,
      };
    }),
    updatedAt: nowIso,
  };
}

export function toggleMedicationActive(
  state: MedTimerState,
  medicationId: string,
): MedTimerState {
  return {
    ...state,
    medications: state.medications.map((m) =>
      m.id === medicationId ? { ...m, active: !m.active } : m,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function refillMedication(
  state: MedTimerState,
  medicationId: string,
  addedUnits: number,
): MedTimerState {
  if (!Number.isFinite(addedUnits) || addedUnits <= 0) return state;
  return {
    ...state,
    medications: state.medications.map((m) =>
      m.id === medicationId
        ? { ...m, stockCount: roundStock(m.stockCount + addedUnits) }
        : m,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteMedication(
  state: MedTimerState,
  medicationId: string,
): MedTimerState {
  return {
    ...state,
    medications: state.medications.filter((m) => m.id !== medicationId),
    updatedAt: new Date().toISOString(),
  };
}

export function savePrepNote(
  state: MedTimerState,
  input: { title: string; mode: PharmacistMode; content: string },
): MedTimerState {
  const nowIso = new Date().toISOString();
  const note: SavedPrepNote = {
    id: createId('prep'),
    createdAt: nowIso,
    title: input.title.trim() || 'Clinician Visit Prep Note',
    mode: input.mode,
    content: input.content.trim(),
  };
  return {
    ...state,
    savedPrepNotes: [note, ...state.savedPrepNotes],
    updatedAt: nowIso,
  };
}

export function deletePrepNote(state: MedTimerState, noteId: string): MedTimerState {
  return {
    ...state,
    savedPrepNotes: state.savedPrepNotes.filter((n) => n.id !== noteId),
    updatedAt: new Date().toISOString(),
  };
}

export function exportStateJson(state: MedTimerState): string {
  return JSON.stringify(state, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function validateMedication(raw: unknown): Medication | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (typeof raw.dosage !== 'string') return null;
  if (typeof raw.doseQuantity !== 'number' || !Number.isFinite(raw.doseQuantity) || raw.doseQuantity <= 0) {
    return null;
  }
  if (typeof raw.unit !== 'string' || !raw.unit.trim()) return null;
  if (!Array.isArray(raw.times) || raw.times.length === 0) return null;
  const times = raw.times.filter((t): t is string => typeof t === 'string' && TIME_24H_RE.test(t));
  if (times.length === 0) return null;

  const scheduleKind: ScheduleKind =
    typeof raw.scheduleKind === 'string' && VALID_SCHEDULE_KINDS.has(raw.scheduleKind as ScheduleKind)
      ? (raw.scheduleKind as ScheduleKind)
      : 'daily';

  const daysOfWeek = Array.isArray(raw.daysOfWeek)
    ? normalizeDaysOfWeek(raw.daysOfWeek.filter((d): d is number => typeof d === 'number'))
    : [0, 1, 2, 3, 4, 5, 6];

  const stockCount =
    typeof raw.stockCount === 'number' && Number.isFinite(raw.stockCount)
      ? roundStock(raw.stockCount)
      : 0;
  const refillThreshold =
    typeof raw.refillThreshold === 'number' && Number.isFinite(raw.refillThreshold)
      ? roundStock(raw.refillThreshold)
      : 0;

  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    dosage: raw.dosage.trim(),
    doseQuantity: raw.doseQuantity,
    unit: raw.unit.trim(),
    color: typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : '#3b4fa3',
    icon:
      typeof raw.icon === 'string' && VALID_ICONS.has(raw.icon as MedicationIconId)
        ? (raw.icon as MedicationIconId)
        : 'pill',
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [],
    scheduleKind,
    times: normalizeTimes(times),
    daysOfWeek,
    ...(typeof raw.intervalHours === 'number' &&
    Number.isFinite(raw.intervalHours) &&
    raw.intervalHours > 0
      ? { intervalHours: Math.round(raw.intervalHours) }
      : {}),
    instructions: typeof raw.instructions === 'string' ? raw.instructions.trim() : '',
    stockCount,
    refillThreshold,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function validateDoseLog(raw: unknown): DoseLog | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.medicationId !== 'string' || !raw.medicationId.trim()) return null;
  if (typeof raw.medicationName !== 'string' || !raw.medicationName.trim()) return null;
  if (typeof raw.scheduledDate !== 'string' || !DATE_ISO_RE.test(raw.scheduledDate)) return null;
  if (typeof raw.scheduledTime !== 'string' || !TIME_24H_RE.test(raw.scheduledTime)) return null;
  if (typeof raw.status !== 'string' || !VALID_DOSE_STATUSES.has(raw.status as DoseStatus)) {
    return null;
  }
  if (typeof raw.actionTimestamp !== 'string' || !raw.actionTimestamp.trim()) return null;

  return {
    id: raw.id.trim(),
    medicationId: raw.medicationId.trim(),
    medicationName: raw.medicationName.trim(),
    dosageLabel: typeof raw.dosageLabel === 'string' ? raw.dosageLabel : '',
    doseQuantity:
      typeof raw.doseQuantity === 'number' && raw.doseQuantity > 0 ? raw.doseQuantity : 1,
    unit: typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim() : 'dose',
    scheduledDate: raw.scheduledDate,
    scheduledTime: raw.scheduledTime,
    status: raw.status as DoseStatus,
    actionTimestamp: raw.actionTimestamp,
    ...(typeof raw.snoozedUntil === 'string' && TIME_24H_RE.test(raw.snoozedUntil)
      ? { snoozedUntil: raw.snoozedUntil }
      : {}),
    ...(raw.isExtraDose === true ? { isExtraDose: true } : {}),
    ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note.trim() } : {}),
  };
}

function validateSavedPrepNote(raw: unknown): SavedPrepNote | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.content !== 'string' || !raw.content.trim()) return null;
  const mode: PharmacistMode =
    raw.mode === 'visit-prep' || raw.mode === 'spacing-check' || raw.mode === 'parse-label'
      ? raw.mode
      : 'visit-prep';
  return {
    id: raw.id.trim(),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Visit Prep Note',
    mode,
    content: raw.content.trim(),
  };
}

/**
 * Validates and imports a medTimer local JSON backup. Fails closed on malformed JSON,
 * unsupported schemaVersion, or invalid medication/log structures.
 */
export function importStateJson(
  raw: string,
): { ok: true; state: MedTimerState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a valid medTimer backup.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported backup schemaVersion (${String(parsed.schemaVersion ?? 'missing')}). Expected 1.`,
    };
  }

  if (!Array.isArray(parsed.medications)) {
    return { ok: false, error: 'Backup must include a medications array.' };
  }

  if (!Array.isArray(parsed.logs)) {
    return { ok: false, error: 'Backup must include a logs array.' };
  }

  const medications: Medication[] = [];
  for (const item of parsed.medications) {
    const validated = validateMedication(item);
    if (!validated) {
      return {
        ok: false,
        error: 'Backup contains a malformed medication entry and was rejected.',
      };
    }
    medications.push(validated);
  }

  const logs: DoseLog[] = [];
  for (const item of parsed.logs) {
    const validated = validateDoseLog(item);
    if (!validated) {
      return {
        ok: false,
        error: 'Backup contains a malformed dose log entry and was rejected.',
      };
    }
    logs.push(validated);
  }

  const savedPrepNotes: SavedPrepNote[] = Array.isArray(parsed.savedPrepNotes)
    ? parsed.savedPrepNotes
        .map(validateSavedPrepNote)
        .filter((n): n is SavedPrepNote => n !== null)
    : [];

  return {
    ok: true,
    state: {
      schemaVersion: 1,
      medications,
      logs,
      savedPrepNotes,
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    },
  };
}
