#!/usr/bin/env node
/**
 * Generate catalog.json + types/myelin-addon.d.ts from lib/addons/constants.ts
 * (and related sources). Run from repo root or this package:
 *   node extras/ide-extensions/vscode-addon-sdk/scripts/generate-addon-sdk-catalog.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '../../..');

function extractStringArray(source, constName) {
  const re = new RegExp(
    `export const ${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`,
    'm'
  );
  const m = source.match(re);
  if (!m) throw new Error(`Could not find ${constName}`);
  const values = [];
  for (const sm of m[1].matchAll(/'([^']+)'/g)) values.push(sm[1]);
  return values;
}

function extractNumberConst(source, constName) {
  const re = new RegExp(`export const ${constName}\\s*=\\s*(\\d+)`, 'm');
  const m = source.match(re);
  if (!m) throw new Error(`Could not find ${constName}`);
  return Number(m[1]);
}

const TARGET_DOCS = {
  'task.detail': 'Task Detail modal — multi-region host',
  'ticket.detail': 'Ticket detail page — multi-region host',
  'project.detail': '/projects/[id]',
  'customer.detail': '/customers/[id]',
  'application.detail': '/applications/[id]',
  'product.detail': '/products/[id]',
  'organization.detail': '/organizations/[id]',
  'user.detail': '/users/[id]',
  'dashboard.page': '/dashboard (internal)',
  'projects.page': '/projects',
  'planning.page': '/planning',
  'timesheet.page': '/timesheet',
  'expenses.page': '/expenses',
  'call-records.page': '/call-records',
  'work-summary.page': '/work-summary',
  'tickets.page': '/tickets',
  'memos.page': '/memos',
  'customers.page': '/customers',
  'applications.page': '/applications',
  'products.page': '/products',
  'organizations.page': '/organizations',
  'users.page': '/users',
  'reporting.page': '/reporting',
  'web-reports.page': '/web-reports',
  'administration.page': '/administration',
  'profile.page': '/profile',
  'notifications.page': '/notifications',
  'approvals.page': '/approvals',
  'vacation-approvals.page': '/vacation-approvals (redirect)',
  'out-of-office-approvals.page': '/out-of-office-approvals (redirect)',
  'dev-support.page': '/dev-support',
  'docs.page': '/docs',
  'portal.dashboard': 'Customer portal dashboard',
  'reports.page': '/reports (legacy redirect)',
  'addons.host': '/addons/[addonKey]/…',
  'time-entry.form': 'Time entry create/edit modal',
  'call-record.form': 'Call record create/edit modal',
  'customer.form': 'Customer create/edit modal',
  'project.form': 'Project create modal (list)',
  'project.edit': 'Project edit modal (project page)',
  'timer.start': 'Start timer modal',
  'allocation.detail': 'Planning allocation header detail',
  'reporting.task': 'Reporting task detail modal',
  'expense.form': 'Expense create/edit modal',
  'memo.form': 'Memo create/edit modal',
  'ticket.form': 'Create ticket modal',
  'user.form': 'Admin create/edit user modal',
  'organization.form': 'Admin create/edit organization modal',
};

const REGION_DOCS = {
  header: 'Banner / help under page title',
  actions: 'Buttons near page actions',
  footer: 'Footer actions (Task/Ticket)',
  tabs: "Extra tab entries (type: 'tab')",
  'tab.body': 'Top of whichever tab is active',
  'details.afterTitle': 'Task Detail after title',
  'details.afterDescription': 'Task Detail after description',
  'details.beforeStatus': 'Before status/priority',
  'details.afterAssignees': 'After assignees',
  'details.afterEffort': 'After effort fields',
  'details.beforeCustomFields': 'Before custom fields',
  'details.end': 'End of Details form',
  sidebar: 'Ticket sidebar / legacy task end',
  fields: 'Legacy alias → after description',
};

const TYPE_DOCS = {
  button: 'Clickable button (variant: primary | secondary | danger)',
  link: 'Anchor / navigation link (href)',
  text: 'Single-line text field',
  textarea: 'Multi-line text field',
  number: 'Numeric input (min/max/step)',
  date: 'Date picker (YYYY-MM-DD)',
  datetime: 'Date + time picker (datetime-local)',
  select: 'Dropdown select',
  multiselect: 'Multi-select list (value: string[])',
  radio: 'Radio group (options)',
  checkbox: 'Checkbox field',
  file: 'File picker (accept, multiple)',
  json: 'JSON editor (parses on valid input)',
  help: 'Muted help / description text (content)',
  heading: 'Section heading (content/label)',
  divider: 'Horizontal rule separator',
  badge: 'Compact status badge (variant)',
  markdown: 'Safe markdown subset (content)',
  kanban: 'Custom-data kanban (filters, column picker, toolbar, move/click bus events)',
  gantt: 'Custom-data gantt (scales, tree, toolbar, move/resize/click bus events)',
  table: 'Tabular rows (rowActions, gridEnhancer, click/selection/action bus events)',
  list: 'Selectable list (rowActions, click/selection/action bus events)',
  chart: 'Bar / line / donut chart (kind picker + pointClick / kindChange)',
  emptyState: 'Empty placeholder with title, body, and CTA toolbarActions',
  metric: 'KPI / metric strip (items with label, value, trend)',
  tree: 'Hierarchical tree (parentId, expand/select events)',
  timeline: 'Activity timeline (items with at / title)',
  tab: 'Extra PageTabs entry (needs tabId)',
  panel: 'Custom HTML panel via render()',
};

const constantsSrc = fs.readFileSync(
  path.join(repoRoot, 'lib/addons/constants.ts'),
  'utf8'
);
const lifecycleSrc = fs.readFileSync(
  path.join(repoRoot, 'lib/addons/lifecycleEvents.ts'),
  'utf8'
);
const boardEventsSrc = fs.readFileSync(
  path.join(repoRoot, 'lib/addons/boardEvents.ts'),
  'utf8'
);

const hostApi = extractNumberConst(constantsSrc, 'HOST_API_VERSION');
const targets = extractStringArray(constantsSrc, 'KNOWN_CONTRIBUTION_TARGETS');
const regions = extractStringArray(constantsSrc, 'KNOWN_CONTRIBUTION_REGIONS');
const types = extractStringArray(constantsSrc, 'KNOWN_CONTRIBUTION_TYPES');
const saveEntities = extractStringArray(lifecycleSrc, 'ADDON_SAVE_ENTITIES');
const boardEvents = extractStringArray(boardEventsSrc, 'ADDON_BOARD_EVENTS');

function extractBoardEventDocs(source) {
  const docs = {};
  const block = source.match(
    /export const ADDON_BOARD_EVENT_DOCS[^=]*=\s*\{([\s\S]*?)\}\s*;/
  );
  if (!block) return docs;
  for (const m of block[1].matchAll(/'([^']+)':\s*'([^']*)'/g)) {
    docs[m[1]] = m[2];
  }
  return docs;
}

const boardEventDocs = extractBoardEventDocs(boardEventsSrc);

const SCREEN_EVENTS = [
  'task:opened',
  'task:closed',
  'task:tabChanged',
  'ticket:opened',
  'ticket:closed',
  'ticket:tabChanged',
  'planning:opened',
  'planning:closed',
  'reporting:opened',
  'reporting:closed',
  'task:saveFailed',
];

const clientEvents = [
  ...SCREEN_EVENTS,
  ...boardEvents,
  ...saveEntities.flatMap((e) => [
    `${e}:beforeSave`,
    `${e}:afterSave`,
    `${e}:saved`,
  ]),
];

const systemTablesDir = path.join(
  repoRoot,
  'server/database/structure/systemtables'
);
const coreTables = fs.existsSync(systemTablesDir)
  ? fs
      .readdirSync(systemTablesDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.replace(/\.json$/, ''))
      .sort()
  : [];

const catalog = {
  hostApi,
  generatedAt: new Date().toISOString(),
  maxZipBytes: 25 * 1024 * 1024,
  coreTables,
  targets: targets.map((id) => ({
    id,
    documentation: TARGET_DOCS[id] || id,
  })),
  regions: regions.map((id) => ({
    id,
    documentation: REGION_DOCS[id] || id,
  })),
  types: types.map((id) => ({
    id,
    documentation: TYPE_DOCS[id] || id,
  })),
  events: clientEvents.map((id) => ({
    id,
    documentation: boardEventDocs[id]
      ? boardEventDocs[id]
      : id.includes('beforeSave')
        ? 'Before entity save'
        : id.includes('afterSave')
          ? 'After entity save (always; check success)'
          : id.endsWith(':saved')
            ? 'Legacy success-only save event'
            : id.endsWith(':opened') ||
                id.endsWith(':closed') ||
                id.endsWith(':tabChanged')
              ? 'Screen lifecycle host event'
              : 'Client host event',
  })),
  saveEntities,
};

const dataDir = path.join(pkgRoot, 'data');
const typesDir = path.join(pkgRoot, 'types');
const schemasDir = path.join(pkgRoot, 'schemas');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(typesDir, { recursive: true });
fs.mkdirSync(schemasDir, { recursive: true });

fs.writeFileSync(
  path.join(dataDir, 'catalog.json'),
  JSON.stringify(catalog, null, 2) + '\n'
);

const union = (arr) => arr.map((s) => `'${s}'`).join(' | ');

const dts = `/**
 * Myelin Addon host typings for addon frontend/main.js (and related JS).
 * Generated by scripts/generate-addon-sdk-catalog.mjs — do not edit by hand.
 * @see docs/ADDONS.md
 */

