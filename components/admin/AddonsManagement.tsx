'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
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
  setAddonUserAccess,
  uploadAddonZip,
  type AddonUserAccessEntry,
} from '@/lib/api/addons';

type AddonRow = Awaited<ReturnType<typeof listAddons>>['addons'][number];

export default function AddonsManagement() {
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
        setError(err instanceof Error ? err.message : 'Failed to load addons');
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
        title: 'Upload failed',
        message: err instanceof Error ? err.message : 'Upload failed',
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
        title: next ? 'Could not turn Active on' : 'Could not turn Active off',
        message: err instanceof Error ? err.message : 'Update failed',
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
          title: 'Could not load user access',
          message: err instanceof Error ? err.message : 'Failed to load user access',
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
    setUserAccessBusyId(row.userId);
    setUserAccessRows((prev) =>
      prev.map((u) =>
        u.userId === row.userId ? { ...u, enabled: next, hasOverride: !next } : u
      )
    );
    try {
      await setAddonUserAccess(token, userAccessAddon.addonKey, row.userId, next);
    } catch (err) {
      setUserAccessRows((prev) =>
        prev.map((u) =>
          u.userId === row.userId
            ? { ...u, enabled: row.enabled, hasOverride: row.hasOverride }
            : u
        )
      );
      setDialog({
        type: 'alert',
        title: 'Could not update user access',
        message: err instanceof Error ? err.message : 'Update failed',
      });
    } finally {
      setUserAccessBusyId(null);
    }
  };

  if (loading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Loading addons…</p>;
  }

  return (
    <div className="w-full space-y-4">
      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
        <p>
          Upload installs a package without loading it. Turn <span className="font-medium">Active</span> on when you
          want the addon to run (scripts, UI slots, Extensions menus, table sync). Selecting a package version does not
          turn Active on.
        </p>
        <p>
          Developer packages can live under <code className="text-xs">extras/addons/</code> in development. Full SDK
          guide: <code className="text-xs">docs/ADDONS.md</code>.
        </p>
        <p>
          Use <span className="font-medium">Users</span> to disable a globally Active addon for specific users.
          Access defaults to on for everyone until an admin turns it off.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700">
          Upload ZIP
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
                    title: 'Reload failed',
                    message: err instanceof Error ? err.message : 'Reload failed',
                  })
                );
            }}
          >
            Reload dev addons
          </button>
        )}
        {devMode && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            Dev mode
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow dark:border-gray-700 dark:bg-gray-800">
        <table className="w-full table-fixed divide-y divide-gray-200 dark:divide-gray-700">
          <colgroup>
            <col className="w-[38%]" />
            <col className="w-[32%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
          </colgroup>
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Addon</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Version</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Active</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Users</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {addons.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  No addons installed. Upload a ZIP or place a package under extras/addons/ in development.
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
                          Dev
                        </span>
                      ) : addon.hasDevOverlay || addon.overriddenByDev ? (
                        <span className="inline-block rounded bg-purple-100 px-1.5 text-[10px] font-semibold uppercase text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">
                          Dev overlay
                        </span>
                      ) : null}
                      <span className="text-xs text-gray-500 dark:text-gray-400">{addon.tableCount} table(s)</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                    <div className="truncate">
                      {addon.activeVersion || '—'}
                      {addon.activeVersionId ? (
                        <span className="ml-1 text-xs text-gray-500">(selected)</span>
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
                                    title="Use this package version"
                                    aria-label={`Use version ${v.version}`}
                                    onClick={() => {
                                      if (!token) return;
                                      void activateAddonVersion(token, addon.id, v.id)
                                        .then(() => refresh({ silent: true }))
                                        .catch((err) =>
                                          setDialog({
                                            type: 'alert',
                                            title: 'Could not select version',
                                            message:
                                              err instanceof Error ? err.message : 'Could not select version',
                                          })
                                        );
                                    }}
                                  >
                                    Use version
                                  </button>
                                  <button
                                    type="button"
                                    className="text-red-600 hover:underline dark:text-red-400"
                                    title="Delete version"
                                    aria-label={`Delete ${v.version}`}
                                    onClick={() => {
                                      setDialog({
                                        type: 'confirm',
                                        title: 'Delete version',
                                        message: `Delete version ${v.version}?`,
                                        onConfirm: () => {
                                          if (!token) return;
                                          void deleteAddonVersion(token, addon.id, v.id)
                                            .then(() => refresh({ silent: true }))
                                            .catch((err) =>
                                              setDialog({
                                                type: 'alert',
                                                title: 'Delete failed',
                                                message:
                                                  err instanceof Error ? err.message : 'Delete failed',
                                              })
                                            );
                                        },
                                      });
                                    }}
                                  >
                                    Delete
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
                      title={addon.isEnabled ? 'Active — loaded at runtime' : 'Inactive — installed but not loaded'}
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
                        {addon.isEnabled ? 'On' : 'Off'}
                      </span>
                    </label>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <button
                      type="button"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                      onClick={() => openUserAccess(addon)}
                    >
                      Users
                    </button>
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
                  Users — {userAccessAddon.name}
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Default on for all users. Uncheck to disable this addon for a user (admin only).
                </p>
              </div>
              <button
                type="button"
                className="rounded px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                onClick={() => setUserAccessAddon(null)}
              >
                Close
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
                  placeholder="Search users…"
                  className="h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Search
                </button>
              </form>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
              {userAccessLoading ? (
                <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">Loading users…</p>
              ) : userAccessRows.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">No users found.</p>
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
                              <span className="ml-2 text-xs font-normal text-gray-500">inactive</span>
                            )}
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            @{row.username}
                            {row.email ? ` · ${row.email}` : ''}
                            {row.hasOverride ? ' · override' : ''}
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
                            className={`w-10 text-xs tabular-nums ${
                              row.enabled ? 'text-green-700 dark:text-green-300' : 'text-gray-500'
                            }`}
                          >
                            {row.enabled ? 'On' : 'Off'}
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
        confirmLabel="Confirm"
        confirmVariant="danger"
      />
    </div>
  );
}
