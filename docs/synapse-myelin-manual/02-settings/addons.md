# Addons (extensions) — complete guide

**Audience:** Admin (install / Active / per-user access); operators authoring packages; internal users who see sidebar **Extensions**  
**Access path:** Administration → **Addons** (`/administration?tab=addons`); sidebar **Extensions** when packages contribute menus; addon pages under `/addons/<addon-id>/…`  
**Requires:** `isAdmin` to manage packages. Active addons load for signed-in users who pass each menu/page `when` rule (and are not disabled under **Users**).  
**When missing:** Empty **Extensions** → no addon is **Active**, Active addons registered no menus, or your user was disabled for that package. Customer portal users typically never see Extensions.


## Purpose

Install optional **packages** that extend Myelin screens (panels, fields, tabs, boards, menus, overlays, and optional `Addon_*` tables) **without** changing core product code. Packages talk to a constrained **host API** (`hostApi: 2`) — not arbitrary server mounts or React federation.

```mermaid
flowchart TD
  U[Upload ZIP or unpack under extras/addons] --> I[Installed · Inactive]
  I --> V[Select version]
  V --> A[Turn Active on]
  A --> R[Frontend + optional tables + backend VM]
  R --> E[Sidebar Extensions + screen slots]
  A -->|Users tab| P[Optional per-user disable]
  A -->|turn Active off| X[UI unloads · tables retained]
```


## Concepts (Install ≠ Active)

| Concept | Meaning |
|---------|---------|
| **Install** | ZIP uploaded (or package visible from disk in development). Stored under `data/addons/`. Does **not** run. |
| **Selected version** | Which package version is used **when** Active is on. Choosing a version alone does not load scripts. |
| **Active** | The only switch that loads frontend scripts, contributions, menus, pages, table sync, and optional backend script. |
| **Per-user access** | After Active is on, admins can still hide a package for selected users (**Users** on the Addons row). Missing override = enabled. |
| **hostApi** | Integer in `manifest.json`. Must match the running Myelin host (**currently `2`**). Wrong `hostApi` → package is skipped / upload rejected. |
| **Contribution** | Declarative UI injected into a **target** (screen / modal) + **region** (slot). |
| **Extensions** | Sidebar section for menus registered by Active addons. Hidden when no menus are registered. |

Full developer API reference (every method, event, HTTP route): repository `docs/ADDONS.md`. Authoring helpers: in-app **Downloads** → Myelin Addon SDK VSIX, and optional MCP tools with `?addonSdk=1` — [[07-companions/ide-extensions|IDE extensions]], [[07-companions/remote-mcp|Remote MCP]].


## What Active addons can add (host API 2)

| Kind | What users may see | Example |
|------|--------------------|---------|
| **Screen slots** | Extra panels, fields, buttons, help, badges on pages and modals | Banner under Projects list; note box on Task Detail |
| **Extra tabs** | New tabs on project / customer / task / ticket / admin-style screens | “Sample notes” next to Overview |
| **Boards & data views** | Addon Kanban, Gantt, table, list, chart (addon-supplied data) | Risk board on `project.detail` — **not** a clone of the built-in project Kanban |
| **Extensions menus / pages** | Sidebar entries + pages under `/addons/<id>/…` | Sample Notes / Sample Status |
| **Overlays** | Addon-owned modal or drawer opened from a button | Confirm + form in a drawer |
| **Forms bridge** | Read/write **allowlisted** fields on open entity screens and forms | Prefill ticket title; read task estimate |
| **Navigation helpers** | Jump to a path or open task / ticket / project | “Open related task” button |
| **Optional tables** | `Addon_*` tables owned by the package | `Addon_SampleSdk_Notes` |
| **Optional backend script** | Constrained server hooks on save/lifecycle (no raw SQL from the VM) | Log `task:afterSave` |


## 1 — Open Addons admin

1. Sign in as an admin.
2. Open **Administration → Addons**.
3. Confirm the list shows installed packages (and, in development, unpacked packages under `extras/addons/`).

