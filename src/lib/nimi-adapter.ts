import {
  getNimiShell,
  isNimiConnectionRequiredResult,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
} from '@nimiplatform/sdk/app';
import type { PharmacistMode } from './types';

export const SLOT_PHARMACIST = 'pharmacist';

export interface StreamPharmacistOptions {
  mode: PharmacistMode;
  feature: string;
  messages: readonly NimiLocalAppTextMessage[];
  signal?: AbortSignal;
  onDelta: (chunk: string, fullText: string) => void;
}

export type StreamPharmacistResult =
  | { status: 'completed'; text: string }
  | { status: 'canceled'; text: string }
  | { status: 'connection-required' }
  | { status: 'failed'; message: string; text: string };

export async function streamPharmacistTurn(
  options: StreamPharmacistOptions,
): Promise<StreamPharmacistResult> {
  const runtime = await requireNimiRuntime({
    feature: options.feature,
    action: 'ai',
    slotId: SLOT_PHARMACIST,
    signal: options.signal,
  });

  if (isNimiConnectionRequiredResult(runtime)) {
    return { status: 'connection-required' };
  }

  const { scope } = runtime;
  const aborted = () => options.signal?.aborted || scope.signal.aborted;
  if (aborted()) return { status: 'canceled', text: '' };

  let fullText = '';
  let cancelStream: (() => void) | undefined;
  try {
    const { revision, effectiveSelections } = await scope.client.aiConfig.get({ slotId: SLOT_PHARMACIST });
    if (aborted()) return { status: 'canceled', text: '' };

    const selection = effectiveSelections.find((item) => item.capabilityContract === 'text.generate');
    const resource = selection?.resource;
    const unavailable = 'Choose a ready text model in Nimi Center.';
    if (
      !revision ||
      selection?.state !== 'ready' ||
      (resource?.oneofKind !== 'local' && resource?.oneofKind !== 'cloud')
    ) {
      return { status: 'failed', message: unavailable, text: '' };
    }
    if (resource.oneofKind === 'cloud') {
      const { provider, label } = resource.cloud.connector;
      const { modelId } = resource.cloud.target.target;
      const data = options.mode === 'parse-label'
        ? 'the prescription or supplement label text'
        : 'your medication list, doses, schedules, stock, instructions, 14-day adherence, recent skipped doses, notes and any question';
      const question = `Send ${data} to this cloud model?\n${provider} (${label}) · ${modelId}`;
      if (!window.confirm(question) || aborted()) return { status: 'canceled', text: '' };
    }

    const stream = await scope.client.ai.text.streamTurn({
      selection: { slotId: SLOT_PHARMACIST, expectedRevision: revision },
      ...(resource.oneofKind === 'local' && { routePolicy: 'local-only' as const }),
      messages: options.messages,
      temperature: 0.2,
      maxTokens: 1200,
    });
    cancelStream = () => {
      void stream.cancel().catch(() => {});
    };
    if (aborted()) {
      cancelStream();
      return { status: 'canceled', text: '' };
    }
    options.signal?.addEventListener('abort', cancelStream, { once: true });
    scope.signal.addEventListener('abort', cancelStream, { once: true });

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (aborted()) {
        return { status: 'canceled', text: fullText };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI generation failed'}${hint}`,
          text: fullText,
        };
      } else if (event.type === 'completed') {
        return { status: 'completed', text: fullText };
      }
    }

    return aborted()
      ? { status: 'canceled', text: fullText }
      : { status: 'completed', text: fullText };
  } catch (error) {
    if (aborted()) {
      return { status: 'canceled', text: fullText };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      text: fullText,
    };
  } finally {
    if (cancelStream) {
      options.signal?.removeEventListener('abort', cancelStream);
      scope.signal.removeEventListener('abort', cancelStream);
    }
  }
}

export interface MedTimerLifecycleCallbacks {
  /** Called on scope loss (including transient disconnect) ONLY to abort active AI streams. */
  onAbortInFlightWork: () => void;
}

/**
 * Passively attaches lifecycle listeners to the empty sibling `<nimi-shell>`.
 * NEVER calls `requireNimiRuntime` on mount and NEVER clears local medications,
 * adherence logs, or user drafts on transient `nimi:scope-change({ scope: null, retained: true })`.
 */
export function attachPassiveNimiLifecycle(
  callbacks: MedTimerLifecycleCallbacks,
): () => void {
  let disposed = false;
  let boundShell: NimiShellElement | null = null;

  const onScopeChange = (event: Event) => {
    const detail = (
      event as CustomEvent<{
        scope: unknown | null;
        retained?: boolean;
        reason?: string;
      }>
    ).detail;
    if (!detail || detail.scope === null) {
      callbacks.onAbortInFlightWork();
    }
  };

  const onDisconnected = () => {
    callbacks.onAbortInFlightWork();
  };

  const onRevoked = () => {
    callbacks.onAbortInFlightWork();
  };

  const bind = (shell: NimiShellElement) => {
    if (disposed || boundShell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
  };

  const existing = getNimiShell();
  if (existing) {
    bind(existing);
  } else {
    void waitForNimiShell({ timeoutMs: 8000 })
      .then((shell) => bind(shell))
      .catch(() => {
        // Standalone test or offline context without shell upgrade.
      });
  }

  return () => {
    disposed = true;
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
