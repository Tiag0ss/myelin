'use client';

import { t } from '@/lib/i18n/runtime';

import { useI18n } from '@/lib/i18n/provider';
import { getApiUrl } from '@/lib/api/config';
import { useEffect, useMemo, useState } from 'react';
import SearchableSelect from '@/components/SearchableSelect';
import CustomFieldsFormSection from '@/components/custom-fields/CustomFieldsFormSection';
import { CustomFieldValues } from '@/lib/customFields';
import { useToast } from '@/contexts/ToastContext';
import AddonModalChrome from '@/components/addons/AddonModalChrome';
import { bridgeStateFields } from '@/components/addons/formBridgeBindings';
import { runAddonSaveLifecycle } from '@/lib/addons/lifecycleEvents';

interface Organization {
  Id: number;
  Name: string;
}

interface Project {
  Id: number;
  ProjectName: string;
  OrganizationId: number;
}

interface Task {
  Id: number;
  TaskName: string;
  ProjectId: number;
  ProjectName?: string;
}

export interface CallRecordFormValues {
  callDate: string;
  startTime: string;
  durationMinutes: number;
  callType: string;
  participants: string;
  subject: string;
  notes: string;
  organizationId: string;
  projectId: string;
  taskId: string;
  customFields: CustomFieldValues;
}

interface CallRecordFormModalProps {
  isOpen: boolean;
  token: string;
  title: string;
  submitLabel: string;
  initialData?: Partial<CallRecordFormValues>;
  dateInfo?: {
    dateLabel: string;
    timeLabel?: string;
  };
  showDateField?: boolean;
  isSubmitting?: boolean;
  onBack?: () => void;
  onClose: () => void;
  onSubmit: (values: CallRecordFormValues) => Promise<void>;
}

const buildDefaultFormData = (): CallRecordFormValues => ({
  callDate: new Date().toISOString().split('T')[0],
  startTime: '09:00',
  durationMinutes: 30,
  callType: t('lit.teams'),
  participants: '',
  subject: '',
  notes: '',
  organizationId: '',
  projectId: '',
  taskId: '',
  customFields: {},
});

const mergeFormData = (initialData?: Partial<CallRecordFormValues>): CallRecordFormValues => ({
  ...buildDefaultFormData(),
  ...initialData,
  durationMinutes: Number(initialData?.durationMinutes ?? 30) || 30,
});

const calculateEndTime = (startTime: string, durationMinutes: number): string => {
  const [hours, minutes] = String(startTime || '09:00').split(':').map(Number);
  const totalMinutes = ((hours || 0) * 60) + (minutes || 0) + Math.max(0, durationMinutes || 0);
  const normalizedMinutes = totalMinutes % (24 * 60);
  const endHours = Math.floor(normalizedMinutes / 60);
  const endMinutes = normalizedMinutes % 60;
  return `${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`;
};

const calculateDurationMinutes = (startTime: string, endTime: string): number => {
  const [startHours, startMinutes] = String(startTime || '09:00').split(':').map(Number);
  const [endHours, endMinutes] = String(endTime || '09:30').split(':').map(Number);
  const startTotal = ((startHours || 0) * 60) + (startMinutes || 0);
  const endTotal = ((endHours || 0) * 60) + (endMinutes || 0);
  const diff = endTotal - startTotal;
  return diff > 0 ? diff : 30;
};

const callTypeOptions = [
  { value: t('lit.teams'), label: t('lit.teams') },
  { value: t('lit.phone'), label: t('lit.phone') },
  { value: t('lit.zoom'), label: t('lit.zoom') },
  { value: t('lit.meet'), label: t('lit.googleMeet') },
  { value: t('lit.other'), label: t('lit.other') },
];

