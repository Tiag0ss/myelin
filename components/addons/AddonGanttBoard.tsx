'use client';

import { useEffect, useState } from 'react';
import { Button } from '@tiag0ss/tsui';
import { GanttChart, type GanttItem } from '@tiag0ss/tsui/gantt';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import { type AddonGanttItem } from '@/lib/addons/boardTypes';
import { normalizeAddonGanttScale, type AddonGanttScale } from '@/lib/addons/addonGanttLayout';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = {
  contribution: ContributionDef;
  ctx: AddonContext;
};

function asItems(raw: unknown): AddonGanttItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i) => i && typeof i === 'object' && (i as AddonGanttItem).id) as AddonGanttItem[];
}

export default function AddonGanttBoard({ contribution: c, ctx }: Props) {
  const [items, setItems] = useState(() => asItems(c.items));
  const allowedScales = (c.scales && c.scales.length
    ? c.scales
    : (['day', 'week', 'month', 'custom'] as AddonGanttScale[])) as AddonGanttScale[];
  const scale = normalizeAddonGanttScale(c.scale, allowedScales);
  const showToolbar = c.showToolbar !== false;

  useEffect(() => {
    setItems(asItems(c.items));
  }, [c.items]);

  const fire = (
    kind: 'click' | 'move' | 'resize' | 'toolbar',
    payload: Record<string, unknown>
  ) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (kind === 'click') c.onItemClick?.(ctx, payload);
        if (kind === 'move') c.onItemMove?.(ctx, payload);
        if (kind === 'resize') c.onItemResize?.(ctx, payload);
        if (kind === 'toolbar') c.onToolbarAction?.(ctx, payload as { actionId: string });
        c.onChange?.(ctx, { type: kind, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] gantt handler failed', c.id, err));

    const event =
      kind === 'click'
        ? 'gantt:itemClick'
        : kind === 'move'
          ? 'gantt:itemMove'
          : kind === 'resize'
            ? 'gantt:itemResize'
            : 'gantt:toolbarAction';
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const ganttItems: GanttItem[] = items.map((item) => ({
    id: item.id,
    label: item.label,
    start: item.start,
    end: item.end,
    parentId: item.parentId,
    group: item.group,
    color: item.color,
    subtitle: item.subtitle,
    badge: item.badge,
    expanded: item.expanded,
    meta: item.meta,
  }));

  const toAddonItems = (next: GanttItem[]): AddonGanttItem[] =>
    next.map((item) => ({
      id: item.id,
      label: item.label,
      start: item.start,
      end: item.end,
      parentId: item.parentId,
      group: item.group,
      color: item.color,
      subtitle: item.subtitle,
      badge: item.badge,
      expanded: item.expanded,
      meta: item.meta,
    }));

  return (
    <div
      className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900/20"
      data-addon-gantt={c.id}
    >
      {showToolbar && (c.toolbarActions || []).length > 0 ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
          {(c.toolbarActions || []).map((action) => (
            <Button
              key={action.id}
              variant={action.variant === 'danger' ? 'danger' : action.variant === 'primary' ? 'primary' : 'secondary'}
              disabled={!!action.disabled}
              onClick={() => fire('toolbar', { actionId: action.id })}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
      <GanttChart
        items={ganttItems}
        scale={scale === 'custom' ? 'custom' : scale}
        scales={allowedScales}
        rangeStart={c.rangeStart}
        rangeEnd={c.rangeEnd}
        editable
        showToolbar={showToolbar}
        onItemClick={(item) => {
          const source = items.find((row) => row.id === item.id) ?? item;
          fire('click', { itemId: item.id, item: source, items });
        }}
        onItemMove={(item, next) => {
          const addonItems = toAddonItems(next);
          setItems(addonItems);
          fire('move', { itemId: item.id, item, items: addonItems, start: item.start, end: item.end });
        }}
        onItemResize={(item, edge, next) => {
          const addonItems = toAddonItems(next);
          setItems(addonItems);
          fire('resize', { itemId: item.id, item, items: addonItems, edge, start: item.start, end: item.end });
        }}
        onItemsChange={(next) => {
          setItems(toAddonItems(next));
        }}
      />
    </div>
  );
}
