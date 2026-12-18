import {
  formatDosageLine,
  getTodayDateString,
  shiftLocalDate,
} from '@/lib/schedule';
import type { DoseLog, Medication, MedTimerState } from '@/lib/types';

export const MEDICATION_COLOR_SWATCHES = [
  '#d97706', // Amber
  '#0284c7', // Sky
  '#dc2626', // Crimson
  '#059669', // Emerald
  '#7c3aed', // Violet
  '#3b4fa3', // Indigo
  '#db2777', // Rose
  '#0d9488', // Teal
] as const;

export const MEDICATION_UNITS = [
  'tablet',
  'capsule',
  'softgel',
  'pill',
  'mL',
  'drop',
  'puff',
  'patch',
] as const;

/**
 * Deterministic realistic starter dataset with 5 medications, 1 active low-stock
 * refill alert (Iron: 4 left, threshold 7), and 14 days of adherence history.
 */
export function createStarterState(todayDateStr: string = getTodayDateString()): MedTimerState {
  const createdAnchor = `${shiftLocalDate(todayDateStr, -21)}T08:00:00.000Z`;

  const medications: Medication[] = [
    {
      id: 'med_vit_d3',
      name: 'Vitamin D3',
      dosage: '2000 IU',
      doseQuantity: 1,
      unit: 'softgel',
      color: '#d97706',
      icon: 'sun',
      tags: ['Vitamins', 'Morning'],
      scheduleKind: 'daily',
      times: ['08:00'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions: 'Take with breakfast containing healthy fat for best absorption.',
      stockCount: 48,
      refillThreshold: 10,
      active: true,
      createdAt: createdAnchor,
    },
    {
      id: 'med_omega3',
      name: 'Omega-3 EPA/DHA',
      dosage: '1000 mg',
      doseQuantity: 2,
      unit: 'softgel',
      color: '#0284c7',
      icon: 'droplet',
      tags: ['Heart & Brain', 'Morning'],
      scheduleKind: 'daily',
      times: ['08:00'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions: 'Take with a meal to minimize aftertaste.',
      stockCount: 64,
      refillThreshold: 14,
      active: true,
      createdAt: createdAnchor,
    },
    {
      id: 'med_iron',
      name: 'Iron (Ferrous Bisglycinate)',
      dosage: '25 mg',
      doseQuantity: 1,
      unit: 'capsule',
      color: '#dc2626',
      icon: 'shield',
      tags: ['Minerals', 'Refill Soon'],
      scheduleKind: 'daily',
      times: ['13:00'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions:
        'Take with vitamin C or water; space at least 2 hours away from coffee, tea, calcium, or magnesium.',
      stockCount: 4,
      refillThreshold: 7,
      active: true,
      createdAt: createdAnchor,
    },
    {
      id: 'med_cetirizine',
      name: 'Cetirizine (Allergy Relief)',
      dosage: '10 mg',
      doseQuantity: 1,
      unit: 'tablet',
      color: '#059669',
      icon: 'leaf',
      tags: ['Allergy'],
      scheduleKind: 'daily',
      times: ['18:30'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions: 'Once daily in the evening for seasonal allergy support.',
      stockCount: 26,
      refillThreshold: 7,
      active: true,
      createdAt: createdAnchor,
    },
    {
      id: 'med_magnesium',
      name: 'Magnesium Glycinate',
      dosage: '300 mg',
      doseQuantity: 2,
      unit: 'capsule',
      color: '#7c3aed',
      icon: 'sparkles',
      tags: ['Minerals', 'Sleep'],
      scheduleKind: 'daily',
      times: ['21:30'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions: 'Take 30–60 minutes before bedtime; spaced away from afternoon iron.',
      stockCount: 42,
      refillThreshold: 10,
      active: true,
      createdAt: createdAnchor,
    },
  ];

  // Deterministic 14-day realistic adherence log (days -14 through -1)
  // Realistic skipped pattern: occasional busy afternoon Iron (days -11, -6, -3),
  // 1 weekend Allergy dose (day -8), 1 late-night Magnesium (day -12), 1 morning Omega-3 (day -10).
  const skippedRules: Record<string, Set<number>> = {
    med_vit_d3: new Set(), // 14-day perfect streak!
    med_omega3: new Set([10]),
    med_iron: new Set([11, 6, 3]),
    med_cetirizine: new Set([8]),
    med_magnesium: new Set([12, 5]),
  };

  const logs: DoseLog[] = [];

  for (let daysAgo = 14; daysAgo >= 1; daysAgo -= 1) {
    const dateStr = shiftLocalDate(todayDateStr, -daysAgo);
    for (const med of medications) {
      for (const time of med.times) {
        const isSkipped = skippedRules[med.id]?.has(daysAgo) ?? false;
        const [h, m] = time.split(':').map(Number);
        const jitterMinutes = (daysAgo * 7 + med.name.length * 3) % 18;
        const totalMins = h * 60 + m + jitterMinutes;
        const actH = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
        const actM = String(totalMins % 60).padStart(2, '0');

        logs.push({
          id: `seed_${med.id}_${dateStr}_${time.replace(':', '')}`,
          medicationId: med.id,
          medicationName: med.name,
          dosageLabel: formatDosageLine(med),
          doseQuantity: med.doseQuantity,
          unit: med.unit,
          scheduledDate: dateStr,
          scheduledTime: time,
          status: isSkipped ? 'skipped' : 'taken',
          actionTimestamp: `${dateStr}T${actH}:${actM}:00`,
          note: isSkipped
            ? med.id === 'med_iron'
              ? 'Had coffee late; skipped afternoon iron'
              : 'Skipped dose'
            : undefined,
        });
      }
    }
  }

  // Seed today's first morning dose (Vitamin D3) already checked in so Today shows live progress,
  // while leaving Omega-3 (Morning), Iron (Afternoon, low stock!), Cetirizine (Evening),
  // and Magnesium Glycinate (Bedtime) ready for 1-click check-in.
  const vitD = medications[0];
  logs.push({
    id: `seed_${vitD.id}_${todayDateStr}_0800`,
    medicationId: vitD.id,
    medicationName: vitD.name,
    dosageLabel: formatDosageLine(vitD),
    doseQuantity: vitD.doseQuantity,
    unit: vitD.unit,
    scheduledDate: todayDateStr,
    scheduledTime: '08:00',
    status: 'taken',
    actionTimestamp: `${todayDateStr}T08:05:00`,
  });

  return {
    schemaVersion: 1,
    medications,
    logs,
    savedPrepNotes: [],
    updatedAt: `${todayDateStr}T08:05:00.000Z`,
  };
}
