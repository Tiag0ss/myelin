import { getFocusedHostMount } from './hostFocus';
import { allowlistForTarget, type FormFieldMeta } from './formFieldAllowlists';

export type FormSetResult = { ok: true } | { ok: false; reason: string };

export type FormBridgeAdapter = {
  target: string;
  getField: (name: string) => unknown;
  setField: (name: string, value: unknown) => FormSetResult;
  /** Optional: host can block writes even when allowlisted (permissions). */
  canWrite?: (name: string) => boolean;
};

type FieldListener = (name: string, value: unknown) => void;

const adapters = new Map<string, FormBridgeAdapter>();
const listeners = new Set<{ filter: string; fn: FieldListener }>();

export function registerFormBridgeAdapter(adapter: FormBridgeAdapter): () => void {
  adapters.set(adapter.target, adapter);
  return () => {
    if (adapters.get(adapter.target) === adapter) {
      adapters.delete(adapter.target);
    }
  };
}

function resolveAdapter(targetHint?: string): FormBridgeAdapter | null {
  if (targetHint && adapters.has(targetHint)) return adapters.get(targetHint)!;
  const focused = getFocusedHostMount();
  if (focused?.target && adapters.has(focused.target)) {
    return adapters.get(focused.target)!;
  }
  // Prefer highest-priority detail/form adapters when no focus
  const preferred = Array.from(adapters.values()).sort((a, b) => {
    const score = (t: string) =>
      t.endsWith('.form') || t.includes('.edit') ? 3 : t.endsWith('.detail') ? 2 : 1;
    return score(b.target) - score(a.target);
  });
  return preferred[0] || null;
}

function metaFor(adapter: FormBridgeAdapter, name: string): FormFieldMeta | undefined {
  return allowlistForTarget(adapter.target).find((f) => f.name === name);
}

function notifyField(name: string, value: unknown): void {
  for (const l of Array.from(listeners)) {
    if (l.filter === '*' || l.filter === name) {
      try {
        l.fn(name, value);
      } catch {
        // ignore
      }
    }
  }
}

export const addonForm = {
  listFields: (targetHint?: string): FormFieldMeta[] => {
    const adapter = resolveAdapter(targetHint);
    if (!adapter) return [];
    return allowlistForTarget(adapter.target).map((f) => ({ ...f }));
  },
  getField: (name: string, targetHint?: string): unknown => {
    const adapter = resolveAdapter(targetHint);
    if (!adapter) return undefined;
    if (!metaFor(adapter, name)) return undefined;
    try {
      return adapter.getField(name);
    } catch {
      return undefined;
    }
  },
  setField: (name: string, value: unknown, targetHint?: string): FormSetResult => {
    const adapter = resolveAdapter(targetHint);
    if (!adapter) return { ok: false, reason: 'no_form_adapter' };
    const meta = metaFor(adapter, name);
    if (!meta) return { ok: false, reason: 'field_not_allowlisted' };
    if (!meta.writable) return { ok: false, reason: 'field_read_only' };
    if (adapter.canWrite && !adapter.canWrite(name)) {
      return { ok: false, reason: 'permission_denied' };
    }
    const result = adapter.setField(name, value);
    if (result.ok) notifyField(name, value);
    return result;
  },
  subscribe: (nameOrAll: string, handler: FieldListener): (() => void) => {
    const entry = { filter: nameOrAll || '*', fn: handler };
    listeners.add(entry);
    return () => listeners.delete(entry);
  },
  /** Host screens call this when the user edits a bridged field. */
  notifyHostChange: (name: string, value: unknown): void => {
    notifyField(name, value);
  },
};

/** Empty adapter so listFields() is deterministic on chrome-only pages. */
export function emptyFormAdapter(target: string): FormBridgeAdapter {
  return {
    target,
    getField: () => undefined,
    setField: () => ({ ok: false, reason: 'no_writable_fields' }),
  };
}
