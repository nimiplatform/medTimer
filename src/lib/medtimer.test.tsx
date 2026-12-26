import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import type {
  NimiRequireRuntimeResult,
  NimiShellElement,
} from '@nimiplatform/app-shell';

const mocks = vi.hoisted(() => ({
  requireNimiRuntime: vi.fn<(...args: unknown[]) => Promise<NimiRequireRuntimeResult>>(),
  getNimiShell: vi.fn<() => NimiShellElement | null>(),
  waitForNimiShell: vi.fn<() => Promise<NimiShellElement>>(),
}));

vi.mock('@nimiplatform/app-shell', () => ({
  NIMI_CONNECTION_REQUIRED_REASON_CODE: 'NIMI_CONNECTION_REQUIRED',
  isNimiConnectionRequiredResult: (value: unknown) =>
    Boolean(
      value &&
        typeof value === 'object' &&
        (value as { ok?: unknown }).ok === false &&
        (value as { reasonCode?: unknown }).reasonCode === 'NIMI_CONNECTION_REQUIRED',
    ),
  requireNimiRuntime: mocks.requireNimiRuntime,
  getNimiShell: mocks.getNimiShell,
  waitForNimiShell: mocks.waitForNimiShell,
}));

import { App } from '@/App';
import {
  normalizeTimeToken,
  parsePrescriptionDraftFromAiText,
} from '@/lib/label-parser';
import {
  attachPassiveNimiLifecycle,
  SLOT_PHARMACIST,
  streamPharmacistTurn,
} from '@/lib/nimi-adapter';
import { buildPharmacistMessages, formatScheduleContext } from '@/lib/nimi-prompts';
import {
  buildAdherenceCsv,
  computeDailyAdherence,
  computePeriodAdherence,
  estimateDaysOfStockRemaining,
  getTimeOfDayGroup,
  isLowStock,
} from '@/lib/schedule';
import { createStarterState } from '@/lib/seed-data';
import {
  addMedication,
  exportStateJson,
  importStateJson,
  loadStateFromStorage,
  logExtraDose,
  recordDoseAction,
  refillMedication,
  saveStateToStorage,
  STORAGE_KEY,
  undoDoseAction,
} from '@/lib/store';

function createMockShellElement(): NimiShellElement {
  return document.createElement('nimi-shell') as unknown as NimiShellElement;
}

describe('medTimer model routes, safety_profile, and shell placement', () => {
  it('allows local and cloud models on pharmacist slot and health safety_profile in nimi.app.yaml', () => {
    const manifestPath = path.resolve(process.cwd(), 'nimi.app.yaml');
    const manifest = YAML.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      app_id: string;
      public_slug: string;
      access_mode: string;
      surface_tone: string;
      carriers: string[];
      app_access: string[];
      local_development: { web: { local_port: number }; electron: { renderer_origin: string } };
      ai_slots: Array<{
        slot_id: string;
        capability_contract: string;
        required: boolean;
        local_only?: boolean;
        allowed_routes?: string[];
      }>;
      safety_profile: {
        data_practices: {
          publisher_direct_external_network: boolean;
          sensitive_data_categories: string[];
        };
      };
    };

    expect(manifest.app_id).toBe('io.github.nimiplatform.medtimer');
    expect(manifest.public_slug).toBe('medtimer');
    expect(manifest.access_mode).toBe('guest-preview');
    expect(manifest.surface_tone).toBe('auto');
    expect(manifest.carriers).toEqual(expect.arrayContaining(['managed-web', 'web']));
    expect(manifest.app_access).toEqual(['runtime.consume']);
    expect(manifest.local_development.web.local_port).toBe(4453);
    expect(manifest.local_development.electron.renderer_origin).toBe('http://127.0.0.1:4453');

    const pharmacistSlot = manifest.ai_slots.find((s) => s.slot_id === 'pharmacist');
    expect(pharmacistSlot).toBeDefined();
    expect(pharmacistSlot?.capability_contract).toBe('text.generate');
    expect(pharmacistSlot?.required).toBe(true);
    expect(pharmacistSlot?.local_only).toBeUndefined();
    expect(pharmacistSlot?.allowed_routes).toEqual(['local', 'cloud']);

    expect(manifest.safety_profile.data_practices.sensitive_data_categories).toContain(
      'health',
    );
    expect(manifest.safety_profile.data_practices.publisher_direct_external_network).toBe(
      false,
    );
  });

  it('mounts <nimi-shell> in index.html as an empty sibling of #root', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<nimi-shell app-id="io.github.nimiplatform.medtimer"></nimi-shell>');
    expect(html).not.toMatch(/<nimi-shell[^>]*>[\s\S]*?<div id="root"/);
  });
});

