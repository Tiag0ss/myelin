'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import type { AddonContext } from '@/lib/addons/contributionRegistry';

type Props = {
  target: string;
  context?: AddonContext;
  className?: string;
};

/**
 * Standard page chrome slots for list/detail screens.
 * Renders nothing when the addon has no contributions for these regions.
 */
export default function AddonPageChrome({ target, context, className }: Props) {
  return (
    <div className={className || 'space-y-2'}>
      <AddonContributionHost target={target} region="header" context={context} />
      <AddonContributionHost
        target={target}
        region="actions"
        context={context}
        className="flex flex-wrap gap-2"
      />
    </div>
  );
}