export type KnownContributionTarget = ${union(targets)};

export type KnownContributionRegion =
  | ${union(regions)}
  | \`tab.\${string}\`;

export type KnownContributionType = ${union(types)};

export type AddonSaveEntity = ${union(saveEntities)};

export type AddonContext = {
  userId?: number | null;
  isAdmin?: boolean;
  isCustomerUser?: boolean;
  activeOrganizationId?: number | null;
  locale?: string;
  activeTab?: string;
  task?: Record<string, unknown> | null;
  ticket?: Record<string, unknown> | null;
  project?: Record<string, unknown> | null;
  customer?: Record<string, unknown> | null;
  addonFieldValues?: Record<string, unknown>;
  [key: string]: unknown;
};

/** Per-target context hints for contribute callbacks (best-effort). */
export type ContributionContextByTarget = {
  'task.detail': AddonContext & { task?: Record<string, unknown> | null; activeTab?: string };
  'ticket.detail': AddonContext & { ticket?: Record<string, unknown> | null; activeTab?: string };
  'project.detail': AddonContext & { project?: Record<string, unknown> | null; activeTab?: string };
  'customer.detail': AddonContext & { customer?: Record<string, unknown> | null };
  'projects.page': AddonContext;
  'tickets.page': AddonContext;
  'time-entry.form': AddonContext;
  'project.form': AddonContext;
  'customer.form': AddonContext;
  'ticket.form': AddonContext;
  [target: string]: AddonContext;
};

export type CtxForTarget<T extends string> = T extends keyof ContributionContextByTarget
  ? ContributionContextByTarget[T]
  : AddonContext;

export type KnownAddonEventName = ${union(clientEvents)} | string;

export type ContributionDef<T extends string = string> = {
  id: string;
  addonKey?: string;
  target: T | KnownContributionTarget | string;
  region: KnownContributionRegion | string;
  type: KnownContributionType | string;
  order?: number;
  label?: string;
  /** Static / rich content for help, heading, markdown, badge, json default. */
  content?: string;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  /** type: 'tsui' */
  component?: string;
  props?: Record<string, unknown>;
  children?: unknown;
  tabId?: string;
  href?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  accept?: string;
  multiple?: boolean;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  columns?: Array<{ id: string; label: string; width?: number | string }>;
  items?: unknown[];
  rows?: unknown[];
  scale?: 'day' | 'week' | 'month' | 'custom';
  scales?: Array<'day' | 'week' | 'month' | 'custom'>;
  rangeStart?: string;
  rangeEnd?: string;
  showToolbar?: boolean;
  toolbarActions?: Array<{
    id: string;
    label: string;
    variant?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
  }>;
  filters?: Array<{
    id: string;
    label: string;
    type: 'select' | 'multiselect' | 'search' | 'toggle';
    options?: Array<{ value: string; label: string }>;
    placeholder?: string;
    field?: string;
    value?: string | string[] | boolean | null;
  }>;
  showColumnPicker?: boolean;
  /** Table: GlobalGridEnhancer participation (default true). */
  gridEnhancer?: boolean;
  /** Table/list row actions (icon / text / both). */
  rowActions?: Array<{
    id: string;
    label: string;
    icon?: string;
    variant?: 'primary' | 'secondary' | 'danger';
    display?: 'icon' | 'text' | 'both';
    disabled?: boolean;
  }>;
  chart?: {
    kind?: 'bar' | 'line' | 'donut';
    labels: string[];
    series: Array<{ name: string; values: number[]; color?: string }>;
  };
  chartKinds?: Array<'bar' | 'line' | 'donut'>;
  showKindPicker?: boolean;
  when?: (ctx: CtxForTarget<T>) => boolean;
  onClick?: (ctx: CtxForTarget<T>, value?: unknown) => void | Promise<void>;
  onChange?: (ctx: CtxForTarget<T>, value: unknown) => void | Promise<void>;
  onSubmit?: (ctx: CtxForTarget<T>, value: unknown) => void | Promise<void>;
  onItemClick?: (ctx: CtxForTarget<T>, payload: unknown) => void | Promise<void>;
  onItemMove?: (ctx: CtxForTarget<T>, payload: unknown) => void | Promise<void>;
  onItemResize?: (ctx: CtxForTarget<T>, payload: unknown) => void | Promise<void>;
  onToolbarAction?: (ctx: CtxForTarget<T>, payload: { actionId: string }) => void | Promise<void>;
  onFilterChange?: (
    ctx: CtxForTarget<T>,
    payload: { filterId: string; value: unknown; filters: Record<string, unknown> }
  ) => void | Promise<void>;
  onColumnVisibilityChange?: (
    ctx: CtxForTarget<T>,
    payload: { hiddenColumnIds: string[]; visibleColumnIds: string[] }
  ) => void | Promise<void>;
  onRowAction?: (
    ctx: CtxForTarget<T>,
    payload: {
      actionId: string;
      rowId?: string;
      itemId?: string;
      row?: unknown;
      item?: unknown;
    }
  ) => void | Promise<void>;
  onKindChange?: (
    ctx: CtxForTarget<T>,
    payload: { kind: 'bar' | 'line' | 'donut' }
  ) => void | Promise<void>;
  onScaleChange?: (
    ctx: CtxForTarget<T>,
    payload: { scale: 'day' | 'week' | 'month' | 'custom' }
  ) => void | Promise<void>;
  onRangeChange?: (
    ctx: CtxForTarget<T>,
    payload: {
      start: string;
      end: string;
      days: number;
      scale: 'day' | 'week' | 'month' | 'custom';
    }
  ) => void | Promise<void>;
  renderToolbar?: (el: HTMLElement, ctx: CtxForTarget<T>) => void | (() => void);
  render?: (el: HTMLElement, ctx: CtxForTarget<T>) => void | (() => void);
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
  addonKey?: string;
  path: string;
  title: string;
  render: (el: HTMLElement, ctx: AddonContext) => void | (() => void);
};

export type MenuDef = {
  id: string;
  addonKey?: string;
  label: string;
  href: string;
  /** delivery | work | service | management | reporting | portal | extensions */
  section?: string;
  /** Insert after this built-in sidebar href (e.g. /products). */
  after?: string;
  order?: number;
  /** Lucide name from addon menu allowlist (e.g. Rocket, Flag, Package, Puzzle). */
  icon?: string;
  when?: (ctx: AddonContext) => boolean;
};

export type AddonApi = {
  get: (path: string, init?: RequestInit) => Promise<unknown>;
  post: (path: string, body?: unknown, init?: RequestInit) => Promise<unknown>;
  put: (path: string, body?: unknown, init?: RequestInit) => Promise<unknown>;
  patch: (path: string, body?: unknown, init?: RequestInit) => Promise<unknown>;
  delete: (path: string, init?: RequestInit) => Promise<unknown>;
  addonData: {
    list: (table: string, query?: Record<string, string | number | boolean | undefined>) => Promise<unknown>;
    get: (table: string, id: number | string) => Promise<unknown>;
    create: (table: string, body: Record<string, unknown>) => Promise<unknown>;
    update: (table: string, id: number | string, body: Record<string, unknown>) => Promise<unknown>;
    remove: (table: string, id: number | string) => Promise<unknown>;
  };
};

export type AddonUi = {
  toast: (opts: { type: 'success' | 'error' | 'info'; message: string; title?: string }) => void;
  confirm: (opts: { title: string; message: string }) => Promise<boolean>;
  button: (
    parent: HTMLElement,
    opts: {
      label: string;
      onClick?: () => void;
      className?: string;
      variant?: 'primary' | 'secondary' | 'danger';
    }
  ) => HTMLElement;
  textField: (
    parent: HTMLElement,
    opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }
  ) => { value: string; element: HTMLElement };
  numberField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: number | string;
      placeholder?: string;
      min?: number;
      max?: number;
      step?: number;
      onChange?: (v: number | null) => void;
    }
  ) => { value: string; element: HTMLElement };
  dateField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      includeTime?: boolean;
      onChange?: (v: string) => void;
    }
  ) => { value: string; element: HTMLElement };
  textarea: (
    parent: HTMLElement,
    opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }
  ) => { value: string; element: HTMLElement };
  select: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) => { value: string; element: HTMLElement };
  multiselect: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string[];
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string[]) => void;
    }
  ) => { value: string; values?: string[]; element: HTMLElement };
  radioGroup: (
    parent: HTMLElement,
    opts: {
      label?: string;
      name: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) => { value: string; element: HTMLElement };
  checkbox: (
    parent: HTMLElement,
    opts: { label: string; checked?: boolean; onChange?: (v: boolean) => void }
  ) => { value: string; checked?: boolean; element: HTMLElement };
  file: (
    parent: HTMLElement,
    opts: {
      label?: string;
      accept?: string;
      multiple?: boolean;
      onChange?: (files: File[]) => void;
    }
  ) => { value: string; element: HTMLElement };
  helpText: (parent: HTMLElement, text: string) => HTMLParagraphElement;
  heading: (parent: HTMLElement, text: string) => HTMLHeadingElement;
  divider: (parent: HTMLElement) => HTMLHRElement;
  badge: (
    parent: HTMLElement,
    opts: { label: string; variant?: 'primary' | 'secondary' | 'danger' }
  ) => HTMLElement;
  link: (
    parent: HTMLElement,
    opts: { label: string; href: string; onClick?: () => void }
  ) => HTMLAnchorElement;
  markdown: (parent: HTMLElement, source: string) => HTMLDivElement;
  jsonField: (
    parent: HTMLElement,
    opts: { label?: string; value?: unknown; onChange?: (v: unknown) => void }
  ) => { value: string; element: HTMLElement };
  tsuiComponents: () => string[];
  tsui: (
    parent: HTMLElement,
    spec: { component: string; props?: Record<string, unknown>; children?: unknown }
  ) => { element: HTMLElement; update: (partial: Record<string, unknown>) => void; destroy: () => void };
  modal: (opts: {
    title: string;
    render: (el: HTMLElement) => void | (() => void);
    size?: 'sm' | 'md' | 'lg' | 'xl';
  }) => { close: () => void };
  drawer: (opts: {
    title: string;
    render: (el: HTMLElement) => void | (() => void);
    size?: 'sm' | 'md' | 'lg' | 'xl';
  }) => { close: () => void };
  kanban: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  gantt: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  table: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  list: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  chart: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  emptyState: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  metric: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  tree: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  timeline: (parent: HTMLElement, opts: Record<string, unknown>) => ContributionController;
  tabs: (
    parent: HTMLElement,
    opts: {
      tabs: Array<{
        id: string;
        label: string;
        disabled?: boolean;
        render: (el: HTMLElement) => void | (() => void);
      }>;
      activeId?: string;
      onChange?: (id: string) => void;
    }
  ) => { getActive: () => string; setActive: (id: string) => void; destroy: () => void };
};

export type AddonFormApi = {
  listFields: (targetHint?: string) => Array<{ name: string; writable: boolean; description?: string }>;
  getField: (name: string, targetHint?: string) => unknown;
  setField: (name: string, value: unknown, targetHint?: string) => { ok: true } | { ok: false; reason: string };
  subscribe: (nameOrAll: string, handler: (name: string, value: unknown) => void) => () => void;
};

export type MyelinAddonHost = {
  hostApi: ${hostApi};
  register: (opts: { id: string; setup: () => void }) => void;
  on: (event: KnownAddonEventName, handler: (payload: unknown) => void | Promise<void>) => () => void;
  emit: (event: string, payload?: unknown) => void;
  contribute: <T extends string>(def: ContributionDef<T>) => ContributionController;
  registerPage: (def: PageDef) => () => void;
  registerMenu: (def: MenuDef) => () => void;
  getContext: () => AddonContext;
  api: AddonApi;
  ui: AddonUi;
  form: AddonFormApi;
  i18n: {
    locale: string;
    register: (maps: Record<string, Record<string, string>>) => () => void;
    t: (key: string, vars?: Record<string, string | number>) => string;
  };
  navigate: (path: string) => void;
  openTask: (taskId: number) => void;
  openTicket: (ticketId: number) => void;
  openProject: (projectId: number) => void;
};

declare global {
  interface Window {
    MyelinAddon?: MyelinAddonHost;
  }
  /** Global alias used in addon scripts loaded by the host. */
  // eslint-disable-next-line no-var
  var MyelinAddon: MyelinAddonHost;
}

export {};
`;

