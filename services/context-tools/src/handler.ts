import { resolveApprovedContext, type ApprovedArtifact, type TrustedCaller } from '../../../packages/context-contracts/src/index.ts';
import fixture from './pinned-demo.json' with { type: 'json' };

const TOOLS = ['context_search', 'runbook_resolve', 'release_inspect'] as const;
type ContextTool = typeof TOOLS[number];
type ReadTool = Exclude<ContextTool, 'release_inspect'>;
type Artifact = Pick<ApprovedArtifact, 'id' | 'kind' | 'appId' | 'releaseId' | 'sourceRevision' | 'classification' | 'content'>;
type SearchResult = { results: Artifact[] };
interface ReleaseResult {
  appId: string;
  releaseId: string;
  sourceRevision: string;
  published: true;
  provider: 'synthetic-fixture';
  deployed: false;
}

type GatewayContext = {
  clientContext?: { custom?: Record<string, string> };
  client_context?: { custom?: Record<string, string> };
};

const caller: TrustedCaller = {
  tenantId: 'synthetic-hackathon',
  allowedAppIds: [fixture.appId],
  maxClassification: 'public',
};
const artifacts: readonly ApprovedArtifact[] = fixture.artifacts.map(({ id, kind, content }) => {
  if (kind !== 'runbook' && kind !== 'knowledge') throw new Error('INVALID_PINNED_ARTIFACT');
  return {
    id, kind, content,
    appId: fixture.appId,
    releaseId: fixture.releaseId,
    sourceRevision: fixture.sourceRevision,
    classification: 'public',
    published: true,
  };
});

function isTool(value: string): value is ContextTool {
  return TOOLS.some((tool) => tool === value);
}

function contextQuery(tool: ContextTool, query: unknown) {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) throw new Error('SCOPE_REQUIRED');
  const input = query as Record<string, unknown>;
  const { appId, releaseId, search } = input;
  if (typeof appId !== 'string' || !appId || typeof releaseId !== 'string' || !releaseId) {
    throw new Error('SCOPE_REQUIRED');
  }
  if (appId !== fixture.appId) throw new Error('UNAUTHORIZED_APPLICATION');
  if (releaseId !== fixture.releaseId) throw new Error('UNAUTHORIZED_RELEASE');
  const fields = tool === 'release_inspect' ? ['appId', 'releaseId'] : ['appId', 'releaseId', 'search'];
  if (Object.keys(input).some((key) => !fields.includes(key)) ||
      (search !== undefined && (typeof search !== 'string' || search.length > 256))) {
    throw new Error('INVALID_CONTEXT_QUERY');
  }
  return { appId, releaseId, search };
}

/** Read the pinned public fixture within its fixed application and release scope. */
export function resolveDemoContext(tool: ReadTool, query: unknown): SearchResult;
export function resolveDemoContext(tool: 'release_inspect', query: unknown): ReleaseResult;
export function resolveDemoContext(tool: ContextTool, query: unknown): SearchResult | ReleaseResult;
export function resolveDemoContext(tool: ContextTool, query: unknown): SearchResult | ReleaseResult {
  if (!isTool(tool)) throw new Error('UNKNOWN_TOOL');
  const scoped = contextQuery(tool, query);
  if (tool === 'release_inspect') {
    return {
      appId: scoped.appId,
      releaseId: scoped.releaseId,
      sourceRevision: fixture.sourceRevision,
      published: true,
      provider: 'synthetic-fixture',
      deployed: false,
    };
  }
  const resolved = resolveApprovedContext(caller, {
    ...scoped,
    kind: tool === 'runbook_resolve' ? 'runbook' : undefined,
  }, artifacts);
  return {
    results: resolved.map(({ id, kind, content, appId, releaseId, sourceRevision, classification }) => ({
      id, kind, content, appId, releaseId, sourceRevision, classification,
    })),
  };
}

/** AgentCore Lambda target. The registered tools share the same pinned fixture as local mode. */
export async function handler(event: unknown, context: GatewayContext) {
  if (process.env.PROMPTLOCK_CONTEXT_MODE !== 'demo') throw new Error('PRODUCTION_AUTH_NOT_CONFIGURED');
  const raw = context.clientContext?.custom?.bedrockAgentCoreToolName ?? context.client_context?.custom?.bedrockAgentCoreToolName;
  const [target, tool, ...extra] = typeof raw === 'string' ? raw.split('___') : [];
  if (!target || !tool || extra.length || !isTool(tool)) throw new Error('UNKNOWN_TOOL');
  return resolveDemoContext(tool, event);
}
