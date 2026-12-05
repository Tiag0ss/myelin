import {
  assertNonEmptyScope,
  attachTasksToSprints,
  buildEffectiveProjectIds,
  canWriteViaMcp,
  coerceAllowWrite,
  coerceBooleanFlag,
  coerceOptionalBooleanFlag,
  coerceOptionalNullableId,
  coerceProjectIds,
  coerceSprintStatus,
  coerceStrict,
  clampMcpTaskSearchLimit,
  isMcpQueryOptIn,
  matchApplicationsByRepositoryUrl,
  mcpTaskSearchLikePattern,
  mergeAgentDocs,
  normalizeMcpTaskSearchQuery,
  pickAgentDocForMutation,
  resolveAgentDocWriteTarget,
  resolveMatchedApplications,
  shapeTaskSprintRef,
  shouldUseChatOrgScope,
  sprintAllowedForProject,
  type AgentDocItem,
  type MatchedApplication,
} from '../../server/modules/mcp/scopeHelpers';
import { normalizeRepositoryUrlKey, repositoryUrlsMatch } from '../../server/modules/mcp/repoUrl';

describe('normalizeRepositoryUrlKey', () => {
  it('normalizes https and strips .git / trailing slash', () => {
    expect(normalizeRepositoryUrlKey('https://GitHub.com/Org/Repo.git/')).toBe(
      'github.com/org/repo'
    );
  });

  it('normalizes git@ SSH remotes to the same key', () => {
    expect(normalizeRepositoryUrlKey('git@github.com:Org/Repo.git')).toBe('github.com/org/repo');
    expect(
      repositoryUrlsMatch('https://github.com/Org/Repo', 'git@github.com:Org/Repo.git')
    ).toBe(true);
  });

  it('returns null for empty input', () => {
    expect(normalizeRepositoryUrlKey('')).toBeNull();
    expect(normalizeRepositoryUrlKey(null)).toBeNull();
  });
});

describe('matchApplicationsByRepositoryUrl / ambiguity', () => {
  const apps: MatchedApplication[] = [
    { id: 1, name: 'A', organizationId: 10, repositoryUrl: 'https://github.com/acme/one.git' },
    { id: 2, name: 'B', organizationId: 10, repositoryUrl: 'git@github.com:acme/two.git' },
    { id: 3, name: 'C', organizationId: 11, repositoryUrl: 'https://github.com/acme/one' },
  ];

  it('returns zero matches when nothing aligns', () => {
    expect(matchApplicationsByRepositoryUrl(apps, 'https://github.com/other/x')).toEqual([]);
  });

  it('returns one match when unique', () => {
    expect(matchApplicationsByRepositoryUrl(apps, 'https://github.com/acme/two')).toEqual([
      apps[1],
    ]);
  });

  it('returns multiple matches for the same remote key', () => {
    const matched = matchApplicationsByRepositoryUrl(apps, 'git@github.com:acme/one.git');
    expect(matched.map((a) => a.id).sort()).toEqual([1, 3]);
  });

  it('resolveMatchedApplications requires applicationId when ambiguous', () => {
    const candidates = [apps[0], apps[2]];
    expect(resolveMatchedApplications(candidates)).toEqual({
      matched: [],
      ambiguous: true,
      needsDisambiguation: true,
    });
    expect(resolveMatchedApplications(candidates, 3)).toEqual({
      matched: [apps[2]],
      ambiguous: false,
      needsDisambiguation: false,
    });
  });
});

