'use client';

import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/lib/i18n/provider';
import ConfirmAlertModal from '@/components/ConfirmAlertModal';
import {
  activateAddonVersion,
  deleteAddonVersion,
  disableAddon,
  disableAddonByKey,
  enableAddon,
  enableAddonByKey,
  listAddonUserAccess,
  listAddons,
  reloadDevAddons,
  removeAddon,
  setAddonUserAccess,
  uploadAddonZip,
  type AddonUserAccessEntry,
} from '@/lib/api/addons';

type AddonRow = Awaited<ReturnType<typeof listAddons>>['addons'][number];

export default function AddonsManagement() {
  const { t } = useI18n();
  const { token } = useAuth();
  const [addons, setAddons] = useState<AddonRow[]>([]);
  const [devMode, setDevMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{
    type: 'confirm' | 'alert';
    title: string;
    message: string;
    onConfirm?: () => void;
  } | null>(null);
  const [userAccessAddon, setUserAccessAddon] = useState<AddonRow | null>(null);
  const [userAccessRows, setUserAccessRows] = useState<AddonUserAccessEntry[]>([]);
  const [userAccessLoading, setUserAccessLoading] = useState(false);
  const [userAccessSearch, setUserAccessSearch] = useState('');
  const [userAccessBusyId, setUserAccessBusyId] = useState<number | null>(null);

  const refresh = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!token) return;
      if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const data = await listAddons(token);
        setAddons(data.addons);
        setDevMode(data.devMode);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('lit.failedToLoadAddons'));
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onUpload = async (file: File | null) => {
    if (!token || !file) return;
    try {
      await uploadAddonZip(token, file);
      await refresh({ silent: true });
    } catch (err) {
      setDialog({
        type: 'alert',
        title: t('lit.uploadFailed'),
        message: err instanceof Error ? err.message : t('lit.uploadFailed'),
      });
    }
  };

  const setActive = async (addon: AddonRow, next: boolean) => {
    if (!token) return;
    setBusyKey(addon.addonKey);
    setAddons((prev) =>
      prev.map((row) => (row.addonKey === addon.addonKey ? { ...row, isEnabled: next } : row))
    );
    try {
      if (next) {
        if (addon.id > 0) await enableAddon(token, addon.id);
        else await enableAddonByKey(token, addon.addonKey);
      } else if (addon.id > 0) {
        await disableAddon(token, addon.id);
      } else {
        await disableAddonByKey(token, addon.addonKey);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('myelin-addons-reload'));
      }
      await refresh({ silent: true });
    } catch (err) {
      setAddons((prev) =>
        prev.map((row) => (row.addonKey === addon.addonKey ? { ...row, isEnabled: !next } : row))
      );
      setDialog({
        type: 'alert',
        title: next ? t('lit.couldNotTurnActiveOn') : t('lit.couldNotTurnActiveOff'),
        message: err instanceof Error ? err.message : t('lit.updateFailed'),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const loadUserAccess = useCallback(
    async (addon: AddonRow, search?: string) => {
      if (!token) return;
      setUserAccessLoading(true);
      try {
        const data = await listAddonUserAccess(token, addon.addonKey, search);
        setUserAccessRows(data.users);
      } catch (err) {
        setDialog({
          type: 'alert',
          title: t('lit.couldNotLoadUserAccess'),
          message: err instanceof Error ? err.message : t('lit.couldNotLoadUserAccess'),
        });
      } finally {
        setUserAccessLoading(false);
      }
    },
    [token]
  );

  const openUserAccess = (addon: AddonRow) => {
    setUserAccessAddon(addon);
    setUserAccessSearch('');
    setUserAccessRows([]);
    void loadUserAccess(addon);
  };

  const toggleUserAccess = async (row: AddonUserAccessEntry, next: boolean) => {
    if (!token || !userAccessAddon) return;
    const addonKey = userAccessAddon.addonKey;
    setUserAccessBusyId(row.userId);
    setUserAccessRows((prev) =>
      prev.map((u) =>
        u.userId === row.userId ? { ...u, enabled: next, hasOverride: !next } : u
      )
    );
    setAddons((prev) =>
      prev.map((addon) => {
        if (addon.addonKey !== addonKey) return addon;
        const access = addon.userAccess || { enabled: 0, disabled: 0, disabledUsernames: [] };
        const disabledSet = new Set(access.disabledUsernames);
        if (next) disabledSet.delete(row.username);
        else disabledSet.add(row.username);
        const disabledUsernames = Array.from(disabledSet).sort((a, b) => a.localeCompare(b));
        const disabled = disabledUsernames.length;
        const total = access.enabled + access.disabled;
        return {
          ...addon,
          userAccess: {
            enabled: Math.max(0, total - disabled),
            disabled,
            disabledUsernames,
          },
        };
      })
    );
    try {
      await setAddonUserAccess(token, addonKey, row.userId, next);
    } catch (err) {
      setUserAccessRows((prev) =>
        prev.map((u) =>
          u.userId === row.userId
            ? { ...u, enabled: row.enabled, hasOverride: row.hasOverride }
            : u
        )
      );
      await refresh({ silent: true });
      setDialog({
        type: 'alert',
        title: t('lit.couldNotUpdateUserAccess'),
        message: err instanceof Error ? err.message : t('lit.updateFailed'),
      });
    } finally {
      setUserAccessBusyId(null);
    }
  };

  if (loading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.loadingAddons')}</p>;
  }

  return (
    <div className="w-full space-y-4">
      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
        <p>{t('lit.addonsAdminHint1')}</p>
        <p>{t('lit.addonsAdminHint2')}</p>
        <p>{t('lit.addonsAdminHint3')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700">
          {t('lit.uploadZip')}
          <input
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              void onUpload(file);
              e.target.value = '';
            }}
          />
        </label>
        {devMode && (
          <button
            type="button"
            className="inline-flex h-10 items-center rounded-lg border border-amber-400 bg-amber-50 px-4 text-sm font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
            onClick={() => {
              if (!token) return;
              void reloadDevAddons(token)
                .then(() => refresh({ silent: true }))
                .catch((err) =>
                  setDialog({
                    type: 'alert',
                    title: t('lit.reloadFailed'),
                    message: err instanceof Error ? err.message : t('lit.reloadFailed'),
                  })
                );
            }}
          >
            {t('lit.reloadDevAddons')}
          </button>
        )}
        {devMode && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            {t('lit.devMode')}
          </span>
        )}
      </div>

      <div
        className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow dark:border-gray-700 dark:bg-gray-800"
        data-grid-enhancer-ignore="true"
      >
        <table className="w-full table-fixed divide-y divide-gray-200 dark:divide-gray-700">
          <colgroup>
            <col className="w-[32%]" />
            <col className="w-[24%]" />
            <col className="w-[12%]" />
            <col className="w-[22%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{t('lit.addon')}</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{t('lit.version')}</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{t('common.active')}</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{t('common.users')}</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {addons.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  {t('lit.noAddonsInstalled')}
                </td>
              </tr>
            ) : (
              addons.map((addon) => (
                <tr key={addon.addonKey}>
                  <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">
                    <div className="truncate font-medium" title={addon.name}>
                      {addon.name}
                    </div>
                    <div className="truncate text-xs text-gray-500 dark:text-gray-400" title={addon.addonKey}>
                      {addon.addonKey}
                    </div>
                    <div className="mt-1 flex h-5 items-center gap-1">
                      {addon.source === 'dev' ? (
                        <span className="inline-block rounded bg-amber-100 px-1.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                          {t('lit.devBadge')}
                        </span>
                      ) : addon.hasDevOverlay || addon.overriddenByDev ? (
                        <span className="inline-block rounded bg-purple-100 px-1.5 text-[10px] font-semibold uppercase text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">
                          {t('lit.devOverlay')}
                        </span>
                      ) : null}
                      <span className="text-xs text-gray-500 dark:text-gray-400">{t('lit.tablesCount', { count: addon.tableCount })}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                    <div className="truncate">
                      {addon.activeVersion || '—'}
                      {addon.activeVersionId ? (
                        <span className="ml-1 text-xs text-gray-500">{t('lit.selectedInParens')}</span>
                      ) : null}
                    </div>
                    {addon.versions.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {addon.versions.map((v) => (
                          <div key={v.id} className="flex h-5 items-center gap-2 text-xs">
                            <span
                              className={`min-w-0 truncate ${
                                addon.activeVersionId === v.id ? 'font-semibold' : ''
                              }`}
                            >
                              {v.version}
                            </span>
                            <span className="inline-flex min-w-[9.5rem] shrink-0 items-center gap-2">
                              {addon.id > 0 && addon.activeVersionId !== v.id ? (
                                <>
                                  <button
                                    type="button"
                                    className="text-blue-600 hover:underline dark:text-blue-400"
                                    title={t('lit.useThisPackageVersion')}
                                    aria-label={`${t('lit.useVersion')} ${v.version}`}
                                    onClick={() => {
                                      if (!token) return;
                                      void activateAddonVersion(token, addon.id, v.id)
                                        .then(() => refresh({ silent: true }))
                                        .catch((err) =>
                                          setDialog({
                                            type: 'alert',
                                            title: t('lit.couldNotSelectVersion'),
                                            message:
                                              err instanceof Error ? err.message : t('lit.couldNotSelectVersion'),
                                          })
                                        );
                                    }}
                                  >
                                    {t('lit.useVersion')}
                                  </button>
                                  <button
                                    type="button"
                                    className="text-red-600 hover:underline dark:text-red-400"
                                    title={t('lit.deleteVersion')}
                                    aria-label={`${t('common.delete')} ${v.version}`}
                                    onClick={() => {
                                      setDialog({
                                        type: 'confirm',
                                        title: t('lit.deleteVersion'),
                                        message: t('lit.deleteVersionConfirm', { version: v.version }),
                                        onConfirm: () => {
                                          if (!token) return;
                                          void deleteAddonVersion(token, addon.id, v.id)
                                            .then(() => refresh({ silent: true }))
                                            .catch((err) =>
                                              setDialog({
                                                type: 'alert',
                                                title: t('lit.deleteFailed'),
                                                message:
                                                  err instanceof Error ? err.message : t('lit.deleteFailed'),
                                              })
                                            );
                                        },
                                      });
                                    }}
                                  >
                                    {t('common.delete')}
                                  </button>
                                </>
                              ) : null}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <label
                      className="inline-flex h-8 w-full items-center gap-2"
                      title={addon.isEnabled ? t('lit.activeLoadedAtRuntime') : t('lit.inactiveInstalledNotLoaded')}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        checked={addon.isEnabled}
                        disabled={busyKey === addon.addonKey}
                        onChange={(e) => {
                          void setActive(addon, e.target.checked);
                        }}
                      />
                      <span
                        className={`w-16 shrink-0 tabular-nums ${
                          addon.isEnabled ? 'text-green-700 dark:text-green-300' : 'text-gray-500'
                        }`}
                      >
                        {addon.isEnabled ? t('lit.statusOn') : t('lit.statusOff')}
                      </span>
                    </label>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {(() => {
                      const access = addon.userAccess || {
                        enabled: 0,
                        disabled: 0,
                        disabledUsernames: [],
                      };
                      const disabledTitle =
                        access.disabledUsernames.length > 0
                          ? t('lit.offUsersList', { names: access.disabledUsernames.join(', ') })
                          : t('lit.noUsersDisabledForAddon');
                      return (
                        <button
                          type="button"
                          title={disabledTitle}
                          aria-label={t('lit.manageUsersForAddon', { name: addon.name, enabled: access.enabled, disabled: access.disabled })}
                          className="inline-flex max-w-full items-center gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-gray-100 dark:hover:bg-gray-700/60"
                          onClick={() => openUserAccess(addon)}
                        >
                          <Users className="h-4 w-4 shrink-0 text-[var(--pm-muted)]" />
                          <span className="min-w-0 truncate text-xs tabular-nums">
                            <span className="font-medium text-green-700 dark:text-green-300">
                              {t('lit.onCount', { count: access.enabled })}
                            </span>
                            <span className="text-gray-400 dark:text-gray-500"> · </span>
                            <span
                              className={
                                access.disabled > 0
                                  ? 'font-medium text-amber-700 dark:text-amber-300'
                                  : 'text-gray-500 dark:text-gray-400'
                              }
                            >
                              {t('lit.offCount', { count: access.disabled })}
                            </span>
                          </span>
                        </button>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <div className="flex min-w-[3rem] items-center justify-end gap-0.5">
                      {addon.id > 0 ? (
                        <button
                          type="button"
                          className="rounded p-1.5 text-[var(--pm-muted)] transition-colors hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400"
                          disabled={busyKey === addon.addonKey}
                          title={t('lit.removeInstalledPackageKeepsTables')}
                          aria-label={`${t('common.remove')} ${addon.name}`}
                          onClick={() => {
                            setDialog({
                              type: 'confirm',
                              title: t('lit.removeAddon'),
                              message: t('lit.removeAddonConfirm', { name: addon.name, key: addon.addonKey }),
                              onConfirm: () => {
                                if (!token) return;
                                setBusyKey(addon.addonKey);
                                void removeAddon(token, addon.id)
                                  .then(async () => {
                                    if (typeof window !== 'undefined') {
                                      window.dispatchEvent(new Event('myelin-addons-reload'));
                                    }
                                    if (userAccessAddon?.addonKey === addon.addonKey) {
                                      setUserAccessAddon(null);
                                    }
                                    await refresh({ silent: true });
                                  })
                                  .catch((err) =>
                                    setDialog({
                                      type: 'alert',
                                      title: t('lit.removeFailed'),
                                      message:
                                        err instanceof Error ? err.message : t('lit.removeFailed'),
                                    })
                                  )
                                  .finally(() => setBusyKey(null));
                              },
                            });
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span
                          className="rounded p-1.5 text-[var(--pm-muted)]"
                          title={t('lit.devPackagesLiveOnDisk')}
                          aria-label={t('lit.devFolderPackage')}
                        >
                          <FolderOpen className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {userAccessAddon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800">
            <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-700">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {t('lit.usersForAddon', { name: userAccessAddon.name })}
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t('lit.usersAccessModalHint')}
                </p>
                {!userAccessLoading && userAccessRows.length > 0 && (
                  <p className="mt-1 text-xs tabular-nums text-gray-600 dark:text-gray-300">
                    <span className="text-green-700 dark:text-green-300">
                      {t('lit.onCount', {
                        count: userAccessRows.filter((u) => u.enabled).length,
                      })}
                    </span>
                    {' · '}
                    <span className="text-amber-700 dark:text-amber-300">
                      {t('lit.offCount', {
                        count: userAccessRows.filter((u) => !u.enabled).length,
                      })}
                    </span>
                    {' · '}
                    <span className="text-gray-500">
                      {t('lit.accountInactiveCount', {
                        count: userAccessRows.filter((u) => !u.isActive).length,
                      })}
                    </span>
                  </p>
                )}
              </div>
              <button
                type="button"
                className="rounded px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                onClick={() => setUserAccessAddon(null)}
              >
                {t('common.close')}
              </button>
            </div>
            <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (userAccessAddon) void loadUserAccess(userAccessAddon, userAccessSearch);
                }}
              >
                <input
                  type="search"
                  value={userAccessSearch}
                  onChange={(e) => setUserAccessSearch(e.target.value)}
                  placeholder={t('lit.searchUsers')}
                  className="h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700"
                >
                  {t('common.search')}
                </button>
              </form>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
              {userAccessLoading ? (
                <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  {t('lit.loadingUsers')}
                </p>
              ) : userAccessRows.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  {t('lit.noUsersFound')}
                </p>
              ) : (
                <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                  {userAccessRows.map((row) => {
                    const displayName = [row.firstName, row.lastName].filter(Boolean).join(' ').trim();
                    return (
                      <li key={row.userId} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                            {displayName || row.username}
                            {!row.isActive && (
                              <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                {t('lit.accountInactive')}
                              </span>
                            )}
                            <span
                              className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                row.enabled
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                              }`}
                            >
                              {row.enabled ? t('lit.addonOn') : t('lit.addonOff')}
                            </span>
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            @{row.username}
                            {row.email ? ` · ${row.email}` : ''}
                            {row.hasOverride ? ` · ${t('lit.override')}` : ''}
                          </p>
                        </div>
                        <label className="inline-flex h-8 shrink-0 items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            checked={row.enabled}
                            disabled={userAccessBusyId === row.userId}
                            onChange={(e) => {
                              void toggleUserAccess(row, e.target.checked);
                            }}
                          />
                          <span
                            className={`w-16 text-xs tabular-nums ${
                              row.enabled ? 'text-green-700 dark:text-green-300' : 'text-gray-500'
                            }`}
                          >
                            {row.enabled ? t('lit.statusOn') : t('lit.statusOff')}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmAlertModal
        isOpen={!!dialog}
        type={dialog?.type || 'alert'}
        title={dialog?.title || ''}
        message={dialog?.message || ''}
        onClose={() => setDialog(null)}
        onConfirm={() => {
          dialog?.onConfirm?.();
          setDialog(null);
        }}
        confirmLabel={t('common.confirm')}
        confirmVariant="danger"
      />
    </div>
  );
}
