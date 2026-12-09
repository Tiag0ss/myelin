'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import type { AddonContext } from '@/lib/addons/contributionRegistry';
import { tabRegion } from '@/lib/addons/pageTabs';

type Props = {
  target: string;
  activeTabId: string;
  context?: AddonContext;
  className?: string;
};

/**
 * Mounts addon slots for the active tab body:
 * - `tab.body` — every tab (filter with `when: (ctx) => ctx.activeTab === '…'`)
 * - `tab.<activeTabId>` — that tab only
 * - `tabs` + activeTabId — content for `type: 'tab'` contributions
 */
export default function AddonTabBodyHosts({ target, activeTabId, context, className }: Props) {
  if (!activeTabId) return null;
  const ctx: AddonContext = { ...(context || {}), activeTab: activeTabId };
  return (
    <div className={className || 'mb-3 space-y-2'}>
      <AddonContributionHost target={target} region="tab.body" context={ctx} />
      {/* Pass activeTabId so nested type:tab bodies (tabId ≠ parent tab) stay hidden here. */}
      <AddonContributionHost
        target={target}
        region={tabRegion(activeTabId)}
        activeTabId={activeTabId}
        context={ctx}
      />
      <AddonContributionHost
        target={target}
        region="tabs"
        activeTabId={activeTabId}
        context={ctx}
      />
    </div>
  );
}
