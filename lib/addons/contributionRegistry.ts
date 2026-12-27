import type { KnownContributionRegion, KnownContributionTarget, KnownContributionType } from './constants';

export type AddonContext = {
  userId?: number | null;
  isAdmin?: boolean;
  isCustomerUser?: boolean;
  activeOrganizationId?: number | null;
  locale?: string;
  task?: Record<string, unknown> | null;
  addonFieldValues?: Record<string, unknown>;
  [key: string]: unknown;
};

export type ContributionDef = {
  id: string;
  addonKey: string;
  target: KnownContributionTarget | string;
  region: KnownContributionRegion | string;
  type: KnownContributionType | string;
  order?: number;
  label?: string;
  /** Static / rich content for help, heading, markdown, badge, json default. */
  content?: string;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  /** `type: 'tsui'` — allowlisted TSUI export name, e.g. `SearchableSelect`. */
  component?: string;
  /** Props forwarded to the TSUI component. Functions are allowed from addon JS. */
  props?: Record<string, unknown>;
  /** Nested TSUI nodes or text for `type: 'tsui'`. */
  children?: unknown;
  tabId?: string;
  /** For type: 'link' (and optional button navigation). */
  href?: string;
  /** button: primary | secondary | danger */
  variant?: 'primary' | 'secondary' | 'danger';
  /** file input accept attribute, e.g. image/*,.pdf */
  accept?: string;
  /** file / multiselect */
  multiple?: boolean;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  /** kanban / table columns */
  columns?: Array<{ id: string; label: string; width?: number | string }>;
  /** kanban / gantt / list items, or table rows via `rows` */
  items?: unknown[];
  rows?: unknown[];
  /** gantt scale (day | week | month | custom) */
  scale?: 'day' | 'week' | 'month' | 'custom';
  /** Available gantt view modes in the chrome dropdown (default includes custom). */
  scales?: Array<'day' | 'week' | 'month' | 'custom'>;
  /** Optional initial custom range end (ISO date). Used when scale is `custom`. */
  rangeEnd?: string;
  /** Optional initial range start (ISO date). */
  rangeStart?: string;
  /** When false, hide built-in nav / scale / maximize chrome (default true). */
  showToolbar?: boolean;
  /**
   * Gantt/Kanban toolbar actions (addon options zone). Distinct from select `options`.
   * Click → `onToolbarAction(ctx, { actionId })`.
   */
  toolbarActions?: Array<{
    id: string;
    label: string;
    variant?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
  }>;
  /**
   * Kanban filter bar (customizable). Host applies built-in matching when `field` is set;
   * always emits `onFilterChange` / `kanban:filterChange` so addons can react.
   */
  filters?: Array<{
    id: string;
    label: string;
    type: 'select' | 'multiselect' | 'search' | 'toggle';
    options?: Array<{ value: string; label: string }>;
    placeholder?: string;
    field?: string;
    value?: string | string[] | boolean | null;
  }>;
  /** Show column visibility picker (project-Kanban “Statuses” control). Default true. */
  showColumnPicker?: boolean;
  /**
   * Table only: participate in the host GlobalGridEnhancer (column show/hide, order, resize, sort prefs).
   * Default true. Set false to opt out (`data-grid-enhancer-ignore`).
   */
  gridEnhancer?: boolean;
  /**
   * Table/list per-row actions (text and/or Lucide icon).
   * Click → `onRowAction(ctx, { actionId, rowId|itemId, … })`.
   * Rows/items may override with their own `actions` array.
   */
  rowActions?: Array<{
    id: string;
    label: string;
    icon?: string;
    variant?: 'primary' | 'secondary' | 'danger';
    display?: 'icon' | 'text' | 'both';
    disabled?: boolean;
  }>;
  /** chart data */
  chart?: {
    kind?: 'bar' | 'line' | 'donut';
    labels: string[];
    series: Array<{ name: string; values: number[]; color?: string }>;
  };
  /** Chart: allowlisted kinds for the kind picker. Default bar|line|donut. */
  chartKinds?: Array<'bar' | 'line' | 'donut'>;
  /** Chart: show Bar / Line / Donut switcher. Default true when more than one kind. */
  showKindPicker?: boolean;
  when?: (ctx: AddonContext) => boolean;
  onClick?: (ctx: AddonContext, value?: unknown) => void | Promise<void>;
  onChange?: (ctx: AddonContext, value: unknown) => void | Promise<void>;
  onSubmit?: (ctx: AddonContext, value: unknown) => void | Promise<void>;
  onItemClick?: (ctx: AddonContext, payload: unknown) => void | Promise<void>;
  onItemMove?: (ctx: AddonContext, payload: unknown) => void | Promise<void>;
  onItemResize?: (ctx: AddonContext, payload: unknown) => void | Promise<void>;
  onToolbarAction?: (ctx: AddonContext, payload: { actionId: string }) => void | Promise<void>;
  onFilterChange?: (
    ctx: AddonContext,
    payload: {
      filterId: string;
      value: unknown;
      filters: Record<string, unknown>;
    }
  ) => void | Promise<void>;
  onColumnVisibilityChange?: (
    ctx: AddonContext,
    payload: { hiddenColumnIds: string[]; visibleColumnIds: string[] }
  ) => void | Promise<void>;
  onRowAction?: (
    ctx: AddonContext,
    payload: {
      actionId: string;
      rowId?: string;
      itemId?: string;
      row?: unknown;
      item?: unknown;
    }
  ) => void | Promise<void>;
  onKindChange?: (
    ctx: AddonContext,
    payload: { kind: 'bar' | 'line' | 'donut' }
  ) => void | Promise<void>;
  onScaleChange?: (
    ctx: AddonContext,
    payload: { scale: 'day' | 'week' | 'month' | 'custom' }
  ) => void | Promise<void>;
  onRangeChange?: (
    ctx: AddonContext,
    payload: {
      start: string;
      end: string;
      days: number;
      scale: 'day' | 'week' | 'month' | 'custom';
    }
  ) => void | Promise<void>;
  /** Freeform toolbar slot (gantt options zone) — same contract as panel `render`. */
  renderToolbar?: (el: HTMLElement, ctx: AddonContext) => void | (() => void);
  render?: (el: HTMLElement, ctx: AddonContext) => void | (() => void);
};

