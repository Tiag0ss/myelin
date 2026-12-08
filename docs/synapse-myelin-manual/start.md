# Myelin manual (Synapse vault)

**Manual version:** 1.6.0  
**Date:** 2026-12-08  
**Language:** English

This vault is the end-user and operator guide for **Myelin**. Import the ZIP into a Synapse vault, then replace screenshot placeholders under `media/` with real PNGs.

Core how-tos include **Mermaid** diagrams (`mermaid` fenced code blocks). Synapse renders them in the note body after import. Do **not** start Mermaid node labels with `/` (e.g. use `WH[api/webhooks/…]`, not `WH[/api/webhooks/…]`) — Synapse treats that as a broken wiki path.

## Accuracy note

Feature flags are **only** the switches under Administration → System Settings → Features / AI (and Outlook calendar enable). Planning, Timesheet, Call Records, and Work Summary are **not** toggled there — they use permissions (or are always in the shell for eligible users). See [[01-getting-started/what-you-see-depends-on-settings|What you see depends on settings]] and [[02-settings/feature-toggles-overview|Feature flags]].

Truth sources for this vault: `docs/FEATURES.md`, `docs/ADDONS.md`, `docs/ROLE_PERMISSIONS.md`, `README.md`, `Dockerfile`, `docker-compose.yml`.

## Suggested reading order

```mermaid
flowchart TD
  R[choose-your-role] --> S[what-you-see-depends-on-settings]
  S --> N[navigation / first-login]
  N --> F[feature-toggles-overview]
  F --> M[03-modules core]
  M --> W{How does work start?}
  W -->|Internal task| TF[task-first-delivery]
  W -->|Support ticket| TK[ticket-to-delivery]
  W -->|Jira / CSV / Git / email| IM[import-first-delivery]
  TF --> P[planning · timers · planned-vs-actual]
  TK --> P
  IM --> P
  P --> X[release-readiness / reporting]
  X --> Ref[05-reference as needed]
  Ref --> Ops[06-install-and-ops if you run the instance]
  Ops --> Comp[07-companions / 08-ai-assistant]
```

### Path A — New internal user (1–2 hours)

1. [[01-getting-started/choose-your-role|Choose your role]]
2. [[01-getting-started/what-you-see-depends-on-settings|What you see depends on settings]]
3. [[01-getting-started/first-login|First login]] → [[01-getting-started/navigation|Navigation]] → [[01-getting-started/global-search|Global search]]
4. [[03-modules/dashboard|Dashboard]]
5. [[03-modules/projects-and-tasks|Projects and tasks]] (plus create-* notes if present)
6. [[04-workflows/task-first-delivery|Task-first delivery]]
7. [[03-modules/timesheet-and-timers|Timesheet & timers]] + [[04-workflows/timer-context-switch|Timer context switch]]
8. [[05-reference/best-practices|Best practices]]

### Path B — Manager / planner

1. Path A through Dashboard
2. [[03-modules/planning|Planning]]
3. [[04-workflows/planned-vs-actual|Planned vs actual]]
4. [[03-modules/approvals|Approvals]] · [[03-modules/reporting|Reporting]]
5. [[04-workflows/release-readiness|Release readiness]]
6. [[05-reference/permissions-matrix|Permissions matrix]]

### Path C — Support / tickets

1. Path A orientation
2. [[02-settings/feature-toggles-overview|Feature flags]] (`internalTicketsEnabled`)
3. [[03-modules/tickets|Tickets]] · [[03-modules/customers-and-portal|Customers & portal]]
4. [[04-workflows/ticket-to-delivery|Ticket to delivery]]
5. Optional Jira: [[04-workflows/jira-sync|Jira sync]] · [[03-modules/jira-boards-and-tickets|Jira boards & tickets]]

### Path D — Integrations / import-heavy teams

1. [[03-modules/integrations|Integrations]]
2. [[04-workflows/import-first-delivery|Import-first delivery]]
3. [[04-workflows/jira-sync|Jira sync]] · [[04-workflows/email-to-task|Email to task]]
4. [[07-companions/ide-extensions|IDE extensions]] · [[07-companions/tampermonkey|Tampermonkey]] · [[07-companions/remote-mcp|Remote MCP]]

### Path D2 — Products & multi-app releases

1. [[03-modules/applications-and-releases|Applications & releases]]
2. [[03-modules/products|Products]]
3. [[04-workflows/release-readiness|Release readiness]]

