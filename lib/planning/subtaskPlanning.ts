/** Hours matching epsilon for distribute validation (decimal hours). */
export const SUBTASK_HOURS_EPSILON = 0.01;

export type SubtaskPlanningAction = 'keep' | 'distribute' | 'rollup';

export type AllocationSlot = {
  date: string;
  hours: number;
  startTime?: string | null;
  endTime?: string | null;
};

export type ChildAllocationRow = {
  childIndex: number;
  date: string;
  hours: number;
  startTime: string | null;
  endTime: string | null;
};

export function sumHours(values: Array<number | null | undefined>): number {
  let total = 0;
  for (const value of values) {
    total += Number(value) || 0;
  }
  return total;
}

export function hoursMatch(a: number, b: number, epsilon: number = SUBTASK_HOURS_EPSILON): boolean {
  return Math.abs(a - b) <= epsilon;
}

export function assertChildHoursMatchParent(
  parentHours: number,
  childHours: Array<number | null | undefined>,
  epsilon: number = SUBTASK_HOURS_EPSILON
): { ok: true; sum: number } | { ok: false; sum: number; remaining: number } {
  const sum = sumHours(childHours);
  const parent = Number(parentHours) || 0;
  if (!hoursMatch(sum, parent, epsilon)) {
    return { ok: false, sum, remaining: parent - sum };
  }
  return { ok: true, sum };
}

/** Relative weights from manual child hours. Zero-sum returns equal weights. */
export function weightsFromHours(childHours: Array<number | null | undefined>): number[] {
  const values = childHours.map((h) => Math.max(0, Number(h) || 0));
  const total = values.reduce((sum, v) => sum + v, 0);
  if (values.length === 0) return [];
  if (total <= 0) {
    const equal = 1 / values.length;
    return values.map(() => equal);
  }
  return values.map((v) => v / total);
}

/**
 * Subdivide one header's day slots across children by fixed weights.
 * Consumes 100% of the slot pool (last child absorbs remainder rounding).
 */
export function subdivideHeaderSlots(
  slots: AllocationSlot[],
  weights: number[]
): ChildAllocationRow[] {
  if (slots.length === 0 || weights.length === 0) return [];

  const poolHours = slots.reduce((sum, slot) => sum + Math.max(0, Number(slot.hours) || 0), 0);
  if (poolHours <= 0) return [];

  const targets = weights.map((w) => poolHours * w);
  // Fix rounding so targets sum exactly to poolHours
  let targetsSum = targets.reduce((s, v) => s + v, 0);
  if (targets.length > 0 && Math.abs(targetsSum - poolHours) > 1e-9) {
    targets[targets.length - 1] += poolHours - targetsSum;
  }

  const remaining = [...targets];
  const rows: ChildAllocationRow[] = [];

  for (const slot of slots) {
    let slotLeft = Math.max(0, Number(slot.hours) || 0);
    if (slotLeft <= 0) continue;

    const slotStart = slot.startTime || null;
    const slotEnd = slot.endTime || null;
    const slotMinutes = slotLeft * 60;
    let cursorMinutes: number | null = null;
    if (slotStart && /^\d{1,2}:\d{2}/.test(String(slotStart))) {
      const [hh, mm] = String(slotStart).split(':').map(Number);
      cursorMinutes = (hh || 0) * 60 + (mm || 0);
    }

    for (let i = 0; i < remaining.length; i++) {
      if (slotLeft <= 1e-9) break;
      if (remaining[i] <= 1e-9) continue;

      const take = Math.min(slotLeft, remaining[i]);
      if (take <= 1e-9) continue;

      let startTime: string | null = null;
      let endTime: string | null = null;
      if (cursorMinutes !== null) {
        const start = cursorMinutes;
        const end = start + take * 60;
        startTime = formatMinutes(start);
        endTime = formatMinutes(end);
        cursorMinutes = end;
      } else if (slotStart || slotEnd) {
        startTime = slotStart;
        endTime = slotEnd;
      }

      rows.push({
        childIndex: i,
        date: String(slot.date).split('T')[0],
        hours: roundHours(take),
        startTime,
        endTime,
      });

      remaining[i] -= take;
      slotLeft -= take;
    }

    // Absorb tiny leftover into last child that already received something in this slot
    if (slotLeft > 1e-6 && rows.length > 0) {
      const last = rows[rows.length - 1];
      if (last.date === String(slot.date).split('T')[0]) {
        last.hours = roundHours(last.hours + slotLeft);
        remaining[last.childIndex] = Math.max(0, remaining[last.childIndex] - slotLeft);
      }
    }
  }

  // Any residual target hours (float dust) attach to last slot for that child
  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i] <= SUBTASK_HOURS_EPSILON) continue;
    const lastSlot = slots[slots.length - 1];
    if (!lastSlot) continue;
    rows.push({
      childIndex: i,
      date: String(lastSlot.date).split('T')[0],
      hours: roundHours(remaining[i]),
      startTime: lastSlot.startTime || null,
      endTime: lastSlot.endTime || null,
    });
    remaining[i] = 0;
  }

  return rows.filter((row) => row.hours > 0);
}

function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60) % 24;
  const mins = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}

export type EstimateContributingTask = {
  Id: number;
  ParentTaskId?: number | null;
  EstimatedHours?: number | null;
  EstimateMode?: string | null;
};

/**
 * Tasks whose EstimatedHours contribute to project totals:
 * - classic leaves (no children), OR
 * - parents with EstimateMode=fixed (count once; exclude their descendants).
 */
export function getEstimateContributingTasks<T extends EstimateContributingTask>(tasks: T[]): T[] {
  const byParent = new Set<number>();
  for (const task of tasks) {
    const parentId = task.ParentTaskId == null ? null : Number(task.ParentTaskId);
    if (parentId != null && Number.isFinite(parentId)) {
      byParent.add(parentId);
    }
  }

  const fixedParentIds = new Set<number>();
  for (const task of tasks) {
    if (byParent.has(Number(task.Id)) && String(task.EstimateMode || 'rollup') === 'fixed') {
      fixedParentIds.add(Number(task.Id));
    }
  }

  const underFixed = new Set<number>();
  if (fixedParentIds.size > 0) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const task of tasks) {
        const id = Number(task.Id);
        const parentId = task.ParentTaskId == null ? null : Number(task.ParentTaskId);
        if (parentId == null || underFixed.has(id)) continue;
        if (fixedParentIds.has(parentId) || underFixed.has(parentId)) {
          underFixed.add(id);
          changed = true;
        }
      }
    }
  }

  return tasks.filter((task) => {
    const id = Number(task.Id);
    if (underFixed.has(id)) return false;
    if (fixedParentIds.has(id)) return true;
    return !byParent.has(id);
  });
}

export function sumEstimateContributingHours<T extends EstimateContributingTask>(tasks: T[]): number {
  return getEstimateContributingTasks(tasks).reduce(
    (sum, task) => sum + (parseFloat(String(task.EstimatedHours || 0)) || 0),
    0
  );
}

export function parentNeedsSubtaskPlanningChoice(input: {
  childCount: number;
  estimatedHours?: number | null;
  hasAllocations?: boolean;
  allocationHeaderCount?: number;
}): boolean {
  if (Number(input.childCount) > 0) return false;
  const hours = Number(input.estimatedHours) || 0;
  const hasAlloc =
    Boolean(input.hasAllocations) || (Number(input.allocationHeaderCount) || 0) > 0;
  return hours > 0 || hasAlloc;
}
