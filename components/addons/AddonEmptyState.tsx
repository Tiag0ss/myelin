'use client';

import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonEmptyStateAction } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import { buttonVariantClass } from '@/lib/addons/simpleMarkdown';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asActions(c: ContributionDef): AddonEmptyStateAction[] {
  const fromToolbar = Array.isArray(c.toolbarActions) ? c.toolbarActions : [];
  return fromToolbar.filter((a) => a && a.id && a.label) as AddonEmptyStateAction[];
}

export default function AddonEmptyState({ contribution: c, ctx }: Props) {
  const title = c.label || 'Nothing here yet';
  const body = c.content || '';
  const actions = asActions(c);

  const fire = (actionId: string) => {
    const payload = { actionId };
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onToolbarAction?.(ctx, payload);
        c.onClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'emptyState:action', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] emptyState handler failed', c.id, err));
    emitBoardEvent('emptyState:action', c.id, payload, ctx);
  };

  return (
    <div
      className="rounded-lg border border-dashed border-gray-300 dark:border-gray-600 px-6 py-10 text-center space-y-3"
      data-addon-empty-state={c.id}
    >
      <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
      {body ? (
        <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto">{body}</p>
      ) : null}
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={!!action.disabled}
              className={buttonVariantClass(action.variant || 'primary')}
              onClick={() => fire(action.id)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
