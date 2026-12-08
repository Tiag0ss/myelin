'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import {
  addDaysIso,
  daysBetween,
  parseIsoDateOnly,
  resizeGanttItem,
  type AddonGanttItem,
} from '@/lib/addons/boardTypes';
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
  const [drag, setDrag] = useState<null | { id: string; mode: 'move' | 'resize-start' | 'resize-end'; originX: number; start: string; end: string }>(null);

  useEffect(() => {
    setItems(asItems(c.items));
  }, [c.items]);

  const range = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const it of items) {
      const a = parseIsoDateOnly(it.start);
      const b = parseIsoDateOnly(it.end);
      if (!Number.isNaN(a)) min = Math.min(min, a);
      if (!Number.isNaN(b)) max = Math.max(max, b);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      const today = new Date();
      const iso = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}-${String(today.getUTCDate()).padStart(2, '0')}`;
      return { start: iso, days: 28 };
    }
    const pad = c.scale === 'month' ? 7 : 3;
    const startMs = min - pad * 86400000;
    const endMs = max + pad * 86400000;
    const start = addDaysIso(
      `${new Date(startMs).getUTCFullYear()}-${String(new Date(startMs).getUTCMonth() + 1).padStart(2, '0')}-${String(new Date(startMs).getUTCDate()).padStart(2, '0')}`,
      0
    );
    const days = Math.max(14, Math.round((endMs - startMs) / 86400000));
    return { start, days };
  }, [items, c.scale]);

  const dayWidth = c.scale === 'month' ? 8 : 16;
  const width = range.days * dayWidth;

  const fire = (kind: 'click' | 'move' | 'resize', payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (kind === 'click') c.onItemClick?.(ctx, payload);
        if (kind === 'move') c.onItemMove?.(ctx, payload);
        if (kind === 'resize') c.onItemResize?.(ctx, payload);
        c.onChange?.(ctx, { type: kind, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] gantt handler failed', c.id, err));
    const event =
      kind === 'click' ? 'gantt:itemClick' : kind === 'move' ? 'gantt:itemMove' : 'gantt:itemResize';
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const onPointerMove = (clientX: number) => {
    if (!drag) return;
    const deltaDays = Math.round((clientX - drag.originX) / dayWidth);
    if (drag.mode === 'move') {
      const len = daysBetween(drag.start, drag.end);
      const start = addDaysIso(drag.start, deltaDays);
      const end = addDaysIso(start, len);
      setItems((prev) => resizeGanttItem(prev, drag.id, start, end));
    } else if (drag.mode === 'resize-end') {
      const end = addDaysIso(drag.end, deltaDays);
      if (parseIsoDateOnly(end) >= parseIsoDateOnly(drag.start)) {
        setItems((prev) => resizeGanttItem(prev, drag.id, drag.start, end));
      }
    } else {
      const start = addDaysIso(drag.start, deltaDays);
      if (parseIsoDateOnly(drag.end) >= parseIsoDateOnly(start)) {
        setItems((prev) => resizeGanttItem(prev, drag.id, start, drag.end));
      }
    }
  };

  const endDrag = () => {
    if (!drag) return;
    const item = items.find((i) => i.id === drag.id);
    if (item) {
      const kind = drag.mode === 'move' ? 'move' : 'resize';
      fire(kind, {
        itemId: item.id,
        start: item.start,
        end: item.end,
        edge: drag.mode === 'resize-start' ? 'start' : drag.mode === 'resize-end' ? 'end' : undefined,
        item,
        items,
      });
    }
    setDrag(null);
  };

  return (
    <div
      className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg"
      data-addon-gantt={c.id}
      onPointerMove={(e) => onPointerMove(e.clientX)}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
    >
      <div className="min-w-full p-2" style={{ width: Math.max(width + 160, 320) }}>
        <div className="flex text-[10px] text-gray-400 mb-1 pl-36">
          {Array.from({ length: Math.ceil(range.days / 7) }).map((_, i) => (
            <div key={i} style={{ width: 7 * dayWidth }}>
              {addDaysIso(range.start, i * 7)}
            </div>
          ))}
        </div>
        <div className="space-y-1">
          {items.map((item) => {
            const offset = daysBetween(range.start, item.start);
            const span = Math.max(1, daysBetween(item.start, item.end) + 1);
            return (
              <div key={item.id} className="flex items-center gap-2 h-8">
                <div className="w-32 shrink-0 truncate text-xs text-gray-700 dark:text-gray-300">
                  {item.label}
                </div>
                <div className="relative h-6 flex-1" style={{ width }}>
                  <div
                    className="absolute top-0 h-6 rounded bg-blue-500/80 dark:bg-blue-600/80 text-[10px] text-white flex items-center px-1 cursor-grab"
                    style={{
                      left: offset * dayWidth,
                      width: span * dayWidth,
                      backgroundColor: item.color || undefined,
                    }}
                    onClick={() => fire('click', { itemId: item.id, item, items })}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDrag({
                        id: item.id,
                        mode: 'move',
                        originX: e.clientX,
                        start: item.start,
                        end: item.end,
                      });
                    }}
                  >
                    <span
                      className="absolute left-0 top-0 h-full w-1.5 cursor-ew-resize"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDrag({
                          id: item.id,
                          mode: 'resize-start',
                          originX: e.clientX,
                          start: item.start,
                          end: item.end,
                        });
                      }}
                    />
                    <span className="truncate px-1">{item.label}</span>
                    <span
                      className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDrag({
                          id: item.id,
                          mode: 'resize-end',
                          originX: e.clientX,
                          start: item.start,
                          end: item.end,
                        });
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
          {items.length === 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400 px-2 py-4">No gantt items</p>
          )}
        </div>
      </div>
    </div>
  );
}
