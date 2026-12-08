import {
  addonGanttBarOffset,
  addonGanttCustomDayCount,
  addonGanttDayWidthPx,
  addonGanttNavStepDays,
  addonGanttVisibleDays,
  buildAddonGanttDayColumns,
  clipAddonGanttBar,
  flattenAddonGanttTree,
  groupAddonGanttMonths,
  initialExpandedIds,
  normalizeAddonGanttScale,
  resolveAddonGanttRange,
  shiftAddonGanttRange,
} from '@/lib/addons/addonGanttLayout';
import type { AddonGanttItem } from '@/lib/addons/boardTypes';

describe('addonGanttLayout', () => {
  it('uses Planning-aligned day widths and spans', () => {
    expect(addonGanttDayWidthPx('day')).toBe(40);
    expect(addonGanttDayWidthPx('week')).toBe(32);
    expect(addonGanttDayWidthPx('month')).toBe(20);
    expect(addonGanttDayWidthPx('custom', 14)).toBe(40);
    expect(addonGanttDayWidthPx('custom', 90)).toBe(20);
    expect(addonGanttVisibleDays('day')).toBe(14);
    expect(addonGanttVisibleDays('week')).toBe(30);
    expect(addonGanttVisibleDays('month')).toBe(90);
    expect(addonGanttNavStepDays('day')).toBe(7);
    expect(addonGanttNavStepDays('week')).toBe(7);
    expect(addonGanttNavStepDays('month')).toBe(30);
    expect(addonGanttNavStepDays('custom', 21)).toBe(21);
  });

  it('normalizes scale against allowed modes including custom', () => {
    expect(normalizeAddonGanttScale('month')).toBe('month');
    expect(normalizeAddonGanttScale('custom')).toBe('custom');
    expect(normalizeAddonGanttScale('year' as never, ['week', 'month'])).toBe('week');
  });

  it('clips bars to the visible window', () => {
    expect(clipAddonGanttBar(-2, 5, 14)).toEqual({
      leftDays: 0,
      widthDays: 3,
      clippedStart: true,
      clippedEnd: false,
    });
    expect(clipAddonGanttBar(12, 5, 14)).toEqual({
      leftDays: 12,
      widthDays: 2,
      clippedStart: false,
      clippedEnd: true,
    });
    expect(clipAddonGanttBar(14, 3, 14)).toBeNull();
    expect(addonGanttCustomDayCount('2026-12-01', '2026-12-10')).toBe(10);
  });

  it('builds day columns with weekend and today flags', () => {
    const cols = buildAddonGanttDayColumns('2026-12-05', 4, '2026-12-08');
    expect(cols).toHaveLength(4);
    expect(cols[0].iso).toBe('2026-12-05');
    expect(cols[0].isWeekend).toBe(true);
    expect(cols[3].isToday).toBe(true);
  });

  it('groups months and shifts range', () => {
    const cols = buildAddonGanttDayColumns('2026-11-29', 5, '2026-12-01');
    const months = groupAddonGanttMonths(cols);
    expect(months.reduce((n, g) => n + g.count, 0)).toBe(5);
    expect(shiftAddonGanttRange('2026-12-01', 30, 7).start).toBe('2026-12-08');
  });

  it('flattens multi-level parentId trees with expand/collapse', () => {
    const items: AddonGanttItem[] = [
      { id: 'epic', label: 'Epic', start: '2026-12-01', end: '2026-12-20' },
      { id: 'build', parentId: 'epic', label: 'Build', start: '2026-12-05', end: '2026-12-15' },
      { id: 'api', parentId: 'build', label: 'API', start: '2026-12-05', end: '2026-12-10' },
      { id: 'qa', label: 'QA', start: '2026-12-16', end: '2026-12-20' },
    ];
    const open = initialExpandedIds(items);
    expect(open.has('epic')).toBe(true);
    expect(open.has('build')).toBe(true);

    const all = flattenAddonGanttTree(items, open);
    expect(all.map((r) => r.item.id)).toEqual(['epic', 'build', 'api', 'qa']);
    expect(all.find((r) => r.item.id === 'api')?.level).toBe(2);

    const collapsed = new Set(['epic']);
    const partial = flattenAddonGanttTree(items, collapsed);
    expect(partial.map((r) => r.item.id)).toEqual(['epic', 'build', 'qa']);
  });

  it('resolves fixed visible days and bar offsets', () => {
    const range = resolveAddonGanttRange(
      [{ start: '2026-12-08', end: '2026-12-10' }],
      'week',
      '2026-12-08'
    );
    expect(range.days).toBe(30);
    expect(addonGanttBarOffset(range.start, '2026-12-08', '2026-12-10').spanDays).toBe(3);
  });
});