describe('buildEffectiveProjectIds / assertNonEmptyScope', () => {
  it('strict uses only file project ids', () => {
    expect(
      buildEffectiveProjectIds({
        strict: true,
        fileProjectIds: [1, 2, 2],
        applicationLinkedProjectIds: [9, 10],
      })
    ).toEqual([1, 2]);
  });

  it('non-strict unions file and application-linked ids', () => {
    expect(
      buildEffectiveProjectIds({
        strict: false,
        fileProjectIds: [1],
        applicationLinkedProjectIds: [2, 1],
      })
    ).toEqual([1, 2]);
  });

  it('errors on strict with empty projectIds', () => {
    expect(
      assertNonEmptyScope({
        strict: true,
        fileProjectIds: [],
        repositoryUrl: 'https://github.com/a/b',
        matchedApplicationCount: 1,
      })
    ).toMatch(/strict/i);
  });

  it('errors when no projectIds and no repositoryUrl', () => {
    expect(
      assertNonEmptyScope({
        strict: false,
        fileProjectIds: [],
        repositoryUrl: null,
        matchedApplicationCount: 0,
      })
    ).toMatch(/projectIds|repositoryUrl/i);
  });

  it('errors when remote given but zero app matches and no projectIds', () => {
    expect(
      assertNonEmptyScope({
        strict: false,
        fileProjectIds: [],
        repositoryUrl: 'https://github.com/a/b',
        matchedApplicationCount: 0,
      })
    ).toMatch(/No Application matched/i);
  });

  it('allows non-strict scope via matched application only', () => {
    expect(
      assertNonEmptyScope({
        strict: false,
        fileProjectIds: [],
        repositoryUrl: 'https://github.com/a/b',
        matchedApplicationCount: 1,
      })
    ).toBeNull();
  });

  it('allows empty projectIds/repositoryUrl when allowEmptyForChat', () => {
    expect(
      assertNonEmptyScope({
        strict: false,
        fileProjectIds: [],
        repositoryUrl: null,
        matchedApplicationCount: 0,
        allowEmptyForChat: true,
      })
    ).toBeNull();
  });
});

describe('shouldUseChatOrgScope / isMcpQueryOptIn', () => {
  it('parses truthy chat/addonSdk-style query flags', () => {
    expect(isMcpQueryOptIn(undefined)).toBe(false);
    expect(isMcpQueryOptIn('0')).toBe(false);
    expect(isMcpQueryOptIn('1')).toBe(true);
    expect(isMcpQueryOptIn('true')).toBe(true);
    expect(isMcpQueryOptIn('YES')).toBe(true);
    expect(isMcpQueryOptIn(['no', '1'])).toBe(true);
  });

  it('uses org membership only when chatMode and no projectIds/repo', () => {
    expect(
      shouldUseChatOrgScope({
        chatMode: true,
        projectIds: [],
        repositoryUrl: null,
      })
    ).toBe(true);
    expect(
      shouldUseChatOrgScope({
        chatMode: true,
        projectIds: null,
        repositoryUrl: '   ',
      })
    ).toBe(true);
  });

  it('does not use chat org scope when projectIds or repositoryUrl are present', () => {
    expect(
      shouldUseChatOrgScope({
        chatMode: true,
        projectIds: [12],
        repositoryUrl: null,
      })
    ).toBe(false);
    expect(
      shouldUseChatOrgScope({
        chatMode: true,
        projectIds: [],
        repositoryUrl: 'https://github.com/acme/repo',
      })
    ).toBe(false);
  });

  it('does not use chat org scope when chatMode is off', () => {
    expect(
      shouldUseChatOrgScope({
        chatMode: false,
        projectIds: [],
        repositoryUrl: null,
      })
    ).toBe(false);
    expect(
      shouldUseChatOrgScope({
        chatMode: null,
        projectIds: [],
        repositoryUrl: null,
      })
    ).toBe(false);
  });
});

describe('normalizeMcpTaskSearchQuery / clampMcpTaskSearchLimit', () => {
  it('requires a trimmed query of at least 2 characters', () => {
    expect(normalizeMcpTaskSearchQuery('')).toEqual({
      ok: false,
      message: expect.stringMatching(/at least 2/i),
    });
    expect(normalizeMcpTaskSearchQuery(' a ')).toEqual({
      ok: false,
      message: expect.stringMatching(/at least 2/i),
    });
    expect(normalizeMcpTaskSearchQuery('  auth  ')).toEqual({ ok: true, query: 'auth' });
  });

  it('rejects oversized queries', () => {
    expect(normalizeMcpTaskSearchQuery('x'.repeat(201)).ok).toBe(false);
  });

  it('builds LIKE pattern and clamps limit', () => {
    expect(mcpTaskSearchLikePattern('login')).toBe('%login%');
    expect(clampMcpTaskSearchLimit(undefined)).toBe(50);
    expect(clampMcpTaskSearchLimit(10)).toBe(10);
    expect(clampMcpTaskSearchLimit(999)).toBe(100);
    expect(clampMcpTaskSearchLimit('0')).toBe(50);
  });
});

