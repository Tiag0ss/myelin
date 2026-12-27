'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@tiag0ss/tsui';
import { KanbanBoard, type KanbanFilterDef, type KanbanItem, type KanbanMovePayload } from '@tiag0ss/tsui/kanban';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import { type AddonKanbanColumn, type AddonKanbanItem } from '@/lib/addons/boardTypes';
import { type AddonKanbanFilterDef } from '@/lib/addons/addonKanbanFilters';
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

function asFilters(raw: unknown): AddonKanbanFilterDef[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (f) => f && typeof f === 'object' && (f as AddonKanbanFilterDef).id && (f as AddonKanbanFilterDef).type
  ) as AddonKanbanFilterDef[];
}

export default function AddonKanbanBoard({ contribution: c, ctx }: Props) {
  const allColumns = asColumns(c.columns);
  const filterDefs = useMemo(() => asFilters(c.filters), [c.filters]);
  const [items, setItems] = useState(() => asItems(c.items));
  const showToolbar = c.showToolbar !== false;
  const showColumnPicker = c.showColumnPicker !== false;

  useEffect(() => {
    setItems(asItems(c.items));
  }, [c.items]);

  const fire = (
    kind: 'click' | 'move' | 'filter' | 'columns' | 'toolbar',
    payload: Record<string, unknown>
  ) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (kind === 'click') c.onItemClick?.(ctx, payload);
        if (kind === 'move') c.onItemMove?.(ctx, payload);
        if (kind === 'filter') {
          c.onFilterChange?.(
            ctx,
            payload as { filterId: string; value: unknown; filters: Record<string, unknown> }
          );
        }
        if (kind === 'columns') {
          c.onColumnVisibilityChange?.(
            ctx,
            payload as { hiddenColumnIds: string[]; visibleColumnIds: string[] }
          );
        }
        if (kind === 'toolbar') c.onToolbarAction?.(ctx, payload as { actionId: string });
        c.onChange?.(ctx, { type: kind, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] kanban handler failed', c.id, err));

    const event =
      kind === 'click'
        ? 'kanban:itemClick'
        : kind === 'move'
          ? 'kanban:itemMove'
          : kind === 'filter'
            ? 'kanban:filterChange'
            : kind === 'columns'
              ? 'kanban:columnVisibility'
              : 'kanban:toolbarAction';
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const kanbanItems: KanbanItem[] = items.map((item) => ({
    id: item.id,
    columnId: item.columnId,
    title: item.title,
    subtitle: item.subtitle,
    color: item.color,
    badge: item.badge,
    meta: item.meta,
  }));

  const filters: KanbanFilterDef[] = filterDefs.map((def) => ({
    id: def.id,
    label: def.label,
    type: def.type,
    options: def.options,
    placeholder: def.placeholder,
    field: def.field,
    value: def.value,
  }));

  return (
    <div
      className="flex h-[min(70vh,640px)] min-h-[420px] flex-col overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900/20"
      data-addon-kanban={c.id}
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
      <div className="min-h-0 flex-1 p-3">
        <KanbanBoard
          columns={allColumns.map((col) => ({ id: col.id, label: col.label, color: col.color }))}
          items={kanbanItems}
          filters={filters}
          showToolbar={showToolbar}
          showColumnPicker={showColumnPicker}
          onItemClick={(item) => {
            const source = items.find((row) => row.id === item.id) ?? item;
            fire('click', { itemId: item.id, columnId: item.columnId, item: source, items });
          }}
          onItemMove={(payload: KanbanMovePayload) => {
            const next = payload.items.map((item) => {
              const prev = items.find((row) => row.id === item.id);
              return {
                ...(prev || { id: item.id, title: item.title, columnId: item.columnId }),
                ...item,
                title: item.title,
                columnId: item.columnId,
              } as AddonKanbanItem;
            });
            setItems(next);
            fire('move', {
              itemId: payload.itemId,
              fromColumnId: payload.fromColumnId,
              toColumnId: payload.toColumnId,
              beforeItemId: payload.beforeItemId || null,
              item: next.find((row) => row.id === payload.itemId),
              items: next,
            });
          }}
          onFilterChange={(filterId, value, values) => {
            fire('filter', { filterId, value, filters: values });
          }}
          onColumnVisibilityChange={(hiddenColumnIds, visibleColumnIds) => {
            fire('columns', { hiddenColumnIds, visibleColumnIds });
          }}
        />
      </div>
    </div>
  );
}
