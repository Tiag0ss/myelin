'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonTimelineItem } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asTimelineItems(raw: unknown): AddonTimelineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i) => i && typeof i === 'object' && (i as AddonTimelineItem).id)
    .map((i) => {
      const item = i as AddonTimelineItem & { label?: string; title?: string };
      return {
        id: String(item.id),
        title: String(item.title ?? item.label ?? item.id),
        subtitle: item.subtitle,
        at: String(item.at || item.meta?.at || ''),
        color: item.color,
        badge: item.badge,
        meta: item.meta,
      };
    });
}

export default function AddonTimelineBoard({ contribution: c, ctx }: Props) {
  const [items, setItems] = useState<AddonTimelineItem[]>(() => asTimelineItems(c.items));

  useEffect(() => {
    setItems(asTimelineItems(c.items));
  }, [c.items]);

  const fire = (item: AddonTimelineItem) => {
    const payload = { itemId: item.id, item, items };
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'timeline:itemClick', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] timeline handler failed', c.id, err));
    emitBoardEvent('timeline:itemClick', c.id, payload, ctx);
  };

  return (
    <ol className="relative space-y-0" data-addon-timeline={c.id}>
      {items.map((item, index) => (
        <li key={item.id} className="relative pl-6 pb-6 last:pb-0">
          {index < items.length - 1 ? (
            <span
              className="absolute left-[0.4rem] top-3 bottom-0 w-px bg-gray-200 dark:bg-gray-700"
              aria-hidden
            />
          ) : null}
          <span
            className="absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-900"
            style={{ background: item.color || '#3b82f6' }}
            aria-hidden
          />
          <button
            type="button"
            className="w-full text-left rounded-md px-2 py-1.5 -ml-1 hover:bg-gray-50 dark:hover:bg-gray-800/60"
            onClick={() => fire(item)}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{item.title}</span>
              {item.badge ? (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                  {item.badge}
                </span>
              ) : null}
              {item.at ? (
                <span className="text-xs text-gray-500 dark:text-gray-400 ml-auto">{item.at}</span>
              ) : null}
            </div>
            {item.subtitle ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{item.subtitle}</p>
            ) : null}
          </button>
        </li>
      ))}
      {items.length === 0 && (
        <li className="text-sm text-gray-500 dark:text-gray-400 p-3">No events</li>
      )}
    </ol>
  );
}
