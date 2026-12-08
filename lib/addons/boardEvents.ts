import { emitEvent } from './eventBus';
import type { AddonContext } from './contributionRegistry';

let getContextFn: (() => AddonContext) | null = null;

/** Called from host bootstrap to avoid circular imports. */
export function bindBoardEventContext(getter: () => AddonContext): void {
  getContextFn = getter;
}

export function emitBoardEvent(
  event: string,
  contributionId: string,
  payload: Record<string, unknown>,
  ctx?: AddonContext
): void {
  const base = getContextFn ? getContextFn() : {};
  void emitEvent(event, {
    contributionId,
    ...base,
    ...(ctx || {}),
    ...payload,
  });
}
