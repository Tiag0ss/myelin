'use client';
import { useI18n } from '@/lib/i18n/provider';

import { useEffect, useMemo, useState } from 'react';
import { getApiUrl } from '@/lib/api/config';
import { downloadTablePdf } from '@/lib/api/pdfExport';
import { stripHtml } from '@/lib/stripHtml';
import { useFormatHours } from '@/lib/useFormatHours';
import { useColorVision } from '@/hooks/useColorVision';
import PageTabs from '@/components/PageTabs';
import NestedAddonTabBody from '@/components/addons/NestedAddonTabBody';
import { FlowMetricsPanel } from '@/components/projects/reporting/FlowMetricsPanel';
import { ReportingSummaryPanel } from '@/components/projects/reporting/ReportingSummaryPanel';
import { ReportingByUserPanel } from '@/components/projects/reporting/ReportingByUserPanel';
import { ReportingAllocationsPanel } from '@/components/projects/reporting/ReportingAllocationsPanel';
import { ReportingTimeEntriesPanel } from '@/components/projects/reporting/ReportingTimeEntriesPanel';
import { ReportingTaskDetailModal } from '@/components/projects/reporting/ReportingTaskDetailModal';
import { ReportingSchedulesPanel } from '@/components/projects/reporting/ReportingSchedulesPanel';
import { useNestedAddonPageTabs } from '@/hooks/useNestedAddonPageTabs';
import type { AddonContext } from '@/lib/addons/contributionRegistry';