describe('medTimer adherence %, stock auto-decrement, refill alerts, and backups', () => {
  const FIXED_TODAY = '2026-12-18';

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('seeds 5 starter medications, 14-day history, and 1 active low-stock refill alert', () => {
    const state = createStarterState(FIXED_TODAY);
    expect(state.medications).toHaveLength(5);

    const lowStock = state.medications.filter((m) => isLowStock(m));
    expect(lowStock).toHaveLength(1);
    expect(lowStock[0].id).toBe('med_iron');
    expect(lowStock[0].stockCount).toBe(4);
    expect(lowStock[0].refillThreshold).toBe(7);

    // 14 past days * 5 meds + 1 seeded morning dose today = 71 logs
    expect(state.logs).toHaveLength(71);

    // Time-of-day grouping accuracy
    expect(getTimeOfDayGroup('08:00')).toBe('morning');
    expect(getTimeOfDayGroup('13:00')).toBe('afternoon');
    expect(getTimeOfDayGroup('18:30')).toBe('evening');
    expect(getTimeOfDayGroup('21:30')).toBe('bedtime');

    // Today's initial adherence: 1 of 5 taken = 20%
    const daily = computeDailyAdherence(state.medications, state.logs, FIXED_TODAY);
    expect(daily.taken).toBe(1);
    expect(daily.scheduledTotal).toBe(5);
    expect(daily.percent).toBe(20);
  });

  it('auto-decrements stock on Taken without double-decrement and restores stock on Skipped or Undo', () => {
    let state = createStarterState(FIXED_TODAY);

    // Omega-3 starts at 64 softgels, doseQuantity = 2
    state = recordDoseAction(state, {
      medicationId: 'med_omega3',
      scheduledDate: FIXED_TODAY,
      scheduledTime: '08:00',
      status: 'taken',
      nowIso: '2026-12-18T08:10:00.000Z',
    });
    expect(state.medications.find((m) => m.id === 'med_omega3')?.stockCount).toBe(62);

    // Clicking Taken a second time must NOT double-decrement
    state = recordDoseAction(state, {
      medicationId: 'med_omega3',
      scheduledDate: FIXED_TODAY,
      scheduledTime: '08:00',
      status: 'taken',
      nowIso: '2026-12-18T08:11:00.000Z',
    });
    expect(state.medications.find((m) => m.id === 'med_omega3')?.stockCount).toBe(62);

    // Switching Taken -> Skipped restores the 2 softgels
    state = recordDoseAction(state, {
      medicationId: 'med_omega3',
      scheduledDate: FIXED_TODAY,
      scheduledTime: '08:00',
      status: 'skipped',
      nowIso: '2026-12-18T08:12:00.000Z',
    });
    expect(state.medications.find((m) => m.id === 'med_omega3')?.stockCount).toBe(64);

    // Snoozing Iron records snoozedUntil (+30m -> 13:30) without deducting stock
    state = recordDoseAction(state, {
      medicationId: 'med_iron',
      scheduledDate: FIXED_TODAY,
      scheduledTime: '13:00',
      status: 'snoozed',
      snoozeMinutes: 30,
      nowIso: '2026-12-18T13:00:00.000Z',
    });
    expect(state.medications.find((m) => m.id === 'med_iron')?.stockCount).toBe(4);
    const snoozeLog = state.logs.find(
      (l) => l.medicationId === 'med_iron' && l.scheduledDate === FIXED_TODAY,
    );
    expect(snoozeLog?.snoozedUntil).toBe('13:30');

    // Marking Snoozed Iron -> Taken decrements stock 4 -> 3; Undo restores 3 -> 4
    state = recordDoseAction(state, {
      medicationId: 'med_iron',
      scheduledDate: FIXED_TODAY,
      scheduledTime: '13:00',
      status: 'taken',
      nowIso: '2026-12-18T13:31:00.000Z',
    });
    expect(state.medications.find((m) => m.id === 'med_iron')?.stockCount).toBe(3);

    const ironLog = state.logs.find(
      (l) => l.medicationId === 'med_iron' && l.scheduledDate === FIXED_TODAY,
    )!;
    state = undoDoseAction(state, ironLog.id);
    expect(state.medications.find((m) => m.id === 'med_iron')?.stockCount).toBe(4);

    // Extra dose decrements stock and clamps at >= 0
    state = logExtraDose(state, {
      medicationId: 'med_iron',
      doseQuantity: 10,
      scheduledDate: FIXED_TODAY,
      scheduledTime: '15:00',
    });
    expect(state.medications.find((m) => m.id === 'med_iron')?.stockCount).toBe(0);
  });

  it('triggers refill alerts dynamically across threshold boundaries and clears after refill', () => {
    let state = createStarterState(FIXED_TODAY);
    const added = addMedication(state, {
      name: 'Zinc Picolinate',
      dosage: '15 mg',
      doseQuantity: 1,
      unit: 'capsule',
      color: '#0d9488',
      icon: 'capsule',
      tags: ['Minerals'],
      scheduleKind: 'daily',
      times: ['12:00'],
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      instructions: 'Take with lunch',
      stockCount: 8,
      refillThreshold: 7,
    });
    state = added.state;
    const zincId = added.medication.id;

    expect(isLowStock(state.medications.find((m) => m.id === zincId)!)).toBe(false);
    expect(estimateDaysOfStockRemaining(state.medications.find((m) => m.id === zincId)!)).toBe(8);

    // Take 1 dose -> stock drops 8 -> 7 (at threshold <= 7 -> alert triggers!)
    state = recordDoseAction(state, {
      medicationId: zincId,
      scheduledDate: FIXED_TODAY,
      scheduledTime: '12:00',
      status: 'taken',
    });
    expect(isLowStock(state.medications.find((m) => m.id === zincId)!)).toBe(true);

    // Refill +30 -> stock 37 -> alert clears!
    state = refillMedication(state, zincId, 30);
    expect(state.medications.find((m) => m.id === zincId)?.stockCount).toBe(37);
    expect(isLowStock(state.medications.find((m) => m.id === zincId)!)).toBe(false);
  });

  it('computes 30-day heatmap, per-medicine streaks, RFC 4180 CSV, and fail-closed JSON backup round-trip', () => {
    const state = createStarterState(FIXED_TODAY);
    const summary = computePeriodAdherence(state.medications, state.logs, FIXED_TODAY, 30);
    expect(summary.heatmap).toHaveLength(30);
    expect(summary.totalTaken).toBeGreaterThan(60);
    expect(summary.totalSkipped).toBe(7);
    expect(summary.overallPercent).toBeGreaterThanOrEqual(85);

    const vitDStat = summary.perMedication.find((p) => p.medication.id === 'med_vit_d3')!;
    expect(vitDStat.adherencePercent).toBe(100);
    expect(vitDStat.streakDays).toBe(15); // 14 past days + today

    const csv = buildAdherenceCsv(state.logs);
    expect(csv.split('\n')[0]).toContain('Scheduled Date,Scheduled Time,Medicine');
    expect(csv).toContain('Vitamin D3');

    // JSON export/import round-trip & storage persistence
    saveStateToStorage(state);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadStateFromStorage(FIXED_TODAY).medications).toHaveLength(5);

    const exported = exportStateJson(state);
    const imported = importStateJson(exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.medications).toHaveLength(5);
      expect(imported.state.logs).toHaveLength(71);
    }

    // Fail-closed on invalid JSON and unsupported schemas
    expect(importStateJson('{broken-json').ok).toBe(false);
    expect(importStateJson(JSON.stringify({ schemaVersion: 99, medications: [], logs: [] })).ok).toBe(false);
    expect(
      importStateJson(
        JSON.stringify({ schemaVersion: 1, medications: [{ id: 'bad' }], logs: [] }),
      ).ok,
    ).toBe(false);
  });
});

