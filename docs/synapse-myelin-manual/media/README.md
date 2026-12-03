# Screenshot media checklist

Drop PNG screenshots into this folder using the exact filenames below. Until a file exists, Synapse will show a broken image after ZIP import — that is intentional.

**Suggested capture:** 1280–1920px wide, UI in English, no real passwords/tokens/PII.

## Privacy before capture

1. **Database labels** — run a dry-run, then apply (backup first):

```bash
pnpm run db:anonymize-demo
pnpm run db:anonymize-demo:apply
# users only (usernames + emails): pnpm run db:anonymize-demo:users
```

Script: `scripts/anonymize-demo-data.mjs` (orgs, customers, projects, tasks, tickets, apps, products, **all usernames/emails**, calls, memos, expenses, comments, email queue, company name). Primary admin login becomes `admin` / `admin@example.invalid`.

2. **Outlook / Graph calendar** — event titles are **not** in MySQL. Only needed if Graph/Outlook is connected and personal events appear on Dashboard/Planning: evaluate `scripts/docs-obfuscate-outlook-in-page.js` (CDP `Runtime.evaluate` or DevTools console), capture, then reload to undo. Skip when Outlook integration is disconnected.

## Expected files (97)

- [x] `docs-ai-admin-settings.png`
- [ ] `docs-ai-widget.png`
- [x] `docs-applications-list.png`
- [x] `docs-calls-form.png`
- [x] `docs-calls-list.png`
- [x] `docs-companion-downloads.png`
- [ ] `docs-companion-ide-kanban.png`
- [ ] `docs-companion-tampermonkey.png`
- [x] `docs-customers-list.png`
- [x] `docs-dashboard-analytics-tab.png`
- [x] `docs-dashboard-calendar-tab.png`
- [x] `docs-dashboard-kanban-tab.png`
- [x] `docs-dashboard-overview.png`
- [x] `docs-detail-approvals-expenses-tab.png`
- [x] `docs-detail-approvals-time-tab.png`
- [ ] `docs-detail-planning-allocation-interaction.png`
- [ ] `docs-detail-planning-ctrl-drag-partial.png`
- [ ] `docs-detail-planning-replan-confirmation.png`
- [ ] `docs-detail-planning-split-allocation.png`
- [ ] `docs-detail-planning-unscheduled-markers.png`
- [x] `docs-detail-project-create-modal.png`
- [x] `docs-detail-task-create-edit-modal.png`
- [x] `docs-expenses-form.png`
- [x] `docs-expenses-list.png`
- [x] `docs-getting-started-install.png`
- [x] `docs-getting-started-login.png`
- [x] `docs-getting-started-navigation.png`
- [x] `docs-getting-started-search.png`
- [x] `docs-getting-started-user-menu.png`
- [x] `docs-howto-create-customer.png`
- [x] `docs-howto-customer-detail.png`
- [x] `docs-howto-jira-board-import.png`
- [ ] `docs-howto-jira-check-status.png`
- [x] `docs-howto-jira-org-settings.png`
- [x] `docs-howto-project-overview.png`
- [x] `docs-howto-task-execute.png`
- [x] `docs-integrations-import-menu.png`
- [x] `docs-manual-hub.png`
- [x] `docs-memos-calendar.png`
- [x] `docs-memos-filters.png`
- [x] `docs-notifications-panel.png`
- [x] `docs-ops-1panel-health.png`
- [x] `docs-ops-deploy-checklist.png`
- [x] `docs-ops-env-template.png`
- [x] `docs-ops-install-wizard.png`
- [x] `docs-ops-local-dev.png`
- [x] `docs-ops-redis-health.png`
- [x] `docs-ops-schema-json.png`
- [x] `docs-ops-sso-env.png`
- [x] `docs-planning-resource-view.png`
- [x] `docs-planning-toolbar.png`
- [ ] `docs-portal-dashboard.png`
- [x] `docs-profile-email-prefs.png`
- [x] `docs-profile-info.png`
- [x] `docs-profile-work-hours.png`
- [x] `docs-project-detail-tabs.png`
- [x] `docs-project-kanban.png`
- [x] `docs-project-overview.png`
- [x] `docs-project-utilities.png`
- [x] `docs-projects-list.png`
- [x] `docs-reference-best-practices-dashboard.png`
- [x] `docs-reference-health-json.png`
- [x] `docs-reference-module-map.png`
- [x] `docs-reference-reporting-export.png`
- [x] `docs-reference-role-permissions.png`
- [x] `docs-releases-detail.png`
- [x] `docs-releases-pdf.png`
- [x] `docs-reporting-hub.png`
- [x] `docs-settings-dev-support.png`
- [x] `docs-settings-addons-admin.png`
- [x] `docs-settings-feature-toggles.png`
- [x] `docs-settings-ooo.png`
- [x] `docs-settings-org-statuses.png`
- [x] `docs-settings-task-form.png`
- [x] `docs-settings-theme-language.png`
- [ ] `docs-synapse-bridge.png`
- [x] `docs-task-detail-modal.png`
- [x] `docs-task-split-allocation-button.png`
- [x] `docs-tickets-detail.png`
- [x] `docs-tickets-list.png`
- [x] `docs-timer-navbar.png`
- [ ] `docs-timesheet-all-entries.png`
- [x] `docs-timesheet-daily.png`
- [x] `docs-timesheet-weekly.png`
- [ ] `docs-workflow-email-queue.png`
- [ ] `docs-workflow-global-project-settings.png`
- [x] `docs-workflow-import-mapping.png`
- [ ] `docs-workflow-jira-check-status.png`
- [x] `docs-workflow-jira-import.png`
- [x] `docs-workflow-jira-org-settings.png`
- [x] `docs-workflow-planned-vs-actual-gantt.png`
- [x] `docs-workflow-planned-vs-actual-report.png`
- [x] `docs-workflow-release-pdf.png`
- [x] `docs-workflow-release-versions.png`
- [ ] `docs-workflow-task-first.png`
- [x] `docs-workflow-timer-navbar.png`
- [ ] `docs-workflow-timer-switch.png`

## After adding files

```bash
./scripts/pack-synapse-myelin-docs.sh
```

Then import `docs/synapse-myelin-manual.zip` into Synapse.
