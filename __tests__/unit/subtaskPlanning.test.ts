import {
  assertChildHoursMatchParent,
  getEstimateContributingTasks,
  parentNeedsSubtaskPlanningChoice,
  subdivideHeaderSlots,
  sumEstimateContributingHours,
  weightsFromHours,
} from '@/lib/planning/subtaskPlanning';

describe('subtaskPlanning', () => {
  describe('assertChildHoursMatchParent', () => {
    it('passes when sums match within epsilon', () => {
      const result = assertChildHoursMatchParent(10, [4, 6]);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.sum).toBe(10);
    });

    it('fails when sums differ', () => {
      const result = assertChildHoursMatchParent(10, [3, 3]);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.sum).toBe(6);
        expect(result.remaining).toBe(4);
      }
    });
  });

  describe('weightsFromHours', () => {
    it('returns proportional weights', () => {
      expect(weightsFromHours([10, 6, 4])).toEqual([0.5, 0.3, 0.2]);
    });

    it('returns equal weights when all zero', () => {
      expect(weightsFromHours([0, 0])).toEqual([0.5, 0.5]);
    });
  });

  describe('subdivideHeaderSlots', () => {
    it('consumes 100% of the header pool with manual weights', () => {
      const slots = [
        { date: '2026-01-05', hours: 4, startTime: '09:00', endTime: '13:00' },
        { date: '2026-01-06', hours: 4, startTime: '09:00', endTime: '13:00' },
      ];
      const rows = subdivideHeaderSlots(slots, [0.5, 0.5]);
      const byChild = [0, 0];
      for (const row of rows) {
        byChild[row.childIndex] += row.hours;
      }
      expect(byChild[0] + byChild[1]).toBeCloseTo(8, 1);
      expect(byChild[0]).toBeCloseTo(4, 1);
      expect(byChild[1]).toBeCloseTo(4, 1);
      expect(rows.every((r) => r.date === '2026-01-05' || r.date === '2026-01-06')).toBe(true);
    });

    it('applies uneven weights across one header', () => {
      const slots = [{ date: '2026-02-01', hours: 10, startTime: null, endTime: null }];
      const rows = subdivideHeaderSlots(slots, weightsFromHours([7, 3]));
      const byChild = [0, 0];
      for (const row of rows) {
        byChild[row.childIndex] += row.hours;
      }
      expect(byChild[0]).toBeCloseTo(7, 1);
      expect(byChild[1]).toBeCloseTo(3, 1);
    });
  });

  describe('getEstimateContributingTasks', () => {
    it('counts leaves only for classic rollup parents', () => {
      const tasks = [
        { Id: 1, ParentTaskId: null, EstimatedHours: 99, EstimateMode: 'rollup' },
        { Id: 2, ParentTaskId: 1, EstimatedHours: 4, EstimateMode: 'rollup' },
        { Id: 3, ParentTaskId: 1, EstimatedHours: 6, EstimateMode: 'rollup' },
      ];
      const contributing = getEstimateContributingTasks(tasks);
      expect(contributing.map((t) => t.Id).sort()).toEqual([2, 3]);
      expect(sumEstimateContributingHours(tasks)).toBe(10);
    });

    it('counts fixed parent once and excludes descendants', () => {
      const tasks = [
        { Id: 1, ParentTaskId: null, EstimatedHours: 40, EstimateMode: 'fixed' },
        { Id: 2, ParentTaskId: 1, EstimatedHours: 5, EstimateMode: 'rollup' },
        { Id: 3, ParentTaskId: 1, EstimatedHours: 7, EstimateMode: 'rollup' },
        { Id: 4, ParentTaskId: null, EstimatedHours: 3, EstimateMode: 'rollup' },
      ];
      const contributing = getEstimateContributingTasks(tasks);
      expect(contributing.map((t) => t.Id).sort()).toEqual([1, 4]);
      expect(sumEstimateContributingHours(tasks)).toBe(43);
    });
  });

  describe('parentNeedsSubtaskPlanningChoice', () => {
    it('requires choice for first child under budgeted parent', () => {
      expect(
        parentNeedsSubtaskPlanningChoice({
          childCount: 0,
          estimatedHours: 8,
          hasAllocations: false,
        })
      ).toBe(true);
    });

    it('requires choice when allocations exist without estimate', () => {
      expect(
        parentNeedsSubtaskPlanningChoice({
          childCount: 0,
          estimatedHours: 0,
          hasAllocations: true,
        })
      ).toBe(true);
    });

    it('does not require choice when children already exist', () => {
      expect(
        parentNeedsSubtaskPlanningChoice({
          childCount: 2,
          estimatedHours: 8,
          hasAllocations: true,
        })
      ).toBe(false);
    });
  });
});