export type ContributionController = {
  destroy: () => void;
  update: (partial: Partial<ContributionDef>) => void;
  setItems: (items: unknown[]) => void;
  setColumns: (columns: ContributionDef['columns']) => void;
  setRows: (rows: unknown[]) => void;
  setSeries: (chart: ContributionDef['chart']) => void;
};

export type PageDef = {
  addonKey: string;
  path: string;
  title: string;
  render: (el: HTMLElement, ctx: AddonContext) => void | (() => void);
};

export type MenuDef = {
  id: string;
  addonKey: string;
  label: string;
  href: string;
  /**
   * Sidebar section key: delivery | work | service | management | reporting | portal | extensions.
   * Default / unknown → Extensions.
   */
  section?: string;
  /** Insert immediately after this built-in sidebar href (e.g. `/products`). */
  after?: string;
  order?: number;
  icon?: string;
  when?: (ctx: AddonContext) => boolean;
};

const contributions = new Map<string, ContributionDef>();
const pages = new Map<string, PageDef>();
const menus = new Map<string, MenuDef>();
const listeners = new Set<() => void>();
/** Shared field values from contribution hosts (survives across regions for save events). */
const sharedFieldValues: Record<string, unknown> = {};

export function setAddonFieldValue(id: string, value: unknown): void {
  sharedFieldValues[id] = value;
}

export function getAddonFieldValues(): Record<string, unknown> {
  return { ...sharedFieldValues };
}

export function clearAddonFieldValues(): void {
  for (const key of Object.keys(sharedFieldValues)) delete sharedFieldValues[key];
}