![Addons admin](../media/docs-settings-addons-admin.png)

> **SCREENSHOT** — Capture Administration → Addons with at least one package, Active checkbox visible (no secrets).
> File to add: `media/docs-settings-addons-admin.png`


## 2 — Install a ZIP

1. Use **Upload ZIP** with a valid package (`manifest.json` + frontend entry; optional tables / backend).
2. The new version is stored **Inactive**.
3. Select **Use version** if more than one version exists.
4. Turn **Active** on only when you are ready for all (non-disabled) users to load it.

Invalid manifests (bad `id`, wrong `hostApi`, unsafe table names) are rejected at upload. Packages built for **hostApi 1** must be rebuilt for **hostApi 2** before they load on current Myelin.


## 3 — Activate and verify (worked example: Sample SDK)

Use the shipped sample when validating a new environment.

| Item | Value |
|------|--------|
| Package folder | `extras/addons/sample-sdk/` |
| Addon id | `sample-sdk` |
| Menus | **Sample SDK** only (under Extensions) |
| Table | `Addon_SampleSdk_Notes` |
| Version | `1.4.2` (one page with `ui.tabs`) |

### Steps

1. Ensure the sample is listed under Administration → Addons (dev: unpacked folder; prod: upload a ZIP of that folder).
2. Turn **Active** on for `sample-sdk`.
3. Hard-refresh the browser (or wait for the runtime loader). If already Active after a code pull, use **Reload dev addons**.
4. Confirm:
   - Left sidebar **Extensions** → **Sample SDK** only
   - Open `/addons/sample-sdk/demos` → **Boards** tab → visible **Kanban** (page uses `ui.tabs`)
   - Open a **project** → **Sample boards** tab → contribute boards
   - Open a **task** → **Prefix title (form)** + **Sample modal**
   - Open **Dashboard**, **Projects**, **Planning**, a **ticket**, etc. → note composer in chrome
   - Type a note → **Save note** → toast
5. Optional: open a task, use the sample field that saves with the task, save the task → confirm toast / row update.
6. Optional: check server logs for backend `task:saved` / `ticket:saved` lines after saves.