export default function CallRecordFormModal({
  isOpen,
  token,
  title,
  submitLabel,
  initialData,
  dateInfo,
  showDateField = true,
  isSubmitting = false,
  onBack,
  onClose,
  onSubmit,
}: CallRecordFormModalProps) {
  const { t } = useI18n();

  const { showToast } = useToast();
  const [formData, setFormData] = useState<CallRecordFormValues>(mergeFormData(initialData));
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState('');

  const setErrorWithToast = (message: string) => {
    setError(message);
    showToast({ type: 'error', title: t('lit.callRecordError'), message });
  };

  const endTime = useMemo(
    () => calculateEndTime(formData.startTime, formData.durationMinutes),
    [formData.startTime, formData.durationMinutes]
  );

  const loadOrganizations = async () => {
    const response = await fetch(`${getApiUrl()}/api/organizations`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error(t('lit.failedToLoadOrganizations'));
    }
    const data = await response.json();
    setOrganizations(data.organizations || []);
  };

  const loadProjectsForOrg = async (orgId: string) => {
    if (!orgId) {
      setProjects([]);
      setTasks([]);
      return;
    }

    const response = await fetch(`${getApiUrl()}/api/projects?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error(t('lit.failedToLoadProjects'));
    }
    const data = await response.json();
    setProjects(data.projects || []);
  };

  const loadTasksForProject = async (projectId: string) => {
    if (!projectId) {
      setTasks([]);
      return;
    }

    const response = await fetch(`${getApiUrl()}/api/tasks/project/${projectId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error(t('lit.failedToLoadTasks'));
    }
    const data = await response.json();
    setTasks(data.tasks || []);
  };

  useEffect(() => {
    if (!isOpen || !token) return;

    const nextFormData = mergeFormData(initialData);
    setFormData(nextFormData);
    setProjects([]);
    setTasks([]);
    setError('');

    void (async () => {
      try {
        await loadOrganizations();
        if (nextFormData.organizationId) {
          await loadProjectsForOrg(nextFormData.organizationId);
        }
        if (nextFormData.projectId) {
          await loadTasksForProject(nextFormData.projectId);
        }
      } catch (err) {
        console.error('Error preparing call record form:', err);
        setErrorWithToast(err instanceof Error ? err.message : t('lit.failedToLoadFormData'));
      }
    })();
  }, [isOpen, token, initialData]);

  if (!isOpen) {
    return null;
  }

  const handleOrganizationChange = async (value: string) => {
    setFormData((prev) => ({
      ...prev,
      organizationId: value,
      projectId: '',
      taskId: '',
    }));
    setProjects([]);
    setTasks([]);
    setError('');

    if (!value) {
      return;
    }

    try {
      await loadProjectsForOrg(value);
    } catch (err) {
      console.error('Error loading projects:', err);
      setErrorWithToast(err instanceof Error ? err.message : t('lit.failedToLoadProjects'));
    }
  };

  const handleProjectChange = async (value: string) => {
    setFormData((prev) => ({
      ...prev,
      projectId: value,
      taskId: '',
    }));
    setTasks([]);
    setError('');

    if (!value) {
      return;
    }

    try {
      await loadTasksForProject(value);
    } catch (err) {
      console.error('Error loading tasks:', err);
      setErrorWithToast(err instanceof Error ? err.message : t('lit.failedToLoadTasks'));
    }
  };

  const handleSubmit = async () => {
    if (!formData.callDate || !formData.startTime) {
      setErrorWithToast('Date and time are required.');
      return;
    }

    setError('');
    try {
      await runAddonSaveLifecycle(
        'call-record',
        {
          callRecord: {
            organizationId: formData.organizationId || null,
            projectId: formData.projectId || null,
            taskId: formData.taskId || null,
            callDate: formData.callDate || null,
            subject: formData.subject || null,
          },
        },
        () => onSubmit(formData)
      );
    } catch (err) {
      console.error('Error saving call record:', err);
      setErrorWithToast(err instanceof Error ? err.message : t('lit.failedToSaveCallRecord'));
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[110]">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700">
        <div className="p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4 gap-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h3>
            </div>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              aria-label={t('common.close')}
              title={t('common.close')}
            >
              ✕
            </button>
          </div>

          <AddonModalChrome
            target="call-record.form"
            context={{
              callRecord: {
                organizationId: formData.organizationId || null,
                projectId: formData.projectId || null,
                taskId: formData.taskId || null,
                callDate: formData.callDate || null,
              },
            }}
            formFields={bridgeStateFields(
              () => formData,
              setFormData,
              [
                { name: 'callDate', key: 'callDate', cast: (v) => String(v ?? '') },
                { name: 'projectId', key: 'projectId', cast: (v) => (v == null || v === '' ? '' : String(v)) as never },
                { name: 'taskId', key: 'taskId', cast: (v) => (v == null || v === '' ? '' : String(v)) as never },
                { name: 'notes', key: 'notes', cast: (v) => String(v ?? '') },
              ]
            )}
          />

          {dateInfo && (
            <div className="mb-4 p-3 bg-gray-100 dark:bg-gray-700 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400">📆 {dateInfo.dateLabel}</p>
              {dateInfo.timeLabel && (
                <p className="text-sm text-gray-600 dark:text-gray-400">🕐 {dateInfo.timeLabel}</p>
              )}
            </div>
          )}

          {onBack && (
            <button
              onClick={onBack}
              className="text-sm text-blue-600 hover:text-blue-700 mb-4"
            >
              ← Back to options
            </button>
          )}

          {error && (
            <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded-lg">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {showDateField && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lit.date')}
                </label>
                <input
                  type="date"
                  value={formData.callDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, callDate: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lit.startTime2')}
                </label>
                <input
                  type="time"
                  value={formData.startTime}
                  onChange={(e) => {
                    const nextStartTime = e.target.value;
                    const nextDuration = calculateDurationMinutes(nextStartTime, endTime);
                    setFormData((prev) => ({
                      ...prev,
                      startTime: nextStartTime,
                      durationMinutes: nextDuration,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lit.endTime2')}
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    const nextDuration = calculateDurationMinutes(formData.startTime, e.target.value);
                    setFormData((prev) => ({
                      ...prev,
                      durationMinutes: nextDuration,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lit.durationMin')}
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.durationMinutes}
                  onChange={(e) => {
                    const duration = Math.max(1, parseInt(e.target.value, 10) || 30);
                    setFormData((prev) => ({
                      ...prev,
                      durationMinutes: duration,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('common.type')}
                </label>
                <SearchableSelect
                  options={callTypeOptions}
                  value={formData.callType}
                  onChange={(value) => setFormData((prev) => ({ ...prev, callType: value }))}
                  placeholder={t('lit.selectCallType')}
                  emptyText={t('lit.noCallTypesAvailable')}
                  autoSelectSingleOption
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('lit.subject')}
              </label>
              <input
                type="text"
                value={formData.subject}
                onChange={(e) => setFormData((prev) => ({ ...prev, subject: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                placeholder={t('lit.meetingTopic')}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('common.organization')}
              </label>
              <SearchableSelect
                options={organizations.map((org) => ({ value: String(org.Id), label: org.Name }))}
                value={formData.organizationId}
                onChange={handleOrganizationChange}
                placeholder={t('lit.selectOrganizationOptional')}
                emptyText={t('lit.none')}
                autoSelectSingleOption
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('common.project')}
              </label>
              <SearchableSelect
                options={projects.map((project) => ({ value: String(project.Id), label: project.ProjectName }))}
                value={formData.projectId}
                onChange={handleProjectChange}
                placeholder={t('lit.selectProjectOptional')}
                emptyText={t('lit.none')}
                disabled={!formData.organizationId}
                autoSelectSingleOption
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('common.task')}
              </label>
              <SearchableSelect
                options={tasks.map((task) => ({
                  value: String(task.Id),
                  label: task.ProjectName ? `${task.ProjectName} - ${task.TaskName}` : task.TaskName,
                }))}
                value={formData.taskId}
                onChange={(value) => setFormData((prev) => ({ ...prev, taskId: value }))}
                placeholder={t('lit.selectTaskOptional')}
                emptyText={t('lit.none')}
                disabled={!formData.projectId}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('lit.participants')}
              </label>
              <input
                type="text"
                value={formData.participants}
                onChange={(e) => setFormData((prev) => ({ ...prev, participants: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                placeholder={t('lit.johnMaryBob')}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {t('lit.notes')}
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                placeholder={t('lit.meetingNotes')}
              />
            </div>

            <CustomFieldsFormSection
              tableName="CallRecords"
              token={token}
              values={formData.customFields}
              onChange={(customFields) => setFormData((prev) => ({ ...prev, customFields }))}
            />

            <div className="flex gap-2 pt-2">
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-500"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded-lg transition-colors"
              >
                {isSubmitting ? t('common.loading') : submitLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
