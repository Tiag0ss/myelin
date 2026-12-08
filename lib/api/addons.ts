import { getApiUrl } from '@/lib/api/config';

async function parseJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export async function listAddons(token: string) {
  const res = await fetch(`${getApiUrl()}/api/addons`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to list addons');
  return json.data as {
    addons: Array<{
      id: number;
      addonKey: string;
      name: string;
      description: string | null;
      isEnabled: boolean;
      activeVersionId: number | null;
      activeVersion: string | null;
      versions: Array<{ id: number; version: string; createdAt?: string }>;
      source: string;
      hasDevOverlay?: boolean;
      overriddenByDev: boolean;
      tableCount: number;
      userAccess: {
        enabled: number;
        disabled: number;
        disabledUsernames: string[];
      };
    }>;
    devMode: boolean;
    reloadToken: string;
  };
}

export async function uploadAddonZip(token: string, file: File) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const fileData = btoa(binary);
  const res = await fetch(`${getApiUrl()}/api/addons/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ fileName: file.name, fileData }),
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Upload failed');
  return json;
}

export async function activateAddonVersion(token: string, addonId: number, versionId: number) {
  const res = await fetch(`${getApiUrl()}/api/addons/${addonId}/activate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ versionId }),
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to select version');
  return json;
}

export async function enableAddon(token: string, addonId: number) {
  const res = await fetch(`${getApiUrl()}/api/addons/${addonId}/enable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to turn Active on');
  return json;
}

export async function disableAddon(token: string, addonId: number) {
  const res = await fetch(`${getApiUrl()}/api/addons/${addonId}/disable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to turn Active off');
  return json;
}

export async function enableAddonByKey(token: string, addonKey: string) {
  const res = await fetch(`${getApiUrl()}/api/addons/by-key/${encodeURIComponent(addonKey)}/enable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to turn Active on');
  return json;
}

export async function disableAddonByKey(token: string, addonKey: string) {
  const res = await fetch(`${getApiUrl()}/api/addons/by-key/${encodeURIComponent(addonKey)}/disable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to turn Active off');
  return json;
}

export async function deleteAddonVersion(token: string, addonId: number, versionId: number) {
  const res = await fetch(`${getApiUrl()}/api/addons/${addonId}/versions/${versionId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Delete failed');
  return json;
}

export async function removeAddon(token: string, addonId: number) {
  const res = await fetch(`${getApiUrl()}/api/addons/${addonId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to remove addon');
  return json;
}

export async function reloadDevAddons(token: string) {
  const res = await fetch(`${getApiUrl()}/api/addons/dev/reload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Reload failed');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('myelin-addons-reload'));
  }
  return json;
}

export type AddonUserAccessEntry = {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  isActive: boolean;
  enabled: boolean;
  hasOverride: boolean;
};

export async function listAddonUserAccess(token: string, addonKey: string, search?: string) {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const res = await fetch(
    `${getApiUrl()}/api/addons/${encodeURIComponent(addonKey)}/user-access${qs}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
    }
  );
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to list user access');
  return json.data as { addonKey: string; users: AddonUserAccessEntry[] };
}

export async function setAddonUserAccess(
  token: string,
  addonKey: string,
  userId: number,
  enabled: boolean
) {
  const res = await fetch(
    `${getApiUrl()}/api/addons/${encodeURIComponent(addonKey)}/user-access`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ userId, enabled }),
    }
  );
  const json = await parseJson(res);
  if (!res.ok || !json.success) throw new Error(json.message || 'Failed to update user access');
  return json;
}
