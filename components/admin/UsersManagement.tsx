'use client';


import { useI18n } from '@/lib/i18n/provider';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { usersApi, User } from '@/lib/api/users';
import { getCustomers } from '@/lib/api/customers';
import { getApiUrl } from '@/lib/api/config';
import { COUNTRY_OPTIONS, getCountryName } from '@/lib/constants/countries';
import SearchableSelect from '@/components/SearchableSelect';
import CustomFieldsFormSection from '@/components/custom-fields/CustomFieldsFormSection';
import { CustomFieldValues, extractCustomFieldValues } from '@/lib/customFields';
import PasswordInput, { clearPasswordInput, readPasswordInput } from '@/components/PasswordInput';
import AddonModalChrome from '@/components/addons/AddonModalChrome';
import { bridgeStateFields } from '@/components/addons/formBridgeBindings';
import { runAddonSaveLifecycle } from '@/lib/addons/lifecycleEvents';

interface CustomerOption {
  Id: number;
  Name: string;
}

export default function UsersManagement() {
  const { t } = useI18n();

  const [users, setUsers] = useState<User[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [error, setError] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { user, token } = useAuth();
  const { permissions } = usePermissions();
  const router = useRouter();
  const [modalMessage, setModalMessage] = useState<{
    type: 'confirm';
    title: string;
    message: string;
    onConfirm?: () => void;
  } | null>(null);

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setModalMessage({ type: 'confirm', title, message, onConfirm });
  };

  const closeConfirmModal = () => {
    setModalMessage(null);
  };

  const handleModalConfirm = () => {
    if (modalMessage?.onConfirm) {
      modalMessage.onConfirm();
    }
    closeConfirmModal();
  };

  useEffect(() => {
    if (user && token) {
      loadUsers();
      loadCustomers();
    }
  }, [user, token]);

  const loadUsers = async () => {
    if (!token) return;
    
    try {
      setIsLoadingUsers(true);
      const response = await usersApi.getAll(token);
      setUsers(response.users);
      setError('');
    } catch (err: any) {
      setError(err.message || t('lit.failedToLoadUsers'));
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const loadCustomers = async () => {
    if (!token) return;
    
    try {
      const customerList = await getCustomers(token);
      setCustomers(customerList.map(c => ({ Id: c.Id, Name: c.Name })));
    } catch (err) {
      console.error('Failed to load customers:', err);
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUser(user);
    setShowEditModal(true);
  };

  const handleResetPassword = (user: User) => {
    setEditingUser(user);
    setShowPasswordModal(true);
  };

  const handleDeleteUser = async (id: number) => {
    if (!token) return;
    
    showConfirm(
      t('lit.deleteUser2'),
      'Are you sure you want to delete this user? This action cannot be undone.',
      async () => {
        try {
          await usersApi.delete(id, token);
          await loadUsers();
        } catch (err: any) {
          setError(err.message || t('lit.failedToDeleteUser'));
        }
      }
    );
  };

  const handleModalClose = () => {
    setShowEditModal(false);
    setShowPasswordModal(false);
    setShowCreateModal(false);
    setEditingUser(null);
  };

  const handleUserSaved = () => {
    handleModalClose();
    loadUsers();
  };

  const handleViewDetails = (userId: number) => {
    router.push(`/users/${userId}`);
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (!normalizedSearch) return true;

    const fullName = `${u.FirstName || ''} ${u.LastName || ''}`.trim().toLowerCase();
    const customerName = (u.CustomerName || '').toLowerCase();
    const countryName = getCountryName(u.CountryCode).toLowerCase();
    const countryCode = (u.CountryCode || '').toLowerCase();
    const jiraId = (u.JiraId || '').toLowerCase();

    return (
      u.Username.toLowerCase().includes(normalizedSearch) ||
      (u.Email || '').toLowerCase().includes(normalizedSearch) ||
      fullName.includes(normalizedSearch) ||
      customerName.includes(normalizedSearch) ||
      countryName.includes(normalizedSearch) ||
      countryCode.includes(normalizedSearch) ||
      jiraId.includes(normalizedSearch)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const pagedUsers = filteredUsers.slice(startIndex, startIndex + pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  return (
    <div className="space-y-3 p-4 sm:p-6">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 lg:max-w-xl">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('lit.searchByUsernameEmailNameCustomerCountryOrJiraId')}
            className="w-full rounded-md border border-[var(--pm-border)] bg-[var(--pm-panel)] px-3 py-1.5 text-sm text-[var(--pm-text)] outline-none placeholder:text-[var(--pm-muted)] focus:border-[var(--pm-accent)]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--pm-muted)]">
            <span className="whitespace-nowrap">{t('lit.rows')}</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-9 rounded-md border border-[var(--pm-border)] bg-[var(--pm-panel)] px-2 text-sm text-[var(--pm-text)] outline-none focus:border-[var(--pm-accent)]"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
          {(user?.isAdmin || permissions?.canManageUsers) && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700"
            >
              <span className="text-base leading-none">+</span>
              {t('lit.createUser')}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded border border-red-400 bg-red-100 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </div>
      )}

      {isLoadingUsers ? (
        <div className="flex h-40 items-center justify-center text-sm text-[var(--pm-muted)]">
          {t('lit.loadingUsers')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--pm-border)] bg-[var(--pm-surface)]">
          <table className="min-w-full divide-y divide-[var(--pm-border)]">
            <thead className="bg-[var(--pm-panel)]">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('common.user')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('auth.email')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('lit.jiraId')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('common.type')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('lit.role')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('lit.teamLeader')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('lit.country')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('common.status')}
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-[var(--pm-muted)]">
                  {t('lit.created')}
                </th>
                <th scope="col" className="relative px-3 py-2">
                  <span className="sr-only">{t('common.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pm-border)]">
              {pagedUsers.map((u) => (
                <tr
                  key={u.Id}
                  className={`hover:bg-[var(--pm-panel)] ${
                    (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'customer'
                      ? 'bg-orange-50/30 dark:bg-orange-900/10'
                      : ''
                  }`}
                >
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="flex items-center">
                      <div
                        className={`mr-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium ${
                          (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'customer'
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-400'
                            : (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'fictitious'
                              ? 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400'
                        }`}
                      >
                        {(u.FirstName || u.Username || '?').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-[var(--pm-text)]">{u.Username}</div>
                        {(u.FirstName || u.LastName) && (
                          <div className="text-xs text-[var(--pm-muted)]">
                            {u.FirstName} {u.LastName}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm text-[var(--pm-text)]">{u.Email}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm text-[var(--pm-muted)]">{u.JiraId || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {(u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'customer' ? (
                      <div>
                        <span className="inline-flex rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800 dark:bg-orange-900/30 dark:text-orange-400">
                          {t('common.customer')}
                        </span>
                        <div className="mt-0.5 text-[11px] text-[var(--pm-muted)]">{u.CustomerName}</div>
                      </div>
                    ) : (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'fictitious' ? (
                      <span className="inline-flex rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-800 dark:bg-gray-700 dark:text-gray-300">
                        {t('lit.fictitious')}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                        {t('lit.internal')}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {(u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'customer' ? (
                      <span className="text-[var(--pm-muted)]">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {!!u.IsAdmin && (
                          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800 dark:bg-purple-900/30 dark:text-purple-400">
                            {t('nav.sectionAdmin')}
                          </span>
                        )}
                        {!!u.IsDeveloper && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                            {t('lit.developer')}
                          </span>
                        )}
                        {!!u.IsSupport && (
                          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-800 dark:bg-teal-900/30 dark:text-teal-400">
                            {t('lit.support')}
                          </span>
                        )}
                        {!!u.IsManager && (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400">
                            {t('lit.manager')}
                          </span>
                        )}
                        {!u.IsAdmin && !u.IsDeveloper && !u.IsSupport && !u.IsManager && (
                          <span className="text-[var(--pm-muted)]">—</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm text-[var(--pm-muted)]">
                    {u.TeamLeaderName || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm text-[var(--pm-muted)]">
                    {u.CountryCode ? (
                      <div>
                        <span>
                          {getCountryName(u.CountryCode)} ({u.CountryCode})
                        </span>
                        {u.RegionCode && (
                          <div className="mt-0.5 text-[11px] text-[var(--pm-muted)]">{u.RegionCode}</div>
                        )}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                        u.IsActive
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                          : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                      }`}
                    >
                      {u.IsActive ? t('lit.active2') : t('lit.inactive')}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm tabular-nums text-[var(--pm-muted)]">
                    {new Date(u.CreatedAt).toLocaleDateString()}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-sm font-medium">
                    <div className="flex min-w-[8rem] items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleViewDetails(u.Id)}
                        title={t('lit.viewUserDetails')}
                        aria-label={t('lit.viewUserDetails')}
                        className="rounded p-1.5 text-[var(--pm-muted)] transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5s8.268 2.943 9.542 7c-1.274 4.057-5.065 7-9.542 7S3.732 16.057 2.458 12z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditUser(u)}
                        title={t('lit.editUser')}
                        aria-label={t('lit.editUser')}
                        className="rounded p-1.5 text-[var(--pm-muted)] transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 113 3L12 14l-4 1 1-4 7.5-7.5z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetPassword(u)}
                        title={t('auth.resetTitle')}
                        aria-label={t('auth.resetTitle')}
                        className="rounded p-1.5 text-[var(--pm-muted)] transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a4 4 0 11-7.75 1.5L3 12.75V15h2.25v2.25H7.5V15h2.25l1.5-1.5A4 4 0 0115 7z" />
                        </svg>
                      </button>
                      {u.Id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.Id)}
                          title={t('lit.deleteUser')}
                          aria-label={t('lit.deleteUser')}
                          className="rounded p-1.5 text-[var(--pm-muted)] transition-colors hover:text-red-600 dark:hover:text-red-400"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!isLoadingUsers && (
        <div className="flex flex-col gap-2 text-xs text-[var(--pm-muted)] sm:flex-row sm:items-center sm:justify-between">
          <div>
            Showing {filteredUsers.length === 0 ? 0 : startIndex + 1} to{' '}
            {Math.min(startIndex + pageSize, filteredUsers.length)} of {filteredUsers.length} users
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={safeCurrentPage <= 1}
              className="h-8 rounded-md border border-[var(--pm-border)] bg-[var(--pm-panel)] px-3 text-xs font-medium text-[var(--pm-text)] transition-colors hover:bg-[var(--pm-surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('common.previous')}
            </button>
            <span>
              Page {safeCurrentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={safeCurrentPage >= totalPages}
              className="h-8 rounded-md border border-[var(--pm-border)] bg-[var(--pm-panel)] px-3 text-xs font-medium text-[var(--pm-text)] transition-colors hover:bg-[var(--pm-surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('common.next')}
            </button>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateModal && (
        <CreateUserModal
          onClose={handleModalClose}
          onUserCreated={handleUserSaved}
          token={token!}
          customers={customers}
          allUsers={users}
        />
      )}

      {/* Edit User Modal */}
      {showEditModal && editingUser && (
        <EditUserModal
          user={editingUser}
          onClose={handleModalClose}
          onUserUpdated={handleUserSaved}
          token={token!}
          customers={customers}
          allUsers={users}
        />
      )}

      {/* Reset Password Modal */}
      {showPasswordModal && editingUser && (
        <ResetPasswordModal
          user={editingUser}
          onClose={handleModalClose}
          onPasswordReset={handleModalClose}
          token={token!}
        />
      )}
      
      {/* Confirm Modal */}
      {modalMessage && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-start mb-4">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="ml-3 flex-1">
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                    {modalMessage.title}
                  </h3>
                  <div className="mt-2 text-sm text-gray-700 dark:text-gray-300">
                    {modalMessage.message}
                  </div>
                </div>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={closeConfirmModal}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleModalConfirm}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Create User Modal Component
function CreateUserModal({ 
  onClose, 
  onUserCreated, 
  token,
  customers,
  allUsers
}: { 
  onClose: () => void; 
  onUserCreated: () => void; 
  token: string;
  customers: CustomerOption[];
  allUsers: User[];
}) {
  const { t } = useI18n();

  const countryOptions = COUNTRY_OPTIONS.map((country) => ({
    value: country.code,
    label: `${country.name} (${country.code})`
  }));
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    userType: 'internal' as 'internal' | 'customer' | 'fictitious',
    firstName: '',
    lastName: '',
    isAdmin: false,
    isDeveloper: false,
    isSupport: false,
    isManager: false,
    isActive: true,
    customerId: '',
    teamLeaderId: '',
    countryCode: '',
    regionCode: '',
    jiraId: '',
    workHoursMonday: '8',
    workHoursTuesday: '8',
    workHoursWednesday: '8',
    workHoursThursday: '8',
    workHoursFriday: '8',
    workHoursSaturday: '0',
    workHoursSunday: '0',
    hourlyRate: '',
    annualVacationDays: '22',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [availableRegions, setAvailableRegions] = useState<{ code: string; name: string }[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldValues>({});
  const passwordRef = useRef<HTMLInputElement>(null);

  const loadAvailableRegions = async (cc: string) => {
    if (!token || !cc) { setAvailableRegions([]); return; }
    try {
      const res = await fetch(`${getApiUrl()}/api/holidays/regions/${cc}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableRegions(data.regions || []);
      } else {
        setAvailableRegions([]);
      }
    } catch {
      setAvailableRegions([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (formData.userType === 'customer' && !formData.customerId) {
      setError(t('lit.pleaseSelectACustomerForCustomerUserType'));
      setIsLoading(false);
      return;
    }

    try {
      await runAddonSaveLifecycle(
        'user',
        {
          created: true,
          mode: 'create',
          user: { username: formData.username, userType: formData.userType },
        },
        () =>
          usersApi.create({
            username: formData.username,
            email: formData.email || undefined,
            userType: formData.userType,
            password: formData.userType === 'fictitious' ? undefined : readPasswordInput(passwordRef),
            firstName: formData.firstName || undefined,
            lastName: formData.lastName || undefined,
            isAdmin: formData.isAdmin,
            isDeveloper: formData.isDeveloper,
            isSupport: formData.isSupport,
            isManager: formData.isManager,
            isActive: formData.isActive,
            customerId: formData.customerId ? parseInt(formData.customerId) : undefined,
            teamLeaderId: formData.teamLeaderId ? parseInt(formData.teamLeaderId) : null,
            countryCode: formData.countryCode || null,
            regionCode: formData.regionCode || null,
            jiraId: formData.jiraId || null,
            workHoursMonday: parseFloat(formData.workHoursMonday),
            workHoursTuesday: parseFloat(formData.workHoursTuesday),
            workHoursWednesday: parseFloat(formData.workHoursWednesday),
            workHoursThursday: parseFloat(formData.workHoursThursday),
            workHoursFriday: parseFloat(formData.workHoursFriday),
            workHoursSaturday: parseFloat(formData.workHoursSaturday),
            workHoursSunday: parseFloat(formData.workHoursSunday),
            hourlyRate: formData.hourlyRate ? parseFloat(formData.hourlyRate) : null,
            annualVacationDays: parseFloat(formData.annualVacationDays || '0') || 0,
            customFields,
          }, token)
      );
      clearPasswordInput(passwordRef);
      onUserCreated();
    } catch (err: any) {
      setError(err.message || t('lit.failedToCreateUser'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full h-[calc(100vh-2rem)] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t('lit.createUser')}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-2xl"
            >
              ×
            </button>
          </div>

          <AddonModalChrome
            target="user.form"
            context={{ mode: 'create' }}
            formFields={bridgeStateFields(
              () => formData,
              setFormData,
              [
                { name: 'username', key: 'username', cast: (v) => String(v ?? '') },
                { name: 'email', key: 'email', cast: (v) => String(v ?? '') },
                { name: 'displayName', key: 'firstName', cast: (v) => String(v ?? '') },
              ]
            )}
          />

          {error && (
            <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-400 rounded">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.username')}
                </label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Email {formData.userType !== 'fictitious' ? '*' : '(Optional)'}
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required={formData.userType !== 'fictitious'}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.userType')}
              </label>
              <select
                value={formData.userType}
                onChange={(e) => {
                  const nextType = e.target.value as 'internal' | 'customer' | 'fictitious';
                  setFormData({
                    ...formData,
                    userType: nextType,
                    customerId: nextType === 'customer' ? formData.customerId : ''
                  });
                }}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="internal">{t('lit.internalUser')}</option>
                <option value="customer">{t('lit.customerUser')}</option>
                <option value="fictitious">{t('lit.fictitiousUser')}</option>
              </select>
              {formData.userType === 'fictitious' && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t('lit.fictitiousUsersAreResourcesForPlanningAndDoNotReceiveEmailAlerts')}
                </p>
              )}
            </div>

            {formData.userType !== 'fictitious' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.password')}
                </label>
                <PasswordInput
                  ref={passwordRef}
                  name="password"
                  required
                  autoComplete="new-password"
                  preventAutofill
                />
              </div>
            ) : (
              <div className="p-3 bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-600 rounded-lg text-sm text-gray-600 dark:text-gray-300">
                {t('lit.passwordIsNotRequiredForFictitiousUsers')}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.firstName2')}
                </label>
                <input
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.lastName2')}
                </label>
                <input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.jiraId')}
              </label>
              <input
                type="text"
                value={formData.jiraId}
                onChange={(e) => setFormData({ ...formData, jiraId: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Customer {formData.userType === 'customer' ? '*' : '(Optional)'}
              </label>
              <select
                value={formData.customerId}
                onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                required={formData.userType === 'customer'}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">{t('lit.noCustomer')}</option>
                {customers.map((c) => (
                  <option key={c.Id} value={c.Id}>{c.Name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.hourlyRate2')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(for budget calculations)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.hourlyRate}
                  onChange={(e) => setFormData({ ...formData, hourlyRate: e.target.value })}
                  className="w-full pl-7 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.annualVacationDays')}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={formData.annualVacationDays}
                onChange={(e) => setFormData({ ...formData, annualVacationDays: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('lit.roles')}
              </label>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isAdmin}
                    onChange={(e) => setFormData({ ...formData, isAdmin: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('nav.sectionAdmin')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isDeveloper}
                    onChange={(e) => setFormData({ ...formData, isDeveloper: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.developer')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isSupport}
                    onChange={(e) => setFormData({ ...formData, isSupport: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.support')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isManager}
                    onChange={(e) => setFormData({ ...formData, isManager: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.manager')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('common.active')}</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.teamLeader')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(approves time entries)</span>
              </label>
              <select
                value={formData.teamLeaderId}
                onChange={(e) => setFormData({ ...formData, teamLeaderId: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">{t('lit.noTeamLeader')}</option>
                {allUsers.filter(u => (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'internal').map(u => (
                  <option key={u.Id} value={u.Id}>
                    {u.FirstName && u.LastName ? `${u.FirstName} ${u.LastName} (@${u.Username})` : u.Username}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.country')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(used for holiday calendar)</span>
              </label>
              <SearchableSelect
                value={formData.countryCode}
                onChange={(value) => {
                  setFormData({ ...formData, countryCode: value, regionCode: '' });
                  loadAvailableRegions(value);
                }}
                options={countryOptions}
                placeholder={t('lit.country')}
                emptyText={t('lit.noCountrySelected')}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.regionSubdivision')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(regional holidays)</span>
              </label>
              {availableRegions.length > 0 ? (
                <select
                  value={formData.regionCode}
                  onChange={(e) => setFormData({ ...formData, regionCode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">— National (no region) —</option>
                  {availableRegions.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-gray-400 dark:text-gray-500 italic">
                  {formData.countryCode ? t('lit.noRegionalHolidaysConfiguredForThisCountry') : t('lit.selectACountryFirst')}
                </p>
              )}
            </div>

            <CustomFieldsFormSection
              tableName="Users"
              token={token}
              values={customFields}
              onChange={setCustomFields}
            />

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {isLoading ? 'Creating...' : t('lit.createUser')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// Edit User Modal Component
function EditUserModal({ 
  user, 
  onClose, 
  onUserUpdated, 
  token,
  customers,
  allUsers
}: { 
  user: User; 
  onClose: () => void; 
  onUserUpdated: () => void; 
  token: string;
  customers: CustomerOption[];
  allUsers: User[];
}) {
  const { t } = useI18n();

  const countryOptions = COUNTRY_OPTIONS.map((country) => ({
    value: country.code,
    label: `${country.name} (${country.code})`
  }));
  const [formData, setFormData] = useState({
    username: user.Username,
    email: user.Email,
    userType: (user.UserType as 'internal' | 'customer' | 'fictitious') || (user.CustomerId ? 'customer' : 'internal'),
    firstName: user.FirstName || '',
    lastName: user.LastName || '',
    isAdmin: !!user.IsAdmin,
    isDeveloper: !!user.IsDeveloper,
    isSupport: !!user.IsSupport,
    isManager: !!user.IsManager,
    isActive: !!user.IsActive,
    customerId: user.CustomerId?.toString() || '',
    teamLeaderId: user.TeamLeaderId?.toString() || '',
    countryCode: user.CountryCode || '',
    regionCode: user.RegionCode || '',
    jiraId: user.JiraId || '',
    workHoursMonday: user.WorkHoursMonday?.toString() || '8',
    workHoursTuesday: user.WorkHoursTuesday?.toString() || '8',
    workHoursWednesday: user.WorkHoursWednesday?.toString() || '8',
    workHoursThursday: user.WorkHoursThursday?.toString() || '8',
    workHoursFriday: user.WorkHoursFriday?.toString() || '8',
    workHoursSaturday: user.WorkHoursSaturday?.toString() || '0',
    workHoursSunday: user.WorkHoursSunday?.toString() || '0',
    hourlyRate: user.HourlyRate?.toString() || '',
    annualVacationDays: user.AnnualVacationDays?.toString() || '22',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [availableRegions, setAvailableRegions] = useState<{ code: string; name: string }[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => extractCustomFieldValues(user));

  const loadAvailableRegions = async (cc: string) => {
    if (!token || !cc) { setAvailableRegions([]); return; }
    try {
      const res = await fetch(`${getApiUrl()}/api/holidays/regions/${cc}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableRegions(data.regions || []);
      } else {
        setAvailableRegions([]);
      }
    } catch {
      setAvailableRegions([]);
    }
  };

  useEffect(() => { loadAvailableRegions(user.CountryCode || ''); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (formData.userType === 'customer' && !formData.customerId) {
      setError(t('lit.pleaseSelectACustomerForCustomerUserType'));
      setIsLoading(false);
      return;
    }

    try {
      await runAddonSaveLifecycle(
        'user',
        {
          created: false,
          mode: 'edit',
          user: { id: user.Id, username: formData.username, userType: formData.userType },
        },
        () =>
          usersApi.update(user.Id, {
            username: formData.username,
            email: formData.email || undefined,
            userType: formData.userType,
            firstName: formData.firstName || undefined,
            lastName: formData.lastName || undefined,
            isAdmin: formData.isAdmin,
            isDeveloper: formData.isDeveloper,
            isSupport: formData.isSupport,
            isManager: formData.isManager,
            isActive: formData.isActive,
            customerId: formData.customerId ? parseInt(formData.customerId) : undefined,
            teamLeaderId: formData.teamLeaderId ? parseInt(formData.teamLeaderId) : null,
            countryCode: formData.countryCode || null,
            regionCode: formData.regionCode || null,
            jiraId: formData.jiraId || null,
            workHoursMonday: parseFloat(formData.workHoursMonday),
            workHoursTuesday: parseFloat(formData.workHoursTuesday),
            workHoursWednesday: parseFloat(formData.workHoursWednesday),
            workHoursThursday: parseFloat(formData.workHoursThursday),
            workHoursFriday: parseFloat(formData.workHoursFriday),
            workHoursSaturday: parseFloat(formData.workHoursSaturday),
            workHoursSunday: parseFloat(formData.workHoursSunday),
            hourlyRate: formData.hourlyRate ? parseFloat(formData.hourlyRate) : null,
            annualVacationDays: parseFloat(formData.annualVacationDays || '0') || 0,
            customFields,
          }, token)
      );
      onUserUpdated();
    } catch (err: any) {
      setError(err.message || t('lit.failedToUpdateUser'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full h-[calc(100vh-2rem)] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t('lit.editUser2')}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-2xl"
            >
              ×
            </button>
          </div>

          <AddonModalChrome
            target="user.form"
            context={{ mode: 'edit', user: { id: user.Id, username: user.Username } }}
            formFields={bridgeStateFields(
              () => formData,
              setFormData,
              [
                { name: 'username', key: 'username', cast: (v) => String(v ?? '') },
                { name: 'email', key: 'email', cast: (v) => String(v ?? '') },
                { name: 'displayName', key: 'firstName', cast: (v) => String(v ?? '') },
              ]
            )}
          />

          {error && (
            <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-400 rounded">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.username')}
                </label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Email {formData.userType !== 'fictitious' ? '*' : '(Optional)'}
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required={formData.userType !== 'fictitious'}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.userType')}
              </label>
              <select
                value={formData.userType}
                onChange={(e) => {
                  const nextType = e.target.value as 'internal' | 'customer' | 'fictitious';
                  setFormData({
                    ...formData,
                    userType: nextType,
                    customerId: nextType === 'customer' ? formData.customerId : ''
                  });
                }}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="internal">{t('lit.internalUser')}</option>
                <option value="customer">{t('lit.customerUser')}</option>
                <option value="fictitious">{t('lit.fictitiousUser')}</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.firstName2')}
                </label>
                <input
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('lit.lastName2')}
                </label>
                <input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.jiraId')}
              </label>
              <input
                type="text"
                value={formData.jiraId}
                onChange={(e) => setFormData({ ...formData, jiraId: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Customer {formData.userType === 'customer' ? '*' : '(Optional)'}
              </label>
              <select
                value={formData.customerId}
                onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                required={formData.userType === 'customer'}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">{t('lit.noCustomer')}</option>
                {customers.map((c) => (
                  <option key={c.Id} value={c.Id}>{c.Name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.hourlyRate2')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(for budget calculations)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.hourlyRate}
                  onChange={(e) => setFormData({ ...formData, hourlyRate: e.target.value })}
                  className="w-full pl-7 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.annualVacationDays')}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={formData.annualVacationDays}
                onChange={(e) => setFormData({ ...formData, annualVacationDays: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.teamLeader')} 
              </label>
              <select
                value={formData.teamLeaderId}
                onChange={(e) => setFormData({ ...formData, teamLeaderId: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">{t('lit.noTeamLeader')}</option>
                {allUsers.filter(u => (u.UserType || (u.CustomerId ? 'customer' : 'internal')) === 'internal' && u.Id !== user.Id).map(u => (
                  <option key={u.Id} value={u.Id}>
                    {u.FirstName && u.LastName ? `${u.FirstName} ${u.LastName} (@${u.Username})` : u.Username}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.country')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(used for holiday calendar)</span>
              </label>
              <SearchableSelect
                value={formData.countryCode}
                onChange={(value) => {
                  setFormData({ ...formData, countryCode: value, regionCode: '' });
                  loadAvailableRegions(value);
                }}
                options={countryOptions}
                placeholder={t('lit.country')}
                emptyText={t('lit.noCountrySelected')}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.regionSubdivision')}
                <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(regional holidays)</span>
              </label>
              {availableRegions.length > 0 ? (
                <select
                  value={formData.regionCode}
                  onChange={(e) => setFormData({ ...formData, regionCode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">— National (no region) —</option>
                  {availableRegions.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-gray-400 dark:text-gray-500 italic">
                  {formData.countryCode ? t('lit.noRegionalHolidaysConfiguredForThisCountry') : t('lit.selectACountryFirst')}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('lit.roles')}
              </label>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isAdmin}
                    onChange={(e) => setFormData({ ...formData, isAdmin: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('nav.sectionAdmin')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isDeveloper}
                    onChange={(e) => setFormData({ ...formData, isDeveloper: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.developer')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isSupport}
                    onChange={(e) => setFormData({ ...formData, isSupport: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.support')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isManager}
                    onChange={(e) => setFormData({ ...formData, isManager: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('lit.manager')}</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">{t('common.active')}</span>
                </label>
              </div>
            </div>

            <CustomFieldsFormSection
              tableName={t('lit.users')}
              token={token}
              values={customFields}
              onChange={setCustomFields}
            />

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {isLoading ? t('lit.saving') : t('lit.saveChanges')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// Reset Password Modal Component
function ResetPasswordModal({ 
  user, 
  onClose, 
  onPasswordReset, 
  token 
}: { 
  user: User; 
  onClose: () => void; 
  onPasswordReset: () => void; 
  token: string;
}) {
  const { t } = useI18n();

  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const newPassword = readPasswordInput(newPasswordRef);
    const confirmPassword = readPasswordInput(confirmPasswordRef);

    if (newPassword !== confirmPassword) {
      setError(t('lit.passwordsDoNotMatch'));
      return;
    }

    if (newPassword.length < 6) {
      setError(t('lit.passwordMustBeAtLeast6Characters'));
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      await usersApi.resetPassword(user.Id, newPassword, token);
      clearPasswordInput(newPasswordRef);
      clearPasswordInput(confirmPasswordRef);
      onPasswordReset();
    } catch (err: any) {
      setError(err.message || t('lit.failedToResetPassword2'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full max-h-[calc(100vh-2rem)] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t('lit.resetPassword')}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-2xl"
            >
              ×
            </button>
          </div>

          <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
            {t('lit.resettingPasswordFor')} <span className="font-medium text-gray-900 dark:text-white">{user.Username}</span>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-400 rounded">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.newPassword')}
              </label>
              <PasswordInput
                ref={newPasswordRef}
                name="newPassword"
                required
                autoComplete="new-password"
                preventAutofill
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('lit.confirmPassword')}
              </label>
              <PasswordInput
                ref={confirmPasswordRef}
                name="confirmPassword"
                required
                autoComplete="new-password"
                preventAutofill
              />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-yellow-600 hover:bg-yellow-700 disabled:bg-yellow-400 text-white px-6 py-3 rounded-lg transition-colors font-medium"
              >
                {isLoading ? 'Resetting...' : t('lit.resetPassword')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
