'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import type { AddonContext } from '@/lib/addons/contributionRegistry';

type Props = {
  target: string;
  region: string;
  activeTabId: string;
  context?: AddonContext;
  className?: string;
};

/** Renders only the matching nested addon tab body (panels stay on AddonTabBodyHosts). */
export default function NestedAddonTabBody({
  target,
  region,
  activeTabId,
  context,
  className,
}: Props) {
  return (
    <AddonContributionHost
      target={target}
      region={region}
      activeTabId={activeTabId}
      activeTabOnly
      context={context}
      className={className}
    />
  );
}