### Path E — Operator (install & run)

1. [[06-install-and-ops/environment-variables|Environment variables]]
2. [[06-install-and-ops/docker-and-health|Docker & health]] **or** [[06-install-and-ops/local-development|Local development]]
3. [[06-install-and-ops/install-wizard|Install wizard]]
4. [[06-install-and-ops/deploy-checklist|Deploy checklist]]
5. Optional: [[06-install-and-ops/redis|Redis]] · [[06-install-and-ops/sso-for-companions|SSO for companions]] · [[06-install-and-ops/schema|Database schema]]
6. [[02-settings/feature-toggles-overview|Feature flags]] → [[08-ai-assistant/admin-configuration|AI admin configuration]]
7. Optional extensions: [[02-settings/addons|Addons]]

### Path F — AI assistant

1. [[08-ai-assistant/admin-configuration|AI admin configuration]]
2. [[08-ai-assistant/widget-usage|AI widget usage]]
3. [[08-ai-assistant/troubleshooting|AI troubleshooting]]

## Core how-tos (most used)

```mermaid
flowchart LR
  C[Customer] --> P[Project]
  P --> T[Task]
  J[Jira board / ticket] --> T
  T --> Plan[Planning]
  T --> Done[Complete]
  Plan --> Done
```

| Topic | Note |
|-------|------|
| Create customer | [[03-modules/create-customer|Create a customer]] |
| Create project | [[03-modules/create-project|Create a project]] |
| Task create → complete | [[03-modules/create-and-complete-task|Create & complete a task]] |
| Jira boards & tickets | [[03-modules/jira-boards-and-tickets|Jira boards & tickets]] |
| Planning (split, multi-alloc, replan) | [[03-modules/planning|Planning]] |
| Task-first playbook | [[04-workflows/task-first-delivery|Task-first delivery]] |
| Ticket → delivery | [[04-workflows/ticket-to-delivery|Ticket to delivery]] |
| Import-first playbook | [[04-workflows/import-first-delivery|Import-first delivery]] |

## Vault map

| Section | For |
|---------|-----|
| [[01-getting-started/navigation|Navigation]] | First login and UI orientation |
| [[02-settings/profile|Profile]] | Profile, prefs, org settings |
| [[02-settings/feature-toggles-overview|Feature flags]] | Real System Settings feature flags |
| [[02-settings/addons|Addons]] | Install / Active packages · sidebar Extensions |
| [[03-modules/projects-and-tasks|Projects and tasks]] | Day-to-day modules |
| [[04-workflows/task-first-delivery|Task-first delivery]] | Branched playbooks |
| [[05-reference/glossary|Glossary]] | Glossary, permissions, FAQ, exports |
| [[06-install-and-ops/install-wizard|Install wizard]] | Install, Docker, env, deploy, Redis, schema |
| [[07-companions/desktop-app|Desktop app]] | Desktop, IDE Kanban, Tampermonkey, Remote MCP |
| [[03-modules/products|Products]] | Product bundles over applications |
| [[07-companions/remote-mcp|Remote MCP]] | Cursor MCP + agent skills/rules |
| [[08-ai-assistant/admin-configuration|AI admin configuration]] | AI admin + widget |

## Workflow index

| Workflow | Note |
|----------|------|
| Task-first delivery | [[04-workflows/task-first-delivery|Task-first delivery]] |
| Ticket to delivery | [[04-workflows/ticket-to-delivery|Ticket to delivery]] |
| Import-first delivery | [[04-workflows/import-first-delivery|Import-first delivery]] |
| Planned vs actual | [[04-workflows/planned-vs-actual|Planned vs actual]] |
| Release readiness | [[04-workflows/release-readiness|Release readiness]] |
| Timer context switch | [[04-workflows/timer-context-switch|Timer context switch]] |
| Global project governance | [[04-workflows/global-project-governance|Global project governance]] |
| Jira sync | [[04-workflows/jira-sync|Jira sync]] |
| Email to task | [[04-workflows/email-to-task|Email to task]] |

## Rebuild the ZIP after adding screenshots

```bash
./scripts/pack-synapse-myelin-docs.sh
```

Import `docs/synapse-myelin-manual.zip` into Synapse (**Import ZIP**). Max size 20 MB.

![Documentation hub (optional)](media/docs-manual-hub.png)

> **SCREENSHOT** — Optional: capture Synapse vault tree after import, or Myelin /docs page.
> File to add: `media/docs-manual-hub.png`
