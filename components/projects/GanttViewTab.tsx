'use client';
import { useI18n } from '@/lib/i18n/provider';

import { useMemo } from 'react';
import { GanttChart, type GanttItem } from '@tiag0ss/tsui/gantt';
import { Task } from '@/lib/api/tasks';

function toIsoDate(value?: string): string | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : null;
}

export function GanttViewTab({ tasks }: { tasks: Task[] }) {
  const { t } = useI18n();

  const items = useMemo<GanttItem[]>(() => {
    return tasks
      .filter((task) => toIsoDate(task.PlannedStartDate) && toIsoDate(task.PlannedEndDate))
      .sort((a, b) => Number(a.DisplayOrder || 0) - Number(b.DisplayOrder || 0))
      .map((task) => ({
        id: String(task.Id),
        label: task.TaskName,
        start: toIsoDate(task.PlannedStartDate) as string,
        end: toIsoDate(task.PlannedEndDate) as string,
        parentId: task.ParentTaskId ? String(task.ParentTaskId) : null,
        subtitle: task.AssigneeName || t('lit.unassigned'),
        color: task.TaskTypeColor || undefined,
        meta: { taskId: task.Id },
      }));
  }, [tasks, t]);

  if (items.length === 0) {
    return (
      <div className="rounded-lg bg-white p-12 text-center shadow dark:bg-gray-800">
        <h3 className="mb-2 text-xl font-semibold text-gray-900 dark:text-white">
          {t('lit.noPlannedTasksInThisPeriod')}
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          {t('lit.tasksNeedToBePlannedInThePlanningSectionToAppearInTheGanttChart')}
        </p>
      </div>
    );
  }

  return (
    <GanttChart
      items={items}
      scale="month"
      scales={['week', 'month']}
      labels={{
        today: t('lit.today'),
        next: t('lit.next'),
        month: t('lit.month'),
        empty: t('lit.noPlannedTasksInThisPeriod'),
      }}
    />
  );
}
