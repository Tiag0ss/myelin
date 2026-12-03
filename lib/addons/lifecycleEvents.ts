/**
 * Addon save lifecycle event names + after-payload helpers.
 *
 * Preferred (client + where wired on server):
 * - `{entity}:beforeSave`
 * - `{entity}:afterSave` with `{ success: boolean, error?: string }`
 *
 * Compatibility:
 * - `{entity}:saved` — success only (same as afterSave with success:true)
 * - `task:saveFailed` — client failure alias for tasks
 */

import { emitEvent } from './eventBus';

export const ADDON_SAVE_ENTITIES = [
  'task',
  'ticket',
  'time-entry',
  'call-record',
  'customer',
  'project',
  'timer',
  'allocation',
  'expense',
  'memo',
  'user',
  'organization',
  'application',
  'product',
] as const;

export type AddonSaveEntity = (typeof ADDON_SAVE_ENTITIES)[number];

export type AddonAfterSavePayload = {
  success: boolean;
  /** Present when success is false */
  error?: string | null;
  created?: boolean;
  [key: string]: unknown;
};

export function addonBeforeSaveEvent(entity: AddonSaveEntity): string {
  return `${entity}:beforeSave`;
}

export function addonAfterSaveEvent(entity: AddonSaveEntity): string {
  return `${entity}:afterSave`;
}

/** Legacy success-only event name. */
export function addonSavedEvent(entity: AddonSaveEntity): string {
  return `${entity}:saved`;
}

export function buildAddonAfterSavePayload(
  success: boolean,
  base: Record<string, unknown> = {},
  error?: unknown
): AddonAfterSavePayload {
  if (success) {
    return { ...base, success: true, error: null };
  }
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : error != null
          ? String(error)
          : 'Save failed';
  return { ...base, success: false, error: message };
}

/**
 * Emit beforeSave, run `save`, then afterSave (+ saved on success).
 * Re-throws after emitting a failed afterSave so callers keep their error UI.
 */
export async function runAddonSaveLifecycle<T>(
  entity: AddonSaveEntity,
  beforePayload: Record<string, unknown>,
  save: () => Promise<T>,
  afterBase?: (result: T) => Record<string, unknown>
): Promise<T> {
  await emitEvent(addonBeforeSaveEvent(entity), beforePayload);
  try {
    const result = await save();
    const after = buildAddonAfterSavePayload(true, {
      ...beforePayload,
      ...(afterBase ? afterBase(result) : {}),
    });
    await emitEvent(addonAfterSaveEvent(entity), after);
    await emitEvent(addonSavedEvent(entity), after);
    return result;
  } catch (error) {
    const after = buildAddonAfterSavePayload(false, { ...beforePayload }, error);
    await emitEvent(addonAfterSaveEvent(entity), after);
    if (entity === 'task') {
      await emitEvent('task:saveFailed', { message: after.error });
    }
    throw error;
  }
}
