import {
  addDaysIso,
  daysBetween,
  moveKanbanItem,
  resizeGanttItem,
} from '@/lib/addons/boardTypes';
import {
  addonForm,
  emptyFormAdapter,
  registerFormBridgeAdapter,
} from '@/lib/addons/formBridge';
import { allowlistForTarget } from '@/lib/addons/formFieldAllowlists';
import { KNOWN_CONTRIBUTION_TYPES, HOST_API_VERSION } from '@/lib/addons/constants';
import {
  contribute,
  clearAllRegistrations,
  getContribution,
} from '@/lib/addons/contributionRegistry';

describe('addon boards + form bridge', () => {
  afterEach(() => {
    clearAllRegistrations();
  });

  it('exposes hostApi 2 and board contribution types', () => {
    expect(HOST_API_VERSION).toBe(2);
    for (const t of [
      'kanban',
      'gantt',
      'table',
      'list',
      'chart',
      'emptyState',
      'metric',
      'tree',
      'timeline',
    ]) {
      expect(KNOWN_CONTRIBUTION_TYPES).toContain(t);
    }
  });

  it('moves kanban items and resizes gantt items', () => {
    const moved = moveKanbanItem(
      [
        { id: '1', columnId: 'a', title: 'One' },
        { id: '2', columnId: 'b', title: 'Two' },
      ],
      '1',
      'b',
      0
    );
    expect(moved.find((i) => i.id === '1')?.columnId).toBe('b');

    const resized = resizeGanttItem(
      [{ id: 'g1', label: 'G', start: '2026-01-01', end: '2026-01-03' }],
      'g1',
      '2026-01-02',
      '2026-01-05'
    );
    expect(resized[0].start).toBe('2026-01-02');
    expect(resized[0].end).toBe('2026-01-05');
    expect(daysBetween('2026-01-01', '2026-01-03')).toBe(2);
    expect(addDaysIso('2026-01-01', 2)).toBe('2026-01-03');
  });

  it('contribute returns a controller that can setItems', () => {
    const ctl = contribute({
      id: 'board.1',
      addonKey: 't',
      target: 'projects.page',
      region: 'header',
      type: 'kanban',
      items: [],
    });
    ctl.setItems([{ id: 'x', columnId: 'a', title: 'X' }]);
    expect(getContribution('board.1')?.items).toEqual([
      { id: 'x', columnId: 'a', title: 'X' },
    ]);
    ctl.destroy();
    expect(getContribution('board.1')).toBeUndefined();
  });

  it('form bridge respects allowlist and write guards', () => {
    const store: Record<string, unknown> = { taskName: 'A' };
    const unreg = registerFormBridgeAdapter({
      target: 'task.detail',
      getField: (n) => store[n],
      setField: (n, v) => {
        store[n] = v;
        return { ok: true };
      },
      canWrite: () => true,
    });
    expect(addonForm.getField('taskName')).toBe('A');
    expect(addonForm.setField('taskName', 'B')).toEqual({ ok: true });
    expect(store.taskName).toBe('B');
    expect(addonForm.setField('notAField', 1)).toEqual({
      ok: false,
      reason: 'field_not_allowlisted',
    });
    expect(allowlistForTarget('task.detail').some((f) => f.name === 'taskName')).toBe(true);
    expect(emptyFormAdapter('projects.page').setField('x', 1)).toEqual({
      ok: false,
      reason: 'no_writable_fields',
    });
    unreg();
  });

  it('form subscribe receives host changes', () => {
    const seen: Array<[string, unknown]> = [];
    const unsub = addonForm.subscribe('taskName', (n, v) => seen.push([n, v]));
    const unreg = registerFormBridgeAdapter({
      target: 'task.detail',
      getField: () => '',
      setField: () => ({ ok: true }),
    });
    addonForm.setField('taskName', 'Z');
    expect(seen).toEqual([['taskName', 'Z']]);
    unsub();
    unreg();
  });
});
