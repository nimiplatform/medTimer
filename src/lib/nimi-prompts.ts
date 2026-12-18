import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk/app';
import {
  computePeriodAdherence,
  formatDosageLine,
  getScheduleSummary,
  getTodayDateString,
  isLowStock,
} from '@/lib/schedule';
import type { MedTimerState, PharmacistMode } from '@/lib/types';

export const PHARMACIST_MODE_META: Record<
  PharmacistMode,
  {
    title: string;
    feature: string;
    actionLabel: string;
    placeholder: string;
    defaultNoteTitle: string;
  }
> = {
  'visit-prep': {
    title: 'Visit Prep Brief',
    feature: 'Doctor / Pharmacist Visit Prep',
    actionLabel: 'Build Visit Prep Brief',
    placeholder:
      'Optional focus (e.g. "Upcoming annual physical; mention afternoon iron fatigue or refill requests")...',
    defaultNoteTitle: 'Doctor / Pharmacist Visit Prep Brief',
  },
  'spacing-check': {
    title: 'Spacing Check',
    feature: 'Schedule Timing & Spacing Check',
    actionLabel: 'Review Schedule Spacing',
    placeholder:
      'Optional context (e.g. "I drink coffee at 8:30 AM and eat dinner around 7 PM")...',
    defaultNoteTitle: 'Medication Timing & Spacing Questions',
  },
  'parse-label': {
    title: 'Parse Label',
    feature: 'Prescription Label Schedule Parser',
    actionLabel: 'Parse into Schedule Draft',
    placeholder:
      'Paste prescription or supplement bottle label text here (e.g. "Metformin HCl 500 mg — Take 1 tablet by mouth twice daily with morning and evening meals. Qty: 60 tablets.")...',
    defaultNoteTitle: 'Parsed Label Draft',
  },
};

export const SAMPLE_PRESCRIPTION_LABEL =
  'RX: Vitamin B12 (Methylcobalamin) 1000 mcg — Take 1 tablet by mouth once daily in the morning with water. Qty: 30 tablets. Refill when 7 tablets remain.';

