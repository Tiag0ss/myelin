# Sample Task Panel

Demo addon for validating Myelin’s Addon SDK — **one Extensions menu** with every example, plus note composers on host screens.

## What it shows

| Surface | What to look for |
|---------|------------------|
| AppShell sidebar **Extensions** | **Sample Task Panel** only → `/addons/sample-task-panel/demos` |
| `/addons/sample-task-panel/demos` | **`ui.tabs`**: Status · Notes · Overlays · Boards (nested: Kanban / Gantt / Table / List / Chart) · Form bridge |
| Every major page / detail / domain modal | Note composer (recent notes + textarea + **Save note**) |
| Task Detail | Field that saves with the task, composer at end of Details, **Sample notes** tab; actions **Prefix title (form)** + **Sample modal** |
| Project Detail → **Sample boards** tab | `contribute()` kanban / gantt / table / list / chart |
| Projects list | Actions: **Sample modal**, **Sample drawer**, **Sample demos** |
| Ticket Detail | Note composer in the sidebar + **Sample notes** tab |
| Console (dev) | `{entity}:beforeSave` / `afterSave`; form `subscribe('*')`; `kanban:itemMove` |
| Server logs | `task\|ticket:beforeSave` / `afterSave` from `backend/main.js` |

Each saved row stores `HostTarget`, optional `EntityRef`, optional `TaskId`, and `Note` in `Addon_SampleTaskPanel_Notes`.

### hostApi 2 quick map

| API | Where in this sample |
|-----|----------------------|
| `ui.tabs` | Extensions → Sample Task Panel (page chrome) |
| `ui.kanban` / `gantt` / `table` / `list` / `chart` | Demos → **Boards** sub-tabs; Chart: bar/line/donut picker + fixed examples |
| `contribute` boards | Project Detail → **Sample boards** tab (table/list row actions + toasts) |
| Board controllers (`setItems` / `setSeries`) | Demos page buttons |
| `ui.modal` / `ui.drawer` | Demos page + Projects / Task actions |
| `form.*` | Demos → **Form bridge** (explainer + live probe); real write on Task Detail → **Prefix title (form)** |
| `navigate` / `i18n` | Demos page section 3 |

## Enable

1. Run app in development (or `ADDONS_DEV=1`).
2. **Administration → Addons** → turn **Active** on for `sample-task-panel`.
3. If already Active after a pull, click **Reload dev addons**.
4. Sidebar → **Extensions** → **Sample Task Panel**.

Full docs: [docs/ADDONS.md](../../../docs/ADDONS.md).
