import {
  addDaysToDateKey,
  countVerticalLanesForRanges,
  dateRangesOverlap,
  getUnscheduledPaintRange,
  selectUnscheduledGanttEntries,
  shouldUseSingleVerticalLane,
  unionDateRanges,
} from '../../lib/planning/unscheduledGantt';

describe('selectUnscheduledGanttEntries', () => {
  const entries = [
    { date: '2026-01-10', source: 'done' as const, startDate: '2026-01-08' },
    { date: '2026-03-03', source: 'openToday' as const },
  ];

  it('keeps only today while any relevant task is open', () => {
    expect(selectUnscheduledGanttEntries(entries, true)).toEqual([
      { date: '2026-03-03', source: 'openToday' },
    ]);
  });

  it('keeps only done markers when closed', () => {
    expect(selectUnscheduledGanttEntries(entries, false)).toEqual([
      { date: '2026-01-10', source: 'done', startDate: '2026-01-08' },
    ]);
  });
});

describe('getUnscheduledPaintRange / unionDateRanges', () => {
  it('stretches done markers back to startDate', () => {
    expect(
      getUnscheduledPaintRange({ date: '2026-01-10', source: 'done', startDate: '2026-01-08' })
    ).toEqual({ startDate: '2026-01-08', endDate: '2026-01-10' });
  });

  it('gives openToday a 3-day span', () => {
    expect(getUnscheduledPaintRange({ date: '2026-03-03', source: 'openToday' })).toEqual({
      startDate: '2026-03-03',
      endDate: addDaysToDateKey('2026-03-03', 2),
    });
  });

  it('unions ranges for packing collision', () => {
    expect(
      unionDateRanges([
        { startDate: '2026-01-01', endDate: '2026-01-03' },
        { startDate: '2026-03-01', endDate: '2026-03-05' },
      ])
    ).toEqual({ startDate: '2026-01-01', endDate: '2026-03-05' });
  });
});

describe('shouldUseSingleVerticalLane', () => {
  it('collapses non-overlapping unscheduled markers', () => {
    expect(
      shouldUseSingleVerticalLane([
        { headerId: null, startDate: '2026-01-01', endDate: '2026-01-02' },
        { headerId: null, startDate: '2026-02-01', endDate: '2026-02-02' },
      ])
    ).toBe(true);
  });

  it('stacks horizontally overlapping unscheduled markers', () => {
    expect(
      shouldUseSingleVerticalLane([
        { headerId: null, startDate: '2026-01-01', endDate: '2026-01-10' },
        { headerId: null, startDate: '2026-01-05', endDate: '2026-01-08' },
      ])
    ).toBe(false);
  });

  it('never collapses allocation header segments', () => {
    expect(
      shouldUseSingleVerticalLane([
        { headerId: 1, startDate: '2026-01-01', endDate: '2026-01-05' },
        { headerId: 2, startDate: '2026-02-01', endDate: '2026-02-05' },
      ])
    ).toBe(false);
  });

  it('detects date range overlap', () => {
    expect(
      dateRangesOverlap(
        { startDate: '2026-01-01', endDate: '2026-01-10' },
        { startDate: '2026-01-10', endDate: '2026-01-12' }
      )
    ).toBe(true);
    expect(
      dateRangesOverlap(
        { startDate: '2026-01-01', endDate: '2026-01-05' },
        { startDate: '2026-01-06', endDate: '2026-01-12' }
      )
    ).toBe(false);
  });
});

describe('countVerticalLanesForRanges', () => {
  it('returns 1 for non-overlapping ranges', () => {
    expect(
      countVerticalLanesForRanges([
        { startDate: '2026-01-01', endDate: '2026-01-02' },
        { startDate: '2026-02-01', endDate: '2026-02-02' },
      ])
    ).toBe(1);
  });

  it('returns 2 when two ranges overlap', () => {
    expect(
      countVerticalLanesForRanges([
        { startDate: '2026-01-01', endDate: '2026-01-10' },
        { startDate: '2026-01-05', endDate: '2026-01-08' },
      ])
    ).toBe(2);
  });
});