export function formatScheduleContext(
  state: MedTimerState,
  todayDateStr: string = getTodayDateString(),
): string {
  const summary14 = computePeriodAdherence(state.medications, state.logs, todayDateStr, 14);
  const lowStockMeds = state.medications.filter((m) => m.active && isLowStock(m));

  const medLines = state.medications.map((med) => {
    const stat = summary14.perMedication.find((p) => p.medication.id === med.id);
    const stockFlag = isLowStock(med) ? ' [LOW STOCK]' : '';
    return [
      `- ${med.name} (${formatDosageLine(med)})`,
      `  Status: ${med.active ? 'Active' : 'Paused'} | Schedule: ${getScheduleSummary(med)}`,
      `  Stock: ${med.stockCount} ${med.unit}(s) left (alert <= ${med.refillThreshold})${stockFlag}`,
      stat
        ? `  14-day adherence: ${stat.adherencePercent}% (${stat.taken} taken, ${stat.skipped} skipped, ${stat.streakDays}-day streak)`
        : '',
      med.instructions ? `  Notes: ${med.instructions}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const recentSkipped = state.logs
    .filter((l) => l.status === 'skipped')
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))
    .slice(0, 8)
    .map(
      (l) =>
        `- ${l.scheduledDate} ${l.scheduledTime}: ${l.medicationName} (${l.dosageLabel})${l.note ? ` — ${l.note}` : ''}`,
    );

  return [
    `Summary Date: ${todayDateStr}`,
    `14-Day Overall Adherence: ${summary14.overallPercent}% (${summary14.totalTaken} taken, ${summary14.totalSkipped} skipped across ${summary14.totalScheduled} tracked doses)`,
    `Active Refill Alerts (${lowStockMeds.length}): ${
      lowStockMeds.length > 0
        ? lowStockMeds.map((m) => `${m.name} (${m.stockCount} ${m.unit} left)`).join(', ')
        : 'None'
    }`,
    '',
    'Medications & Schedules:',
    medLines.length > 0 ? medLines.join('\n') : '(No medications configured)',
    '',
    'Recent Skipped Doses:',
    recentSkipped.length > 0 ? recentSkipped.join('\n') : 'None recorded in recent history.',
  ].join('\n');
}

export function buildPharmacistMessages(
  mode: PharmacistMode,
  state: MedTimerState,
  userInput: string,
  todayDateStr: string = getTodayDateString(),
): NimiLocalAppTextMessage[] {
  const trimmedInput = userInput.trim();

  if (mode === 'parse-label') {
    const systemPrompt = [
      'You are medTimer Local Medication Schedule Parser running strictly on-device (local_only: true).',
      'You are NOT a doctor or pharmacist and never alter prescribed doses.',
      'Convert the pasted prescription or supplement label into a single JSON object wrapped in a ```json code block.',
      'Schema fields (all required):',
      '- name (string): medication or supplement name',
      '- dosage (string): strength such as "500 mg" or "1000 mcg"',
      '- doseQuantity (number): numeric units taken per dose (e.g. 1 or 2)',
      '- unit (string): "tablet", "capsule", "softgel", "pill", "mL", "drop", "puff", or "patch"',
      '- scheduleKind (string): "daily", "weekly", or "interval"',
      '- times (string[]): 24-hour HH:mm times (e.g. ["08:00"] or ["08:00", "20:00"])',
      '- daysOfWeek (number[]): [0,1,2,3,4,5,6] for daily or specific days 0=Sun..6=Sat',
      '- stockCount (number): total quantity from label or 30 if unspecified',
      '- refillThreshold (number): low-stock warning count (default 7)',
      '- instructions (string): concise dosing notes copied from label',
      '- tags (string[]): 1-2 short category tags',
      'After the JSON block, add one brief reminder telling the user to verify every field against the physical bottle label before saving.',
    ].join('\n');

    return [
      { role: 'system', text: systemPrompt },
      {
        role: 'user',
        text: `Parse this label into a medTimer schedule JSON draft:\n\n${
          trimmedInput || SAMPLE_PRESCRIPTION_LABEL
        }`,
      },
    ];
  }

  const context = formatScheduleContext(state, todayDateStr);

  if (mode === 'spacing-check') {
    const systemPrompt = [
      'You are medTimer Local Schedule & Spacing Prep Assistant running strictly on-device (local_only: true).',
      'IMPORTANT: You are NOT a doctor or licensed pharmacist. Provide strictly informational organization and clinician discussion questions — NEVER give medical diagnoses, clinical clearance, or instructions to stop/start medications.',
      'Always begin your response with: "Informational only — not medical advice. Verify schedule changes with your doctor or pharmacist."',
      'Review the user’s local medication schedule times and instructions to identify:',
      '1. Potential timing clusters or spacing questions worth asking a pharmacist (e.g. minerals taken near other minerals/coffee/tea, fat-soluble vitamins with meals, drowsy vs energizing timing).',
      '2. Practical daily-routine questions to discuss at a pharmacy check-in.',
      'Keep the output calm, structured, concise, and grounded strictly in the provided list.',
    ].join('\n');

    return [
      { role: 'system', text: systemPrompt },
      {
        role: 'user',
        text: [
          'Review my current medication schedule for timing and spacing questions to ask my clinician/pharmacist:',
          '',
          context,
          trimmedInput ? `\nAdditional daily routine context: ${trimmedInput}` : '',
        ].join('\n'),
      },
    ];
  }

  // Default: visit-prep
  const systemPrompt = [
    'You are medTimer Local Doctor & Pharmacist Visit Prep Assistant running strictly on-device (local_only: true).',
    'IMPORTANT: You are NOT a doctor or licensed pharmacist. Provide strictly informational summaries and appointment preparation questions — NEVER diagnose conditions or prescribe dosing changes.',
    'Always begin your response with: "Informational only — not medical advice. Share and confirm with your healthcare provider."',
    'Produce a concise, structured Doctor / Pharmacist Visit Prep Brief with sections:',
    '1. Current Active Medications & Schedule Snapshot',
    '2. 14-Day Adherence Highlights & Skipped-Dose Patterns',
    '3. Refill & Low-Stock Checklist',
    '4. Suggested Questions for Your Doctor or Pharmacist',
    'Cite exact medication names, doses, percentages, and stock counts from the local log.',
  ].join('\n');

  return [
    { role: 'system', text: systemPrompt },
    {
      role: 'user',
      text: [
        'Prepare a structured Doctor / Pharmacist Visit Prep Brief from my local medTimer log:',
        '',
        context,
        trimmedInput ? `\nFocus / specific question: ${trimmedInput}` : '',
      ].join('\n'),
    },
  ];
}
