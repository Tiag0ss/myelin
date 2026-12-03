# Sample Task Panel

Demo addon for validating Myelin’s Addon SDK hosts — **add a note on every screen**.

## What it shows

| Surface | What to look for |
|---------|------------------|
| AppShell sidebar **Extensions** | **Sample Notes**, **Sample Status** |
| Every major page / detail / domain modal | Note composer (recent notes + textarea + **Save note**) |
| Task Detail | Field that saves with the task, composer at end of Details, **Sample notes** tab, `tab.checklist` panel |
| Project Detail | **Sample notes** extra tab + Overview-only panel |
| Ticket Detail | Note composer in the sidebar + **Sample notes** tab |
| `/addons/sample-task-panel/notes` | Composer + full notes list |
| `/addons/sample-task-panel/status` | Status ping page |
| Console (dev) | `{entity}:beforeSave` / `afterSave` for all domain forms (task, ticket, project, expense, …) |
| Server logs | `task|ticket:beforeSave` / `afterSave` (with `success`) from `backend/main.js` |

Each saved row stores `HostTarget`, optional `EntityRef` (path / task / ticket), optional `TaskId`, and `Note` in `Addon_SampleTaskPanel_Notes`.

## Enable

1. Run app in development (or `ADDONS_DEV=1`).
2. **Administration → Addons** → turn **Active** on for `sample-task-panel`.
3. If the package was already Active, click **Reload dev addons** (picks up table columns + script).
4. Open the left sidebar → **Extensions**, or any screen’s Sample note panel.

Full docs: [docs/ADDONS.md](../../../docs/ADDONS.md).
