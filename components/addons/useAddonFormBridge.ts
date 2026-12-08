'use client';

import { useEffect, useRef } from 'react';
import {
  emptyFormAdapter,
  registerFormBridgeAdapter,
  type FormBridgeAdapter,
  type FormSetResult,
} from '@/lib/addons/formBridge';
import { allowlistForTarget } from '@/lib/addons/formFieldAllowlists';

type FieldMap = Record<string, { get: () => unknown; set?: (v: unknown) => void }>;

/**
 * Register a form bridge adapter for an addon host target while the screen is mounted.
 * Pass `fields` for writable/readable mappings; omit for an empty chrome-only adapter.
 */
export function useAddonFormBridge(
  target: string,
  fields?: FieldMap,
  opts?: { canWrite?: (name: string) => boolean; enabled?: boolean }
): void {
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const canWriteRef = useRef(opts?.canWrite);
  canWriteRef.current = opts?.canWrite;
  const enabled = opts?.enabled !== false;

  useEffect(() => {
    if (!enabled || !target) return;
    const allow = allowlistForTarget(target);
    if (!fieldsRef.current || Object.keys(fieldsRef.current).length === 0) {
      return registerFormBridgeAdapter(emptyFormAdapter(target));
    }
    const adapter: FormBridgeAdapter = {
      target,
      canWrite: (name) => (canWriteRef.current ? canWriteRef.current(name) : true),
      getField: (name) => {
        const entry = fieldsRef.current?.[name];
        if (!entry) return undefined;
        return entry.get();
      },
      setField: (name, value): FormSetResult => {
        if (!allow.some((f) => f.name === name && f.writable)) {
          return { ok: false, reason: 'field_not_allowlisted' };
        }
        const entry = fieldsRef.current?.[name];
        if (!entry?.set) return { ok: false, reason: 'field_not_bound' };
        try {
          entry.set(value);
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            reason: error instanceof Error ? error.message : 'set_failed',
          };
        }
      },
    };
    return registerFormBridgeAdapter(adapter);
  }, [target, enabled]);
}
