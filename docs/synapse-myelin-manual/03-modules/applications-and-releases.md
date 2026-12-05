# Applications and releases — complete guide

**Audience:** Manager, End user with application access; Admin for org-wide setup
**Access:** Sidebar → Applications (`/applications`); detail `/applications/:id?tab=…`
**Requires:** Signed-in internal user with access to the applications list. **Not** a Features flag.
**When disabled / missing:** Missing menu = permissions/nav — not a module toggle.


Applications are the software products you build or maintain (distinct from org **Products** bundles — [[03-modules/products|Products]]). **Versions (releases)** hold patch notes, dates, and linked tasks. Export PDFs for release communication. When several apps ship together, use the product **release wizard** on [[03-modules/products|Products]] to create or link application versions and assign tasks in one flow.

```mermaid
flowchart TD
  App[Application] --> Ver[Versions / releases]
  Ver --> Tasks[Linked tasks]
  Ver --> PDF1[Single version PDF]
  App --> PDF2[Date-range PDF]
  Tasks --> Ready[Release readiness]
```

```mermaid
flowchart LR
  Cust[Customers] --> App
  Proj[Projects] --> App
  Task[Task] --> App
  Task --> Ver
```

## 1 — Applications list

1. Open **Applications**.
2. Browse cards/table. On phone, grid view is forced; view toggle may hide below `sm`.
3. Create / edit when you have manage permission.
4. Cards show the uploaded image or a package icon fallback.

### Application fields

| Field | Notes |
|-------|--------|
| Name | Required |
| Description | Rich text |
| Repository URL | Optional source link |
| Organization | Owning org |
| Customer-specific | Flag when the app is client-specific |
| Image | **Upload only** (PNG/JPEG/WebP/SVG) to `/uploads/applications/…` — no external image URL field |
| Customers | Searchable multi-select (many-to-many) |

![Applications list](../media/docs-applications-list.png)

> **SCREENSHOT** — Capture applications with images.
> File to add: `media/docs-applications-list.png`


## 2 — Application detail tabs

Sidebar/tabs persist in `?tab=` so refresh keeps the panel:

| Tab | Purpose |
|-----|---------|
| **Overview** | Description, image, customers, metadata |
| **Versions** | Release list + selected version detail |
| **Commits** | Commit history; membership branches (not only tip branches) for filters/badges when building notes |
| **Agent docs** | Application MCP skills & rules — archive / unarchive / delete ([[07-companions/remote-mcp|Remote MCP]]) |

1. Open an application.
2. Switch tabs; confirm the URL updates with `?tab=`.
3. On phone, Versions may stack the list above the detail panel.


## 3 — Versions (releases)

1. Open **Versions**.
2. Create a version:

| Field | Notes |
|-------|--------|
| Version number | e.g. `1.4.0` |
| Version name | Optional marketing name |
| Status | Org-configurable application version statuses (Organization → Status & priorities); optional linked **task status** |
| Release date | Used in PDFs and sorting |
| Patch notes | Rich text **with images** |
| Customer-specific | Optional flag |

3. **Link tasks** to the version. The picker defaults to tasks from projects associated with the application; search can expand to **all organization tasks**. Optionally show tasks already linked to versions. Rows show ticket/board id (opens in a new tab when linked) and current app/version. If a task belongs to another application, confirm before reassigning. `ReleaseVersionId` / `ApplicationId` are set on save.
4. Build **patch notes** from selected tasks and/or commits when offered (structured HTML: headings, lists, images). Task bullets use `[KEY] Task name` when a ticket/board key exists. Commit pickers can show **membership branches** and optionally commits already linked to other versions.
5. When Administration enables task-status sync, changing a version status asks whether to update linked tasks to the mapped task status.
6. Unlink or reassign according to your release process before freezing notes.

![Release detail](../media/docs-releases-detail.png)

> **SCREENSHOT** — Capture version fields and linked tasks.
> File to add: `media/docs-releases-detail.png`


## 4 — Patch notes PDF export

### Single version — Print to PDF

1. Open a version → **Print to PDF**.
2. PDF includes:
   - Application name, version number, release date (header)
   - Patch notes rendered from HTML (images resolved at print time)
   - Linked tasks with status / priority / assignee

### Date-range — Print Date Range

1. Choose start and end dates.
2. Aggregates all releases in range.
3. Each release in its own section; sorted by release date; page breaks between releases.

### Image sources in notes

| Source | Example |
|--------|---------|
| Inline base64 | `data:image/...;base64,...` |
| Local uploads | `/uploads/...` paths |
| External URLs | `http://` / `https://` |

![Release PDF export](../media/docs-releases-pdf.png)

> **SCREENSHOT** — Capture export action on a release.
> File to add: `media/docs-releases-pdf.png`


## 5 — Link from projects, tasks, and customers

| Surface | How it connects |
|---------|-----------------|
| Projects | Associate applications on project create/settings |
| Tasks | Pick application + version when Task Form Visibility shows those fields |
| Customers | Many-to-many on the application (and customer apps list) |
| Release readiness | [[04-workflows/release-readiness|Release readiness]] |

AI-assisted patch-notes improvement may appear when **`aiAssistantEnabled`** and a provider are configured — see [[08-ai-assistant/widget-usage|AI widget usage]].


## 6 — Tips and mistakes

- Upload an application image before demos — cards look empty without it.
- Link tasks to a version **before** exporting PDF so the task list is complete.
- Do not paste secrets or internal URLs into patch notes; PDFs are often shared externally.
- There is no `applicationsEnabled` flag — if the menu is missing, check permissions/nav.
- `frontpageEnabled` only affects the public landing page, not Applications.

## Related

- [[03-modules/products|Products]]
- [[03-modules/projects-and-tasks|Projects and tasks]]
- [[03-modules/customers-and-portal|Customers & portal]]
- [[03-modules/create-and-complete-task|Create & complete a task]]
- [[04-workflows/release-readiness|Release readiness]]
- [[07-companions/remote-mcp|Remote MCP]]
- [[08-ai-assistant/widget-usage|AI widget usage]]
- [[02-settings/task-form-visibility|Task form field visibility]]