describe('canWriteViaMcp dual gate', () => {
  it('requires both server preference and client allowWrite', () => {
    expect(canWriteViaMcp({ serverMcpWritesEnabled: false, clientAllowWrite: false })).toBe(false);
    expect(canWriteViaMcp({ serverMcpWritesEnabled: true, clientAllowWrite: false })).toBe(false);
    expect(canWriteViaMcp({ serverMcpWritesEnabled: false, clientAllowWrite: true })).toBe(false);
    expect(canWriteViaMcp({ serverMcpWritesEnabled: true, clientAllowWrite: true })).toBe(true);
  });

  it('coerces allowWrite / strict defaults', () => {
    expect(coerceAllowWrite(undefined)).toBe(false);
    expect(coerceAllowWrite('true')).toBe(true);
    expect(coerceStrict(undefined)).toBe(false);
    expect(coerceStrict(1)).toBe(true);
    expect(coerceProjectIds([1, '2', 0, -1, 'x'])).toEqual([1, 2]);
  });
});

describe('mergeAgentDocs', () => {
  const org: AgentDocItem[] = [
    {
      id: 2,
      name: 'Org B',
      slug: 'b',
      content: 'ob',
      sortOrder: 2,
      scope: 'organization',
      organizationId: 1,
    },
    {
      id: 1,
      name: 'Org A',
      slug: 'a',
      content: 'oa',
      sortOrder: 1,
      scope: 'organization',
      organizationId: 1,
    },
  ];
  const app: AgentDocItem[] = [
    {
      id: 10,
      name: 'App',
      slug: 'a',
      content: 'aa',
      sortOrder: 0,
      scope: 'application',
      applicationId: 5,
    },
  ];

  it('merges organization first then application, sorted within scope', () => {
    const merged = mergeAgentDocs(org, app);
    expect(merged.map((d) => d.id)).toEqual([1, 2, 10]);
    expect(merged.map((d) => d.scope)).toEqual(['organization', 'organization', 'application']);
  });
});

/** My-tasks filter: project in effective set OR (non-strict) application in matched set */
function taskVisibleInMcpReadScope(options: {
  projectId: number | null;
  applicationId: number | null;
  effectiveProjectIds: number[];
  matchedApplicationIds: number[];
  strict: boolean;
}): boolean {
  const inProject =
    options.projectId != null && options.effectiveProjectIds.includes(options.projectId);
  if (inProject) return true;
  if (options.strict) return false;
  return (
    options.applicationId != null && options.matchedApplicationIds.includes(options.applicationId)
  );
}

describe('list_my_tasks scope filter', () => {
  it('includes tasks by effective project id', () => {
    expect(
      taskVisibleInMcpReadScope({
        projectId: 12,
        applicationId: 99,
        effectiveProjectIds: [12],
        matchedApplicationIds: [],
        strict: true,
      })
    ).toBe(true);
  });

  it('excludes other projects in strict mode even with application match', () => {
    expect(
      taskVisibleInMcpReadScope({
        projectId: 99,
        applicationId: 5,
        effectiveProjectIds: [12],
        matchedApplicationIds: [5],
        strict: true,
      })
    ).toBe(false);
  });

  it('includes by application id when not strict', () => {
    expect(
      taskVisibleInMcpReadScope({
        projectId: 99,
        applicationId: 5,
        effectiveProjectIds: [12],
        matchedApplicationIds: [5],
        strict: false,
      })
    ).toBe(true);
  });
});

