'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonBoardRowAction, AddonListItem } from '@/lib/addons/boardTypes';
import type { AddonBoardRowActionDef } from '@/lib/addons/addonBoardIcons';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import AddonBoardRowActions from '@/components/addons/AddonBoardRowActions';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asRowActions(raw: unknown): AddonBoardRowActionDef[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (a) => a && typeof a === 'object' && (a as AddonBoardRowAction).id && (a as AddonBoardRowAction).label
  ) as AddonBoardRowActionDef[];
}

export default function AddonListBoard({ contribution: c, ctx }: Props) {
  const boardActions = asRowActions(c.rowActions);
  const [items, setItems] = useState<AddonListItem[]>(() =>
    Array.isArray(c.items) ? (c.items as AddonListItem[]) : []
  );
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setItems(Array.isArray(c.items) ? (c.items as AddonListItem[]) : []);
  }, [c.items]);

  const fire = (event: string, payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (event === 'list:rowAction') {
          c.onRowAction?.(ctx, payload as { actionId: string; itemId?: string; item?: unknown });
        } else {
          c.onItemClick?.(ctx, payload);
        }
        c.onChange?.(ctx, { type: event, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] list handler failed', c.id, err));
    emitBoardEvent(event, c.id, payload, ctx);
  };

  return (
    <ul
      className="divide-y divide-gray-200 dark:divide-gray-700 rounded-lg border border-gray-200 dark:border-gray-700"
      data-addon-list={c.id}
    >
      {items.map((item) => {
        const actions = asRowActions(item.actions?.length ? item.actions : boardActions);
        return (
          <li key={item.id}>
            <div
              className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-800/60 cursor-pointer"
              style={item.color ? { borderLeft: `3px solid ${item.color}` } : undefined}
              onClick={() => fire('list:itemClick', { itemId: item.id, item, items })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fire('list:itemClick', { itemId: item.id, item, items });
                }
              }}
              role="button"
              tabIndex={0}
            >
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...selected, item.id]
                    : selected.filter((id) => id !== item.id);
                  setSelected(next);
                  fire('list:selectionChange', { selectedIds: next, items });
                }}
              />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                  {item.title}
                </span>
                {item.subtitle && (
                  <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                    {item.subtitle}
                  </span>
                )}
              </span>
              {item.badge && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 shrink-0">
                  {item.badge}
                </span>
              )}
              {actions.length > 0 && (
                <AddonBoardRowActions
                  actions={actions}
                  onAction={(actionId) =>
                    fire('list:rowAction', {
                      actionId,
                      itemId: item.id,
                      rowId: item.id,
                      item,
                      items,
                    })
                  }
                />
              )}
            </div>
          </li>
        );
      })}
      {items.length === 0 && (
        <li className="text-sm text-gray-500 dark:text-gray-400 p-3">No items</li>
      )}
    </ul>
  );
}
