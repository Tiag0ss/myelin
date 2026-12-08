import {
  addDaysIso,
  daysBetween,
  parseIsoDateOnly,
  type AddonGanttItem,
} from './boardTypes';

export type AddonGanttScale = 'day' | 'week' | 'month' | 'custom';

export type AddonGanttDayColumn = {
  iso: string;
  dayOfMonth: number;
  weekdayShort: string;
  monthShort: string;
  year: number;
  monthIndex: number;
  isWeekend: boolean;
  isMonthStart: boolean;
  isToday: boolean;
};

export type AddonGanttMonthGroup = {
  label: string;
  year: number;
  monthIndex: number;
  count: number;
};

export type AddonGanttFlatRow = {
  item: AddonGanttItem;
  level: number;
  hasChildren: boolean;
  expanded: boolean;
};

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Planning-aligned day widths (px). For `custom`, pass the visible day count. */
export function addonGanttDayWidthPx(
  scale: AddonGanttScale | string | undefined,
  customDays?: number
): number {
  if (scale === 'custom') {
    const n = customDays ?? 30;
    if (n <= 21) return 40;
    if (n <= 60) return 32;
    return 20;
  }
  if (scale === 'month') return 20;
  if (scale === 'day') return 40;
  return 32;
}

/** Visible day count for a preset scale (Planning-ish spans). */
export function addonGanttVisibleDays(scale: AddonGanttScale | string | undefined): number {
  if (scale === 'month') return 90;
  if (scale === 'day') return 14;
  if (scale === 'custom') return 30;
  return 30;
}

/** Navigation step when clicking prev/next. */
export function addonGanttNavStepDays(
  scale: AddonGanttScale | string | undefined,
  customDays?: number
): number {
  if (scale === 'custom') return Math.max(1, customDays ?? 7);
  if (scale === 'month') return 30;
  if (scale === 'day') return 7;
  return 7;
}

/** Sticky label column width used by Planning (`w-48`). */
export const ADDON_GANTT_LABEL_WIDTH_PX = 192;

