import { emitEvent } from './eventBus';
import type { AddonContext } from './contributionRegistry';

let getContextFn: (() => AddonContext) | null = null;

/** Called from host bootstrap to avoid circular imports. */
export function bindBoardEventContext(getter: () => AddonContext): void {
  getContextFn = getter;
}

/**
 * Canonical board bus event names (MyelinAddon.on / emitBoardEvent).
 * Keep in sync with board components + IDE catalog generator.
 */
export const ADDON_BOARD_EVENTS = [
  'kanban:itemClick',
  'kanban:itemMove',
  'kanban:filterChange',
  'kanban:columnVisibility',
  'kanban:toolbarAction',
  'gantt:itemClick',
  'gantt:itemMove',
  'gantt:itemResize',
  'gantt:scaleChange',
  'gantt:rangeChange',
  'gantt:toolbarAction',
  'table:rowClick',
  'table:rowAction',
  'table:selectionChange',
  'list:itemClick',
  'list:rowAction',
  'list:selectionChange',
  'chart:pointClick',
  'chart:kindChange',
  'emptyState:action',
  'metric:click',
  'tree:select',
  'tree:toggle',
  'timeline:itemClick',
] as const;

export type AddonBoardEventName = (typeof ADDON_BOARD_EVENTS)[number];

export const ADDON_BOARD_EVENT_DOCS: Record<AddonBoardEventName, string> = {
  'kanban:itemClick': 'Kanban card click — { contributionId, itemId, columnId, item, items }',
  'kanban:itemMove': 'Kanban drag — { itemId, fromColumnId, toColumnId, beforeItemId, item, items }',
  'kanban:filterChange': 'Kanban filter — { filterId, value, filters }',
  'kanban:columnVisibility': 'Kanban column picker — { hiddenColumnIds, visibleColumnIds }',
  'kanban:toolbarAction': 'Kanban toolbarActions click — { actionId }',
  'gantt:itemClick': 'Gantt bar/row click — { itemId, item, items, level }',
  'gantt:itemMove': 'Gantt drag move — { itemId, start, end, … }',
  'gantt:itemResize': 'Gantt resize — { itemId, start, end, … }',
  'gantt:scaleChange': 'Gantt view mode — { scale: day|week|month|custom }',
  'gantt:rangeChange': 'Gantt visible range — { start, end, days, scale }',
  'gantt:toolbarAction': 'Gantt toolbarActions click — { actionId }',
  'table:rowClick': 'Table row click — { rowId, itemId, row, rows }',
  'table:rowAction': 'Table row action — { actionId, rowId, row, rows }',
  'table:selectionChange': 'Table checkbox selection — { selectedIds, rows }',
  'list:itemClick': 'List item click — { itemId, item, items }',
  'list:rowAction': 'List row action — { actionId, itemId, item, items }',
  'list:selectionChange': 'List checkbox selection — { selectedIds, items }',
  'chart:pointClick': 'Chart point/segment click — { label, index, value, seriesName, kind? }',
  'chart:kindChange': 'Chart kind picker — { kind: bar|line|donut }',
  'emptyState:action': 'Empty-state CTA — { actionId }',
  'metric:click': 'Metric tile click — { metricId, metric }',
  'tree:select': 'Tree node select — { itemId, item, items }',
  'tree:toggle': 'Tree expand/collapse — { itemId, expanded, item }',
  'timeline:itemClick': 'Timeline row click — { itemId, item, items }',
};

export function emitBoardEvent(
  event: string,
  contributionId: string,
  payload: Record<string, unknown>,
  ctx?: AddonContext
): void {
  const base = getContextFn ? getContextFn() : {};
  void emitEvent(event, {
    contributionId,
    ...base,
    ...(ctx || {}),
    ...payload,
  });
}
