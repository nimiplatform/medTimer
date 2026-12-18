import type {
  MedicationIconId,
  ParsedMedicationDraft,
  ScheduleKind,
} from '@/lib/types';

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

/**
 * Normalizes a human or 24-hour time token ("8:00 AM", "9 PM", "20:30", "8:05") into canonical "HH:mm".
 */
export function normalizeTimeToken(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // Named time shortcuts
  if (trimmed === 'morning' || trimmed === 'breakfast') return '08:00';
  if (trimmed === 'noon' || trimmed === 'lunch' || trimmed === 'afternoon') return '13:00';
  if (trimmed === 'evening' || trimmed === 'dinner') return '18:30';
  if (trimmed === 'bedtime' || trimmed === 'night') return '21:30';

  const match = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = match[2] !== undefined ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();

  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }

  if (meridiem === 'am') {
    if (hour < 1 || hour > 12) return null;
    if (hour === 12) hour = 0;
  } else if (meridiem === 'pm') {
    if (hour < 1 || hour > 12) return null;
    if (hour !== 12) hour += 12;
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function extractJsonCandidate(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return rawText.slice(firstBrace, lastBrace + 1);
  }
  return null;
}

function parseDaysList(raw: unknown): number[] {
  const map: Record<string, number> = {
    sun: 0,
    sunday: 0,
    mon: 1,
    monday: 1,
    tue: 2,
    tues: 2,
    tuesday: 2,
    wed: 3,
    wednesday: 3,
    thu: 4,
    thur: 4,
    thurs: 4,
    thursday: 4,
    fri: 5,
    friday: 5,
    sat: 6,
    saturday: 6,
  };

  if (!Array.isArray(raw)) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      out.add(item);
    } else if (typeof item === 'string') {
      const idx = map[item.trim().toLowerCase()];
      if (idx !== undefined) out.add(idx);
    }
  }
  return out.size > 0 ? Array.from(out).sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
}

function inferIcon(unit: string, name: string): MedicationIconId {
  const lower = `${unit} ${name}`.toLowerCase();
  if (/softgel|liquid|ml|drop|omega|oil/.test(lower)) return 'droplet';
  if (/vitamin d|sun/.test(lower)) return 'sun';
  if (/capsule/.test(lower)) return 'capsule';
  if (/iron|zinc|shield|immune/.test(lower)) return 'shield';
  if (/heart|bp|statin|pressure/.test(lower)) return 'heart';
  if (/allergy|herb|leaf|cetirizine|loratadine/.test(lower)) return 'leaf';
  if (/sleep|melatonin|magnesium/.test(lower)) return 'sparkles';
  return 'pill';
}

function parseNumber(value: unknown, fallback: number, min: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < min) return fallback;
  return Math.round(num * 100) / 100;
}

/**
 * Parses a local AI prescription-label response (JSON block, raw JSON object, or
 * structured Key: Value lines) into a validated Medication Schedule draft ready
 * for user review and 1-click "Add Medication". Fails closed if required fields
 * (`name` or valid schedule times) cannot be extracted.
 */
export function parsePrescriptionDraftFromAiText(
  rawText: string,
): { ok: true; draft: ParsedMedicationDraft } | { ok: false; error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'No label draft text was generated.' };
  }

  let obj: Record<string, unknown> | null = null;
  const jsonCandidate = extractJsonCandidate(trimmed);
  if (jsonCandidate) {
    try {
      const parsed = JSON.parse(jsonCandidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      // Fall through to structured key-value parsing
    }
  }

  if (!obj) {
    const kv: Record<string, string> = {};
    for (const line of trimmed.split(/\r?\n/)) {
      const match = line.match(/^\s*[-*]?\s*([a-zA-Z _]+?)\s*:\s*(.+)$/);
      if (match) {
        kv[match[1].trim().toLowerCase().replace(/\s+/g, '_')] = match[2].trim();
      }
    }
    if (Object.keys(kv).length > 0) {
      obj = {
        name: kv.name ?? kv.medication ?? kv.medicine,
        dosage: kv.dosage ?? kv.strength ?? '',
        doseQuantity: kv.dose_quantity ?? kv.quantity ?? kv.dose ?? 1,
        unit: kv.unit ?? 'tablet',
        scheduleKind: kv.schedule_kind ?? kv.schedule ?? 'daily',
        times: (kv.times ?? kv.time ?? '')
          .split(/[,;/]/)
          .map((s) => s.trim())
          .filter(Boolean),
        stockCount: kv.stock_count ?? kv.stock ?? kv.qty ?? 30,
        refillThreshold: kv.refill_threshold ?? kv.refill ?? 7,
        instructions: kv.instructions ?? kv.directions ?? kv.notes ?? '',
        tags: (kv.tags ?? 'Parsed Label')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
    }
  }

  if (!obj) {
    return {
      ok: false,
      error:
        'Could not parse a structured medication schedule from the response. Try regenerating or enter the medication manually.',
    };
  }

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) {
    return {
      ok: false,
      error: 'Parsed draft is missing a medication name.',
    };
  }

  const rawTimes: string[] = Array.isArray(obj.times)
    ? obj.times.map((t) => String(t))
    : typeof obj.times === 'string'
      ? obj.times.split(/[,;/]/)
      : [];

  const normalizedTimes = Array.from(
    new Set(
      rawTimes
        .map((t) => normalizeTimeToken(t))
        .filter((t): t is string => t !== null),
    ),
  ).sort();

  if (normalizedTimes.length === 0) {
    return {
      ok: false,
      error: 'Parsed draft did not include a valid schedule time (HH:mm).',
    };
  }

  const dosage = typeof obj.dosage === 'string' ? obj.dosage.trim() : '';
  const unit =
    typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim() : 'tablet';
  const doseQuantity = parseNumber(obj.doseQuantity, 1, 0.25);
  const stockCount = parseNumber(obj.stockCount, 30, 0);
  const refillThreshold = parseNumber(
    obj.refillThreshold,
    Math.min(7, Math.max(1, Math.round(stockCount * 0.2))),
    0,
  );

  const rawKind = typeof obj.scheduleKind === 'string' ? obj.scheduleKind.toLowerCase() : 'daily';
  const scheduleKind: ScheduleKind =
    rawKind === 'weekly' || rawKind === 'interval' ? rawKind : 'daily';
  const daysOfWeek = parseDaysList(obj.daysOfWeek);
  const intervalHours =
    scheduleKind === 'interval'
      ? Math.max(1, Math.round(parseNumber(obj.intervalHours, 12, 1)))
      : undefined;

  const instructions =
    typeof obj.instructions === 'string' ? obj.instructions.trim() : '';

  const tags = Array.isArray(obj.tags)
    ? Array.from(
        new Set(
          obj.tags
            .map((t) => String(t).trim())
            .filter(Boolean),
        ),
      )
    : ['Parsed Label'];

  const color =
    typeof obj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.color.trim())
      ? obj.color.trim()
      : '#3b4fa3';

  const icon: MedicationIconId =
    typeof obj.icon === 'string' && VALID_ICONS.has(obj.icon as MedicationIconId)
      ? (obj.icon as MedicationIconId)
      : inferIcon(unit, name);

  return {
    ok: true,
    draft: {
      name,
      dosage,
      doseQuantity,
      unit,
      color,
      icon,
      tags: tags.length > 0 ? tags : ['Parsed Label'],
      scheduleKind,
      times: normalizedTimes,
      daysOfWeek,
      ...(intervalHours ? { intervalHours } : {}),
      instructions,
      stockCount,
      refillThreshold,
      active: true,
    },
  };
}