describe('medTimer AI prescription label schedule parser', () => {
  it('normalizes 12-hour, 24-hour, and named times accurately', () => {
    expect(normalizeTimeToken('8:00 AM')).toBe('08:00');
    expect(normalizeTimeToken('9:30 PM')).toBe('21:30');
    expect(normalizeTimeToken('12:00 AM')).toBe('00:00');
    expect(normalizeTimeToken('12:15 PM')).toBe('12:15');
    expect(normalizeTimeToken('20:45')).toBe('20:45');
    expect(normalizeTimeToken('bedtime')).toBe('21:30');
    expect(normalizeTimeToken('99:99')).toBeNull();
  });

  it('parses fenced JSON AI output into a validated medication schedule draft', () => {
    const aiReply = [
      '```json',
      JSON.stringify({
        name: 'Metformin HCl',
        dosage: '500 mg',
        doseQuantity: 1,
        unit: 'tablet',
        scheduleKind: 'daily',
        times: ['8:00 AM', '8:00 PM'],
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        stockCount: 60,
        refillThreshold: 10,
        instructions: 'Take with morning and evening meals.',
        tags: ['Prescription'],
      }),
      '```',
      'Verify every field against your pharmacy bottle before saving.',
    ].join('\n');

    const parsed = parsePrescriptionDraftFromAiText(aiReply);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.draft.name).toBe('Metformin HCl');
      expect(parsed.draft.dosage).toBe('500 mg');
      expect(parsed.draft.times).toEqual(['08:00', '20:00']);
      expect(parsed.draft.stockCount).toBe(60);
      expect(parsed.draft.refillThreshold).toBe(10);
      expect(parsed.draft.unit).toBe('tablet');
    }
  });

  it('parses structured key-value fallback output and fails closed on incomplete text', () => {
    const kvText = [
      'Name: Vitamin B12',
      'Dosage: 1000 mcg',
      'Quantity: 1',
      'Unit: tablet',
      'Times: 8:30 AM',
      'Stock: 30',
      'Refill: 7',
      'Instructions: Take with breakfast',
    ].join('\n');

    const parsed = parsePrescriptionDraftFromAiText(kvText);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.draft.name).toBe('Vitamin B12');
      expect(parsed.draft.times).toEqual(['08:30']);
      expect(parsed.draft.stockCount).toBe(30);
    }

    expect(parsePrescriptionDraftFromAiText('').ok).toBe(false);
    expect(parsePrescriptionDraftFromAiText('{"dosage":"500 mg"}').ok).toBe(false);
    expect(
      parsePrescriptionDraftFromAiText('{"name":"No Time Med","times":["invalid"]}').ok,
    ).toBe(false);
  });
});

