'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import type { AddonContext } from '@/lib/addons/contributionRegistry';

type Props = {
  target: string;
  context?: AddonContext;
  className?: string;
};

/**
 * Standard slots for domain form/detail modals.
 * Renders nothing when the addon has no contributions for these regions.
 */
export default function AddonModalChrome({ target, context, className }: Props) {
  return (
    <div className={className || 'my-3 space-y-2'}>
      <AddonContributionHost target={target} region="header" context={context} />
      <AddonContributionHost
        target={target}
        region="actions"
        context={context}
        className="flex flex-wrap gap-2"
      />
      <AddonContributionHost target={target} region="details.end" context={context} />
    </div>
  );
}
