import { HOST_API_VERSION } from '@/lib/addons/constants';
import {
  menuHrefAllowed,
  parseAddonManifest,
  parseTableJson,
} from '@/lib/addons/manifestValidate';
import { compareSemver, isValidSemver } from '@/lib/addons/semver';
import { isValidAddonTableName } from '@/lib/addons/tableNames';
import { isSafeZipEntryPath } from '@/lib/addons/zipPaths';
import {
  clearAllRegistrations,
  contribute,
  listContributions,
  unloadAddonRegistrations,
} from '@/lib/addons/contributionRegistry';
import {
  isApiPathAllowedForAddon,
  normalizePermissionPrefix,
  parseManifestPermissions,
} from '@/lib/addons/apiPermissions';

describe('addon semver', () => {
  it('validates semver', () => {
    expect(isValidSemver('1.0.0')).toBe(true);
    expect(isValidSemver('1.2.3-beta.1')).toBe(true);
    expect(isValidSemver('nope')).toBe(false);
  });

  it('compares versions', () => {
    expect(compareSemver('1.0.0', '1.0.1')).toBeLessThan(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
  });
});

describe('addon zip paths', () => {
  it('rejects traversal', () => {
    expect(isSafeZipEntryPath('../etc/passwd')).toBe(false);
    expect(isSafeZipEntryPath('/abs')).toBe(false);
    expect(isSafeZipEntryPath('frontend/main.js')).toBe(true);
  });
});

describe('addon table names', () => {
  it('requires Addon_ prefix with key token', () => {
    expect(isValidAddonTableName('Addon_SampleTaskPanel_Notes', 'sample-task-panel')).toBe(true);
    expect(isValidAddonTableName('Notes', 'sample-task-panel')).toBe(false);
    expect(isValidAddonTableName('Addon_Other_Notes', 'sample-task-panel')).toBe(false);
  });
});

describe('addon manifest', () => {
  it('accepts a valid manifest', () => {
    const result = parseAddonManifest({
      id: 'sample-task-panel',
      name: 'Sample',
      version: '1.0.0',
      hostApi: HOST_API_VERSION,
      menus: [{ id: 'm1', label: 'Notes', href: '/addons/sample-task-panel/notes' }],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects wrong hostApi', () => {
    const result = parseAddonManifest({
      id: 'sample-task-panel',
      name: 'Sample',
      version: '1.0.0',
      hostApi: 999,
    });
    expect(result.ok).toBe(false);
  });

  it('rejects menu outside /addons/<id>', () => {
    expect(menuHrefAllowed('sample-task-panel', '/addons/sample-task-panel/notes')).toBe(true);
    expect(menuHrefAllowed('sample-task-panel', '/tasks')).toBe(false);
  });

  it('validates table JSON collisions', () => {
    const core = new Set(['Tasks']);
    const other = new Set<string>();
    const ok = parseTableJson(
      {
        TableName: 'Addon_SampleTaskPanel_Notes',
        PrimaryKeyFields: 'Id',
        Fields: [{ FieldName: 'Id', DataType: 'int' }],
      },
      'sample-task-panel',
      core,
      other
    );
    expect(ok.ok).toBe(true);

    const bad = parseTableJson(
      {
        TableName: 'Tasks',
        PrimaryKeyFields: 'Id',
        Fields: [{ FieldName: 'Id', DataType: 'int' }],
      },
      'sample-task-panel',
      core,
      other
    );
    expect(bad.ok).toBe(false);
  });
});

describe('addon contribution unload', () => {
  afterEach(() => clearAllRegistrations());

  it('unloads contributions for one addon only', () => {
    contribute({
      id: 'a1',
      addonKey: 'alpha',
      target: 'task.detail',
      region: 'actions',
      type: 'button',
      label: 'A',
    });
    contribute({
      id: 'b1',
      addonKey: 'beta',
      target: 'task.detail',
      region: 'actions',
      type: 'button',
      label: 'B',
    });
    unloadAddonRegistrations('alpha');
    const left = listContributions('task.detail', 'actions');
    expect(left).toHaveLength(1);
    expect(left[0].addonKey).toBe('beta');
  });
});

describe('addon api permissions', () => {
  it('normalizes permission prefixes', () => {
    expect(normalizePermissionPrefix('/api/tasks/')).toBe('/api/tasks');
    expect(normalizePermissionPrefix('https://evil')).toBeNull();
    expect(normalizePermissionPrefix('/tasks')).toBeNull();
  });

  it('allows all paths when permissions are empty', () => {
    expect(isApiPathAllowedForAddon('/api/anything', [], 'sample-task-panel')).toBe(true);
  });

  it('always allows own addonData routes', () => {
    expect(
      isApiPathAllowedForAddon(
        '/api/addons/sample-task-panel/data/Addon_SampleTaskPanel_Notes',
        ['/api/tasks'],
        'sample-task-panel'
      )
    ).toBe(true);
  });

  it('enforces declared prefixes', () => {
    const perms = parseManifestPermissions(['/api/tasks', '/api/tickets/']);
    expect(isApiPathAllowedForAddon('/api/tasks/1', perms, 'x')).toBe(true);
    expect(isApiPathAllowedForAddon('/api/tickets', perms, 'x')).toBe(true);
    expect(isApiPathAllowedForAddon('/api/admin/users', perms, 'x')).toBe(false);
  });

  it('rejects invalid permissions in manifest', () => {
    const result = parseAddonManifest({
      id: 'sample-task-panel',
      name: 'Sample',
      version: '1.0.0',
      hostApi: HOST_API_VERSION,
      permissions: ['not-an-api-path'],
    });
    expect(result.ok).toBe(false);
  });
});
