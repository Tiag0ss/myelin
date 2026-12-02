import { getApiUrl } from '@/lib/api/config';
import { isApiPathAllowedForAddon } from '@/lib/addons/apiPermissions';
import { isValidAddonTableName } from '@/lib/addons/tableNames';

type TokenGetter = () => string | null;

let getToken: TokenGetter = () => null;
/** Stack so nested runWithAddonKey calls restore correctly. */
const addonKeyStack: string[] = [];
/** Addons that have successfully registered in this session. */
const loadedAddonKeys = new Set<string>();
/** Manifest permissions[] per loaded addon (empty = unrestricted). */
const addonPermissions = new Map<string, string[]>();

export function setAddonApiTokenGetter(getter: TokenGetter): void {
  getToken = getter;
}

export function setCurrentAddonKey(addonKey: string | null): void {
  if (addonKey) {
    if (addonKeyStack[addonKeyStack.length - 1] !== addonKey) {
      addonKeyStack.push(addonKey);
    }
  } else if (addonKeyStack.length > 0) {
    addonKeyStack.pop();
  }
}

export function getCurrentAddonKey(): string | null {
  return addonKeyStack[addonKeyStack.length - 1] || null;
}

export function markAddonLoaded(addonKey: string): void {
  loadedAddonKeys.add(addonKey);
}

export function unmarkAddonLoaded(addonKey: string): void {
  loadedAddonKeys.delete(addonKey);
}

export function clearLoadedAddons(): void {
  loadedAddonKeys.clear();
  addonKeyStack.length = 0;
  addonPermissions.clear();
}

export function setAddonApiPermissions(addonKey: string, permissions: string[] | null | undefined): void {
  addonPermissions.set(addonKey, Array.isArray(permissions) ? permissions : []);
}

export function clearAddonApiPermissions(addonKey: string): void {
  addonPermissions.delete(addonKey);
}

/**
 * Run work with addonKey bound for addonData (supports sync return + thenables).
 */
export function runWithAddonKey<T>(addonKey: string, fn: () => T): T {
  addonKeyStack.push(addonKey);
  try {
    const result = fn();
    if (result != null && typeof (result as { then?: unknown }).then === 'function') {
      return Promise.resolve(result).finally(() => {
        if (addonKeyStack[addonKeyStack.length - 1] === addonKey) {
          addonKeyStack.pop();
        }
      }) as T;
    }
    if (addonKeyStack[addonKeyStack.length - 1] === addonKey) {
      addonKeyStack.pop();
    }
    return result;
  } catch (error) {
    if (addonKeyStack[addonKeyStack.length - 1] === addonKey) {
      addonKeyStack.pop();
    }
    throw error;
  }
}

function resolveAddonKey(table?: string, explicit?: string): string {
  if (explicit && explicit.trim()) return explicit.trim();
  const fromStack = getCurrentAddonKey();
  if (fromStack) return fromStack;

  if (table) {
    const matches = Array.from(loadedAddonKeys).filter((key) => isValidAddonTableName(table, key));
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error(`Ambiguous addon context for table ${table}; call from an addon handler`);
    }
  }

  if (loadedAddonKeys.size === 1) {
    return Array.from(loadedAddonKeys)[0];
  }

  throw new Error('No active addon context for addonData');
}

function normalizeApiPath(path: string): string {
  if (!path.startsWith('/api/')) {
    throw new Error('Only /api/... paths are allowed');
  }
  if (path.includes('://') || path.startsWith('//')) {
    throw new Error('Absolute URLs are not allowed');
  }
  return path;
}

export type AddonApiResult<T = unknown> = {
  success: boolean;
  data?: T;
  message?: string;
  status: number;
  raw?: unknown;
};

async function request<T = unknown>(
  method: string,
  apiPath: string,
  options?: { body?: unknown; headers?: Record<string, string> }
): Promise<AddonApiResult<T>> {
  const path = normalizeApiPath(apiPath);
  const addonKey = getCurrentAddonKey();
  if (addonKey) {
    const allowed = isApiPathAllowedForAddon(path, addonPermissions.get(addonKey) || [], addonKey);
    if (!allowed) {
      return {
        success: false,
        message: `API path not allowed by addon permissions: ${path}`,
        status: 403,
      };
    }
  }
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options?.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${getApiUrl()}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let raw: unknown = null;
  try {
    raw = await res.json();
  } catch {
    raw = null;
  }
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    success: !!obj.success || res.ok,
    data: (obj.data as T) ?? (raw as T),
    message: typeof obj.message === 'string' ? obj.message : undefined,
    status: res.status,
    raw,
  };
}

type AddonDataOpts = {
  addonKey?: string;
  limit?: number;
  offset?: number;
  filters?: Record<string, string | number>;
};

export const addonApi = {
  get: <T = unknown>(path: string) => request<T>('GET', path),
  post: <T = unknown>(path: string, opts?: { body?: unknown }) => request<T>('POST', path, opts),
  put: <T = unknown>(path: string, opts?: { body?: unknown }) => request<T>('PUT', path, opts),
  patch: <T = unknown>(path: string, opts?: { body?: unknown }) => request<T>('PATCH', path, opts),
  delete: <T = unknown>(path: string) => request<T>('DELETE', path),
  addonData: {
    list: async (table: string, opts?: AddonDataOpts) => {
      const key = resolveAddonKey(table, opts?.addonKey);
      const params = new URLSearchParams();
      if (opts?.limit != null) params.set('limit', String(opts.limit));
      if (opts?.offset != null) params.set('offset', String(opts.offset));
      if (opts?.filters) {
        for (const [k, v] of Object.entries(opts.filters)) params.set(k, String(v));
      }
      const q = params.toString();
      return request(
        'GET',
        `/api/addons/${encodeURIComponent(key)}/data/${encodeURIComponent(table)}${q ? `?${q}` : ''}`
      );
    },
    get: async (table: string, id: string | number, opts?: { addonKey?: string }) => {
      const key = resolveAddonKey(table, opts?.addonKey);
      return request(
        'GET',
        `/api/addons/${encodeURIComponent(key)}/data/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`
      );
    },
    create: async (table: string, body: Record<string, unknown>, opts?: { addonKey?: string }) => {
      const key = resolveAddonKey(table, opts?.addonKey);
      return request('POST', `/api/addons/${encodeURIComponent(key)}/data/${encodeURIComponent(table)}`, {
        body,
      });
    },
    update: async (
      table: string,
      id: string | number,
      body: Record<string, unknown>,
      opts?: { addonKey?: string }
    ) => {
      const key = resolveAddonKey(table, opts?.addonKey);
      return request(
        'PUT',
        `/api/addons/${encodeURIComponent(key)}/data/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`,
        { body }
      );
    },
    remove: async (table: string, id: string | number, opts?: { addonKey?: string }) => {
      const key = resolveAddonKey(table, opts?.addonKey);
      return request(
        'DELETE',
        `/api/addons/${encodeURIComponent(key)}/data/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`
      );
    },
  },
};
