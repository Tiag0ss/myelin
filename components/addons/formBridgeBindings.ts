import { addonForm } from '@/lib/addons/formBridge';

export type FormBridgeFieldMap = Record<
  string,
  { get: () => unknown; set?: (v: unknown) => void }
>;

/** Bind a named allowlisted field with host-change notifications. */
export function bridgeField<T>(
  name: string,
  get: () => T,
  set: (value: T) => void
): FormBridgeFieldMap[string] {
  return {
    get,
    set: (v) => {
      set(v as T);
      addonForm.notifyHostChange(name, v);
    },
  };
}

/**
 * Map allowlist public names → keys on a form state object.
 * `cast` converts addon values before writing into state.
 */
export function bridgeStateFields<S extends object>(
  getState: () => S,
  setState: (updater: (prev: S) => S) => void,
  fields: Array<{
    name: string;
    key: keyof S;
    cast?: (value: unknown) => S[keyof S];
  }>
): FormBridgeFieldMap {
  const map: FormBridgeFieldMap = {};
  for (const f of fields) {
    map[f.name] = bridgeField(
      f.name,
      () => getState()[f.key] as unknown,
      (value) => {
        const next = f.cast ? f.cast(value) : (value as S[keyof S]);
        setState((prev) => ({ ...prev, [f.key]: next }));
      }
    );
  }
  return map;
}
