'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonListItem } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };

export default function AddonListBoard({ contribution: c, ctx }: Props) {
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
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, payload);
      })
    ).catch((err) => console.error('[MyelinAddon] list handler failed', c.id, err));
    emitBoardEvent(event, c.id, payload, ctx);
  };

  return (
    <ul className="divide-y divide-gray-200 dark:divide-gray-700 rounded-lg border border-gray-200 dark:border-gray-700" data-addon-list={c.id}>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-800/60"
            style={item.color ? { borderLeft: `3px solid ${item.color}` } : undefined}
            onClick={() => fire('list:itemClick', { itemId: item.id, item, items })}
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
            <span className="flex-1">
              <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                {item.title}
              </span>
              {item.subtitle && (
                <span className="block text-xs text-gray-500 dark:text-gray-400">{item.subtitle}</span>
              )}
            </span>
            {item.badge && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                {item.badge}
              </span>
            )}
          </button>
        </li>
      ))}
      {items.length === 0 && (
        <li className="text-sm text-gray-500 dark:text-gray-400 p-3">No items</li>
      )}
    </ul>
  );
}
