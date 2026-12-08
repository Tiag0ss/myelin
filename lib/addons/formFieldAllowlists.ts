export type FormFieldMeta = {
  name: string;
  writable: boolean;
  description?: string;
};

/** Public form field allowlists per contribution target. */
export const FORM_FIELD_ALLOWLISTS: Record<string, FormFieldMeta[]> = {
  'task.detail': [
    { name: 'taskName', writable: true, description: 'Task title' },
    { name: 'description', writable: true },
    { name: 'status', writable: true },
    { name: 'priority', writable: true },
    { name: 'projectId', writable: true },
    { name: 'dueDate', writable: true },
    { name: 'dueDateMandatory', writable: true },
    { name: 'unscheduledWork', writable: true },
    { name: 'estimatedHours', writable: true },
    { name: 'hourlyRate', writable: true },
    { name: 'storyPoints', writable: true },
    { name: 'applicationId', writable: true },
  ],
  'ticket.detail': [
    { name: 'title', writable: true },
    { name: 'description', writable: true },
    { name: 'status', writable: true },
    { name: 'priority', writable: true },
    { name: 'projectId', writable: true },
    { name: 'organizationId', writable: true },
  ],
  'project.detail': [
    { name: 'name', writable: true },
    { name: 'description', writable: true },
    { name: 'status', writable: true },
    { name: 'customerId', writable: true },
    { name: 'budget', writable: true },
  ],
  'customer.detail': [
    { name: 'name', writable: true },
    { name: 'externalName', writable: true },
    { name: 'email', writable: true },
  ],
  'application.detail': [
    { name: 'name', writable: true },
    { name: 'description', writable: true },
  ],
  'product.detail': [
    { name: 'name', writable: true },
    { name: 'description', writable: true },
  ],
  'organization.detail': [
    { name: 'name', writable: true },
  ],
  'user.detail': [
    { name: 'username', writable: true },
    { name: 'email', writable: true },
    { name: 'displayName', writable: true },
  ],
  'allocation.detail': [
    { name: 'startDate', writable: true },
    { name: 'endDate', writable: true },
    { name: 'hours', writable: true },
  ],
  'reporting.task': [
    { name: 'taskName', writable: false },
    { name: 'status', writable: false },
  ],
  'time-entry.form': [
    { name: 'taskId', writable: true },
    { name: 'projectId', writable: true },
    { name: 'workDate', writable: true },
    { name: 'hours', writable: true },
    { name: 'description', writable: true },
  ],
  'call-record.form': [
    { name: 'callDate', writable: true },
    { name: 'projectId', writable: true },
    { name: 'taskId', writable: true },
    { name: 'notes', writable: true },
  ],
  'customer.form': [
    { name: 'name', writable: true },
    { name: 'externalName', writable: true },
    { name: 'email', writable: true },
  ],
  'project.form': [
    { name: 'name', writable: true },
    { name: 'description', writable: true },
    { name: 'customerId', writable: true },
  ],
  'project.edit': [
    { name: 'name', writable: true },
    { name: 'description', writable: true },
    { name: 'status', writable: true },
    { name: 'customerId', writable: true },
    { name: 'budget', writable: true },
  ],
  'timer.start': [
    { name: 'taskId', writable: true },
    { name: 'startTime', writable: true },
  ],
  'expense.form': [
    { name: 'amount', writable: true },
    { name: 'category', writable: true },
    { name: 'projectId', writable: true },
    { name: 'description', writable: true },
  ],
  'memo.form': [
    { name: 'title', writable: true },
    { name: 'body', writable: true },
    { name: 'visibility', writable: true },
  ],
  'ticket.form': [
    { name: 'title', writable: true },
    { name: 'description', writable: true },
    { name: 'priority', writable: true },
    { name: 'projectId', writable: true },
  ],
  'user.form': [
    { name: 'username', writable: true },
    { name: 'email', writable: true },
    { name: 'displayName', writable: true },
  ],
  'organization.form': [
    { name: 'name', writable: true },
  ],
};

export function allowlistForTarget(target: string): FormFieldMeta[] {
  return FORM_FIELD_ALLOWLISTS[target] || [];
}
