/** Host SDK major version — must match manifest.hostApi for load. */
export const HOST_API_VERSION = 1;

export const KNOWN_CONTRIBUTION_TARGETS = [
  'task.detail',
] as const;

export const KNOWN_CONTRIBUTION_REGIONS = [
  'actions',
  'fields',
  'tabs',
  'sidebar',
  'footer',
] as const;

export const KNOWN_CONTRIBUTION_TYPES = [
  'button',
  'text',
  'textarea',
  'select',
  'checkbox',
  'tab',
  'panel',
] as const;

export const MAX_ADDON_ZIP_BYTES = 25 * 1024 * 1024;

export type KnownContributionTarget = (typeof KNOWN_CONTRIBUTION_TARGETS)[number];
export type KnownContributionRegion = (typeof KNOWN_CONTRIBUTION_REGIONS)[number];
export type KnownContributionType = (typeof KNOWN_CONTRIBUTION_TYPES)[number];
