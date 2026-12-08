import type { AddonKanbanItem } from './boardTypes';

export type AddonKanbanFilterOption = { value: string; label: string };

export type AddonKanbanFilterDef = {
  id: string;
  label: string;
  /** select | multiselect | search | toggle */
  type: 'select' | 'multiselect' | 'search' | 'toggle';
  options?: AddonKanbanFilterOption[];
  placeholder?: string;
  /**
   * Item field to match (`title`, `subtitle`, `badge`, `columnId`, or a `meta.*` key).
   * For `search` with no field: matches title + subtitle + badge.
   * When omitted on select/multiselect/toggle, host still renders the control and fires
   * filter events so the addon can filter via `setItems`.
   */
  field?: string;
  /** Initial value */
  value?: string | string[] | boolean | null;
};

export type AddonKanbanFilterValues = Record<string, string | string[] | boolean | null | undefined>;

export function initialAddonKanbanFilterValues(
  filters: AddonKanbanFilterDef[] | undefined
): AddonKanbanFilterValues {
  const out: AddonKanbanFilterValues = {};
  for (const f of filters || []) {
    if (f.value !== undefined) {
      out[f.id] = f.value;
      continue;
    }
    if (f.type === 'multiselect') out[f.id] = [];
    else if (f.type === 'toggle') out[f.id] = false;
    else if (f.type === 'search') out[f.id] = '';
    else out[f.id] = null;
  }
  return out;
}

function readItemField(item: AddonKanbanItem, field: string): unknown {
  if (field.startsWith('meta.')) {
    const key = field.slice(5);
    return item.meta?.[key];
  }
  if (field === 'title') return item.title;
  if (field === 'subtitle') return item.subtitle;
  if (field === 'badge') return item.badge;
  if (field === 'columnId') return item.columnId;
  if (field === 'label') return item.label;
  if (field === 'color') return item.color;
  if (field === 'id') return item.id;
  return item.meta?.[field];
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (value == null || value === '') return [];
  return [String(value)];
}

/** True when the control has no effective filter (show all). */
export function isAddonKanbanFilterInactive(
  def: AddonKanbanFilterDef,
  value: unknown
): boolean {
  if (def.type === 'search') return !String(value ?? '').trim();
  if (def.type === 'toggle') return value !== true;
  if (def.type === 'multiselect') return asStringList(value).length === 0;
  return value == null || value === '';
}

export function itemMatchesAddonKanbanFilters(
  item: AddonKanbanItem,
  filters: AddonKanbanFilterDef[] | undefined,
  values: AddonKanbanFilterValues
): boolean {
  if (!filters || filters.length === 0) return true;
  for (const def of filters) {
    const value = values[def.id];
    if (isAddonKanbanFilterInactive(def, value)) continue;

    if (def.type === 'search') {
      const q = String(value ?? '')
        .trim()
        .toLowerCase();
      if (!q) continue;
      if (def.field) {
        const raw = readItemField(item, def.field);
        if (!String(raw ?? '')
          .toLowerCase()
          .includes(q)) {
          return false;
        }
      } else {
        const hay = [item.title, item.subtitle, item.badge, item.label]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      continue;
    }

    if (def.type === 'toggle') {
      if (value !== true) continue;
      if (!def.field) continue; // event-only; addon owns filtering
      const raw = readItemField(item, def.field);
      if (!raw) return false;
      continue;
    }

    if (!def.field) continue; // event-only select — addon filters via setItems

    const raw = readItemField(item, def.field);
    const rawList = asStringList(raw);
    if (def.type === 'multiselect') {
      const wanted = asStringList(value);
      if (wanted.length === 0) continue;
      if (!wanted.some((w) => rawList.includes(w))) return false;
      continue;
    }

    // select
    if (!rawList.includes(String(value))) return false;
  }
  return true;
}

export function filterAddonKanbanItems(
  items: AddonKanbanItem[],
  filters: AddonKanbanFilterDef[] | undefined,
  values: AddonKanbanFilterValues
): AddonKanbanItem[] {
  return items.filter((item) => itemMatchesAddonKanbanFilters(item, filters, values));
}
