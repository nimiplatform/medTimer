import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Info,
  Loader2,
  Lock,
  PlusCircle,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { parsePrescriptionDraftFromAiText } from '@/lib/label-parser';
import { SLOT_PHARMACIST, streamPharmacistTurn } from '@/lib/nimi-adapter';
import {
  buildPharmacistMessages,
  formatScheduleContext,
  PHARMACIST_MODE_META,
  SAMPLE_PRESCRIPTION_LABEL,
} from '@/lib/nimi-prompts';
import { formatDosageLine, formatTime12h } from '@/lib/schedule';
import type {
  MedicationInput,
  MedTimerState,
  ParsedMedicationDraft,
  PharmacistMode,
} from '@/lib/types';

interface LocalVisitPrepDrawerProps {
  state: MedTimerState;
  todayDate: string;
  initialMode: PharmacistMode;
  abortGenerationToken: number;
  onClose: () => void;
  onSavePrepNote: (input: {
    title: string;
    mode: PharmacistMode;
    content: string;
  }) => void;
  onAddParsedMedication: (draft: MedicationInput) => void;
  onOpenCabinet: () => void;
}

export function LocalVisitPrepDrawer({
  state,
  todayDate,
  initialMode,
  abortGenerationToken,
  onClose,
  onSavePrepNote,
  onAddParsedMedication,
  onOpenCabinet,
}: LocalVisitPrepDrawerProps) {
  const [mode, setMode] = useState<PharmacistMode>(initialMode);
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showContextPreview, setShowContextPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [addedMedName, setAddedMedName] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // On transient disconnect (abortGenerationToken increments): ONLY abort any active stream.
  // NEVER clear the user's prompt, existing AI output draft, or local medication schedule!
  useEffect(() => {
    if (abortGenerationToken > 0 && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsStreaming(false);
    }
  }, [abortGenerationToken]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const contextPreview = useMemo(
    () => formatScheduleContext(state, todayDate),
    [state, todayDate],
  );

  const parsedLabelResult = useMemo(() => {
    if (mode !== 'parse-label' || !output.trim() || isStreaming) return null;
    return parsePrescriptionDraftFromAiText(output);
  }, [mode, output, isStreaming]);

  const parsedDraft: ParsedMedicationDraft | null =
    parsedLabelResult?.ok ? parsedLabelResult.draft : null;

  const meta = PHARMACIST_MODE_META[mode];

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleRun = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMessage(null);
    setSavedNotice(false);
    setAddedMedName(null);
    setOutput('');
    setIsStreaming(true);

    const messages = buildPharmacistMessages(mode, state, prompt, todayDate);

    try {
      const result = await streamPharmacistTurn({
        feature: meta.feature,
        messages,
        signal: controller.signal,
        onDelta: (_chunk, fullText) => {
          setOutput(fullText);
        },
      });

      if (result.status === 'connection-required') {
        // Nimi Center guides local model / PC setup quietly without duplicate toasts.
        return;
      }
      if (result.status === 'failed') {
        setErrorMessage(result.message);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  };

  const handleCopy = async () => {
    if (!output.trim()) return;
    try {
      await navigator.clipboard.writeText(
        `[Generated locally by medTimer on-device AI — informational only, confirm with your clinician]\n\n${output.trim()}`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  const handleSaveBrief = () => {
    if (!output.trim()) return;
    onSavePrepNote({
      title: meta.defaultNoteTitle,
      mode,
      content: output.trim(),
    });
    setSavedNotice(true);
  };

  const handleAddParsed = () => {
    if (!parsedDraft) return;
    onAddParsedMedication(parsedDraft);
    setAddedMedName(parsedDraft.name);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Local Visit Prep Assistant"
      data-testid="nimi-medtimer-ai-drawer"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[var(--mt-border)] bg-[var(--mt-surface)] shadow-2xl">
        {/* Drawer Header — `<nimi-model-pill slot-id="pharmacist" />` lives ONLY inside this drawer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mt-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--mt-primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold leading-tight">
                Local Visit Prep Assistant
              </h2>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[var(--mt-taken)]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Strictly on-device local model (local_only)</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <nimi-model-pill slot-id={SLOT_PHARMACIST} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Local Visit Prep Assistant"
              className="rounded-lg p-1.5 text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface-subtle)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--mt-border)] bg-[var(--mt-bg)] px-5 py-2.5">
          {(['visit-prep', 'spacing-check', 'parse-label'] as const).map((key) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                data-testid={`nimi-medtimer-mode-${key}`}
                onClick={() => {
                  setMode(key);
                  setErrorMessage(null);
                  setSavedNotice(false);
                  setAddedMedName(null);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[var(--mt-primary)] text-white'
                    : 'text-[var(--mt-text-muted)] hover:bg-[var(--mt-surface)] hover:text-[var(--mt-text)]'
                }`}
              >
                {PHARMACIST_MODE_META[key].title}
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Calm Permanent Medical Disclaimer + local_only Guarantee */}
          <div className="flex gap-2.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface-subtle)] p-3.5 text-xs leading-relaxed text-[var(--mt-text)]">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mt-primary)]"
              aria-hidden="true"
            />
            <div>
              <strong>Informational only — not medical advice or diagnosis.</strong>{' '}
              medTimer enforces <code className="font-mono">local_only: true</code> so your
              medications, dosing times, and adherence history run exclusively on a local
              model on your machine and never leave your device. Always confirm parsed
              labels and schedule adjustments with your doctor or pharmacist.
            </div>
          </div>

          {/* Context Preview for visit-prep / spacing-check */}
          {mode !== 'parse-label' && (
            <div className="rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)]">
              <button
                type="button"
                onClick={() => setShowContextPreview((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--mt-text-muted)] hover:text-[var(--mt-text)]"
              >
                <span>
                  Inspect local schedule &amp; adherence context ({state.medications.length}{' '}
                  medications)
                </span>
                {showContextPreview ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showContextPreview && (
                <pre className="max-h-44 overflow-y-auto border-t border-[var(--mt-border)] px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--mt-text-muted)]">
                  {contextPreview}
                </pre>
              )}
            </div>
          )}

          {/* Prompt / Label Text Input */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="nimi-medtimer-prompt"
                className="block text-xs font-semibold text-[var(--mt-text-muted)]"
              >
                {mode === 'parse-label'
                  ? 'Paste prescription or supplement bottle label text'
                  : `Optional notes or questions for ${meta.title}`}
              </label>

              {mode === 'parse-label' && (
                <button
                  type="button"
                  data-testid="nimi-medtimer-sample-label-btn"
                  onClick={() => setPrompt(SAMPLE_PRESCRIPTION_LABEL)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[var(--mt-primary)] hover:bg-[var(--mt-primary-soft)]"
                >
                  <FileText className="h-3 w-3" />
                  <span>Load sample label</span>
                </button>
              )}
            </div>

            <textarea
              id="nimi-medtimer-prompt"
              data-testid="nimi-medtimer-prompt"
              rows={mode === 'parse-label' ? 4 : 3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={meta.placeholder}
              className="w-full rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3 text-sm outline-none focus:border-[var(--mt-primary)]"
            />
          </div>

          {/* Static Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="nimi-medtimer-run-btn"
              disabled={isStreaming}
              onClick={handleRun}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--mt-primary-hover)] disabled:opacity-50"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{meta.actionLabel}</span>
            </button>

            <button
              type="button"
              data-testid="nimi-medtimer-cancel-btn"
              disabled={!isStreaming}
              onClick={handleStop}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mt-border)] px-3.5 py-2 text-sm font-medium text-[var(--mt-text)] transition hover:bg-[var(--mt-surface-subtle)] disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-[var(--mt-skipped)]/40 bg-[var(--mt-skipped-soft)] px-3.5 py-2.5 text-xs text-[var(--mt-skipped)]">
              {errorMessage}
            </div>
          )}

          {/* Parsed Medication Schedule Preview Card (Parse Label Mode) */}
          {mode === 'parse-label' && parsedDraft && (
            <div
              data-testid="nimi-medtimer-parsed-card"
              className="space-y-3 rounded-2xl border border-[var(--mt-taken)]/45 bg-[var(--mt-taken-soft)] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mt-taken)]">
                    Parsed Medication Schedule Draft
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold text-[var(--mt-text)]">
                    {parsedDraft.name}
                  </h3>
                  <p className="text-xs text-[var(--mt-text-muted)]">
                    {formatDosageLine(parsedDraft)} ·{' '}
                    {parsedDraft.times.map(formatTime12h).join(', ')} ({parsedDraft.scheduleKind})
                  </p>
                </div>
                <span className="rounded-lg bg-[var(--mt-surface)] px-2 py-1 text-xs font-semibold text-[var(--mt-text)]">
                  Stock: {parsedDraft.stockCount} {parsedDraft.unit}
                </span>
              </div>

              {parsedDraft.instructions && (
                <p className="text-xs text-[var(--mt-text)]">
                  <strong>Instructions:</strong> {parsedDraft.instructions}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-testid="nimi-medtimer-add-parsed-btn"
                  onClick={handleAddParsed}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-taken)] px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Add Medication</span>
                </button>

                {addedMedName && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--mt-taken)]">
                    <Check className="h-4 w-4" />
                    <span>Added {addedMedName} locally.</span>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenCabinet();
                        onClose();
                      }}
                      className="underline"
                    >
                      Open Cabinet
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'parse-label' && parsedLabelResult && !parsedLabelResult.ok && (
            <div className="rounded-xl border border-[var(--mt-warn)]/40 bg-[var(--mt-warn-soft)] px-3.5 py-2.5 text-xs text-[var(--mt-warn)]">
              {parsedLabelResult.error}
            </div>
          )}

          {/* Streaming / Completed Text Output */}
          {(output || isStreaming) && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mt-text-muted)]">
                  On-Device Assistant Output
                </span>
                {output.trim() && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--mt-border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--mt-surface-subtle)]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[var(--mt-taken)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
              </div>

              <pre
                data-testid="nimi-medtimer-output"
                className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--mt-border)] bg-[var(--mt-bg)] p-3.5 font-sans text-sm leading-relaxed"
              >
                {output || (isStreaming ? 'Processing locally on your device...' : '')}
              </pre>

              {mode !== 'parse-label' && output.trim() && !isStreaming && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-surface-subtle)] p-3">
                  <button
                    type="button"
                    data-testid="nimi-medtimer-save-brief-btn"
                    onClick={handleSaveBrief}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mt-taken)] px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                    <span>Save to Visit Prep Notes</span>
                  </button>

                  {savedNotice && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--mt-taken)]">
                      <Check className="h-4 w-4" />
                      <span>Saved to History &amp; Doctor Summary.</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
