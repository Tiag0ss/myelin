'use client';

import { EmptyState } from '@tiag0ss/tsui';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonEmptyStateAction } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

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

  const primary = actions[0];
  const secondary = actions[1];

  return (
    <div data-addon-empty-state={c.id}>
      <EmptyState
        title={title}
        message={body}
        primaryAction={
          primary && !primary.disabled
            ? { label: primary.label, onClick: () => fire(primary.id) }
            : undefined
        }
        secondaryAction={
          secondary && !secondary.disabled
            ? { label: secondary.label, onClick: () => fire(secondary.id) }
            : undefined
        }
      />
      {actions.length > 2 ? (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {actions.slice(2).map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={!!action.disabled}
              onClick={() => fire(action.id)}
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