const localAIConfig = {
  get: vi.fn().mockResolvedValue({
    revision: '1',
    effectiveSelections: [
      { capabilityContract: 'text.generate', state: 'ready', resource: { oneofKind: 'local' } },
    ],
  }),
};

describe('medTimer pharmacist Nimi adapter & stream cancellation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('grounds prompts in local medications and includes non-diagnostic guardrails', () => {
    const state = createStarterState('2026-12-18');
    const context = formatScheduleContext(state, '2026-12-18');
    expect(context).toContain('Vitamin D3');
    expect(context).toContain('Iron (Ferrous Bisglycinate)');
    expect(context).toContain('[LOW STOCK]');

    const spacingMsgs = buildPharmacistMessages(
      'spacing-check',
      state,
      'I drink coffee at 8:30 AM',
      '2026-12-18',
    );
    expect(spacingMsgs[0].role).toBe('system');
    expect(spacingMsgs[0].text).toContain('NOT a doctor');
    expect(spacingMsgs[1].text).toContain('coffee at 8:30 AM');
  });

  it('requires fresh cloud consent and binds each confirmed request to its revision', async () => {
    const controller = new AbortController();
    const selection = {
      state: 'ready',
      capabilityContract: 'text.generate',
      resource: {
        oneofKind: 'cloud',
        cloud: {
          connector: { provider: 'provider-a', label: 'My endpoint' },
          target: { target: { modelId: 'model-a' } },
        },
      },
    };
    const get = vi.fn().mockResolvedValue({
      revision: '3',
      effectiveSelections: [selection],
    });
    const streamTurn = vi.fn().mockResolvedValue({
      cancel: vi.fn(),
      async *[Symbol.asyncIterator]() { yield { type: 'completed' }; },
    });
    const runtime = {
      ok: true,
      scope: {
        signal: controller.signal,
        client: { aiConfig: { get }, ai: { text: { streamTurn } } },
      },
    };
    mocks.requireNimiRuntime.mockResolvedValue(runtime as never);
    const run = () => streamPharmacistTurn({
      mode: 'parse-label',
      feature: 'Test',
      messages: [{ role: 'user', text: 'A private note' }],
      onDelta: vi.fn(),
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    try {
      get.mockResolvedValueOnce({
        revision: '2',
        effectiveSelections: [{ ...selection, state: 'blocked' }],
      });
      expect((await run()).status).toBe('failed');
      expect(confirm).not.toHaveBeenCalled();
      expect((await run()).status).toBe('canceled');
      expect(streamTurn).not.toHaveBeenCalled();
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('label text'));
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('provider-a (My endpoint) · model-a'));
      expect((await run()).status).toBe('completed');
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(get).toHaveBeenCalledWith({ slotId: 'pharmacist' });
      expect(streamTurn.mock.calls[0][0].selection).toEqual({
        slotId: 'pharmacist',
        expectedRevision: '3',
      });
      expect(streamTurn.mock.calls[0][0].routePolicy).toBeUndefined();

      get.mockImplementationOnce(async () => {
        controller.abort();
        return { revision: '4', effectiveSelections: [selection] };
      });
      expect((await run()).status).toBe('canceled');
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(streamTurn).toHaveBeenCalledTimes(1);
    } finally {
      confirm.mockRestore();
    }
  });

  it('returns connection-required quietly without throwing when disconnected', async () => {
    mocks.requireNimiRuntime.mockResolvedValue({
      ok: false,
      reason: 'disconnected',
      reasonCode: 'NIMI_CONNECTION_REQUIRED',
      prompted: true,
      slotId: SLOT_PHARMACIST,
    });

    const onDelta = vi.fn();
    const res = await streamPharmacistTurn({
      mode: 'visit-prep',
      feature: 'Doctor / Pharmacist Visit Prep',
      messages: [{ role: 'user', text: 'Summarize adherence' }],
      onDelta,
    });

    expect(res).toEqual({ status: 'connection-required' });
    expect(onDelta).not.toHaveBeenCalled();
  });

  it('streams local pharmacist deltas and calls stream.cancel() when scope.signal aborts', async () => {
    const scopeAbort = new AbortController();
    const cancelFn = vi.fn().mockResolvedValue(undefined);
    let releaseNext!: () => void;
    const waitNext = new Promise<void>((resolve) => {
      releaseNext = resolve;
    });

    const fakeStream = {
      cancel: cancelFn,
      async *[Symbol.asyncIterator]() {
        yield {
          type: 'delta',
          sequence: '1',
          traceId: 't1',
          itemIndex: 0,
          text: 'Informational only — ',
        };
        await waitNext;
        yield {
          type: 'delta',
          sequence: '2',
          traceId: 't1',
          itemIndex: 0,
          text: '14-day adherence is 90%.',
        };
        yield { type: 'completed', sequence: '3', traceId: 't1', finishReason: 'stop' };
      },
    };

    const streamTurnMock = vi.fn().mockResolvedValue(fakeStream);
    mocks.requireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        viewKey: 'v1',
        signal: scopeAbort.signal,
        features: {} as never,
        client: {
          aiConfig: localAIConfig,
          ai: { text: { streamTurn: streamTurnMock } },
        } as never,
      },
    });

    const received: string[] = [];
    const result = await streamPharmacistTurn({
      mode: 'visit-prep',
      feature: 'Doctor / Pharmacist Visit Prep',
      messages: [{ role: 'user', text: 'Summarize log' }],
      onDelta: (chunk) => {
        received.push(chunk);
        scopeAbort.abort();
        releaseNext();
      },
    });

    expect(result.status).toBe('canceled');
    expect(received).toEqual(['Informational only — ']);
    expect(cancelFn).toHaveBeenCalledTimes(1);
    expect(streamTurnMock).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: { slotId: SLOT_PHARMACIST, expectedRevision: '1' },
        routePolicy: 'local-only',
      }),
    );
  });
});

