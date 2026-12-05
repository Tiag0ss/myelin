import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { authenticateToken, AuthRequest } from '../../middleware/auth';
import logger from '../../utils/logger';
import {
  isAddonSdkOptIn,
  toolAddonSdkCatalog,
  toolAddonSdkGuide,
  toolValidateAddonManifest,
} from './addonSdkTools';
import { isMcpQueryOptIn } from './scopeHelpers';
import {
  toolArchiveDoc,
  toolCreateDoc,
  toolCreateTask,
  toolGetDoc,
  toolGetSprint,
  toolGetTask,
  toolListDocs,
  toolListMyTasks,
  toolListProjectMeta,
  toolListSprints,
  toolResolveContext,
  toolSearchTasks,
  toolUpdateDoc,
  toolUpdateSprint,
  toolUpdateTask,
  type McpToolContext,
} from './toolHandlers';

const router = Router();

const commonShape = {
  repositoryUrl: z.string().optional(),
  projectIds: z.array(z.union([z.number(), z.string()])).optional(),
  strict: z.union([z.boolean(), z.string(), z.number()]).optional(),
  allowWrite: z.union([z.boolean(), z.string(), z.number()]).optional(),
  applicationId: z.union([z.number(), z.string()]).optional(),
};

function ctxFromReq(req: AuthRequest, options?: { chatMode?: boolean }): McpToolContext {
  return {
    userId: req.user!.userId,
    isCustomerUser: !!req.user?.customerId,
    chatMode: !!options?.chatMode,
  };
}

