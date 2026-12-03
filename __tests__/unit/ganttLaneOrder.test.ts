import {
  compareGanttStaircaseOrder,
  ganttLaneKindRank,
  resolveGanttLaneKind,
} from '../../lib/planning/ganttLaneOrder';

describe('resolveGanttLaneKind', () => {
  it('classifies painted allocations as planned', () => {
    expect(
      resolveGanttLaneKind({
        hasPaintedAllocations: true,
        isUnscheduledForUser: true,
        hasOpenUnscheduledRelevant: true,
      })
    ).toBe('planned');
  });

  it('classifies closed unscheduled markers', () => {
    expect(
      resolveGanttLaneKind({
        hasPaintedAllocations: false,
        isUnscheduledForUser: true,
        hasOpenUnscheduledRelevant: false,
      })
    ).toBe('closedUnscheduled');
  });

  it('classifies open unscheduled markers', () => {
    expect(
      resolveGanttLaneKind({
        hasPaintedAllocations: false,
        isUnscheduledForUser: true,
        hasOpenUnscheduledRelevant: true,
      })
    ).toBe('openUnscheduled');
  });
});

describe('ganttLaneKindRank', () => {
  it('orders planned before closed before open unscheduled', () => {
    expect(ganttLaneKindRank('planned')).toBeLessThan(ganttLaneKindRank('closedUnscheduled'));
    expect(ganttLaneKindRank('closedUnscheduled')).toBeLessThan(
      ganttLaneKindRank('openUnscheduled')
    );
  });
});

describe('compareGanttStaircaseOrder', () => {
  it('sorts by start date then end date then id', () => {
    const items = [
      { startDate: '2026-03-10', endDate: '2026-03-20', id: 1285 },
      { startDate: '2026-02-20', endDate: '2026-03-10', id: 246 },
      { startDate: '2026-03-10', endDate: '2026-03-12', id: 100 },
    ];
    items.sort(compareGanttStaircaseOrder);
    expect(items.map((item) => item.id)).toEqual([246, 100, 1285]);
  });
});
