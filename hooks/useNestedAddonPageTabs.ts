'use client';

import { useMemo } from 'react';
import type { PageTab } from '@/components/PageTabs';
import { useAddonContributions } from '@/components/addons/AddonContributionHost';
import type { AddonContext } from '@/lib/addons/contributionRegistry';
import {
  filterTabContributions,
  isAddonNestedTab,
} from '@/lib/addons/nestedPageTabs';
import { mergePageTabs, tabRegion } from '@/lib/addons/pageTabs';

type Options = {
  target: string;
  /** Parent native tab id → contribution region `tab.${parentTabId}`. */
  parentTabId: string;
  nativeTabs: PageTab[];
  context?: AddonContext;
  activeId: string;
};

/**
 * Merge nested addon `type: 'tab'` contributions into an inner PageTabs strip
 * (same pattern as Organization → Statuses & priorities).
 */
export function useNestedAddonPageTabs({
  target,
  parentTabId,
  nativeTabs,
  context,
  activeId,
}: Options) {
  const region = tabRegion(parentTabId);
  const addonTabs = filterTabContributions(useAddonContributions(target, region, context));
  const tabs = useMemo(() => mergePageTabs(nativeTabs, addonTabs), [nativeTabs, addonTabs]);
  const isAddonSubTab = isAddonNestedTab(addonTabs, activeId);
  return { tabs, addonTabs, isAddonSubTab, region, target };
}
