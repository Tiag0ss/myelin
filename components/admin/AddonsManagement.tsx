'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import ConfirmAlertModal from '@/components/ConfirmAlertModal';
import {
  activateAddonVersion,
  deleteAddonVersion,
  disableAddon,
  enableAddon,
  listAddons,
  reloadDevAddons,
  uploadAddonZip,
} from '@/lib/api/addons';

type AddonRow = Awaited<ReturnType<typeof listAddons>>['addons'][number];

export default function AddonsManagement() {
  const { token } = useAuth();
  const [addons, setAddons] = useState<AddonRow[]>([]);
  const [devMode, setDevMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{
    type: 'confirm' | 'alert';
    title: string;
    message: string;
    onConfirm?: () => void;
  } | null>(null);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listAddons(token);
      setAddons(data.addons);
      setDevMode(data.devMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load addons');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onUpload = async (file: File | null) => {
    if (!token || !file) return;
    try {
      await uploadAddonZip(token, file);
      await refresh();
    } catch (err) {
      setDialog({
        type: 'alert',
        title: 'Upload failed',
        message: err instanceof Error ? err.message : 'Upload failed',
      });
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
                .then(() => refresh())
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
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Addon</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Version</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <span className="sr-only">Actions</span>
              </th>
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
                <tr key={`${addon.addonKey}-${addon.id}`}>
                  <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">
                    <div className="font-medium">{addon.name}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">{addon.addonKey}</div>
                    {addon.source === 'dev' && (
                      <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                        Dev
                      </span>
                    )}
                    {addon.overriddenByDev && addon.source !== 'dev' && (
                      <span className="mt-1 inline-block rounded bg-purple-100 px-1.5 text-[10px] font-semibold uppercase text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">
                        Overridden by dev
                      </span>
                    )}
                    <div className="text-xs text-gray-500 dark:text-gray-400">{addon.tableCount} table(s)</div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                    <div>{addon.activeVersion || '—'}</div>
                    {addon.versions.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {addon.versions.map((v) => (
                          <div key={v.id} className="flex items-center gap-2 text-xs">
                            <span>{v.version}</span>
                            {addon.id > 0 && (
                              <>
                                <button
                                  type="button"
                                  className="text-blue-600 hover:underline dark:text-blue-400"
                                  title="Activate"
                                  aria-label={`Activate ${v.version}`}
                                  onClick={() => {
                                    if (!token) return;
                                    void activateAddonVersion(token, addon.id, v.id)
                                      .then(() => refresh())
                                      .catch((err) =>
                                        setDialog({
                                          type: 'alert',
                                          title: 'Activate failed',
                                          message: err instanceof Error ? err.message : 'Activate failed',
                                        })
                                      );
                                  }}
                                >
                                  Activate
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
                                          .then(() => refresh())
                                          .catch((err) =>
                                            setDialog({
                                              type: 'alert',
                                              title: 'Delete failed',
                                              message: err instanceof Error ? err.message : 'Delete failed',
                                            })
                                          );
                                      },
                                    });
                                  }}
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {addon.source === 'dev' ? (
                      <span className="text-amber-700 dark:text-amber-300">Dev overlay</span>
                    ) : addon.isEnabled ? (
                      <span className="text-green-700 dark:text-green-300">Enabled</span>
                    ) : (
                      <span className="text-gray-500">Disabled</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-sm">
                    {addon.id > 0 && (
                      <div className="inline-flex gap-1">
                        {addon.isEnabled ? (
                          <button
                            type="button"
                            className="rounded p-1.5 text-gray-400 hover:text-red-600"
                            title="Disable"
                            aria-label="Disable addon"
                            onClick={() => {
                              if (!token) return;
                              void disableAddon(token, addon.id).then(() => refresh());
                            }}
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636" />
                            </svg>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="rounded p-1.5 text-gray-400 hover:text-blue-600"
                            title="Enable"
                            aria-label="Enable addon"
                            onClick={() => {
                              if (!token) return;
                              void enableAddon(token, addon.id)
                                .then(() => refresh())
                                .catch((err) =>
                                  setDialog({
                                    type: 'alert',
                                    title: 'Enable failed',
                                    message: err instanceof Error ? err.message : 'Enable failed',
                                  })
                                );
                            }}
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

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
