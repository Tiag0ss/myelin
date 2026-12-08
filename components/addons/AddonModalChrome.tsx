'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import { useAddonFormBridge } from '@/components/addons/useAddonFormBridge';
import type { AddonContext } from '@/lib/addons/contributionRegistry';
import type { FormBridgeFieldMap } from '@/components/addons/formBridgeBindings';

type Props = {
  target: string;
  context?: AddonContext;
  className?: string;
  /** Field getters/setters for MyelinAddon.form.* (optional). */
  formFields?: FormBridgeFieldMap;
  canWriteField?: (name: string) => boolean;
};

/**
 * Standard slots for domain form/detail modals.
 * Mounts the full contribution region set (empty hosts render nothing).
 */
export default function AddonModalChrome({
  target,
  context,
  className,
  formFields,
  canWriteField,
}: Props) {
  useAddonFormBridge(target, formFields, { canWrite: canWriteField });
  return (
    <div className={className || 'my-3 space-y-2'}>
      <AddonContributionHost target={target} region="header" context={context} />
      <AddonContributionHost
        target={target}
        region="actions"
        context={context}
        className="flex flex-wrap gap-2"
      />
      <AddonContributionHost target={target} region="details.afterTitle" context={context} />
      <AddonContributionHost
        target={target}
        region="details.afterDescription"
        context={context}
      />
      <AddonContributionHost target={target} region="details.beforeStatus" context={context} />
      <AddonContributionHost target={target} region="details.afterAssignees" context={context} />
      <AddonContributionHost target={target} region="details.afterEffort" context={context} />
      <AddonContributionHost
        target={target}
        region="details.beforeCustomFields"
        context={context}
      />
      <AddonContributionHost
        target={target}
        regions={['details.end', 'sidebar', 'fields']}
        context={context}
      />
      <AddonContributionHost
        target={target}
        region="footer"
        context={context}
        className="flex flex-wrap gap-2"
      />
    </div>
  );
}
