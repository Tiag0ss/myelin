/** Default in-app user manual route when no custom help URL is configured. */
export const DEFAULT_USER_MANUAL_HREF = '/docs';

export type ResolvedUserManualLink = {
  href: string;
  /** True when opening an absolute http(s) URL (use target=_blank). */
  external: boolean;
};

/**
 * Resolve the chrome "User Manual" / help link from Administration → helpUrl.
 * Empty/invalid values fall back to the built-in `/docs` route.
 */
export function resolveUserManualLink(helpUrl?: string | null): ResolvedUserManualLink {
  const trimmed = (helpUrl ?? '').trim();
  if (!trimmed) {
    return { href: DEFAULT_USER_MANUAL_HREF, external: false };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return { href: trimmed, external: true };
  }
  if (trimmed.startsWith('/')) {
    return { href: trimmed, external: false };
  }
  return { href: DEFAULT_USER_MANUAL_HREF, external: false };
}
