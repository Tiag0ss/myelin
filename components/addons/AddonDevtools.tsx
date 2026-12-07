'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getApiUrl } from '@/lib/api/config';
import {
  getAddonFieldValues,
  listContributions,
  subscribeRegistry,
  type ContributionDef,
} from '@/lib/addons/contributionRegistry';
import { getAddonHostContext, listErroredAddonKeys } from '@/lib/addons/host';
import {
  activeTabForTarget,
  getFocusedHostMount,
  listHostMounts,
  mountedRegionsForTarget,
  setFocusedHostMount,
  subscribeHostFocus,
  type AddonHostMount,
} from '@/lib/addons/hostFocus';
import { runWithAddonKey } from '@/lib/addons/apiClient';

function isDevtoolsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem('myelinAddonDevtools') === '1') return true;
  } catch {
    // ignore
  }
  if (window.location.hash.includes('addon-devtools')) return true;
  return process.env.NODE_ENV === 'development';
}

function isVisible(c: ContributionDef): boolean {
  const ctx = {
    ...getAddonHostContext(),
    addonFieldValues: getAddonFieldValues(),
  };
  if (!c.when) return true;
  try {
    return !!runWithAddonKey(c.addonKey, () => c.when!(ctx));
  } catch {
    return false;
  }
}

function contributionsForFocus(focus: AddonHostMount | null): ContributionDef[] {
  if (!focus) return [];
  const regions = mountedRegionsForTarget(focus.target);
  const tab = activeTabForTarget(focus.target) || focus.activeTabId;
  const byId = new Map<string, ContributionDef>();
  for (const region of regions) {
    for (const c of listContributions(focus.target, region)) {
      if (!byId.has(c.id)) byId.set(c.id, c);
    }
  }
  return Array.from(byId.values())
    .filter(isVisible)
    .filter((c) => {
      // Tab bodies only when that tab is active
      if (c.region.startsWith('tab.') && c.region !== 'tab.body') {
        if (!tab) return true;
        return c.region === `tab.${tab}`;
      }
      if (c.type === 'tab') return true;
      if (c.region === 'tab.body') return true;
      return true;
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
}

/**
 * Shows addon contributions on the currently focused host surface (page/modal/tab),
 * not a global dump of every registration.
 */
export default function AddonDevtools() {
  const { token, isCustomerUser } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [tick, setTick] = useState(0);
  const [devMode, setDevMode] = useState(false);
  const [reloadBusy, setReloadBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(isDevtoolsEnabled());
  }, []);

  useEffect(() => {
    const unsubFocus = subscribeHostFocus(() => setTick((n) => n + 1));
    const unsubReg = subscribeRegistry(() => setTick((n) => n + 1));
    return () => {
      unsubFocus();
      unsubReg();
    };
  }, []);

  const focus = useMemo(() => {
    void tick;
    void pathname;
    return getFocusedHostMount();
  }, [tick, pathname]);

  const mounts = useMemo(() => {
    void tick;
    return listHostMounts();
  }, [tick]);

  const items = useMemo(() => {
    void tick;
    return contributionsForFocus(focus);
  }, [tick, focus]);

  const errors = useMemo(() => {
    void tick;
    return listErroredAddonKeys();
  }, [tick]);

  const targetsOnScreen = useMemo(() => {
    const set = new Set(mounts.map((m) => m.target));
    return Array.from(set);
  }, [mounts]);

  const refreshDevFlag = useCallback(async () => {
    if (!token || isCustomerUser) return;
    try {
      const res = await fetch(`${getApiUrl()}/api/addons/active`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
      const json = await res.json();
      setDevMode(!!json?.data?.devMode);
    } catch {
      // ignore
    }
  }, [token, isCustomerUser]);

  useEffect(() => {
    if (open) void refreshDevFlag();
  }, [open, refreshDevFlag]);

  const reload = async () => {
    if (!token) return;
    setReloadBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`${getApiUrl()}/api/addons/dev/reload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
      const json = await res.json();
      if (!json?.success) {
        setMessage(json?.message || 'Reload failed');
      } else {
        setMessage('Reloaded');
        window.dispatchEvent(new Event('myelin-addons-reload'));
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Reload failed');
    } finally {
      setReloadBusy(false);
    }
  };

  if (!enabled || isCustomerUser || !token) return null;

  const tab = focus
    ? activeTabForTarget(focus.target) || focus.activeTabId
    : undefined;
  const regions = focus ? mountedRegionsForTarget(focus.target) : [];

  return (
    <div className="fixed bottom-3 right-3 z-[9999] font-sans text-xs">
      {!open ? (
        <button
          type="button"
          className="rounded-md border border-[var(--pm-border)] bg-[var(--pm-panel)] px-2.5 py-1.5 text-[var(--pm-text)] shadow-md hover:border-[var(--pm-accent)]"
          onClick={() => setOpen(true)}
        >
          Addon Devtools
          {focus ? (
            <span className="ml-1 text-[var(--pm-muted)]">· {focus.target}</span>
          ) : null}
        </button>
      ) : (
        <div className="flex max-h-[70vh] w-[min(440px,92vw)] flex-col overflow-hidden rounded-lg border border-[var(--pm-border)] bg-[var(--pm-panel)] text-[var(--pm-text)] shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--pm-border)] px-3 py-2">
            <div className="font-medium">Focused surface</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded border border-[var(--pm-border)] px-2 py-0.5 disabled:opacity-50"
                disabled={reloadBusy || !devMode}
                title={devMode ? 'Reload addons' : 'Enable ADDONS_DEV'}
                onClick={() => void reload()}
              >
                {reloadBusy ? '…' : 'Reload'}
              </button>
              <button
                type="button"
                className="rounded border border-[var(--pm-border)] px-2 py-0.5"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>
          </div>

          <div className="border-b border-[var(--pm-border)] px-3 py-2 space-y-1">
            <div className="text-[var(--pm-muted)]">Route</div>
            <div className="font-mono text-[10px] break-all">{pathname || '—'}</div>
            <div className="pt-1 text-[var(--pm-muted)]">Focus target</div>
            {targetsOnScreen.length > 1 ? (
              <select
                className="w-full rounded border border-[var(--pm-border)] bg-[var(--pm-surface)] px-2 py-1 font-mono text-[10px]"
                value={focus?.target || ''}
                onChange={(e) => {
                  const mount = mounts.find((m) => m.target === e.target.value);
                  if (mount) setFocusedHostMount(mount.mountId);
                }}
              >
                {targetsOnScreen.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <div className="font-mono text-[10px]">{focus?.target || '— none —'}</div>
            )}
            {tab ? (
              <div className="font-mono text-[10px] text-[var(--pm-muted)]">
                active tab: {tab}
              </div>
            ) : null}
            {regions.length ? (
              <div className="font-mono text-[10px] text-[var(--pm-muted)]">
                regions: {regions.join(', ')}
              </div>
            ) : null}
            {message ? (
              <div className="text-[var(--pm-muted)]">{message}</div>
            ) : null}
          </div>

          <div className="overflow-auto px-3 py-2 space-y-2">
            {errors.length > 0 ? (
              <section>
                <div className="mb-1 font-medium text-[var(--pm-danger,#f87171)]">Load errors</div>
                <ul className="list-disc pl-4">
                  {errors.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section>
              <div className="mb-1 font-medium">
                On this surface ({items.length})
              </div>
              <ul className="space-y-1">
                {items.map((c) => (
                  <li
                    key={c.id}
                    className="rounded bg-[var(--pm-surface)] px-2 py-1 font-mono text-[10px]"
                  >
                    <div className="truncate">{c.id}</div>
                    <div className="text-[var(--pm-muted)]">
                      {c.region} · {c.type}
                      {c.label ? ` · ${c.label}` : ''}
                      {c.tabId ? ` · tabId=${c.tabId}` : ''}
                    </div>
                  </li>
                ))}
                {!items.length ? (
                  <li className="text-[var(--pm-muted)]">
                    {focus
                      ? 'No visible contributions for this target/tab'
                      : 'Open a page or modal that hosts addons'}
                  </li>
                ) : null}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
