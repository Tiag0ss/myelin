'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import { moveKanbanItem, type AddonKanbanColumn, type AddonKanbanItem } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = {
  contribution: ContributionDef;
  ctx: AddonContext;
};

function asItems(raw: unknown): AddonKanbanItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i) => i && typeof i === 'object' && (i as AddonKanbanItem).id) as AddonKanbanItem[];
}

function asColumns(raw: unknown): AddonKanbanColumn[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c) => c && typeof c === 'object' && (c as AddonKanbanColumn).id) as AddonKanbanColumn[];
}

export default function AddonKanbanBoard({ contribution: c, ctx }: Props) {
  const columns = asColumns(c.columns);
  const [items, setItems] = useState(() => asItems(c.items));
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => {
    setItems(asItems(c.items));
  }, [c.items]);

  const fire = (kind: 'click' | 'move', payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (kind === 'click') c.onItemClick?.(ctx, payload);
        if (kind === 'move') c.onItemMove?.(ctx, payload);
        c.onChange?.(ctx, { type: kind, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] kanban handler failed', c.id, err));
    emitBoardEvent(kind === 'click' ? 'kanban:itemClick' : 'kanban:itemMove', c.id, payload, ctx);
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-2" data-addon-kanban={c.id}>
      {columns.map((col) => {
        const colItems = items.filter((i) => i.columnId === col.id);
        return (
          <div
            key={col.id}
            className="min-w-[200px] max-w-[260px] flex-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (!dragId) return;
              const from = items.find((i) => i.id === dragId);
              const next = moveKanbanItem(items, dragId, col.id);
              setItems(next);
              setDragId(null);
              fire('move', {
                itemId: dragId,
                fromColumnId: from?.columnId,
                toColumnId: col.id,
                item: next.find((i) => i.id === dragId),
                items: next,
              });
            }}
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2 px-1">
              {col.label}
              <span className="ml-1 font-normal">({colItems.length})</span>
            </div>
            <div className="space-y-2 min-h-[40px]">
              {colItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  draggable
                  onDragStart={() => setDragId(item.id)}
                  onDragEnd={() => setDragId(null)}
                  onClick={() =>
                    fire('click', { itemId: item.id, columnId: item.columnId, item, items })
                  }
                  className="w-full text-left rounded-md border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-2.5 py-2 shadow-sm hover:border-blue-400 dark:hover:border-blue-500"
                  style={item.color ? { borderLeftWidth: 3, borderLeftColor: item.color } : undefined}
                >
                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {item.subtitle}
                    </div>
                  )}
                  {item.badge && (
                    <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {columns.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">No kanban columns</p>
      )}
    </div>
  );
}
