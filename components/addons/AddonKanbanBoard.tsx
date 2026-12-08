'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import { moveKanbanItem, type AddonKanbanColumn, type AddonKanbanItem } from '@/lib/addons/boardTypes';
import {
  filterAddonKanbanItems,
  initialAddonKanbanFilterValues,
  type AddonKanbanFilterDef,
  type AddonKanbanFilterValues,
} from '@/lib/addons/addonKanbanFilters';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import { buttonVariantClass } from '@/lib/addons/simpleMarkdown';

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

const inputClass =
  'w-full min-w-[10rem] h-9 px-3 rounded-lg text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white';

export default function AddonKanbanBoard({ contribution: c, ctx }: Props) {
  const allColumns = asColumns(c.columns);
  const filterDefs = useMemo(() => asFilters(c.filters), [c.filters]);
  const [items, setItems] = useState(() => asItems(c.items));
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [filterValues, setFilterValues] = useState<AddonKanbanFilterValues>(() =>
    initialAddonKanbanFilterValues(asFilters(c.filters))
  );
  const [hiddenColumnIds, setHiddenColumnIds] = useState<string[]>([]);
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const columnPickerRef = useRef<HTMLDivElement | null>(null);
  const showToolbar = c.showToolbar !== false;
  const showColumnPicker = c.showColumnPicker !== false;

  useEffect(() => {
    setItems(asItems(c.items));
  }, [c.items]);

  useEffect(() => {
    setFilterValues(initialAddonKanbanFilterValues(filterDefs));
  }, [filterDefs]);

  useEffect(() => {
    if (!columnPickerOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (columnPickerRef.current && target && !columnPickerRef.current.contains(target)) {
        setColumnPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [columnPickerOpen]);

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

  const setFilterValue = (filterId: string, value: unknown) => {
    setFilterValues((prev) => {
      const next = { ...prev, [filterId]: value as AddonKanbanFilterValues[string] };
      fire('filter', { filterId, value, filters: next });
      return next;
    });
  };

  const toggleColumnVisibility = (columnId: string, visible: boolean) => {
    setHiddenColumnIds((prev) => {
      const next = visible ? prev.filter((id) => id !== columnId) : [...new Set([...prev, columnId])];
      const visibleColumnIds = allColumns.filter((col) => !next.includes(col.id)).map((col) => col.id);
      fire('columns', { hiddenColumnIds: next, visibleColumnIds });
      return next;
    });
  };

  const visibleColumns = allColumns.filter((col) => !hiddenColumnIds.includes(col.id));
  const filteredItems = useMemo(
    () => filterAddonKanbanItems(items, filterDefs, filterValues),
    [items, filterDefs, filterValues]
  );
  const columnsPerRow = Math.min(Math.max(visibleColumns.length, 1), 6);
  const hiddenCount = allColumns.length - visibleColumns.length;

  const moveToColumn = (itemId: string, toColumnId: string, beforeItemId?: string | null) => {
    const from = items.find((i) => i.id === itemId);
    if (!from) return;
    let next = moveKanbanItem(items, itemId, toColumnId);
    if (beforeItemId) {
      const moving = next.find((i) => i.id === itemId);
      if (moving) {
        const without = next.filter((i) => i.id !== itemId);
        const colItems = without.filter((i) => i.columnId === toColumnId);
        const others = without.filter((i) => i.columnId !== toColumnId);
        const idx = colItems.findIndex((i) => i.id === beforeItemId);
        if (idx >= 0) colItems.splice(idx, 0, moving);
        else colItems.push(moving);
        next = [...others, ...colItems];
      }
    }
    setItems(next);
    fire('move', {
      itemId,
      fromColumnId: from.columnId,
      toColumnId,
      beforeItemId: beforeItemId || null,
      item: next.find((i) => i.id === itemId),
      items: next,
    });
  };

  const renderCard = (item: AddonKanbanItem) => {
    const assignee = item.meta?.assignee != null ? String(item.meta.assignee) : '';
    const priority = item.meta?.priority != null ? String(item.meta.priority) : '';
    const hours = item.meta?.hours != null ? String(item.meta.hours) : '';
    const dueDate = item.meta?.dueDate != null ? String(item.meta.dueDate) : '';
    const tags = Array.isArray(item.meta?.tags)
      ? (item.meta!.tags as unknown[]).map((t) => String(t))
      : [];
    const isOver = dragOverItemId === item.id;

    return (
      <div
        key={item.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', item.id);
          e.dataTransfer.effectAllowed = 'move';
          setDragId(item.id);
        }}
        onDragEnd={() => {
          setDragId(null);
          setDragOverItemId(null);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragOverItemId(item.id);
        }}
        onDragLeave={() => setDragOverItemId(null)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const id = e.dataTransfer.getData('text/plain') || dragId;
          setDragOverItemId(null);
          setDragId(null);
          if (!id || id === item.id) return;
          moveToColumn(id, item.columnId, item.id);
        }}
        onClick={() => fire('click', { itemId: item.id, columnId: item.columnId, item, items })}
        className={`bg-white dark:bg-gray-700 rounded-lg p-3 shadow-sm cursor-pointer hover:shadow-md transition-all ${
          isOver ? 'border-2 border-blue-500 border-dashed' : ''
        } ${dragId === item.id ? 'opacity-60' : ''}`}
        style={
          item.color
            ? { borderLeft: `4px solid ${item.color}` }
            : { borderLeft: '4px solid #d1d5db' }
        }
      >
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm mb-1 truncate">
          {item.title}
        </h4>
        {item.subtitle && (
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-2 line-clamp-2">{item.subtitle}</p>
        )}
        <div className="flex items-center flex-wrap gap-2 text-xs mb-1">
          {priority && (
            <span className="px-2 py-1 rounded bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-200">
              {priority}
            </span>
          )}
          {item.badge && (
            <span className="px-2 py-1 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200">
              {item.badge}
            </span>
          )}
          {hours && <span className="text-gray-500 dark:text-gray-400">⏱️ {hours}</span>}
          {dueDate && <span className="text-gray-500 dark:text-gray-400">📅 {dueDate}</span>}
          {tags.map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-600 text-gray-600 dark:text-gray-300"
            >
              {tag}
            </span>
          ))}
        </div>
        {assignee && (
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">👤 {assignee}</div>
        )}
      </div>
    );
  };

  return (
    <div
      className="min-h-[420px] h-[min(70vh,640px)] flex flex-col rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/20 overflow-hidden"
      data-addon-kanban={c.id}
    >
      {showToolbar && (
        <div className="mb-0 px-3 pt-3 pb-2 flex flex-wrap items-end justify-between gap-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/40">
          <div className="flex flex-wrap items-end gap-3">
            {showColumnPicker && allColumns.length > 0 && (
              <div ref={columnPickerRef} className="relative min-w-[160px]">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Columns
                </span>
                <button
                  type="button"
                  onClick={() => setColumnPickerOpen((open) => !open)}
                  className={inputClass + ' text-left'}
                  aria-expanded={columnPickerOpen}
                  aria-haspopup="dialog"
                >
                  {hiddenCount === 0
                    ? 'All columns'
                    : `${visibleColumns.length}/${allColumns.length} visible`}
                </button>
                {columnPickerOpen && (
                  <div
                    role="dialog"
                    aria-label="Kanban column visibility"
                    className="absolute z-30 mt-1 w-72 max-h-72 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg p-2"
                  >
                    <p className="px-1 pb-2 text-[11px] text-gray-500 dark:text-gray-400">
                      Choose which columns to show
                    </p>
                    {allColumns.map((col) => {
                      const visible = !hiddenColumnIds.includes(col.id);
                      return (
                        <label
                          key={col.id}
                          className="flex items-center gap-2 px-1 py-1.5 text-sm text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700/60 rounded cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={visible}
                            onChange={(e) => toggleColumnVisibility(col.id, e.target.checked)}
                          />
                          <span
                            className="truncate"
                            style={col.color ? { color: col.color } : undefined}
                          >
                            {col.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {filterDefs.map((def) => (
              <div key={def.id} className="min-w-[12rem]">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                  {def.label}
                </span>
                {def.type === 'search' && (
                  <input
                    type="search"
                    className={inputClass}
                    placeholder={def.placeholder || 'Search…'}
                    value={String(filterValues[def.id] ?? '')}
                    onChange={(e) => setFilterValue(def.id, e.target.value)}
                  />
                )}
                {def.type === 'select' && (
                  <select
                    className={inputClass}
                    value={
                      filterValues[def.id] == null || filterValues[def.id] === ''
                        ? ''
                        : String(filterValues[def.id])
                    }
                    onChange={(e) =>
                      setFilterValue(def.id, e.target.value === '' ? null : e.target.value)
                    }
                  >
                    <option value="">{def.placeholder || 'All'}</option>
                    {(def.options || []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
                {def.type === 'multiselect' && (
                  <select
                    multiple
                    className={inputClass + ' h-auto min-h-[2.25rem] py-1'}
                    value={
                      Array.isArray(filterValues[def.id])
                        ? (filterValues[def.id] as string[])
                        : []
                    }
                    onChange={(e) => {
                      const selected = Array.from(e.target.selectedOptions).map((o) => o.value);
                      setFilterValue(def.id, selected);
                    }}
                  >
                    {(def.options || []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
                {def.type === 'toggle' && (
                  <label className="inline-flex items-center gap-2 h-9 px-2 text-sm text-gray-800 dark:text-gray-100">
                    <input
                      type="checkbox"
                      checked={filterValues[def.id] === true}
                      onChange={(e) => setFilterValue(def.id, e.target.checked)}
                    />
                    {def.placeholder || def.label}
                  </label>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(c.toolbarActions || []).map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={!!action.disabled}
                className={buttonVariantClass(action.variant || 'secondary') + ' !text-sm !h-9'}
                onClick={() => fire('toolbar', { actionId: action.id })}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visibleColumns.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-gray-500 dark:text-gray-400">
          No columns visible — use Columns to show at least one.
        </div>
      ) : (
        <div className="w-full overflow-x-auto flex-1 min-h-0 p-3">
          <div
            className="grid gap-4 h-full min-h-[360px]"
            style={{ gridTemplateColumns: `repeat(${columnsPerRow}, minmax(260px, 1fr))` }}
          >
            {visibleColumns.map((col) => {
              const colItems = filteredItems.filter((i) => i.columnId === col.id);
              return (
                <div
                  key={col.id}
                  className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 h-full min-h-0 flex flex-col overflow-hidden"
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain') || dragId;
                    setDragId(null);
                    setDragOverItemId(null);
                    if (!id) return;
                    const current = items.find((i) => i.id === id);
                    if (!current || current.columnId === col.id) return;
                    moveToColumn(id, col.id);
                  }}
                >
                  <div className="flex items-center justify-between mb-4 shrink-0">
                    <h3
                      className="font-bold text-gray-900 dark:text-white"
                      style={col.color ? { color: col.color } : undefined}
                    >
                      {col.label}
                    </h3>
                    <span className="bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold px-2 py-1 rounded-full">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 overflow-y-auto pr-1 min-h-[40px]">
                    {colItems.map((item) => renderCard(item))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
