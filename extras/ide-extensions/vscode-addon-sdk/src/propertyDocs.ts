/** Hover / completion docs for ContributionDef / host API property names. */
export const PROPERTY_DOCS: Record<string, string> = {
  id: 'Unique contribution id within the addon (e.g. `my-addon.header-note`).',
  target: 'Host screen or modal that mounts the contribution. Must be a known host target.',
  region:
    'Slot on the target. Fixed regions (`header`, `actions`, `details.end`, …) or `tab.<tabId>` / `tab.body`.',
  type: 'Contribution widget type: `panel` | `button` | `text` | `textarea` | `select` | `checkbox` | `tab`.',
  order: 'Sort order among contributions in the same region (lower first).',
  label: 'Visible label for buttons, fields, and tabs.',
  placeholder: 'Placeholder text for text / textarea / select fields.',
  options: 'Select options: `{ value, label }[]`.',
  tabId: "Required when `type: 'tab'` — id merged into PageTabs.",
  when: 'Optional predicate `(ctx) => boolean`. Hide contribution when false.',
  onClick: 'Click handler `(ctx, value?) => void` for buttons.',
  onChange: 'Change handler `(ctx, value) => void` for fields.',
  onSubmit: 'Submit handler `(ctx, value) => void` when applicable.',
  render: 'Custom DOM renderer `(el, ctx) => void | disposer` for `panel` / `tab`.',
  path: 'Page path under `/addons/<id>/…` (no leading slash in registerPage).',
  title: 'Page title shown in the shell.',
  href: 'Menu link. Must stay under `/addons/<id>/…`.',
  section: 'Optional menu section hint.',
  icon: 'Optional menu icon hint.',
  addonKey: 'Usually inferred from `register({ id })`; rarely set manually.',
};

export const API_MEMBER_DOCS: Record<string, string> = {
  register: 'Bind addon id and run `setup()` with host context.',
  contribute: 'Register a UI contribution on a host target/region.',
  registerPage: 'Register a page at `/addons/<id>/<path>`.',
  registerMenu: 'Add an item under sidebar **Extensions**.',
  on: 'Subscribe to a client event bus name (e.g. `task:afterSave`).',
  emit: 'Emit a client event (rare in addons).',
  getContext: 'Snapshot of user / org / open task / ticket / activeTab.',
  api: 'Session JWT HTTP helpers + `api.addonData` for Addon_* tables.',
  ui: 'Host UI kit: toast, confirm, button, textField, textarea, select, checkbox, helpText.',
  hostApi: 'Host major version (must match manifest `hostApi`).',
};

export function isValidRegion(region: string, knownRegions: Set<string>): boolean {
  if (knownRegions.has(region)) return true;
  return /^tab\.[a-z0-9][a-z0-9._-]*$/i.test(region);
}