describe('medTimer App UI: passive guest startup, 1-click check-ins, AI label add & transient disconnect safety', () => {
  let shellEl: NimiShellElement;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    shellEl = createMockShellElement();
    document.body.appendChild(shellEl);
    mocks.getNimiShell.mockReturnValue(shellEl);
    mocks.waitForNimiShell.mockResolvedValue(shellEl);
  });

  afterEach(() => {
    shellEl.remove();
  });

  it('boots passively in guest-preview with zero requireNimiRuntime calls and zero model-pill chrome until drawer opens', () => {
    const { container } = render(<App />);

    // Renders Morning, Afternoon, Evening, Bedtime groups and Iron low-stock refill alert immediately
    expect(screen.getByTestId('schedule-group-morning')).toBeInTheDocument();
    expect(screen.getByTestId('schedule-group-afternoon')).toBeInTheDocument();
    expect(screen.getByTestId('schedule-group-evening')).toBeInTheDocument();
    expect(screen.getByTestId('schedule-group-bedtime')).toBeInTheDocument();
    expect(screen.getByTestId('low-stock-alert-banner')).toHaveTextContent('Iron');
    expect(screen.getByTestId('today-adherence-percent')).toHaveTextContent('20%');

    // Passive startup contract
    expect(mocks.requireNimiRuntime).not.toHaveBeenCalled();
    expect(container.querySelector('nimi-model-pill')).toBeNull();

    // 1-click Taken on Omega-3 updates adherence ring (20% -> 40%) and auto-decrements stock (64 -> 62)
    fireEvent.click(screen.getByTestId('dose-taken-med_omega3-0800'));
    expect(screen.getByTestId('today-adherence-percent')).toHaveTextContent('40%');
    expect(screen.getByTestId('dose-stock-med_omega3-0800')).toHaveTextContent('62 softgels left');
  });

  it('parses a prescription label locally, preserves all state on transient disconnect, and adds medication in 1 click', async () => {
    const parsedJsonReply = [
      '```json',
      JSON.stringify({
        name: 'Vitamin B12 (Methylcobalamin)',
        dosage: '1000 mcg',
        doseQuantity: 1,
        unit: 'tablet',
        scheduleKind: 'daily',
        times: ['08:30'],
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        stockCount: 30,
        refillThreshold: 7,
        instructions: 'Take 1 tablet once daily in the morning with water.',
        tags: ['Vitamins'],
      }),
      '```',
      'Always verify parsed fields against your pharmacy bottle.',
    ].join('\n');

    mocks.requireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        viewKey: 'v1',
        signal: new AbortController().signal,
        features: {} as never,
        client: {
          aiConfig: localAIConfig,
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: vi.fn().mockResolvedValue(undefined),
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'delta',
                    sequence: '1',
                    traceId: 't-parse',
                    itemIndex: 0,
                    text: parsedJsonReply,
                  };
                  yield {
                    type: 'completed',
                    sequence: '2',
                    traceId: 't-parse',
                    finishReason: 'stop',
                  };
                },
              }),
            },
          },
        } as never,
      },
    });

    const { container } = render(<App />);

    // Check in Cetirizine locally before opening AI drawer
    fireEvent.click(screen.getByTestId('dose-taken-med_cetirizine-1830'));
    expect(screen.getByTestId('today-adherence-percent')).toHaveTextContent('40%');

    // Open Visit Prep drawer -> <nimi-model-pill slot-id="pharmacist"> mounts inside drawer ONLY
    fireEvent.click(screen.getByTestId('nimi-medtimer-ai-btn'));
    expect(screen.getByTestId('nimi-medtimer-ai-drawer')).toBeInTheDocument();
    const pill = container.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe(SLOT_PHARMACIST);

    // Switch to Parse Label mode, load sample label, and run
    fireEvent.click(screen.getByTestId('nimi-medtimer-mode-parse-label'));
    fireEvent.click(screen.getByTestId('nimi-medtimer-sample-label-btn'));
    fireEvent.click(screen.getByTestId('nimi-medtimer-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('nimi-medtimer-parsed-card')).toHaveTextContent(
        'Vitamin B12 (Methylcobalamin)',
      );
    });

    // Simulate transient disconnect (nimi:scope-change with scope: null, retained: true)
    const onAbort = vi.fn();
    const detach = attachPassiveNimiLifecycle({ onAbortInFlightWork: onAbort });
    shellEl.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: {
          scope: null,
          viewKey: 'v1',
          retained: true,
          reason: 'transient-disconnect',
        },
      }),
    );

    // Must abort active stream signal ONLY — NEVER wipe local medications, check-in logs, or parsed draft!
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('nimi-medtimer-parsed-card')).toHaveTextContent(
      'Vitamin B12 (Methylcobalamin)',
    );
    expect(screen.getByTestId('today-adherence-percent')).toHaveTextContent('40%');
    detach();

    // 1-click Add Medication from parsed label draft
    fireEvent.click(screen.getByTestId('nimi-medtimer-add-parsed-btn'));
    expect(screen.getByText(/Added Vitamin B12 \(Methylcobalamin\) locally/)).toBeInTheDocument();

    // Open Cabinet and verify new medication is listed and persisted to localStorage
    fireEvent.click(screen.getByText('Open Cabinet'));
    await waitFor(() => {
      expect(screen.getByText('Vitamin B12 (Methylcobalamin)')).toBeInTheDocument();
    });

    const persisted = loadStateFromStorage();
    expect(
      persisted.medications.some((m) => m.name === 'Vitamin B12 (Methylcobalamin)'),
    ).toBe(true);
    expect(
      persisted.logs.some(
        (l) => l.medicationId === 'med_cetirizine' && l.status === 'taken',
      ),
    ).toBe(true);
  });
});
