import { ADDON_BOARD_EVENTS, ADDON_BOARD_EVENT_DOCS } from '@/lib/addons/boardEvents';

describe('addon board events', () => {
  it('lists canonical bus names for every board surface', () => {
    expect(ADDON_BOARD_EVENTS).toEqual(
      expect.arrayContaining([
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
      ])
    );
    expect(new Set(ADDON_BOARD_EVENTS).size).toBe(ADDON_BOARD_EVENTS.length);
  });

  it('has documentation for every board event', () => {
    for (const name of ADDON_BOARD_EVENTS) {
      expect(ADDON_BOARD_EVENT_DOCS[name]?.length).toBeGreaterThan(10);
    }
  });
});
