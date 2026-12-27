/** Host SDK major version — must match manifest.hostApi for load. */
export const HOST_API_VERSION = 2;

/** Screens / modals that mount AddonContributionHost slots. */
export const KNOWN_CONTRIBUTION_TARGETS = [
  'task.detail',
  'ticket.detail',
  'project.detail',
  'customer.detail',
  'application.detail',
  'product.detail',
  'organization.detail',
  'user.detail',
  'dashboard.page',
  'projects.page',
  'planning.page',
  'timesheet.page',
  'expenses.page',
  'call-records.page',
  'work-summary.page',
  'tickets.page',
  'memos.page',
  'customers.page',
  'applications.page',
  'products.page',
  'organizations.page',
  'users.page',
  'reporting.page',
  'web-reports.page',
  'administration.page',
  'profile.page',
  'notifications.page',
  'approvals.page',
  'vacation-approvals.page',
  'out-of-office-approvals.page',
  'dev-support.page',
  'docs.page',
  'portal.dashboard',
  'reports.page',
  'addons.host',
  // Domain form / detail modals
  'time-entry.form',
  'call-record.form',
  'customer.form',
  'project.form',
  'project.edit',
  'timer.start',
  'allocation.detail',
  'reporting.task',
  'expense.form',
  'memo.form',
  'ticket.form',
  'user.form',
  'organization.form',
] as const;

/**
 * Placement slots.
 * Prefer `details.*` on object screens; `actions` / `tabs` / `footer` / `header` for chrome.
 * Legacy aliases (task.detail): `fields` → after description; `sidebar` → end of Details form.
 */
export const KNOWN_CONTRIBUTION_REGIONS = [
  'actions',
  'tabs',
  'footer',
  'header',
  'details.afterTitle',
  'details.afterDescription',
  'details.beforeStatus',
  'details.afterAssignees',
  'details.afterEffort',
  'details.beforeCustomFields',
  'details.end',
  'sidebar',
  // Legacy aliases (still mounted on task.detail)
  'fields',
  /** Shown at the top of whichever tab is active (`ctx.activeTab`). */
  'tab.body',
] as const;

/** Dynamic per-tab regions: `tab.<tabId>` (e.g. `tab.overview`, `tab.tasks`). */
export const TAB_REGION_PREFIX = 'tab.';

export function isKnownContributionRegion(region: string): boolean {
  if ((KNOWN_CONTRIBUTION_REGIONS as readonly string[]).includes(region)) return true;
  // tab.<id> except the reserved tab.body already listed above
  return /^tab\.[a-z0-9][a-z0-9._-]*$/i.test(region);
}

export const KNOWN_CONTRIBUTION_TYPES = [
  // Actions / chrome
  'button',
  'link',
  // Fields
  'text',
  'textarea',
  'number',
  'date',
  'datetime',
  'select',
  'multiselect',
  'radio',
  'checkbox',
  'file',
  'json',
  // Layout / display
  'help',
  'heading',
  'divider',
  'badge',
  'markdown',
  // Boards / data views
  'kanban',
  'gantt',
  'table',
  'list',
  'chart',
  // Widgets (hostApi 2)
  'emptyState',
  'metric',
  'tree',
  'timeline',
  // Any allowlisted TSUI component (`component` + `props` / `children`)
  'tsui',
  // Composite
  'tab',
  'panel',
] as const;

export const MAX_ADDON_ZIP_BYTES = 25 * 1024 * 1024;

export type KnownContributionTarget = (typeof KNOWN_CONTRIBUTION_TARGETS)[number];
export type KnownContributionRegion = (typeof KNOWN_CONTRIBUTION_REGIONS)[number];
export type KnownContributionType = (typeof KNOWN_CONTRIBUTION_TYPES)[number];