describe('coerceOptionalNullableId / sprintAllowedForProject', () => {
  it('omits, clears, and parses sprint ids', () => {
    expect(coerceOptionalNullableId(undefined)).toEqual({ ok: true, value: undefined });
    expect(coerceOptionalNullableId(null)).toEqual({ ok: true, value: null });
    expect(coerceOptionalNullableId('')).toEqual({ ok: true, value: null });
    expect(coerceOptionalNullableId('null')).toEqual({ ok: true, value: null });
    expect(coerceOptionalNullableId(42)).toEqual({ ok: true, value: 42 });
    expect(coerceOptionalNullableId('7')).toEqual({ ok: true, value: 7 });
    expect(coerceOptionalNullableId(0).ok).toBe(false);
    expect(coerceOptionalNullableId('x').ok).toBe(false);
  });

  it('allows sprint only when it matches the task project in scope', () => {
    expect(sprintAllowedForProject(10, 10, [10, 11])).toBe(true);
    expect(sprintAllowedForProject(11, 10, [10, 11])).toBe(false);
    expect(sprintAllowedForProject(10, 10, [11])).toBe(false);
  });

  it('shapes nested sprint ref or null when absent', () => {
    expect(shapeTaskSprintRef({ SprintId: null })).toBeNull();
    expect(shapeTaskSprintRef({})).toBeNull();
    expect(shapeTaskSprintRef({ SprintId: 2, SprintName: 'Sprint 2', SprintStatus: 'planned' })).toEqual(
      { id: 2, name: 'Sprint 2', status: 'planned' }
    );
  });

  it('attaches tasks to sprints including empty arrays', () => {
    const map = new Map<number, Array<{ Id: number }>>([
      [1, [{ Id: 10 }]],
      [2, []],
    ]);
    expect(attachTasksToSprints([{ Id: 1 }, { Id: 2 }], map)).toEqual([
      { Id: 1, tasks: [{ Id: 10 }] },
      { Id: 2, tasks: [] },
    ]);
    expect(attachTasksToSprints([], map)).toEqual([]);
  });

  it('coerces sprint status values', () => {
    expect(coerceSprintStatus('completed')).toEqual({ ok: true, value: 'completed' });
    expect(coerceSprintStatus('PLANNED')).toEqual({ ok: true, value: 'planned' });
    expect(coerceSprintStatus('nope').ok).toBe(false);
  });

  it('coerces unscheduledWork-style boolean flags', () => {
    expect(coerceBooleanFlag(true)).toBe(1);
    expect(coerceBooleanFlag('yes')).toBe(1);
    expect(coerceBooleanFlag(false)).toBe(0);
    expect(coerceOptionalBooleanFlag(undefined)).toEqual({ ok: true, value: undefined });
    expect(coerceOptionalBooleanFlag('1')).toEqual({ ok: true, value: 1 });
  });
});

describe('resolveAgentDocWriteTarget / pickAgentDocForMutation', () => {
  it('requires exactly one create target in scope', () => {
    expect(
      resolveAgentDocWriteTarget({
        organizationId: 10,
        applicationId: null,
        scopeOrganizationIds: [10],
        scopeApplicationIds: [1],
      })
    ).toEqual({ ok: true, owner: 'organization', ownerId: 10 });

    expect(
      resolveAgentDocWriteTarget({
        organizationId: null,
        applicationId: 3,
        scopeOrganizationIds: [10],
        scopeApplicationIds: [3],
      })
    ).toEqual({ ok: true, owner: 'application', ownerId: 3 });

    expect(
      resolveAgentDocWriteTarget({
        organizationId: 10,
        applicationId: 3,
        scopeOrganizationIds: [10],
        scopeApplicationIds: [3],
      }).ok
    ).toBe(false);

    expect(
      resolveAgentDocWriteTarget({
        organizationId: 99,
        applicationId: null,
        scopeOrganizationIds: [10],
        scopeApplicationIds: [3],
      }).ok
    ).toBe(false);
  });

  it('picks a merged doc and disambiguates by owner', () => {
    const docs: AgentDocItem[] = [
      {
        id: 1,
        name: 'Org',
        slug: 'org',
        content: '',
        sortOrder: 0,
        scope: 'organization',
        organizationId: 10,
      },
      {
        id: 1,
        name: 'App',
        slug: 'app',
        content: '',
        sortOrder: 0,
        scope: 'application',
        applicationId: 3,
      },
    ];

    expect(pickAgentDocForMutation(docs, { id: 1 }).ok).toBe(false);
    expect(pickAgentDocForMutation(docs, { id: 1, owner: 'application' })).toEqual({
      ok: true,
      doc: docs[1],
    });
    expect(pickAgentDocForMutation(docs, { id: 99 }).ok).toBe(false);
  });
});
