/**
 * Lightweight harness: register contribute() without mounting React hosts.
 */
import {
  clearAllRegistrations,
  contribute,
  debugRegistrySnapshot,
  listContributions,
  unloadAddonRegistrations,
} from '@/lib/addons/contributionRegistry';

describe('addon contribute harness', () => {
  afterEach(() => {
    clearAllRegistrations();
  });

  it('registers and lists contributions by target/region', () => {
    contribute({
      id: 'harness.panel',
      addonKey: 'harness',
      target: 'projects.page',
      region: 'header',
      type: 'panel',
      order: 1,
      render: () => undefined,
    });
    contribute({
      id: 'harness.btn',
      addonKey: 'harness',
      target: 'projects.page',
      region: 'actions',
      type: 'button',
      order: 2,
      label: 'Go',
    });

    const header = listContributions('projects.page', 'header');
    expect(header).toHaveLength(1);
    expect(header[0].id).toBe('harness.panel');

    const all = listContributions('projects.page');
    expect(all.map((c) => c.id)).toEqual(['harness.panel', 'harness.btn']);
  });

  it('unloads by addon key', () => {
    contribute({
      id: 'a.one',
      addonKey: 'a',
      target: 'task.detail',
      region: 'sidebar',
      type: 'panel',
    });
    contribute({
      id: 'b.one',
      addonKey: 'b',
      target: 'task.detail',
      region: 'sidebar',
      type: 'panel',
    });
    unloadAddonRegistrations('a');
    expect(listContributions('task.detail').map((c) => c.id)).toEqual(['b.one']);
  });

  it('debug snapshot omits functions', () => {
    contribute({
      id: 'snap.x',
      addonKey: 'snap',
      target: 'ticket.form',
      region: 'fields',
      type: 'text',
      label: 'X',
      render: () => undefined,
    });
    const snap = debugRegistrySnapshot();
    expect(snap.contributions).toEqual([
      expect.objectContaining({
        id: 'snap.x',
        addonKey: 'snap',
        target: 'ticket.form',
        region: 'fields',
        type: 'text',
        label: 'X',
      }),
    ]);
    expect(Object.keys(snap.contributions[0])).not.toContain('render');
  });
});
