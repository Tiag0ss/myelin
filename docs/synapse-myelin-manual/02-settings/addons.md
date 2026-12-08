# Addons (extensions)

**Audience:** Admin (install / Active); internal users (sidebar Extensions when an addon is Active)  
**Access path:** Administration → **Addons** (`/administration?tab=addons`); sidebar **Extensions** when packages contribute menus  
**Requires:** `isAdmin` to manage packages. Active addons load for all signed-in users who pass each menu/page `when` rule.  
**When missing:** Empty **Extensions** section → no addon is **Active**, or Active addons registered no menus. Customer portal users typically never see Extensions.


## Purpose

Install optional **packages** that extend Myelin screens (panels, fields, tabs, boards, menus, overlays, and optional `Addon_*` tables) without changing core product code. Packages are constrained by the **host API** — not arbitrary server mounts.

```mermaid
flowchart TD
  U[Upload ZIP or unpack under extras/addons] --> I[Installed · Inactive]
  I --> V[Select version]
  V --> A[Turn Active on]
  A --> R[Frontend + optional tables + backend VM]
  R --> E[Sidebar Extensions + screen slots]
  A -->|turn Active off| X[UI unloads · tables retained]
```


## Concepts (Install ≠ Active)

| Concept | Meaning |
|---------|---------|
| **Install** | ZIP uploaded (or package visible from disk in development). Stored under `data/addons/`. Does **not** run. |
| **Selected version** | Which package version is used **when** Active is on. Choosing a version alone does not load scripts. |
| **Active** | The only switch that loads frontend scripts, contributions, menus, pages, table sync, and optional backend script. |
| **hostApi** | Integer in the package `manifest.json`. Must match the running Myelin host (**currently `2`**). Wrong `hostApi` → package is skipped / upload rejected. |

Developer package layout, contribution targets, and APIs: repository guide `docs/ADDONS.md` (not duplicated here). Authoring helpers: in-app **Downloads** → Myelin Addon SDK VSIX, and optional MCP tools with `?addonSdk=1` — [[07-companions/ide-extensions|IDE extensions]], [[07-companions/remote-mcp|Remote MCP]].


## What Active addons can add (host API 2)

| Kind | What users may see |
|------|--------------------|
| **Screen slots** | Full contribution region set (`header`, `actions`, `details.*`, `footer`, tabs, …) on **every** instrumented page and modal — empty slots stay invisible |
| **Boards & data views** | Addon-supplied Kanban, Gantt, tables, lists, and simple charts can land on any of those screens (custom data — not a clone of the built-in project/planning boards) |
| **Extensions menus / pages** | Sidebar **Extensions** entries and pages under `/addons/<addon-id>/…` |
| **Overlays** | Addon-owned modal or drawer content opened from a contribution |
| **Forms bridge** | Addons may read/write **allowlisted** fields on open entity screens and forms (task, ticket, project/customer/app/product/org/user detail, time entry, expense, memo, …) via `MyelinAddon.form.*` — not the entire internal screen model. List pages with no form still expose an empty field list. |
| **Navigation helpers** | Open a task, ticket, or project, or jump to an in-app path |
| **Optional tables** | `Addon_*` tables owned by the package |
| **Optional backend script** | Constrained server hooks on save/lifecycle events (no raw SQL from the VM) |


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
4. Turn **Active** on only when you are ready for all users to load it.

Invalid manifests (bad `id`, wrong `hostApi`, unsafe table names) are rejected at upload. Packages built for **hostApi 1** must be rebuilt for **hostApi 2** before they load on current Myelin.


## 3 — Activate and verify

1. Turn **Active** on for the package.
2. Hard-refresh the browser (or wait for the runtime loader).
3. Check:
   - Left sidebar **Extensions** (menus the package registered)
   - Contribution slots on screens the package targets (panels/fields/tabs/boards) — empty slots stay invisible
   - Optional addon pages under `/addons/<addon-id>/…`
4. Open a domain form (task, ticket, project, …) if the package listens to save lifecycle events (`beforeSave` / `afterSave`) or uses the form field bridge.

Sample package shipped for validation: `extras/addons/sample-task-panel/` (Sample Notes / Sample Status).


## 4 — Disable without deleting data

1. Turn **Active** off.
2. Refresh — Extensions menus and UI contributions disappear.
3. `Addon_*` tables and stored rows **remain** (no DROP on disable).


## 5 — Development / reload

Operators developing packages locally:

1. Place the package under `extras/addons/<addon-id>/` (same layout as a ZIP).
2. Ensure `NODE_ENV=development` or `ADDONS_DEV=1` (optional `ADDONS_DEV_PATH`) — [[06-install-and-ops/environment-variables|Environment variables]].
3. Set `manifest.json` → `"hostApi": 2`.
4. Turn **Active** on for that key.
5. Use **Reload dev addons** after editing scripts or table JSON (or rely on filesystem watch debounce).
6. Optional: install the **Myelin Addon SDK** VSIX from Downloads for wizards, validate, and ZIP packaging — [[07-companions/ide-extensions|IDE extensions]].

Production without `ADDONS_DEV` loads **only** installed packages under `data/addons/`.


## Tips

- Treat Active like a production feature flag for third-party UI — test Inactive install first.  
- Permissions for addon HTTP calls use package `permissions[]` prefixes plus normal session auth.  
- Task field contributions should persist on successful `task:afterSave` when the sample pattern is used.  
- Addon Kanban/Gantt show **that package’s** data; they do not replace the project Kanban or Planning Gantt tabs.


## Common mistakes

- Expecting upload alone to show UI — **Active** must be on.  
- Confusing **Use version** with Active.  
- Looking for Addons under System Settings → Features — it is its own Administration tab.  
- Assuming disable deletes `Addon_*` tables — it does not.  
- Installing an old ZIP with `hostApi: 1` on a host that requires `2` — update the package.


## Done criteria

- You can upload or see a package, leave it Inactive, then turn Active on and see Extensions (or confirm the package has no menus).  
- Turning Active off removes Extensions contributions without dropping addon tables.  
- Packages that fail `hostApi` checks are rejected or do not load.


## Related

- [[01-getting-started/navigation|Navigation]] (Extensions section)
- [[02-settings/feature-toggles-overview|Feature flags]] (Addons are not Features flags)
- [[06-install-and-ops/environment-variables|Environment variables]] (`ADDONS_DEV*`)
- [[07-companions/ide-extensions|IDE extensions]] (Addon SDK VSIX)
- [[07-companions/remote-mcp|Remote MCP]] (`?addonSdk=1`)
- [[05-reference/glossary|Glossary]]
