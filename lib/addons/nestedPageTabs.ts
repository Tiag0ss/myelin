import type { ContributionDef } from '@/lib/addons/contributionRegistry';

/** Stable PageTabs id for a `type: 'tab'` contribution. */
export function contributionTabId(tab: ContributionDef): string {
  return tab.tabId || tab.id;
}

/** Keep only visible tab contributions for nested PageTabs merge. */
export function filterTabContributions(items: ContributionDef[]): ContributionDef[] {
  return items.filter((c) => c.type === 'tab');
}

/** True when `activeId` matches a nested addon tab (not a native sub-tab). */
export function isAddonNestedTab(addonTabs: ContributionDef[], activeId: string): boolean {
  return addonTabs.some((tab) => contributionTabId(tab) === activeId);
}
