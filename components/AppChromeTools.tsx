/** Top-bar tools for AppShell: search, timer, quick actions, notifications, user menu. */
'use client';

import { getApiUrl } from '@/lib/api/config';

import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { tasksApi, Task as ApiTask } from '@/lib/api/tasks';
import { projectsApi, Project as ApiProject } from '@/lib/api/projects';
import RichTextEditor from '@/components/RichTextEditor';
import SearchableSelect from '@/components/SearchableSelect';
import CallRecordFormModal, { CallRecordFormValues } from '@/components/CallRecordFormModal';
import TimeEntryFormModal, { TimeEntryFormValues } from '@/components/TimeEntryFormModal';
import ProjectFormModal from '@/components/ProjectFormModal';
import CustomerFormModal, { CustomerFormValues } from '@/components/CustomerFormModal';
import TimerStartModal, { TimerMode, TimerStartCallFormValues } from '@/components/TimerStartModal';
import NavDropdownMenu from '@/components/navbar/NavDropdownMenu';
import TaskDetailModal from '@/components/TaskDetailModal';
import GlobalSearchResults from '@/components/chrome/GlobalSearchResults';
import { useToast } from '@/contexts/ToastContext';
import { StatusValue } from '@/lib/api/statusValues';
import { createCustomer, CreateCustomerData } from '@/lib/api/customers';
import { resolveSearchResultHref } from '@/lib/chrome/searchNavigation';
import { resolveUserManualLink } from '@/lib/helpUrl';
import { io, Socket } from 'socket.io-client';
import {
  ThemeMode,
  ThemePalette,
  getStoredThemeMode,
  getStoredThemePalette,
  setThemeMode,
} from '@/lib/theme';
import { ColorVisionMode, getStoredColorVisionMode } from '@/lib/colorVision';
import ColorVisionPicker from '@/components/navbar/ColorVisionPicker';
import ThemePalettePicker from '@/components/navbar/ThemePalettePicker';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useI18n } from '@/lib/i18n/provider';
import { LOCALES, LOCALE_LABELS, type Locale } from '@/lib/i18n/config';
import {
  BookOpen,
  Download,
  LogOut,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import WhatsNewModal from '@/components/WhatsNewModal';
import { fetchWhatsNew, type WhatsNewEntry } from '@/lib/api/whatsNew';
import { listMenus, subscribeRegistry } from '@/lib/addons/contributionRegistry';
import { getAddonHostContext } from '@/lib/addons/host';

interface Organization {
  Id: number;
  Name: string;
}

interface Project {
  Id: number;
  ProjectName: string;
  OrganizationId: number;
}

interface PriorityValue {
  Id: number;
  OrganizationId: number;
  PriorityName: string;
  ColorCode?: string;
  SortOrder: number;
  IsDefault: number;
}

interface OrgMember {
  Id: number;
  FirstName: string;
  LastName: string;
  Username: string;
}

interface TimerStartTaskOption {
  Id: number;
  TaskName: string;
  ProjectName?: string;
}

interface SupportUser {
  Id: number;
  FirstName: string;
  LastName: string;
  Username: string;
  IsSupport?: number;
}

const buildDefaultCustomerFormValues = (organizations: Organization[]): CustomerFormValues => ({
  Name: '',
  ExternalName: '',
  Email: '',
  Phone: '',
  Address: '',
  Notes: '',
  OrganizationIds: organizations.length === 1 ? [organizations[0].Id] : [],
  DefaultSupportUserId: null,
  CreateDefaultProject: false,
  DefaultProjectName: '',
  CustomFields: {},
});

export default function AppChromeTools({
  // AppShell only ever passes toolsOnly; default true. Legacy dual-chrome (toolsOnly === false) is unused by AppShell.
  toolsOnly = true,
  leading,
}: {
  toolsOnly?: boolean;
  /** Left header content (org switcher / demo). Enables true mid-gap timer centering when toolsOnly. */
  leading?: ReactNode;
}) {
  const { user, token, logout, isCustomerUser } = useAuth();
  const [addonMenusVersion, setAddonMenusVersion] = useState(0);
  useEffect(() => subscribeRegistry(() => setAddonMenusVersion((n) => n + 1)), []);
  const { permissions, isLoading: permissionsLoading } = usePermissions();
  const { showToast } = useToast();
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  const [themePalette, setThemePaletteState] = useState<ThemePalette>('synapse');
  const [colorVisionMode, setColorVisionModeState] = useState<ColorVisionMode>('default');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const quickActionsRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  
  // Menu dropdowns
  const [workMenuOpen, setWorkMenuOpen] = useState(false);
  const [workLogsMenuOpen, setWorkLogsMenuOpen] = useState(false);
  const [managementMenuOpen, setManagementMenuOpen] = useState(false);
  const [extensionsMenuOpen, setExtensionsMenuOpen] = useState(false);
  const workMenuRef = useRef<HTMLDivElement>(null);
  const workLogsMenuRef = useRef<HTMLDivElement>(null);
  const managementMenuRef = useRef<HTMLDivElement>(null);
  const extensionsMenuRef = useRef<HTMLDivElement>(null);
  const workMenuCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const workLogsMenuCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const managementMenuCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const extensionsMenuCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Global Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const [internalTicketsEnabled, setInternalTicketsEnabled] = useState(true);
  const [memosEnabled, setMemosEnabled] = useState(true);
  const [expensesEnabled, setExpensesEnabled] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [companyName, setCompanyName] = useState('Myelin');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');
  const [helpUrl, setHelpUrl] = useState('');
  const [navbarMenuLayout, setNavbarMenuLayout] = useState<'top' | 'left'>('top');
  const [navbarLeftMode, setNavbarLeftMode] = useState<'fixed' | 'floating'>('fixed');
  const [navbarLeftCollapsed, setNavbarLeftCollapsed] = useState(false);
  const [isLeftSidebarHovered, setIsLeftSidebarHovered] = useState(false);
  const [isFloatingSidebarOpen, setIsFloatingSidebarOpen] = useState(false);
  const [isTopMobileNavOpen, setIsTopMobileNavOpen] = useState(false);

  // Notifications state
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [canAccessApprovals, setCanAccessApprovals] = useState(false);
  const [canAccessVacationApprovals, setCanAccessVacationApprovals] = useState(false);
  const [canAccessOutOfOfficeApprovals, setCanAccessOutOfOfficeApprovals] = useState(false);
  const [canAccessDevSupportManagement, setCanAccessDevSupportManagement] = useState(false);

  // Active timer state
  const [navTimer, setNavTimer] = useState<{
    Id: number;
    TaskId?: number | null;
    TaskName?: string | null;
    ProjectId?: number | null;
    ProjectName?: string | null;
    TimerType?: string | null;
    CallType?: string | null;
    Subject?: string | null;
    Participants?: string | null;
    StartedAt: string;
  } | null>(null);
  const [navTimerSeconds, setNavTimerSeconds] = useState(0);
  const navTimerTickRef = useRef<NodeJS.Timeout | null>(null);
  const navTimerPollRef = useRef<NodeJS.Timeout | null>(null);
  const [showNavStartTimerModal, setShowNavStartTimerModal] = useState(false);
  const [timerStartMode, setTimerStartMode] = useState<TimerMode>('task');
  const [timerStartTasks, setTimerStartTasks] = useState<TimerStartTaskOption[]>([]);
  const [timerStartTaskId, setTimerStartTaskId] = useState<number | null>(null);
  const [timerStartTime, setTimerStartTime] = useState('');
  const [isLoadingTimerStartTasks, setIsLoadingTimerStartTasks] = useState(false);
  const [timerStartOrganizations, setTimerStartOrganizations] = useState<Organization[]>([]);
  const [timerStartProjects, setTimerStartProjects] = useState<Project[]>([]);
  const [timerStartCallTasks, setTimerStartCallTasks] = useState<TimerStartTaskOption[]>([]);
  const [isLoadingTimerStartProjects, setIsLoadingTimerStartProjects] = useState(false);
  const [isLoadingTimerStartCallTasks, setIsLoadingTimerStartCallTasks] = useState(false);
  const [timerStartCallForm, setTimerStartCallForm] = useState<TimerStartCallFormValues>({
    organizationId: '',
    projectId: '',
    taskId: '',
    callType: t('lit.teams'),
    participants: '',
    subject: '',
    notes: '',
  });
  const [isStartingTimer, setIsStartingTimer] = useState(false);
  const [timerStartError, setTimerStartError] = useState('');
  const [navTaskModalState, setNavTaskModalState] = useState<{
    show: boolean;
    isLoading: boolean;
    project: any | null;
    task: any | null;
    tasks: any[];
    error: string;
  }>({
    show: false,
    isLoading: false,
    project: null,
    task: null,
    tasks: [],
    error: '',
  });

  // Quick Actions dropdown state
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [showDownloadsModal, setShowDownloadsModal] = useState(false);
  const [downloadsCatalog, setDownloadsCatalog] = useState<{
    desktop: { win: boolean; linux: boolean };
    ide: {
      vscode: boolean;
      'vscode-addon-sdk': boolean;
      rider: boolean;
      visualstudio: boolean;
    };
    tampermonkey: boolean;
  } | null>(null);
  const [downloadsCatalogLoading, setDownloadsCatalogLoading] = useState(false);
  const [downloadsCatalogError, setDownloadsCatalogError] = useState('');
  const [showWhatsNewModal, setShowWhatsNewModal] = useState(false);
  const [whatsNewEntries, setWhatsNewEntries] = useState<WhatsNewEntry[]>([]);
  const [whatsNewCurrentVersion, setWhatsNewCurrentVersion] = useState('');
  const [whatsNewLoading, setWhatsNewLoading] = useState(false);
  
  // Modal type: 'task' | 'organization' | 'project' | 'customer' | 'timeEntry' | 'callRecord' | null
  const [activeModal, setActiveModal] = useState<string | null>(null);

  // Quick Task Add state
  const [showQuickTaskModal, setShowQuickTaskModal] = useState(false);
  const [quickTaskCreateModalState, setQuickTaskCreateModalState] = useState<{
    show: boolean;
    isLoading: boolean;
    project: ApiProject | null;
    tasks: ApiTask[];
    error: string;
  }>({
    show: false,
    isLoading: false,
    project: null,
    tasks: [],
    error: '',
  });
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [customerOrganizations, setCustomerOrganizations] = useState<Organization[]>([]);
  const [customerSupportUsers, setCustomerSupportUsers] = useState<SupportUser[]>([]);
  const [customerForm, setCustomerForm] = useState<CustomerFormValues>(buildDefaultCustomerFormValues([]));
  const [_taskStatuses, setTaskStatuses] = useState<StatusValue[]>([]);
  const [_taskPriorities, setTaskPriorities] = useState<PriorityValue[]>([]);
  const [_taskTypes, setTaskTypes] = useState<StatusValue[]>([]);
  const [_orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const setErrorWithToast = (message: string) => {
    setError(message);
    showToast({ type: 'error', title: t('lit.quickActionError'), message });
  };

  const setTimerStartErrorWithToast = (message: string) => {
    setTimerStartError(message);
    showToast({ type: 'error', title: t('lit.timerError'), message });
  };
  
  // Form state
  const [selectedOrgId, setSelectedOrgId] = useState<number | null>(null);
  const [taskForm, setTaskForm] = useState({
    projectId: '',
    taskName: '',
    description: '',
    status: '',
    priority: '',
    taskType: '',
    assignedTo: '',
    dueDate: '',
    estimatedHours: '',
    unscheduledWork: false,
  });

  // Organization form
  const [orgForm, setOrgForm] = useState({
    name: '',
    description: '',
  });

  useEffect(() => {
    setThemeModeState(getStoredThemeMode());
    setThemePaletteState(getStoredThemePalette());
    setColorVisionModeState(getStoredColorVisionMode());
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
      if (quickActionsRef.current && !quickActionsRef.current.contains(event.target as Node)) {
        setQuickActionsOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
      if (workMenuRef.current && !workMenuRef.current.contains(event.target as Node)) {
        setWorkMenuOpen(false);
      }
      if (workLogsMenuRef.current && !workLogsMenuRef.current.contains(event.target as Node)) {
        setWorkLogsMenuOpen(false);
      }
      if (managementMenuRef.current && !managementMenuRef.current.contains(event.target as Node)) {
        setManagementMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (workMenuCloseTimeoutRef.current) clearTimeout(workMenuCloseTimeoutRef.current);
      if (workLogsMenuCloseTimeoutRef.current) clearTimeout(workLogsMenuCloseTimeoutRef.current);
      if (managementMenuCloseTimeoutRef.current) clearTimeout(managementMenuCloseTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const loadFeatureFlags = async () => {
      try {
        const publicRes = await fetch(`${getApiUrl()}/api/system-settings/public`);
        if (publicRes.ok) {
          const publicData = await publicRes.json();
          setCompanyName(publicData.companyName || 'Myelin');
          setCompanyLogoUrl(publicData.companyLogoUrl || '');
          setIsDemoMode(publicData.demoMode === true);
        } else {
          setCompanyName('Myelin');
          setCompanyLogoUrl('');
          setIsDemoMode(false);
        }

        if (!token) {
          setInternalTicketsEnabled(true);
          setMemosEnabled(true);
          setExpensesEnabled(false);
          setHelpUrl('');
          return;
        }

        const flagsRes = await fetch(`${getApiUrl()}/api/system-settings/user-flags`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (flagsRes.ok) {
          const flagsData = await flagsRes.json();
          setInternalTicketsEnabled(flagsData.internalTicketsEnabled !== false);
          setMemosEnabled(flagsData.memosEnabled !== false);
          setExpensesEnabled(flagsData.expensesEnabled === true);
          setHelpUrl(
            typeof flagsData.helpUrl === 'string' ? flagsData.helpUrl.trim() : ''
          );
        } else {
          setInternalTicketsEnabled(true);
          setMemosEnabled(true);
          setExpensesEnabled(false);
          setHelpUrl('');
        }
      } catch {
        setInternalTicketsEnabled(true);
        setMemosEnabled(true);
        setExpensesEnabled(false);
        setCompanyName('Myelin');
        setCompanyLogoUrl('');
        setHelpUrl('');
        setIsDemoMode(false);
      }
    };

    loadFeatureFlags();
  }, [token]);

  useEffect(() => {
    const loadNavbarPreferences = async () => {
      if (!token) return;
      try {
        const response = await fetch(`${getApiUrl()}/api/users/profile`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        if (!response.ok) return;
        const data = await response.json();
        const profile = data?.user;
        if (!profile) return;
        setNavbarMenuLayout((profile.NavbarMenuLayout || 'top') === 'left' ? 'left' : 'top');
        setNavbarLeftMode((profile.NavbarLeftMode || 'fixed') === 'floating' ? 'floating' : 'fixed');
        setNavbarLeftCollapsed(!!profile.NavbarLeftCollapsed);
      } catch {
        setNavbarMenuLayout('top');
        setNavbarLeftMode('fixed');
        setNavbarLeftCollapsed(false);
      }
    };

    loadNavbarPreferences();
  }, [token]);

  useEffect(() => {
    document.body.classList.remove('nav-left-fixed-expanded');
    document.body.classList.remove('nav-left-fixed-collapsed');

    // New AppShell owns layout offset — never apply legacy body padding in toolsOnly mode
    if (toolsOnly) {
      return () => {
        document.body.classList.remove('nav-left-fixed-expanded');
        document.body.classList.remove('nav-left-fixed-collapsed');
      };
    }

    // On mobile, left sidebar is always treated as floating (no fixed content offset)
    const effectiveLeftMode =
      isMobile && navbarMenuLayout === 'left' ? 'floating' : navbarLeftMode;

    const shouldApplyFixedOffset =
      navbarMenuLayout === 'left' &&
      effectiveLeftMode === 'fixed';

    if (shouldApplyFixedOffset) {
      document.body.classList.add(navbarLeftCollapsed ? 'nav-left-fixed-collapsed' : 'nav-left-fixed-expanded');
    }

    return () => {
      document.body.classList.remove('nav-left-fixed-expanded');
      document.body.classList.remove('nav-left-fixed-collapsed');
    };
  }, [toolsOnly, navbarMenuLayout, navbarLeftMode, navbarLeftCollapsed, isMobile]);

  useEffect(() => {
    if (isMobile) {
      setIsFloatingSidebarOpen(false);
    }
  }, [isMobile]);

  const saveNavbarPreference = async (updates: {
    navbarLeftCollapsed?: boolean;
  }) => {
    if (!token) return;
    try {
      await fetch(`${getApiUrl()}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updates),
      });
    } catch {
      // no-op
    }
  };

  // Load notification count on mount and periodically (fallback polling at 5 min)
  useEffect(() => {
    if (token) {
      loadNotificationCount();
      const interval = setInterval(loadNotificationCount, 300000); // Fallback: 5 minutes
      return () => clearInterval(interval);
    }
  }, [token]);

  // Real-time socket.io connection for instant notification push
  useEffect(() => {
    if (!token) return;

    const apiBase = getApiUrl();
    const socketOptions = {
      path: '/api/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    };
    const socket: Socket = apiBase ? io(apiBase, socketOptions) : io(socketOptions);

    socket.on('connect', () => {
      console.debug('[Socket] Connected for real-time notifications');
    });

    socket.on('notification', (notif: any) => {
      // Increment unread badge
      setUnreadCount(prev => prev + 1);
      // Prepend to the notifications list (if the dropdown is open)
      setNotifications(prev => [notif, ...prev].slice(0, 50));
    });

    socket.on('disconnect', () => {
      console.debug('[Socket] Disconnected from real-time notifications');
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  // Active timer: load + tick
  useEffect(() => {
    if (!token) return;
    const loadTimer = async () => {
      try {
        const res = await fetch(`${getApiUrl()}/api/timers/active`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setNavTimer(data.timer || null);
        }
      } catch {}
    };
    loadTimer();
    navTimerPollRef.current = setInterval(loadTimer, 30000);
    // Also reload whenever a timer event fires from TaskDetailModal
    window.addEventListener('timer-changed', loadTimer);
    return () => {
      if (navTimerPollRef.current) clearInterval(navTimerPollRef.current);
      window.removeEventListener('timer-changed', loadTimer);
    };
  }, [token]);

  useEffect(() => {
    if (navTimerTickRef.current) clearInterval(navTimerTickRef.current);
    if (navTimer) {
      // StartedAt is stored as UTC in the DB but returned without timezone info (e.g. "2026-04-06 21:30:00").
      // Append 'Z' to force UTC parsing; otherwise the browser treats it as local time, causing a skewed elapsed time.
      const toUtcMs = (s: string) => {
        if (!s) return Date.now();
        if (/Z$|[+-]\d{2}:\d{2}$/.test(s)) return new Date(s).getTime();
        return new Date(s.replace(' ', 'T') + 'Z').getTime();
      };
      const tick = () => setNavTimerSeconds(Math.max(0, Math.floor((Date.now() - toUtcMs(navTimer.StartedAt)) / 1000)));
      tick();
      navTimerTickRef.current = setInterval(tick, 1000);
    } else {
      setNavTimerSeconds(0);
    }
    return () => { if (navTimerTickRef.current) clearInterval(navTimerTickRef.current); };
  }, [navTimer]);

  useEffect(() => {
    const loadApprovalScope = async () => {
      if (!token || !user || isCustomerUser) {
        setCanAccessApprovals(false);
        setCanAccessVacationApprovals(false);
        setCanAccessOutOfOfficeApprovals(false);
        setCanAccessDevSupportManagement(false);
        return;
      }

      if (user.isAdmin) {
        setCanAccessApprovals(true);
        setCanAccessVacationApprovals(true);
        setCanAccessOutOfOfficeApprovals(true);
        setCanAccessDevSupportManagement(true);
        return;
      }

      try {
        const res = await fetch(`${getApiUrl()}/api/time-entries/approval-scope`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!res.ok) {
          setCanAccessApprovals(false);
          return;
        }

        const data = await res.json();
        setCanAccessApprovals(!!data?.canApprove);
      } catch {
        setCanAccessApprovals(false);
      }

      try {
        const vacationRes = await fetch(`${getApiUrl()}/api/vacations/approval-scope`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!vacationRes.ok) {
          setCanAccessVacationApprovals(false);
          return;
        }
        const vacationData = await vacationRes.json();
        setCanAccessVacationApprovals(!!vacationData?.canApprove);
      } catch {
        setCanAccessVacationApprovals(false);
      }

      try {
        const outOfOfficeRes = await fetch(`${getApiUrl()}/api/out-of-office/approval-scope`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!outOfOfficeRes.ok) {
          setCanAccessOutOfOfficeApprovals(false);
          return;
        }
        const outOfOfficeData = await outOfOfficeRes.json();
        setCanAccessOutOfOfficeApprovals(!!outOfOfficeData?.canApprove);
      } catch {
        setCanAccessOutOfOfficeApprovals(false);
      }

      try {
        const devSupportRes = await fetch(`${getApiUrl()}/api/dev-support/manage-scope`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!devSupportRes.ok) {
          setCanAccessDevSupportManagement(false);
          return;
        }
        const devSupportData = await devSupportRes.json();
        setCanAccessDevSupportManagement(!!devSupportData?.canManage);
      } catch {
        setCanAccessDevSupportManagement(false);
      }
    };

    loadApprovalScope();
  }, [token, user, isCustomerUser]);

  const navFormatElapsed = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
  };

  const getCurrentTimeHHMM = () => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const closeNavStartTimerModal = () => {
    setShowNavStartTimerModal(false);
    setTimerStartTasks([]);
    setTimerStartTaskId(null);
    setTimerStartMode('task');
    setTimerStartTime('');
    setIsLoadingTimerStartTasks(false);
    setTimerStartOrganizations([]);
    setTimerStartProjects([]);
    setTimerStartCallTasks([]);
    setIsLoadingTimerStartProjects(false);
    setIsLoadingTimerStartCallTasks(false);
    setTimerStartCallForm({
      organizationId: '',
      projectId: '',
      taskId: '',
      callType: t('lit.teams'),
      participants: '',
      subject: '',
      notes: '',
    });
    setTimerStartError('');
  };

  const loadTimerStartProjectsForOrg = async (organizationId: string) => {
    if (!token || !organizationId) {
      setTimerStartProjects([]);
      setTimerStartCallTasks([]);
      return;
    }

    setIsLoadingTimerStartProjects(true);
    try {
      const response = await fetch(`${getApiUrl()}/api/projects?organizationId=${organizationId}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadProjects'));
      }

      const data = await response.json();
      setTimerStartProjects(Array.isArray(data.projects) ? data.projects : []);
    } finally {
      setIsLoadingTimerStartProjects(false);
    }
  };

  const loadTimerStartTasksForProject = async (projectId: string) => {
    if (!token || !projectId) {
      setTimerStartCallTasks([]);
      return;
    }

    setIsLoadingTimerStartCallTasks(true);
    try {
      const response = await fetch(`${getApiUrl()}/api/tasks/project/${projectId}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadTasks'));
      }

      const data = await response.json();
      setTimerStartCallTasks(Array.isArray(data.tasks) ? data.tasks : []);
    } finally {
      setIsLoadingTimerStartCallTasks(false);
    }
  };

  const openNavStartTimerModal = async () => {
    if (!token) return;

    setShowNavStartTimerModal(true);
    setTimerStartMode('task');
    setTimerStartError('');
    setIsStartingTimer(false);
    setIsLoadingTimerStartTasks(true);
    setTimerStartTime(getCurrentTimeHHMM());
    setTimerStartTaskId(null);
    setTimerStartProjects([]);
    setTimerStartCallTasks([]);
    setTimerStartCallForm({
      organizationId: '',
      projectId: '',
      taskId: '',
      callType: t('lit.teams'),
      participants: '',
      subject: '',
      notes: '',
    });

    try {
      const [response, organizationsResponse] = await Promise.all([
        fetch(`${getApiUrl()}/api/timers/available-tasks`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${getApiUrl()}/api/organizations`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
      ]);

      if (!response.ok) {
        throw new Error(t('lit.failedToLoadTasks'));
      }

      const data = await response.json();
      const tasks = Array.isArray(data.tasks) ? data.tasks : [];
      setTimerStartTasks(tasks);

      if (organizationsResponse.ok) {
        const organizationsData = await organizationsResponse.json();
        setTimerStartOrganizations(Array.isArray(organizationsData.organizations) ? organizationsData.organizations : []);
      } else {
        setTimerStartOrganizations([]);
      }

      if (tasks.length === 1) {
        setTimerStartTaskId(Number(tasks[0].Id));
      }
    } catch (err: any) {
      setTimerStartErrorWithToast(err.message || t('lit.failedToLoadTimerOptions'));
    } finally {
      setIsLoadingTimerStartTasks(false);
    }
  };

  const handleNavStartTimer = async () => {
    if (!token) return;
    if (timerStartMode === 'task' && !timerStartTaskId) {
      setTimerStartErrorWithToast('Please select a task');
      return;
    }
    if (!timerStartTime) {
      setTimerStartErrorWithToast('Please select a start time');
      return;
    }

    const [hours, minutes] = timerStartTime.split(':').map((value) => parseInt(value, 10));
    const startedAt = new Date();
    startedAt.setHours(hours || 0, minutes || 0, 0, 0);

    if (startedAt.getTime() > Date.now()) {
      setTimerStartErrorWithToast('Start time cannot be in the future');
      return;
    }

    setIsStartingTimer(true);
    setTimerStartError('');
    const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    try {
      const response = await fetch(`${getApiUrl()}/api/timers/start`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          timerType: timerStartMode,
          taskId: timerStartMode === 'task'
            ? timerStartTaskId
            : (timerStartCallForm.taskId ? parseInt(timerStartCallForm.taskId, 10) : null),
          organizationId: timerStartMode === 'callRecord' && timerStartCallForm.organizationId
            ? parseInt(timerStartCallForm.organizationId, 10)
            : null,
          projectId: timerStartMode === 'callRecord' && timerStartCallForm.projectId
            ? parseInt(timerStartCallForm.projectId, 10)
            : null,
          callType: timerStartMode === 'callRecord' ? timerStartCallForm.callType : null,
          participants: timerStartMode === 'callRecord' ? (timerStartCallForm.participants || null) : null,
          subject: timerStartMode === 'callRecord' ? (timerStartCallForm.subject || null) : null,
          description: timerStartMode === 'callRecord' ? (timerStartCallForm.notes || null) : null,
          startedAt: startedAt.toISOString(),
          clientTimezone,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || t('lit.failedToStartTimer'));
      }

      setNavTimer(data.timer || null);
      closeNavStartTimerModal();
      window.dispatchEvent(new CustomEvent('timer-changed'));
    } catch (err: any) {
      setTimerStartErrorWithToast(err.message || t('lit.failedToStartTimer'));
    } finally {
      setIsStartingTimer(false);
    }
  };

  const handleNavStopTimer = async () => {
    if (!navTimer) return;
    try {
      const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`${getApiUrl()}/api/timers/${navTimer.Id}/stop`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientTimezone }),
      });
      if (res.ok) {
        setNavTimer(null);
        window.dispatchEvent(new CustomEvent('timer-changed'));
      }
    } catch {}
  };

  const handleNavDiscardTimer = async () => {
    if (!navTimer) return;
    try {
      await fetch(`${getApiUrl()}/api/timers/${navTimer.Id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      setNavTimer(null);
      window.dispatchEvent(new CustomEvent('timer-changed'));
    } catch {}
  };

  const navTimerLabel = navTimer?.TimerType === 'callRecord'
    ? (navTimer.Subject || navTimer.Participants || `${navTimer.CallType || t('lit.call')} record`)
    : (navTimer?.TaskName || t('lit.runningTimer'));

  const navTimerTitle = navTimer?.TimerType === 'callRecord'
    ? `Timer running: ${navTimer.Subject || navTimer.Participants || navTimer.CallType || t('lit.callRecord')}${navTimer.ProjectName ? ` — ${navTimer.ProjectName}` : ''}`
    : `Timer running: ${navTimer?.TaskName || ''}${navTimer?.ProjectName ? ` — ${navTimer.ProjectName}` : ''}`;

  const openNavTaskDetail = async (projectId: number, taskId: number) => {
    if (!token) return;

    setNavTaskModalState({
      show: true,
      isLoading: true,
      project: null,
      task: null,
      tasks: [],
      error: '',
    });

    try {
      const [projectRes, tasksRes] = await Promise.all([
        fetch(`${getApiUrl()}/api/projects/${projectId}`, {
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        }),
        fetch(`${getApiUrl()}/api/tasks/project/${projectId}`, {
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        }),
      ]);

      if (!projectRes.ok) {
        throw new Error(t('lit.failedToLoadProjectForTaskDetail'));
      }

      const projectData = await projectRes.json();
      const project = projectData?.project || null;
      const tasksData = tasksRes.ok ? await tasksRes.json() : { tasks: [] };
      const projectTasks = Array.isArray(tasksData?.tasks) ? tasksData.tasks : [];
      const activeTask = projectTasks.find((taskItem: any) => Number(taskItem.Id) === Number(taskId)) || null;

      if (!project || !activeTask) {
        throw new Error(t('lit.taskNoLongerExistsInThisProject'));
      }

      setNavTaskModalState({
        show: true,
        isLoading: false,
        project,
        task: activeTask,
        tasks: projectTasks,
        error: '',
      });
    } catch (error: any) {
      setNavTaskModalState({
        show: true,
        isLoading: false,
        project: null,
        task: null,
        tasks: [],
        error: error?.message || t('lit.failedToOpenTaskDetail'),
      });
    }
  };

  const openNavTaskDetailRef = useRef(openNavTaskDetail);
  openNavTaskDetailRef.current = openNavTaskDetail;

  // Addon host: MyelinAddon.openTask(id) → in-place TaskDetailModal (no navigation).
  useEffect(() => {
    const onOpenTask = (event: Event) => {
      const detail = (event as CustomEvent<{ taskId?: number; projectId?: number }>).detail || {};
      const taskId = Number(detail.taskId);
      if (!Number.isFinite(taskId) || taskId <= 0 || !token) return;

      void (async () => {
        try {
          let projectId = Number(detail.projectId || 0);
          if (!Number.isFinite(projectId) || projectId <= 0) {
            const res = await fetch(`${getApiUrl()}/api/tasks/${taskId}`, {
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            });
            if (!res.ok) {
              throw new Error(t('lit.failedToOpenTaskDetail'));
            }
            const data = await res.json();
            projectId = Number(data?.task?.ProjectId || data?.ProjectId || 0);
          }
          if (!Number.isFinite(projectId) || projectId <= 0) {
            throw new Error(t('lit.taskProjectCouldNotBeResolved'));
          }
          await openNavTaskDetailRef.current(projectId, taskId);
        } catch (error: unknown) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : t('lit.failedToOpenTaskDetail');
          showToast({
            type: 'error',
            message,
          });
        }
      })();
    };

    window.addEventListener('myelin-open-task', onOpenTask as EventListener);
    return () => window.removeEventListener('myelin-open-task', onOpenTask as EventListener);
  }, [token, showToast, t]);

  const handleOpenNavTimerTaskDetail = async () => {
    if (!navTimer) return;
    await openNavTaskDetail(Number(navTimer.ProjectId), Number(navTimer.TaskId));
  };

  const handleCloseNavTaskModal = () => {
    setNavTaskModalState({
      show: false,
      isLoading: false,
      project: null,
      task: null,
      tasks: [],
      error: '',
    });
  };

  const loadNotificationCount = async () => {
    try {
      const res = await fetch(`${getApiUrl()}/api/notifications/count`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUnreadCount(data.count || 0);
      }
    } catch (err) {
      console.error('Failed to load notification count:', err);
    }
  };

  const loadNotifications = async () => {
    setLoadingNotifications(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/notifications`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoadingNotifications(false);
    }
  };

  const handleNotificationsClick = () => {
    if (!notificationsOpen) {
      loadNotifications();
    }
    setNotificationsOpen(!notificationsOpen);
  };

  const markAsRead = async (id: number) => {
    try {
      await fetch(`${getApiUrl()}/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setNotifications(prev => prev.map(n => n.Id === id ? { ...n, IsRead: 1 } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await fetch(`${getApiUrl()}/api/notifications/read-all`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setNotifications(prev => prev.map(n => ({ ...n, IsRead: 1 })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  // Global Search
  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    
    // Clear existing debounce
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    
    if (query.trim().length < 2) {
      setSearchResults(null);
      setSearchOpen(false);
      return;
    }
    
    // Debounce the search
    searchDebounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      setSearchOpen(true);
      setSearchPage(1);
      
      try {
        const res = await fetch(
          `${getApiUrl()}/api/search?q=${encodeURIComponent(query.trim())}&page=1`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );
        
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results);
          setSearchHasMore(data.hasMore || false);
        }
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  };

  const handleSearchResultClick = async (
    type: string,
    id: number,
    extra?: { ProjectId?: number }
  ) => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults(null);

    const navigate = (href: string) => {
      router.push(href);
    };

    switch (type) {
      case 'task':
        if (!token) return;

        try {
          let projectId = Number(extra?.ProjectId || 0);

          if (!Number.isFinite(projectId) || projectId <= 0) {
            const response = await fetch(`${getApiUrl()}/api/tasks/${id}`, {
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            });

            if (response.ok) {
              const data = await response.json();
              projectId = Number(data?.task?.ProjectId || 0);
            }
          }

          if (Number.isFinite(projectId) && projectId > 0) {
            await openNavTaskDetail(projectId, id);
            return;
          }

          const href = resolveSearchResultHref('task', id) ?? `/projects?task=${id}`;
          navigate(href);
        } catch {
          const href = resolveSearchResultHref('task', id) ?? `/projects?task=${id}`;
          navigate(href);
        }
        break;
      case 'project':
      case 'organization':
      case 'ticket':
      case 'user': {
        const href = resolveSearchResultHref(type, id, {
          projectId: extra?.ProjectId,
          internalTicketsEnabled,
        });
        if (href) navigate(href);
        break;
      }
    }
  };

  const handleSearchLoadMore = async () => {
    if (!token || isSearching) return;
    const nextPage = searchPage + 1;
    setIsSearching(true);
    try {
      const res = await fetch(
        `${getApiUrl()}/api/search?q=${encodeURIComponent(searchQuery.trim())}&page=${nextPage}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json();
        setSearchResults((prev: any) => ({
          tasks: [...(prev?.tasks || []), ...(data.results?.tasks || [])],
          tickets: [...(prev?.tickets || []), ...(data.results?.tickets || [])],
          projects: [...(prev?.projects || []), ...(data.results?.projects || [])],
          organizations: [...(prev?.organizations || []), ...(data.results?.organizations || [])],
          users: [...(prev?.users || []), ...(data.results?.users || [])],
          total: (prev?.total || 0) + (data.results?.total || 0),
        }));
        setSearchPage(nextPage);
        setSearchHasMore(data.hasMore || false);
      }
    } catch (err) {
      console.error('Search load more failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const isTypingTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    const tagName = target.tagName.toLowerCase();
    if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') return true;
    if (target.isContentEditable) return true;
    if (target.closest('[contenteditable="true"]')) return true;
    if (target.closest('.ProseMirror')) return true;
    return false;
  };

  // Load organizations when modal opens
  const openQuickTaskModal = async () => {
    setActiveModal('task');
    setQuickActionsOpen(false);
    setShowQuickTaskModal(true);
    setError('');
    setIsLoadingData(true);
    setTaskForm(prev => ({
      ...prev,
      unscheduledWork: false,
    }));
    
    try {
      const res = await fetch(`${getApiUrl()}/api/organizations`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (res.ok) {
        const data = await res.json();
        setOrganizations(data.organizations || []);
      }
    } catch (err) {
      console.error('Failed to load organizations:', err);
      setErrorWithToast('Failed to load organizations');
    } finally {
      setIsLoadingData(false);
    }
  };

  // Open other Quick Action modals
  const openQuickAction = async (type: string) => {
    setQuickActionsOpen(false);
    setError('');
    setActiveModal(type);
    
    if (type === 'task') {
      openQuickTaskModal();
      return;
    }

    if (type === 'customer') {
      if (!token) {
        setErrorWithToast('Authentication token is missing');
        return;
      }

      try {
        const [organizationsRes, usersRes] = await Promise.all([
          fetch(`${getApiUrl()}/api/organizations`, {
            headers: { 'Authorization': `Bearer ${token}` }
          }),
          fetch(`${getApiUrl()}/api/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
          })
        ]);

        if (!organizationsRes.ok) {
          throw new Error(t('lit.failedToLoadOrganizations'));
        }

        const orgData = await organizationsRes.json();
        const loadedOrganizations: Organization[] = orgData.organizations || [];
        setCustomerOrganizations(loadedOrganizations);

        if (usersRes.ok) {
          const usersData = await usersRes.json();
          const supportUsers: SupportUser[] = (usersData.users || []).filter((candidate: SupportUser) => candidate.IsSupport);
          setCustomerSupportUsers(supportUsers);
        } else {
          setCustomerSupportUsers([]);
        }

        setCustomerForm(buildDefaultCustomerFormValues(loadedOrganizations));
      } catch (err: any) {
        setErrorWithToast(err.message || t('lit.failedToLoadCustomerQuickActionData'));
      }

      return;
    }

  };

  useEffect(() => {
    if (isCustomerUser) return;

    const handleQuickActionShortcuts = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (isTypingTarget(event.target)) return;

      const isShortcut = event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
      if (!isShortcut) return;

      const key = event.key.toLowerCase();

      if (key === 'q') {
        event.preventDefault();
        setQuickActionsOpen((prev) => !prev);
        return;
      }

      if (key === '1' && (permissions?.canManageProjects || permissions?.canCreateProjects)) {
        event.preventDefault();
        void openQuickAction('project');
        return;
      }

      if (key === '2' && (permissions?.canManageTasks || permissions?.canCreateTasks)) {
        event.preventDefault();
        void openQuickAction('task');
        return;
      }

      if (key === '3' && (permissions?.canManageTasks || permissions?.canCreateTasks || permissions?.canManageTimeEntries)) {
        event.preventDefault();
        void openQuickAction('timeEntry');
        return;
      }

      if (key === '4' && (user?.isSupport || permissions?.canManageTickets)) {
        event.preventDefault();
        void openQuickAction('callRecord');
        return;
      }

      if (key === '5' && permissions?.canCreateCustomers) {
        event.preventDefault();
        void openQuickAction('customer');
      }
    };

    document.addEventListener('keydown', handleQuickActionShortcuts);
    return () => document.removeEventListener('keydown', handleQuickActionShortcuts);
  }, [isCustomerUser, permissions, user?.isSupport]);

  // Save Organization
  const handleSaveOrganization = async () => {
    if (!orgForm.name.trim()) {
      setErrorWithToast('Organization name is required');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/organizations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: orgForm.name.trim(),
          description: orgForm.description || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToCreateOrganization'));
      }
      closeAllModals();
      if (window.location.pathname.includes('/organizations')) {
        window.location.reload();
      }
    } catch (err: any) {
      setErrorWithToast(err.message || t('lit.failedToCreateOrganization'));
    } finally {
      setIsSaving(false);
    }
  };

  // Save Customer
  const handleSaveCustomer = async (formValues: CustomerFormValues) => {
    if (!token) {
      setErrorWithToast('Authentication token is missing');
      return;
    }

    if (!formValues.Name.trim()) {
      setErrorWithToast('Customer name is required');
      return;
    }

    if (formValues.OrganizationIds.length === 0) {
      setErrorWithToast('At least one organization must be selected');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const createData: CreateCustomerData = {
        Name: formValues.Name,
        ExternalName: formValues.ExternalName || undefined,
        Email: formValues.Email || undefined,
        Phone: formValues.Phone || undefined,
        Address: formValues.Address || undefined,
        Notes: formValues.Notes || undefined,
        OrganizationIds: formValues.OrganizationIds,
        DefaultSupportUserId: formValues.DefaultSupportUserId || undefined,
        CreateDefaultProject: formValues.CreateDefaultProject,
        DefaultProjectName: formValues.CreateDefaultProject
          ? (formValues.DefaultProjectName || formValues.Name)
          : undefined,
        customFields: formValues.CustomFields,
      };

      await createCustomer(token, createData);
      closeAllModals();

      if (window.location.pathname.includes('/customers')) {
        window.location.reload();
      }
    } catch (err: any) {
      setErrorWithToast(err.message || t('lit.failedToCreateCustomer'));
    } finally {
      setIsSaving(false);
    }
  };

  // Save Time Entry
  const handleSaveTimeEntry = async (timeEntryForm: TimeEntryFormValues) => {
    const isUnassigned = Boolean(timeEntryForm.unassigned);
    if ((!isUnassigned && !timeEntryForm.taskId) || !timeEntryForm.workDate) {
      setErrorWithToast('Task and Work Date are required');
      throw new Error(t('lit.taskAndWorkDateAreRequired'));
    }
    if (isUnassigned && !timeEntryForm.organizationId) {
      setErrorWithToast(t('lit.organizationIsRequired'));
      throw new Error(t('lit.organizationIsRequired'));
    }
    
    let hours = timeEntryForm.hours ? parseFloat(timeEntryForm.hours) : 0;
    if (!hours && timeEntryForm.startTime && timeEntryForm.endTime) {
      const [startH, startM] = timeEntryForm.startTime.split(':').map(Number);
      const [endH, endM] = timeEntryForm.endTime.split(':').map(Number);
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;
      hours = Math.max(0, (endMinutes - startMinutes) / 60);
    }
    if (hours <= 0) {
      setErrorWithToast('Hours must be greater than 0');
      throw new Error(t('lit.hoursMustBeGreaterThan02'));
    }

    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/time-entries`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId: isUnassigned ? null : parseInt(timeEntryForm.taskId, 10),
          organizationId: isUnassigned ? parseInt(timeEntryForm.organizationId, 10) : undefined,
          projectId: isUnassigned && timeEntryForm.projectId
            ? parseInt(timeEntryForm.projectId, 10)
            : undefined,
          workDate: timeEntryForm.workDate,
          startTime: timeEntryForm.startTime || null,
          endTime: timeEntryForm.endTime || null,
          hours: hours,
          description: timeEntryForm.description || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToCreateTimeEntry'));
      }
      closeAllModals();
      if (window.location.pathname.includes('/dashboard')) {
        window.location.reload();
      }
    } catch (err: any) {
      const message = err.message || t('lit.failedToCreateTimeEntry');
      setErrorWithToast(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  };

  // Save Call Record
  const handleSaveCallRecord = async (callRecordForm: CallRecordFormValues) => {
    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/api/call-records`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: callRecordForm.organizationId ? parseInt(callRecordForm.organizationId) : null,
          taskId: callRecordForm.taskId ? parseInt(callRecordForm.taskId) : null,
          projectId: callRecordForm.projectId ? parseInt(callRecordForm.projectId) : null,
          callDate: callRecordForm.callDate,
          startTime: callRecordForm.startTime,
          durationMinutes: callRecordForm.durationMinutes,
          participants: callRecordForm.participants || null,
          callType: callRecordForm.callType,
          subject: callRecordForm.subject || null,
          notes: callRecordForm.notes || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToCreateCallRecord'));
      }
      closeAllModals();
      if (window.location.pathname.includes('/call-records')) {
        window.location.reload();
      }
    } catch (err: any) {
      const message = err.message || t('lit.failedToCreateCallRecord');
      setErrorWithToast(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDesktopDownload = (platform: 'win' | 'linux') => {
    window.location.href = `${getApiUrl()}/api/downloads/desktop-app?platform=${platform}`;
  };

  const handleIdeExtensionDownload = (
    ide: 'vscode' | 'vscode-addon-sdk' | 'rider' | 'visualstudio'
  ) => {
    window.location.href = `${getApiUrl()}/api/downloads/ide-extension?ide=${ide}`;
  };

  const handleTampermonkeyInstall = () => {
    // Open `.user.js` in a new tab — Tampermonkey intercepts and offers install
    window.open(
      `${getApiUrl()}/api/downloads/tampermonkey/pm-task-commit-links.user.js`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const openDownloadsModal = async () => {
    setShowDownloadsModal(true);
    setDropdownOpen(false);
    if (isFloatingMode) {
      setIsFloatingSidebarOpen(false);
    }
    setDownloadsCatalogLoading(true);
    setDownloadsCatalogError('');
    try {
      const response = await fetch(`${getApiUrl()}/api/downloads/catalog`, {
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || t('lit.failedToLoadAvailableDownloads'));
      }
      setDownloadsCatalog(data.catalog);
    } catch (err: any) {
      setDownloadsCatalog(null);
      setDownloadsCatalogError(err?.message || t('lit.failedToLoadAvailableDownloads'));
    } finally {
      setDownloadsCatalogLoading(false);
    }
  };

  const openWhatsNewFromMenu = async () => {
    if (!token || isCustomerUser) return;
    setDropdownOpen(false);
    if (isFloatingMode) {
      setIsFloatingSidebarOpen(false);
    }
    setWhatsNewLoading(true);
    try {
      const payload = await fetchWhatsNew(token, { full: true });
      setWhatsNewCurrentVersion(payload.currentVersion);
      setWhatsNewEntries(payload.entries);
      setShowWhatsNewModal(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : t('chrome.requestFailed');
      showToast({ type: 'error', title: t('chrome.whatsNew'), message });
    } finally {
      setWhatsNewLoading(false);
    }
  };

  // Close all modals and reset forms
  const closeAllModals = () => {
    setActiveModal(null);
    setShowDownloadsModal(false);
    setShowQuickTaskModal(false);
    setQuickTaskCreateModalState({ show: false, isLoading: false, project: null, tasks: [], error: '' });
    setError('');
    setSelectedOrgId(null);
    setOrganizations([]);
    setProjects([]);
    setTaskStatuses([]);
    setTaskPriorities([]);
    setTaskTypes([]);
    setOrgMembers([]);
    setCustomerOrganizations([]);
    setCustomerSupportUsers([]);
    setCustomerForm(buildDefaultCustomerFormValues([]));
    setTaskForm({
      projectId: '',
      taskName: '',
      description: '',
      status: '',
      priority: '',
      taskType: '',
      assignedTo: '',
      dueDate: '',
      estimatedHours: '',
      unscheduledWork: false,
    });
    setOrgForm({ name: '', description: '' });
  };

  // Load projects and settings when organization changes
  const handleOrgChange = async (orgId: number) => {
    setSelectedOrgId(orgId);
    setTaskForm(prev => ({ ...prev, projectId: '', assignedTo: '', status: '', priority: '', taskType: '' }));
    setProjects([]);
    setTaskStatuses([]);
    setTaskPriorities([]);
    setTaskTypes([]);
    setOrgMembers([]);
    
    if (!orgId) return;
    
    setIsLoadingData(true);
    try {
      // Load projects, statuses, priorities, task types, and members in parallel
      const [projectsRes, statusesRes, prioritiesRes, taskTypesRes, membersRes] = await Promise.all([
        fetch(`${getApiUrl()}/api/projects?organizationId=${orgId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${getApiUrl()}/api/status-values/task/${orgId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${getApiUrl()}/api/status-values/priority/${orgId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${getApiUrl()}/api/status-values/type/${orgId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${getApiUrl()}/api/organizations/${orgId}/users`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
      ]);

      if (projectsRes.ok) {
        const data = await projectsRes.json();
        setProjects(data.projects || []);
      }
      
      if (statusesRes.ok) {
        const data = await statusesRes.json();
        const statuses = data.statuses || [];
        setTaskStatuses(statuses);
        // Set default status
        const defaultStatus = statuses.find((s: StatusValue) => s.IsDefault);
        if (defaultStatus) {
          setTaskForm(prev => ({ ...prev, status: String(defaultStatus.Id) }));
        }
      }
      
      if (prioritiesRes.ok) {
        const data = await prioritiesRes.json();
        const priorities = data.priorities || [];
        setTaskPriorities(priorities);
        // Set default priority
        const defaultPriority = priorities.find((p: PriorityValue) => p.IsDefault);
        if (defaultPriority) {
          setTaskForm(prev => ({ ...prev, priority: String(defaultPriority.Id) }));
        }
      }

      if (taskTypesRes.ok) {
        const data = await taskTypesRes.json();
        const types = data.types || [];
        setTaskTypes(types);
        const defaultType = types.find((t: StatusValue) => t.IsDefault);
        if (defaultType) {
          setTaskForm(prev => ({ ...prev, taskType: String(defaultType.Id) }));
        }
      }
      
      if (membersRes.ok) {
        const data = await membersRes.json();
        setOrgMembers(data.users || []);
      }
    } catch (err) {
      console.error('Failed to load organization data:', err);
      setErrorWithToast('Failed to load organization data');
    } finally {
      setIsLoadingData(false);
    }
  };

  const _handleSaveTask = async () => {
    if (!taskForm.projectId || !taskForm.taskName.trim() || !taskForm.taskType) {
      setErrorWithToast('Project, Task Name, and Task Type are required');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const res = await fetch(`${getApiUrl()}/api/tasks`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: parseInt(taskForm.projectId),
          taskName: taskForm.taskName.trim(),
          description: taskForm.description || null,
          status: taskForm.status ? parseInt(taskForm.status) : null,
          priority: taskForm.priority ? parseInt(taskForm.priority) : null,
          taskType: taskForm.taskType ? parseInt(taskForm.taskType) : null,
          assignedTo: taskForm.assignedTo ? parseInt(taskForm.assignedTo) : null,
          dueDate: taskForm.dueDate || null,
          unscheduledWork: taskForm.unscheduledWork,
          estimatedHours: taskForm.estimatedHours ? parseFloat(taskForm.estimatedHours) : null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || t('lit.failedToCreateTask'));
      }

      // Reset form and close modal
      setTaskForm({
        projectId: '',
        taskName: '',
        description: '',
        status: '',
        priority: '',
        taskType: '',
        assignedTo: '',
        dueDate: '',
        estimatedHours: '',
        unscheduledWork: false,
      });
      setSelectedOrgId(null);
      setShowQuickTaskModal(false);
      
      // Optionally refresh the page if on projects or planning
      if (window.location.pathname.includes('/projects') || window.location.pathname.includes('/planning')) {
        window.location.reload();
      }
    } catch (err: any) {
      setErrorWithToast(err.message || t('lit.failedToCreateTask'));
    } finally {
      setIsSaving(false);
    }
  };

  const closeQuickTaskModal = () => {
    closeAllModals();
  };

  const openQuickTaskCreateDetails = async (projectId: number) => {
    if (!token || !projectId) return;

    setQuickTaskCreateModalState({ show: true, isLoading: true, project: null, tasks: [], error: '' });
    setShowQuickTaskModal(false);
    setError('');

    try {
      const [projectResult, tasksResult] = await Promise.all([
        projectsApi.getById(projectId, token),
        tasksApi.getByProject(projectId, token),
      ]);

      setQuickTaskCreateModalState({
        show: true,
        isLoading: false,
        project: projectResult.project,
        tasks: tasksResult.tasks || [],
        error: '',
      });
    } catch (err: any) {
      setQuickTaskCreateModalState({
        show: true,
        isLoading: false,
        project: null,
        tasks: [],
        error: err?.message || t('lit.failedToLoadProjectDetails'),
      });
    }
  };

  const handleCloseQuickTaskCreateDetails = () => {
    setQuickTaskCreateModalState({ show: false, isLoading: false, project: null, tasks: [], error: '' });
    closeAllModals();
  };

  const handleQuickTaskCreateSaved = async () => {
    setQuickTaskCreateModalState({ show: false, isLoading: false, project: null, tasks: [], error: '' });
    closeAllModals();
    if (
      window.location.pathname.includes('/projects') ||
      window.location.pathname.includes('/planning') ||
      window.location.pathname.includes('/dashboard')
    ) {
      window.location.reload();
    }
  };

  // Debug permissions
  useEffect(() => {
    if (!user) return;
    console.log('Navbar - User:', user);
    console.log('Navbar - Permissions:', permissions);
    console.log('Navbar - Permissions Loading:', permissionsLoading);
  }, [user, permissions, permissionsLoading]);

  useEffect(() => {
    setIsTopMobileNavOpen(false);
    setIsFloatingSidebarOpen(false);
  }, [pathname]);

  if (!user) return null;

  const canShowCustomersOption =
    permissionsLoading ||
    !!permissions?.canViewCustomers ||
    !!permissions?.canManageOrganizations;

  const canShowApplicationsOption =
    permissionsLoading ||
    !!permissions?.canViewApplications ||
    !!permissions?.canManageApplications ||
    !!permissions?.canCreateApplications ||
    !!permissions?.canDeleteApplications ||
    !!permissions?.canManageReleases;

  const canShowProductsOption =
    permissionsLoading ||
    !!permissions?.canViewProducts ||
    !!permissions?.canManageProducts ||
    !!permissions?.canCreateProducts ||
    !!permissions?.canDeleteProducts ||
    !!permissions?.canManageProductReleases;

  const canShowApprovalsOption = canAccessApprovals;
  const canShowVacationApprovalsOption = canAccessVacationApprovals;
  const canShowOutOfOfficeApprovalsOption = canAccessOutOfOfficeApprovals;
  const canShowDevSupportManagementOption = canAccessDevSupportManagement;
  const canShowExpenseApprovalsOption =
    expensesEnabled &&
    (permissionsLoading || !!permissions?.canApproveExpenses || !!permissions?.canManageExpenses || !!user?.isAdmin);
  const canShowAnyApprovalsOption =
    canShowApprovalsOption ||
    canShowVacationApprovalsOption ||
    canShowOutOfOfficeApprovalsOption ||
    canShowExpenseApprovalsOption;
  const approvalsMenuLabel = expensesEnabled ? 'Approvals & Expenses' : t('lit.approvals');
  const approvalsMenuHref =
    canShowApprovalsOption
      ? '/approvals?tab=time'
      : canShowExpenseApprovalsOption
        ? '/approvals?tab=expenses'
        : canShowVacationApprovalsOption
          ? '/approvals?tab=vacations'
          : '/approvals?tab=out-of-office';
  const canShowDashboardLink = isCustomerUser || (!isCustomerUser && (permissionsLoading || permissions?.canViewDashboard));
  const canShowProjectsLink = !isCustomerUser && (permissionsLoading || permissions?.canViewProjects || permissions?.canManageProjects || permissions?.canCreateProjects);
  const canShowPlanningLink = !isCustomerUser && (permissionsLoading || permissions?.canViewPlanning);
  const canShowTicketsLink = internalTicketsEnabled && (user?.isSupport || isCustomerUser || permissions?.canManageTickets || permissions?.canCreateTickets);
  const canShowMemosLink = !isCustomerUser && memosEnabled;
  const canShowTimesheetLink = !isCustomerUser;
  const canShowExpensesLink =
    !isCustomerUser &&
    expensesEnabled &&
    (permissionsLoading || permissions?.canViewExpenses || permissions?.canCreateExpenses || !!user?.isAdmin);
  const canShowCallRecordsLink = !isCustomerUser;
  const canShowWorkSummaryLink = !isCustomerUser;
  const canShowReportsLink = !isCustomerUser && (permissionsLoading || permissions?.canViewReports || permissions?.canManageOrganizations || !!user?.isAdmin);
  const canShowDocsLink = !isCustomerUser;
  const userManualLink = resolveUserManualLink(helpUrl);

  const renderUserManualLink = (
    className: string,
    onNavigate?: () => void,
    labelPrefix?: ReactNode
  ) => {
    const label = (
      <>
        {labelPrefix}
        {t('chrome.userManual')}
      </>
    );
    if (userManualLink.external) {
      return (
        <a
          href={userManualLink.href}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
          onClick={() => onNavigate?.()}
        >
          {label}
        </a>
      );
    }
    return (
      <Link href={userManualLink.href} className={className} onClick={() => onNavigate?.()}>
        {label}
      </Link>
    );
  };

  const showOverviewSection = canShowDashboardLink;
  const showDeliverySection = canShowProjectsLink || canShowPlanningLink;
  const showWorkLogsSection = canShowTimesheetLink || canShowExpensesLink || canShowCallRecordsLink || canShowWorkSummaryLink;
  const showServiceSection = canShowTicketsLink || canShowMemosLink;
  const showManagementSection =
    canShowCustomersOption ||
    canShowApplicationsOption ||
    canShowProductsOption ||
    canShowAnyApprovalsOption ||
    canShowDevSupportManagementOption;
  const showReportingSection = canShowReportsLink;
  const addonMenuItems = listMenus().filter((m) => {
    if (isCustomerUser) return false;
    if (!m.when) return true;
    try {
      return !!m.when(getAddonHostContext());
    } catch {
      return false;
    }
  });
  // reference version so React re-renders when registry changes
  void addonMenusVersion;
  const showExtensionsSection = addonMenuItems.length > 0;

  const canShowManagementMenu =
    !isCustomerUser &&
    (canShowCustomersOption ||
      canShowApplicationsOption ||
      canShowProductsOption ||
      canShowAnyApprovalsOption ||
      canShowDevSupportManagementOption);

  const shouldUseLeftSidebarRaw = navbarMenuLayout === 'left';
  const shouldUseLeftSidebar = toolsOnly ? false : shouldUseLeftSidebarRaw;

  // Mobile always uses floating overlay so content is not squeezed by a fixed rail
  const effectiveNavbarLeftMode: 'fixed' | 'floating' =
    isMobile && shouldUseLeftSidebar ? 'floating' : navbarLeftMode;
  const isFloatingMode = shouldUseLeftSidebar && effectiveNavbarLeftMode === 'floating';
  const shouldRenderLeftSidebarRaw = shouldUseLeftSidebar && (effectiveNavbarLeftMode === 'fixed' || isFloatingSidebarOpen);
  const shouldRenderLeftSidebar = toolsOnly ? false : shouldRenderLeftSidebarRaw;

  const isFixedCollapsedRail = shouldUseLeftSidebar && effectiveNavbarLeftMode === 'fixed' && navbarLeftCollapsed;
  const isHoverExpandedRail = isFixedCollapsedRail && isLeftSidebarHovered;
  const isSidebarEffectivelyCollapsed = !isFloatingMode && navbarLeftCollapsed && !isHoverExpandedRail;
  const topMobileNavItemClass =
    'flex items-center gap-3 px-4 py-3 rounded-lg text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium';

  const closeTopMobileNav = () => setIsTopMobileNavOpen(false);
  const sidebarItemClass = `flex items-center gap-2 px-3 py-1.5 rounded text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 overflow-hidden whitespace-nowrap`;
  const sidebarSectionHeaderClass = 'px-3 h-5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';
  const renderSidebarSectionHeader = (title: string) => {
    if (isSidebarEffectivelyCollapsed) {
      return (
        <div className="px-3 h-5 flex items-center">
          <div className="h-px w-full bg-gray-200 dark:bg-gray-700" />
        </div>
      );
    }

    return (
      <div className={sidebarSectionHeaderClass}>
        <span>{title}</span>
        <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
      </div>
    );
  };

  const NavTimerIndicator = ({ centered = false }: { centered?: boolean }) => {
    const timerButtonClass = centered
      ? 'flex items-center gap-1.5 text-xs font-mono bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2.5 py-1.5 rounded-lg hover:bg-green-200 dark:hover:bg-green-900/50 transition-colors max-w-[420px]'
      : 'flex items-center gap-1.5 text-xs font-mono bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2.5 py-1.5 rounded-lg hover:bg-green-200 dark:hover:bg-green-900/50 transition-colors';

    return (
      <div className="flex items-center gap-1">
        {navTimer ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (navTimer?.TimerType === 'callRecord') {
                  router.push('/call-records');
                  return;
                }
                handleOpenNavTimerTaskDetail();
              }}
              className={timerButtonClass}
              title={navTimerTitle}
            >
              <span>⏱</span>
              {centered ? (
                <span className="max-w-[220px] truncate">{navTimerLabel}</span>
              ) : (
                <span className="hidden sm:inline max-w-[120px] truncate">{navTimerLabel}</span>
              )}
              <span className="font-bold">{navFormatElapsed(navTimerSeconds)}</span>
            </button>
            <button
              onClick={handleNavStopTimer}
              title={t('lit.stopTimerAndSaveTimeEntry')}
              className="text-xs px-2 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium"
            >
              ⏹
            </button>
            <button
              onClick={handleNavDiscardTimer}
              title={t('lit.discardTimerWithoutSaving')}
              className="text-xs px-2 py-1.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 rounded-lg transition-colors"
            >
              ✕
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={openNavStartTimerModal}
            className="flex items-center gap-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors animate-pulse ring-2 ring-red-300/70 dark:ring-red-900/70 shadow-[0_0_14px_rgba(239,68,68,0.45)] dark:shadow-[0_0_14px_rgba(248,113,113,0.35)] shrink-0"
            title={t('lit.noTimerRunningClickToStartTimer')}
          >
            <span>⏱</span>
            {centered ? (
              <span>{t('lit.noTimerRunningClickToStart')}</span>
            ) : (
              <span className="hidden sm:inline">{t('lit.noTimerRunningClickToStart')}</span>
            )}
          </button>
        )}
      </div>
    );
  };

  const toggleLeftSidebar = () => {
    if (isFloatingMode) {
      setIsFloatingSidebarOpen(prev => !prev);
      return;
    }

    const nextCollapsed = !navbarLeftCollapsed;
    setNavbarLeftCollapsed(nextCollapsed);
    saveNavbarPreference({ navbarLeftCollapsed: nextCollapsed });
  };

  const handleWorkMenuMouseEnter = () => {
    if (workMenuCloseTimeoutRef.current) {
      clearTimeout(workMenuCloseTimeoutRef.current);
      workMenuCloseTimeoutRef.current = null;
    }
    setWorkMenuOpen(true);
  };

  const handleWorkMenuMouseLeave = () => {
    if (workMenuCloseTimeoutRef.current) clearTimeout(workMenuCloseTimeoutRef.current);
    workMenuCloseTimeoutRef.current = setTimeout(() => {
      setWorkMenuOpen(false);
    }, 180);
  };

  const handleWorkLogsMenuMouseEnter = () => {
    if (workLogsMenuCloseTimeoutRef.current) {
      clearTimeout(workLogsMenuCloseTimeoutRef.current);
      workLogsMenuCloseTimeoutRef.current = null;
    }
    setWorkLogsMenuOpen(true);
  };

  const handleWorkLogsMenuMouseLeave = () => {
    if (workLogsMenuCloseTimeoutRef.current) clearTimeout(workLogsMenuCloseTimeoutRef.current);
    workLogsMenuCloseTimeoutRef.current = setTimeout(() => {
      setWorkLogsMenuOpen(false);
    }, 180);
  };

  const handleManagementMenuMouseEnter = () => {
    if (managementMenuCloseTimeoutRef.current) {
      clearTimeout(managementMenuCloseTimeoutRef.current);
      managementMenuCloseTimeoutRef.current = null;
    }
    setManagementMenuOpen(true);
  };

  const handleManagementMenuMouseLeave = () => {
    if (managementMenuCloseTimeoutRef.current) clearTimeout(managementMenuCloseTimeoutRef.current);
    managementMenuCloseTimeoutRef.current = setTimeout(() => {
      setManagementMenuOpen(false);
    }, 180);
  };

  return (
    <>
      {!toolsOnly && isFloatingMode && isFloatingSidebarOpen && (
        <div
          className="fixed inset-0 z-[65] bg-black/30"
          onClick={() => setIsFloatingSidebarOpen(false)}
        />
      )}

      {!toolsOnly && navbarMenuLayout === 'left' && effectiveNavbarLeftMode === 'fixed' && (
        <div
          className={`fixed top-0 left-0 z-[79] h-16 ${navbarLeftCollapsed ? 'w-16' : 'w-72'} bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700`}
        />
      )}

      {!toolsOnly && shouldRenderLeftSidebar && (
        <aside
          onMouseEnter={() => {
            if (isFixedCollapsedRail) setIsLeftSidebarHovered(true);
          }}
          onMouseLeave={() => {
            if (isFixedCollapsedRail) setIsLeftSidebarHovered(false);
          }}
          className={`${effectiveNavbarLeftMode === 'floating'
            ? 'fixed left-4 top-20 bottom-4 z-[70] rounded-xl border border-gray-200 dark:border-gray-700'
            : 'fixed left-0 top-16 bottom-0 z-[70] border-r border-gray-200 dark:border-gray-700'} ${isSidebarEffectivelyCollapsed ? (isHoverExpandedRail ? 'w-72' : 'w-16') : 'w-72'} bg-white dark:bg-gray-800 shadow-xl transition-all duration-200`}
        >
          <div className="h-full flex flex-col">
            <div className={`h-16 shrink-0 flex items-center ${isSidebarEffectivelyCollapsed ? 'justify-center' : 'justify-between'} px-3 border-b border-gray-200 dark:border-gray-700`}>
              {isSidebarEffectivelyCollapsed ? (
                <span className="text-gray-700 dark:text-gray-300">☰</span>
              ) : (
                <span className="font-semibold text-gray-900 dark:text-white">{t('lit.navigation')}</span>
              )}
            </div>

            <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {showOverviewSection && (
                <div>
                  {canShowDashboardLink && (
                    <Link href="/dashboard" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📊</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.dashboard')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showDeliverySection && (
                <div className={`${showOverviewSection ? 'mt-1.5 pt-1.5' : ''}`}>
                  {renderSidebarSectionHeader('Delivery')}
                  {canShowProjectsLink && (
                    <Link href="/projects" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📁</span>{!isSidebarEffectivelyCollapsed && <span>{t('common.projects')}</span>}
                    </Link>
                  )}
                  {canShowPlanningLink && (
                    <Link href="/planning" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📅</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.planning')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showWorkLogsSection && (
                <div className={`${showOverviewSection || showDeliverySection ? 'mt-1.5 pt-1.5' : ''}`}>
                  {renderSidebarSectionHeader(t('lit.workLogs2'))}
                  {canShowTimesheetLink && (
                    <Link href="/timesheet" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📝</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.timesheet')}</span>}
                    </Link>
                  )}
                  {canShowExpensesLink && (
                    <Link href="/expenses" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">💸</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.expenses')}</span>}
                    </Link>
                  )}
                  {canShowCallRecordsLink && (
                    <Link href="/call-records" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📞</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.callRecords')}</span>}
                    </Link>
                  )}
                  {canShowWorkSummaryLink && (
                    <Link href="/work-summary" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📚</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.workSummary')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showServiceSection && (
                <div className={`${showOverviewSection || showDeliverySection || showWorkLogsSection ? 'mt-1.5 pt-1.5' : ''}`}>
                  {renderSidebarSectionHeader('Service')}
                  {canShowTicketsLink && (
                    <Link href="/tickets" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">🎫</span>{!isSidebarEffectivelyCollapsed && <span>{t('common.tickets')}</span>}
                    </Link>
                  )}
                  {canShowMemosLink && (
                    <Link href="/memos" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📝</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.memos')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showManagementSection && (
                <div className={`${showOverviewSection || showDeliverySection || showWorkLogsSection || showServiceSection ? 'mt-1.5 pt-1.5' : ''}`}>
                  {renderSidebarSectionHeader('Management')}
                  {canShowCustomersOption && (
                    <Link href="/customers" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">🏢</span>{!isSidebarEffectivelyCollapsed && <span>{t('common.customers')}</span>}
                    </Link>
                  )}
                  {canShowApplicationsOption && (
                    <Link href="/applications" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">🧩</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.applications')}</span>}
                    </Link>
                  )}
                  {canShowProductsOption && (
                    <Link href="/products" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📦</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.products')}</span>}
                    </Link>
                  )}
                  {canShowAnyApprovalsOption && (
                    <Link href={approvalsMenuHref} className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">✅</span>{!isSidebarEffectivelyCollapsed && <span>{approvalsMenuLabel}</span>}
                    </Link>
                  )}
                  {canShowDevSupportManagementOption && (
                    <Link href="/dev-support" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">🛠️</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.devSupport')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showReportingSection && (
                <div className={`${showOverviewSection || showDeliverySection || showWorkLogsSection || showServiceSection || showManagementSection ? 'mt-1.5 pt-1.5' : ''}`}>
                  {renderSidebarSectionHeader('Reporting')}
                  {canShowReportsLink && (
                    <Link href="/reporting" className={sidebarItemClass} onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}>
                      <span className="w-5 text-center">📊</span>{!isSidebarEffectivelyCollapsed && <span>{t('nav.sectionReporting')}</span>}
                    </Link>
                  )}
                </div>
              )}

              {showExtensionsSection && (
                <div className="mt-1.5 pt-1.5">
                  {renderSidebarSectionHeader('Extensions')}
                  {addonMenuItems.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className={sidebarItemClass}
                      onClick={() => isFloatingMode && setIsFloatingSidebarOpen(false)}
                    >
                      <span className="w-5 text-center">🧩</span>
                      {!isSidebarEffectivelyCollapsed && <span>{item.label}</span>}
                    </Link>
                  ))}
                </div>
              )}
            </nav>

            <div className="p-2 border-t border-gray-200 dark:border-gray-700">
              {canShowDocsLink && shouldUseLeftSidebar && (
                <>
                  <button
                    type="button"
                    className={sidebarItemClass}
                    onClick={openDownloadsModal}
                  >
                    <span className="w-5 text-center">⬇️</span>{!isSidebarEffectivelyCollapsed && <span>{t('chrome.downloads')}</span>}
                  </button>
                  {userManualLink.external ? (
                    <a
                      href={userManualLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${sidebarItemClass} mb-2`}
                      onClick={() => {
                        if (isFloatingMode) setIsFloatingSidebarOpen(false);
                      }}
                    >
                      <span className="w-5 text-center">📘</span>
                      {!isSidebarEffectivelyCollapsed && <span>{t('chrome.userManual')}</span>}
                    </a>
                  ) : (
                    <Link
                      href={userManualLink.href}
                      className={`${sidebarItemClass} mb-2`}
                      onClick={() => {
                        if (isFloatingMode) setIsFloatingSidebarOpen(false);
                      }}
                    >
                      <span className="w-5 text-center">📘</span>
                      {!isSidebarEffectivelyCollapsed && <span>{t('chrome.userManual')}</span>}
                    </Link>
                  )}
                </>
              )}
              {!isSidebarEffectivelyCollapsed && (
                <p className="text-xs text-gray-500 dark:text-gray-400 px-1">Mode: {effectiveNavbarLeftMode === 'floating' ? t('lit.floating') : t('lit.fixed')}{isMobile && navbarLeftMode === 'fixed' ? ' (auto on mobile)' : ''}</p>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* outer nav stretches across entire header so background fills 100% */}
      <nav
        className={
          toolsOnly
            ? 'relative z-10 w-full bg-transparent shadow-none'
            : `sticky top-0 z-[80] w-full bg-white dark:bg-gray-800 shadow ${
                navbarMenuLayout === 'left' && effectiveNavbarLeftMode === 'fixed'
                  ? navbarLeftCollapsed
                    ? 'nav-top-compensate-left-collapsed'
                    : 'nav-top-compensate-left-expanded'
                  : ''
              }`
        }
      >
        {/* content not limited to max width so nav items span entire header */}
        <div className={toolsOnly ? 'w-full' : 'w-full px-2 sm:px-6 lg:px-8'}>
          <div
            className={
              toolsOnly
                ? 'relative flex min-h-10 w-full items-center gap-2'
                : 'relative flex justify-between items-center h-16 gap-2'
            }
          >
            {toolsOnly && leading != null && (
              <div className="relative z-20 min-w-0 shrink-0">{leading}</div>
            )}
            {toolsOnly && !isCustomerUser && (
              <>
                <div className="min-w-0 flex-1" aria-hidden />
                <div className="relative z-10 shrink-0">
                  <NavTimerIndicator centered />
                </div>
                <div className="min-w-0 flex-1" aria-hidden />
              </>
            )}
            {toolsOnly && isCustomerUser && <div className="min-w-0 flex-1" aria-hidden />}
            <div className={`flex items-center gap-2 sm:space-x-8 min-w-0 flex-1 ${toolsOnly ? 'hidden' : ''}`}>
              {shouldUseLeftSidebar && (
                <button
                  onClick={toggleLeftSidebar}
                  className="p-2 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0"
                  title={isFloatingMode ? (isFloatingSidebarOpen ? t('lit.hideMenu') : t('lit.showMenu')) : (navbarLeftCollapsed ? t('lit.showMenu') : t('lit.hideMenu'))}
                  aria-label={t('lit.toggleNavigationMenu')}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
              )}
              {!shouldUseLeftSidebar && (
                <button
                  type="button"
                  onClick={() => setIsTopMobileNavOpen((open) => !open)}
                  className="md:hidden p-2 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0"
                  title={isTopMobileNavOpen ? t('lit.hideMenu') : t('lit.showMenu')}
                  aria-label={t('lit.toggleNavigationMenu')}
                  aria-expanded={isTopMobileNavOpen}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {isTopMobileNavOpen ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                    )}
                  </svg>
                </button>
              )}
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {companyLogoUrl ? (
                  <img
                    src={companyLogoUrl}
                    alt={companyName || t('lit.companyLogo')}
                    className="w-8 h-8 rounded object-contain bg-white shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0">
                    {(companyName || 'PM').trim().charAt(0).toUpperCase() || 'P'}
                  </div>
                )}
                <h1
                  className={`text-base sm:text-xl font-bold text-gray-900 dark:text-white truncate ${
                    shouldUseLeftSidebar
                      ? 'hidden md:block max-w-[180px] lg:max-w-none'
                      : 'max-w-[100px] xs:max-w-[140px] sm:max-w-[220px] md:max-w-none'
                  }`}
                >
                  {companyName || 'Myelin'}
                </h1>
                {isDemoMode && (
                  <span
                    className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0"
                    title={t('lit.demoModeIsEnabled')}
                  >
                    {t('lit.demoMode')}
                  </span>
                )}
              </div>
              {!shouldUseLeftSidebar && (
              <div className="hidden md:flex space-x-4">
                {/* Dashboard */}
                {(isCustomerUser || (!isCustomerUser && (permissionsLoading || permissions?.canViewDashboard))) && (
                  <Link 
                    href="/dashboard" 
                    className="text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-2 rounded-md text-sm font-medium"
                  >
                    📊 Dashboard
                  </Link>
                )}

                {/* Work Dropdown (Projects & Planning) */}
                {!isCustomerUser && (permissionsLoading || permissions?.canViewProjects || permissions?.canManageProjects || permissions?.canCreateProjects || permissions?.canViewPlanning) && (
                  <NavDropdownMenu
                    menuRef={workMenuRef}
                    isOpen={workMenuOpen}
                    title={t('lit.work')}
                    onToggle={() => setWorkMenuOpen(!workMenuOpen)}
                    onMouseEnter={handleWorkMenuMouseEnter}
                    onMouseLeave={handleWorkMenuMouseLeave}
                    items={[
                      {
                        label: '📁 Projects',
                        href: '/projects',
                        visible: !!(permissionsLoading || permissions?.canViewProjects || permissions?.canManageProjects || permissions?.canCreateProjects),
                        onClick: () => setWorkMenuOpen(false),
                      },
                      {
                        label: '📅 Planning',
                        href: '/planning',
                        visible: !!(permissionsLoading || permissions?.canViewPlanning),
                        onClick: () => setWorkMenuOpen(false),
                      },
                    ]}
                  />
                )}

                {/* Work Logs Dropdown */}
                {!isCustomerUser && (
                  <NavDropdownMenu
                    menuRef={workLogsMenuRef}
                    isOpen={workLogsMenuOpen}
                    title={t('lit.workLogs')}
                    onToggle={() => setWorkLogsMenuOpen(!workLogsMenuOpen)}
                    onMouseEnter={handleWorkLogsMenuMouseEnter}
                    onMouseLeave={handleWorkLogsMenuMouseLeave}
                    items={[
                      {
                        label: '📝 Timesheet',
                        href: '/timesheet',
                        visible: true,
                        onClick: () => setWorkLogsMenuOpen(false),
                      },
                      {
                        label: '💸 Expenses',
                        href: '/expenses',
                        visible: canShowExpensesLink,
                        onClick: () => setWorkLogsMenuOpen(false),
                      },
                      {
                        label: '📞 Call Records',
                        href: '/call-records',
                        visible: true,
                        onClick: () => setWorkLogsMenuOpen(false),
                      },
                      {
                        label: '📚 Work Summary',
                        href: '/work-summary',
                        visible: true,
                        onClick: () => setWorkLogsMenuOpen(false),
                      },
                    ]}
                  />
                )}

                {/* Tickets */}
                {internalTicketsEnabled && (user?.isSupport || isCustomerUser || permissions?.canManageTickets || permissions?.canCreateTickets) && (
                    <Link 
                      href="/tickets" 
                      className="text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-2 rounded-md text-sm font-medium"
                    >
                      🎫 Tickets
                    </Link>
                )}

                {/* Memos */}
                {!isCustomerUser && memosEnabled && (
                  <Link 
                    href="/memos" 
                    className="text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-2 rounded-md text-sm font-medium"
                  >
                    📝 Memos
                  </Link>
                )}

                {/* Management Dropdown (Customers & Organizations) */}
                {canShowManagementMenu && (
                  <NavDropdownMenu
                    menuRef={managementMenuRef}
                    isOpen={managementMenuOpen}
                    title={t('lit.management')}
                    onToggle={() => setManagementMenuOpen(!managementMenuOpen)}
                    onMouseEnter={handleManagementMenuMouseEnter}
                    onMouseLeave={handleManagementMenuMouseLeave}
                    items={[
                      {
                        label: '🏢 Customers',
                        href: '/customers',
                        visible: !!canShowCustomersOption,
                        onClick: () => setManagementMenuOpen(false),
                      },
                      {
                        label: '🧩 Applications',
                        href: '/applications',
                        visible: !!canShowApplicationsOption,
                        onClick: () => setManagementMenuOpen(false),
                      },
                      {
                        label: '📦 Products',
                        href: '/products',
                        visible: !!canShowProductsOption,
                        onClick: () => setManagementMenuOpen(false),
                      },
                      {
                        label: `✅ ${approvalsMenuLabel}`,
                        href: approvalsMenuHref,
                        visible: !!canShowAnyApprovalsOption,
                        onClick: () => setManagementMenuOpen(false),
                      },
                      {
                        label: '🛠️ Dev Support',
                        href: '/dev-support',
                        visible: !!canShowDevSupportManagementOption,
                        onClick: () => setManagementMenuOpen(false),
                      },
                    ]}
                  />
                )}

                {/* Reports */}

                {!isCustomerUser && (permissionsLoading || permissions?.canViewReports || permissions?.canManageOrganizations || !!user?.isAdmin) && (
                  <Link
                    href="/reporting"
                    className="text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-2 rounded-md text-sm font-medium"
                  >
                    📊 Reporting
                  </Link>
                )}

                {showExtensionsSection && (
                  <NavDropdownMenu
                    menuRef={extensionsMenuRef}
                    isOpen={extensionsMenuOpen}
                    title="🧩 Extensions"
                    onToggle={() => setExtensionsMenuOpen(!extensionsMenuOpen)}
                    onMouseEnter={() => {
                      if (extensionsMenuCloseTimeoutRef.current) {
                        clearTimeout(extensionsMenuCloseTimeoutRef.current);
                        extensionsMenuCloseTimeoutRef.current = null;
                      }
                      setExtensionsMenuOpen(true);
                    }}
                    onMouseLeave={() => {
                      extensionsMenuCloseTimeoutRef.current = setTimeout(() => {
                        setExtensionsMenuOpen(false);
                      }, 150);
                    }}
                    items={addonMenuItems.map((item) => ({
                      label: `🧩 ${item.label}`,
                      href: item.href,
                      visible: true,
                      onClick: () => setExtensionsMenuOpen(false),
                    }))}
                  />
                )}
              </div>
              )}
            </div>

            {!isCustomerUser && shouldUseLeftSidebar && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[81] hidden md:block">
                <NavTimerIndicator centered />
              </div>
            )}

            <div className={`flex items-center gap-1.5 sm:gap-2 md:space-x-4 shrink-0 ${toolsOnly ? 'relative z-10' : ''}`}>
              {/* Global Search - Hidden for customer users */}
              {!isCustomerUser && (
              <div className="relative hidden sm:block" ref={searchRef}>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    onFocus={() => searchQuery.length >= 2 && setSearchOpen(true)}
                    placeholder={t('lit.search')}
                    className="w-40 md:w-48 lg:w-64 px-4 py-2 pl-10 text-sm bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
                  />
                  <svg 
                    className="absolute left-3 top-2.5 w-4 h-4 text-gray-400"
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  {isSearching && (
                    <div className="absolute right-3 top-2.5">
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
                
                {searchOpen && searchResults && (
                  <GlobalSearchResults
                    results={searchResults}
                    onResultClick={handleSearchResultClick}
                    internalTicketsEnabled={internalTicketsEnabled}
                    query={searchQuery}
                    isSearching={isSearching}
                    hasMore={searchHasMore}
                    onLoadMore={handleSearchLoadMore}
                  />
                )}
              </div>
              )}

              {/* Quick Actions Dropdown - Hidden for customer users */}
              {!isCustomerUser && (
              <div className="relative" ref={quickActionsRef}>
                <button
                  onClick={() => setQuickActionsOpen(!quickActionsOpen)}
                  title={t('lit.quickActionsCtrlQ')}
                  className="flex items-center space-x-1 px-2 sm:px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  <span className="hidden sm:inline">{t('lit.quickActions')}</span>
                  <svg 
                    className={`hidden sm:block w-4 h-4 transition-transform ${quickActionsOpen ? 'rotate-180' : ''}`}
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {quickActionsOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50">
                    {/*permissions?.canManageOrganizations && (
                      <button
                        onClick={() => openQuickAction('organization')}
                        className="flex items-center w-full px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <span className="mr-3">🏢</span> {t('lit.newOrganization')}
                      </button>
                    )*/}
                    {(permissions?.canManageProjects || permissions?.canCreateProjects) && (
                      <button
                        onClick={() => openQuickAction('project')}
                        title={t('lit.shortcutCtrl1')}
                        className="flex items-center w-full gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <span>📁</span>
                        <span>{t('lit.newProject')}</span>
                        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t('lit.ctrl1')}</span>
                      </button>
                    )}
                    {permissions?.canCreateCustomers && (
                      <button
                        onClick={() => openQuickAction('customer')}
                        title={t('lit.shortcutCtrl5')}
                        className="flex items-center w-full gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <span>🏢</span>
                        <span>{t('lit.addCustomer')}</span>
                        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t('lit.ctrl5')}</span>
                      </button>
                    )}
                    {(permissions?.canManageTasks || permissions?.canCreateTasks) && (
                      <button
                        onClick={() => openQuickAction('task')}
                        title={t('lit.shortcutCtrl2')}
                        className="flex items-center w-full gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <span>✅</span>
                        <span>{t('lit.newTask')}</span>
                        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t('lit.ctrl2')}</span>
                      </button>
                    )}
                    {(permissions?.canManageTasks || permissions?.canCreateTasks || permissions?.canManageTimeEntries) && (
                      <>
                        <hr className="my-1 border-gray-200 dark:border-gray-700" />
                        <button
                          onClick={() => openQuickAction('timeEntry')}
                          title={t('lit.shortcutCtrl3')}
                          className="flex items-center w-full gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          <span>⏱️</span>
                          <span>{t('lit.newTimeEntry')}</span>
                          <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t('lit.ctrl3')}</span>
                        </button>
                      </>
                    )}
                    {(user?.isSupport || permissions?.canManageTickets) && (
                      <button
                        onClick={() => openQuickAction('callRecord')}
                        title={t('lit.shortcutCtrl4')}
                        className="flex items-center w-full gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <span>📞</span>
                        <span>{t('lit.newCallRecord2')}</span>
                        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t('lit.ctrl4')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Timer indicator — inline when not toolsOnly; toolsOnly uses absolute center above */}
              {!toolsOnly && !isCustomerUser && (!shouldUseLeftSidebar || isMobile) && (
                <NavTimerIndicator />
              )}

              {/* Notifications Dropdown */}
              <div className="relative shrink-0" ref={notificationsRef}>
                <button
                  onClick={handleNotificationsClick}
                  className="relative p-2 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  title={t('nav.notifications')}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-medium">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-80 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50 max-h-96 overflow-hidden">
                    <div className="p-3 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                      <h3 className="font-semibold text-gray-900 dark:text-white">{t('nav.notifications')}</h3>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllAsRead}
                          className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {t('lit.markAllAsRead')}
                        </button>
                      )}
                    </div>
                    <div className="overflow-y-auto max-h-72">
                      {loadingNotifications ? (
                        <div className="p-4 text-center text-gray-500 dark:text-gray-400">{t('common.loading')}</div>
                      ) : notifications.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 dark:text-gray-400">
                          <span className="text-2xl">🔔</span>
                          <p className="mt-2">{t('lit.noNotificationsYet')}</p>
                        </div>
                      ) : (
                        notifications.map(notification => (
                          <div
                            key={notification.Id}
                            className={`p-3 border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer ${
                              !notification.IsRead ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                            }`}
                            onClick={() => {
                              if (!notification.IsRead) {
                                markAsRead(notification.Id);
                              }
                              // Customers cannot open internal task detail from the header
                              if (
                                !isCustomerUser &&
                                notification.RelatedTaskId &&
                                notification.RelatedProjectId
                              ) {
                                setNotificationsOpen(false);
                                openNavTaskDetail(Number(notification.RelatedProjectId), Number(notification.RelatedTaskId));
                                return;
                              }
                              if (notification.Link) {
                                setNotificationsOpen(false);
                                window.location.href = notification.Link;
                              }
                            }}
                          >
                            <div className="flex items-start gap-3">
                              <span className="text-lg">
                                {notification.Type === 'task_assigned' ? '📋' :
                                 notification.Type === 'ticket_created' ? '🎫' :
                                 notification.Type === 'ticket_assigned' ? '🎯' :
                                 notification.Type === 'ticket_developer' ? '👨‍💻' :
                                 notification.Type === 'ticket_status' ? '✅' :
                                 notification.Type === 'ticket_comment' ? '💬' :
                                 notification.Type === 'comment' ? '💬' :
                                 notification.Type === 'deadline' ? '⏰' :
                                 notification.Type === 'mention' ? '@' : '🔔'}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                  {notification.Title}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">
                                  {notification.Message}
                                </p>
                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                                  {new Date(notification.CreatedAt).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </p>
                              </div>
                              {!notification.IsRead && (
                                <span className="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0 mt-1.5"></span>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <div className="p-3 border-t border-gray-200 dark:border-gray-700">
                        <Link
                          href="/notifications"
                          className="block text-center text-sm text-blue-600 dark:text-blue-400 hover:underline"
                          onClick={() => setNotificationsOpen(false)}
                        >
                          {t('lit.viewAllNotifications')}
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* User Menu */}
              <div className="relative shrink-0" ref={dropdownRef}>
                <button
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  className={
                    toolsOnly
                      ? 'flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm font-medium text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)] sm:px-3'
                      : 'flex items-center space-x-1 sm:space-x-2 text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 px-1.5 sm:px-3 py-2 rounded-md text-sm font-medium'
                  }
                  title={user.firstName || user.username}
                  aria-label={t('chrome.userMenu')}
                >
                  <span className="hidden sm:inline">{user.firstName || user.username}</span>
                  <span
                    className={
                      toolsOnly
                        ? 'inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--pm-surface-2)] text-xs font-semibold sm:hidden'
                        : 'sm:hidden inline-flex h-7 w-7 items-center justify-center rounded-full bg-gray-200 dark:bg-gray-700 text-xs font-semibold'
                    }
                  >
                    {(user.firstName || user.username || 'U').trim().charAt(0).toUpperCase()}
                  </span>
                  <svg
                    className={`hidden sm:block w-4 h-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {dropdownOpen && toolsOnly && (
                  <div className="absolute right-0 z-50 mt-2 w-56 rounded-lg border border-[var(--pm-border)] bg-[var(--pm-panel)] py-1 shadow-lg">
                    <Link
                      href="/profile"
                      className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)]"
                      onClick={() => setDropdownOpen(false)}
                    >
                      <User size={16} className="shrink-0 text-[var(--pm-muted)]" />
                      {t('chrome.myProfile')}
                    </Link>
                    {!isCustomerUser && (
                      <>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)]"
                          onClick={openDownloadsModal}
                        >
                          <Download size={16} className="shrink-0 text-[var(--pm-muted)]" />
                          {t('chrome.downloads')}
                        </button>
                        {renderUserManualLink(
                          'flex items-center gap-2 px-4 py-2 text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)]',
                          () => setDropdownOpen(false),
                          <BookOpen size={16} className="shrink-0 text-[var(--pm-muted)]" />
                        )}
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)] disabled:opacity-60"
                          onClick={() => void openWhatsNewFromMenu()}
                          disabled={whatsNewLoading}
                        >
                          <Sparkles size={16} className="shrink-0 text-[var(--pm-muted)]" />
                          {t('chrome.whatsNew')}
                        </button>
                      </>
                    )}
                    {(!!user.isAdmin || permissions?.canManageUsers) && (
                      <>
                        <hr className="my-1 border-[var(--pm-border)]" />
                        <Link
                          href="/administration"
                          className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)]"
                          onClick={() => setDropdownOpen(false)}
                        >
                          <Settings size={16} className="shrink-0 text-[var(--pm-muted)]" />
                          {t('nav.administration')}
                        </Link>
                      </>
                    )}
                    <hr className="my-1 border-[var(--pm-border)]" />
                    <div className="px-4 py-2">
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--pm-muted)]">
                        {t('chrome.language')}
                      </p>
                      <select
                        className="mb-3 w-full rounded border border-[var(--pm-border)] bg-[var(--pm-surface)] px-2 py-1 text-xs text-[var(--pm-text)]"
                        value={locale}
                        onChange={(e) => setLocale(e.target.value as Locale)}
                        aria-label={t('chrome.language')}
                      >
                        {LOCALES.map((l) => (
                          <option key={l} value={l}>
                            {LOCALE_LABELS[l]}
                          </option>
                        ))}
                      </select>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pm-muted)]">
                        {t('chrome.theme')}
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setThemeMode(mode);
                              setThemeModeState(mode);
                            }}
                            aria-label={`Set theme to ${mode}`}
                            title={mode.charAt(0).toUpperCase() + mode.slice(1)}
                            className={`rounded border px-2 py-1 text-xs capitalize transition-colors ${
                              themeMode === mode
                                ? 'border-[var(--pm-accent)] bg-[var(--pm-accent)] text-[var(--pm-bg)]'
                                : 'border-[var(--pm-border)] bg-[var(--pm-surface)] text-[var(--pm-text)] hover:bg-[var(--pm-surface-2)]'
                            }`}
                          >
                            {mode === 'light' ? '☀️' : mode === 'dark' ? '🌙' : '💻'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <ThemePalettePicker
                      themePalette={themePalette}
                      onChange={setThemePaletteState}
                      variant="synapse"
                    />
                    <ColorVisionPicker
                      colorVisionMode={colorVisionMode}
                      onChange={setColorVisionModeState}
                    />
                    <hr className="my-1 border-[var(--pm-border)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--pm-danger)] hover:bg-[var(--pm-surface-2)]"
                    >
                      <LogOut size={16} className="shrink-0" />
                      {t('auth.logOut')}
                    </button>
                  </div>
                )}

                {dropdownOpen && !toolsOnly && (
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50">
                    <Link
                      href="/profile"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      👤 {t('chrome.myProfile')}
                    </Link>
                    {!isCustomerUser && !shouldUseLeftSidebar && (
                      <>
                        <button
                          type="button"
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                          onClick={openDownloadsModal}
                        >
                          ⬇️ {t('chrome.downloads')}
                        </button>
                        {renderUserManualLink(
                          'block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700',
                          () => setDropdownOpen(false),
                          <>📘 </>
                        )}
                        <button
                          type="button"
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-60"
                          onClick={() => void openWhatsNewFromMenu()}
                          disabled={whatsNewLoading}
                        >
                          ✨ {t('chrome.whatsNew')}
                        </button>
                      </>
                    )}
                    {!isCustomerUser && !shouldUseLeftSidebar && (
                    <>
                    <Link
                      href="/timesheet"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      📝 {t('nav.timesheet')}
                    </Link>
                    {canShowExpensesLink && (
                    <Link
                      href="/expenses"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      💸 {t('nav.expenses')}
                    </Link>
                    )}
                    <Link
                      href="/call-records"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      📞 {t('nav.callRecords')}
                    </Link>
                    <Link
                      href="/work-summary"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      📚 {t('nav.workSummary')}
                    </Link>
                    </>
                    )}

                    {!isCustomerUser && (
                    <>
                    <Link
                      href="/dashboard"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      🏠 {t('pages.dashboard.overview')}
                    </Link>
                    </>
                    )}
                    {(!!user.isAdmin || permissions?.canManageUsers) && (
                    <>
                    <hr className="my-1 border-gray-200 dark:border-gray-700" />
                    <Link
                      href="/administration"
                      className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setDropdownOpen(false)}
                    >
                      ⚙️ {t('nav.administration')}
                    </Link>
                    </>
                    )}
                    <hr className="my-1 border-gray-200 dark:border-gray-700" />
                    <div className="px-4 py-2">
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                        {t('chrome.language')}
                      </p>
                      <select
                        className="mb-3 w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs text-gray-700 dark:text-gray-300"
                        value={locale}
                        onChange={(e) => setLocale(e.target.value as Locale)}
                        aria-label={t('chrome.language')}
                      >
                        {LOCALES.map((l) => (
                          <option key={l} value={l}>
                            {LOCALE_LABELS[l]}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
                        {t('chrome.theme')}
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                          <button
                            key={mode}
                            onClick={() => {
                              setThemeMode(mode);
                              setThemeModeState(mode);
                            }}
                            aria-label={`Set theme to ${mode}`}
                            title={mode.charAt(0).toUpperCase() + mode.slice(1)}
                            className={`px-2 py-1 text-xs rounded capitalize border transition-colors ${themeMode === mode
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700'
                              }`}
                          >
                            {mode === 'light' ? '☀️' : mode === 'dark' ? '🌙' : '💻'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <ThemePalettePicker
                      themePalette={themePalette}
                      onChange={setThemePaletteState}
                    />
                    <ColorVisionPicker
                      colorVisionMode={colorVisionMode}
                      onChange={setColorVisionModeState}
                    />
                    <hr className="my-1 border-gray-200 dark:border-gray-700" />
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        logout();
                      }}
                      className="block w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      🚪 {t('auth.logOut')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {!toolsOnly && !shouldUseLeftSidebar && isTopMobileNavOpen && (
        <>
          <div
            className="fixed inset-0 z-[70] bg-black/30 md:hidden"
            onClick={closeTopMobileNav}
            aria-hidden="true"
          />
          <div className="md:hidden sticky top-16 z-[75] w-full bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
            <nav className="px-3 py-3 space-y-1" aria-label={t('lit.mobilePrimary')}>
              {canShowDashboardLink && (
                <Link href="/dashboard" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📊</span><span>{t('nav.dashboard')}</span>
                </Link>
              )}
              {canShowProjectsLink && (
                <Link href="/projects" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📁</span><span>{t('common.projects')}</span>
                </Link>
              )}
              {canShowPlanningLink && (
                <Link href="/planning" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📅</span><span>{t('nav.planning')}</span>
                </Link>
              )}
              {canShowTimesheetLink && (
                <Link href="/timesheet" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📝</span><span>{t('nav.timesheet')}</span>
                </Link>
              )}
              {canShowExpensesLink && (
                <Link href="/expenses" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>💸</span><span>{t('nav.expenses')}</span>
                </Link>
              )}
              {canShowCallRecordsLink && (
                <Link href="/call-records" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📞</span><span>{t('nav.callRecords')}</span>
                </Link>
              )}
              {canShowWorkSummaryLink && (
                <Link href="/work-summary" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📚</span><span>{t('nav.workSummary')}</span>
                </Link>
              )}
              {canShowTicketsLink && (
                <Link href="/tickets" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>🎫</span><span>{t('common.tickets')}</span>
                </Link>
              )}
              {canShowMemosLink && (
                <Link href="/memos" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📝</span><span>{t('nav.memos')}</span>
                </Link>
              )}
              {canShowCustomersOption && (
                <Link href="/customers" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>🏢</span><span>{t('common.customers')}</span>
                </Link>
              )}
              {canShowApplicationsOption && (
                <Link href="/applications" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>🧩</span><span>{t('nav.applications')}</span>
                </Link>
              )}
              {canShowProductsOption && (
                <Link href="/products" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📦</span><span>{t('nav.products')}</span>
                </Link>
              )}
              {canShowAnyApprovalsOption && (
                <Link
                  href={approvalsMenuHref}
                  className={topMobileNavItemClass}
                  onClick={closeTopMobileNav}
                >
                  <span>✅</span><span>{approvalsMenuLabel}</span>
                </Link>
              )}
              {canShowDevSupportManagementOption && (
                <Link href="/dev-support" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>🛠️</span><span>{t('nav.devSupport')}</span>
                </Link>
              )}
              {canShowReportsLink && (
                <Link href="/reporting" className={topMobileNavItemClass} onClick={closeTopMobileNav}>
                  <span>📊</span><span>{t('nav.sectionReporting')}</span>
                </Link>
              )}
              {addonMenuItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className={topMobileNavItemClass}
                  onClick={closeTopMobileNav}
                >
                  <span>🧩</span>
                  <span>{item.label}</span>
                </Link>
              ))}
              {canShowDocsLink &&
                renderUserManualLink(topMobileNavItemClass, closeTopMobileNav, <span>📘</span>)}
            </nav>
          </div>
        </>
      )}

      {/* Quick Task Add Modal */}
      {navTaskModalState.show && (
        <>
          {navTaskModalState.isLoading && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 text-gray-700 dark:text-gray-300">
                {t('lit.loadingTaskDetails')}
              </div>
            </div>
          )}

          {!navTaskModalState.isLoading && navTaskModalState.error && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
                <div className="text-sm text-red-600 dark:text-red-400 mb-4">{navTaskModalState.error}</div>
                <div className="flex justify-end">
                  <button
                    onClick={handleCloseNavTaskModal}
                    className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                  >
                    {t('common.close')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!navTaskModalState.isLoading && !navTaskModalState.error && navTaskModalState.project && navTaskModalState.task && token && (
            <TaskDetailModal
              projectId={Number(navTaskModalState.project.Id)}
              organizationId={Number(navTaskModalState.project.OrganizationId)}
              task={navTaskModalState.task}
              project={navTaskModalState.project}
              tasks={navTaskModalState.tasks}
              onClose={handleCloseNavTaskModal}
              onSaved={async () => {
                await handleOpenNavTimerTaskDetail();
              }}
              token={token}
            />
          )}
        </>
      )}

      <TimerStartModal
        isOpen={showNavStartTimerModal}
        error={timerStartError}
        timerMode={timerStartMode}
        isLoadingTasks={isLoadingTimerStartTasks}
        isLoadingCallProjects={isLoadingTimerStartProjects}
        isLoadingCallTasks={isLoadingTimerStartCallTasks}
        tasks={timerStartTasks}
        organizations={timerStartOrganizations}
        projects={timerStartProjects}
        callTasks={timerStartCallTasks}
        selectedTaskId={timerStartTaskId}
        callForm={timerStartCallForm}
        startTime={timerStartTime}
        isStarting={isStartingTimer}
        onClose={closeNavStartTimerModal}
        onTimerModeChange={setTimerStartMode}
        onTaskChange={setTimerStartTaskId}
        onCallFormChange={(updates) => {
          if (Object.prototype.hasOwnProperty.call(updates, 'organizationId')) {
            const organizationId = updates.organizationId ?? '';
            setTimerStartCallForm((prev) => ({
              ...prev,
              ...updates,
              organizationId,
              projectId: '',
              taskId: '',
            }));
            setTimerStartProjects([]);
            setTimerStartCallTasks([]);
            if (organizationId) {
              void loadTimerStartProjectsForOrg(organizationId);
            }
            return;
          }

          if (Object.prototype.hasOwnProperty.call(updates, 'projectId')) {
            const projectId = updates.projectId ?? '';
            setTimerStartCallForm((prev) => ({
              ...prev,
              ...updates,
              projectId,
              taskId: '',
            }));
            setTimerStartCallTasks([]);
            if (projectId) {
              void loadTimerStartTasksForProject(projectId);
            }
            return;
          }

          setTimerStartCallForm((prev) => ({
            ...prev,
            ...updates,
          }));
        }}
        onStartTimeChange={setTimerStartTime}
        onStart={handleNavStartTimer}
      />

      {showQuickTaskModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {t('lit.selectProjectForNewTask')}
                </h2>
                <button
                  onClick={closeQuickTaskModal}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded">
                  {error}
                </div>
              )}

              <div className="space-y-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t('lit.chooseTheOrganizationAndProjectFirstTheTaskDetailsWillOpenInTheStandardTaskModal')}
                </p>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('common.organization')} <span className="text-red-500">*</span>
                  </label>
                  <SearchableSelect
                    value={selectedOrgId?.toString() || ''}
                    onChange={(value) => handleOrgChange(parseInt(value) || 0)}
                    options={organizations.map(org => ({ value: org.Id, label: org.Name }))}
                    placeholder={t('lit.selectOrganization2')}
                    emptyText={t('lit.selectOrganization2')}
                    disabled={isLoadingData}
                    autoSelectSingleOption
                  />
                </div>

                {/* Project */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('common.project')} <span className="text-red-500">*</span>
                  </label>
                  <SearchableSelect
                    value={taskForm.projectId}
                    onChange={(value) => {
                      setTaskForm(prev => ({ ...prev, projectId: value }));
                      const projectId = parseInt(value, 10);
                      if (projectId > 0) {
                        void openQuickTaskCreateDetails(projectId);
                      }
                    }}
                    options={projects.map(project => ({ value: project.Id, label: project.ProjectName }))}
                    placeholder={t('lit.selectProject')}
                    emptyText={t('lit.selectProject')}
                    disabled={!selectedOrgId || isLoadingData}
                    autoSelectSingleOption
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  onClick={closeQuickTaskModal}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {quickTaskCreateModalState.show && (
        <>
          {quickTaskCreateModalState.isLoading && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 text-gray-700 dark:text-gray-300">
                {t('lit.loadingTaskDetails')}
              </div>
            </div>
          )}

          {!quickTaskCreateModalState.isLoading && quickTaskCreateModalState.error && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[120]">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
                <div className="text-sm text-red-600 dark:text-red-400 mb-4">{quickTaskCreateModalState.error}</div>
                <div className="flex justify-end">
                  <button
                    onClick={handleCloseQuickTaskCreateDetails}
                    className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                  >
                    {t('common.close')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!quickTaskCreateModalState.isLoading && !quickTaskCreateModalState.error && quickTaskCreateModalState.project && token && (
            <TaskDetailModal
              projectId={Number(quickTaskCreateModalState.project.Id)}
              organizationId={Number(quickTaskCreateModalState.project.OrganizationId)}
              task={null}
              project={quickTaskCreateModalState.project}
              tasks={quickTaskCreateModalState.tasks}
              onClose={handleCloseQuickTaskCreateDetails}
              onSaved={handleQuickTaskCreateSaved}
              token={token}
            />
          )}
        </>
      )}

      {/* Organization Modal */}
      {activeModal === 'organization' && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {t('lit.newOrganization')}
                </h2>
                <button
                  onClick={closeAllModals}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-400 rounded">
                  {error}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('lit.organizationName')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={orgForm.name}
                    onChange={(e) => setOrgForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder={t('lit.enterOrganizationName')}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('common.description')}
                  </label>
                  <RichTextEditor
                    content={orgForm.description}
                    onChange={(html) => setOrgForm(prev => ({ ...prev, description: html }))}
                    placeholder={t('lit.enterDescription')}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  onClick={closeAllModals}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleSaveOrganization}
                  disabled={isSaving || !orgForm.name.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
                >
                  {isSaving ? 'Creating...' : t('lit.createOrganization')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Project Modal */}
      {activeModal === 'project' && (
        <ProjectFormModal
          project={null}
          onClose={closeAllModals}
          onSaved={() => {
            closeAllModals();
            if (window.location.pathname.includes('/projects')) {
              window.location.reload();
            }
          }}
          token={token || ''}
          canViewBudgetInfo={Boolean(permissions?.canViewBudgetInfo)}
        />
      )}

      <CustomerFormModal
        isOpen={activeModal === 'customer'}
        mode="create"
        initialValues={customerForm}
        organizations={customerOrganizations}
        supportUsers={customerSupportUsers}
        internalTicketsEnabled={internalTicketsEnabled}
        isSaving={isSaving}
        error={error}
        onClose={closeAllModals}
        onSubmit={handleSaveCustomer}
        token={token || ''}
      />

      <TimeEntryFormModal
        isOpen={activeModal === 'timeEntry'}
        token={token || ''}
        title={t('lit.newTimeEntry')}
        submitLabel={t('lit.createTimeEntry')}
        isSubmitting={isSaving}
        useOrganizationProjectTaskFlow
        onClose={closeAllModals}
        onSubmit={handleSaveTimeEntry}
      />

      <CallRecordFormModal
        isOpen={activeModal === 'callRecord'}
        token={token || ''}
        title={t('lit.newCallRecord')}
        submitLabel={t('lit.createCallRecord')}
        isSubmitting={isSaving}
        onClose={closeAllModals}
        onSubmit={handleSaveCallRecord}
      />

      <WhatsNewModal
        isOpen={showWhatsNewModal}
        mode="full"
        currentVersion={whatsNewCurrentVersion}
        entries={whatsNewEntries}
        onClose={() => setShowWhatsNewModal(false)}
      />

      {showDownloadsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('chrome.downloads')}</h3>
                <button
                  type="button"
                  onClick={() => setShowDownloadsModal(false)}
                  className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                  aria-label={t('common.close')}
                >
                  ✕
                </button>
              </div>

              {downloadsCatalogLoading && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{t('lit.checkingAvailablePackages')}</p>
              )}
              {downloadsCatalogError && (
                <p className="text-sm text-red-600 dark:text-red-400 mb-4">{downloadsCatalogError}</p>
              )}

              <section className="mb-6">
                <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
                  {t('lit.desktopApp')}
                </h4>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.desktop.win}
                    onClick={() => handleDesktopDownload('win')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">🪟</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.windows')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.desktop.win ? t('lit.windowsInstallerExe') : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.desktop.linux}
                    onClick={() => handleDesktopDownload('linux')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">🐧</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.linux')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.desktop.linux
                          ? t('lit.linuxAppImageDistros')
                          : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                </div>
              </section>

              <section className="mb-6">
                <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
                  {t('lit.ideExtensions')}
                </h4>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.ide.vscode}
                    onClick={() => handleIdeExtensionDownload('vscode')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">🧩</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.vsCodeCursor')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.ide.vscode ? t('lit.extensionVsix') : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.ide['vscode-addon-sdk']}
                    onClick={() => handleIdeExtensionDownload('vscode-addon-sdk')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">📦</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.vsCodeAddonSdk')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.ide['vscode-addon-sdk']
                          ? t('lit.addonSdkVsixHint')
                          : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.ide.rider}
                    onClick={() => handleIdeExtensionDownload('rider')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">🧠</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.jetbrainsRider')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.ide.rider ? t('lit.pluginPackageZip') : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!downloadsCatalog?.ide.visualstudio}
                    onClick={() => handleIdeExtensionDownload('visualstudio')}
                    className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                  >
                    <span className="text-xl">🟦</span>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{t('lit.visualStudio')}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {downloadsCatalog?.ide.visualstudio
                          ? t('lit.extensionVsix')
                          : t('lit.notAvailable')}
                      </p>
                    </div>
                  </button>
                </div>
              </section>

              <section>
                <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
                  {t('lit.browser')}
                </h4>
                <button
                  type="button"
                  disabled={!downloadsCatalog?.tampermonkey}
                  onClick={handleTampermonkeyInstall}
                  className="w-full flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                >
                  <span className="text-xl">🐒</span>
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{t('lit.tampermonkeyScript')}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {downloadsCatalog?.tampermonkey
                        ? t('lit.tampermonkeyInstallHint')
                        : t('lit.notAvailable')}
                    </p>
                  </div>
                </button>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