export function ReportingTab({
  projectId,
  organizationId,
  token,
  onOpenTask,
  addonContext,
}: {
  projectId: number;
  organizationId: number;
  token: string;
  onOpenTask?: (task: any) => void;
  addonContext?: AddonContext;
}) {
  const { t } = useI18n();
  const decimalHoursToHMS = useFormatHours();
  const { pillStyle } = useColorVision();
  const [reportTab, setReportTab] = useState<string>('summary');
  const nativeReportTabs = useMemo(
    () => [
      { id: 'summary', label: t('lit.summary') },
      { id: 'byUser', label: t('lit.byUser') },
      { id: 'allocations', label: t('lit.allocatedHours') },
      { id: 'timeEntries', label: t('lit.timeEntries') },
      { id: 'flowMetrics', label: t('lit.flowMetrics') },
      { id: 'schedules', label: t('lit.schedules') },
    ],
    [t]
  );
  const {
    tabs: reportPageTabs,
    isAddonSubTab,
    region: reportingAddonRegion,
  } = useNestedAddonPageTabs({
    target: 'project.detail',
    parentTabId: 'reporting',
    nativeTabs: nativeReportTabs,
    context: addonContext,
    activeId: reportTab,
  });
  const [allocations, setAllocations] = useState<any[]>([]);
  const [timeEntries, setTimeEntries] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [userStats, setUserStats] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [alertMessage, setAlertMessage] = useState<{ title: string; message: string } | null>(null);

  const showAlert = (title: string, message: string) => {
    setAlertMessage({ title, message });
  };

  const closeAlert = () => {
    setAlertMessage(null);
  };

  useEffect(() => {
    if (isAddonSubTab) {
      setIsLoading(false);
      setError('');
      return;
    }
    if (reportTab === 'summary') {
      loadTasksSummary();
    } else if (reportTab === 'byUser') {
      loadUserStats();
    } else if (reportTab === 'allocations') {
      loadAllocations();
    } else if (reportTab === 'timeEntries') {
      loadTimeEntries();
    } else if (reportTab === 'flowMetrics') {
      setIsLoading(false);
      setError('');
    } else if (reportTab === 'schedules') {
      setIsLoading(false);
      setError('');
    }
  }, [reportTab, projectId, isAddonSubTab]);

  const loadAllocations = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${getApiUrl()}/api/task-allocations/project/${projectId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadAllocations'));
      }

      const data = await response.json();
      setAllocations(data.allocations || []);
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadAllocations'));
      setAllocations([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTimeEntries = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${getApiUrl()}/api/time-entries/project/${projectId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadTimeEntries'));
      }

      const data = await response.json();
      setTimeEntries(data.entries || []);
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadTimeEntries'));
      setTimeEntries([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadUserStats = async () => {
    setIsLoading(true);
    setError('');
    try {
      const allocResponse = await fetch(`${getApiUrl()}/api/task-allocations/project/${projectId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const allocData = allocResponse.ok ? await allocResponse.json() : { allocations: [] };

      const entriesResponse = await fetch(`${getApiUrl()}/api/time-entries/project/${projectId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const entriesData = entriesResponse.ok ? await entriesResponse.json() : { entries: [] };

      const tasksResponse = await fetch(`${getApiUrl()}/api/tasks/project/${projectId}/summary`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const tasksData = tasksResponse.ok ? await tasksResponse.json() : { tasks: [] };

      const userMap = new Map<number, any>();

      (allocData.allocations || []).forEach((a: any) => {
        if (!a.UserId) return;
        if (!userMap.has(a.UserId)) {
          userMap.set(a.UserId, {
            UserId: a.UserId,
            Username: a.Username || t('lit.unknown'),
            TotalAllocated: 0,
            TotalWorked: 0,
            TasksAssigned: new Set(),
            TasksWorked: new Set(),
            Allocations: [],
            TimeEntries: [],
          });
        }
        const user = userMap.get(a.UserId);
        user.TotalAllocated += parseFloat(a.AllocatedHours || 0);
        user.TasksAssigned.add(a.TaskId);
        user.Allocations.push(a);
      });

      (entriesData.entries || []).forEach((e: any) => {
        if (!e.UserId) return;
        if (!userMap.has(e.UserId)) {
          userMap.set(e.UserId, {
            UserId: e.UserId,
            Username: e.Username || t('lit.unknown'),
            TotalAllocated: 0,
            TotalWorked: 0,
            TasksAssigned: new Set(),
            TasksWorked: new Set(),
            Allocations: [],
            TimeEntries: [],
          });
        }
        const user = userMap.get(e.UserId);
        user.TotalWorked += parseFloat(e.Hours || 0);
        user.TasksWorked.add(e.TaskId);
        user.TimeEntries.push(e);
      });

      const taskMap = new Map<number, any>((tasksData.tasks || []).map((t: any) => [t.Id, t]));
      const stats = Array.from(userMap.values()).map((user) => ({
        ...user,
        TasksAssigned: user.TasksAssigned.size,
        TasksWorked: user.TasksWorked.size,
        Allocations: user.Allocations.map((a: any) => ({
          ...a,
          TaskName: taskMap.get(a.TaskId)?.TaskName || t('lit.unknownTask'),
        })),
        TimeEntries: user.TimeEntries.map((e: any) => ({
          ...e,
          TaskName: taskMap.get(e.TaskId)?.TaskName || t('lit.unknownTask'),
        })),
      }));

      stats.sort((a, b) => b.TotalWorked - a.TotalWorked);
      setUserStats(stats);
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadUserStats'));
      setUserStats([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTasksSummary = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${getApiUrl()}/api/tasks/project/${projectId}/summary`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadTasksSummary'));
      }

      const data = await response.json();
      setTasks(data.tasks || []);
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadTasksSummary'));
      setTasks([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleShowTaskDetail = (task: any) => {
    if (onOpenTask) {
      onOpenTask(task);
      return;
    }
    setSelectedTask(task);
  };

  const totalAllocatedHours = allocations.reduce(
    (sum, a) => sum + parseFloat(a.AllocatedHours || 0),
    0
  );
  const totalWorkedHours = timeEntries.reduce((sum, e) => sum + parseFloat(e.Hours || 0), 0);

  const exportToCSV = (data: any[], filename: string, headers: string[]) => {
    const csvRows = [];

    csvRows.push(headers.join(','));

    data.forEach((row) => {
      const values = headers.map((header) => {
        const value = row[header] ?? '';
        const stringValue = String(value).replace(/"/g, '""');
        return stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')
          ? `"${stringValue}"`
          : stringValue;
      });
      csvRows.push(values.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const exportToPDF = async (data: any[], filename: string, headers: string[], title: string) => {
    if (!token) {
      setError(t('lit.youMustBeLoggedInToExportPdf'));
      return;
    }

    const rows = data.map((row) => headers.map((header) => String(row[header] ?? '')));

    try {
      await downloadTablePdf(
        {
          title,
          filename,
          headers,
          rows,
        },
        token
      );
    } catch (err) {
      console.error('Error exporting PDF:', err);
      setError(err instanceof Error ? err.message : t('lit.failedToExportPdf'));
    }
  };

  const handleExportSummary = () => {
    const data = tasks.map((task) => ({
      TaskName: task.TaskName,
      Status: task.Status || '',
      Priority: task.Priority || '',
      AssignedTo: task.AssigneeName || t('lit.unassigned'),
      EstimatedHours: parseFloat(task.EstimatedHours || 0).toFixed(2),
      AllocatedHours: parseFloat(task.TotalAllocated || 0).toFixed(2),
      WorkedHours: parseFloat(task.TotalWorked || 0).toFixed(2),
      Progress: `${Math.round((parseFloat(task.TotalWorked || 0) / parseFloat(task.EstimatedHours || 1)) * 100)}%`,
    }));
    exportToCSV(data, 'project_summary', [
      'TaskName',
      'Status',
      'Priority',
      'AssignedTo',
      'EstimatedHours',
      'AllocatedHours',
      'WorkedHours',
      'Progress',
    ]);
  };

  const handleExportSummaryPDF = async () => {
    const data = tasks.map((task) => ({
      TaskName: task.TaskName,
      Status: task.Status || '',
      Priority: task.Priority || '',
      AssignedTo: task.AssigneeName || t('lit.unassigned'),
      EstimatedHours: parseFloat(task.EstimatedHours || 0).toFixed(2),
      AllocatedHours: parseFloat(task.TotalAllocated || 0).toFixed(2),
      WorkedHours: parseFloat(task.TotalWorked || 0).toFixed(2),
      Progress: `${Math.round((parseFloat(task.TotalWorked || 0) / parseFloat(task.EstimatedHours || 1)) * 100)}%`,
    }));
    await exportToPDF(
      data,
      'project_summary',
      [
        'TaskName',
        'Status',
        'Priority',
        'AssignedTo',
        'EstimatedHours',
        'AllocatedHours',
        'WorkedHours',
        'Progress',
      ],
      'Project Report - Summary'
    );
  };

  const handleExportAllocations = () => {
    const data = allocations.map((a) => ({
      Date: new Date(a.AllocationDate).toLocaleDateString(),
      Task: a.TaskName || '',
      User: a.Username || '',
      AllocationHeaderId: a.TaskAllocationHeaderId || '',
      SplitOrder: a.SplitOrder ?? '',
      AllocatedHours: parseFloat(a.AllocatedHours || 0).toFixed(2),
      StartTime: a.StartTime || '',
      EndTime: a.EndTime || '',
    }));
    exportToCSV(data, 'project_allocations', [
      'Date',
      'Task',
      'User',
      'AllocationHeaderId',
      'SplitOrder',
      'AllocatedHours',
      'StartTime',
      'EndTime',
    ]);
  };

  const handleExportAllocationsPDF = async () => {
    const data = allocations.map((a) => ({
      Date: new Date(a.AllocationDate).toLocaleDateString(),
      Task: a.TaskName || '',
      User: a.Username || '',
      AllocationHeaderId: a.TaskAllocationHeaderId || '',
      SplitOrder: a.SplitOrder ?? '',
      AllocatedHours: parseFloat(a.AllocatedHours || 0).toFixed(2),
      StartTime: a.StartTime || '',
      EndTime: a.EndTime || '',
    }));
    await exportToPDF(
      data,
      'project_allocations',
      ['Date', 'Task', 'User', 'AllocationHeaderId', 'SplitOrder', 'AllocatedHours', 'StartTime', 'EndTime'],
      'Project Report - Allocations'
    );
  };

  const handleExportTimeEntries = () => {
    const data = timeEntries.map((e) => ({
      Date: new Date(e.WorkDate).toLocaleDateString(),
      Task: e.TaskName || '',
      User: e.Username || '',
      Hours: parseFloat(e.Hours || 0).toFixed(2),
      StartTime: e.StartTime || '',
      EndTime: e.EndTime || '',
      Description: stripHtml(e.Description) || '',
    }));
    exportToCSV(data, 'project_time_entries', [
      'Date',
      'Task',
      'User',
      'Hours',
      'StartTime',
      'EndTime',
      'Description',
    ]);
  };

  const handleExportTimeEntriesPDF = async () => {
    const data = timeEntries.map((e) => ({
      Date: new Date(e.WorkDate).toLocaleDateString(),
      Task: e.TaskName || '',
      User: e.Username || '',
      Hours: parseFloat(e.Hours || 0).toFixed(2),
      StartTime: e.StartTime || '',
      EndTime: e.EndTime || '',
      Description: stripHtml(e.Description) || '',
    }));
    await exportToPDF(
      data,
      'project_time_entries',
      ['Date', 'Task', 'User', 'Hours', 'StartTime', 'EndTime', 'Description'],
      'Project Report - Time Entries'
    );
  };

  const handleExportByUser = () => {
    const data = userStats.map((u) => ({
      User: `${u.FirstName || ''} ${u.LastName || ''}`.trim() || u.Username,
      TotalAllocated: parseFloat(u.TotalAllocated || 0).toFixed(2),
      TotalWorked: parseFloat(u.TotalWorked || 0).toFixed(2),
      TasksCount: u.Tasks?.length || 0,
    }));
    exportToCSV(data, 'project_by_user', ['User', 'TotalAllocated', 'TotalWorked', 'TasksCount']);
  };

  const handleExportByUserPDF = async () => {
    const data = userStats.map((u) => ({
      User: `${u.FirstName || ''} ${u.LastName || ''}`.trim() || u.Username,
      TotalAllocated: parseFloat(u.TotalAllocated || 0).toFixed(2),
      TotalWorked: parseFloat(u.TotalWorked || 0).toFixed(2),
      TasksCount: u.Tasks?.length || 0,
    }));
    await exportToPDF(
      data,
      'project_by_user',
      ['User', 'TotalAllocated', 'TotalWorked', 'TasksCount'],
      'Project Report - By User'
    );
  };

  return (
    <div>
      {error && (
        <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded">
          {error}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <PageTabs
            tabs={reportPageTabs}
            activeId={reportTab}
            onChange={(id) => setReportTab(id)}
          />
        </div>
        {!isAddonSubTab &&
          (reportTab === 'summary' ||
            reportTab === 'byUser' ||
            reportTab === 'allocations' ||
            reportTab === 'timeEntries') && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (reportTab === 'summary') handleExportSummary();
                else if (reportTab === 'allocations') handleExportAllocations();
                else if (reportTab === 'timeEntries') handleExportTimeEntries();
                else if (reportTab === 'byUser') handleExportByUser();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-medium text-white transition-colors hover:bg-green-700"
            >
              📥 Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (reportTab === 'summary') {
                  void handleExportSummaryPDF();
                } else if (reportTab === 'allocations') {
                  void handleExportAllocationsPDF();
                } else if (reportTab === 'timeEntries') {
                  void handleExportTimeEntriesPDF();
                } else if (reportTab === 'byUser') {
                  void handleExportByUserPDF();
                }
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700"
            >
              📄 Export PDF
            </button>
          </div>
        )}
      </div>

      {isAddonSubTab ? (
        <NestedAddonTabBody
          target="project.detail"
          region={reportingAddonRegion}
          activeTabId={reportTab}
          context={addonContext}
        />
      ) : (
        <>
          {reportTab === 'summary' && (
            <ReportingSummaryPanel
              projectId={projectId}
              tasks={tasks}
              isLoading={isLoading}
              decimalHoursToHMS={decimalHoursToHMS}
              pillStyle={pillStyle}
              onShowTaskDetail={handleShowTaskDetail}
            />
          )}

          {reportTab === 'byUser' && (
            <ReportingByUserPanel
              projectId={projectId}
              userStats={userStats}
              isLoading={isLoading}
              decimalHoursToHMS={decimalHoursToHMS}
            />
          )}

          {reportTab === 'allocations' && (
            <ReportingAllocationsPanel
              projectId={projectId}
              allocations={allocations}
              isLoading={isLoading}
              totalAllocatedHours={totalAllocatedHours}
              decimalHoursToHMS={decimalHoursToHMS}
            />
          )}

          {reportTab === 'timeEntries' && (
            <ReportingTimeEntriesPanel
              projectId={projectId}
              timeEntries={timeEntries}
              isLoading={isLoading}
              totalWorkedHours={totalWorkedHours}
              decimalHoursToHMS={decimalHoursToHMS}
            />
          )}

          {reportTab === 'flowMetrics' && <FlowMetricsPanel projectId={projectId} token={token} />}

          {reportTab === 'schedules' && (
            <ReportingSchedulesPanel projectId={projectId} token={token} onAlert={showAlert} />
          )}
        </>
      )}

      {selectedTask && (
        <ReportingTaskDetailModal
          selectedTask={selectedTask}
          organizationId={organizationId}
          token={token}
          decimalHoursToHMS={decimalHoursToHMS}
          pillStyle={pillStyle}
          onClose={() => setSelectedTask(null)}
          onAlert={showAlert}
        />
      )}

      {alertMessage && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">
                {alertMessage.title}
              </h3>
              <p className="text-gray-700 dark:text-gray-300 mb-6">{alertMessage.message}</p>
              <div className="flex justify-end">
                <button
                  onClick={closeAlert}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                >
                  {t('common.ok')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