fs.writeFileSync(path.join(typesDir, 'myelin-addon.d.ts'), dts);

const schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'https://myelin.local/schemas/addon-manifest.schema.json',
  title: 'Myelin Addon manifest',
  type: 'object',
  required: ['id', 'name', 'version', 'hostApi'],
  additionalProperties: true,
  properties: {
    id: {
      type: 'string',
      minLength: 2,
      maxLength: 80,
      pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
      description: 'Lowercase slug addon id (e.g. sample-sdk)',
    },
    name: { type: 'string', minLength: 1, maxLength: 255 },
    version: {
      type: 'string',
      minLength: 1,
      maxLength: 64,
      description: 'Semver string',
    },
    description: { type: 'string', maxLength: 2000 },
    hostApi: {
      type: 'integer',
      const: hostApi,
      description: `Must be ${hostApi} (HOST_API_VERSION)`,
    },
    frontend: {
      type: 'object',
      properties: {
        entry: { type: 'string', minLength: 1, maxLength: 200, default: 'frontend/main.js' },
      },
      additionalProperties: false,
    },
    backend: {
      type: 'object',
      properties: {
        entry: { type: 'string', minLength: 1, maxLength: 200, default: 'backend/main.js' },
      },
      additionalProperties: false,
    },
    tables: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 120 },
    },
    contributions: {
      type: 'array',
      items: {
        type: 'object',
        required: ['target'],
        properties: {
          target: { type: 'string', enum: targets },
          region: { type: 'string' },
          type: { type: 'string', enum: types },
        },
        additionalProperties: true,
      },
    },
    pages: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title'],
        properties: {
          path: { type: 'string', maxLength: 120 },
          title: { type: 'string', minLength: 1, maxLength: 120 },
          menu: { type: 'boolean' },
        },
        additionalProperties: true,
      },
    },
    menus: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'label', 'href'],
        properties: {
          id: { type: 'string', minLength: 1, maxLength: 120 },
          label: { type: 'string', minLength: 1, maxLength: 120 },
          href: { type: 'string', minLength: 1, maxLength: 300 },
          section: { type: 'string', maxLength: 64 },
          order: { type: 'number' },
          icon: { type: 'string', maxLength: 64 },
        },
        additionalProperties: true,
      },
    },
    events: { type: 'array', items: { type: 'string' } },
    permissions: {
      type: 'array',
      maxItems: 50,
      items: {
        type: 'string',
        minLength: 1,
        maxLength: 200,
        description: '/api/... path prefix for MyelinAddon.api',
      },
    },
  },
};

fs.writeFileSync(
  path.join(schemasDir, 'addon-manifest.schema.json'),
  JSON.stringify(schema, null, 2) + '\n'
);

console.log(
  `Wrote catalog (${targets.length} targets, ${regions.length} regions, ${types.length} types, ${clientEvents.length} events) hostApi=${hostApi}`
);
