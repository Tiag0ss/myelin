import type { PageTab } from '@/components/PageTabs';
import type { ContributionDef } from '@/lib/addons/contributionRegistry';

/** Convert `type: 'tab'` contributions into PageTabs entries. */
export function addonTabsToPageTabs(addonTabs: ContributionDef[]): PageTab[] {
  return addonTabs.map((tab) => ({
    id: tab.tabId || tab.id,
    label: tab.label || tab.tabId || tab.id,
  }));
}

/** Append addon tabs after native tabs (stable order by contribution `order`). */
export function mergePageTabs(nativeTabs: PageTab[], addonTabs: ContributionDef[]): PageTab[] {
  const sorted = [...addonTabs].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id)
  );
  return [...nativeTabs, ...addonTabsToPageTabs(sorted)];
}

/** Allow-list for useUrlTab: native tabs + registered addon tab ids. */
export function withAddonTabIds(
  nativeTabs: readonly string[],
  addonTabs: ContributionDef[]
): string[] {
  const extras = addonTabs.map((tab) => tab.tabId || tab.id).filter(Boolean);
  return [...nativeTabs, ...extras];
}

/** Region for contributions scoped to one built-in (or addon) tab body. */
export function tabRegion(tabId: string): string {
  return `tab.${tabId}`;
}