function createServerForRequest(
  req: AuthRequest,
  options?: { addonSdk?: boolean; chatMode?: boolean }
): McpServer {
  const toolCtx = ctxFromReq(req, { chatMode: options?.chatMode });
  const server = new McpServer({
    name: 'myelin',
    // Bump when tools change so clients that cache tools/list pick up new tools.
    version: '1.6.0',
  });

  const run = async (
    name: string,
    fn: () => Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }>
  ) => {
    try {
      const result = await fn();
      logger.info('MCP tool finished', {
        tool: name,
        userId: req.user?.userId,
        isError: !!result.isError,
      });
      return result;
    } catch (error) {
      logger.error('MCP tool failed', {
        tool: name,
        userId: req.user?.userId,
        error: error instanceof Error ? error.message : String(error),
      });
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              success: false,
              message: error instanceof Error ? error.message : 'Tool failed',
            }),
          },
        ],
        isError: true,
      };
    }
  };

  server.registerTool(
    'resolve_context',
    {
      description:
        'Resolve Myelin MCP scope from repositoryUrl and/or projectIds (from myelin.mcp.json). With MCP URL ?chat=1 and no projectIds/repo, scope is all org-member projects. Returns matched applications, effective projects, and write flags.',
      inputSchema: commonShape,
    },
    async (args) =>
      run('resolve_context', () => toolResolveContext(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'list_skills',
    {
      description: 'List organization + application agent skills for the resolved MCP scope (org first).',
      inputSchema: commonShape,
    },
    async (args) =>
      run('list_skills', () => toolListDocs(toolCtx, args as Record<string, unknown>, 'skills'))
  );

  server.registerTool(
    'get_skill',
    {
      description: 'Get one skill by id or slug within the resolved scope.',
      inputSchema: { ...commonShape, id: z.union([z.number(), z.string()]).optional(), slug: z.string().optional() },
    },
    async (args) =>
      run('get_skill', () => toolGetDoc(toolCtx, args as Record<string, unknown>, 'skills'))
  );

  server.registerTool(
    'list_rules',
    {
      description: 'List organization + application agent rules for the resolved MCP scope (org first).',
      inputSchema: commonShape,
    },
    async (args) =>
      run('list_rules', () => toolListDocs(toolCtx, args as Record<string, unknown>, 'rules'))
  );

  server.registerTool(
    'get_rule',
    {
      description: 'Get one rule by id or slug within the resolved scope.',
      inputSchema: { ...commonShape, id: z.union([z.number(), z.string()]).optional(), slug: z.string().optional() },
    },
    async (args) =>
      run('get_rule', () => toolGetDoc(toolCtx, args as Record<string, unknown>, 'rules'))
  );

  const createDocShape = {
    ...commonShape,
    organizationId: z.union([z.number(), z.string()]).optional(),
    name: z.string(),
    content: z.string().optional(),
    slug: z.string().optional(),
    sortOrder: z.union([z.number(), z.string()]).optional(),
  };
  const updateDocShape = {
    ...commonShape,
    id: z.union([z.number(), z.string()]),
    owner: z.string().optional(),
    name: z.string().optional(),
    content: z.string().nullable().optional(),
    slug: z.string().optional(),
    sortOrder: z.union([z.number(), z.string()]).optional(),
  };
  const archiveDocShape = {
    ...commonShape,
    id: z.union([z.number(), z.string()]),
    owner: z.string().optional(),
  };

  server.registerTool(
    'create_skill',
    {
      description:
        'Create an organization or application agent skill in MCP scope (dual-gated writes + CanManageOrganizations/Applications). Pass exactly one of organizationId or applicationId.',
      inputSchema: createDocShape,
    },
    async (args) =>
      run('create_skill', () => toolCreateDoc(toolCtx, args as Record<string, unknown>, 'skills'))
  );
  server.registerTool(
    'update_skill',
    {
      description:
        'Update an active (non-archived) agent skill in MCP scope by id (dual-gated writes + manage permission). Pass owner=organization|application if id is ambiguous.',
      inputSchema: updateDocShape,
    },
    async (args) =>
      run('update_skill', () => toolUpdateDoc(toolCtx, args as Record<string, unknown>, 'skills'))
  );
  server.registerTool(
    'archive_skill',
    {
      description:
        'Archive an agent skill in MCP scope by id (soft; hidden from MCP list/get). Hard delete only via UI. Dual-gated writes + manage permission. Pass owner=organization|application if id is ambiguous.',
      inputSchema: archiveDocShape,
    },
    async (args) =>
      run('archive_skill', () => toolArchiveDoc(toolCtx, args as Record<string, unknown>, 'skills'))
  );
  server.registerTool(
    'create_rule',
    {
      description:
        'Create an organization or application agent rule in MCP scope (dual-gated writes + CanManageOrganizations/Applications). Pass exactly one of organizationId or applicationId.',
      inputSchema: createDocShape,
    },
    async (args) =>
      run('create_rule', () => toolCreateDoc(toolCtx, args as Record<string, unknown>, 'rules'))
  );
  server.registerTool(
    'update_rule',
    {
      description:
        'Update an active (non-archived) agent rule in MCP scope by id (dual-gated writes + manage permission). Pass owner=organization|application if id is ambiguous.',
      inputSchema: updateDocShape,
    },
    async (args) =>
      run('update_rule', () => toolUpdateDoc(toolCtx, args as Record<string, unknown>, 'rules'))
  );
  server.registerTool(
    'archive_rule',
    {
      description:
        'Archive an agent rule in MCP scope by id (soft; hidden from MCP list/get). Hard delete only via UI. Dual-gated writes + manage permission. Pass owner=organization|application if id is ambiguous.',
      inputSchema: archiveDocShape,
    },
    async (args) =>
      run('archive_rule', () => toolArchiveDoc(toolCtx, args as Record<string, unknown>, 'rules'))
  );

  server.registerTool(
    'list_sprints',
    {
      description:
        'List sprints for effective MCP projects (optional projectId and status: planned|active|completed|cancelled). Each sprint includes its tasks (with Description). Empty array when the project has no sprints.',
      inputSchema: {
        ...commonShape,
        projectId: z.union([z.number(), z.string()]).optional(),
        status: z.string().optional(),
      },
    },
    async (args) =>
      run('list_sprints', () => toolListSprints(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'get_sprint',
    {
      description:
        'Get one sprint by sprintId within effective MCP project scope, including its tasks (with Description).',
      inputSchema: { ...commonShape, sprintId: z.union([z.number(), z.string()]) },
    },
    async (args) =>
      run('get_sprint', () => toolGetSprint(toolCtx, args as Record<string, unknown>))
  );

  // Named sprint_update (not update_sprint) to avoid Cursor clients caching an older
  // tools/list snapshot that never included this tool after a mid-session add.
  server.registerTool(
    'sprint_update',
    {
      description:
        'Update a sprint in MCP scope (requires Profile McpWritesEnabled and allowWrite true). Fields: name, goal, startDate, endDate, status (planned|active|completed|cancelled), velocity. Omit a field to leave it unchanged; pass empty string for goal/dates to clear.',
      inputSchema: {
        ...commonShape,
        sprintId: z.union([z.number(), z.string()]),
        name: z.string().optional(),
        goal: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        status: z.string().optional(),
        velocity: z.union([z.number(), z.string()]).optional(),
      },
    },
    async (args) =>
      run('sprint_update', () => toolUpdateSprint(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'list_my_tasks',
    {
      description:
        'List tasks assigned to the authenticated user within the MCP scope. Each task includes Description and nested sprint { id, name, status } or null if unassigned. Optional sprintId filter.',
      inputSchema: {
        ...commonShape,
        projectId: z.union([z.number(), z.string()]).optional(),
        sprintId: z.union([z.number(), z.string()]).optional(),
      },
    },
    async (args) =>
      run('list_my_tasks', () => toolListMyTasks(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'search_tasks',
    {
      description:
        'Search tasks in MCP scope by free text (TaskName, Description, Jira/GitHub/Gitea/external issue keys). Not assignee-only — use assignedToMe true to narrow. Optional projectId, status (status id), limit (default 50, max 100). Newest matches first.',
      inputSchema: {
        ...commonShape,
        query: z.string(),
        projectId: z.union([z.number(), z.string()]).optional(),
        status: z.union([z.number(), z.string()]).optional(),
        assignedToMe: z.union([z.boolean(), z.string(), z.number()]).optional(),
        limit: z.union([z.number(), z.string()]).optional(),
      },
    },
    async (args) =>
      run('search_tasks', () => toolSearchTasks(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'get_task',
    {
      description:
        'Get one task in MCP scope by taskId (any assignee). Includes nested sprint { id, name, status } or null if unassigned.',
      inputSchema: { ...commonShape, taskId: z.union([z.number(), z.string()]) },
    },
    async (args) =>
      run('get_task', () => toolGetTask(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'list_project_meta',
    {
      description:
        'Catalog status, priority, and task type ids for effective projects (use before create_task).',
      inputSchema: commonShape,
    },
    async (args) =>
      run('list_project_meta', () => toolListProjectMeta(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'create_task',
    {
      description:
        'Create a task in an effective project (requires Profile McpWritesEnabled and allowWrite true). Assigns to self. Pass unscheduledWork true for backlog/unscheduled work (excluded from planning allocations).',
      inputSchema: {
        ...commonShape,
        projectId: z.union([z.number(), z.string()]),
        taskName: z.string(),
        description: z.string().optional(),
        status: z.union([z.number(), z.string()]).optional(),
        priority: z.union([z.number(), z.string()]).optional(),
        taskType: z.union([z.number(), z.string()]).optional(),
        sprintId: z.union([z.number(), z.string()]).nullable().optional(),
        unscheduledWork: z.union([z.boolean(), z.number(), z.string()]).optional(),
      },
    },
    async (args) =>
      run('create_task', () => toolCreateTask(toolCtx, args as Record<string, unknown>))
  );

  server.registerTool(
    'update_task',
    {
      description:
        'Update one of your tasks in MCP scope (requires Profile McpWritesEnabled and allowWrite true). Pass sprintId to assign, or null to clear. Pass unscheduledWork true/false to toggle unscheduled work.',
      inputSchema: {
        ...commonShape,
        taskId: z.union([z.number(), z.string()]),
        taskName: z.string().optional(),
        description: z.string().nullable().optional(),
        status: z.union([z.number(), z.string()]).optional(),
        priority: z.union([z.number(), z.string()]).optional(),
        taskType: z.union([z.number(), z.string()]).optional(),
        sprintId: z.union([z.number(), z.string()]).nullable().optional(),
        unscheduledWork: z.union([z.boolean(), z.number(), z.string()]).optional(),
      },
    },
    async (args) =>
      run('update_task', () => toolUpdateTask(toolCtx, args as Record<string, unknown>))
  );

  // Addon SDK reference tools — only when client opts in via ?addonSdk=1 (off by default).
  if (options?.addonSdk) {
    server.registerTool(
      'addon_sdk_catalog',
      {
        description:
          'Addon SDK reference: hostApi, contribute targets/regions/types, lifecycle events, and window.MyelinAddon host methods. Opt-in only (?addonSdk=1 on MCP URL).',
        inputSchema: {},
      },
      async () => run('addon_sdk_catalog', async () => toolAddonSdkCatalog())
    );

    server.registerTool(
      'addon_sdk_guide',
      {
        description:
          'Compact Addon SDK authoring checklist (package layout, permissions, Addon_* tables, MyelinAddon usage). Opt-in only (?addonSdk=1 on MCP URL).',
        inputSchema: {},
      },
      async () => run('addon_sdk_guide', async () => toolAddonSdkGuide())
    );

    server.registerTool(
      'validate_addon_manifest',
      {
        description:
          'Validate an Addon SDK manifest.json (object or JSON string). Optional tables[] of table JSON objects for Addon_* name checks. Opt-in only (?addonSdk=1 on MCP URL).',
        inputSchema: {
          manifest: z.union([z.record(z.string(), z.unknown()), z.string()]),
          tables: z.array(z.unknown()).optional(),
        },
      },
      async (args) =>
        run('validate_addon_manifest', async () =>
          toolValidateAddonManifest(args as Record<string, unknown>)
        )
    );
  }

  return server;
}

async function handleMcp(
  req: AuthRequest,
  res: Response,
  _next: NextFunction
): Promise<void> {
  if (req.user?.customerId) {
    res.status(403).json({ success: false, message: 'MCP is not available for customer portal users' });
    return;
  }

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  const addonSdk = isAddonSdkOptIn(req.query?.addonSdk);
  const chatMode = isMcpQueryOptIn(req.query?.chat);
  const server = createServerForRequest(req, { addonSdk, chatMode });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    logger.error('MCP HTTP handler failed', {
      userId: req.user?.userId,
      error: error instanceof Error ? error.message : String(error),
    });
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP error' },
        id: null,
      });
    }
  } finally {
    try {
      await server.close();
    } catch {
      /* ignore */
    }
  }
}

router.all('/', authenticateToken, (req, res, next) => {
  void handleMcp(req as AuthRequest, res, next);
});

router.all('/session/:sessionId', authenticateToken, (req, res, next) => {
  void handleMcp(req as AuthRequest, res, next);
});

export default router;
