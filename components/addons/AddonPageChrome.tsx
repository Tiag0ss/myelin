'use client';

import AddonContributionHost from '@/components/addons/AddonContributionHost';
import { useAddonFormBridge } from '@/components/addons/useAddonFormBridge';
import type { AddonContext } from '@/lib/addons/contributionRegistry';
import type { FormBridgeFieldMap } from '@/components/addons/formBridgeBindings';

type Props = {
  target: string;
  context?: AddonContext;
  className?: string;
  /** When set, registers a rich form bridge; otherwise an empty adapter. */
  formFields?: FormBridgeFieldMap;
  canWriteField?: (name: string) => boolean;
  /** When true, skip empty form adapter (parent registers a rich bridge separately). */
  skipFormBridge?: boolean;
  /** Defaults to true; set false for screens that should not expose the form bridge. */
  formBridgeEnabled?: boolean;
};

/**
 * Standard page chrome for list/detail screens.
 * Mounts the full contribution region set so every contribution type can land
 * on every instrumented screen (empty hosts render nothing).
 */
export default function AddonPageChrome({
  target,
  context,
  className,
  formFields,
  canWriteField,
  skipFormBridge,
  formBridgeEnabled = true,
}: Props) {
  useAddonFormBridge(target, formFields, {
    canWrite: canWriteField,
    enabled: formBridgeEnabled && !skipFormBridge,
  });

  return (
    <div className={className || 'space-y-2'}>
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
