import { pool, RowDataPacket, ResultSetHeader } from '../config/database';
import {
  assertChildHoursMatchParent,
  parentNeedsSubtaskPlanningChoice,
  subdivideHeaderSlots,
  weightsFromHours,
  type AllocationSlot,
  type SubtaskPlanningAction,
} from '../../lib/planning/subtaskPlanning';
import logger from '../utils/logger';

export type BatchSubtaskInput = {
  taskName: string;
  estimatedHours?: number | null;
  status?: number | null;
  priority?: number | null;
  taskType?: number | null;
  assignedTo?: number | null;
  dueDate?: string | null;
  description?: string | null;
  synapseVaultId?: number | null;
  synapseNoteId?: number | null;
  synapseMarkerId?: string | null;
  synapseNoteUrl?: string | null;
};

export type ParentBreakdownGate = {
  needsChoice: boolean;
  estimatedHours: number;
  hasAllocations: boolean;
  allocationHeaderCount: number;
  childCount: number;
  estimateMode: string;
};

export async function getParentBreakdownGate(parentTaskId: number): Promise<ParentBreakdownGate | null> {
  const [parents] = await pool.execute<RowDataPacket[]>(
    `SELECT Id, EstimatedHours, EstimateMode FROM Tasks WHERE Id = ?`,
    [parentTaskId]
  );
  if (!parents[0]) return null;

  const [childRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) as Cnt FROM Tasks WHERE ParentTaskId = ?`,
    [parentTaskId]
  );
  const childCount = Number(childRows[0]?.Cnt || 0);

  const [headerRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) as Cnt FROM TaskAllocationHeaders WHERE TaskId = ?`,
    [parentTaskId]
  );
  const allocationHeaderCount = Number(headerRows[0]?.Cnt || 0);

  const [allocRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) as Cnt FROM TaskAllocations WHERE TaskId = ?`,
    [parentTaskId]
  );
  const hasAllocations = Number(allocRows[0]?.Cnt || 0) > 0 || allocationHeaderCount > 0;

  const estimatedHours = parseFloat(String(parents[0].EstimatedHours || 0)) || 0;

  return {
    needsChoice: parentNeedsSubtaskPlanningChoice({
      childCount,
      estimatedHours,
      hasAllocations,
      allocationHeaderCount,
    }),
    estimatedHours,
    hasAllocations,
    allocationHeaderCount,
    childCount,
    estimateMode: String(parents[0].EstimateMode || 'rollup'),
  };
}

type QueryExecutor = {
  execute: <T = RowDataPacket[]>(
    sql: string,
    params?: unknown[]
  ) => Promise<[T, unknown]>;
};

async function loadHeaderSlots(
  headerId: number,
  exec: QueryExecutor = pool
): Promise<AllocationSlot[]> {
  const [rows] = await exec.execute<RowDataPacket[]>(
    `SELECT AllocationDate, AllocatedHours, StartTime, EndTime
     FROM TaskAllocations
     WHERE TaskAllocationHeaderId = ?
     ORDER BY AllocationDate ASC, StartTime ASC, Id ASC`,
    [headerId]
  );
  return rows.map((row) => ({
    date: String(row.AllocationDate || '').split('T')[0],
    hours: parseFloat(String(row.AllocatedHours || 0)) || 0,
    startTime: row.StartTime ? String(row.StartTime).slice(0, 5) : null,
    endTime: row.EndTime ? String(row.EndTime).slice(0, 5) : null,
  }));
}

export async function distributeParentHeadersToChildren(params: {
  parentTaskId: number;
  childTaskIds: number[];
  childHours: number[];
  connection?: Awaited<ReturnType<typeof pool.getConnection>>;
}): Promise<number> {
  const exec: QueryExecutor = (params.connection || pool) as QueryExecutor;
  const weights = weightsFromHours(params.childHours);

  const [headers] = await exec.execute<RowDataPacket[]>(
    `SELECT Id FROM TaskAllocationHeaders WHERE TaskId = ? ORDER BY Id ASC`,
    [params.parentTaskId]
  );

  await exec.execute(`DELETE FROM TaskChildAllocations WHERE ParentTaskId = ?`, [params.parentTaskId]);

  let inserted = 0;
  const childDateBounds = new Map<number, { min: string; max: string }>();

  for (const header of headers) {
    const headerId = Number(header.Id);
    const slots = await loadHeaderSlots(headerId, exec);
    if (slots.length === 0) continue;

    const rows = subdivideHeaderSlots(slots, weights);
    if (rows.length === 0) continue;

    const values: unknown[] = [];
    const placeholders: string[] = [];
    for (const row of rows) {
      const childTaskId = params.childTaskIds[row.childIndex];
      if (!childTaskId) continue;
      placeholders.push('(?, ?, ?, ?, ?, ?, ?, ?)');
      values.push(
        params.parentTaskId,
        headerId,
        childTaskId,
        row.date,
        row.hours,
        1,
        row.startTime,
        row.endTime
      );

      const bounds = childDateBounds.get(childTaskId) || { min: row.date, max: row.date };
      if (row.date < bounds.min) bounds.min = row.date;
      if (row.date > bounds.max) bounds.max = row.date;
      childDateBounds.set(childTaskId, bounds);
    }

    if (placeholders.length === 0) continue;

    await exec.execute(
      `INSERT INTO TaskChildAllocations
       (ParentTaskId, TaskAllocationHeaderId, ChildTaskId, AllocationDate, AllocatedHours, Level, StartTime, EndTime)
       VALUES ${placeholders.join(', ')}`,
      values
    );
    inserted += placeholders.length;
  }

  for (const [childTaskId, bounds] of childDateBounds) {
    await exec.execute(
      `UPDATE Tasks SET PlannedStartDate = ?, PlannedEndDate = ? WHERE Id = ?`,
      [bounds.min, bounds.max, childTaskId]
    );
  }

  return inserted;
}

export function validateDistributeHours(
  parentHours: number,
  childHours: Array<number | null | undefined>
): { ok: true; sum: number } | { ok: false; sum: number; remaining: number } {
  return assertChildHoursMatchParent(parentHours, childHours);
}

export async function setParentEstimateMode(
  parentTaskId: number,
  mode: 'rollup' | 'fixed',
  estimatedHours?: number | null,
  connection?: Awaited<ReturnType<typeof pool.getConnection>>
): Promise<void> {
  const exec = connection || pool;
  if (estimatedHours === undefined) {
    await exec.execute(`UPDATE Tasks SET EstimateMode = ? WHERE Id = ?`, [mode, parentTaskId]);
    return;
  }
  await exec.execute(`UPDATE Tasks SET EstimateMode = ?, EstimatedHours = ? WHERE Id = ?`, [
    mode,
    estimatedHours,
    parentTaskId,
  ]);
}

export type { SubtaskPlanningAction };

export function logSubtaskBatchError(context: string, error: unknown): void {
  logger.error(context, { error: error instanceof Error ? error.message : error });
}

/** Type guard helper for insert results */
export function asInsertId(result: ResultSetHeader): number {
  return Number(result.insertId);
}
