/** Shared shapes for addon kanban / gantt / table / list / chart objects. */

export type AddonBoardItemBase = {
  id: string;
  title?: string;
  label?: string;
  subtitle?: string;
  color?: string;
  badge?: string;
  meta?: Record<string, unknown>;
};

export type AddonKanbanColumn = {
  id: string;
  label: string;
  /** Optional column title color (project status ColorCode). */
  color?: string;
};
export type AddonKanbanItem = AddonBoardItemBase & {
  columnId: string;
  title: string;
  /**
   * Optional card extras (project-Kanban-like):
   * meta.assignee, meta.priority, meta.tags[], meta.hours, meta.dueDate
   */
};

export type AddonGanttItem = AddonBoardItemBase & {
  label: string;
  start: string;
  end: string;
  group?: string;
  /** Parent item id for multi-level rows (Planning-style tree). */
  parentId?: string | null;
  /** Initial expand state when this row has children (default true). */
  expanded?: boolean;
};

export type AddonTableColumn = { id: string; label: string; width?: number | string };

/** Per-row override of board `rowActions` (same shape). */
export type AddonBoardRowAction = {
  id: string;
  label: string;
  icon?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  display?: 'icon' | 'text' | 'both';
  disabled?: boolean;
};

export type AddonTableRow = {
  id: string;
  cells: Record<string, unknown>;
  color?: string;
  badge?: string;
  meta?: Record<string, unknown>;
  /** Optional row-specific actions (else board-level `rowActions`). */
  actions?: AddonBoardRowAction[];
};

export type AddonListItem = {
  id: string;
  title: string;
  subtitle?: string;
  color?: string;
  badge?: string;
  meta?: Record<string, unknown>;
  /** Optional item-specific actions (else board-level `rowActions`). */
  actions?: AddonBoardRowAction[];
};

export type AddonChartSeries = { name: string; values: number[]; color?: string };
export type AddonChartData = {
  kind?: 'bar' | 'line' | 'donut';
  labels: string[];
  series: AddonChartSeries[];
};

/** emptyState primary/secondary actions (also accept board toolbarActions). */
export type AddonEmptyStateAction = {
  id: string;
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
};

export type AddonMetricItem = {
  id: string;
  label: string;
  value: string | number;
  hint?: string;
  /** Optional trend affordance */
  trend?: 'up' | 'down' | 'flat';
  color?: string;
  meta?: Record<string, unknown>;
};

export type AddonTreeItem = {
  id: string;
  label: string;
  subtitle?: string;
  parentId?: string | null;
  /** Initial expand when this node has children (default true). */
  expanded?: boolean;
  color?: string;
  badge?: string;
  meta?: Record<string, unknown>;
};

export type AddonTimelineItem = {
  id: string;
  title: string;
  subtitle?: string;
  /** ISO date/time or display string */
  at: string;
  color?: string;
  badge?: string;
  meta?: Record<string, unknown>;
};

export type BoardChangeType = 'click' | 'move' | 'resize' | 'selection' | 'sort';

export type ContributionController = {
  destroy: () => void;
  update: (partial: Record<string, unknown>) => void;
  setItems: (items: unknown[]) => void;
  setColumns?: (columns: unknown[]) => void;
  setRows?: (rows: unknown[]) => void;
  setSeries?: (data: AddonChartData) => void;
};

export function moveKanbanItem(
  items: AddonKanbanItem[],
  itemId: string,
  toColumnId: string,
  order?: number
): AddonKanbanItem[] {
  const moving = items.find((i) => i.id === itemId);
  if (!moving) return items;
  const without = items.filter((i) => i.id !== itemId);
  const updated = { ...moving, columnId: toColumnId };
  const colItems = without.filter((i) => i.columnId === toColumnId);
  const others = without.filter((i) => i.columnId !== toColumnId);
  const idx =
    order == null || order < 0 || order > colItems.length ? colItems.length : order;
  colItems.splice(idx, 0, updated);
  return [...others, ...colItems];
}

export function resizeGanttItem(
  items: AddonGanttItem[],
  itemId: string,
  start: string,
  end: string
): AddonGanttItem[] {
  return items.map((i) => (i.id === itemId ? { ...i, start, end } : i));
}

/** Inclusive day span helpers for gantt layout (UTC date-only strings). */
export function parseIsoDateOnly(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function daysBetween(startIso: string, endIso: string): number {
  const a = parseIsoDateOnly(startIso);
  const b = parseIsoDateOnly(endIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function addDaysIso(startIso: string, days: number): string {
  const t = parseIsoDateOnly(startIso);
  if (Number.isNaN(t)) return startIso;
  const d = new Date(t + days * 86400000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
