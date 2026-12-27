'use client';

import { useEffect, useState } from 'react';
import { Timeline, type TimelineItem } from '@tiag0ss/tsui/timeline';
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

  const fire = (item: TimelineItem) => {
    const source = items.find((row) => row.id === item.id) ?? item;
    const payload = { itemId: item.id, item: source, items };
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'timeline:itemClick', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] timeline handler failed', c.id, err));
    emitBoardEvent('timeline:itemClick', c.id, payload, ctx);
  };

  return (
    <div data-addon-timeline={c.id}>
      <Timeline items={items} onItemClick={fire} />
    </div>
  );
}
