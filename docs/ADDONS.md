# Addons SDK (developer guide)

System-wide packages that extend Myelin UI and (optionally) add `Addon_*` database tables.  
Admin-managed. Constrained host API — not free RCE / Express mounts / React federation.

| Related | Link |
|---------|------|
| Product summary | [FEATURES.md §28](FEATURES.md#28-addons-sdk) |
| Sample package | [`extras/addons/sample-sdk/`](../extras/addons/sample-sdk/) |
| Dev folders | [`extras/addons/README.md`](../extras/addons/README.md) |
| Manual test cases | [TESTING_SCENARIOS.md § Addons](../TESTING_SCENARIOS.md#addons-sdk) |

---

## Concepts

| Concept | Meaning |
|--------|---------|
| **Install** | ZIP uploaded (or package on disk). Stored under `data/addons/<id>/<version>/`. Does **not** run. |
| **Active** (`IsEnabled`) | Global gate: frontend script, UI contributions, menus, pages, table sync, backend script. |
| **Per-user access** (`AddonUserAccess`) | Admin-only. Default **on** for all users when Active. An override with `IsEnabled=0` hides the addon for that user (UI + data/assets). |
| **Selected version** (`ActiveVersionId`) | Which installed package version is used when Active is on. Selecting a version does **not** turn Active on. |
| **hostApi** | Manifest integer. Must be `2` (see `HOST_API_VERSION` in `lib/addons/constants.ts`). |
| **Contribution** | Declarative UI injected into a **target** (screen) + **region** (slot). |
| **Dev overlay** | Unpacked folder under `extras/addons/<id>/` (or `ADDONS_DEV_PATH`). When Active, overrides same-key installed ZIP. |

**Install ≠ Active.** Upload and “Use version” only store / select packages. The **Active** checkbox is the global gate that loads scripts and syncs tables. After Active is on, admins can still disable the addon for individual users (Administration → Addons → **Users**); missing override = enabled.

---

## Package layout

```text
manifest.json                 # required
frontend/main.js              # typical frontend entry
backend/main.js               # optional server hooks (VM)
tables/*.json                 # optional Addon_* schemas (systemtables shape)
assets/**                     # optional (served via /api/addons/assets/...)
```

### `manifest.json`

Required:

| Field | Rules |
|-------|--------|
| `id` | Lowercase slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), e.g. `sample-sdk` |
| `name` | Display name |
| `version` | Semver string |
| `hostApi` | Must be `2` |

Optional:

| Field | Purpose |
|-------|---------|
| `description` | Admin list blurb |
| `frontend.entry` | Default `frontend/main.js` |
| `backend.entry` | Default `backend/main.js` when present |
| `tables[]` | Declared table names (files still live in `tables/*.json`) |
| `pages[]` | Declare-only paths/titles (runtime uses `registerPage`) |
| `menus[]` | Declare-only (runtime uses `registerMenu`) |
| `permissions[]` | `/api/...` path **prefixes** for frontend `MyelinAddon.api` |
| `contributions[]` | Declare-only validation of targets/regions |
| `events[]` | Declare-only event names |

### Table rules

- `TableName` must start with `Addon_` **and** include a token derived from the addon key  
  (e.g. `Addon_SampleSdk_Notes` for `sample-sdk`).
- Same JSON conventions as `server/database/structure/systemtables/*.json`.
- Synced when the addon becomes Active; **never DROP** on disable.

### `permissions[]`

List of `/api/...` path **prefixes** the frontend `MyelinAddon.api` may call.

- Empty / omitted → no extra restriction (session authz still applies).
- Own `/api/addons/<id>/data/...` is always allowed.
- Invalid entries are rejected at upload / validate.

---

## Environment

| Variable | Effect |
|----------|--------|
| `NODE_ENV=development` | Enables unpacked addon discovery under `extras/addons/` |
| `ADDONS_DEV=1` (or `true`) | Same as above even when not in development |
| `ADDONS_DEV_PATH` | Extra roots (colon- or semicolon-separated) scanned like `extras/addons` |

Production without `ADDONS_DEV` does **not** load unpacked folders — only installed packages under `data/addons/`.

---

## Admin UI

**Administration → Addons** (`?tab=addons`):

1. **Upload ZIP** → installs **Inactive** (may select first version automatically).
2. **Use version** → sets selected package only.
3. **Active** checkbox → loads / unloads runtime globally.
4. **Users** → per-user enable/disable (default on; admin-only).
5. **Remove** → deletes the installed addon (all versions + package files + user overrides). Turns Active off first. Does **not** DROP `Addon_*` tables. Dev-folder-only packages are removed by deleting the folder under `extras/addons/`.
6. **Reload dev addons** (dev mode) → re-scan, re-sync tables, bump cache-bust token.

Packages also appear from `extras/addons/` in development as Inactive until Active is turned on.

---

## Dev workflow

1. Place package under `extras/addons/<addonKey>/` (same layout as ZIP).
2. Ensure `ADDONS_DEV=1` or `NODE_ENV=development`.
3. Administration → Addons → turn **Active** on for that key.
4. Edit `frontend/main.js` / `tables/*.json` → **Reload dev addons** (or wait for filesystem watch debounce).
5. Ship: zip the folder → Upload → select version → Active.

**Editor helper (optional):** VS Code / Cursor extension [`extras/ide-extensions/vscode-addon-sdk/`](../extras/ide-extensions/vscode-addon-sdk/) — `MyelinAddon` completions, `manifest.json` schema, `mad-` snippets, scaffold command. No API token. Install from in-app Downloads or that folder’s VSIX / README.

**MCP reference (optional, off by default):** append `?addonSdk=1` to the MCP URL (or add a `myelin-addon-sdk` server entry — see [`docs/mcp/cursor.mcp.json.example`](mcp/cursor.mcp.json.example)). Tools: `addon_sdk_catalog`, `addon_sdk_guide`, `validate_addon_manifest`. Same `pt_` auth as core MCP.

---

## Frontend host (`window.MyelinAddon`)

Created by `AddonRuntimeLoader` inside the authenticated shell.

```js
MyelinAddon.register({
  id: 'my-addon',
  setup() {
    MyelinAddon.contribute({ /* … */ });
    MyelinAddon.registerPage({ /* … */ });
    MyelinAddon.registerMenu({ /* … */ });
    MyelinAddon.on('task:saved', (payload) => { /* … */ });
  },
});
```

### API surface

| Member | Purpose |
|--------|---------|
| `hostApi` | `2` |
| `register({ id, setup })` | Run setup with addon context bound |
| `contribute(def)` | UI contribution (returns unsubscribe) |
| `registerPage({ path, title, render })` | Page at `/addons/<id>/<path>` |
| `registerMenu({ id, label, href, section?, after?, order?, icon?, when? })` | Sidebar menu (default **Extensions**; optional section / insert-after / Lucide icon) |
| `on(event, handler)` | Client event bus |
| `api.get/post/put/patch/delete` | Session JWT `/api/...` (honours `permissions[]`) |
| `api.addonData.*` | CRUD for this addon’s `Addon_*` tables |
| `ui.*` | Host UI kit: toast, confirm, TSUI fields/buttons, layout, **tabs**, **modal**, **drawer**, boards, plus `ui.tsui` for any allowlisted TSUI component (no `alert`/`confirm`) — see [Examples catalog](#examples-catalog-one-of-each) |
| `form.*` | Allowlisted form bridge on the focused screen |
| `navigate` / `openTask` / `openTicket` / `openProject` | In-app navigation |
| `i18n.register` / `i18n.t` | Addon strings |
| `getContext()` | Snapshot context (user, org, open task/ticket, …) |

**Menus:** AppShell is the live left sidebar. `registerMenu` hrefs must stay under `/addons/<id>/...`.

```js
MyelinAddon.registerMenu({
  id: 'my-addon.demos',
  label: 'My demos',
  href: '/addons/my-addon/demos',
  section: 'extensions', // delivery | work | service | management | reporting | portal | extensions
  after: '/products',    // optional: insert after this built-in sidebar href
  order: 10,
  icon: 'Puzzle',        // allowlisted Lucide: Puzzle, Rocket, Flag, Package, …
  when: (ctx) => !ctx.isCustomerUser,
});
```

Default / unknown `section` → **Extensions**. The Extensions group is shown only when at least one menu lands there (empty host stays hidden).

---

## Contribution model

```js
MyelinAddon.contribute({
  id: 'my-addon.widget-1',       // unique
  target: 'projects.page',       // screen (see matrix below)
  region: 'header',              // slot
  type: 'button' | 'link' | 'text' | 'textarea' | 'number' | 'date' | 'datetime'
      | 'select' | 'multiselect' | 'radio' | 'checkbox' | 'file' | 'json'
      | 'help' | 'heading' | 'divider' | 'badge' | 'markdown'
      | 'kanban' | 'gantt' | 'table' | 'list' | 'chart'
      | 'emptyState' | 'metric' | 'tree' | 'timeline' | 'tsui' | 'tab' | 'panel',
  order: 10,
  label: '…',
  content: '…',          // help / heading / badge / markdown / json default
  href: 'https://…',     // link
  variant: 'primary',    // button / badge: primary | secondary | danger
  accept: 'image/*,.pdf', // file
  multiple: false,       // file / multiselect
  options: [{ value, label }], // select / multiselect / radio
  columns / items / rows / chart / scale / rowActions / gridEnhancer, // boards & charts (addon-supplied data)
  onItemClick / onItemMove / onItemResize / onRowAction,
  when: (ctx) => !ctx.isCustomerUser,  // optional
  onClick / onChange / render: …,
});
```

`contribute(...)` returns a **controller** (`setItems`, `setColumns`, `setRows`, `setSeries`, `update`, `destroy`). Board interactions also emit bus events (`kanban:itemMove`, `gantt:itemResize`, …) for `MyelinAddon.on(...)`.

**Host form bridge (no full React model):** `MyelinAddon.form.listFields()` / `getField` / `setField` / `subscribe` — allowlisted per screen (see `lib/addons/formFieldAllowlists.ts`). `setField` returns `{ ok, reason? }` and respects write guards.

**Navigation / overlays / in-page tabs:** `navigate(path)`, `openTask` / `openTicket` / `openProject`, `ui.modal` / `ui.drawer`, `ui.tabs` (PageTabs look for addon pages).

**i18n:** `MyelinAddon.i18n.register({ en: {…}, pt: {…} })` then `i18n.t('key')`.

Field values for contribution inputs are stored in `ctx.addonFieldValues[id]` (and via `onChange`). Use `type: 'panel'` + `MyelinAddon.ui.*` when you need a custom layout.

Host components:

- `AddonPageChrome` — mounts the **full** region set (`header`, `actions`, all `details.*`, `sidebar`/`fields`, `footer`) on every list/detail page. Pass `formFields` on entity screens for a rich form bridge.
- `AddonModalChrome` — same full region set for domain form/detail modals.
- `AddonContributionHost` — mounts one or more regions (Task/Ticket detail also place slots inline next to native fields).

Empty regions render **nothing** (no empty “Extensions” block on the form). Every instrumented target can host any contribution type (including boards) without waiting for a per-screen slot.

---

## Examples catalog (one of each)

All snippets run inside `MyelinAddon.register({ id, setup() { … } })`.  
Pick any known `target` / `region` from the matrix below (examples use `task.detail` / `projects.page` / `project.detail` for clarity).

### A — `contribute` types (injected into screen slots)

#### `button`

```js
MyelinAddon.contribute({
  id: 'demo.btn',
  target: 'projects.page',
  region: 'actions',
  type: 'button',
  label: 'Ping',
  variant: 'primary', // primary | secondary | danger
  order: 10,
  when: (ctx) => !ctx.isCustomerUser,
  onClick(ctx) {
    MyelinAddon.ui.toast({ type: 'info', message: 'Hello from ' + (ctx.userId || '?') });
  },
});
```

#### `link`

```js
MyelinAddon.contribute({
  id: 'demo.link',
  target: 'projects.page',
  region: 'header',
  type: 'link',
  label: 'Open Extensions page',
  href: '/addons/my-addon/home',
});
```

#### `text` / `textarea` / `number` / `date` / `datetime`

```js
MyelinAddon.contribute({
  id: 'demo.text',
  target: 'task.detail',
  region: 'details.end',
  type: 'text',
  label: 'External ref',
  placeholder: 'ABC-123',
  onChange(ctx, value) {
    // also stored in ctx.addonFieldValues['demo.text']
  },
});

MyelinAddon.contribute({
  id: 'demo.textarea',
  target: 'task.detail',
  region: 'details.end',
  type: 'textarea',
  label: 'Addon note',
  onChange(ctx, value) {},
});

MyelinAddon.contribute({
  id: 'demo.number',
  target: 'task.detail',
  region: 'details.afterEffort',
  type: 'number',
  label: 'Risk score',
  min: 0,
  max: 100,
  step: 1,
  onChange(ctx, value) {},
});

MyelinAddon.contribute({
  id: 'demo.date',
  target: 'task.detail',
  region: 'details.end',
  type: 'date',
  label: 'Review date',
  onChange(ctx, value) {}, // 'YYYY-MM-DD'
});

MyelinAddon.contribute({
  id: 'demo.datetime',
  target: 'task.detail',
  region: 'details.end',
  type: 'datetime',
  label: 'Handoff at',
  onChange(ctx, value) {}, // datetime-local string
});
```

#### `select` / `multiselect` / `radio` / `checkbox`

```js
const opts = [
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
];

MyelinAddon.contribute({
  id: 'demo.select',
  target: 'task.detail',
  region: 'details.end',
  type: 'select',
  label: 'Severity',
  options: opts,
  onChange(ctx, value) {},
});

MyelinAddon.contribute({
  id: 'demo.multi',
  target: 'task.detail',
  region: 'details.end',
  type: 'multiselect',
  label: 'Tags',
  multiple: true,
  options: opts,
  onChange(ctx, value) {}, // string[]
});

MyelinAddon.contribute({
  id: 'demo.radio',
  target: 'task.detail',
  region: 'details.end',
  type: 'radio',
  label: 'Channel',
  options: opts,
  onChange(ctx, value) {},
});

MyelinAddon.contribute({
  id: 'demo.check',
  target: 'task.detail',
  region: 'details.end',
  type: 'checkbox',
  label: 'Needs legal review',
  onChange(ctx, value) {}, // boolean
});
```

#### `file` / `json`

```js
MyelinAddon.contribute({
  id: 'demo.file',
  target: 'task.detail',
  region: 'details.end',
  type: 'file',
  label: 'Attach for addon',
  accept: 'image/*,.pdf',
  multiple: false,
  onChange(ctx, value) {
    // value is FileList-like / files from the host control
  },
});

MyelinAddon.contribute({
  id: 'demo.json',
  target: 'task.detail',
  region: 'details.end',
  type: 'json',
  label: 'Metadata',
  content: '{\n  "owner": ""\n}',
  onChange(ctx, value) {}, // parsed object when JSON is valid
});
```

#### `tsui`

Mount any allowlisted TSUI component (`MyelinAddon.ui.tsuiComponents()`). Nested `children` may be text or more nodes.

```js
MyelinAddon.contribute({
  id: 'demo.tsui',
  target: 'task.detail',
  region: 'details.end',
  type: 'tsui',
  component: 'Banner',
  props: { tone: 'info' },
  content: 'Rendered with the host TSUI kit.',
});
```

#### `help` / `heading` / `divider` / `badge` / `markdown`

```js
MyelinAddon.contribute({
  id: 'demo.help',
  target: 'task.detail',
  region: 'details.afterTitle',
  type: 'help',
  content: 'Filled by the Sample addon pattern — save with the task.',
});

MyelinAddon.contribute({
  id: 'demo.heading',
  target: 'task.detail',
  region: 'details.end',
  type: 'heading',
  content: 'Addon section',
});

MyelinAddon.contribute({
  id: 'demo.divider',
  target: 'task.detail',
  region: 'details.end',
  type: 'divider',
});

MyelinAddon.contribute({
  id: 'demo.badge',
  target: 'task.detail',
  region: 'details.afterTitle',
  type: 'badge',
  label: 'Beta',
  variant: 'secondary',
});

MyelinAddon.contribute({
  id: 'demo.md',
  target: 'projects.page',
  region: 'header',
  type: 'markdown',
  content: '**Tip:** pin critical projects from the list.',
});
```

#### `tab` / `panel`

```js
MyelinAddon.contribute({
  id: 'demo.tab',
  target: 'project.detail',
  region: 'tabs',
  type: 'tab',
  tabId: 'demo-notes',
  label: 'Demo notes',
  order: 40,
  render(el, ctx) {
    el.innerHTML = '';
    MyelinAddon.ui.heading(el, 'Notes for project');
    MyelinAddon.ui.helpText(el, 'Project id: ' + ((ctx.project && ctx.project.id) || '—'));
  },
});

MyelinAddon.contribute({
  id: 'demo.panel-overview',
  target: 'project.detail',
  region: 'tab.overview', // or tab.body for every tab
  type: 'panel',
  render(el) {
    el.innerHTML = '';
    MyelinAddon.ui.markdown(el, 'Panel only on **Overview**.');
  },
});
```

#### Boards: `kanban` / `gantt` / `table` / `list` / `chart`

Addon-supplied data only — not the built-in project Kanban / Planning Gantt.

```js
const kanban = MyelinAddon.contribute({
  id: 'demo.kanban',
  target: 'project.detail',
  region: 'header',
  type: 'kanban',
  showColumnPicker: true, // project-style “Columns” visibility control
  filters: [
    { id: 'q', label: 'Search', type: 'search' }, // matches title/subtitle/badge
    {
      id: 'assignee',
      label: 'Assignee',
      type: 'select',
      field: 'meta.assignee', // built-in host filter
      placeholder: 'All assignees',
      options: [
        { value: 'Ada', label: 'Ada' },
        { value: 'Bob', label: 'Bob' },
      ],
    },
    // No `field` → host still renders the control and fires onFilterChange (addon filters via setItems)
    {
      id: 'external',
      label: 'External',
      type: 'select',
      options: [{ value: 'jira', label: 'Jira only' }],
    },
  ],
  columns: [
    { id: 'open', label: 'Open', color: '#2563eb' },
    { id: 'done', label: 'Done', color: '#059669' },
  ],
  items: [
    {
      id: 'i1',
      columnId: 'open',
      title: 'Vendor risk',
      subtitle: 'EU warehouse',
      color: '#ef4444', // left border (priority-like)
      meta: { assignee: 'Ada', priority: 'High', hours: '8h' },
    },
  ],
  onFilterChange(ctx, { filterId, value, filters }) {},
  onColumnVisibilityChange(ctx, { hiddenColumnIds, visibleColumnIds }) {},
  onItemClick(ctx, payload) {},
  onItemMove(ctx, payload) {
    // payload: { itemId, fromColumnId, toColumnId, … }
  },
});
// kanban.setItems([...]); kanban.setColumns([...]); kanban.destroy();
// Bus: kanban:filterChange, kanban:columnVisibility, kanban:itemMove, …

MyelinAddon.contribute({
  id: 'demo.gantt',
  target: 'project.detail',
  region: 'header',
  type: 'gantt',
  scale: 'week', // day | week | month | custom
  scales: ['day', 'week', 'month', 'custom'], // dropdown in chrome
  // Built-in chrome: ‹ › / Today, view dropdown, custom from/to dates, maximize, addon options zone:
  toolbarActions: [
    { id: 'export', label: 'Export CSV', variant: 'secondary' },
    { id: 'refresh', label: 'Refresh', variant: 'primary' },
  ],
  items: [
    {
      id: 'epic',
      label: 'Release',
      start: '2026-12-01',
      end: '2026-12-22',
      color: '#4f46e5',
    },
    {
      id: 'g1',
      parentId: 'epic', // multi-level tree (expand/collapse)
      label: 'Discovery',
      start: '2026-12-01',
      end: '2026-12-10',
      color: '#2563eb',
      badge: '24h',
      meta: { hours: '24h', accent: '#1e40af' },
    },
  ],
  onToolbarAction(ctx, { actionId }) {},
  onScaleChange(ctx, { scale }) {},
  onRangeChange(ctx, { start, days, scale }) {},
  onItemMove(ctx, payload) {},
  onItemResize(ctx, payload) {},
  renderToolbar(el) {
    // Freeform options slot next to toolbarActions
    MyelinAddon.ui.badge(el, { label: 'Custom', variant: 'secondary' });
  },
});
// Bus: gantt:toolbarAction, gantt:scaleChange, gantt:rangeChange, gantt:itemMove, …

MyelinAddon.contribute({
  id: 'demo.table',
  target: 'projects.page',
  region: 'header',
  type: 'table',
  // Host GlobalGridEnhancer (column prefs). Default true; set false to opt out.
  gridEnhancer: true,
  columns: [
    { id: 'name', label: 'Name' },
    { id: 'owner', label: 'Owner', width: 120 },
  ],
  rows: [
    { id: 'r1', cells: { name: 'Alpha', owner: 'Ada' } },
    // Optional per-row override: { …, actions: [{ id: 'only-here', label: 'Ping' }] }
  ],
  // Board-level actions: icon-only (default when `icon` resolves), text, or both
  rowActions: [
    { id: 'edit', label: 'Edit', icon: 'Pencil' }, // display defaults to 'icon'
    { id: 'open', label: 'Open', icon: 'ExternalLink', display: 'both' },
    { id: 'delete', label: 'Delete', icon: 'Trash2', variant: 'danger' },
  ],
  onItemClick(ctx, payload) {},
  onRowAction(ctx, { actionId, rowId, row }) {},
});

MyelinAddon.contribute({
  id: 'demo.list',
  target: 'projects.page',
  region: 'header',
  type: 'list',
  items: [
    { id: 'l1', title: 'Follow up ACME', subtitle: 'Due Friday', badge: 'Open' },
  ],
  rowActions: [
    { id: 'view', label: 'View', icon: 'Eye' },
    { id: 'copy', label: 'Copy link', display: 'text' },
  ],
  onItemClick(ctx, payload) {},
  onRowAction(ctx, { actionId, itemId, item }) {},
});

const chart = MyelinAddon.contribute({
  id: 'demo.chart',
  target: 'project.detail',
  region: 'header',
  type: 'chart',
  showKindPicker: true, // Bar / Line / Donut switcher (default true)
  chartKinds: ['bar', 'line', 'donut'],
  chart: {
    kind: 'bar', // bar | line | donut — distinct layouts
    labels: ['Mon', 'Tue', 'Wed'],
    series: [{ name: 'Hours', values: [2, 5, 3], color: '#3b82f6' }],
  },
  onKindChange(ctx, { kind }) {},
});
// chart.setSeries({ kind: 'line', labels: [...], series: [...] });
```

Bus alternatives (same payload family): `MyelinAddon.on('kanban:itemMove', …)`, `kanban:filterChange`, `kanban:columnVisibility`, `gantt:itemResize`, `gantt:scaleChange`, `gantt:rangeChange`, `gantt:toolbarAction`, `table:rowClick`, `table:rowAction`, `list:itemClick`, `list:rowAction`, `chart:kindChange`, `chart:pointClick`, etc.

#### Callback vs bus event matrix

Prefer **callbacks** on the contribution / `ui.*` mount for local logic. Use **`MyelinAddon.on(event)`** when another part of the addon (or backend listener) should react without holding the controller. Every board bus payload includes `contributionId` plus host context fields when available.

| Surface | Callbacks | Bus events |
|---------|-----------|------------|
| **kanban** | `onItemClick`, `onItemMove`, `onFilterChange`, `onColumnVisibilityChange`, `onToolbarAction`, `onChange` | `kanban:itemClick`, `kanban:itemMove`, `kanban:filterChange`, `kanban:columnVisibility`, `kanban:toolbarAction` |
| **gantt** | `onItemClick`, `onItemMove`, `onItemResize`, `onScaleChange`, `onRangeChange`, `onToolbarAction`, `onChange` | `gantt:itemClick`, `gantt:itemMove`, `gantt:itemResize`, `gantt:scaleChange`, `gantt:rangeChange`, `gantt:toolbarAction` |
| **table** | `onItemClick` (row), `onRowAction`, `onChange` | `table:rowClick`, `table:rowAction`, `table:selectionChange` |
| **list** | `onItemClick`, `onRowAction`, `onChange` | `list:itemClick`, `list:rowAction`, `list:selectionChange` |
| **chart** | `onItemClick` (point), `onKindChange`, `onChange` | `chart:pointClick`, `chart:kindChange` |
| **emptyState** | `onToolbarAction`, `onClick`, `onChange` | `emptyState:action` |
| **metric** | `onItemClick`, `onClick`, `onChange` | `metric:click` |
| **tree** | `onItemClick` (select), `onChange` (toggle) | `tree:select`, `tree:toggle` |
| **timeline** | `onItemClick`, `onChange` | `timeline:itemClick` |
| Field types (`text`, `select`, …) | `onChange` / `onClick` | — (use callbacks; or `MyelinAddon.emit` yourself) |
| `button` / `link` | `onClick` | — |
| `panel` / `tab` | `render` | — (emit your own events from `render`) |
| Entity save | — | `{entity}:beforeSave`, `{entity}:afterSave`, `{entity}:saved` |
| Screen focus | — | e.g. `task:opened` / `closed` / `tabChanged`, `planning:opened`, … |
| Form bridge | `form.subscribe` | — (listener API, not bus) |

Canonical board event names live in `lib/addons/boardEvents.ts` (`ADDON_BOARD_EVENTS`) and the IDE Addon SDK catalog.

**Table / list row actions:** set `rowActions` on the board (or `actions` on a single row/item). Each action has `id`, `label`, optional allowlisted Lucide `icon` (`Pencil`, `Trash2`, `Eye`, `ExternalLink`, `Copy`, … + aliases `Edit`/`Delete`/`View`/`Open`), `variant`, and `display` (`icon` | `text` | `both`; default `icon` when icon resolves, else `text`). Clicks call `onRowAction` and emit `table:rowAction` / `list:rowAction`.

**Table grid enhancer:** `gridEnhancer` (default `true`) lets the table join the host GlobalGridEnhancer (column visibility, order, resize, sort prefs, stable `data-grid-key` / `data-column-key`). Pass `gridEnhancer: false` (or `ui.table(..., { gridEnhancer: false })`) to opt out.

#### Widgets: `emptyState` / `metric` / `tree` / `timeline`

```js
MyelinAddon.contribute({
  id: 'demo.empty',
  target: 'projects.page',
  region: 'header',
  type: 'emptyState',
  label: 'No projects pinned',
  content: 'Pin a project from the list to see it here.',
  toolbarActions: [
    { id: 'browse', label: 'Browse projects', variant: 'primary' },
  ],
  onToolbarAction(ctx, { actionId }) {},
});

MyelinAddon.contribute({
  id: 'demo.metrics',
  target: 'project.detail',
  region: 'header',
  type: 'metric',
  items: [
    { id: 'open', label: 'Open', value: 3, trend: 'up', color: '#2563eb' },
    { id: 'done', label: 'Done', value: 8, trend: 'flat', hint: 'this sprint' },
  ],
  onItemClick(ctx, { metricId }) {},
});

MyelinAddon.contribute({
  id: 'demo.tree',
  target: 'project.detail',
  region: 'header',
  type: 'tree',
  items: [
    { id: 'root', label: 'Workstream' },
    { id: 'a', parentId: 'root', label: 'Discovery' },
    { id: 'b', parentId: 'root', label: 'Build', expanded: false },
  ],
  onItemClick(ctx, { itemId }) {},
});

MyelinAddon.contribute({
  id: 'demo.timeline',
  target: 'project.detail',
  region: 'header',
  type: 'timeline',
  items: [
    { id: 'e1', title: 'Kickoff', at: '2026-12-01', color: '#3b82f6' },
    { id: 'e2', title: 'First risk', subtitle: 'Vendor delay', at: '2026-12-03', badge: 'Risk' },
  ],
  onItemClick(ctx, { itemId }) {},
});

// Same shapes via MyelinAddon.ui.emptyState / ui.metric / ui.tree / ui.timeline
```

---

### B — `MyelinAddon.ui.*` (build custom DOM, usually inside `panel` / `tab` / `registerPage` / modal)

```js
MyelinAddon.contribute({
  id: 'demo.ui-kit',
  target: 'task.detail',
  region: 'details.end',
  type: 'panel',
  render(el) {
    el.innerHTML = '';

    MyelinAddon.ui.heading(el, 'UI kit demo');
    MyelinAddon.ui.helpText(el, 'Prefer these helpers over alert/confirm.');
    MyelinAddon.ui.divider(el);
    MyelinAddon.ui.badge(el, { label: 'Draft', variant: 'secondary' });
    MyelinAddon.ui.markdown(el, 'Supports **bold** and `code`.');
    MyelinAddon.ui.link(el, {
      label: 'Docs',
      href: '/docs',
      onClick() {
        MyelinAddon.navigate('/docs');
      },
    });

    MyelinAddon.ui.textField(el, {
      label: 'Title',
      value: '',
      placeholder: '…',
      onChange(v) {},
    });
    MyelinAddon.ui.numberField(el, { label: 'Qty', value: 1, min: 0, onChange(v) {} });
    MyelinAddon.ui.dateField(el, { label: 'Day', onChange(v) {} });
    MyelinAddon.ui.dateField(el, { label: 'When', includeTime: true, onChange(v) {} });
    MyelinAddon.ui.textarea(el, { label: 'Notes', onChange(v) {} });
    MyelinAddon.ui.select(el, {
      label: 'Priority',
      value: 'low',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'high', label: 'High' },
      ],
      onChange(v) {},
    });
    MyelinAddon.ui.multiselect(el, {
      label: 'Labels',
      value: ['low'],
      options: [
        { value: 'low', label: 'Low' },
        { value: 'high', label: 'High' },
      ],
      onChange(v) {},
    });
    MyelinAddon.ui.radioGroup(el, {
      label: 'Channel',
      name: 'demo-channel',
      value: 'a',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
      onChange(v) {},
    });
    MyelinAddon.ui.checkbox(el, { label: 'Acknowledge', checked: false, onChange(v) {} });
    MyelinAddon.ui.file(el, {
      label: 'Upload',
      accept: '.pdf,image/*',
      multiple: true,
      onChange(files) {},
    });
    MyelinAddon.ui.jsonField(el, {
      label: 'JSON',
      value: { ok: true },
      onChange(v) {},
    });

    MyelinAddon.ui.tsui(el, {
      component: 'Banner',
      props: { tone: 'info' },
      children: 'Any allowlisted TSUI component via ui.tsui / type: tsui.',
    });
    MyelinAddon.ui.helpText(el, 'Components: ' + MyelinAddon.ui.tsuiComponents().slice(0, 8).join(', ') + ', …');

    MyelinAddon.ui.button(el, {
      label: 'Toast + confirm',
      variant: 'primary',
      async onClick() {
        const ok = await MyelinAddon.ui.confirm({
          title: 'Continue?',
          message: 'Runs host ConfirmAlertModal (not window.confirm).',
        });
        if (!ok) return;
        MyelinAddon.ui.toast({ type: 'success', message: 'Confirmed' });
      },
    });

    // Boards also exist on ui.* when you already have a parent element:
    MyelinAddon.ui.list(el, {
      items: [{ id: '1', title: 'Row from ui.list' }],
      rowActions: [{ id: 'view', label: 'View', icon: 'Eye' }],
      onItemClick(payload) {},
      onRowAction(payload) {},
    });
  },
});
```

#### `ui.tabs`

In-page section tabs for addon pages / panels (same look as host **PageTabs** — not pill bars). Host detail extra tabs still use `contribute({ type: 'tab' })`.

```js
MyelinAddon.registerPage({
  path: 'demos',
  title: 'Demo',
  render(el) {
    el.innerHTML = '';
    const tabs = MyelinAddon.ui.tabs(el, {
      activeId: 'boards',
      tabs: [
        {
          id: 'notes',
          label: 'Notes',
          render(panel) {
            MyelinAddon.ui.helpText(panel, 'Notes tab body');
          },
        },
        {
          id: 'boards',
          label: 'Boards',
          render(panel) {
            MyelinAddon.ui.kanban(panel, {
              columns: [
                { id: 'open', label: 'Open' },
                { id: 'done', label: 'Done' },
              ],
              items: [{ id: 'i1', columnId: 'open', title: 'Risk' }],
            });
          },
        },
      ],
      onChange(id) {},
    });
    // tabs.getActive(); tabs.setActive('notes'); tabs.destroy();
  },
});
```

#### `ui.modal` / `ui.drawer`

```js
MyelinAddon.contribute({
  id: 'demo.open-modal',
  target: 'projects.page',
  region: 'actions',
  type: 'button',
  label: 'Open modal',
  onClick() {
    const dlg = MyelinAddon.ui.modal({
      title: 'Addon modal',
      size: 'md', // sm | md | lg | xl
      render(body) {
        MyelinAddon.ui.helpText(body, 'Fully addon-owned overlay.');
        MyelinAddon.ui.textField(body, { label: 'Name', onChange() {} });
        MyelinAddon.ui.button(body, {
          label: 'Save & close',
          variant: 'primary',
          onClick() {
            dlg.close();
          },
        });
        // optional cleanup when closed:
        // return () => { /* … */ };
      },
    });
  },
});

MyelinAddon.contribute({
  id: 'demo.open-drawer',
  target: 'projects.page',
  region: 'actions',
  type: 'button',
  label: 'Open drawer',
  onClick() {
    MyelinAddon.ui.drawer({
      title: 'Side panel',
      size: 'lg',
      render(body) {
        MyelinAddon.ui.markdown(body, 'Use a **drawer** for longer helper UI.');
      },
    });
  },
});
```

---

### C — Form bridge, navigation, i18n, events

```js
// Allowlisted host fields on the focused screen (see formFieldAllowlists.ts)
const fields = MyelinAddon.form.listFields(); // [{ name, writable, description? }]
const title = MyelinAddon.form.getField('taskName');
const set = MyelinAddon.form.setField('taskName', '[Addon] ' + String(title || ''));
if (!set.ok) MyelinAddon.ui.toast({ type: 'error', message: set.reason });

MyelinAddon.form.subscribe('taskName', (name, value) => {});
// or subscribe to all: MyelinAddon.form.subscribe('*', handler) — check host binding

MyelinAddon.navigate('/projects');
MyelinAddon.openTask(123);
MyelinAddon.openTicket(456);
MyelinAddon.openProject(789);

MyelinAddon.i18n.register({
  en: { 'demo.hello': 'Hello' },
  pt: { 'demo.hello': 'Olá' },
});
MyelinAddon.ui.toast({ type: 'info', message: MyelinAddon.i18n.t('demo.hello') });

MyelinAddon.on('task:afterSave', (payload) => {
  if (!payload.success) return;
  // persist addon field values / addonData rows here
});
```

### Known regions

| Region | Typical use |
|--------|-------------|
| `header` | Banner / help text under page title |
| `actions` | Buttons near page actions |
| `footer` | Footer actions (Task/Ticket) |
| `tabs` | Extra tab entries (`type: 'tab'`) merged into PageTabs / ticket nav |
| `tab.body` | Top of **whichever** tab is active (`ctx.activeTab`) |
| `tab.<tabId>` | Top of one built-in tab only (e.g. `tab.overview`, `tab.checklist`) |
| `sidebar` | Ticket detail right column / legacy task end |
| `details.afterTitle` | Task Detail after title |
| `details.afterDescription` | Task Detail after description |
| `details.beforeStatus` | Before status/priority |
| `details.afterAssignees` | After assignees |
| `details.afterEffort` | After effort fields |
| `details.beforeCustomFields` | Before custom fields |
| `details.end` | End of Details form |
| `fields` | Legacy alias → after description (Task Detail) |

Source of truth: `KNOWN_CONTRIBUTION_TARGETS` / `KNOWN_CONTRIBUTION_REGIONS` / `isKnownContributionRegion()` in `lib/addons/constants.ts`.  
Dynamic `tab.*` regions are allowed by the region validator (not only the fixed list).

### Tabbed screens (extra tabs + per-tab bodies)

Hosts that merge addon `type: 'tab'` into PageTabs **and** mount `AddonTabBodyHosts` (`tab.body`, `tab.<id>`, addon tab panels):

| Target | Notes |
|--------|--------|
| `task.detail` | Also has rich `details.*` slots on the Details tab |
| `ticket.detail` | Custom tab nav + addon tabs |
| `project.detail` / `customer.detail` / `application.detail` / `product.detail` / `organization.detail` / `user.detail` | Detail PageTabs + nested merges on inner PageTabs (`tab.<parentTabId>`) |
| `profile.page` / `administration.page` / `approvals.page` | Settings-style PageTabs (admin **settings** nested strips also merge) |

**Still thinner coverage (page chrome only):** Dashboard / Planning / Reporting **top** tabs. Prefer `header`/`actions` there, or contribute top-level `tabs` only where hosts merge PageTabs.

```js
// Nested sub-tab (inside a parent PageTab — region tab.<parentTabId>)
MyelinAddon.contribute({
  id: 'my.statuses-extra',
  target: 'organization.detail',
  region: 'tab.statuses',
  type: 'tab',
  tabId: 'extra-statuses',
  label: 'Extra',
  render: (el, ctx) => { /* … */ },
});
```

```js
// Extra tab
MyelinAddon.contribute({
  id: 'my.tab',
  target: 'project.detail',
  region: 'tabs',
  type: 'tab',
  tabId: 'my-notes',
  label: 'My notes',
  render: (el) => { /* … */ },
});

// Only on Overview
MyelinAddon.contribute({
  id: 'my.overview',
  target: 'project.detail',
  region: 'tab.overview',
  type: 'panel',
  render: (el) => { /* … */ },
});
```

---

## Host coverage matrix

Every product screen that mounts slots. Auth / install / SSO / password recovery are **intentionally not** instrumented.

| Target | Route / surface | Mount |
|--------|-----------------|-------|
| `dashboard.page` | `/dashboard` (internal) | `AddonPageChrome` |
| `portal.dashboard` | Customer portal dashboard widget | `AddonPageChrome` in `CustomerPortalDashboard` |
| `projects.page` | `/projects` | `AddonPageChrome` |
| `project.detail` | `/projects/[id]` | `AddonPageChrome` |
| `planning.page` | `/planning` | `AddonPageChrome` (full region set) |
| `timesheet.page` | `/timesheet` | `AddonPageChrome` |
| `expenses.page` | `/expenses` | `AddonPageChrome` |
| `call-records.page` | `/call-records` | `AddonPageChrome` |
| `work-summary.page` | `/work-summary` | `AddonPageChrome` |
| `tickets.page` | `/tickets` | `AddonPageChrome` |
| `ticket.detail` | `/tickets/[id]` | Multi-region `AddonContributionHost` |
| `task.detail` | Task Detail modal | Multi-region `AddonContributionHost` |
| `memos.page` | `/memos` | `AddonPageChrome` |
| `customers.page` | `/customers` | `AddonPageChrome` |
| `customer.detail` | `/customers/[id]` | `AddonPageChrome` |
| `applications.page` | `/applications` | `AddonPageChrome` |
| `application.detail` | `/applications/[id]` | `AddonPageChrome` |
| `products.page` | `/products` | `AddonPageChrome` |
| `product.detail` | `/products/[id]` | `AddonPageChrome` |
| `organizations.page` | `/organizations` | `AddonPageChrome` |
| `organization.detail` | `/organizations/[id]` | `AddonPageChrome` |
| `organization.detail` + `tab.statuses` | `/organizations/[id]?tab=statuses` | Nested PageTabs merge |
| `organization.detail` + `tab.integrations` | Integrations inner tabs | Nested PageTabs merge |
| `organization.detail` + `tab.expense-categories` | Expense taxonomy inner tabs | Nested PageTabs merge |
| `organization.detail` / `application.detail` + `tab.agent-docs` | Agent skills/rules inner tabs | Nested PageTabs merge |
| `task.detail` + `tab.hours` | Task Plan hours sub-tabs | Nested PageTabs merge |
| `application.detail` / `product.detail` + `tab.versions` | Version detail inner tabs | Nested PageTabs merge |
| `project.detail` + `tab.reporting` / `tab.sprints` | Project reporting / sprints inner tabs | Nested PageTabs merge |
| `administration.page` + `tab.settings` | System settings inner tabs | Nested PageTabs merge |
| `users.page` | `/users` | `AddonPageChrome` |
| `user.detail` | `/users/[id]` | `AddonPageChrome` |
| `reporting.page` | `/reporting` | `AddonPageChrome` (full region set) |
| `web-reports.page` | `/web-reports` | `AddonPageChrome` |
| `reports.page` | `/reports` (legacy redirect) | `AddonPageChrome` |
| `administration.page` | `/administration` | `AddonPageChrome` |
| `profile.page` | `/profile` | `AddonPageChrome` |
| `notifications.page` | `/notifications` | `AddonPageChrome` |
| `approvals.page` | `/approvals` | `AddonPageChrome` |
| `vacation-approvals.page` | `/vacation-approvals` (redirect) | `AddonPageChrome` |
| `out-of-office-approvals.page` | `/out-of-office-approvals` (redirect) | `AddonPageChrome` |
| `dev-support.page` | `/dev-support` | `AddonPageChrome` |
| `docs.page` | `/docs` | `AddonPageChrome` |
| `addons.host` | `/addons/[addonKey]/…` | `AddonPageChrome` |
| `time-entry.form` | Time entry create/edit modal | `AddonModalChrome` |
| `call-record.form` | Call record create/edit modal | `AddonModalChrome` |
| `customer.form` | Customer create/edit modal | `AddonModalChrome` |
| `project.form` | Project create/edit modal (list) | `AddonModalChrome` |
| `project.edit` | Project edit modal (project page) | `AddonModalChrome` |
| `timer.start` | Start timer modal | `AddonModalChrome` |
| `allocation.detail` | Planning allocation header detail | `AddonModalChrome` |
| `reporting.task` | Reporting task detail modal | `AddonModalChrome` |
| `expense.form` | Expense create/edit modal | `AddonModalChrome` |
| `memo.form` | Memo create/edit modal | `AddonModalChrome` |
| `ticket.form` | Create ticket modal | `AddonModalChrome` |
| `user.form` | Admin create/edit user modal | `AddonModalChrome` |
| `organization.form` | Admin create/edit organization modal | `AddonModalChrome` |

**Not hosted (by design):** `/login`, `/register`, `/install`, `/forgot-password`, `/reset-password`, `/sso/authorize`, root `/`, `/portal` redirect.

**Modals intentionally without hosts:** `ConfirmAlertModal`, `WhatsNewModal`, task drag/template modals, release/version picker wizards, password-reset-only admin dialog — too ephemeral or system-owned. Prefer page hosts or the domain form targets above.

---

## Client events (examples)

Emitted by hosts (not exhaustive):

- `task:opened` / `task:closed` / `task:tabChanged`
- `ticket:opened` / `ticket:closed` / `ticket:tabChanged`
- `planning:opened` / `planning:closed`
- `reporting:opened` / `reporting:closed`

### Save lifecycle (all form screens / modals)

Client forms emit `{entity}:beforeSave` → save → `{entity}:afterSave` (always) via
`runAddonSaveLifecycle` in `lib/addons/lifecycleEvents.ts`.

**Client entity keys** (`ADDON_SAVE_ENTITIES`):

`task`, `ticket`, `time-entry`, `call-record`, `customer`, `project`, `timer`,
`allocation`, `expense`, `memo`, `user`, `organization`, `application`, `product`

| Event | When | Payload highlights |
|-------|------|--------------------|
| `{entity}:beforeSave` | Immediately before the save request | Entity context, `created`, form / field values |
| `{entity}:afterSave` | After the attempt finishes | **`success: boolean`**, `error` when failed, ids, `created` |

```js
MyelinAddon.on('project:beforeSave', (payload) => {
  // validate / stash draft — runs before API call
});

MyelinAddon.on('expense:afterSave', (payload) => {
  if (!payload.success) {
    MyelinAddon.ui.toast({ type: 'error', message: payload.error || 'Save failed' });
    return;
  }
  // persist addon data using ids from payload
});

// Task field contributions still prefer task:afterSave when success
MyelinAddon.on('task:afterSave', (payload) => {
  if (!payload.success) return;
  // payload.addonFieldValues …
});
```

Compatibility (still emitted):

- `{entity}:saved` — same as `afterSave` with `success: true`
- `task:saveFailed` — client-only alias when `task:afterSave` has `success: false`

**Server VM** currently emits the same pair for **task** and **ticket** create/update
(`MyelinAddonBackend.onServerEvent`). Other entities are client-only unless you add
matching `emitAddonServerEvent` calls on those routes.

Prefer persisting field contributions on `task:afterSave` (when `success`) rather than a separate Save button.

---

## Backend scripts (`MyelinAddonBackend`)

Optional `backend/main.js` runs in a **Node `vm` sandbox** (no `require` / `process`).

```js
MyelinAddonBackend.register({
  id: 'my-addon',
  setup() {
    MyelinAddonBackend.onServerEvent('task:beforeSave', (payload) => {
      MyelinAddonBackend.log.info('before', { taskId: payload.taskId, created: payload.created });
    });
    MyelinAddonBackend.onServerEvent('task:afterSave', (payload) => {
      MyelinAddonBackend.log.info('after', {
        success: payload.success,
        taskId: payload.taskId,
        error: payload.error,
      });
    });
  },
});
```

Server emits (task + ticket create/update):

- `*:beforeSave` — after auth/validation, immediately before the write
- `*:afterSave` — always after the attempt, with `success: true|false` (+ `error` on failure)
- `*:saved` — compatibility alias for successful after

Data access from backend scripts should prefer HTTP/`addonData` patterns designed for the frontend, not raw SQL handles.

---

## HTTP API (admin / runtime)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/api/addons` | Admin catalog |
| GET | `/api/addons/active` | Loader catalog for the current user (filters per-user disables) |
| POST | `/api/addons/upload` | Install ZIP (inactive) |
| POST | `/api/addons/:id/activate` | Select version only |
| POST | `/api/addons/:id/enable` / `disable` | Active toggle |
| POST | `/api/addons/by-key/:addonKey/enable` / `disable` | Dev / by-key Active |
| DELETE | `/api/addons/:id` | Remove installed addon (versions + files; keeps `Addon_*` tables) |
| DELETE | `/api/addons/:id/versions/:versionId` | Delete a non-selected version |
| GET / PUT | `/api/addons/:addonKey/user-access` | Admin per-user access (default on) |
| POST | `/api/addons/dev/reload` | Dev reload |
| GET | `/api/addons/assets/:addonKey?path=` | Frontend assets (403 if disabled for user) |
| * | `/api/addons/:addonKey/data/:table` | Scoped CRUD (403 if disabled for user) |

---

## Sample package

[`extras/addons/sample-sdk/`](../extras/addons/sample-sdk/) (`manifest` version `1.7.0`)

- **One** Extensions menu: **Sample SDK** → `/addons/sample-sdk/demos` with **`ui.tabs`** (Status bus log / Notes / Overlays / nested Boards / Widgets / Form bridge).
- **Note composer** on every known host target (pages + domain modals).
- Rows store `HostTarget`, optional `EntityRef`, optional `TaskId`, and `Note`.
- Task Detail: save-with-task field + **Sample notes** tab + `tab.checklist` panel; **Prefix title (form)** + **Sample modal**.
- Project Detail: **Sample notes** tab + `tab.overview` panel; **Sample boards** tab with `contribute()` kanban/gantt/table/list/chart.
- Projects list: **Sample modal**, **Sample drawer**, **Sample demos**.
- Ticket Detail: sidebar composer + **Sample notes** tab.
- Backend logs `task:saved` / `ticket:saved`.
- Table: `Addon_SampleSdk_Notes`.

### Quick validation checklist

1. Dev server running (`NODE_ENV=development` or `ADDONS_DEV=1`).
2. Administration → Addons → **Active** on for `sample-sdk` (or **Reload dev addons** after pulling changes).
3. Left sidebar shows **Extensions** → **Sample SDK** only.
4. Open `/addons/sample-sdk/demos` → **Boards** tab → drag a kanban card → toast.
5. Open a **project** → **Sample boards** tab → contribute boards.
6. Open a **task** → **Prefix title (form)** updates the allowlisted title field.
7. On Dashboard, Projects, Planning, etc.: type a note → **Save note** → toast.
8. Server log shows backend `task:saved` / `ticket:saved` lines after saves.

---

## Troubleshooting

| Symptom | Likely cause |
|---------|----------------|
| Addon listed but no UI | **Active** is off (Install ≠ Active) |
| No **Extensions** in sidebar | No menus registered, or addon not Active / not loaded |
| “No active addon context” | Contribute/API called outside `register({ setup })` or before load |
| Dev edits not applied | Need **Reload dev addons** (or watch debounce); confirm Active |
| Contribution never appears | Wrong `target`/`region`, or `when(ctx)` false; check constants list |
| Empty grey Extensions block on a form | Should not happen — empty slots render nothing; refresh / check host version |
| `addonData` 403 / wrong table | Table name must match `Addon_<KeyToken>_…` for this addon |
| Backend script silent | Check VM errors in server logs; no `require`/`process` |

---

## Intentionally out of scope

- Org-scoped addons  
- Free Express route mounting / arbitrary `require`  
- React component federation / mutating core JSX trees  
- Auto-DROP of addon tables  
- Signed third-party marketplace  
- Contribution hosts on auth pages or system/ephemeral modals (confirm, what’s new, pickers)  

---

## Code map

| Area | Path |
|------|------|
| Targets / regions | `lib/addons/constants.ts` |
| Host SDK | `lib/addons/host.ts`, `apiClient.ts`, `contributionRegistry.ts`, `uiKit.ts` |
| Runtime loader | `components/addons/AddonRuntimeLoader.tsx` |
| Slot hosts | `components/addons/AddonContributionHost.tsx`, `AddonPageChrome.tsx`, `AddonModalChrome.tsx`, `AddonTabBodyHosts.tsx` |
| PageTabs helpers | `lib/addons/pageTabs.ts` |
| AppShell menus | `components/AppShell.tsx` (Extensions section) |
| Server module | `server/modules/addons/` |
| Backend VM | `server/modules/addons/backendRuntime.ts` |
| Paths / dev discovery | `server/modules/addons/paths.ts` |
| Permissions helper | `lib/addons/apiPermissions.ts` |
| Save lifecycle helpers | `lib/addons/lifecycleEvents.ts` |
| Unit tests | `__tests__/unit/addonsManifest.test.ts`, `addonLifecycleEvents.test.ts` |
| Sample | `extras/addons/sample-sdk/` |
