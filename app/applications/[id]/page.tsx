'use client';
import { useI18n } from '@/lib/i18n/provider';

import { sanitizeRichTextHtml } from '@/lib/sanitizeHtml';

import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import { getApiUrl } from '@/lib/api/config';
import { useState, useEffect, use, useMemo, useRef, Suspense } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import ScrollToTopButton from '@/components/ScrollToTopButton';
import RichTextEditor from '@/components/RichTextEditor';
import SearchableSelect from '@/components/SearchableSelect';
import SearchableMultiSelect from '@/components/SearchableMultiSelect';
import TaskDetailModal from '@/components/TaskDetailModal';
import ConfirmAlertModal from '@/components/ConfirmAlertModal';
import CommitMessage from '@/components/CommitMessage';
import CommitGraphRail from '@/components/CommitGraphRail';
import { Task, tasksApi } from '@/lib/api/tasks';
import { Project, projectsApi } from '@/lib/api/projects';
import { useColorVision } from '@/hooks/useColorVision';
import { useUrlTab } from '@/hooks/useUrlTab';
import { recordRecentNavAccess } from '@/lib/recentNavAccess';
import { NavModuleIcon } from '@/lib/navIcons';
import { layoutCommitGraph } from '@/lib/git/commitGraphLayout';
import { decorateLaneHeadBranchNames } from '@/lib/git/commitLaneHeadLabels';
import AgentDocsPanel from '@/components/mcp/AgentDocsPanel';
import PageTabs from '@/components/PageTabs';
import PageStickyChrome from '@/components/PageStickyChrome';
import AddonPageChrome from '@/components/addons/AddonPageChrome';
import NestedAddonTabBody from '@/components/addons/NestedAddonTabBody';
import AddonTabBodyHosts from '@/components/addons/AddonTabBodyHosts';
import { bridgeStateFields } from '@/components/addons/formBridgeBindings';
import { runAddonSaveLifecycle } from '@/lib/addons/lifecycleEvents';
import { useAddonTabContributions } from '@/components/addons/AddonContributionHost';
import { mergePageTabs, withAddonTabIds } from '@/lib/addons/pageTabs';
import { useNestedAddonPageTabs } from '@/hooks/useNestedAddonPageTabs';
import PageStickyActions, { pageActionButtonClass } from '@/components/PageStickyActions';
import {
  buildPatchNotesFromTasksAndCommits,
  resolvePatchNoteIssueRef,
} from '@/lib/releasePatchNotes';
import { versionRowMatchesSearch } from '@/lib/versionSearch';
import {
  parseVersionIdParam,
  productVersionHref,
} from '@/lib/versionDeepLinks';
import { statusValuesApi, type StatusValue } from '@/lib/api/statusValues';
import VersionCommitsPickerModal from './_components/VersionCommitsPickerModal';
import VersionTasksPickerModal from './_components/VersionTasksPickerModal';

type Tab = 'overview' | 'versions' | 'commits' | 'agent-docs' | 'settings';
const APPLICATION_DETAIL_TABS = ['overview', 'versions', 'commits', 'agent-docs', 'settings'] as const;

interface RemoteCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
  parents?: string[];
  branches?: string[];
  mergedFrom?: string[];
  mergeInto?: string | null;
}

interface RemoteBranch {
  name: string;
  isDefault: boolean;
}

const ALL_BRANCHES_VALUE = '__all__';

function mergedBranchesLabel(commit: RemoteCommit): string {
  const from = (commit.mergedFrom || []).map((name) => name.trim()).filter(Boolean);
  const into = (commit.mergeInto || '').trim();
  if (from.length > 0 && into) return `${from.join(', ')} → ${into}`;
  if (from.length > 0) return from.join(', ');
  if (into) return `into ${into}`;
  return '';
}

const VERSION_STATUSES = ['Planning', 'In Development', 'Testing', 'Released', 'Archived'];

const STATUS_COLORS: Record<string, string> = {
  Planning:       'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  'In Development': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  Testing:        'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  Released:       'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  Archived:       'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

interface Application {
  Id: number;
  Name: string;
  Description: string | null;
  RepositoryUrl: string | null;
  ImagePath?: string | null;
  IsCustomerSpecific: number | boolean;
  OrganizationId: number;
  OrganizationName: string;
  Customers: { Id: number; Name: string; Email?: string }[];
  Projects: { Id: number; ProjectName: string; StatusName?: string; StatusColor?: string }[];
  Versions: AppVersion[];
  Products?: {
    Id: number;
    Name: string;
    Description: string | null;
  }[];
}

interface AppVersion {
  Id: number;
  ApplicationId: number;
  VersionNumber: string;
  VersionName: string | null;
  IsCustomerSpecific: number | boolean;
  CustomerId?: number | null;
  CustomerName?: string | null;
  Status: string;
  ReleaseDate: string | null;
  PatchNotes: string | null;
  TaskCount: number;
  CreatedAt: string;
  FirstName?: string;
  LastName?: string;
}

interface VersionTask {
  Id: number;
  ProjectId: number;
  TaskName: string;
  Description: string | null;
  StatusName: string | null;
  StatusColor: string | null;
  PriorityName: string | null;
  PriorityColor: string | null;
  TaskType?: number | null;
  TaskTypeName?: string | null;
  ProjectName: string | null;
  AssigneeFN: string | null;
  AssigneeLN: string | null;
  IssueKey?: string | null;
  IssueUrl?: string | null;
  JiraIssueKey?: string | null;
  ExternalIssueId?: string | null;
  TicketId?: number | null;
  TicketNumber?: string | number | null;
  GitHubIssueNumber?: string | number | null;
  GiteaIssueNumber?: string | number | null;
  JiraUrl?: string | null;
  JiraProjectsUrl?: string | null;
  ApplicationId?: number | null;
  ReleaseVersionId?: number | null;
  LinkedApplicationName?: string | null;
  LinkedVersionNumber?: string | null;
  IsLinkedToOtherApplication?: boolean | number;
}

interface AvailableTask {
  Id: number;
  TaskName: string;
  ProjectName: string;
  StatusName: string | null;
  TaskType?: number | null;
  TaskTypeName?: string | null;
  IssueKey?: string | null;
  IssueUrl?: string | null;
  JiraIssueKey?: string | null;
  ExternalIssueId?: string | null;
  TicketId?: number | null;
  TicketNumber?: string | number | null;
  GitHubIssueNumber?: string | number | null;
  GiteaIssueNumber?: string | number | null;
  JiraUrl?: string | null;
  JiraProjectsUrl?: string | null;
  LinkedApplicationName?: string | null;
  LinkedVersionNumber?: string | null;
  IsLinkedToOtherApplication?: boolean | number;
}

type IssueLinkTaskFields = {
  JiraIssueKey?: string | null;
  ExternalIssueId?: string | null;
  TicketId?: number | null;
  TicketNumber?: string | number | null;
  GitHubIssueNumber?: string | number | null;
  GiteaIssueNumber?: string | number | null;
  JiraUrl?: string | null;
  JiraProjectsUrl?: string | null;
  IssueKey?: string | null;
  IssueUrl?: string | null;
};

function withResolvedIssueLinks<T extends IssueLinkTaskFields>(task: T): T {
  const ref = resolvePatchNoteIssueRef({
    JiraIssueKey: task.JiraIssueKey,
    ExternalIssueId: task.ExternalIssueId,
    TicketId: task.TicketId,
    TicketNumber: task.TicketNumber,
    JiraUrl: task.JiraUrl,
    JiraProjectsUrl: task.JiraProjectsUrl,
    GitHubIssueNumber: task.GitHubIssueNumber,
    GiteaIssueNumber: task.GiteaIssueNumber,
  });
  return {
    ...task,
    IssueKey: ref?.key ?? null,
    IssueUrl: ref?.url ?? null,
  };
}

export default function ApplicationDetailPage(props: {
  params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <PageLoadingSkeleton />
      }
    >
      <ApplicationDetailPageContent {...props} />
    </Suspense>
  );
}

function ApplicationDetailPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useI18n();
  const { id } = use(params);
  const { pillStyle } = useColorVision();
  const { user, token, isLoading: authLoading } = useAuth();
  const { permissions, isLoading: _permissionsLoading } = usePermissions();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [application, setApplication] = useState<Application | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const addonApplicationContext = useMemo(
    () => ({
      application: application
        ? { id: application.Id, name: application.Name, organizationId: application.OrganizationId }
        : null,
    }),
    [application]
  );
  const addonTabs = useAddonTabContributions('application.detail', addonApplicationContext);
  const applicationTabAllowList = useMemo(
    () => withAddonTabIds(APPLICATION_DETAIL_TABS, addonTabs),
    [addonTabs]
  );
  const [activeTab, setActiveTab] = useUrlTab(applicationTabAllowList, 'overview', {
    clearParamsOnChange: ['versionId'],
  });
  const scrollContainerRef = useRef<HTMLElement | null>(null);

  const [commits, setCommits] = useState<RemoteCommit[]>([]);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [commitsError, setCommitsError] = useState('');
  const [commitsProvider, setCommitsProvider] = useState<string | null>(null);
  const [commitsHasMore, setCommitsHasMore] = useState(false);
  const [commitsPage, setCommitsPage] = useState(1);
  const [commitsLoaded, setCommitsLoaded] = useState(false);
  const [commitBranches, setCommitBranches] = useState<RemoteBranch[]>([]);
  const [commitBranch, setCommitBranch] = useState(ALL_BRANCHES_VALUE);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesLoaded, setBranchesLoaded] = useState(false);

  // Application settings form
  const [isSavingApp, setIsSavingApp] = useState(false);
  const [editAppError, setEditAppError] = useState('');
  const [editAppForm, setEditAppForm] = useState({
    Name: '',
    Description: '',
    RepositoryUrl: '',
    IsCustomerSpecific: false,
  });

  // Version modal state
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [editingVersion, setEditingVersion] = useState<AppVersion | null>(null);
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [isOpenAIAvailable, setIsOpenAIAvailable] = useState(false);
  const [isImprovingPatchNotes, setIsImprovingPatchNotes] = useState(false);
  const [versionForm, setVersionForm] = useState({
    VersionNumber: '',
    VersionName: '',
    IsCustomerSpecific: false,
    CustomerId: null as number | null,
    Status: t('lit.planning'),
    ReleaseDate: '',
    PatchNotes: '',
    TaskIds: [] as number[],
    Commits: [] as RemoteCommit[],
  });

  // Version detail panel
  const [selectedVersion, setSelectedVersion] = useState<AppVersion | null>(null);
  const [versionListSearch, setVersionListSearch] = useState('');
  const [versionDetailTab, setVersionDetailTab] = useState<string>('tasks');
  const [versionTasks, setVersionTasks] = useState<VersionTask[]>([]);
  const [versionCommits, setVersionCommits] = useState<RemoteCommit[]>([]);
  const [versionProductVersions, setVersionProductVersions] = useState<{
    Id: number;
    VersionNumber: string;
    VersionName: string | null;
    Status: string;
    ReleaseDate: string | null;
    ProductId: number;
    ProductName: string;
  }[]>([]);
  const [availableTasks, setAvailableTasks] = useState<AvailableTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [showCommitsPickerModal, setShowCommitsPickerModal] = useState(false);
  const [showTasksPickerModal, setShowTasksPickerModal] = useState(false);
  const [reassignPrompt, setReassignPrompt] = useState<{
    conflicts: AvailableTask[];
    selectedIds: Set<number>;
  } | null>(null);
  const [applicationVersionStatuses, setApplicationVersionStatuses] = useState<StatusValue[]>([]);
  const [syncTaskStatusOnVersionChange, setSyncTaskStatusOnVersionChange] = useState(false);
  const [originalVersionStatus, setOriginalVersionStatus] = useState<string | null>(null);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showTaskDetailModal, setShowTaskDetailModal] = useState(false);
  const [selectedTaskForModal, setSelectedTaskForModal] = useState<Task | null>(null);
  const [taskModalProject, setTaskModalProject] = useState<Project | null>(null);
  const [taskModalTasks, setTaskModalTasks] = useState<Task[]>([]);

  // Date range print modal
  const [showDateRangePrintModal, setShowDateRangePrintModal] = useState(false);
  const [printDateRange, setPrintDateRange] = useState({
    startDate: new Date(new Date().setFullYear(new Date().getFullYear() - 1)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  // Customer management modal
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [allCustomers, setAllCustomers] = useState<{ Id: number; Name: string; Email?: string }[]>([]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);
  const [isSavingCustomers, setIsSavingCustomers] = useState(false);

  // Confirm / alert modal
  const [dialog, setDialog] = useState<{
    type: 'confirm' | 'alert';
    title: string;
    message: string;
    onConfirm?: () => void;
    onCancel?: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
    confirmVariant?: 'primary' | 'danger';
  } | null>(null);

  const showAlert = (title: string, message: string) => {
    setDialog({ type: 'alert', title, message });
  };

  const selectedTasksForForm = useMemo(() => {
    const byId = new Map(availableTasks.map((task) => [task.Id, task]));
    for (const task of versionTasks) {
      const existing = byId.get(task.Id);
      byId.set(task.Id, {
        Id: task.Id,
        TaskName: task.TaskName,
        ProjectName: task.ProjectName || existing?.ProjectName || '',
        StatusName: task.StatusName ?? existing?.StatusName ?? null,
        TaskType: task.TaskType ?? existing?.TaskType ?? null,
        TaskTypeName: task.TaskTypeName ?? existing?.TaskTypeName ?? null,
        IssueKey: task.IssueKey ?? existing?.IssueKey,
        IssueUrl: task.IssueUrl ?? existing?.IssueUrl,
        JiraIssueKey: task.JiraIssueKey ?? existing?.JiraIssueKey,
        ExternalIssueId: task.ExternalIssueId ?? existing?.ExternalIssueId,
        TicketId: task.TicketId ?? existing?.TicketId,
        TicketNumber: task.TicketNumber ?? existing?.TicketNumber,
        GitHubIssueNumber: task.GitHubIssueNumber ?? existing?.GitHubIssueNumber,
        GiteaIssueNumber: task.GiteaIssueNumber ?? existing?.GiteaIssueNumber,
        JiraUrl: task.JiraUrl ?? existing?.JiraUrl,
        JiraProjectsUrl: task.JiraProjectsUrl ?? existing?.JiraProjectsUrl,
      });
    }
    return versionForm.TaskIds.map((id) => byId.get(id)).filter(
      (task): task is AvailableTask => Boolean(task)
    );
  }, [availableTasks, versionTasks, versionForm.TaskIds]);

  const filteredApplicationVersions = useMemo(() => {
    const versions = application?.Versions || [];
    return versions.filter((v) => versionRowMatchesSearch(v, versionListSearch));
  }, [application?.Versions, versionListSearch]);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (token && id) {
      loadApplication();
    }
  }, [token, id]);

  useEffect(() => {
    if (activeTab !== 'commits' || !token || !id) return;
    if (!branchesLoaded && !branchesLoading) {
      void loadCommitBranches();
      return;
    }
    if (branchesLoaded && !commitsLoaded && !commitsLoading) {
      void loadCommits(1, false, commitBranch || ALL_BRANCHES_VALUE);
    }
  }, [activeTab, token, id, branchesLoaded, branchesLoading, commitBranch, commitsLoaded, commitsLoading]);

  useEffect(() => {
    if (!application?.Id || !application.Name) return;
    recordRecentNavAccess(
      'applications',
      { id: application.Id, label: application.Name, href: `/applications/${application.Id}` },
      user?.id
    );
  }, [application?.Id, application?.Name, user?.id]);

  const commitGraphInputs = useMemo(
    () =>
      commits.map((c) => ({
        sha: c.sha,
        parents: Array.isArray(c.parents) ? c.parents : [],
      })),
    [commits]
  );

  const commitGraphRows = useMemo(
    () => layoutCommitGraph(commitGraphInputs),
    [commitGraphInputs]
  );

  const commitLaneHeadBranches = useMemo(
    () => decorateLaneHeadBranchNames(commits, commitGraphRows),
    [commits, commitGraphRows]
  );

  const loadApplication = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(t('lit.applicationNotFound'));
      const data = await res.json();
      const app = data.application;
      setApplication(app);
      if (app) {
        setEditAppForm({
          Name: app.Name || '',
          Description: app.Description || '',
          RepositoryUrl: app.RepositoryUrl || '',
          IsCustomerSpecific: !!app.IsCustomerSpecific,
        });
        setEditAppError('');
      }
      await loadAllCustomers(app?.OrganizationId);
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadApplication'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !application) return;
    if (!editAppForm.Name.trim()) {
      setEditAppError(t('lit.nameIsRequired'));
      return;
    }
    setIsSavingApp(true);
    setEditAppError('');
    try {
      await runAddonSaveLifecycle(
        'application',
        {
          created: false,
          application: { id: application.Id, name: editAppForm.Name.trim() },
        },
        async () => {
          const res = await fetch(`${getApiUrl()}/api/applications/${application.Id}`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              Name: editAppForm.Name.trim(),
              Description: editAppForm.Description.trim() || null,
              RepositoryUrl: editAppForm.RepositoryUrl.trim() || null,
              IsCustomerSpecific: editAppForm.IsCustomerSpecific,
              CustomerIds: application.Customers?.map((c) => c.Id) || [],
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || data.success === false) {
            throw new Error(data.message || t('lit.failedToSaveApplication'));
          }
        },
        () => ({ applicationId: application.Id })
      );
      await loadApplication();
    } catch (err: unknown) {
      setEditAppError(err instanceof Error ? err.message : t('lit.failedToSaveApplication'));
    } finally {
      setIsSavingApp(false);
    }
  };

  const loadCommitBranches = async () => {
    if (!token || !id) return;
    setBranchesLoading(true);
    setCommitsError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/${id}/branches`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || t('lit.failedToLoadBranches'));
      }
      const branches = (data.data?.branches || []) as RemoteBranch[];
      setCommitBranches(branches);
      setCommitBranch(ALL_BRANCHES_VALUE);
      setBranchesLoaded(true);
      setCommitsLoaded(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('lit.failedToLoadBranches');
      setCommitsError(message);
      setCommitBranches([]);
      setCommitBranch(ALL_BRANCHES_VALUE);
      setBranchesLoaded(true);
    } finally {
      setBranchesLoading(false);
    }
  };

  const loadCommits = async (page = 1, append = false, branchOverride?: string) => {
    if (!token || !id) return;
    const selected = (branchOverride ?? commitBranch).trim() || ALL_BRANCHES_VALUE;
    const allBranches = selected === ALL_BRANCHES_VALUE;
    setCommitsLoading(true);
    setCommitsError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: '30',
      });
      if (!allBranches) params.set('branch', selected);
      const res = await fetch(
        `${getApiUrl()}/api/applications/${id}/commits?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || t('lit.failedToLoadCommits'));
      }
      const next = (data.data?.commits || []) as RemoteCommit[];
      setCommits((prev) => {
        const combined = append ? [...prev] : [];
        const seen = new Set(combined.map((commit) => commit.sha).filter(Boolean));
        for (const commit of next) {
          if (commit.sha && seen.has(commit.sha)) continue;
          if (commit.sha) seen.add(commit.sha);
          combined.push(commit);
        }
        return combined.sort((a, b) => {
          const dateA = a.date ? Date.parse(a.date) : 0;
          const dateB = b.date ? Date.parse(b.date) : 0;
          if (dateA !== dateB) return dateB - dateA;
          return String(a.sha).localeCompare(String(b.sha));
        });
      });
      setCommitsProvider(data.data?.provider || null);
      setCommitsHasMore(Boolean(data.data?.hasMore));
      setCommitsPage(page);
      if (!allBranches && typeof data.data?.branch === 'string' && data.data.branch) {
        setCommitBranch(data.data.branch);
      }
      setCommitsLoaded(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('lit.failedToLoadCommits');
      setCommitsError(message);
      if (!append) {
        setCommits([]);
      }
      setCommitsLoaded(true);
    } finally {
      setCommitsLoading(false);
    }
  };

  const loadAllCustomers = async (organizationId?: number) => {
    try {
      const query = organizationId ? `?organizationId=${organizationId}` : '';
      const res = await fetch(`${getApiUrl()}/api/customers${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAllCustomers(data.data || data.customers || []);
      }
    } catch (err) {
      console.error('Failed to load customers:', err);
    }
  };

  const openCustomerModal = () => {
    const currentCustomers = application?.Customers?.map(c => c.Id) || [];
    setSelectedCustomerIds(currentCustomers);
    setShowCustomerModal(true);
  };

  const handleSaveCustomers = async () => {
    setIsSavingCustomers(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/${id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          Name: application?.Name,
          Description: application?.Description,
          RepositoryUrl: application?.RepositoryUrl,
          IsCustomerSpecific: !!application?.IsCustomerSpecific,
          CustomerIds: selectedCustomerIds,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToUpdateCustomers'));
      }

      setShowCustomerModal(false);
      await loadApplication();
    } catch (err: any) {
      setError(err.message || t('lit.failedToUpdateCustomers'));
    } finally {
      setIsSavingCustomers(false);
    }
  };

  const syncApplicationVersionInUrl = (versionId: number | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'versions');
    if (versionId && versionId > 0) params.set('versionId', String(versionId));
    else params.delete('versionId');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const loadVersionDetail = async (
    version: AppVersion,
    options?: { syncUrl?: boolean }
  ) => {
    setSelectedVersion(version);
    setVersionDetailTab('tasks');
    setShowPatchNotes(false);
    setIsLoadingTasks(true);
    setVersionProductVersions([]);
    if (options?.syncUrl !== false) {
      syncApplicationVersionInUrl(Number(version.Id));
    }
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/${id}/versions/${version.Id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const tasks = Array.isArray(data.version.Tasks) ? data.version.Tasks : [];
        setVersionTasks(tasks.map((task: VersionTask) => withResolvedIssueLinks(task)));
        const linkedCommits = (data.version.Commits || []).map((c: RemoteCommit) => ({
          sha: String(c.sha || ''),
          message: String(c.message || ''),
          author: String(c.author || ''),
          date: String(c.date || ''),
          url: String(c.url || ''),
        }));
        setVersionCommits(linkedCommits.filter((c: RemoteCommit) => c.sha));
        setVersionProductVersions(
          Array.isArray(data.version.ProductVersions) ? data.version.ProductVersions : []
        );
      }
    } finally {
      setIsLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (activeTab !== 'versions') {
      setSelectedVersion(null);
      setVersionTasks([]);
      setVersionCommits([]);
      setVersionProductVersions([]);
      return;
    }
    if (!token || !application?.Versions?.length) return;
    const versionId = parseVersionIdParam(searchParams.get('versionId'));
    if (!versionId) return;
    if (selectedVersion?.Id === versionId) return;
    const target = application.Versions.find((version) => Number(version.Id) === versionId);
    if (!target) return;
    void loadVersionDetail(target, { syncUrl: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token, application?.Versions, searchParams]);

  const loadAvailableTasks = async (excludeVersionId?: number) => {
    try {
      // Load tasks from projects associated with this application
      // Exclude tasks already in other versions (but allow tasks from the current version if editing)
      const excludeParam = excludeVersionId ? `?excludeVersion=${excludeVersionId}` : '';
      const res = await fetch(`${getApiUrl()}/api/applications/${id}/tasks${excludeParam}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const tasks = Array.isArray(data.tasks) ? data.tasks : [];
        setAvailableTasks(tasks.map((task: AvailableTask) => withResolvedIssueLinks(task)));
      } else {
        setAvailableTasks([]);
      }
    } catch {
      setAvailableTasks([]);
    }
  };

  const loadOpenAiAvailability = async () => {
    if (!token) {
      setIsOpenAIAvailable(false);
      return;
    }
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/ai/availability`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setIsOpenAIAvailable(false);
        return;
      }
      const data = await res.json();
      setIsOpenAIAvailable(Boolean(data?.configured));
    } catch {
      setIsOpenAIAvailable(false);
    }
  };

  const loadVersionStatusOptions = async () => {
    if (!token || !application?.OrganizationId) {
      setApplicationVersionStatuses([]);
      return;
    }
    try {
      const data = await statusValuesApi.getApplicationVersionStatuses(
        application.OrganizationId,
        token
      );
      setApplicationVersionStatuses(data.statuses || []);
    } catch {
      setApplicationVersionStatuses([]);
    }
  };

  const loadSyncTaskStatusSetting = async () => {
    if (!token) {
      setSyncTaskStatusOnVersionChange(false);
      return;
    }
    try {
      const res = await fetch(`${getApiUrl()}/api/system-settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setSyncTaskStatusOnVersionChange(false);
        return;
      }
      const data = await res.json();
      setSyncTaskStatusOnVersionChange(
        String(data?.settings?.syncTaskStatusOnVersionChange || '') === 'true'
      );
    } catch {
      setSyncTaskStatusOnVersionChange(false);
    }
  };

  const openCreateVersionModal = () => {
    setEditingVersion(null);
    setOriginalVersionStatus(null);
    setReassignPrompt(null);
    const defaultStatus =
      applicationVersionStatuses.find((s) => s.IsDefault)?.StatusName ||
      applicationVersionStatuses[0]?.StatusName ||
      'Planning';
    setVersionForm({
      VersionNumber: '',
      VersionName: '',
      IsCustomerSpecific: false,
      CustomerId: null,
      Status: defaultStatus,
      ReleaseDate: '',
      PatchNotes: '',
      TaskIds: [],
      Commits: [],
    });
    void loadAllCustomers(application?.OrganizationId);
    loadAvailableTasks();
    void loadOpenAiAvailability();
    void loadVersionStatusOptions();
    void loadSyncTaskStatusSetting();
    setShowVersionModal(true);
  };

  const openEditVersionModal = (v: AppVersion) => {
    setEditingVersion(v);
    setOriginalVersionStatus(v.Status);
    setReassignPrompt(null);
    void loadAllCustomers(application?.OrganizationId);
    // Pre-load current tasks and commits
    const currentTaskIds = versionTasks.map((task) => task.Id);
    setVersionForm({
      VersionNumber: v.VersionNumber,
      VersionName: v.VersionName || '',
      IsCustomerSpecific: !!v.IsCustomerSpecific,
      CustomerId: v.CustomerId ?? null,
      Status: v.Status,
      ReleaseDate: v.ReleaseDate ? v.ReleaseDate.split('T')[0] : '',
      PatchNotes: v.PatchNotes || '',
      TaskIds: currentTaskIds,
      Commits: versionCommits,
    });
    loadAvailableTasks(v.Id); // Pass version ID to exclude tasks from other versions
    void loadOpenAiAvailability();
    void loadVersionStatusOptions();
    void loadSyncTaskStatusSetting();
    setShowVersionModal(true);
  };

  const closeVersionModal = () => {
    setShowVersionModal(false);
    setShowCommitsPickerModal(false);
    setShowTasksPickerModal(false);
    setEditingVersion(null);
    setOriginalVersionStatus(null);
    setReassignPrompt(null);
    setError('');
  };

  const versionStatusOptions =
    applicationVersionStatuses.length > 0
      ? applicationVersionStatuses.map((s) => s.StatusName)
      : VERSION_STATUSES;

  const getCrossAppConflictsForSave = (taskIds: number[]): AvailableTask[] => {
    const alreadyOnVersion = new Set(
      editingVersion ? versionTasks.map((task) => Number(task.Id)) : []
    );
    const byId = new Map(selectedTasksForForm.map((task) => [task.Id, task]));
    for (const task of availableTasks) byId.set(task.Id, task);
    return taskIds
      .map((id) => byId.get(id))
      .filter((task): task is AvailableTask => Boolean(task))
      .filter(
        (task) =>
          Boolean(task.IsLinkedToOtherApplication) && !alreadyOnVersion.has(Number(task.Id))
      );
  };

  const persistVersion = async (
    updateTaskStatuses: boolean,
    overrides?: { taskIds?: number[]; reassignTaskIds?: number[] }
  ) => {
    setError('');
    setIsSavingVersion(true);
    const decisionMade = overrides !== undefined;
    const taskIds = overrides?.taskIds ?? versionForm.TaskIds;
    const reassignTaskIds = overrides?.reassignTaskIds ?? [];
    try {
      if (!versionForm.VersionNumber.trim()) throw new Error(t('lit.versionNumberIsRequired'));
      if (versionForm.IsCustomerSpecific && !versionForm.CustomerId) {
        throw new Error(t('lit.customerIsRequiredWhenVersionIsCustomerSpecific'));
      }

      // Prompt only before the first save attempt; after the dialog, keep all selected
      // tasks linked and only reassign ApplicationId/ReleaseVersionId for checked ones.
      if (!decisionMade) {
        const conflicts = getCrossAppConflictsForSave(taskIds);
        if (conflicts.length > 0) {
          setReassignPrompt({
            conflicts,
            selectedIds: new Set(conflicts.map((task) => task.Id)),
          });
          return;
        }
      }

      const url = editingVersion
        ? `${getApiUrl()}/api/applications/${id}/versions/${editingVersion.Id}`
        : `${getApiUrl()}/api/applications/${id}/versions`;

      const method = editingVersion ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          VersionNumber: versionForm.VersionNumber,
          VersionName: versionForm.VersionName || null,
          IsCustomerSpecific: versionForm.IsCustomerSpecific,
          CustomerId: versionForm.IsCustomerSpecific ? versionForm.CustomerId : null,
          Status: versionForm.Status,
          ReleaseDate: versionForm.ReleaseDate || null,
          PatchNotes: versionForm.PatchNotes || null,
          updateTaskStatuses,
        }),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.message || t('lit.failedToSaveVersion'));
      }

      const data = await res.json();
      const versionId = editingVersion ? editingVersion.Id : data.id;
      if (!editingVersion && versionId) {
        // So a later conflict retry updates this version instead of creating another.
        setEditingVersion({
          Id: Number(versionId),
          VersionNumber: versionForm.VersionNumber,
          VersionName: versionForm.VersionName || null,
          IsCustomerSpecific: versionForm.IsCustomerSpecific ? 1 : 0,
          CustomerId: versionForm.IsCustomerSpecific ? versionForm.CustomerId : null,
          Status: versionForm.Status,
          ReleaseDate: versionForm.ReleaseDate || null,
          PatchNotes: versionForm.PatchNotes || null,
        } as AppVersion);
      }

      const tasksRes = await fetch(`${getApiUrl()}/api/applications/${id}/versions/${versionId}/tasks`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          TaskIds: taskIds,
          reassignTaskIds,
        }),
      });
      if (!tasksRes.ok) {
        const d = await tasksRes.json().catch(() => ({}));
        if (tasksRes.status === 409 && Array.isArray(d.conflicts) && d.conflicts.length > 0) {
          const conflictIds = new Set(d.conflicts.map((c: { Id: number }) => Number(c.Id)));
          const fromForm = getCrossAppConflictsForSave(taskIds).filter((task) =>
            conflictIds.has(task.Id)
          );
          const fallback = d.conflicts.map((c: {
            Id: number;
            TaskName: string;
            LinkedApplicationName?: string | null;
            LinkedVersionNumber?: string | null;
          }) => ({
            Id: Number(c.Id),
            TaskName: String(c.TaskName || ''),
            ProjectName: '',
            StatusName: null,
            LinkedApplicationName: c.LinkedApplicationName ?? null,
            LinkedVersionNumber: c.LinkedVersionNumber ?? null,
            IsLinkedToOtherApplication: 1,
          }));
          setReassignPrompt({
            conflicts: fromForm.length > 0 ? fromForm : fallback,
            selectedIds: new Set(
              (fromForm.length > 0 ? fromForm : fallback).map((task: AvailableTask) => task.Id)
            ),
          });
          setVersionForm((prev) => ({ ...prev, TaskIds: taskIds }));
          return;
        }
        throw new Error(d.message || t('lit.failedToSaveVersion'));
      }

      await fetch(`${getApiUrl()}/api/applications/${id}/versions/${versionId}/commits`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Commits: versionForm.Commits.map((c) => ({
            sha: c.sha,
            message: c.message,
            author: c.author,
            date: c.date,
            url: c.url,
          })),
        }),
      });

      setReassignPrompt(null);
      closeVersionModal();
      await loadApplication();
      if (editingVersion && selectedVersion?.Id === editingVersion.Id) {
        const updated = { ...editingVersion, ...versionForm, TaskIds: taskIds, Id: editingVersion.Id };
        setSelectedVersion(updated as AppVersion);
        void loadVersionDetail(updated as AppVersion);
      } else if (versionId) {
        const refreshed = await fetch(`${getApiUrl()}/api/applications/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (refreshed.ok) {
          const appData = await refreshed.json();
          const target = (appData.application?.Versions || []).find(
            (v: AppVersion) => Number(v.Id) === Number(versionId)
          );
          if (target) void loadVersionDetail(target);
        }
      }
    } catch (err: any) {
      setError(err.message || t('lit.failedToSaveVersion'));
    } finally {
      setIsSavingVersion(false);
    }
  };

  const askStatusSyncThenPersist = (
    taskIds: number[],
    reassignTaskIds: number[]
  ) => {
    const statusChanged =
      !editingVersion ||
      (originalVersionStatus != null && originalVersionStatus !== versionForm.Status);
    const mappedStatus = applicationVersionStatuses.find(
      (s) => s.StatusName === versionForm.Status && s.TaskStatusId != null
    );
    const hasLinkedTasks = taskIds.length > 0;
    const shouldAskStatusSync =
      syncTaskStatusOnVersionChange && statusChanged && Boolean(mappedStatus) && hasLinkedTasks;

    if (shouldAskStatusSync) {
      setDialog({
        type: 'confirm',
        title: t('lit.updateLinkedTaskStatuses') || 'Update linked task statuses?',
        message:
          t('lit.updateLinkedTaskStatusesHelp') ||
          'Update linked tasks to the task status mapped for this version status?',
        confirmLabel: t('lit.yesUpdateTaskStatuses') || 'Yes, update statuses',
        cancelLabel: t('lit.noKeepTaskStatuses') || 'No, keep task statuses',
        confirmVariant: 'primary',
        onConfirm: () => void persistVersion(true, { taskIds, reassignTaskIds }),
        onCancel: () => void persistVersion(false, { taskIds, reassignTaskIds }),
      });
      return;
    }

    void persistVersion(false, { taskIds, reassignTaskIds });
  };

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();

    const conflicts = getCrossAppConflictsForSave(versionForm.TaskIds);
    if (conflicts.length > 0) {
      setReassignPrompt({
        conflicts,
        selectedIds: new Set(conflicts.map((task) => task.Id)),
      });
      return;
    }

    askStatusSyncThenPersist(versionForm.TaskIds, []);
  };

  const confirmReassignOnSave = () => {
    if (!reassignPrompt) return;
    const conflictIds = new Set(reassignPrompt.conflicts.map((task) => task.Id));
    const reassignTaskIds = Array.from(reassignPrompt.selectedIds).filter((id) =>
      conflictIds.has(id)
    );
    // Keep every selected task on this version (changelog link). Checkbox only claims
    // ApplicationId / ReleaseVersionId for the checked subset.
    const taskIds = Array.from(
      new Set(
        [...versionForm.TaskIds, ...reassignPrompt.conflicts.map((task) => task.Id)].filter(
          (id) => Number.isFinite(id) && id > 0
        )
      )
    );
    setVersionForm((prev) => ({ ...prev, TaskIds: taskIds }));
    setReassignPrompt(null);
    askStatusSyncThenPersist(taskIds, reassignTaskIds);
  };

  const handleDeleteVersion = (v: AppVersion) => {
    setDialog({
      type: 'confirm',
      title: t('lit.deleteVersion2'),
      message: `Are you sure you want to delete version "${v.VersionNumber}"? This cannot be undone.`,
      onConfirm: () => void (async () => {
        await fetch(`${getApiUrl()}/api/applications/${id}/versions/${v.Id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (selectedVersion?.Id === v.Id) setSelectedVersion(null);
        loadApplication();
      })(),
    });
  };


  const handleDownloadVersionPDF = (version: AppVersion) => {
    const url = `${getApiUrl()}/api/applications/${id}/versions/${version.Id}/pdf`;
    const filename = `${application!.Name.replace(/[^a-z0-9]/gi, '_')}-v${version.VersionNumber}-release-notes.pdf`;
    
    // Fetch with authorization and trigger download
    fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    })
      .then(response => {
        if (!response.ok) throw new Error(t('lit.failedToDownloadPdf'));
        return response.blob();
      })
      .then(blob => {
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
      })
      .catch(error => {
        console.error('Error downloading PDF:', error);
        showAlert(t('lit.downloadFailed'), t('lit.failedToDownloadPdfPleaseTryAgain'));
      });
  };

  const handleDownloadDateRangePDF = () => {
    if (!application) return;

    const start = new Date(printDateRange.startDate);
    const end = new Date(printDateRange.endDate);

    const versionsInRange = application.Versions.filter(v => {
      if (!v.ReleaseDate) return false;
      const releaseDate = new Date(v.ReleaseDate);
      return releaseDate >= start && releaseDate <= end && v.Status === 'Released';
    });

    if (versionsInRange.length === 0) {
      showAlert(t('lit.noVersions'), t('lit.noReleasedVersionsFoundInTheSelectedDateRange'));
      return;
    }

    const url = `${getApiUrl()}/api/applications/${id}/pdf?startDate=${printDateRange.startDate}&endDate=${printDateRange.endDate}`;
    const filename = `${application.Name.replace(/[^a-z0-9]/gi, '_')}-release-notes-${printDateRange.startDate}-to-${printDateRange.endDate}.pdf`;
    
    fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    })
      .then(response => {
        if (!response.ok) throw new Error(t('lit.failedToDownloadPdf'));
        return response.blob();
      })
      .then(blob => {
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
        setShowDateRangePrintModal(false);
      })
      .catch(error => {
        console.error('Error downloading PDF:', error);
        showAlert(t('lit.downloadFailed'), t('lit.failedToDownloadPdfPleaseTryAgain'));
      });
  };

  const handleOpenTaskDetail = async (versionTask: VersionTask) => {
    if (!token || !versionTask?.ProjectId) return;

    try {
      const [projectRes, tasksRes] = await Promise.all([
        projectsApi.getById(Number(versionTask.ProjectId), token),
        tasksApi.getByProject(Number(versionTask.ProjectId), token),
      ]);

      const fullTask = (tasksRes.tasks || []).find((task) => Number(task.Id) === Number(versionTask.Id));
      if (!fullTask) {
        setError(t('lit.taskNotFoundInProjectContext'));
        return;
      }

      setTaskModalProject(projectRes.project);
      setTaskModalTasks(tasksRes.tasks || []);
      setSelectedTaskForModal(fullTask);
      setShowTaskDetailModal(true);
    } catch (err: any) {
      setError(err?.message || t('lit.failedToOpenTaskDetails'));
    }
  };

  const handleOpenTaskById = async (taskId: number) => {
    if (!token || !Number.isFinite(taskId) || taskId <= 0) return;

    try {
      const { task: summary } = await tasksApi.getById(taskId, token);
      const projectId = Number(summary.ProjectId);
      if (!Number.isFinite(projectId) || projectId <= 0) {
        setError(t('lit.taskProjectCouldNotBeResolved'));
        return;
      }

      const [projectRes, tasksRes] = await Promise.all([
        projectsApi.getById(projectId, token),
        tasksApi.getByProject(projectId, token),
      ]);

      const fullTask = (tasksRes.tasks || []).find((task) => Number(task.Id) === Number(taskId));
      if (!fullTask) {
        setError(t('lit.taskNotFoundInProjectContext'));
        return;
      }

      setTaskModalProject(projectRes.project);
      setTaskModalTasks(tasksRes.tasks || []);
      setSelectedTaskForModal(fullTask);
      setShowTaskDetailModal(true);
    } catch (err: any) {
      setError(err?.message || t('lit.failedToOpenTaskDetails'));
    }
  };

  const removeVersionTask = (taskId: number) => {
    setVersionForm((prev) => ({
      ...prev,
      TaskIds: prev.TaskIds.filter((id) => id !== taskId),
    }));
  };

  const removeVersionCommit = (sha: string) => {
    setVersionForm((prev) => ({
      ...prev,
      Commits: prev.Commits.filter((c) => c.sha.toLowerCase() !== sha.toLowerCase()),
    }));
  };

  const buildGeneratedPatchNotes = (): string => {
    const byId = new Map(availableTasks.map((task) => [task.Id, task]));
    for (const task of versionTasks) {
      const existing = byId.get(task.Id);
      byId.set(task.Id, {
        Id: task.Id,
        TaskName: task.TaskName,
        ProjectName: task.ProjectName || existing?.ProjectName || '',
        StatusName: task.StatusName ?? existing?.StatusName ?? null,
        TaskType: task.TaskType ?? existing?.TaskType ?? null,
        TaskTypeName: task.TaskTypeName ?? existing?.TaskTypeName ?? null,
        IssueKey: task.IssueKey ?? existing?.IssueKey,
        IssueUrl: task.IssueUrl ?? existing?.IssueUrl,
        JiraIssueKey: task.JiraIssueKey ?? existing?.JiraIssueKey,
        ExternalIssueId: task.ExternalIssueId ?? existing?.ExternalIssueId,
        TicketId: task.TicketId ?? existing?.TicketId,
        TicketNumber: task.TicketNumber ?? existing?.TicketNumber,
        GitHubIssueNumber: task.GitHubIssueNumber ?? existing?.GitHubIssueNumber,
        GiteaIssueNumber: task.GiteaIssueNumber ?? existing?.GiteaIssueNumber,
        JiraUrl: task.JiraUrl ?? existing?.JiraUrl,
        JiraProjectsUrl: task.JiraProjectsUrl ?? existing?.JiraProjectsUrl,
      });
    }
    const selectedTasks = versionForm.TaskIds.map((id) => byId.get(id)).filter(
      (task): task is AvailableTask => Boolean(task)
    );
    return buildPatchNotesFromTasksAndCommits({
      tasks: selectedTasks.map((task) => {
        const resolved = withResolvedIssueLinks(task);
        return {
          Id: resolved.Id,
          TaskName: resolved.TaskName,
          ProjectName: resolved.ProjectName,
          TaskTypeName: resolved.TaskTypeName,
          issueKey: resolved.IssueKey,
          issueUrl: resolved.IssueUrl,
          JiraIssueKey: resolved.JiraIssueKey,
          ExternalIssueId: resolved.ExternalIssueId,
          TicketId: resolved.TicketId,
          TicketNumber: resolved.TicketNumber,
          JiraUrl: resolved.JiraUrl,
          JiraProjectsUrl: resolved.JiraProjectsUrl,
          GitHubIssueNumber: resolved.GitHubIssueNumber,
          GiteaIssueNumber: resolved.GiteaIssueNumber,
        };
      }),
      commits: versionForm.Commits.map((c) => ({ sha: c.sha, message: c.message })),
      generalProjectLabel: t('lit.general'),
      untypedLabel: t('lit.other'),
      groupByTaskType: true,
    });
  };

  const applyGeneratedPatchNotes = (generated: string) => {
    setVersionForm((prev) => ({
      ...prev,
      PatchNotes: generated,
    }));
  };

  const askImproveSplitAfterGenerate = (generated: string) => {
    setDialog({
      type: 'confirm',
      title: t('lit.improveWithAi') || 'Improve with AI',
      message:
        t('lit.improvePatchNotesSplitHelp') ||
        'Split the patch notes into Added, Changed, and Fixed sections? Choose Yes to group by change type, or No to improve without that structure.',
      confirmLabel: t('lit.yesSplit') || 'Yes, split',
      cancelLabel: t('lit.noKeepFlat') || 'No, keep flat',
      confirmVariant: 'primary',
      onConfirm: () => void runImprovePatchNotesWithAI(true, generated),
      onCancel: () => void runImprovePatchNotesWithAI(false, generated),
    });
  };

  const handleGeneratePatchNotes = () => {
    if (versionForm.TaskIds.length === 0 && versionForm.Commits.length === 0) return;

    if (isOpenAIAvailable) {
      setDialog({
        type: 'confirm',
        title: t('lit.generatePatchNotesWithAi') || 'Generate with AI?',
        message:
          t('lit.generatePatchNotesWithAiHelp') ||
          'AI is configured. Generate from tasks & commits and refine the notes with AI?',
        confirmLabel: t('lit.yesUseAi') || 'Yes, use AI',
        cancelLabel: t('lit.noGenerateOnly') || 'No, generate only',
        confirmVariant: 'primary',
        onConfirm: () => {
          const generated = buildGeneratedPatchNotes();
          applyGeneratedPatchNotes(generated);
          askImproveSplitAfterGenerate(generated);
        },
        onCancel: () => {
          applyGeneratedPatchNotes(buildGeneratedPatchNotes());
        },
      });
      return;
    }

    applyGeneratedPatchNotes(buildGeneratedPatchNotes());
  };

  const runImprovePatchNotesWithAI = async (
    splitByChangeType: boolean,
    patchNotesOverride?: string
  ) => {
    if (!token || !isOpenAIAvailable || isImprovingPatchNotes) return;

    setIsImprovingPatchNotes(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/applications/${id}/versions/improve-patch-notes`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          patchNotes: patchNotesOverride ?? versionForm.PatchNotes ?? '',
          taskIds: versionForm.TaskIds,
          commits: versionForm.Commits.map((c) => ({ sha: c.sha, message: c.message })),
          splitByChangeType,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || t('lit.failedToImprovePatchNotesWithAi'));
      }

      const data = await res.json();
      const improvedPatchNotes = String(data?.patchNotes || '').trim();
      if (!improvedPatchNotes) {
        throw new Error(t('lit.aiReturnedEmptyPatchNotes'));
      }

      setVersionForm((prev) => ({
        ...prev,
        PatchNotes: improvedPatchNotes,
      }));
    } catch (err: any) {
      setError(err.message || t('lit.failedToImprovePatchNotesWithAi'));
    } finally {
      setIsImprovingPatchNotes(false);
    }
  };

  const handleImprovePatchNotesWithAI = () => {
    if (!token || !isOpenAIAvailable || isImprovingPatchNotes) return;

    setDialog({
      type: 'confirm',
      title: t('lit.improveWithAi') || 'Improve with AI',
      message:
        t('lit.improvePatchNotesSplitHelp') ||
        'Split the patch notes into Added, Changed, and Fixed sections? Choose Yes to group by change type, or No to improve without that structure.',
      confirmLabel: t('lit.yesSplit') || 'Yes, split',
      cancelLabel: t('lit.noKeepFlat') || 'No, keep flat',
      confirmVariant: 'primary',
      onConfirm: () => void runImprovePatchNotesWithAI(true),
      onCancel: () => void runImprovePatchNotesWithAI(false),
    });
  };

  const nativeVersionDetailTabs = useMemo(
    () => [
      { id: 'tasks', label: `${t('lit.tasks')} (${versionTasks.length})` },
      { id: 'commits', label: `${t('lit.commits')} (${versionCommits.length})` },
      { id: 'versions', label: `${t('lit.productVersions')} (${versionProductVersions.length})` },
    ],
    [t, versionTasks.length, versionCommits.length, versionProductVersions.length]
  );
  const {
    tabs: versionDetailPageTabs,
    isAddonSubTab: isVersionDetailAddonSubTab,
    region: versionDetailAddonRegion,
  } = useNestedAddonPageTabs({
    target: 'application.detail',
    parentTabId: 'versions',
    nativeTabs: nativeVersionDetailTabs,
    context: addonApplicationContext,
    activeId: versionDetailTab,
  });

  if (authLoading || isLoading) {
    return <PageLoadingSkeleton />;
  }

  if (!user || !application) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 py-8 text-center text-gray-600 dark:text-gray-400">
          {error || t('lit.applicationNotFound2')}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <PageStickyChrome>
        <div className="mb-3">
          <Link
            href="/applications"
            className="mb-3 inline-flex items-center gap-1 text-sm text-[var(--pm-muted)] hover:text-[var(--pm-accent)] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            {t('nav.applications')}
          </Link>

          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {application.ImagePath ? (
                <img
                  src={application.ImagePath}
                  alt=""
                  className="h-14 w-14 rounded-xl object-cover border border-gray-200 dark:border-gray-600 shrink-0 bg-white"
                />
              ) : (
                <span className="shrink-0 text-[var(--pm-muted)] opacity-80">
                  <NavModuleIcon href="/applications" size={40} />
                </span>
              )}
              <div className="min-w-0">
                <h1 className="text-xl font-semibold text-[var(--pm-text)] truncate">{application.Name}</h1>
                <p className="text-sm text-[var(--pm-muted)]">{application.OrganizationName}</p>
              </div>
            </div>
            {application.RepositoryUrl && (
              <a
                href={application.RepositoryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3 py-2 border border-[var(--pm-border)] rounded-lg text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface)] transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                {t('lit.repository')}
              </a>
            )}
          </div>
        </div>

        <PageTabs
          tabs={mergePageTabs(
            [
              { id: 'overview', label: t('lit.overview') },
              {
                id: 'versions',
                label: `${t('lit.versions')} (${application.Versions?.length ?? 0})`,
              },
              { id: 'commits', label: t('lit.commits') },
              { id: 'agent-docs', label: t('lit.mcpAgentDocsTab') },
              ...(permissions?.canManageApplications
                ? [{ id: 'settings', label: t('pages.organizations.settings') }]
                : []),
            ],
            addonTabs
          )}
          activeId={activeTab}
          onChange={(id) => setActiveTab(id)}
        />
      </PageStickyChrome>
      <AddonPageChrome
        target="application.detail"
        context={addonApplicationContext}
        className="mb-2"
        formFields={bridgeStateFields(
          () => editAppForm,
          setEditAppForm,
          [
            { name: 'name', key: 'Name', cast: (v) => String(v ?? '') },
            { name: 'description', key: 'Description', cast: (v) => String(v ?? '') },
          ]
        )}
        canWriteField={() => !!permissions?.canManageApplications}
      />

      <main ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto pt-3">
        <AddonTabBodyHosts
          target="application.detail"
          activeTabId={activeTab}
          context={addonApplicationContext}
        />
        {/* ── OVERVIEW TAB ──────────────────────────────────────────────── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: description + projects */}
            <div className="lg:col-span-2 space-y-6">
              {application.Description && (
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                  <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                    {t('common.description')}
                  </h2>
                  <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{application.Description}</p>
                </div>
              )}

              <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
                  Associated Projects ({application.Projects?.length ?? 0})
                </h2>
                {(application.Projects?.length ?? 0) === 0 ? (
                  <p className="text-gray-500 dark:text-gray-400 text-sm">{t('lit.noProjectsAssociatedYet')}</p>
                ) : (
                  <div className="space-y-2">
                    {application.Projects.map((p) => (
                      <div
                        key={p.Id}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                        onClick={() => router.push(`/projects/${p.Id}`)}
                      >
                        <span className="font-medium text-gray-900 dark:text-white">{p.ProjectName}</span>
                        {p.StatusName && (
                          <span
                            className="text-xs px-2 py-0.5 rounded-full font-medium"
                            style={pillStyle(p.StatusColor, { alpha: '33' })}
                          >
                            {p.StatusName}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
                  {t('lit.associatedProducts')} ({application.Products?.length ?? 0})
                </h2>
                {(application.Products?.length ?? 0) === 0 ? (
                  <p className="text-gray-500 dark:text-gray-400 text-sm">
                    {t('lit.noProductsAssociatedYet')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(application.Products || []).map((product) => (
                      <div
                        key={product.Id}
                        className="flex items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                        onClick={() => router.push(`/products/${product.Id}`)}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 dark:text-white truncate">
                            {product.Name}
                          </p>
                          {product.Description ? (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">
                              {product.Description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: customers + quick stats */}
            <div className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Customers ({application.Customers?.length ?? 0})
                  </h2>
                  {permissions?.canManageApplications && (
                    <button
                      onClick={openCustomerModal}
                      className="text-xs px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                      title={t('lit.manageAssociatedCustomers')}
                      aria-label={t('lit.manageAssociatedCustomers')}
                    >
                      ⚙️
                    </button>
                  )}
                </div>
                {(application.Customers?.length ?? 0) === 0 ? (
                  <p className="text-gray-500 dark:text-gray-400 text-sm">{t('lit.noCustomersLinked')}</p>
                ) : (
                  <div className="space-y-2">
                    {application.Customers.map((c) => (
                      <div
                        key={c.Id}
                        className="flex items-center gap-2 p-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer transition-colors"
                        onClick={() => router.push(`/customers/${c.Id}`)}
                      >
                        <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-semibold text-sm shrink-0">
                          {c.Name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">{c.Name}</p>
                          {c.Email && <p className="text-xs text-gray-500 dark:text-gray-400">{c.Email}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
                  {t('lit.quickStats')}
                </h2>
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 dark:text-gray-400">{t('lit.totalVersions')}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{application.Versions?.length ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 dark:text-gray-400">{t('lit.released')}</span>
                    <span className="font-semibold text-green-600 dark:text-green-400">
                      {application.Versions?.filter(v => v.Status === 'Released').length ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 dark:text-gray-400">{t('lit.inDevelopment')}</span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {application.Versions?.filter(v => v.Status === 'In Development').length ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 dark:text-gray-400">{t('nav.projects')}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{application.Projects?.length ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── VERSIONS TAB ──────────────────────────────────────────────── */}
        {activeTab === 'versions' && (
          <div className="flex flex-col md:flex-row gap-4 md:gap-6">
            {/* Version list */}
            <div className="w-full md:w-72 shrink-0">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold text-gray-900 dark:text-white">{t('lit.versions')}</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowDateRangePrintModal(true)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm transition-colors"
                    title={t('lit.downloadReleaseNotesByDateRangeAsPdf')}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                    </svg>
                    📥 PDF
                  </button>
                  {permissions?.canManageReleases && (
                    <button
                      onClick={openCreateVersionModal}
                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      {t('common.new')}
                    </button>
                  )}
                </div>
              </div>

              {(application.Versions?.length ?? 0) === 0 ? (
                <div className="text-center py-8 bg-white dark:bg-gray-800 rounded-lg shadow text-sm text-gray-500 dark:text-gray-400">
                  {t('lit.noVersionsYet')}
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={versionListSearch}
                    onChange={(e) => setVersionListSearch(e.target.value)}
                    placeholder={t('lit.searchVersions')}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  {filteredApplicationVersions.length === 0 ? (
                    <div className="text-center py-6 bg-white dark:bg-gray-800 rounded-lg shadow text-sm text-gray-500 dark:text-gray-400">
                      {t('lit.noResultsFound')}
                    </div>
                  ) : (
                    filteredApplicationVersions.map((v) => (
                      <div
                        key={v.Id}
                        onClick={() => loadVersionDetail(v)}
                        className={`p-3 rounded-lg border cursor-pointer transition-all ${
                          selectedVersion?.Id === v.Id
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-blue-300 dark:hover:border-blue-600'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 dark:text-white text-sm">{v.VersionNumber}</p>
                            {v.VersionName && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{v.VersionName}</p>
                            )}
                          </div>
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap ${STATUS_COLORS[v.Status] ?? STATUS_COLORS.Planning}`}>
                            {v.Status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                          {v.TaskCount} task{v.TaskCount !== 1 ? 's' : ''}
                          {v.ReleaseDate && ` · ${new Date(v.ReleaseDate).toLocaleDateString()}`}
                        </p>
                        {Boolean(v.IsCustomerSpecific) && (
                          <p className="text-xs text-violet-600 dark:text-violet-400 mt-1">
                            Customer-specific{v.CustomerName ? ` · ${v.CustomerName}` : ''}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Version detail panel */}
            <div className="flex-1">
              {!selectedVersion ? (
                <div className="flex items-center justify-center h-64 bg-white dark:bg-gray-800 rounded-lg shadow text-gray-500 dark:text-gray-400">
                  {t('lit.selectAVersionToViewDetails')}
                </div>
              ) : (
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
                  {/* Version header */}
                  <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-3">
                          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                            {selectedVersion.VersionNumber}
                          </h2>
                          <span className={`text-sm px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[selectedVersion.Status] ?? STATUS_COLORS.Planning}`}>
                            {selectedVersion.Status}
                          </span>
                        </div>
                        {selectedVersion.VersionName && (
                          <p className="text-gray-500 dark:text-gray-400 text-sm mt-0.5">{selectedVersion.VersionName}</p>
                        )}
                        {Boolean(selectedVersion.IsCustomerSpecific) && (
                          <p className="text-sm text-violet-600 dark:text-violet-400 mt-1">
                            Customer-specific{selectedVersion.CustomerName ? ` · ${selectedVersion.CustomerName}` : ''}
                          </p>
                        )}
                        {selectedVersion.ReleaseDate && (
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Released: {new Date(selectedVersion.ReleaseDate).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedVersion.Status === 'Released' && (
                          <>
                            <button
                              onClick={() => handleDownloadVersionPDF(selectedVersion)}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-blue-500 text-blue-600 dark:text-blue-400 rounded-lg text-sm hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                              title={t('lit.downloadThisVersionsNotesAsPdf')}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                              </svg>
                              📥 Download PDF
                            </button>
                            <button
                              onClick={() => setShowPatchNotes(!showPatchNotes)}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-green-500 text-green-600 dark:text-green-400 rounded-lg text-sm hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                            >
                              📋 Patch Notes
                            </button>
                          </>
                        )}
                        {permissions?.canManageReleases && (
                          <>
                            <button
                              onClick={() => {
                                openEditVersionModal(selectedVersion);
                              }}
                              title={t('lit.editVersion')}
                              aria-label={t('lit.editVersion')}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
                            <button
                              onClick={() => handleDeleteVersion(selectedVersion)}
                              title={t('lit.deleteVersion')}
                              aria-label={t('lit.deleteVersion')}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 rounded-lg text-sm hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Patch notes panel */}
                    {showPatchNotes && selectedVersion.PatchNotes && (
                      <div className="mt-4 p-4 bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800 rounded-lg">
                        <h3 className="font-semibold text-green-800 dark:text-green-300 mb-2">📋 Patch Notes</h3>
                        <div
                          className="prose prose-sm dark:prose-invert max-w-none text-gray-700 dark:text-gray-300"
                          dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(selectedVersion.PatchNotes) }}
                        />
                      </div>
                    )}
                    {showPatchNotes && !selectedVersion.PatchNotes && (
                      <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-700/30 border border-gray-200 dark:border-gray-600 rounded-lg text-sm text-gray-500 dark:text-gray-400">
                        {t('lit.noPatchNotesWrittenForThisVersionYet')}
                      </div>
                    )}
                  </div>

                  <div className="px-6 pt-4">
                    <PageTabs
                      tabs={versionDetailPageTabs}
                      activeId={versionDetailTab}
                      onChange={(id) => setVersionDetailTab(id)}
                    />
                  </div>

                  {isVersionDetailAddonSubTab ? (
                    <div className="p-6">
                      <NestedAddonTabBody
                        target="application.detail"
                        region={versionDetailAddonRegion}
                        activeTabId={versionDetailTab}
                        context={addonApplicationContext}
                      />
                    </div>
                  ) : (
                  <>
                  {versionDetailTab === 'tasks' && (
                  <div className="p-6">
                    {isLoadingTasks ? (
                      <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-sm py-4">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        {t('lit.loadingTasks')}
                      </div>
                    ) : versionTasks.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.noTasksAssignedToThisVersionYet')}</p>
                    ) : (
                      <div className="space-y-2">
                        {versionTasks.map((task) => {
                          const otherAppPrimary = Boolean(task.IsLinkedToOtherApplication);
                          const primaryLabel = [
                            task.LinkedApplicationName,
                            task.LinkedVersionNumber ? `v${task.LinkedVersionNumber}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                          <div
                            key={task.Id}
                            className={`flex items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors ${
                              otherAppPrimary ? 'ring-1 ring-amber-300/80 dark:ring-amber-700/60' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenTaskDetail(task)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="font-medium text-gray-900 dark:text-white text-sm">{task.TaskName}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                {task.IssueKey ? (
                                  task.IssueUrl ? (
                                    <a
                                      href={task.IssueUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                    >
                                      {task.IssueKey}
                                    </a>
                                  ) : (
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                      {task.IssueKey}
                                    </span>
                                  )
                                ) : null}
                                {task.ProjectName && (
                                  <span className="text-xs text-gray-500 dark:text-gray-400">{task.ProjectName}</span>
                                )}
                                {primaryLabel ? (
                                  <span
                                    className={
                                      otherAppPrimary
                                        ? 'text-xs text-amber-700 dark:text-amber-300'
                                        : 'text-xs text-gray-500 dark:text-gray-400'
                                    }
                                  >
                                    {primaryLabel}
                                  </span>
                                ) : null}
                                {task.AssigneeFN && (
                                  <span className="text-xs text-gray-500 dark:text-gray-400">
                                    · {task.AssigneeFN} {task.AssigneeLN}
                                  </span>
                                )}
                              </div>
                            </button>
                            <div className="flex items-center gap-2 ml-3 shrink-0">
                              {task.StatusName && (
                                <span
                                  className="text-xs px-2 py-0.5 rounded-full"
                                  style={pillStyle(task.StatusColor || '#374151', { alpha: '33' })}
                                >
                                  {task.StatusName}
                                </span>
                              )}
                              {task.PriorityName && (
                                <span
                                  className="text-xs px-2 py-0.5 rounded-full"
                                  style={pillStyle(task.PriorityColor || '#374151', { alpha: '33' })}
                                >
                                  {task.PriorityName}
                                </span>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  )}

                  {versionDetailTab === 'commits' && (
                  <div className="p-6">
                    {isLoadingTasks ? (
                      <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-sm py-4">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        {t('lit.loading')}
                      </div>
                    ) : versionCommits.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t('lit.noCommitsLinkedToThisVersionYet')}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {versionCommits.map((commit) => (
                          <div
                            key={commit.sha}
                            className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                          >
                            {commit.url ? (
                              <a
                                href={commit.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-xs text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
                              >
                                {commit.sha.slice(0, 7)}
                              </a>
                            ) : (
                              <span className="font-mono text-xs text-gray-500 dark:text-gray-400 shrink-0 mt-0.5">
                                {commit.sha.slice(0, 7)}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <CommitMessage
                                message={commit.message}
                                token={token || undefined}
                                onTaskClick={(taskId) => void handleOpenTaskById(taskId)}
                              />
                              {(commit.author || commit.date) && (
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                  {[commit.author, commit.date ? new Date(commit.date).toLocaleString() : '']
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  )}

                  {versionDetailTab === 'versions' && (
                  <div className="p-6">
                    {isLoadingTasks ? (
                      <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-sm py-4">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        {t('lit.loading')}
                      </div>
                    ) : versionProductVersions.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t('lit.noProductVersionsLinkedToThisAppVersion')}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {versionProductVersions.map((pv) => (
                          <button
                            key={`${pv.ProductId}-${pv.Id}`}
                            type="button"
                            className="w-full flex items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors text-left"
                            onClick={() => router.push(productVersionHref(pv.ProductId, pv.Id))}
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-gray-900 dark:text-white truncate">
                                {pv.ProductName} · v{pv.VersionNumber}
                                {pv.VersionName ? ` — ${pv.VersionName}` : ''}
                              </p>
                              {pv.ReleaseDate ? (
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                  {new Date(pv.ReleaseDate).toLocaleDateString()}
                                </p>
                              ) : null}
                            </div>
                            <span className="text-xs px-2 py-0.5 rounded-full font-medium shrink-0 bg-gray-200 text-gray-700 dark:bg-gray-600 dark:text-gray-200">
                              {pv.Status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                  </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── COMMITS TAB ───────────────────────────────────────────────── */}
        {activeTab === 'commits' && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-semibold text-gray-900 dark:text-white">{t('lit.commitHistory')}</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {commitBranch === ALL_BRANCHES_VALUE
                    ? 'Graph of all branches, with merge sources labelled'
                    : t('lit.branchScopedHistoryWithMergeGraph')}
                  {commitsProvider ? ` (${commitsProvider})` : ''}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[12rem] w-56">
                  <SearchableSelect
                    value={commitBranch || ALL_BRANCHES_VALUE}
                    onChange={(value) => {
                      setCommitBranch(value || ALL_BRANCHES_VALUE);
                      setCommits([]);
                      setCommitsLoaded(false);
                      setCommitsPage(1);
                    }}
                    options={[
                      { value: ALL_BRANCHES_VALUE, label: t('lit.allBranches') },
                      ...commitBranches.map((b) => ({
                        value: b.name,
                        label: b.isDefault ? `${b.name} (default)` : b.name,
                      })),
                    ]}
                    placeholder={branchesLoading ? 'Loading branches…' : t('lit.allBranches')}
                    emptyText={t('lit.allBranches')}
                    disabled={branchesLoading || !application.RepositoryUrl}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBranchesLoaded(false);
                    setCommitsLoaded(false);
                    void loadCommitBranches();
                  }}
                  disabled={commitsLoading || branchesLoading || !application.RepositoryUrl}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg text-sm transition-colors"
                >
                  {commitsLoading || branchesLoading ? 'Loading…' : t('lit.refresh')}
                </button>
              </div>
            </div>

            {!application.RepositoryUrl ? (
              <p className="text-gray-500 dark:text-gray-400 text-center py-8">
                {t('lit.noRepositoryUrlConfiguredForThisApplication')}
              </p>
            ) : (commitsLoading || branchesLoading) && commits.length === 0 ? (
              <p className="text-gray-500 dark:text-gray-400 text-center py-8">{t('lit.loadingCommits')}</p>
            ) : commitsError ? (
              <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-700 dark:text-red-400">
                {commitsError}
              </div>
            ) : commits.length === 0 ? (
              <p className="text-gray-500 dark:text-gray-400 text-center py-8">{t('lit.noCommitsFound')}</p>
            ) : (
              <div className="space-y-0">
                {commits.map((c, index) => {
                  const shortSha = (c.sha || '').slice(0, 7);
                  const graphRow = commitGraphRows[index];
                  const previousEdges = index > 0 ? commitGraphRows[index - 1]?.edges : [];
                  const isMerge = Boolean(graphRow?.isMerge || (c.parents && c.parents.length > 1));
                  const mergeLabel = isMerge ? mergedBranchesLabel(c) : '';
                  const tipBranches = Array.from(
                    new Set(
                      [...(c.branches || []), ...(commitLaneHeadBranches[index] || [])]
                        .map((name) => name.trim())
                        .filter(Boolean)
                    )
                  );
                  return (
                    <div
                      key={c.sha || `${c.date}-${c.message}`}
                      id={c.sha ? `commit-${c.sha}` : undefined}
                      className="flex items-stretch gap-2 py-0 rounded-sm scroll-mt-24"
                    >
                      {graphRow && (
                        <div className="shrink-0 self-stretch flex items-stretch">
                          <CommitGraphRail row={graphRow} previousEdges={previousEdges} height={56} />
                        </div>
                      )}
                      <div className="flex flex-1 min-w-0 flex-col sm:flex-row sm:items-start gap-2 py-2 pr-1 border-b border-gray-100 dark:border-gray-700/60">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start gap-2 flex-wrap">
                            <code className="text-xs font-mono text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">{shortSha || '—'}</code>
                            {isMerge && (
                              <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                                {t('lit.merge')}
                              </span>
                            )}
                            {mergeLabel && (
                              <span
                                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-purple-50 text-purple-800 dark:bg-purple-950/40 dark:text-purple-200"
                                title={`Merged ${mergeLabel}`}
                              >
                                {mergeLabel}
                              </span>
                            )}
                            {tipBranches.map((branchName) => (
                              <span
                                key={`${c.sha}-${branchName}`}
                                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                                title={`Branch ${branchName}`}
                              >
                                {branchName}
                              </span>
                            ))}
                            {!isMerge && (graphRow?.joinColumns?.length || 0) > 1 && (
                              <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                {t('lit.split')}
                              </span>
                            )}
                            <CommitMessage
                              message={c.message || ''}
                              token={token || undefined}
                              onTaskClick={(taskId) => {
                                void handleOpenTaskById(taskId);
                              }}
                            />
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {c.author || t('lit.unknownAuthor')}
                            {c.date ? ` · ${new Date(c.date).toLocaleString()}` : ''}
                          </div>
                        </div>
                        {c.url && (
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                          >
                            {t('common.open')}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
                {commitsHasMore && (
                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      disabled={commitsLoading}
                      onClick={() => void loadCommits(commitsPage + 1, true)}
                      className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                    >
                      {commitsLoading ? 'Loading…' : t('lit.loadMore')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── AGENT DOCS TAB ─────────────────────────────────────────────── */}
        {activeTab === 'agent-docs' && token && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <AgentDocsPanel
              token={token}
              basePath={`/api/applications/${application.Id}`}
              canManage={!!permissions?.canManageApplications || !!user?.isAdmin}
              contributionTarget="application.detail"
              addonContext={addonApplicationContext}
            />
          </div>
        )}

        {activeTab === 'settings' && permissions?.canManageApplications && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h3 className="mb-6 text-lg font-bold text-gray-900 dark:text-white">
              {t('lit.editApplication')}
            </h3>
            <form
              id="application-settings-form"
              onSubmit={(e) => void handleSaveApplication(e)}
              className="max-w-xl space-y-4"
            >
              {editAppError ? (
                <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">
                  {editAppError}
                </div>
              ) : null}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t('common.name')}
                </label>
                <input
                  type="text"
                  value={editAppForm.Name}
                  onChange={(e) => setEditAppForm({ ...editAppForm, Name: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t('common.description')}
                </label>
                <textarea
                  value={editAppForm.Description}
                  onChange={(e) => setEditAppForm({ ...editAppForm, Description: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t('lit.repositoryUrl')}
                </label>
                <input
                  type="url"
                  value={editAppForm.RepositoryUrl}
                  onChange={(e) => setEditAppForm({ ...editAppForm, RepositoryUrl: e.target.value })}
                  placeholder="https://github.com/org/repo"
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={editAppForm.IsCustomerSpecific}
                  onChange={(e) =>
                    setEditAppForm({ ...editAppForm, IsCustomerSpecific: e.target.checked })
                  }
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                {t('lit.customerSpecificProductVersion')}
              </label>
            </form>
          </div>
        )}
      </main>

      {activeTab === 'settings' && permissions?.canManageApplications && (
        <PageStickyActions>
          <button
            type="submit"
            form="application-settings-form"
            disabled={isSavingApp}
            className={pageActionButtonClass.primary}
          >
            {isSavingApp ? t('lit.saving2') : t('lit.saveChanges')}
          </button>
        </PageStickyActions>
      )}

      {/* ── Version Modal ─────────────────────────────────────────────────── */}
      {showVersionModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveVersion}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-xl dark:bg-gray-800"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-6 py-4 dark:border-gray-700">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingVersion ? `Edit Version ${editingVersion.VersionNumber}` : t('lit.newVersion')}
              </h2>
              <button
                type="button"
                onClick={closeVersionModal}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {error && (
                <div className="p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded text-sm">
                  {error}
                </div>
              )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.versionNumber')} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={versionForm.VersionNumber}
                      onChange={(e) => setVersionForm({ ...versionForm, VersionNumber: e.target.value })}
                      placeholder={t('lit.eG100')}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.versionName')}
                    </label>
                    <input
                      type="text"
                      value={versionForm.VersionName}
                      onChange={(e) => setVersionForm({ ...versionForm, VersionName: e.target.value })}
                      placeholder={t('lit.eGSummerRelease')}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('common.status')}
                    </label>
                    <select
                      value={versionForm.Status}
                      onChange={(e) => setVersionForm({ ...versionForm, Status: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {versionStatusOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('lit.releaseDate')}
                    </label>
                    <input
                      type="date"
                      value={versionForm.ReleaseDate}
                      onChange={(e) => setVersionForm({ ...versionForm, ReleaseDate: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={versionForm.IsCustomerSpecific}
                      onChange={(e) =>
                        setVersionForm({
                          ...versionForm,
                          IsCustomerSpecific: e.target.checked,
                          CustomerId: e.target.checked ? versionForm.CustomerId : null,
                        })
                      }
                      className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                    />
                    <span>{t('lit.customerSpecificVersion')}</span>
                  </label>
                </div>

                {versionForm.IsCustomerSpecific && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('common.customer')} <span className="text-red-500">*</span>
                    </label>
                    <SearchableSelect
                      value={versionForm.CustomerId ?? ''}
                      onChange={(value) =>
                        setVersionForm({
                          ...versionForm,
                          CustomerId: value ? Number(value) : null,
                        })
                      }
                      options={allCustomers.map((customer) => ({
                        value: customer.Id,
                        label: customer.Name,
                      }))}
                      placeholder={t('common.customer')}
                      emptyText={t('lit.selectCustomer2')}
                    />
                  </div>
                )}

                {/* Tasks selection */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Tasks in this version ({versionForm.TaskIds.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowTasksPickerModal(true)}
                      className="h-9 px-3 rounded-lg text-sm font-medium bg-gray-900 hover:bg-gray-800 text-white dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white transition-colors"
                    >
                      Select tasks
                    </button>
                  </div>
                  {selectedTasksForForm.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg px-3 py-4 text-center">
                      No tasks linked yet. Use Select tasks to pick from available work.
                    </p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto border border-gray-300 dark:border-gray-600 rounded-lg divide-y divide-gray-200 dark:divide-gray-700">
                      {selectedTasksForForm.map((task) => (
                        <div key={task.Id} className="flex items-start gap-2 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                              {task.TaskName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                              {task.IssueKey ? (
                                task.IssueUrl ? (
                                  <a
                                    href={task.IssueUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                  >
                                    {task.IssueKey}
                                  </a>
                                ) : (
                                  <span>{task.IssueKey}</span>
                                )
                              ) : null}
                              <span>
                                {[task.ProjectName, task.StatusName].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeVersionTask(task.Id)}
                            className="shrink-0 p-1 text-gray-400 hover:text-red-500 rounded"
                            title="Remove task"
                            aria-label="Remove task"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Commits selection */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Commits in this version ({versionForm.Commits.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowCommitsPickerModal(true)}
                      className="h-9 px-3 rounded-lg text-sm font-medium bg-gray-900 hover:bg-gray-800 text-white dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white transition-colors"
                    >
                      Select commits
                    </button>
                  </div>
                  {versionForm.Commits.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg px-3 py-4 text-center">
                      No commits linked yet. Use Select commits to pick from recent history.
                    </p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto border border-gray-300 dark:border-gray-600 rounded-lg divide-y divide-gray-200 dark:divide-gray-700">
                      {versionForm.Commits.map((commit) => (
                        <div key={commit.sha} className="flex items-start gap-2 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                                {commit.sha.slice(0, 7)}
                              </span>
                              <span className="text-xs text-gray-400 dark:text-gray-500 truncate">
                                {commit.author}
                              </span>
                            </div>
                            <CommitMessage
                              message={commit.message}
                              showTaskBadges
                              token={token || undefined}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeVersionCommit(commit.sha)}
                            className="shrink-0 p-1 text-gray-400 hover:text-red-500 rounded"
                            title="Remove commit"
                            aria-label="Remove commit"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Patch Notes */}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Patch Notes
                      {versionForm.Status !== 'Released' && (
                        <span className="ml-2 text-xs font-normal text-gray-400 dark:text-gray-500">
                          (visible after release)
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGeneratePatchNotes}
                        disabled={versionForm.TaskIds.length === 0 && versionForm.Commits.length === 0}
                        className="h-9 px-3 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white transition-colors"
                        title="Generate patch notes from selected tasks and commits"
                      >
                        Generate from tasks & commits
                      </button>
                      {isOpenAIAvailable && (
                        <button
                          type="button"
                          onClick={handleImprovePatchNotesWithAI}
                          disabled={
                            isImprovingPatchNotes ||
                            (!versionForm.PatchNotes &&
                              versionForm.TaskIds.length === 0 &&
                              versionForm.Commits.length === 0)
                          }
                          className="h-9 px-3 rounded-lg text-sm font-medium bg-violet-600 hover:bg-violet-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white transition-colors"
                          title={t('lit.improvePatchNotesWithAiWhilePreservingBulletPoints')}
                        >
                          {isImprovingPatchNotes ? 'Improving...' : t('lit.improveWithAi')}
                        </button>
                      )}
                    </div>
                  </div>
                  <RichTextEditor
                    content={versionForm.PatchNotes}
                    onChange={(val) => setVersionForm({ ...versionForm, PatchNotes: val })}
                    placeholder={t('lit.describeWhatChangedInThisVersion')}
                  />
                </div>

            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-white px-6 py-4 dark:border-gray-700 dark:bg-gray-800">
              <button
                type="button"
                onClick={closeVersionModal}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSavingVersion}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
              >
                {isSavingVersion ? t('lit.saving') : editingVersion ? t('lit.updateVersion') : t('lit.createVersion')}
              </button>
            </div>
          </form>
        </div>
      )}

      <VersionTasksPickerModal
        isOpen={showTasksPickerModal}
        applicationId={id}
        token={token || ''}
        excludeVersionId={editingVersion?.Id ?? null}
        availableTasks={availableTasks}
        initiallySelectedIds={versionForm.TaskIds}
        commitMessages={versionForm.Commits.map((c) => ({ sha: c.sha, message: c.message }))}
        onClose={() => setShowTasksPickerModal(false)}
        onConfirm={(taskIds, selectedTasks) => {
          setAvailableTasks((prev) => {
            const byId = new Map(prev.map((task) => [task.Id, task]));
            for (const task of selectedTasks) {
              const resolved = withResolvedIssueLinks(task);
              byId.set(task.Id, {
                Id: resolved.Id,
                TaskName: resolved.TaskName,
                ProjectName: resolved.ProjectName || '',
                StatusName: resolved.StatusName ?? null,
                TaskType: resolved.TaskType ?? null,
                TaskTypeName: resolved.TaskTypeName ?? null,
                IssueKey: resolved.IssueKey,
                IssueUrl: resolved.IssueUrl,
                JiraIssueKey: resolved.JiraIssueKey,
                ExternalIssueId: resolved.ExternalIssueId,
                TicketId: resolved.TicketId,
                TicketNumber: resolved.TicketNumber,
                GitHubIssueNumber: resolved.GitHubIssueNumber,
                GiteaIssueNumber: resolved.GiteaIssueNumber,
                JiraUrl: resolved.JiraUrl,
                JiraProjectsUrl: resolved.JiraProjectsUrl,
                LinkedApplicationName: resolved.LinkedApplicationName,
                LinkedVersionNumber: resolved.LinkedVersionNumber,
                IsLinkedToOtherApplication: resolved.IsLinkedToOtherApplication,
              });
            }
            return Array.from(byId.values());
          });
          setVersionForm((prev) => ({ ...prev, TaskIds: taskIds }));
        }}
      />

      <VersionCommitsPickerModal
        isOpen={showCommitsPickerModal}
        applicationId={id}
        token={token || ''}
        hasRepositoryUrl={Boolean(application?.RepositoryUrl)}
        initiallySelected={versionForm.Commits}
        selectedTaskIds={versionForm.TaskIds}
        excludeVersionId={editingVersion?.Id ?? null}
        onClose={() => setShowCommitsPickerModal(false)}
        onConfirm={(commits) => {
          setVersionForm((prev) => ({
            ...prev,
            Commits: commits.map((c) => ({
              sha: c.sha,
              message: c.message,
              author: c.author,
              date: c.date,
              url: c.url,
            })),
          }));
        }}
      />

      {showTaskDetailModal && selectedTaskForModal && taskModalProject && (
        <TaskDetailModal
          key={selectedTaskForModal.Id}
          projectId={taskModalProject.Id}
          organizationId={taskModalProject.OrganizationId}
          task={selectedTaskForModal}
          project={taskModalProject}
          tasks={taskModalTasks}
          onOpenTask={(targetTask) => {
            void handleOpenTaskById(Number(targetTask.Id));
          }}
          onClose={() => {
            setShowTaskDetailModal(false);
            setSelectedTaskForModal(null);
          }}
          onSaved={async () => {
            await loadApplication();
            if (selectedVersion) {
              await loadVersionDetail(selectedVersion);
            }
            setShowTaskDetailModal(false);
            setSelectedTaskForModal(null);
          }}
          token={token || ''}
        />
      )}

      {/* Date Range Print Modal */}
      {showDateRangePrintModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('lit.downloadReleaseNotesPdf')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Select a date range to download a PDF with release notes from all released versions within that period.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('lit.startDate')}
                  </label>
                  <input
                    type="date"
                    value={printDateRange.startDate}
                    onChange={(e) => setPrintDateRange({ ...printDateRange, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('lit.endDate')}
                  </label>
                  <input
                    type="date"
                    value={printDateRange.endDate}
                    onChange={(e) => setPrintDateRange({ ...printDateRange, endDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowDateRangePrintModal(false)}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleDownloadDateRangePDF}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                  </svg>
                  📥 Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Management Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {t('lit.manageCustomers')}
                </h2>
                <button
                  onClick={() => setShowCustomerModal(false)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded text-sm">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.associatedCustomers')}
                </label>
                <SearchableMultiSelect
                  values={selectedCustomerIds}
                  onChange={(values) => {
                    const numericValues = values.filter((v): v is number => typeof v === 'number');
                    setSelectedCustomerIds(numericValues);
                  }}
                  options={allCustomers.map(c => ({
                    value: c.Id,
                    label: c.Name,
                    subtitle: c.Email
                  }))}
                  placeholder={t('lit.selectCustomers')}
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 mt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(false)}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleSaveCustomers}
                  disabled={isSavingCustomers}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
                >
                  {isSavingCustomers ? t('lit.saving') : t('lit.saveChanges')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {reassignPrompt && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reassign-tasks-on-save-title"
            className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl dark:bg-gray-800"
          >
            <h4
              id="reassign-tasks-on-save-title"
              className="text-lg font-semibold text-gray-900 dark:text-white"
            >
              {t('lit.reassignTasksFromOtherApplications') ||
                'Reassign tasks from other applications?'}
            </h4>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {t('lit.reassignTasksFromOtherApplicationsHelp') ||
                "These tasks are already linked to another application. Checked: make this the task's primary application and version. Unchecked: still add the task to this version's changelog, but keep the existing primary application and version on the task."}
            </p>
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto">
              {reassignPrompt.conflicts.map((task) => {
                const checked = reassignPrompt.selectedIds.has(task.Id);
                return (
                  <li key={task.Id}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-gray-700">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        onChange={() => {
                          setReassignPrompt((prev) => {
                            if (!prev) return prev;
                            const next = new Set(prev.selectedIds);
                            if (next.has(task.Id)) next.delete(task.Id);
                            else next.add(task.Id);
                            return { ...prev, selectedIds: next };
                          });
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-gray-900 dark:text-white">
                          {task.TaskName}
                        </span>
                        <span className="mt-0.5 flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
                          {[
                            task.LinkedApplicationName,
                            task.LinkedVersionNumber ? `v${task.LinkedVersionNumber}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          {task.IssueKey ? (
                            task.IssueUrl ? (
                              <a
                                href={task.IssueUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:underline dark:text-blue-400"
                                onClick={(ev) => ev.stopPropagation()}
                              >
                                {task.IssueKey}
                              </a>
                            ) : (
                              <span>{task.IssueKey}</span>
                            )
                          ) : null}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReassignPrompt(null)}
                className="rounded-lg px-4 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                {t('common.cancel') || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={confirmReassignOnSave}
                className="rounded-lg bg-amber-600 px-4 py-2 text-white hover:bg-amber-700"
              >
                {t('lit.yesReassign') || 'Continue'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmAlertModal
        isOpen={!!dialog}
        type={dialog?.type || 'alert'}
        title={dialog?.title || ''}
        message={dialog?.message || ''}
        onClose={() => {
          const cancel = dialog?.onCancel;
          setDialog(null);
          cancel?.();
        }}
        onConfirm={() => {
          const confirm = dialog?.onConfirm;
          setDialog(null);
          confirm?.();
        }}
        confirmLabel={dialog?.confirmLabel || t('common.delete')}
        cancelLabel={dialog?.cancelLabel}
        confirmVariant={dialog?.confirmVariant || 'danger'}
      />

      <ScrollToTopButton scrollContainerRef={scrollContainerRef} />
    </div>
  );
}
