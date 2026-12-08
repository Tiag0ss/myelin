'use client';


import { useI18n } from '@/lib/i18n/provider';
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import { getApiUrl } from '@/lib/api/config';

import { useState, useEffect, use, useRef, useMemo, Suspense } from 'react';
import CollapsibleFilterPanel from '@/components/CollapsibleFilterPanel';
import { SearchableSelect } from '@/components/projects/ProjectInlineFields';
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import PageTabs from '@/components/PageTabs';
import PageStickyChrome from '@/components/PageStickyChrome';
import PageStickyActions, { pageActionButtonClass } from '@/components/PageStickyActions';
import CustomerUserGuard from '@/components/CustomerUserGuard';
import AddonPageChrome from '@/components/addons/AddonPageChrome';
import AddonTabBodyHosts from '@/components/addons/AddonTabBodyHosts';
import { useAddonTabContributions } from '@/components/addons/AddonContributionHost';
import { bridgeStateFields } from '@/components/addons/formBridgeBindings';
import { mergePageTabs, withAddonTabIds } from '@/lib/addons/pageTabs';
import ChangeHistory from '@/components/ChangeHistory';
import TaskDetailModal from '@/components/TaskDetailModal';
import { getCustomer, Customer } from '@/lib/api/customers';
import { projectsApi, Project as ApiProject } from '@/lib/api/projects';
import { tasksApi, Task as ApiTask } from '@/lib/api/tasks';
import { useFormatHours } from '@/lib/useFormatHours';
import { useColorVision } from '@/hooks/useColorVision';
import { useUrlTab } from '@/hooks/useUrlTab';
import { recordRecentNavAccess } from '@/lib/recentNavAccess';
import { downloadCsv, toCsv } from '@/lib/csv';


type TabType = 'overview' | 'tasks' | 'users' | 'settings' | 'attachments' | 'history';
const CUSTOMER_DETAIL_TABS = ['overview', 'tasks', 'users', 'settings', 'attachments', 'history'] as const;

interface Project {
  Id: number;
  ProjectName: string;
  Status: number | null;
  StatusName?: string;
  StatusColor?: string;
  StatusIsClosed?: number;
  StatusIsCancelled?: number;
  TotalTasks: number;
  CompletedTasks: number;
  TotalEstimatedHours: number;
  TotalWorkedHours: number;
}

interface CustomerUser {
  UserId: number;
  Username: string;
  Email: string;
  FirstName: string;
  LastName: string;
  Role: string;
  CreatedAt: string;
}

interface User {
  Id: number;
  Username: string;
  Email: string;
  FirstName: string;
  LastName: string;
}

interface ProjectManager {
  Id: number;
  Username: string;
  FirstName: string;
  LastName: string;
}

interface CustomerContact {
  Id?: number;
  Name: string;
  Email: string;
  Phone: string;
  IsDefault: number;
}

interface TaskByStatus {
  StatusName: string;
  StatusColor: string;
  IsClosed: number;
  TaskCount: number;
}

interface TaskByPriority {
  PriorityName: string;
  PriorityColor: string;
  TaskCount: number;
}

interface TaskCompletedByUser {
  UserId: number | null;
  FirstName: string | null;
  LastName: string | null;
  Username: string | null;
  TaskCount: number;
}

interface CustomerTaskRow {
  Id: number;
  TaskName: string;
  Status: number | null;
  Priority: number | null;
  TaskType: number | null;
  AssignedTo: number | null;
  DueDate: string | null;
  PlannedStartDate: string | null;
  PlannedEndDate: string | null;
  EstimatedHours: number | null;
  UnscheduledWork: number | null;
  CreatedAt: string | null;
  UpdatedAt: string | null;
  ProjectId: number;
  ProjectName: string;
  StatusName: string | null;
  StatusColor: string | null;
  IsClosed: number;
  IsCancelled: number;
  PriorityName: string | null;
  PriorityColor: string | null;
  TaskTypeName: string | null;
  AssignedFirstName: string | null;
  AssignedLastName: string | null;
  AssignedUsername: string | null;
  JiraIssueKey: string | null;
  ExternalIssueId: string | null;
  ExternalTicketId: string | null;
  JiraUrl: string | null;
}

interface RecentTimeEntry {
  Id: number;
  WorkDate: string;
  Hours: number;
  Description: string | null;
  UserId: number;
  FirstName: string;
  LastName: string;
  Username: string;
  TaskId: number;
  TaskName: string;
  ProjectId: number;
  ProjectName: string;
}

interface TeamMember {
  UserId: number;
  FirstName: string;
  LastName: string;
  Username: string;
  TaskCount: number;
  WorkedHours: number;
}

interface PendingTask {
  Id: number;
  TaskName: string;
  PlannedEndDate: string | null;
  ProjectId: number;
  ProjectName: string;
  AssignedFirstName: string | null;
  AssignedLastName: string | null;
  AssignedUsername: string | null;
  StatusName: string;
  StatusColor: string;
  JiraIssueKey?: string | null;
  ExternalIssueId?: string | null;
  ExternalTicketId?: string | null;
  JiraUrl?: string | null;
}

interface OverdueTask {
  Id: number;
  TaskName: string;
  PlannedEndDate: string;
  ProjectId: number;
  ProjectName: string;
  AssignedFirstName: string | null;
  AssignedLastName: string | null;
  AssignedUsername: string | null;
  StatusName: string;
  StatusColor: string;
}

interface UpcomingTask {
  Id: number;
  TaskName: string;
  PlannedEndDate: string;
  ProjectId: number;
  ProjectName: string;
  AssignedFirstName: string | null;
  AssignedLastName: string | null;
  AssignedUsername: string | null;
  StatusName: string;
  StatusColor: string;
}

interface CustomerOverviewData {
  tasksByStatus: TaskByStatus[];
  tasksByPriority: TaskByPriority[];
  tasksCompletedByUser: TaskCompletedByUser[];
  recentTimeEntries: RecentTimeEntry[];
  teamMembers: TeamMember[];
  pendingTasks: PendingTask[];
  overdueTasks: OverdueTask[];
  upcomingTasks: UpcomingTask[];
}

export default function CustomerDetailPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <PageLoadingSkeleton />
      }
    >
      <CustomerDetailPageContent {...props} />
    </Suspense>
  );
}

function CustomerDetailPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useI18n();
  const decimalHoursToHMS = useFormatHours();
  const { mapColor, pillStyle } = useColorVision();
  const resolvedParams = use(params);
  const customerId = parseInt(resolvedParams.id);
  
  const { user, token, isLoading: authLoading } = useAuth();
  const { permissions } = usePermissions();
  const router = useRouter();
  
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [customerUsers, setCustomerUsers] = useState<CustomerUser[]>([]);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [projectManagers, setProjectManagers] = useState<ProjectManager[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [overviewData, setOverviewData] = useState<CustomerOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [customerTasks, setCustomerTasks] = useState<CustomerTaskRow[]>([]);
  const [customerTasksLoading, setCustomerTasksLoading] = useState(false);
  const [customerTasksLoaded, setCustomerTasksLoaded] = useState(false);
  const [taskFilterText, setTaskFilterText] = useState('');
  const [taskFilterProjectId, setTaskFilterProjectId] = useState<number | undefined>(undefined);
  const [taskFilterStatus, setTaskFilterStatus] = useState<number | undefined>(undefined);
  const [taskFilterPriority, setTaskFilterPriority] = useState<number | undefined>(undefined);
  const [taskFilterAssignee, setTaskFilterAssignee] = useState<number | undefined>(undefined);
  const [taskFilterType, setTaskFilterType] = useState<number | undefined>(undefined);
  const [taskHideClosed, setTaskHideClosed] = useState(true);
  const [taskHideCancelled, setTaskHideCancelled] = useState(true);
  const [taskUnplannedOnly, setTaskUnplannedOnly] = useState(false);
  const [taskModalState, setTaskModalState] = useState<{
    show: boolean;
    isLoading: boolean;
    project: ApiProject | null;
    task: ApiTask | null;
    tasks: ApiTask[];
    error: string;
  }>({
    show: false,
    isLoading: false,
    project: null,
    task: null,
    tasks: [],
    error: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const addonCustomerContext = useMemo(
    () => ({
      customer: customer
        ? { id: customer.Id, name: customer.Name }
        : null,
    }),
    [customer]
  );
  const addonTabs = useAddonTabContributions('customer.detail', addonCustomerContext);
  const customerTabAllowList = useMemo(
    () => withAddonTabIds(CUSTOMER_DETAIL_TABS, addonTabs),
    [addonTabs]
  );
  const [activeTab, setActiveTab] = useUrlTab(customerTabAllowList, 'overview');
  
  // Attachments state
  const [attachments, setAttachments] = useState<any[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  
  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    Name: '',
    ExternalName: '',
    Email: '',
    Phone: '',
    Address: '',
    Website: '',
    ProjectManagerId: '',
    Notes: ''
  });
  const [customerContacts, setCustomerContacts] = useState<CustomerContact[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  
  // Add user modal
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [selectedUserRole, setSelectedUserRole] = useState('User');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [customerUsersSortField, setCustomerUsersSortField] = useState<'user' | 'email' | 'role'>('user');
  const [customerUsersSortDirection, setCustomerUsersSortDirection] = useState<'asc' | 'desc'>('asc');
  
  // Confirm modal
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [internalTicketsEnabled, setInternalTicketsEnabled] = useState(true);
  const [featureFlagsLoaded, setFeatureFlagsLoaded] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!token) {
      setFeatureFlagsLoaded(true);
      return;
    }

    const loadFeatureFlags = async () => {
      try {
        const res = await fetch(`${getApiUrl()}/api/system-settings/user-flags`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (res.ok) {
          const data = await res.json();
          setInternalTicketsEnabled(data.internalTicketsEnabled !== false);
        } else {
          setInternalTicketsEnabled(true);
        }
      } catch {
        setInternalTicketsEnabled(true);
      } finally {
        setFeatureFlagsLoaded(true);
      }
    };

    loadFeatureFlags();
  }, [token]);

  useEffect(() => {
    if (token && customerId && featureFlagsLoaded) {
      loadData();
    }
  }, [token, customerId, featureFlagsLoaded]);

  useEffect(() => {
    if (token && customerId && activeTab === 'tasks' && !customerTasksLoaded && !customerTasksLoading) {
      void loadCustomerTasks();
    }
  }, [token, customerId, activeTab, customerTasksLoaded, customerTasksLoading]);

  useEffect(() => {
    if (!customer?.Id || !customer.Name) return;
    recordRecentNavAccess(
      'customers',
      { id: customer.Id, label: customer.Name, href: `/customers/${customer.Id}` },
      user?.id
    );
  }, [customer?.Id, customer?.Name, user?.id]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      // Load customer details
      const customerData = await getCustomer(token!, customerId);
      setCustomer(customerData);
      
      // Initialize settings form
      setSettingsForm({
        Name: customerData.Name || '',
        ExternalName: (customerData as any).ExternalName || '',
        Email: customerData.Email || '',
        Phone: customerData.Phone || '',
        Address: customerData.Address || '',
        Website: (customerData as any).Website || '',
        ProjectManagerId: (customerData as any).ProjectManagerId?.toString() || '',
        Notes: customerData.Notes || ''
      });

      const apiContacts = Array.isArray((customerData as any).Contacts)
        ? (customerData as any).Contacts
        : [];
      if (apiContacts.length > 0) {
        setCustomerContacts(
          apiContacts.map((contact: any) => ({
            Id: contact.Id,
            Name: contact.Name || '',
            Email: contact.Email || '',
            Phone: contact.Phone || '',
            IsDefault: contact.IsDefault === 1 ? 1 : 0,
          }))
        );
      } else if ((customerData as any).ContactPerson || (customerData as any).ContactEmail || (customerData as any).ContactPhone) {
        setCustomerContacts([
          {
            Name: (customerData as any).ContactPerson || '',
            Email: (customerData as any).ContactEmail || '',
            Phone: (customerData as any).ContactPhone || '',
            IsDefault: 1,
          },
        ]);
      } else {
        setCustomerContacts([]);
      }
      
      // Load customer projects
      const projectsRes = await fetch(`${getApiUrl()}/api/customers/${customerId}/projects`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setProjects(projectsData.data || []);
      }
      
      // Load customer users
      await loadCustomerUsers();
      
      // Load available users for adding
      await loadAvailableUsers();
      
      // Load project managers
      await loadProjectManagers();
      
      if (internalTicketsEnabled) {
        await loadTickets();
      } else {
        setTickets([]);
      }

      await loadOverviewData();

    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadCustomer'));
    } finally {
      setIsLoading(false);
    }
  };

  const loadCustomerUsers = async () => {
    try {
      const res = await fetch(`${getApiUrl()}/api/customers/${customerId}/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCustomerUsers(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load customer users:', err);
    }
  };

  const loadAvailableUsers = async () => {
    try {
      const res = await fetch(`${getApiUrl()}/api/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableUsers(data.users || []);
      }
    } catch (err) {
      console.error('Failed to load available users:', err);
    }
  };

  const loadProjectManagers = async () => {
    try {
      // Get users from organizations this customer belongs to
      const res = await fetch(`${getApiUrl()}/api/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setProjectManagers(data.users || []);
      }
    } catch (err) {
      console.error('Failed to load project managers:', err);
    }
  };

  const loadTickets = async () => {
    try {
      const res = await fetch(`${getApiUrl()}/api/tickets?customerId=${customerId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets || []);
      }
    } catch (err) {
      console.error('Failed to load tickets:', err);
    }
  };

  const loadOverviewData = async () => {
    setOverviewLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/customers/${customerId}/overview`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setOverviewData(data.data || null);
      }
    } catch (err) {
      console.error('Failed to load customer overview:', err);
    } finally {
      setOverviewLoading(false);
    }
  };

  const loadCustomerTasks = async () => {
    if (!token) return;
    setCustomerTasksLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/customers/${customerId}/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(t('lit.failedToLoadTasks'));
      const data = await res.json();
      setCustomerTasks(Array.isArray(data.data) ? data.data : []);
      setCustomerTasksLoaded(true);
    } catch (err) {
      console.error('Failed to load customer tasks:', err);
      setError(err instanceof Error ? err.message : t('lit.failedToLoadTasks'));
    } finally {
      setCustomerTasksLoading(false);
    }
  };

  const taskFilterOptions = useMemo(() => {
    const projectsMap = new Map<number, string>();
    const statusesMap = new Map<number, string>();
    const prioritiesMap = new Map<number, string>();
    const assigneesMap = new Map<number, string>();
    const typesMap = new Map<number, string>();
    for (const task of customerTasks) {
      if (task.ProjectId) projectsMap.set(task.ProjectId, task.ProjectName || `Project #${task.ProjectId}`);
      if (task.Status != null) statusesMap.set(task.Status, task.StatusName || `Status #${task.Status}`);
      if (task.Priority != null) prioritiesMap.set(task.Priority, task.PriorityName || `Priority #${task.Priority}`);
      if (task.AssignedTo != null) {
        const name =
          [task.AssignedFirstName, task.AssignedLastName].filter(Boolean).join(' ').trim() ||
          task.AssignedUsername ||
          `User #${task.AssignedTo}`;
        assigneesMap.set(task.AssignedTo, name);
      }
      if (task.TaskType != null) typesMap.set(task.TaskType, task.TaskTypeName || `Type #${task.TaskType}`);
    }
    const toOptions = (map: Map<number, string>) =>
      Array.from(map.entries())
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    return {
      projects: toOptions(projectsMap),
      statuses: toOptions(statusesMap),
      priorities: toOptions(prioritiesMap),
      assignees: toOptions(assigneesMap),
      types: toOptions(typesMap),
    };
  }, [customerTasks]);

  const filteredCustomerTasks = useMemo(() => {
    const q = taskFilterText.trim().toLowerCase();
    return customerTasks.filter((task) => {
      if (taskFilterProjectId != null && Number(task.ProjectId) !== taskFilterProjectId) return false;
      if (taskFilterStatus != null && Number(task.Status) !== taskFilterStatus) return false;
      if (taskFilterPriority != null && Number(task.Priority) !== taskFilterPriority) return false;
      if (taskFilterAssignee != null && Number(task.AssignedTo) !== taskFilterAssignee) return false;
      if (taskFilterType != null && Number(task.TaskType) !== taskFilterType) return false;
      if (taskHideClosed && Number(task.IsClosed || 0) === 1) return false;
      if (taskHideCancelled && Number(task.IsCancelled || 0) === 1) return false;
      if (taskUnplannedOnly && Number(task.UnscheduledWork || 0) !== 1) return false;
      if (q) {
        const assignee =
          [task.AssignedFirstName, task.AssignedLastName].filter(Boolean).join(' ').trim() ||
          task.AssignedUsername ||
          '';
        const jiraKey = task.JiraIssueKey || task.ExternalTicketId || task.ExternalIssueId || '';
        const haystack = `${task.TaskName || ''} ${task.ProjectName || ''} ${assignee} ${task.StatusName || ''} ${task.PriorityName || ''} ${jiraKey}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    customerTasks,
    taskFilterText,
    taskFilterProjectId,
    taskFilterStatus,
    taskFilterPriority,
    taskFilterAssignee,
    taskFilterType,
    taskHideClosed,
    taskHideCancelled,
    taskUnplannedOnly,
  ]);

  // Badge / Clear: count deviations from defaults (hide closed + cancelled on by default).
  const taskFiltersActiveCount = [
    taskFilterText.trim() ? 1 : 0,
    taskFilterProjectId != null ? 1 : 0,
    taskFilterStatus != null ? 1 : 0,
    taskFilterPriority != null ? 1 : 0,
    taskFilterAssignee != null ? 1 : 0,
    taskFilterType != null ? 1 : 0,
    taskHideClosed ? 0 : 1,
    taskHideCancelled ? 0 : 1,
    taskUnplannedOnly ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const resetCustomerTaskFilters = () => {
    setTaskFilterText('');
    setTaskFilterProjectId(undefined);
    setTaskFilterStatus(undefined);
    setTaskFilterPriority(undefined);
    setTaskFilterAssignee(undefined);
    setTaskFilterType(undefined);
    setTaskHideClosed(true);
    setTaskHideCancelled(true);
    setTaskUnplannedOnly(false);
  };

  const exportCustomerTasksCsv = () => {
    const headers = [
      'Id',
      'TaskName',
      'ProjectName',
      'Jira',
      'StatusName',
      'PriorityName',
      'TaskTypeName',
      'Assignee',
      'DueDate',
      'PlannedStartDate',
      'PlannedEndDate',
      'EstimatedHours',
      'UnscheduledWork',
      'UpdatedAt',
    ];
    const rows = filteredCustomerTasks.map((task) => {
      const assignee =
        [task.AssignedFirstName, task.AssignedLastName].filter(Boolean).join(' ').trim() ||
        task.AssignedUsername ||
        '';
      const jiraKey = task.JiraIssueKey || task.ExternalTicketId || task.ExternalIssueId || '';
      return {
        Id: String(task.Id),
        TaskName: task.TaskName || '',
        ProjectName: task.ProjectName || '',
        Jira: jiraKey,
        StatusName: task.StatusName || '',
        PriorityName: task.PriorityName || '',
        TaskTypeName: task.TaskTypeName || '',
        Assignee: assignee,
        DueDate: task.DueDate || '',
        PlannedStartDate: task.PlannedStartDate || '',
        PlannedEndDate: task.PlannedEndDate || '',
        EstimatedHours: task.EstimatedHours == null ? '' : String(task.EstimatedHours),
        UnscheduledWork: Number(task.UnscheduledWork || 0) === 1 ? 'Yes' : 'No',
        UpdatedAt: task.UpdatedAt || '',
      };
    });
    downloadCsv(
      `customer-${customerId}-tasks.csv`,
      toCsv(rows, headers)
    );
  };

  const openTaskDetails = async (projectId: number, taskId: number) => {
    if (!token) return;

    setTaskModalState({
      show: true,
      isLoading: true,
      project: null,
      task: null,
      tasks: [],
      error: '',
    });

    try {
      const [projectRes, tasksRes] = await Promise.all([
        projectsApi.getById(projectId, token),
        tasksApi.getByProject(projectId, token),
      ]);

      const project = projectRes?.project || null;
      const projectTasks = Array.isArray(tasksRes?.tasks) ? tasksRes.tasks : [];
      const activeTask = projectTasks.find((entry) => Number(entry.Id) === Number(taskId)) || null;

      if (!project || !activeTask) {
        throw new Error(t('lit.taskNoLongerExistsInThisProject'));
      }

      setTaskModalState({
        show: true,
        isLoading: false,
        project,
        task: activeTask,
        tasks: projectTasks,
        error: '',
      });
    } catch (err: any) {
      setTaskModalState({
        show: true,
        isLoading: false,
        project: null,
        task: null,
        tasks: [],
        error: err?.message || t('lit.failedToOpenTaskDetail'),
      });
    }
  };

  const closeTaskDetails = () => {
    setTaskModalState({
      show: false,
      isLoading: false,
      project: null,
      task: null,
      tasks: [],
      error: '',
    });
  };

  const loadAttachments = async () => {
    if (!token) return;
    
    try {
      const response = await fetch(
        `${getApiUrl()}/api/customer-attachments/customer/${customerId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setAttachments(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load attachments:', err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      setError(t('lit.fileSizeMustBeLessThan10mb'));
      return;
    }
    
    const allowedTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip', 'application/x-zip-compressed',
      'text/plain'
    ];
    
    if (!allowedTypes.includes(file.type)) {
      setError(t('lit.fileTypeNotAllowed'));
      return;
    }
    
    setUploadingFile(true);
    setError('');
    
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Data = event.target?.result as string;
        const base64Content = base64Data.split(',')[1];
        
        const response = await fetch(
          `${getApiUrl()}/api/customer-attachments/customer/${customerId}`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              fileName: file.name,
              fileType: file.type,
              fileSize: file.size,
              fileData: base64Content,
            }),
          }
        );
        
        if (response.ok) {
          await loadAttachments();
          e.target.value = '';
        } else {
          const data = await response.json();
          setError(data.message || t('lit.failedToUploadFile'));
        }
      };
      
      reader.readAsDataURL(file);
    } catch (err: any) {
      setError(err.message || t('lit.anErrorOccurredDuringUpload'));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteAttachment = (attachmentId: number) => {
    if (!confirmModal) {
      setConfirmModal({
        show: true,
        title: t('lit.deleteAttachment'),
        message: t('lit.areYouSureYouWantToDeleteThisAttachment'),
        onConfirm: async () => {
          try {
            const response = await fetch(
              `${getApiUrl()}/api/customer-attachments/${attachmentId}`,
              {
                method: 'DELETE',
                headers: {
                  'Authorization': `Bearer ${token}`,
                },
              }
            );
            
            if (response.ok) {
              await loadAttachments();
            } else {
              const data = await response.json();
              setError(data.message || t('lit.failedToDeleteAttachment'));
            }
          } catch (err: any) {
            setError(err.message || t('lit.anErrorOccurred'));
          } finally {
            setConfirmModal(null);
          }
        }
      });
    }
  };

  const handleAddUser = async () => {
    if (!selectedUserId) return;
    
    try {
      const res = await fetch(`${getApiUrl()}/api/customers/${customerId}/users`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId: selectedUserId,
          role: selectedUserRole
        })
      });
      
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToAddUser'));
      }
      
      await loadCustomerUsers();
      setShowAddUserModal(false);
      setSelectedUserId(0);
      setSelectedUserRole('User');
      setUserSearchQuery('');
      setUserDropdownOpen(false);
    } catch (err: any) {
      setError(err.message || t('lit.failedToAddUser'));
    }
  };

  const handleRemoveUser = async (userId: number) => {
    setConfirmModal({
      show: true,
      title: t('lit.removeUser2'),
      message: t('lit.areYouSureYouWantToRemoveThisUserFromTheCustomer'),
      onConfirm: async () => {
        try {
          const res = await fetch(`${getApiUrl()}/api/customers/${customerId}/users/${userId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (!res.ok) {
            throw new Error(t('lit.failedToRemoveUser'));
          }
          
          await loadCustomerUsers();
          setConfirmModal(null);
        } catch (err: any) {
          setError(err.message || t('lit.failedToRemoveUser'));
          setConfirmModal(null);
        }
      }
    });
  };

  const addContact = () => {
    setCustomerContacts((prev) => {
      const next = [
        ...prev,
        {
          Name: '',
          Email: '',
          Phone: '',
          IsDefault: prev.length === 0 ? 1 : 0,
        },
      ];
      return next;
    });
  };

  const updateContact = (index: number, field: 'Name' | 'Email' | 'Phone', value: string) => {
    setCustomerContacts((prev) => prev.map((contact, contactIndex) => (
      contactIndex === index
        ? { ...contact, [field]: value }
        : contact
    )));
  };

  const setDefaultContact = (index: number) => {
    setCustomerContacts((prev) => prev.map((contact, contactIndex) => ({
      ...contact,
      IsDefault: contactIndex === index ? 1 : 0,
    })));
  };

  const removeContact = (index: number) => {
    setCustomerContacts((prev) => {
      const target = prev[index];
      const filtered = prev.filter((_, contactIndex) => contactIndex !== index);
      if (filtered.length === 0) return [];
      if (target?.IsDefault === 1 && !filtered.some((contact) => contact.IsDefault === 1)) {
        filtered[0] = { ...filtered[0], IsDefault: 1 };
      }
      return filtered;
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    
    try {
      const preparedContacts = customerContacts
        .map((contact) => ({
          Id: contact.Id,
          Name: contact.Name.trim(),
          Email: contact.Email.trim() || null,
          Phone: contact.Phone.trim() || null,
          IsDefault: contact.IsDefault === 1 ? 1 : 0,
        }))
        .filter((contact) => contact.Name || contact.Email || contact.Phone);

      for (const contact of preparedContacts) {
        if (!contact.Name) {
          throw new Error(t('lit.eachContactMustHaveAName'));
        }
      }

      if (preparedContacts.length > 1 && preparedContacts.filter((contact) => contact.IsDefault === 1).length !== 1) {
        throw new Error(t('lit.selectExactlyOneDefaultContact'));
      }

      if (preparedContacts.length === 1) {
        preparedContacts[0].IsDefault = 1;
      }

      const res = await fetch(`${getApiUrl()}/api/customers/${customerId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          Name: settingsForm.Name,
          ExternalName: settingsForm.ExternalName || null,
          Email: settingsForm.Email || null,
          Phone: settingsForm.Phone || null,
          Address: settingsForm.Address || null,
          Website: settingsForm.Website || null,
          Contacts: preparedContacts,
          ProjectManagerId: settingsForm.ProjectManagerId ? parseInt(settingsForm.ProjectManagerId) : null,
          Notes: settingsForm.Notes || null
        })
      });
      
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToUpdateCustomer'));
      }
      
      await loadData();
    } catch (err: any) {
      setError(err.message || t('lit.failedToSaveSettings'));
    } finally {
      setIsSaving(false);
    }
  };

  // Calculate statistics
  const totalProjects = projects.length;
  const activeProjects = projects.filter(p => !p.StatusIsClosed && !p.StatusIsCancelled).length;
  const completedProjects = projects.filter(p => p.StatusIsClosed === 1).length;
  const totalTasks = projects.reduce((sum, p) => sum + (Number(p.TotalTasks) || 0), 0);
  const completedTasks = projects.reduce((sum, p) => sum + (Number(p.CompletedTasks) || 0), 0);
  const totalEstimatedHours = projects.reduce((sum, p) => sum + (Number(p.TotalEstimatedHours) || 0), 0);
  const totalWorkedHours = projects.reduce((sum, p) => sum + (Number(p.TotalWorkedHours) || 0), 0);
  const overallProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Calculate ticket statistics
  const totalTickets = tickets.length;
  const resolvedTickets = tickets.filter(t => t.Status === 'Resolved' || t.Status === 'Closed').length;
  const unresolvedTickets = totalTickets - resolvedTickets;

  // Get project manager name
  const projectManager = projectManagers.find(pm => pm.Id === parseInt(settingsForm.ProjectManagerId));
  const defaultContact = customerContacts.find((contact) => contact.IsDefault === 1) || customerContacts[0] || null;

  const handleCustomerUsersSort = (field: 'user' | 'email' | 'role') => {
    if (customerUsersSortField === field) {
      setCustomerUsersSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setCustomerUsersSortField(field);
      setCustomerUsersSortDirection('asc');
    }
  };

  const sortedCustomerUsers = [...customerUsers].sort((a, b) => {
    let comparison = 0;

    switch (customerUsersSortField) {
      case 'email':
        comparison = (a.Email || '').localeCompare(b.Email || '');
        break;
      case 'role':
        comparison = (a.Role || '').localeCompare(b.Role || '');
        break;
      case 'user':
      default: {
        const aName = `${a.FirstName || ''} ${a.LastName || ''}`.trim() || a.Username || '';
        const bName = `${b.FirstName || ''} ${b.LastName || ''}`.trim() || b.Username || '';
        comparison = aName.localeCompare(bName);
        break;
      }
    }

    return customerUsersSortDirection === 'asc' ? comparison : -comparison;
  });

  const CustomerUsersSortIcon = ({ field }: { field: 'user' | 'email' | 'role' }) => {
    if (customerUsersSortField !== field) {
      return (
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }

    return customerUsersSortDirection === 'asc' ? (
      <svg className="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  if (authLoading || isLoading) {
    return (
      <PageLoadingSkeleton />
    );
  }

  if (!user) return null;

  if (!customer) {
    return (
      <div className="min-h-screen bg-gray-100 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto py-6 px-4">
          <div className="text-center py-12">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t('lit.customerNotFound')}</h2>
            <Link
              href="/customers"
              className="mt-4 inline-block text-blue-600 dark:text-blue-400 hover:underline"
            >
              {t('lit.backToCustomers')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const customerTabs = mergePageTabs(
    [
      { id: 'overview', label: t('lit.overview') },
      { id: 'tasks', label: t('lit.tasks') },
      { id: 'users', label: t('nav.users') },
      { id: 'settings', label: t('pages.organizations.settings') },
      { id: 'attachments', label: t('lit.attachments') },
      { id: 'history', label: t('lit.history') },
    ],
    addonTabs
  );

  return (
    <CustomerUserGuard>
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <PageStickyChrome>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[var(--pm-text)] truncate">{customer.Name}</h1>
            {projectManager && (
              <p className="mt-1 text-sm text-[var(--pm-muted)]">
                PM: {projectManager.FirstName} {projectManager.LastName}
              </p>
            )}
          </div>
          <Link
            href="/customers"
            className="text-sm text-[var(--pm-muted)] hover:text-[var(--pm-text)]"
          >
            ← Back to Customers
          </Link>
        </div>

        <PageTabs
          tabs={customerTabs}
          activeId={activeTab}
          onChange={(id) => {
            setActiveTab(id);
            if (id === 'attachments') loadAttachments();
            if (id === 'tasks' && !customerTasksLoaded) void loadCustomerTasks();
          }}
        />
      </PageStickyChrome>
      <AddonPageChrome
        target="customer.detail"
        context={addonCustomerContext}
        className="mb-2"
        formFields={bridgeStateFields(
          () => settingsForm,
          setSettingsForm,
          [
            { name: 'name', key: 'Name', cast: (v) => String(v ?? '') },
            { name: 'externalName', key: 'ExternalName', cast: (v) => String(v ?? '') },
            { name: 'email', key: 'Email', cast: (v) => String(v ?? '') },
          ]
        )}
        canWriteField={() => !!permissions?.canManageCustomers}
      />

      <main ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto pt-3">
          {error && (
            <div className="mb-4 p-4 bg-red-100 dark:bg-red-900/30 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg">
              {error}
              <button onClick={() => setError('')} className="ml-2 font-bold">×</button>
            </div>
          )}

          <AddonTabBodyHosts
            target="customer.detail"
            activeTabId={activeTab}
            context={addonCustomerContext}
          />

          {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Contact Information */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.contactInformation')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('lit.contactPerson')}</div>
                  <div className="text-sm text-gray-900 dark:text-white">{defaultContact?.Name || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('auth.email')}</div>
                  <div className="text-sm text-gray-900 dark:text-white">{defaultContact?.Email || customer.Email || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('lit.phone')}</div>
                  <div className="text-sm text-gray-900 dark:text-white">{defaultContact?.Phone || customer.Phone || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('lit.totalContacts')}</div>
                  <div className="text-sm text-gray-900 dark:text-white">{customerContacts.length}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('lit.website')}</div>
                  <div className="text-sm text-gray-900 dark:text-white">
                    {(customer as any).Website ? (
                      <a href={(customer as any).Website} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">
                        {(customer as any).Website}
                      </a>
                    ) : '-'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t('lit.address')}</div>
                  <div className="text-sm text-gray-900 dark:text-white whitespace-pre-line">{customer.Address || '-'}</div>
                </div>
              </div>
              {customer.Notes && (
                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <div className="text-xs text-gray-400 dark:text-gray-500 mb-1">{t('lit.notes')}</div>
                  <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{customer.Notes}</p>
                </div>
              )}
            </div>

            {/* KPI Stat Cards */}
            <div className={`grid grid-cols-2 ${internalTicketsEnabled ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-4`}>
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow border-l-4 border-gray-300 dark:border-gray-600">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('lit.totalProjects')}</div>
                <div className="text-3xl font-bold text-gray-900 dark:text-white">{totalProjects}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{completedProjects} completed</div>
              </div>
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow border-l-4 border-green-500">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('lit.activeProjects')}</div>
                <div className="text-3xl font-bold text-green-600 dark:text-green-400">{activeProjects}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">of {totalProjects} total</div>
              </div>
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow border-l-4 border-blue-500">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('lit.tasksComplete')}</div>
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">{overallProgress}%</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{completedTasks} / {totalTasks} tasks</div>
              </div>
              {internalTicketsEnabled && (
                <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow border-l-4 border-indigo-500">
                  <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('common.tickets')}</div>
                  <div className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">{totalTickets}</div>
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{unresolvedTickets} unresolved</div>
                </div>
              )}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow border-l-4 border-orange-500">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('lit.hoursWorked')}</div>
                <div className="text-3xl font-bold text-orange-600 dark:text-orange-400">{decimalHoursToHMS(totalWorkedHours)}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">est. {decimalHoursToHMS(totalEstimatedHours)}</div>
              </div>
            </div>

            {/* Progress bars */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.overallProgress')}</h3>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between items-center text-sm mb-1">
                    <span className="text-gray-600 dark:text-gray-400">{t('lit.taskCompletion')}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{completedTasks}/{totalTasks} ({overallProgress}%)</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                    <div className="bg-blue-600 h-2.5 rounded-full transition-all" style={{ width: `${overallProgress}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between items-center text-sm mb-1">
                    <span className="text-gray-600 dark:text-gray-400">{t('lit.hoursProgress')}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{decimalHoursToHMS(totalWorkedHours)} / {decimalHoursToHMS(totalEstimatedHours)}</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                    <div
                      className={`h-2.5 rounded-full transition-all ${totalWorkedHours > totalEstimatedHours ? 'bg-red-500' : 'bg-green-500'}`}
                      style={{ width: `${Math.min(100, totalEstimatedHours > 0 ? (totalWorkedHours / totalEstimatedHours) * 100 : 0)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Tasks by Status, Priority & Completed by User */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Tasks by Status */}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.tasksByStatus')}</h3>
                {overviewLoading ? (
                  <div className="space-y-2">
                    {[1,2,3].map(i => <div key={i} className="h-7 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.tasksByStatus.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noTaskData')}</p>
                ) : (
                  <div className="space-y-2">
                    {(() => {
                      const total = overviewData.tasksByStatus.reduce((s, r) => s + Number(r.TaskCount), 0);
                      return overviewData.tasksByStatus.map((row) => {
                        const pct = total > 0 ? Math.round((Number(row.TaskCount) / total) * 100) : 0;
                        return (
                          <div key={row.StatusName}>
                            <div className="flex justify-between items-center text-sm mb-1">
                              <div className="flex items-center gap-2">
                                <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: mapColor(row.StatusColor || '#6B7280') }} />
                                <span className="text-gray-700 dark:text-gray-300">{row.StatusName}</span>
                              </div>
                              <span className="font-medium text-gray-900 dark:text-white">{Number(row.TaskCount)} <span className="text-gray-400 font-normal">({pct}%)</span></span>
                            </div>
                            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                              <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: mapColor(row.StatusColor || '#6B7280') }} />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>

              {/* Tasks by Priority */}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.tasksByPriority')}</h3>
                {overviewLoading ? (
                  <div className="space-y-2">
                    {[1,2,3].map(i => <div key={i} className="h-7 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.tasksByPriority.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noPriorityData')}</p>
                ) : (
                  <div className="space-y-2">
                    {(() => {
                      const total = overviewData.tasksByPriority.reduce((s, r) => s + Number(r.TaskCount), 0);
                      return overviewData.tasksByPriority.map((row) => {
                        const pct = total > 0 ? Math.round((Number(row.TaskCount) / total) * 100) : 0;
                        return (
                          <div key={row.PriorityName}>
                            <div className="flex justify-between items-center text-sm mb-1">
                              <div className="flex items-center gap-2">
                                <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: mapColor(row.PriorityColor || '#6B7280') }} />
                                <span className="text-gray-700 dark:text-gray-300">{row.PriorityName}</span>
                              </div>
                              <span className="font-medium text-gray-900 dark:text-white">{Number(row.TaskCount)} <span className="text-gray-400 font-normal">({pct}%)</span></span>
                            </div>
                            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                              <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: mapColor(row.PriorityColor || '#6B7280') }} />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>

              {/* Completed tasks by user */}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.tasksCompletedByUser')}</h3>
                {overviewLoading ? (
                  <div className="space-y-2">
                    {[1,2,3].map(i => <div key={i} className="h-7 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}
                  </div>
                ) : !overviewData || !overviewData.tasksCompletedByUser?.length ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noCompletedTaskData')}</p>
                ) : (
                  <div className="space-y-2">
                    {(() => {
                      const rows = overviewData.tasksCompletedByUser;
                      const total = rows.reduce((s, r) => s + Number(r.TaskCount), 0);
                      return rows.map((row, index) => {
                        const pct = total > 0 ? Math.round((Number(row.TaskCount) / total) * 100) : 0;
                        const label =
                          [row.FirstName, row.LastName].filter(Boolean).join(' ').trim() ||
                          row.Username ||
                          t('lit.unassigned');
                        const key = row.UserId != null ? String(row.UserId) : `unassigned-${index}`;
                        return (
                          <div key={key}>
                            <div className="flex justify-between items-center text-sm mb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 bg-emerald-500" />
                                <span className="text-gray-700 dark:text-gray-300 truncate" title={label}>{label}</span>
                              </div>
                              <span className="font-medium text-gray-900 dark:text-white whitespace-nowrap">{Number(row.TaskCount)} <span className="text-gray-400 font-normal">({pct}%)</span></span>
                            </div>
                            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                              <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>
            </div>

            {/* Pending Tasks */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <div className="flex items-center gap-2 mb-4">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">{t('lit.pendingTasks')}</h3>
                {!overviewLoading && overviewData && overviewData.pendingTasks.length > 0 && (
                  <span className="px-2 py-0.5 text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded-full">
                    {overviewData.pendingTasks.length}
                  </span>
                )}
              </div>
              {overviewLoading ? (
                <div className="space-y-2">{[1, 2, 3, 4].map((i) => <div key={i} className="h-12 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}</div>
              ) : !overviewData || overviewData.pendingTasks.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noPendingTasks')}</p>
              ) : (
                <div className="space-y-2">
                  {overviewData.pendingTasks.map((task) => {
                    const assignedName = task.AssignedFirstName
                      ? `${task.AssignedFirstName} ${task.AssignedLastName || ''}`.trim()
                      : task.AssignedUsername;
                    const jiraKey =
                      task.JiraIssueKey || task.ExternalTicketId || task.ExternalIssueId || null;
                    const jiraBrowseUrl =
                      jiraKey && task.JiraUrl
                        ? `${String(task.JiraUrl).replace(/\/$/, '')}/browse/${encodeURIComponent(jiraKey)}`
                        : null;

                    return (
                      <div
                        key={task.Id}
                        onClick={() => openTaskDetails(task.ProjectId, task.Id)}
                        className="p-3 border border-gray-200 dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 dark:text-white truncate">{task.TaskName}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{task.ProjectName}</div>
                          </div>
                          <span
                            className="px-2 py-0.5 text-xs rounded-full whitespace-nowrap flex-shrink-0"
                            style={pillStyle(task.StatusColor || '#374151', { alpha: '20' })}
                          >
                            {task.StatusName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                          <span>
                            Due: {task.PlannedEndDate ? String(task.PlannedEndDate).split('T')[0] : t('lit.noDate')}
                          </span>
                          <span>
                            Assignee: {assignedName || t('lit.unassigned')}
                          </span>
                          {jiraKey && (
                            <span className="inline-flex items-center gap-1 min-w-0">
                              <svg className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M11.53 2c0 2.4 1.97 4.35 4.35 4.35h1.78v1.7c0 2.4 1.94 4.34 4.34 4.34V2.84A.84.84 0 0021.16 2zM2 11.53c2.4 0 4.35 1.97 4.35 4.35v1.78h1.7c2.4 0 4.34 1.94 4.34 4.34H2.84A.84.84 0 012 21.16z" />
                              </svg>
                              <span className="truncate font-medium text-gray-700 dark:text-gray-300" title={jiraKey}>
                                {jiraKey}
                              </span>
                              {jiraBrowseUrl && (
                                <a
                                  href={jiraBrowseUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center justify-center w-5 h-5 rounded text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0"
                                  title={t('lit.openInJira', { key: jiraKey })}
                                  aria-label={t('lit.openInJira', { key: jiraKey })}
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Overdue & Upcoming */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Overdue Tasks */}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
                <div className="flex items-center gap-2 mb-4">
                  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">{t('lit.overdueTasks')}</h3>
                  {!overviewLoading && overviewData && overviewData.overdueTasks.length > 0 && (
                    <span className="px-2 py-0.5 text-xs font-semibold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 rounded-full">{overviewData.overdueTasks.length}</span>
                  )}
                </div>
                {overviewLoading ? (
                  <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-12 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}</div>
                ) : !overviewData || overviewData.overdueTasks.length === 0 ? (
                  <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                    {t('lit.noOverdueTasks')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {overviewData.overdueTasks.map((task) => {
                      const daysOverdue = Math.floor((Date.now() - new Date(task.PlannedEndDate).getTime()) / 86400000);
                      return (
                        <div
                          key={task.Id}
                          onClick={() => openTaskDetails(task.ProjectId, task.Id)}
                          className="p-3 border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/10 rounded-lg cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/20 transition-colors"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-gray-900 dark:text-white truncate">{task.TaskName}</div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{task.ProjectName}</div>
                            </div>
                            <span className="text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap flex-shrink-0">{daysOverdue}d overdue</span>
                          </div>
                          {(task.AssignedFirstName || task.AssignedUsername) && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              👤 {task.AssignedFirstName ? `${task.AssignedFirstName} ${task.AssignedLastName || ''}`.trim() : task.AssignedUsername}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Upcoming Deadlines */}
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
                <div className="flex items-center gap-2 mb-4">
                  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">{t('lit.upcoming14Days')}</h3>
                  {!overviewLoading && overviewData && overviewData.upcomingTasks.length > 0 && (
                    <span className="px-2 py-0.5 text-xs font-semibold bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 rounded-full">{overviewData.upcomingTasks.length}</span>
                  )}
                </div>
                {overviewLoading ? (
                  <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-12 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}</div>
                ) : !overviewData || overviewData.upcomingTasks.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noDeadlinesInTheNext14Days')}</p>
                ) : (
                  <div className="space-y-2">
                    {overviewData.upcomingTasks.map((task) => {
                      const daysUntil = Math.ceil((new Date(task.PlannedEndDate).getTime() - Date.now()) / 86400000);
                      return (
                        <div
                          key={task.Id}
                          onClick={() => openTaskDetails(task.ProjectId, task.Id)}
                          className="p-3 border border-yellow-200 dark:border-yellow-900/50 bg-yellow-50 dark:bg-yellow-900/10 rounded-lg cursor-pointer hover:bg-yellow-100 dark:hover:bg-yellow-900/20 transition-colors"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-gray-900 dark:text-white truncate">{task.TaskName}</div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{task.ProjectName}</div>
                            </div>
                            <span className="text-xs font-semibold text-yellow-600 dark:text-yellow-400 whitespace-nowrap flex-shrink-0">
                              {daysUntil === 0 ? 'today' : `${daysUntil}d left`}
                            </span>
                          </div>
                          {(task.AssignedFirstName || task.AssignedUsername) && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              👤 {task.AssignedFirstName ? `${task.AssignedFirstName} ${task.AssignedLastName || ''}`.trim() : task.AssignedUsername}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Team Members */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.teamActiveContributors')}</h3>
              {overviewLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[1,2,3,4].map(i => <div key={i} className="h-20 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}
                </div>
              ) : !overviewData || overviewData.teamMembers.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noTimeEntriesRecordedYet')}</p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {overviewData.teamMembers.map((member) => {
                    const initials = [member.FirstName, member.LastName].filter(Boolean).map(n => n[0].toUpperCase()).join('') || member.Username[0].toUpperCase();
                    const fullName = [member.FirstName, member.LastName].filter(Boolean).join(' ') || member.Username;
                    return (
                      <div key={member.UserId} className="p-3 rounded-lg border border-gray-200 dark:border-gray-700 flex flex-col items-center text-center gap-1">
                        <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-sm">
                          {initials}
                        </div>
                        <div className="text-sm font-medium text-gray-900 dark:text-white leading-tight">{fullName}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{decimalHoursToHMS(Number(member.WorkedHours))} · {member.TaskCount} task{Number(member.TaskCount) !== 1 ? 's' : ''}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Time Entries */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('lit.recentActivity')}</h3>
              {overviewLoading ? (
                <div className="space-y-2">{[1,2,3,4].map(i => <div key={i} className="h-10 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />)}</div>
              ) : !overviewData || overviewData.recentTimeEntries.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noTimeEntriesRecordedYet')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        <th className="text-left pb-2 pr-4">{t('common.date')}</th>
                        <th className="text-left pb-2 pr-4">{t('common.user')}</th>
                        <th className="text-left pb-2 pr-4">{t('common.task')}</th>
                        <th className="text-left pb-2 pr-4">{t('common.project')}</th>
                        <th className="text-right pb-2">{t('common.hours')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {overviewData.recentTimeEntries.map((entry) => {
                        const dateStr = String(entry.WorkDate).split('T')[0];
                        const personName = [entry.FirstName, entry.LastName].filter(Boolean).join(' ') || entry.Username;
                        return (
                          <tr key={entry.Id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                            <td className="py-2 pr-4 text-gray-600 dark:text-gray-400 whitespace-nowrap">{dateStr}</td>
                            <td className="py-2 pr-4 text-gray-900 dark:text-white whitespace-nowrap">{personName}</td>
                            <td className="py-2 pr-4">
                              <div
                                className="text-blue-600 dark:text-blue-400 cursor-pointer hover:underline max-w-[180px] truncate"
                                onClick={() => openTaskDetails(entry.ProjectId, entry.TaskId)}
                                title={entry.TaskName}
                              >
                                {entry.TaskName}
                              </div>
                              {entry.Description && (
                                <div className="text-xs text-gray-400 truncate max-w-[180px]" title={entry.Description}>{entry.Description}</div>
                              )}
                            </td>
                            <td className="py-2 pr-4 text-gray-600 dark:text-gray-400 max-w-[140px] truncate" title={entry.ProjectName}>{entry.ProjectName}</td>
                            <td className="py-2 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">{decimalHoursToHMS(Number(entry.Hours))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Projects */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wider">{t('common.projects')}</h3>
              {projects.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noProjectsAssociatedWithThisCustomer')}</p>
              ) : (
                <div className="space-y-3">
                  {projects.map((project) => {
                    const progress = project.TotalTasks > 0 ? Math.round((Number(project.CompletedTasks) / Number(project.TotalTasks)) * 100) : 0;
                    return (
                      <div
                        key={project.Id}
                        onClick={() => router.push(`/projects/${project.Id}`)}
                        className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer"
                      >
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <div className="min-w-0">
                            <div className="font-medium text-gray-900 dark:text-white truncate">{project.ProjectName}</div>
                            <div className="text-sm text-gray-500 dark:text-gray-400">
                              {project.CompletedTasks}/{project.TotalTasks} tasks · {decimalHoursToHMS(Number(project.TotalWorkedHours || 0))} / {decimalHoursToHMS(Number(project.TotalEstimatedHours || 0))}
                            </div>
                          </div>
                          <span className="px-2 py-1 text-xs rounded-full whitespace-nowrap flex-shrink-0" style={pillStyle(project.StatusColor || '#374151', { alpha: '20' })}>
                            {project.StatusName || t('lit.unknown')}
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full ${project.StatusIsClosed ? 'bg-green-500' : 'bg-blue-600'}`}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <div className="text-right text-xs text-gray-400 mt-0.5">{progress}%</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {t('lit.tasks')}
                {!customerTasksLoading && (
                  <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                    ({filteredCustomerTasks.length}
                    {filteredCustomerTasks.length !== customerTasks.length
                      ? ` / ${customerTasks.length}`
                      : ''}
                    )
                  </span>
                )}
              </h3>
              <button
                type="button"
                onClick={exportCustomerTasksCsv}
                disabled={customerTasksLoading || filteredCustomerTasks.length === 0}
                className={`${pageActionButtonClass} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {t('lit.exportCsv')}
              </button>
            </div>

            <CollapsibleFilterPanel
              title={t('lit.taskFilters')}
              activeCount={taskFiltersActiveCount}
              onClear={resetCustomerTaskFilters}
              defaultOpen={taskFiltersActiveCount > 1}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
                <div className="xl:col-span-2">
                  <input
                    type="text"
                    value={taskFilterText}
                    onChange={(e) => setTaskFilterText(e.target.value)}
                    placeholder={t('lit.searchTasks')}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <SearchableSelect
                  value={taskFilterProjectId}
                  onChange={setTaskFilterProjectId}
                  options={taskFilterOptions.projects.map((p) => ({ id: p.id, label: p.name }))}
                  placeholder={t('lit.allProjects')}
                  className="w-full"
                />
                <SearchableSelect
                  value={taskFilterStatus}
                  onChange={setTaskFilterStatus}
                  options={taskFilterOptions.statuses.map((s) => ({ id: s.id, label: s.name }))}
                  placeholder={t('lit.allStatuses')}
                  className="w-full"
                />
                <SearchableSelect
                  value={taskFilterPriority}
                  onChange={setTaskFilterPriority}
                  options={taskFilterOptions.priorities.map((p) => ({ id: p.id, label: p.name }))}
                  placeholder={t('lit.allPriorities')}
                  className="w-full"
                />
                <SearchableSelect
                  value={taskFilterAssignee}
                  onChange={setTaskFilterAssignee}
                  options={taskFilterOptions.assignees.map((a) => ({ id: a.id, label: a.name }))}
                  placeholder={t('lit.allAssignees')}
                  className="w-full"
                />
                <SearchableSelect
                  value={taskFilterType}
                  onChange={setTaskFilterType}
                  options={taskFilterOptions.types.map((tp) => ({ id: tp.id, label: tp.name }))}
                  placeholder={t('lit.allTaskTypes')}
                  className="w-full"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={taskHideClosed}
                    onChange={(e) => setTaskHideClosed(e.target.checked)}
                    className="rounded"
                  />
                  {t('lit.hideClosedTasks')}
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={taskHideCancelled}
                    onChange={(e) => setTaskHideCancelled(e.target.checked)}
                    className="rounded"
                  />
                  {t('lit.hideCancelledTasks')}
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={taskUnplannedOnly}
                    onChange={(e) => setTaskUnplannedOnly(e.target.checked)}
                    className="rounded"
                  />
                  {t('lit.unplannedOnly')}
                </label>
              </div>
            </CollapsibleFilterPanel>

            {customerTasksLoading ? (
              <div className="bg-white dark:bg-gray-800 p-5 rounded-lg shadow space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-8 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
                ))}
              </div>
            ) : customerTasks.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow text-center text-sm text-gray-500 dark:text-gray-400">
                {t('lit.noTasksFound')}
              </div>
            ) : filteredCustomerTasks.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow text-center text-sm text-gray-500 dark:text-gray-400">
                {t('lit.noTasksFound')}
                <button
                  type="button"
                  onClick={resetCustomerTaskFilters}
                  className="mt-2 block mx-auto text-sm text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {t('lit.clearFilters')}
                </button>
              </div>
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-900/40 text-left text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      <tr>
                        <th className="px-4 py-3 font-semibold">{t('lit.task')}</th>
                        <th className="px-4 py-3 font-semibold">{t('common.projects')}</th>
                        <th className="px-4 py-3 font-semibold">{t('lit.jira')}</th>
                        <th className="px-4 py-3 font-semibold">{t('lit.status')}</th>
                        <th className="px-4 py-3 font-semibold">{t('lit.priority')}</th>
                        <th className="px-4 py-3 font-semibold">{t('lit.assignee')}</th>
                        <th className="px-4 py-3 font-semibold">{t('lit.dueDate')}</th>
                        <th className="px-4 py-3 font-semibold text-right">{t('lit.estimated')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                      {filteredCustomerTasks.map((task) => {
                        const assignee =
                          [task.AssignedFirstName, task.AssignedLastName].filter(Boolean).join(' ').trim() ||
                          task.AssignedUsername ||
                          t('lit.unassigned');
                        const jiraKey =
                          task.JiraIssueKey || task.ExternalTicketId || task.ExternalIssueId || null;
                        const jiraBrowseUrl =
                          jiraKey && task.JiraUrl
                            ? `${String(task.JiraUrl).replace(/\/$/, '')}/browse/${encodeURIComponent(jiraKey)}`
                            : null;
                        return (
                          <tr
                            key={task.Id}
                            className="hover:bg-gray-50 dark:hover:bg-gray-700/40 cursor-pointer"
                            onClick={() => void openTaskDetails(task.ProjectId, task.Id)}
                          >
                            <td className="px-4 py-3 text-gray-900 dark:text-white font-medium max-w-[240px]">
                              <div className="truncate" title={task.TaskName}>{task.TaskName}</div>
                              {Number(task.UnscheduledWork || 0) === 1 && (
                                <span className="mt-1 inline-block text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-400">
                                  {t('lit.unscheduled')}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-gray-600 dark:text-gray-300 max-w-[160px] truncate" title={task.ProjectName}>
                              {task.ProjectName}
                            </td>
                            <td className="px-4 py-3">
                              {jiraKey ? (
                                <div className="inline-flex items-center gap-1.5 max-w-[160px]">
                                  <svg className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M11.53 2c0 2.4 1.97 4.35 4.35 4.35h1.78v1.7c0 2.4 1.94 4.34 4.34 4.34V2.84A.84.84 0 0021.16 2zM2 11.53c2.4 0 4.35 1.97 4.35 4.35v1.78h1.7c2.4 0 4.34 1.94 4.34 4.34H2.84A.84.84 0 012 21.16z" />
                                  </svg>
                                  <span className="truncate text-xs font-medium text-gray-800 dark:text-gray-200" title={jiraKey}>
                                    {jiraKey}
                                  </span>
                                  {jiraBrowseUrl && (
                                    <a
                                      href={jiraBrowseUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center justify-center w-6 h-6 rounded text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0"
                                      title={t('lit.openInJira', { key: jiraKey })}
                                      aria-label={t('lit.openInJira', { key: jiraKey })}
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                      </svg>
                                    </a>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium"
                                style={pillStyle(task.StatusColor || '#6B7280', { alpha: '20' })}
                              >
                                {task.StatusName || '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium"
                                style={pillStyle(task.PriorityColor || '#6B7280', { alpha: '20' })}
                              >
                                {task.PriorityName || '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-gray-600 dark:text-gray-300 max-w-[140px] truncate" title={assignee}>
                              {assignee}
                            </td>
                            <td className="px-4 py-3 text-gray-600 dark:text-gray-300 whitespace-nowrap">
                              {task.DueDate ? String(task.DueDate).slice(0, 10) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right text-gray-900 dark:text-white whitespace-nowrap">
                              {task.EstimatedHours != null ? decimalHoursToHMS(Number(task.EstimatedHours)) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'users' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('lit.customerUsers')}</h3>
              {permissions?.canManageCustomers && (
              <button
                onClick={() => setShowAddUserModal(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors font-medium flex items-center gap-2"
              >
                <span>+</span>
                {t('lit.addUser')}
              </button>
              )}
            </div>
            
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Users associated with this customer will have limited access and can only view projects and tasks for this customer.
            </p>

            <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none"
                      onClick={() => handleCustomerUsersSort('user')}
                    >
                      <div className="flex items-center gap-1">
                        {t('common.user')}
                        <CustomerUsersSortIcon field="user" />
                      </div>
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none"
                      onClick={() => handleCustomerUsersSort('email')}
                    >
                      <div className="flex items-center gap-1">
                        {t('auth.email')}
                        <CustomerUsersSortIcon field="email" />
                      </div>
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 select-none"
                      onClick={() => handleCustomerUsersSort('role')}
                    >
                      <div className="flex items-center justify-center gap-1">
                        {t('lit.role')}
                        <CustomerUsersSortIcon field="role" />
                      </div>
                    </th>
                    <th scope="col" className="relative px-6 py-3">
                      <span className="sr-only">{t('common.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {customerUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                        {t('lit.noUsersAssociatedWithThisCustomer')}
                      </td>
                    </tr>
                  ) : (
                    sortedCustomerUsers.map((cu) => (
                      <tr key={cu.UserId} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-gray-900 dark:text-white">
                            {cu.FirstName} {cu.LastName}
                          </div>
                          <div className="text-sm text-gray-500 dark:text-gray-400">@{cu.Username}</div>
                        </td>
                        <td className="px-6 py-4 text-gray-600 dark:text-gray-400">{cu.Email}</td>
                        <td className="px-6 py-4 text-center">
                          <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300">
                            {cu.Role}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          {permissions?.canManageCustomers && (
                          <button
                            onClick={() => handleRemoveUser(cu.UserId)}
                            title={t('lit.removeUser')}
                            aria-label={t('lit.removeUser')}
                            className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">{t('lit.customerSettings')}</h3>
            
            <form id="customer-settings-form" onSubmit={handleSaveSettings} className="space-y-6">
              {/* Basic Information */}
              <div>
                <h4 className="text-md font-semibold text-gray-900 dark:text-white mb-4">{t('lit.basicInformation')}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.customerName')}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.Name}
                      onChange={(e) => setSettingsForm({ ...settingsForm, Name: e.target.value })}
                      required
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.externalName')}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.ExternalName}
                      onChange={(e) => setSettingsForm({ ...settingsForm, ExternalName: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.projectManager')}
                    </label>
                    <select
                      value={settingsForm.ProjectManagerId}
                      onChange={(e) => setSettingsForm({ ...settingsForm, ProjectManagerId: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      <option value="">{t('lit.selectAProjectManager')}</option>
                      {projectManagers.map((pm) => (
                        <option key={pm.Id} value={pm.Id}>
                          {pm.FirstName} {pm.LastName} (@{pm.Username})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('auth.email')}
                    </label>
                    <input
                      type="email"
                      value={settingsForm.Email}
                      onChange={(e) => setSettingsForm({ ...settingsForm, Email: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.phone')}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.Phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, Phone: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.website')}
                    </label>
                    <input
                      type="url"
                      value={settingsForm.Website}
                      onChange={(e) => setSettingsForm({ ...settingsForm, Website: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      placeholder='https://...'
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.address')}
                    </label>
                    <textarea
                      value={settingsForm.Address}
                      onChange={(e) => setSettingsForm({ ...settingsForm, Address: e.target.value })}
                      rows={2}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Contacts */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-md font-semibold text-gray-900 dark:text-white">{t('lit.contacts')}</h4>
                  <button
                    type="button"
                    onClick={addContact}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors"
                  >
                    + Add Contact
                  </button>
                </div>

                {customerContacts.length === 0 ? (
                  <div className="text-sm text-gray-500 dark:text-gray-400 p-4 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
                    {t('lit.noContactsAddedYet')}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {customerContacts.map((contact, index) => (
                      <div key={`${contact.Id || 'new'}-${index}`} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                          <div className="md:col-span-3">
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{t('common.name')}</label>
                            <input
                              type="text"
                              value={contact.Name}
                              onChange={(e) => updateContact(index, 'Name', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{t('auth.email')}</label>
                            <input
                              type="email"
                              value={contact.Email}
                              onChange={(e) => updateContact(index, 'Email', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{t('lit.phone')}</label>
                            <input
                              type="text"
                              value={contact.Phone}
                              onChange={(e) => updateContact(index, 'Phone', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                            />
                          </div>
                          <div className="md:col-span-2 flex items-center gap-2">
                            <input
                              id={`default-contact-${index}`}
                              type="radio"
                              name="default-contact"
                              checked={contact.IsDefault === 1}
                              onChange={() => setDefaultContact(index)}
                              className="w-4 h-4 text-blue-600"
                            />
                            <label htmlFor={`default-contact-${index}`} className="text-sm text-gray-700 dark:text-gray-300">
                              {t('lit.default')}
                            </label>
                          </div>
                          <div className="md:col-span-1">
                            <button
                              type="button"
                              onClick={() => removeContact(index)}
                              className="w-full px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg transition-colors"
                            >
                              {t('common.remove')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lit.notes')}
                </label>
                <textarea
                  value={settingsForm.Notes}
                  onChange={(e) => setSettingsForm({ ...settingsForm, Notes: e.target.value })}
                  rows={4}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

            </form>
          </div>
        )}

        {activeTab === 'attachments' && (
          <AttachmentsTab 
            token={token!}
            attachments={attachments}
            uploadingFile={uploadingFile}
            onFileUpload={handleFileUpload}
            onDeleteAttachment={handleDeleteAttachment}
          />
        )}

        {activeTab === 'history' && (
          <div>
            <ChangeHistory entityType="customer" entityId={customerId} />
          </div>
        )}
      </main>

      {activeTab === 'settings' && permissions?.canManageCustomers && (
        <PageStickyActions>
          <button
            type="submit"
            form="customer-settings-form"
            disabled={isSaving}
            className={pageActionButtonClass.primary}
          >
            {isSaving ? t('lit.saving2') : t('lit.saveChanges')}
          </button>
        </PageStickyActions>
      )}

      {/* Add User Modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('lit.addUserToCustomer')}</h2>
                <button
                  onClick={() => {
                    setShowAddUserModal(false);
                    setUserSearchQuery('');
                    setUserDropdownOpen(false);
                    setSelectedUserId(0);
                  }}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-2xl"
                >
                  ×
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('lit.selectUser2')}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => {
                        setUserSearchQuery(e.target.value);
                        setUserDropdownOpen(true);
                        if (!e.target.value) setSelectedUserId(0);
                      }}
                      onFocus={() => setUserDropdownOpen(true)}
                      placeholder={t('lit.searchUsers')}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                    {selectedUserId > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserId(0);
                          setUserSearchQuery('');
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        ×
                      </button>
                    )}
                    {userDropdownOpen && (
                      <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {availableUsers
                          .filter(u => !customerUsers.find(cu => cu.UserId === u.Id))
                          .filter(u => {
                            const searchLower = userSearchQuery.toLowerCase();
                            return (
                              u.Username.toLowerCase().includes(searchLower) ||
                              (u.FirstName && u.FirstName.toLowerCase().includes(searchLower)) ||
                              (u.LastName && u.LastName.toLowerCase().includes(searchLower)) ||
                              `${u.FirstName} ${u.LastName}`.toLowerCase().includes(searchLower)
                            );
                          })
                          .map((u) => (
                            <div
                              key={u.Id}
                              onClick={() => {
                                setSelectedUserId(u.Id);
                                setUserSearchQuery(`${u.FirstName || ''} ${u.LastName || ''} (@${u.Username})`.trim());
                                setUserDropdownOpen(false);
                              }}
                              className={`px-4 py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 ${
                                selectedUserId === u.Id ? 'bg-blue-50 dark:bg-blue-900/30' : ''
                              }`}
                            >
                              <div className="font-medium text-gray-900 dark:text-white">
                                {u.FirstName} {u.LastName}
                              </div>
                              <div className="text-sm text-gray-500 dark:text-gray-400">@{u.Username}</div>
                            </div>
                          ))}
                        {availableUsers
                          .filter(u => !customerUsers.find(cu => cu.UserId === u.Id))
                          .filter(u => {
                            const searchLower = userSearchQuery.toLowerCase();
                            return (
                              u.Username.toLowerCase().includes(searchLower) ||
                              (u.FirstName && u.FirstName.toLowerCase().includes(searchLower)) ||
                              (u.LastName && u.LastName.toLowerCase().includes(searchLower)) ||
                              `${u.FirstName} ${u.LastName}`.toLowerCase().includes(searchLower)
                            );
                          }).length === 0 && (
                          <div className="px-4 py-2 text-gray-500 dark:text-gray-400 text-center">
                            {t('lit.noUsersFound')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('lit.role')}
                  </label>
                  <select
                    value={selectedUserRole}
                    onChange={(e) => setSelectedUserRole(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="User">{t('common.user')}</option>
                    <option value="Manager">{t('lit.manager')}</option>
                    <option value="Admin">{t('nav.sectionAdmin')}</option>
                  </select>
                </div>
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => {
                    setShowAddUserModal(false);
                    setUserSearchQuery('');
                    setUserDropdownOpen(false);
                    setSelectedUserId(0);
                  }}
                  className="flex-1 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleAddUser}
                  disabled={!selectedUserId}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  {t('lit.addUser')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                {confirmModal.title}
              </h3>
              <p className="text-gray-600 dark:text-gray-400 mb-6">
                {confirmModal.message}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmModal(null)}
                  className="flex-1 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={confirmModal.onConfirm}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  {t('chrome.confirmDefaultTitle')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {taskModalState.show && (
        <>
          {taskModalState.isLoading && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 text-gray-700 dark:text-gray-300">
                {t('lit.loadingTaskDetails')}
              </div>
            </div>
          )}

          {!taskModalState.isLoading && taskModalState.error && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
                <div className="text-sm text-red-600 dark:text-red-400 mb-4">{taskModalState.error}</div>
                <div className="flex justify-end">
                  <button
                    onClick={closeTaskDetails}
                    className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                  >
                    {t('common.close')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!taskModalState.isLoading && !taskModalState.error && taskModalState.project && taskModalState.task && token && (
            <TaskDetailModal
              key={Number(taskModalState.task.Id)}
              projectId={Number(taskModalState.project.Id)}
              organizationId={Number(taskModalState.project.OrganizationId)}
              task={taskModalState.task}
              project={taskModalState.project}
              tasks={taskModalState.tasks}
              onOpenTask={(targetTask: ApiTask) => {
                const fullTask = taskModalState.tasks.find((entry) => Number(entry.Id) === Number(targetTask.Id)) || targetTask;
                setTaskModalState((prev) => ({
                  ...prev,
                  task: fullTask,
                }));
              }}
              onClose={closeTaskDetails}
              onSaved={async () => {
                if (!taskModalState.project || !taskModalState.task) return;
                await openTaskDetails(Number(taskModalState.project.Id), Number(taskModalState.task.Id));
                await loadData();
              }}
              token={token}
            />
          )}
        </>
      )}

      <ScrollToTopButton scrollContainerRef={scrollContainerRef} />
    </div>
    </CustomerUserGuard>
  );
}

// Attachments Tab Component  
function AttachmentsTab({
  token,
  attachments,
  uploadingFile,
  onFileUpload,
  onDeleteAttachment
}: {
  token: string;
  attachments: any[];
  uploadingFile: boolean;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDeleteAttachment: (id: number) => void;
}) {
  const { t } = useI18n();
  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType === 'application/pdf') return '📄';
    if (fileType.includes('word')) return '📝';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return '📊';
    if (fileType.includes('zip')) return '🗜️';
    if (fileType === 'text/plain') return '📃';
    return '📎';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const handleDownloadAttachment = async (attachmentId: number, fileName: string) => {
    try {
      const response = await fetch(
        `${getApiUrl()}/api/customer-attachments/${attachmentId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        const fileData = data.data;
        
        const byteCharacters = atob(fileData.FileData);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: fileData.FileType });
        
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (err) {
      console.error('Failed to download attachment:', err);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-end">
        <div>
          <input
            type="file"
            id="customer-file-upload"
            className="hidden"
            onChange={onFileUpload}
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.txt"
          />
          <label
            htmlFor="customer-file-upload"
            className={`px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer transition-colors ${
              uploadingFile ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            {uploadingFile ? '📤 Uploading...' : '📤 Upload File'}
          </label>
        </div>
      </div>

      {attachments.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 text-center py-8">
          {t('lit.noAttachmentsYetUploadFilesToGetStarted')}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {attachments.map((attachment) => (
            <div
              key={attachment.Id}
              className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4 border border-gray-200 dark:border-gray-600"
            >
              <div className="flex items-start justify-between mb-2">
                <span className="text-3xl">{getFileIcon(attachment.FileType)}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDownloadAttachment(attachment.Id, attachment.FileName)}
                    className="p-1.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 rounded transition-colors"
                    title={t('common.download')}
                    aria-label={t('common.download')}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                    </svg>
                  </button>
                  <button
                    onClick={() => onDeleteAttachment(attachment.Id)}
                    className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="font-medium text-gray-900 dark:text-white truncate mb-1">
                {attachment.FileName}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {formatFileSize(attachment.FileSize)}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {new Date(attachment.CreatedAt).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      )}
      
    </div>
  );
}