If anything is missing, jump to [Common mistakes](#common-mistakes) and [Troubleshooting](#troubleshooting).


## 4 — Per-user access

1. Keep the package **Active** globally.
2. On the Addons row, open **Users**.
3. Disable the addon for specific users (override `IsEnabled=0`).
4. Those users no longer load the package UI, assets, or addon data routes; everyone else keeps it.

Default when no override exists: **enabled** for that user.


## 5 — Disable without deleting data

1. Turn **Active** off.
2. Refresh — Extensions menus and UI contributions disappear.
3. `Addon_*` tables and stored rows **remain** (no DROP on disable).


## 5b — Remove an installed addon

1. On Administration → Addons, open **Remove** for the package (uploaded installs only; pure dev folders show “Dev folder”).
2. Confirm. Myelin turns Active off, deletes all installed versions and package files under `data/addons/`, and clears per-user overrides.
3. `Addon_*` tables and stored rows **remain** (no DROP on remove). Re-upload the ZIP later if you need the package again; table data is still there unless you drop it manually in the DB.


## 6 — Where contributions appear (for admins and authors)

Every instrumented product screen mounts the **full** slot set (`header`, `actions`, all `details.*`, `sidebar`/`fields`, `footer`). Empty slots render **nothing** — you never get a blank “Extensions” box.

Auth / install / SSO / password recovery are **intentionally not** instrumented.

### Everyday pages (examples)

| User goes to… | Contribution target | Typical slot for a banner / board |
|---------------|---------------------|-----------------------------------|
| Dashboard | `dashboard.page` | `header` |
| Projects list | `projects.page` | `header` / `actions` |
| Project detail | `project.detail` | `header`, extra `tabs`, `tab.overview` |
| Planning | `planning.page` | `header` / `actions` |
| Timesheet | `timesheet.page` | `header` |
| Tickets list | `tickets.page` | `header` |
| Ticket detail | `ticket.detail` | `sidebar`, `details.*`, `tabs` |
| Task detail modal | `task.detail` | `details.afterTitle` … `details.end`, `tabs` |
| Customers / apps / products / orgs / users | `*.page` / `*.detail` | same chrome pattern |
| Reporting | `reporting.page` | `header` |
| Administration / Profile / Approvals | `administration.page` / `profile.page` / `approvals.page` | chrome + optional extra tabs |
| Customer portal home | `portal.dashboard` | `header` |

### Domain forms / modals (examples)

| Surface | Target |
|---------|--------|
| Time entry create/edit | `time-entry.form` |
| Call record | `call-record.form` |
| Customer create/edit | `customer.form` |
| Project create (list) | `project.form` |
| Project edit (project page) | `project.edit` |
| Start timer | `timer.start` |
| Expense / memo / ticket create | `expense.form` / `memo.form` / `ticket.form` |
| Admin user / organization | `user.form` / `organization.form` |
| Planning allocation header | `allocation.detail` |
| Reporting task drill-down | `reporting.task` |

### Regions (placement slots)

| Region | Typical use |
|--------|-------------|
| `header` | Banner / help / boards under the page title |
| `actions` | Buttons near page actions |
| `footer` | Footer actions (especially Task / Ticket) |
| `tabs` | Extra tab entries (`type: 'tab'`) |
| `tab.body` | Top of **whichever** tab is active |
| `tab.<tabId>` | Top of one built-in tab only (e.g. `tab.overview`) |
| `details.afterTitle` … `details.end` | Inline on detail forms |
| `sidebar` / `fields` | Ticket sidebar / legacy aliases |

**Thinner tab merging:** Dashboard / Planning / Reporting top tabs and some nested version pickers do not always merge addon `type: 'tab'` into every inner PageTabs. Prefer `header` / `actions` there, or `tab.<id>` only where the host mounts tab bodies (project / customer / task / ticket / profile / administration / approvals).


## 7 — What end users experience

1. After an admin turns a package **Active**, refresh once.
2. If the package registered menus, open sidebar **Extensions** and pick an entry (opens `/addons/…`).
3. On normal Myelin screens, look for extra buttons, panels, fields, or tabs **where the package places them** — there is no separate “addon mode”.
4. Addon Kanban / Gantt / charts show **that package’s** data. They do **not** replace Project → Kanban or Planning → Gantt.
5. If something disappeared for only you, an admin may have disabled the package under Addons → **Users**.


## 8 — Authoring recipes (copy / adapt)

These examples use `window.MyelinAddon` inside `frontend/main.js`. Always wrap work in `register({ setup })` so the host knows which addon is running.

### Minimal package

```text
my-addon/
  manifest.json
  frontend/main.js
  backend/main.js          # optional
  tables/*.json            # optional Addon_* schemas
```

```json
{
  "id": "my-addon",
  "name": "My Addon",
  "version": "1.0.0",
  "hostApi": 2,
  "frontend": { "entry": "frontend/main.js" },
  "permissions": ["/api/addons", "/api/tasks"]
}
```

```js
MyelinAddon.register({
  id: 'my-addon',
  setup() {
    MyelinAddon.registerMenu({
      id: 'my-addon.home',
      label: 'My Addon',
      href: '/addons/my-addon/home',
      section: 'extensions', // or delivery | work | …
      // after: '/products',
      icon: 'Puzzle',
      order: 10,
    });

    MyelinAddon.registerPage({
      path: 'home',
      title: 'My Addon',
      render(el) {
        el.innerHTML = '<p class="text-sm">Hello from My Addon</p>';
        MyelinAddon.ui.button(el, {
          label: 'Toast',
          variant: 'primary',
          onClick() {
            MyelinAddon.ui.toast({ type: 'success', message: 'Works' });
          },
        });
      },
    });
  },
});
```

### Catalog — one `contribute` type each

Values for contribution inputs also land in `ctx.addonFieldValues[id]`.

```js
// button
MyelinAddon.contribute({
  id: 'demo.btn',
  target: 'projects.page',
  region: 'actions',
  type: 'button',
  label: 'Ping',
  variant: 'secondary',
  when: (ctx) => !ctx.isCustomerUser,
  onClick() {
    MyelinAddon.ui.toast({ type: 'info', message: 'Ping' });
  },
});

// link
MyelinAddon.contribute({
  id: 'demo.link',
  target: 'projects.page',
  region: 'header',
  type: 'link',
  label: 'Addon home',
  href: '/addons/my-addon/home',
});

// text / textarea / number / date / datetime
MyelinAddon.contribute({
  id: 'demo.text',
  target: 'task.detail',
  region: 'details.end',
  type: 'text',
  label: 'External ref',
  placeholder: 'ABC-123',
  onChange(ctx, value) {},
});
MyelinAddon.contribute({
  id: 'demo.textarea',
  target: 'task.detail',
  region: 'details.end',
  type: 'textarea',
  label: 'Note',
  onChange(ctx, value) {},
});
MyelinAddon.contribute({
  id: 'demo.number',
  target: 'task.detail',
  region: 'details.afterEffort',
  type: 'number',
  label: 'Risk',
  min: 0,
  max: 100,
  onChange(ctx, value) {},
});
MyelinAddon.contribute({
  id: 'demo.date',
  target: 'task.detail',
  region: 'details.end',
  type: 'date',
  label: 'Review',
  onChange(ctx, value) {},
});
MyelinAddon.contribute({
  id: 'demo.datetime',
  target: 'task.detail',
  region: 'details.end',
  type: 'datetime',
  label: 'Handoff',
  onChange(ctx, value) {},
});

// select / multiselect / radio / checkbox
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
  onChange(ctx, value) {},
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
  onChange(ctx, value) {},
});

// file / json
MyelinAddon.contribute({
  id: 'demo.file',
  target: 'task.detail',
  region: 'details.end',
  type: 'file',
  label: 'Addon file',
  accept: 'image/*,.pdf',
  onChange(ctx, value) {},
});
MyelinAddon.contribute({
  id: 'demo.json',
  target: 'task.detail',
  region: 'details.end',
  type: 'json',
  label: 'Metadata',
  content: '{ "owner": "" }',
  onChange(ctx, value) {},
});

// help / heading / divider / badge / markdown
MyelinAddon.contribute({
  id: 'demo.help',
  target: 'task.detail',
  region: 'details.afterTitle',
  type: 'help',
  content: 'Helper text under the title.',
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
  content: '**Tip:** pin critical projects.',
});

// tab + panel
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
    MyelinAddon.ui.heading(el, 'Notes');
    MyelinAddon.ui.helpText(el, 'Project #' + ((ctx.project && ctx.project.id) || '—'));
  },
});
MyelinAddon.contribute({
  id: 'demo.panel',
  target: 'project.detail',
  region: 'tab.overview',
  type: 'panel',
  render(el) {
    el.innerHTML = '';
    MyelinAddon.ui.markdown(el, 'Only on **Overview**.');
  },
});

// boards (addon data — not native Planning/Kanban)
MyelinAddon.contribute({
  id: 'demo.kanban',
  target: 'project.detail',
  region: 'header',
  type: 'kanban',
  columns: [
    { id: 'open', label: 'Open' },
    { id: 'done', label: 'Done' },
  ],
  items: [{ id: 'i1', columnId: 'open', title: 'Vendor risk' }],
  onItemMove(ctx, payload) {},
});
MyelinAddon.contribute({
  id: 'demo.gantt',
  target: 'project.detail',
  region: 'header',
  type: 'gantt',
  scale: 'week',
  items: [
    { id: 'g1', label: 'Discovery', start: '2026-12-01', end: '2026-12-10' },
  ],
  onItemResize(ctx, payload) {},
});
MyelinAddon.contribute({
  id: 'demo.table',
  target: 'projects.page',
  region: 'header',
  type: 'table',
  gridEnhancer: true, // default; set false to skip GlobalGridEnhancer
  columns: [
    { id: 'name', label: 'Name' },
    { id: 'owner', label: 'Owner' },
  ],
  rows: [{ id: 'r1', cells: { name: 'Alpha', owner: 'Ada' } }],
  rowActions: [
    { id: 'edit', label: 'Edit', icon: 'Pencil' },
    { id: 'delete', label: 'Delete', icon: 'Trash2', variant: 'danger' },
  ],
  onRowAction(ctx, { actionId, rowId }) {},
});
MyelinAddon.contribute({
  id: 'demo.list',
  target: 'projects.page',
  region: 'header',
  type: 'list',
  items: [{ id: 'l1', title: 'Follow up', subtitle: 'Friday', badge: 'Open' }],
  rowActions: [{ id: 'view', label: 'View', icon: 'Eye' }],
  onRowAction(ctx, { actionId, itemId }) {},
});
MyelinAddon.contribute({
  id: 'demo.chart',
  target: 'project.detail',
  region: 'header',
  type: 'chart',
  showKindPicker: true,
  chart: {
    kind: 'bar', // bar | line | donut
    labels: ['Mon', 'Tue'],
    series: [{ name: 'Hours', values: [2, 5] }],
  },
  onKindChange(ctx, { kind }) {},
});
```

**Events:** boards/widgets expose both **callbacks** (`onItemMove`, `onRowAction`, …) and **bus** names (`kanban:itemMove`, `table:rowAction`, `metric:click`, `tree:select`, …). Entity saves use `{entity}:beforeSave` / `afterSave`. Field widgets and buttons are callback-only unless you `MyelinAddon.emit` yourself. Full matrix: [docs/ADDONS.md](../../ADDONS.md) → “Callback vs bus event matrix”.

**Widgets (hostApi 2):** `emptyState` (title/body/CTAs), `metric` (KPI strip), `tree` (`parentId` hierarchy), `timeline` (activity feed) — also as `MyelinAddon.ui.*`.

### Catalog — `MyelinAddon.ui.*` (custom layout inside panel / page / overlay)

```js
MyelinAddon.contribute({
  id: 'demo.ui-kit',
  target: 'task.detail',
  region: 'details.end',
  type: 'panel',
  render(el) {
    el.innerHTML = '';
    MyelinAddon.ui.heading(el, 'UI kit');
    MyelinAddon.ui.helpText(el, 'No window.alert / confirm.');
    MyelinAddon.ui.divider(el);
    MyelinAddon.ui.badge(el, { label: 'Draft', variant: 'secondary' });
    MyelinAddon.ui.markdown(el, 'Supports **bold**.');
    MyelinAddon.ui.link(el, { label: 'Docs', href: '/docs' });
    MyelinAddon.ui.textField(el, { label: 'Title', onChange() {} });
    MyelinAddon.ui.numberField(el, { label: 'Qty', value: 1, onChange() {} });
    MyelinAddon.ui.dateField(el, { label: 'Day', onChange() {} });
    MyelinAddon.ui.dateField(el, { label: 'When', includeTime: true, onChange() {} });
    MyelinAddon.ui.textarea(el, { label: 'Notes', onChange() {} });
    MyelinAddon.ui.select(el, {
      label: 'Priority',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'high', label: 'High' },
      ],
      onChange() {},
    });
    MyelinAddon.ui.multiselect(el, {
      label: 'Labels',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
      onChange() {},
    });
    MyelinAddon.ui.radioGroup(el, {
      label: 'Channel',
      name: 'demo-ch',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
      onChange() {},
    });
    MyelinAddon.ui.checkbox(el, { label: 'OK', onChange() {} });
    MyelinAddon.ui.file(el, { label: 'File', accept: '.pdf', onChange() {} });
    MyelinAddon.ui.jsonField(el, { label: 'JSON', value: { ok: true }, onChange() {} });
    MyelinAddon.ui.button(el, {
      label: 'Confirm',
      variant: 'primary',
      async onClick() {
        const ok = await MyelinAddon.ui.confirm({
          title: 'Continue?',
          message: 'Host confirm modal',
        });
        if (ok) MyelinAddon.ui.toast({ type: 'success', message: 'Done' });
      },
    });
  },
});
```

### Modal / drawer + navigation

```js
MyelinAddon.contribute({
  id: 'demo.modal',
  target: 'projects.page',
  region: 'actions',
  type: 'button',
  label: 'Open modal',
  onClick() {
    const dlg = MyelinAddon.ui.modal({
      title: 'Addon modal',
      size: 'md', // sm | md | lg | xl
      render(body) {
        MyelinAddon.ui.helpText(body, 'Addon-owned overlay.');
        MyelinAddon.ui.button(body, {
          label: 'Close',
          onClick: () => dlg.close(),
        });
      },
    });
  },
});

MyelinAddon.contribute({
  id: 'demo.drawer',
  target: 'timesheet.page',
  region: 'actions',
  type: 'button',
  label: 'Tips',
  onClick() {
    MyelinAddon.ui.drawer({
      title: 'Timesheet tips',
      size: 'lg',
      render(body) {
        MyelinAddon.ui.markdown(body, '1. Prefer daily entries\n2. Link work to a task');
      },
    });
  },
});

MyelinAddon.navigate('/projects');
MyelinAddon.openTask(123);
MyelinAddon.openTicket(456);
MyelinAddon.openProject(789);
```

### Form bridge + save lifecycle

Allowlisted fields only (task / ticket / project detail, domain forms, …). List pages with no form expose an empty list.

```js
MyelinAddon.contribute({
  id: 'demo.prefix-title',
  target: 'task.detail',
  region: 'actions',
  type: 'button',
  label: 'Prefix title',
  onClick() {
    MyelinAddon.form.listFields(); // [{ name, writable, … }]
    const name = MyelinAddon.form.getField('taskName');
    const result = MyelinAddon.form.setField(
      'taskName',
      '[Addon] ' + String(name || '')
    );
    if (!result.ok) {
      MyelinAddon.ui.toast({ type: 'error', message: result.reason || 'Failed' });
      return;
    }
    MyelinAddon.ui.toast({ type: 'success', message: 'Title updated in the form' });
  },
});

MyelinAddon.form.subscribe('taskName', (name, value) => {});
MyelinAddon.form.subscribe('*', (name, value) => {});

MyelinAddon.on('task:afterSave', (payload) => {
  if (!payload.success) return;
  // persist addonFieldValues / addonData here
});
```

### Optional `Addon_*` table + `addonData`

Table JSON lives under `tables/` and must be named with the addon key token (e.g. `Addon_MyAddon_Notes` for `my-addon`). Synced when Active turns on; **never DROP** on disable.

```js
const rows = await MyelinAddon.api.addonData.list('Addon_MyAddon_Notes', {
  limit: 20,
});
await MyelinAddon.api.addonData.create('Addon_MyAddon_Notes', {
  Note: 'Hello',
  HostTarget: 'projects.page',
});
```

### Optional backend VM

```js
MyelinAddonBackend.register({
  id: 'my-addon',
  setup() {
    MyelinAddonBackend.onServerEvent('task:afterSave', (payload) => {
      MyelinAddonBackend.log.info('task afterSave', {
        success: payload.success,
        taskId: payload.taskId,
      });
    });
  },
});
```

No `require` / `process` inside the VM. Prefer designed data APIs — not raw SQL handles.


## 9 — Development / reload

Operators developing packages locally:

1. Place the package under `extras/addons/<addon-id>/` (same layout as a ZIP).
2. Ensure `NODE_ENV=development` or `ADDONS_DEV=1` (optional `ADDONS_DEV_PATH`) — [[06-install-and-ops/environment-variables|Environment variables]].
3. Set `manifest.json` → `"hostApi": 2`.
4. Turn **Active** on for that key.
5. Use **Reload dev addons** after editing scripts or table JSON (or rely on filesystem watch debounce).
6. Optional: install the **Myelin Addon SDK** VSIX from Downloads for wizards, validate, and ZIP packaging — [[07-companions/ide-extensions|IDE extensions]].

Production without `ADDONS_DEV` loads **only** installed packages under `data/addons/`.

### Package → ship checklist

1. Validate `manifest.json` (`hostApi: 2`, safe `id`, table names).
2. Zip the folder (include `manifest.json`, `frontend/`, optional `backend/` + `tables/`).
3. Upload on the target environment → **Use version** → **Active**.
4. Smoke-test Extensions menus + one page slot + one form save path.


## Tips

- Treat Active like a production feature flag for third-party UI — test Inactive install first.  
- Permissions for addon HTTP calls use package `permissions[]` prefixes plus normal session auth.  
- Task field contributions should persist on successful `task:afterSave` when the sample pattern is used.  
- Addon Kanban/Gantt show **that package’s** data; they do not replace the project Kanban or Planning Gantt tabs.  
- Prefer `header` / `actions` for boards on list pages; use `details.*` when the contribution should sit next to native fields.  
- Use `when: (ctx) => !ctx.isCustomerUser` (or similar) so portal users do not see internal tools.


## Common mistakes

- Expecting upload alone to show UI — **Active** must be on.  
- Confusing **Use version** with Active.  
- Looking for Addons under System Settings → Features — it is its own Administration tab.  
- Assuming disable deletes `Addon_*` tables — it does not.  
- Installing an old ZIP with `hostApi: 1` on a host that requires `2` — update the package.  
- Contributing outside `register({ setup })` — host throws “No active addon context”.  
- Wrong `target` / `region` strings — contribution never appears (check the matrix above).  
- Expecting addon boards to drive native Planning/Kanban — they are separate custom-data views.  
- Calling `setField` for a name that is not allowlisted or not writable — returns `{ ok: false, reason }`.


## Troubleshooting

| Symptom | Likely cause | What to try |
|---------|----------------|-------------|
| Package listed, no UI | Active off | Turn Active on; hard-refresh |
| No **Extensions** section | No menus, or not Active / user disabled | Confirm menus in package; check **Users** |
| Sample composer missing on a screen | Package outdated or not Active | Reload / re-upload sample; confirm `hostApi: 2` |
| Dev edits ignored | Cache / no reload | **Reload dev addons**; confirm Active |
| Contribution never appears | Bad target/region or `when` false | Match matrix; temporarily remove `when` |
| `addonData` 403 | Wrong table name or user disabled | Must be `Addon_<KeyToken>_…`; check Users |
| Backend silent | VM error | Server logs; no `require`/`process` |
| Form bridge empty | List page / no form open | Open an entity screen or domain modal |

Repository developer troubleshooting table: `docs/ADDONS.md` → Troubleshooting.


## Done criteria

- You can upload or see a package, leave it Inactive, then turn Active on and see Extensions (or confirm the package has no menus).  
- Turning Active off removes Extensions contributions without dropping addon tables.  
- Packages that fail `hostApi` checks are rejected or do not load.  
- With Sample SDK Active, you can save a note from Dashboard and from Task Detail, and open Sample Notes / Sample Status from Extensions.  
- Authors can copy a recipe from this page into `frontend/main.js` and see it on the matching screen after Active + refresh.


## Related

- [[01-getting-started/navigation|Navigation]] (Extensions section)
- [[02-settings/feature-toggles-overview|Feature flags]] (Addons are not Features flags)
- [[06-install-and-ops/environment-variables|Environment variables]] (`ADDONS_DEV*`)
- [[07-companions/ide-extensions|IDE extensions]] (Addon SDK VSIX)
- [[07-companions/remote-mcp|Remote MCP]] (`?addonSdk=1`)
- [[05-reference/glossary|Glossary]]
- Repository `docs/ADDONS.md` (full SDK API)
- Sample package `extras/addons/sample-sdk/`
