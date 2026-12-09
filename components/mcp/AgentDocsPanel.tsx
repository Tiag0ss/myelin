'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getApiUrl } from '@/lib/api/config';
import { useI18n } from '@/lib/i18n/provider';
import ConfirmAlertModal from '@/components/ConfirmAlertModal';
import PageTabs from '@/components/PageTabs';
import NestedAddonTabBody from '@/components/addons/NestedAddonTabBody';
import { useNestedAddonPageTabs } from '@/hooks/useNestedAddonPageTabs';
import type { AddonContext } from '@/lib/addons/contributionRegistry';

type AgentDoc = {
  Id: number;
  Name: string;
  Slug: string;
  Content?: string | null;
  SortOrder?: number;
  IsArchived?: number | boolean;
};

type Kind = 'skills' | 'rules';

function isDocArchived(doc: AgentDoc): boolean {
  return Number(doc.IsArchived) === 1 || doc.IsArchived === true;
}

function isNativeKind(id: string): id is Kind {
  return id === 'skills' || id === 'rules';
}

export default function AgentDocsPanel({
  token,
  basePath,
  canManage,
  contributionTarget,
  addonContext,
}: {
  token: string;
  /** e.g. /api/organizations/3 or /api/applications/12 */
  basePath: string;
  canManage: boolean;
  contributionTarget: string;
  addonContext?: AddonContext;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<string>('skills');
  const [docs, setDocs] = useState<AgentDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AgentDoc | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [archiveBusyId, setArchiveBusyId] = useState<number | null>(null);

  const nativeTabs = useMemo(
    () => [
      { id: 'skills', label: t('lit.mcpAgentSkills') },
      { id: 'rules', label: t('lit.mcpAgentRules') },
    ],
    [t]
  );
  const {
    tabs: agentDocsTabs,
    isAddonSubTab,
    region: agentDocsAddonRegion,
  } = useNestedAddonPageTabs({
    target: contributionTarget,
    parentTabId: 'agent-docs',
    nativeTabs,
    context: addonContext,
    activeId: kind,
  });

  const formOpen = creating || !!editing;
  const nativeKind: Kind = isNativeKind(kind) ? kind : 'skills';

  const load = useCallback(async () => {
    if (!isNativeKind(kind)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}${basePath}/agent-${kind}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || t('chrome.requestFailed'));
      }
      setDocs(Array.isArray(data.data) ? data.data : []);
    } catch (err) {
      setDocs([]);
      setError(err instanceof Error ? err.message : t('chrome.requestFailed'));
    } finally {
      setLoading(false);
    }
  }, [basePath, kind, token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setCreating(true);
    setEditing(null);
    setName('');
    setSlug('');
    setContent('');
    setFormError('');
  };

  const openEdit = (doc: AgentDoc) => {
    setCreating(false);
    setEditing(doc);
    setName(doc.Name || '');
    setSlug(doc.Slug || '');
    setContent(doc.Content || '');
    setFormError('');
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setFormError('');
  };

  const save = async () => {
    if (!name.trim() || !isNativeKind(kind)) return;
    setSaving(true);
    setFormError('');
    try {
      const isEdit = !!editing;
      const url = isEdit
        ? `${getApiUrl()}${basePath}/agent-${kind}/${editing.Id}`
        : `${getApiUrl()}${basePath}/agent-${kind}`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim() || undefined,
          content,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || t('chrome.requestFailed'));
      }
      closeForm();
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('chrome.requestFailed'));
    } finally {
      setSaving(false);
    }
  };

  const setArchived = async (docId: number, archived: boolean) => {
    if (!isNativeKind(kind)) return;
    setArchiveBusyId(docId);
    setError('');
    try {
      const action = archived ? 'archive' : 'unarchive';
      const res = await fetch(`${getApiUrl()}${basePath}/agent-${kind}/${docId}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || t('chrome.requestFailed'));
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chrome.requestFailed'));
    } finally {
      setArchiveBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (deleteId == null || !isNativeKind(kind)) return;
    try {
      const res = await fetch(`${getApiUrl()}${basePath}/agent-${kind}/${deleteId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || t('chrome.requestFailed'));
      }
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chrome.requestFailed'));
      setDeleteId(null);
    }
  };

  const modalTitle = editing
    ? nativeKind === 'skills'
      ? t('lit.mcpEditAgentSkill')
      : t('lit.mcpEditAgentRule')
    : nativeKind === 'skills'
      ? t('lit.mcpAddAgentSkill')
      : t('lit.mcpAddAgentRule');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0 flex-1">
          <PageTabs
            tabs={agentDocsTabs}
            activeId={kind}
            onChange={(id) => {
              setKind(id);
              closeForm();
            }}
          />
        </div>
        {canManage && !isAddonSubTab && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            {t('common.add')}
          </button>
        )}
      </div>

      {isAddonSubTab ? (
        <NestedAddonTabBody
          target={contributionTarget}
          region={agentDocsAddonRegion}
          activeTabId={kind}
          context={addonContext}
        />
      ) : (
        <>
          {error ? (
            <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">
              {error}
            </div>
          ) : null}

          {loading ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('common.loading')}</p>
          ) : docs.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('lit.mcpNoAgentDocs')}</p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
              {docs.map((doc) => {
                const archived = isDocArchived(doc);
                const busy = archiveBusyId === doc.Id;
                return (
                  <li
                    key={doc.Id}
                    className={`flex items-start justify-between gap-3 p-3 ${
                      archived ? 'bg-gray-50/80 opacity-80 dark:bg-gray-900/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-gray-900 dark:text-white">{doc.Name}</p>
                        {archived ? (
                          <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                            {t('lit.archived')}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{doc.Slug}</p>
                    </div>
                    {canManage ? (
                      <div className="flex shrink-0 flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          className="text-sm text-blue-600 hover:underline dark:text-blue-400"
                          onClick={() => openEdit(doc)}
                        >
                          {t('common.edit')}
                        </button>
                        {archived ? (
                          <button
                            type="button"
                            disabled={busy}
                            className="text-sm text-emerald-700 hover:underline disabled:opacity-50 dark:text-emerald-400"
                            onClick={() => void setArchived(doc.Id, false)}
                          >
                            {t('lit.mcpUnarchiveAgentDoc')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            className="text-sm text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-400"
                            onClick={() => void setArchived(doc.Id, true)}
                          >
                            {t('lit.mcpArchiveAgentDoc')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="text-sm text-red-600 hover:underline dark:text-red-400"
                          onClick={() => setDeleteId(doc.Id)}
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {formOpen && canManage ? (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
              <div
                className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white shadow-xl dark:bg-gray-800"
                role="dialog"
                aria-modal="true"
                aria-labelledby="agent-doc-modal-title"
              >
                <div className="flex items-center justify-between border-b border-gray-200 p-4 dark:border-gray-700">
                  <h2
                    id="agent-doc-modal-title"
                    className="text-lg font-semibold text-gray-900 dark:text-white"
                  >
                    {modalTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={closeForm}
                    className="text-2xl leading-none text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                    aria-label={t('common.cancel')}
                  >
                    ×
                  </button>
                </div>
                <div className="space-y-3 p-4">
                  {formError ? (
                    <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">
                      {formError}
                    </div>
                  ) : null}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {t('common.name')}
                    </label>
                    <input
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {t('lit.mcpDocSlug')}
                    </label>
                    <input
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder={t('lit.mcpDocSlugOptional')}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {t('lit.content')}
                    </label>
                    <textarea
                      className="min-h-[220px] w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={closeForm}
                      className="rounded-lg bg-gray-200 px-4 py-2 text-sm text-gray-800 dark:bg-gray-700 dark:text-gray-200"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={saving || !name.trim()}
                      onClick={() => void save()}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
                    >
                      {saving ? t('lit.saving') : t('common.save')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ConfirmAlertModal
        isOpen={deleteId != null}
        type="confirm"
        title={t('chrome.deleteConfirmTitle')}
        message={t('lit.mcpDeleteAgentDocConfirm')}
        onClose={() => setDeleteId(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
