'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { useToast } from '@/contexts/ToastContext';
import { useI18n } from '@/lib/i18n/provider';
import { getApiUrl } from '@/lib/api/config';
import { HOST_API_VERSION } from '@/lib/addons/constants';
import {
  clearAddonApiPermissions,
  clearLoadedAddons,
  setAddonApiPermissions,
  setAddonApiTokenGetter,
  unmarkAddonLoaded,
} from '@/lib/addons/apiClient';
import {
  clearAllRegistrations,
  unloadAddonRegistrations,
} from '@/lib/addons/contributionRegistry';
import { installMyelinAddonGlobal, markAddonError, setAddonHostContext } from '@/lib/addons/host';
import { bindAddonUiHosts } from '@/lib/addons/uiKit';
import ConfirmAlertModal from '@/components/ConfirmAlertModal';

type ActiveAddon = {
  addonKey: string;
  name: string;
  version: string;
  hostApi: number;
  source: string;
  frontendEntryUrl: string | null;
  tables: string[];
  permissions?: string[];
};

export default function AddonRuntimeLoader() {
  const { token, user, isCustomerUser } = useAuth();
  const { activeOrganizationId } = useActiveOrganization();
  const { showToast } = useToast();
  const { locale } = useI18n();
  const loadedKeys = useRef<Set<string>>(new Set());
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    resolve: (v: boolean) => void;
  } | null>(null);
  const reloadTokenRef = useRef<string>('');
  const [devMode, setDevMode] = useState(false);

  useEffect(() => {
    installMyelinAddonGlobal();
    setAddonApiTokenGetter(() => token);
  }, [token]);

  useEffect(() => {
    bindAddonUiHosts({
      toast: ({ type, message, title }) => showToast({ type, message, title }),
      confirm: ({ title, message }) =>
        new Promise<boolean>((resolve) => {
          setConfirmState({ title, message, resolve });
        }),
    });
  }, [showToast]);

  useEffect(() => {
    setAddonHostContext({
      userId: user?.id ?? null,
      isAdmin: !!user?.isAdmin,
      isCustomerUser: !!isCustomerUser,
      activeOrganizationId: activeOrganizationId ?? null,
      locale,
    });
  }, [user, isCustomerUser, activeOrganizationId, locale]);

  useEffect(() => {
    if (!token || isCustomerUser) {
      clearAllRegistrations();
      clearLoadedAddons();
      loadedKeys.current.clear();
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`${getApiUrl()}/api/addons/active`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
        });
        const json = await res.json();
        if (!json?.success || cancelled) return;
        const reloadToken = String(json.data?.reloadToken || '');
        setDevMode(!!json.data?.devMode);
        const addons = (json.data?.addons || []) as ActiveAddon[];

        if (reloadToken && reloadToken !== reloadTokenRef.current) {
          // Full unload on reload token change
          for (const key of Array.from(loadedKeys.current)) {
            unloadAddonRegistrations(key);
            unmarkAddonLoaded(key);
            clearAddonApiPermissions(key);
          }
          loadedKeys.current.clear();
          reloadTokenRef.current = reloadToken;
        }

        for (const addon of addons) {
          if (addon.hostApi !== HOST_API_VERSION) continue;
          if (!addon.frontendEntryUrl) continue;
          if (loadedKeys.current.has(addon.addonKey)) continue;

          try {
            setAddonApiPermissions(addon.addonKey, addon.permissions || []);
            const assetRes = await fetch(`${getApiUrl()}${addon.frontendEntryUrl}`, {
              headers: { Authorization: `Bearer ${token}` },
              credentials: 'include',
            });
            if (!assetRes.ok) {
              throw new Error(`Failed to fetch addon script (${assetRes.status})`);
            }
            const code = await assetRes.text();
            if (cancelled) return;
            // Execute in a function scope with MyelinAddon available
            // eslint-disable-next-line no-new-func
            const runner = new Function('MyelinAddon', `${code}\n;`);
            runner(window.MyelinAddon);
            loadedKeys.current.add(addon.addonKey);
          } catch (error) {
            clearAddonApiPermissions(addon.addonKey);
            markAddonError(addon.addonKey);
            console.error('[MyelinAddon] failed to load', addon.addonKey, error);
            showToast({
              type: 'error',
              message: `Addon ${addon.name || addon.addonKey} failed to load`,
            });
          }
        }

        // Unload addons that disappeared
        for (const key of Array.from(loadedKeys.current)) {
          if (!addons.some((a) => a.addonKey === key)) {
            unloadAddonRegistrations(key);
            unmarkAddonLoaded(key);
            clearAddonApiPermissions(key);
            loadedKeys.current.delete(key);
          }
        }
      } catch (error) {
        console.error('[MyelinAddon] active catalog failed', error);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [token, isCustomerUser, showToast]);

  // Poll reload token lightly when tab focused (dev reload / activate)
  useEffect(() => {
    if (!token || isCustomerUser) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`${getApiUrl()}/api/addons/active`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
        });
        const json = await res.json();
        const next = String(json?.data?.reloadToken || '');
        if (next && next !== reloadTokenRef.current) {
          // trigger effect by clearing loaded set via token bump simulation
          for (const key of Array.from(loadedKeys.current)) {
            unloadAddonRegistrations(key);
            unmarkAddonLoaded(key);
            clearAddonApiPermissions(key);
          }
          loadedKeys.current.clear();
          reloadTokenRef.current = '';
          // force re-fetch by dispatching a custom event listened below
          window.dispatchEvent(new Event('myelin-addons-reload'));
        }
      } catch {
        // ignore
      }
    }, devMode ? 2000 : 8000);
    return () => window.clearInterval(id);
  }, [token, isCustomerUser, devMode]);

  useEffect(() => {
    if (!token || isCustomerUser) return;
    const onReload = () => {
      // Re-run load path by resetting reload token ref and refetching
      reloadTokenRef.current = '';
      void (async () => {
        const res = await fetch(`${getApiUrl()}/api/addons/active`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
        });
        const json = await res.json();
        if (!json?.success) return;
        reloadTokenRef.current = String(json.data?.reloadToken || '');
        const addons = (json.data?.addons || []) as ActiveAddon[];
        for (const addon of addons) {
          if (addon.hostApi !== HOST_API_VERSION || !addon.frontendEntryUrl) continue;
          try {
            unloadAddonRegistrations(addon.addonKey);
            unmarkAddonLoaded(addon.addonKey);
            setAddonApiPermissions(addon.addonKey, addon.permissions || []);
            const assetRes = await fetch(`${getApiUrl()}${addon.frontendEntryUrl}`, {
              headers: { Authorization: `Bearer ${token}` },
              credentials: 'include',
            });
            const code = await assetRes.text();
            // eslint-disable-next-line no-new-func
            const runner = new Function('MyelinAddon', `${code}\n;`);
            runner(window.MyelinAddon);
            loadedKeys.current.add(addon.addonKey);
          } catch (error) {
            unmarkAddonLoaded(addon.addonKey);
            clearAddonApiPermissions(addon.addonKey);
            markAddonError(addon.addonKey);
            console.error('[MyelinAddon] reload failed', addon.addonKey, error);
          }
        }
      })();
    };
    window.addEventListener('myelin-addons-reload', onReload);
    return () => window.removeEventListener('myelin-addons-reload', onReload);
  }, [token, isCustomerUser]);

  return (
    <ConfirmAlertModal
      isOpen={!!confirmState}
      type="confirm"
      title={confirmState?.title || ''}
      message={confirmState?.message || ''}
      onClose={() => {
        confirmState?.resolve(false);
        setConfirmState(null);
      }}
      onConfirm={() => {
        confirmState?.resolve(true);
        setConfirmState(null);
      }}
      confirmLabel="Confirm"
    />
  );
}
