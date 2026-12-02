/** Bounded demonstration Lambda adapter for an AgentCore Gateway target.
 * The gateway sends the tool arguments as the event and supplies the prefixed tool name via Lambda client context.
 * This demo accepts synthetic, read-only data ONLY. For real data, use trusted caller identity mapping and
 * independently enforce tenant/application scope. Never trust `appId` as an authorization grant.
 */
import { resolveApprovedContext, type ApprovedArtifact } from '../../../packages/context-contracts/src/index.ts';
const records: ApprovedArtifact[] = [
  { id:'incident-triage',kind:'runbook',appId:'showcase-approval',releaseId:'hackathon-v1',sourceRevision:'demo-fixture-001',classification:'public',published:true,content:'If synthetic service health is red: inspect evidence, propose demo.restore_healthy for the specific disposable target; never mutate before exact operator approval.' },
  { id:'approved-scope',kind:'knowledge',appId:'showcase-approval',releaseId:'hackathon-v1',sourceRevision:'demo-fixture-001',classification:'public',published:true,content:'The agent investigates only; it cannot sign its own approval, change the target after approval, or access customer banking records.' },
];
type LambdaGatewayContext = { clientContext?: { custom?: Record<string, string> }; client_context?: { custom?: Record<string, string> } };
type ToolEvent = { appId?: string; releaseId?: string; search?: string };
export async function handler(event: ToolEvent, context: LambdaGatewayContext) {
  if (process.env.PROMPTLOCK_CONTEXT_MODE !== 'demo') throw new Error('PRODUCTION_AUTH_NOT_CONFIGURED');
  const raw = context.clientContext?.custom?.bedrockAgentCoreToolName ?? context.client_context?.custom?.bedrockAgentCoreToolName ?? '';
  const name = raw.split('___').pop();
  if (!['context_search','runbook_resolve','release_inspect'].includes(name ?? '')) throw new Error('UNKNOWN_TOOL');
  // This caller is hard-coded for an ISOLATED, public, synthetic demo; never generalize this to production.
  const query = {appId: event.appId ?? '', releaseId: event.releaseId ?? '', search: event.search, kind: name === 'runbook_resolve' ? 'runbook' as const : undefined};
  const found = resolveApprovedContext({tenantId:'synthetic',allowedAppIds:['showcase-approval'],maxClassification:'public'},query,records);
  if (name === 'release_inspect') return {appId: query.appId, releaseId: query.releaseId, sourceRevision:'demo-fixture-001', published:found.length>0};
  return {results: found.map(x=>({id:x.id,kind:x.kind,content:x.content,sourceRevision:x.sourceRevision,releaseId:x.releaseId}))};
}
