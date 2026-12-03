import { HOST_API_VERSION } from '@/lib/addons/constants';
import {
  buildAddonSdkCatalog,
  isAddonSdkOptIn,
  toolAddonSdkCatalog,
  toolAddonSdkGuide,
  toolValidateAddonManifest,
} from '../../server/modules/mcp/addonSdkTools';

describe('isAddonSdkOptIn', () => {
  it('is false by default', () => {
    expect(isAddonSdkOptIn(undefined)).toBe(false);
    expect(isAddonSdkOptIn(null)).toBe(false);
    expect(isAddonSdkOptIn('')).toBe(false);
    expect(isAddonSdkOptIn('0')).toBe(false);
    expect(isAddonSdkOptIn('false')).toBe(false);
  });

  it('accepts 1 / true / yes (case-insensitive)', () => {
    expect(isAddonSdkOptIn('1')).toBe(true);
    expect(isAddonSdkOptIn('true')).toBe(true);
    expect(isAddonSdkOptIn('YES')).toBe(true);
    expect(isAddonSdkOptIn(['0', '1'])).toBe(true);
  });
});

describe('buildAddonSdkCatalog', () => {
  it('includes hostApi and known targets/regions', () => {
    const catalog = buildAddonSdkCatalog();
    expect(catalog.hostApi).toBe(HOST_API_VERSION);
    expect(catalog.targets).toContain('task.detail');
    expect(catalog.regions).toContain('details.afterDescription');
    expect(catalog.contributionTypes).toContain('panel');
    expect(catalog.hostMethods).toContain('contribute');
    expect(catalog.events).toContain('task:afterSave');
  });
});

describe('toolAddonSdkCatalog / toolAddonSdkGuide', () => {
  it('returns success payloads as MCP text JSON', () => {
    const catalog = toolAddonSdkCatalog();
    expect(catalog.isError).toBeFalsy();
    const catalogBody = JSON.parse(catalog.content[0].text);
    expect(catalogBody.success).toBe(true);
    expect(catalogBody.data.hostApi).toBe(HOST_API_VERSION);

    const guide = toolAddonSdkGuide();
    const guideBody = JSON.parse(guide.content[0].text);
    expect(guideBody.success).toBe(true);
    expect(guideBody.data.packageLayout).toEqual(
      expect.arrayContaining(['manifest.json (required)'])
    );
  });
});

describe('toolValidateAddonManifest', () => {
  const validManifest = {
    id: 'sample-task-panel',
    name: 'Sample',
    version: '1.0.0',
    hostApi: HOST_API_VERSION,
    frontend: { entry: 'frontend/main.js' },
  };

  it('accepts a valid manifest object', () => {
    const result = toolValidateAddonManifest({ manifest: validManifest });
    expect(result.isError).toBeFalsy();
    const body = JSON.parse(result.content[0].text);
    expect(body.success).toBe(true);
    expect(body.data.manifest.id).toBe('sample-task-panel');
  });

  it('accepts a JSON string manifest', () => {
    const result = toolValidateAddonManifest({ manifest: JSON.stringify(validManifest) });
    expect(result.isError).toBeFalsy();
    const body = JSON.parse(result.content[0].text);
    expect(body.success).toBe(true);
  });

  it('rejects an invalid manifest', () => {
    const result = toolValidateAddonManifest({
      manifest: { id: 'BAD', name: 'x', version: '1.0.0', hostApi: HOST_API_VERSION },
    });
    expect(result.isError).toBe(true);
    const body = JSON.parse(result.content[0].text);
    expect(body.success).toBe(false);
    expect(body.errors?.length).toBeGreaterThan(0);
  });

  it('validates optional tables[] against Addon_* naming', () => {
    const ok = toolValidateAddonManifest({
      manifest: { ...validManifest, tables: ['Addon_SampleTaskPanel_Notes'] },
      tables: [
        {
          TableName: 'Addon_SampleTaskPanel_Notes',
          PrimaryKeyFields: 'Id',
          Fields: [{ FieldName: 'Id', DataType: 'int' }],
        },
      ],
    });
    expect(ok.isError).toBeFalsy();

    const bad = toolValidateAddonManifest({
      manifest: validManifest,
      tables: [
        {
          TableName: 'Notes',
          PrimaryKeyFields: 'Id',
          Fields: [{ FieldName: 'Id', DataType: 'int' }],
        },
      ],
    });
    expect(bad.isError).toBe(true);
    const body = JSON.parse(bad.content[0].text);
    expect(body.errors[0]).toMatch(/Addon_/);
  });
});
