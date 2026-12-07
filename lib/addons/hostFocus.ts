/**
 * Tracks which AddonContributionHost surfaces are currently mounted and which
 * one is in UI focus — used by Addon Devtools to show items on the active view/tab.
 */

export type AddonHostMount = {
  mountId: string;
  target: string;
  regions: string[];
  activeTabId?: string;
  /** Higher = more specific surface (modal/detail over page). */
  priority: number;
  updatedAt: number;
};

const mounts = new Map<string, AddonHostMount>();
const listeners = new Set<() => void>();
let focusedMountId: string | null = null;

function notify(): void {
  for (const l of Array.from(listeners)) {
    try {
      l();
    } catch {
      // ignore
    }
  }
}

export function subscribeHostFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function priorityForTarget(target: string): number {
  if (target.endsWith('.form') || target.includes('.edit') || target === 'timer.start') return 30;
  if (target.endsWith('.detail')) return 20;
  if (target === 'addons.host') return 15;
  if (target.endsWith('.page') || target === 'portal.dashboard') return 10;
  return 5;
}

export function registerHostMount(input: {
  mountId: string;
  target: string;
  regions: string[];
  activeTabId?: string;
}): void {
  const prev = mounts.get(input.mountId);
  mounts.set(input.mountId, {
    mountId: input.mountId,
    target: input.target,
    regions: [...input.regions],
    activeTabId: input.activeTabId,
    priority: priorityForTarget(input.target),
    updatedAt: Date.now(),
  });
  // Prefer focusing newly mounted high-priority surfaces (e.g. opening a modal)
  if (
    !focusedMountId ||
    !mounts.has(focusedMountId) ||
    priorityForTarget(input.target) > (prev?.priority ?? -1)
  ) {
    const current = focusedMountId ? mounts.get(focusedMountId) : null;
    if (!current || priorityForTarget(input.target) >= current.priority) {
      focusedMountId = input.mountId;
    }
  }
  notify();
}

export function unregisterHostMount(mountId: string): void {
  mounts.delete(mountId);
  if (focusedMountId === mountId) {
    focusedMountId = pickDefaultFocusId();
  }
  notify();
}

export function setFocusedHostMount(mountId: string): void {
  if (!mounts.has(mountId)) return;
  if (focusedMountId === mountId) return;
  focusedMountId = mountId;
  notify();
}

function pickDefaultFocusId(): string | null {
  const list = Array.from(mounts.values()).sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.updatedAt - a.updatedAt;
  });
  return list[0]?.mountId ?? null;
}

export function getFocusedHostMount(): AddonHostMount | null {
  if (focusedMountId && mounts.has(focusedMountId)) {
    return mounts.get(focusedMountId) || null;
  }
  const id = pickDefaultFocusId();
  return id ? mounts.get(id) || null : null;
}

export function listHostMounts(): AddonHostMount[] {
  return Array.from(mounts.values()).sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.updatedAt - a.updatedAt;
  });
}

/** All regions currently mounted for a target (union across host instances). */
export function mountedRegionsForTarget(target: string): string[] {
  const set = new Set<string>();
  for (const m of mounts.values()) {
    if (m.target !== target) continue;
    for (const r of m.regions) set.add(r);
  }
  return Array.from(set);
}

export function activeTabForTarget(target: string): string | undefined {
  const focused = getFocusedHostMount();
  if (focused?.target === target && focused.activeTabId) return focused.activeTabId;
  for (const m of listHostMounts()) {
    if (m.target === target && m.activeTabId) return m.activeTabId;
  }
  return undefined;
}
