/** Pure helpers for MyelinAddon.ui.tabs (PageTabs-aligned). */

export type AddonUiTabDef = {
  id: string;
  label: string;
  disabled?: boolean;
  render?: (panel: HTMLElement) => void | (() => void);
};

export function resolveAddonUiTabsActiveId(
  tabs: Array<{ id: string; disabled?: boolean }>,
  preferred?: string | null
): string | null {
  if (!tabs.length) return null;
  if (preferred) {
    const match = tabs.find((t) => t.id === preferred && !t.disabled);
    if (match) return match.id;
  }
  const firstEnabled = tabs.find((t) => !t.disabled);
  return firstEnabled ? firstEnabled.id : tabs[0].id;
}

export function addonUiTabButtonClass(active: boolean, disabled?: boolean): string {
  return [
    'shrink-0 rounded-t-[var(--pm-radius-sm)] px-2.5 py-1.5 text-xs font-semibold tracking-wide transition-colors',
    active
      ? 'bg-[var(--pm-surface-2)] text-[var(--pm-text)] border border-b-transparent border-[var(--pm-border)]'
      : 'text-[var(--pm-muted)] hover:text-[var(--pm-text)]',
    disabled ? 'cursor-not-allowed opacity-40 hover:text-[var(--pm-muted)]' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