export function todayIsoLocal(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type AddonGanttScaleOption = 'day' | 'week' | 'month' | 'custom';

export function normalizeAddonGanttScale(
  scale: string | undefined,
  allowed?: AddonGanttScaleOption[]
): AddonGanttScale {
  const modes =
    allowed && allowed.length
      ? allowed
      : (['day', 'week', 'month', 'custom'] as AddonGanttScaleOption[]);
  if (scale === 'day' || scale === 'week' || scale === 'month' || scale === 'custom') {
    if ((modes as readonly string[]).includes(scale)) return scale;
  }
  return (modes[0] as AddonGanttScale) || 'week';
}

/** Inclusive day count between two ISO dates (min 1). */
export function addonGanttCustomDayCount(startIso: string, endIso: string): number {
  const a = parseIsoDateOnly(startIso);
  const b = parseIsoDateOnly(endIso);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

/**
 * Clip a bar into the visible window [0, visibleDays).
 * Returns null when fully outside.
 */
export function clipAddonGanttBar(
  offsetDays: number,
  spanDays: number,
  visibleDays: number
): { leftDays: number; widthDays: number; clippedStart: boolean; clippedEnd: boolean } | null {
  const start = offsetDays;
  const end = offsetDays + spanDays;
  const left = Math.max(0, start);
  const right = Math.min(visibleDays, end);
  if (right <= left) return null;
  return {
    leftDays: left,
    widthDays: right - left,
    clippedStart: start < 0,
    clippedEnd: end > visibleDays,
  };
}

/**
 * Initial range from items (or today). Navigation then shifts `start` while keeping
 * `days` from the active scale via `addonGanttVisibleDays`.
 */
export function resolveAddonGanttRange(
  items: Array<{ start: string; end: string }>,
  scale: AddonGanttScale | string | undefined,
  todayIso = todayIsoLocal()
): { start: string; days: number } {
  const days = addonGanttVisibleDays(scale);
  let min = Infinity;
  for (const it of items) {
    const a = parseIsoDateOnly(it.start);
    if (!Number.isNaN(a)) min = Math.min(min, a);
  }
  if (!Number.isFinite(min)) {
    const back = scale === 'month' ? 14 : scale === 'day' ? 3 : 7;
    return { start: addDaysIso(todayIso, -back), days };
  }
  const pad = scale === 'month' ? 7 : scale === 'day' ? 2 : 3;
  const startMs = min - pad * 86400000;
  const startDate = new Date(startMs);
  const start = `${startDate.getUTCFullYear()}-${String(startDate.getUTCMonth() + 1).padStart(2, '0')}-${String(startDate.getUTCDate()).padStart(2, '0')}`;
  return { start, days };
}

export function shiftAddonGanttRange(
  startIso: string,
  days: number,
  deltaDays: number
): { start: string; days: number } {
  return { start: addDaysIso(startIso, deltaDays), days };
}

export function buildAddonGanttDayColumns(
  startIso: string,
  dayCount: number,
  todayIso = todayIsoLocal()
): AddonGanttDayColumn[] {
  const days = Math.max(0, Math.floor(dayCount));
  const out: AddonGanttDayColumn[] = [];
  for (let i = 0; i < days; i++) {
    const iso = addDaysIso(startIso, i);
    const ms = parseIsoDateOnly(iso);
    if (Number.isNaN(ms)) continue;
    const d = new Date(ms);
    const day = d.getUTCDay();
    const monthIndex = d.getUTCMonth();
    const dayOfMonth = d.getUTCDate();
    out.push({
      iso,
      dayOfMonth,
      weekdayShort: WEEKDAY_SHORT[day],
      monthShort: MONTH_SHORT[monthIndex],
      year: d.getUTCFullYear(),
      monthIndex,
      isWeekend: day === 0 || day === 6,
      isMonthStart: dayOfMonth === 1,
      isToday: iso === todayIso,
    });
  }
  return out;
}

export function groupAddonGanttMonths(columns: AddonGanttDayColumn[]): AddonGanttMonthGroup[] {
  const groups: AddonGanttMonthGroup[] = [];
  for (const col of columns) {
    const last = groups[groups.length - 1];
    if (last && last.year === col.year && last.monthIndex === col.monthIndex) {
      last.count += 1;
    } else {
      groups.push({
        label: `${MONTH_SHORT[col.monthIndex]} ${col.year}`,
        year: col.year,
        monthIndex: col.monthIndex,
        count: 1,
      });
    }
  }
  return groups;
}

export function addonGanttBarOffset(
  rangeStartIso: string,
  itemStartIso: string,
  itemEndIso: string
): { offsetDays: number; spanDays: number } {
  const offsetDays = daysBetween(rangeStartIso, itemStartIso);
  const spanDays = Math.max(1, daysBetween(itemStartIso, itemEndIso) + 1);
  return { offsetDays, spanDays };
}

export function groupAddonGanttItems(items: AddonGanttItem[]): Array<{
  group: string | null;
  items: AddonGanttItem[];
}> {
  const order: string[] = [];
  const map = new Map<string, AddonGanttItem[]>();
  const ungrouped: AddonGanttItem[] = [];
  for (const item of items) {
    const g = item.group != null && String(item.group).trim() ? String(item.group) : '';
    if (!g) {
      ungrouped.push(item);
      continue;
    }
    if (!map.has(g)) {
      map.set(g, []);
      order.push(g);
    }
    map.get(g)!.push(item);
  }
  const rows: Array<{ group: string | null; items: AddonGanttItem[] }> = order.map((g) => ({
    group: g,
    items: map.get(g) || [],
  }));
  if (ungrouped.length) rows.push({ group: null, items: ungrouped });
  return rows;
}

/** Default expanded set from item.expanded (missing → true when has children). */
export function initialExpandedIds(items: AddonGanttItem[]): Set<string> {
  const childCounts = new Map<string, number>();
  for (const it of items) {
    const p = it.parentId != null && String(it.parentId) ? String(it.parentId) : '';
    if (!p) continue;
    childCounts.set(p, (childCounts.get(p) || 0) + 1);
  }
  const open = new Set<string>();
  for (const it of items) {
    if (!childCounts.has(it.id)) continue;
    if (it.expanded === false) continue;
    open.add(it.id);
  }
  return open;
}

/**
 * Depth-first flatten respecting parentId + expanded set.
 * Orphans (unknown parent) render as roots. Cycles are skipped.
 */
export function flattenAddonGanttTree(
  items: AddonGanttItem[],
  expandedIds: Set<string>
): AddonGanttFlatRow[] {
  const byParent = new Map<string | null, AddonGanttItem[]>();
  const ids = new Set(items.map((i) => i.id));
  for (const item of items) {
    const raw = item.parentId != null && String(item.parentId) ? String(item.parentId) : null;
    const parent = raw && ids.has(raw) ? raw : null;
    const list = byParent.get(parent) || [];
    list.push(item);
    byParent.set(parent, list);
  }
  const out: AddonGanttFlatRow[] = [];
  const visiting = new Set<string>();

  const walk = (parent: string | null, level: number) => {
    const kids = byParent.get(parent) || [];
    for (const item of kids) {
      if (visiting.has(item.id)) continue;
      visiting.add(item.id);
      const children = byParent.get(item.id) || [];
      const hasChildren = children.length > 0;
      const expanded = hasChildren && expandedIds.has(item.id);
      out.push({ item, level, hasChildren, expanded });
      if (expanded) walk(item.id, level + 1);
      visiting.delete(item.id);
    }
  };

  walk(null, 0);
  return out;
}

export function formatAddonGanttRangeLabel(startIso: string, days: number): string {
  const endIso = addDaysIso(startIso, Math.max(0, days - 1));
  return `${startIso} → ${endIso}`;
}