function notify(): void {
  for (const l of Array.from(listeners)) {
    try {
      l();
    } catch {
      // ignore
    }
  }
}

export function subscribeRegistry(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Subscribe and immediately notify so hosts that mount between a contribution
 * write and the effect pass still pick up the current registry.
 */
export function subscribeRegistryAndCatchUp(listener: () => void): () => void {
  const unsubscribe = subscribeRegistry(listener);
  listener();
  return unsubscribe;
}

export function getContribution(id: string): ContributionDef | undefined {
  return contributions.get(id);
}

export function patchContribution(id: string, partial: Partial<ContributionDef>): void {
  const existing = contributions.get(id);
  if (!existing) return;
  contributions.set(id, { ...existing, ...partial, id: existing.id, addonKey: existing.addonKey });
  notify();
}

export function contribute(def: ContributionDef): ContributionController {
  contributions.set(def.id, def);
  notify();
  const destroy = () => {
    contributions.delete(def.id);
    notify();
  };
  return {
    destroy,
    update: (partial) => patchContribution(def.id, partial),
    setItems: (items) => patchContribution(def.id, { items }),
    setColumns: (columns) => patchContribution(def.id, { columns }),
    setRows: (rows) => patchContribution(def.id, { rows }),
    setSeries: (chart) => patchContribution(def.id, { chart }),
  };
}

export function registerPage(def: PageDef): () => void {
  const key = `${def.addonKey}::${def.path}`;
  pages.set(key, def);
  notify();
  return () => {
    pages.delete(key);
    notify();
  };
}

export function registerMenu(def: MenuDef): () => void {
  menus.set(def.id, def);
  notify();
  return () => {
    menus.delete(def.id);
    notify();
  };
}

export function unloadAddonRegistrations(addonKey: string): void {
  for (const [id, c] of Array.from(contributions.entries())) {
    if (c.addonKey === addonKey) contributions.delete(id);
  }
  for (const [key, p] of Array.from(pages.entries())) {
    if (p.addonKey === addonKey) pages.delete(key);
  }
  for (const [id, m] of Array.from(menus.entries())) {
    if (m.addonKey === addonKey) menus.delete(id);
  }
  notify();
}

export function clearAllRegistrations(): void {
  contributions.clear();
  pages.clear();
  menus.clear();
  notify();
}

export function listContributions(target?: string, region?: string): ContributionDef[] {
  return Array.from(contributions.values())
    .filter((c) => (target ? c.target === target : true))
    .filter((c) => (region ? c.region === region : true))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function listMenus(): MenuDef[] {
  return Array.from(menus.values()).sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function getPage(addonKey: string, path: string): PageDef | null {
  return pages.get(`${addonKey}::${path}`) || pages.get(`${addonKey}::`) || null;
}

export function listPages(addonKey?: string): PageDef[] {
  return Array.from(pages.values()).filter((p) => (addonKey ? p.addonKey === addonKey : true));
}

/** Serializable snapshot for Addon Devtools (no functions). */
export function debugRegistrySnapshot(): {
  contributions: Array<{
    id: string;
    addonKey: string;
    target: string;
    region: string;
    type: string;
    order?: number;
    label?: string;
    tabId?: string;
  }>;
  menus: Array<{ id: string; addonKey: string; label: string; href: string; order?: number }>;
  pages: Array<{ addonKey: string; path: string; title: string }>;
} {
  return {
    contributions: Array.from(contributions.values()).map((c) => ({
      id: c.id,
      addonKey: c.addonKey,
      target: String(c.target),
      region: String(c.region),
      type: String(c.type),
      order: c.order,
      label: c.label,
      tabId: c.tabId,
    })),
    menus: Array.from(menus.values()).map((m) => ({
      id: m.id,
      addonKey: m.addonKey,
      label: m.label,
      href: m.href,
      order: m.order,
    })),
    pages: Array.from(pages.values()).map((p) => ({
      addonKey: p.addonKey,
      path: p.path,
      title: p.title,
    })),
  };
}
