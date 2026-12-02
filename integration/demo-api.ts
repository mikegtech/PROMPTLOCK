import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { planDigest, type RecoveryPlan } from '../packages/approval-binding/src/index.ts';
import { resolveDemoContext } from '../services/context-tools/src/handler.ts';
import { createRecoveryService } from '../services/recovery/src/index.ts';
import { DEMO, type Evidence, type Health, type Investigation, type ModelRecommendation, type PublicPlan } from './contracts.ts';

const jobLifetime = 10 * 60_000;
const providerEnvKeys = [
  'PATH', 'HOME', 'AWS_CONFIG_FILE', 'AWS_SHARED_CREDENTIALS_FILE', 'AWS_PROFILE', 'AWS_REGION',
  'AWS_CA_BUNDLE', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'BMA_RUNTIME_ARN', 'BMA_SESSION_ROLE_ARN',
  'BMA_MODEL_ID', 'AGENTCORE_GATEWAY_ARN', 'AGENTCORE_GATEWAY_URL', 'BEDROCK_MODEL_ID',
];
const scope = { appId: DEMO.appId, releaseId: DEMO.releaseId };
const jobs = new Map<string, { expiresAt: number; planDigest: string }>();
let recovery: ReturnType<typeof createRecoveryService> | undefined;

function service() {
  recovery ??= createRecoveryService({
    databasePath: process.env.PROMPTLOCK_APPROVAL_DB ?? '',
    approvalSecret: process.env.PROMPTLOCK_APPROVAL_SECRET ?? '',
    operatorToken: process.env.PROMPTLOCK_OPERATOR_TOKEN ?? '',
    targetArn: process.env.PROMPTLOCK_TARGET_ARN,
    region: process.env.AWS_REGION,
    profile: process.env.AWS_PROFILE,
  });
  return recovery;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function python<T>(path: string, args: string[], input?: unknown): Promise<T> {
  const root = process.env.PROMPTLOCK_ROOT ?? resolve(process.cwd(), '../..');
  const env = Object.fromEntries(providerEnvKeys.map((key) => [key, process.env[key]]));
  env.AWS_PROFILE ??= 'showcase';
  env.AWS_REGION ??= 'us-east-1';
  return new Promise((accept, reject) => {
    const child = execFile(
      process.env.PROMPTLOCK_PYTHON ?? 'python3',
      [join(root, path), ...args],
      { cwd: root, env, timeout: 35_000, maxBuffer: 128_000 },
      (error, stdout) => {
        if (error) {
          reject(new Error(`Provider exited: ${path}`));
          return;
        }
        try {
          accept(JSON.parse(stdout) as T);
        } catch {
          reject(new Error('Provider returned invalid JSON'));
        }
      },
    );
    child.stdin?.on('error', () => {
      // The process result reports an early exit.
    });
    child.stdin?.end(input === undefined ? undefined : JSON.stringify(input));
  });
}

function localContext(): Investigation['context'] {
  const runbook = resolveDemoContext('runbook_resolve', scope);
  const matches = resolveDemoContext('context_search', scope);
  const release = resolveDemoContext('release_inspect', scope);
  if (!('results' in runbook) || !('results' in matches) || 'results' in release || !release.published) {
    throw new Error('FIXTURE_UNAVAILABLE');
  }
  const artifacts = [...new Map([...runbook.results, ...matches.results].map((item) => [item.id, item])).values()];
  if (!runbook.results.length || !artifacts.every((item) => item.releaseId === scope.releaseId && item.sourceRevision === release.sourceRevision)) {
    throw new Error('FIXTURE_PROVENANCE_MISMATCH');
  }
  return { transport: 'local-fixture', artifacts };
}

async function getContext(): Promise<Investigation['context']> {
  if (process.env.AGENTCORE_GATEWAY_URL) {
    try {
      const result = await python<{ context: Investigation['context'] }>('services/context-tools/gateway.py', []);
      if (result.context.transport === 'agentcore-gateway' &&
          result.context.artifacts.some((item) => item.kind === 'runbook') &&
          result.context.artifacts.every((item) => item.releaseId === scope.releaseId && item.sourceRevision)) {
        return result.context;
      }
    } catch {
      console.info('AgentCore Gateway context unavailable. Using pinned local context.');
    }
  }
  return localContext();
}

async function recommend(state: Health, artifacts: Evidence[]): Promise<ModelRecommendation> {
  const mode = process.env.PROMPTLOCK_MODEL_MODE ?? 'offline';
  const providers = mode === 'bma' ? ['bma', 'converse'] : mode === 'converse' ? ['converse'] : [];
  for (const provider of providers) {
    try {
      const result = await python<ModelRecommendation>('services/bma/investigate.py', ['--provider', provider], {
        incidentId: DEMO.incidentId, ...scope, state, artifacts,
      });
      const expected = provider === 'bma' ? 'bma' : 'bedrock-converse';
      if (result.provider === expected && typeof result.model === 'string' && typeof result.summary === 'string' &&
          (result.recommendedAction === DEMO.action || result.recommendedAction === 'none')) {
        return result;
      }
    } catch {
      console.info(`${provider} investigation unavailable.`);
    }
  }
  return {
    provider: 'offline',
    model: 'Deterministic fixture',
    summary: state === 'degraded'
      ? 'The pinned runbook calls for restoring the degraded synthetic health marker after operator approval.'
      : 'The synthetic health marker is healthy. No recovery is needed.',
    recommendedAction: state === 'degraded' ? DEMO.action : 'none',
  };
}

function digest(plan: RecoveryPlan) {
  return planDigest(plan, process.env.PROMPTLOCK_APPROVAL_SECRET ?? '');
}

function displayPlan(plan: RecoveryPlan, target: string): PublicPlan {
  return { incidentId: plan.incidentId, action: plan.action, target, arguments: plan.arguments };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePlan(value: unknown, active: ReturnType<typeof service>): RecoveryPlan | undefined {
  if (!isRecord(value) || typeof value.incidentId !== 'string' || typeof value.action !== 'string' ||
      typeof value.target !== 'string' || !isRecord(value.arguments) || Object.keys(value).length !== 4) {
    return undefined;
  }
  const args = Object.entries(value.arguments);
  if (!args.every((entry): entry is [string, string | number | boolean] => {
    const [, arg] = entry;
    return typeof arg === 'string' || typeof arg === 'boolean' || (typeof arg === 'number' && Number.isFinite(arg));
  })) {
    return undefined;
  }
  return {
    incidentId: value.incidentId,
    action: value.action,
    resourceArn: value.target === active.target ? active.plan.resourceArn : 'unapproved-target',
    arguments: Object.fromEntries(args),
  };
}

function investigationRequiresAuth() {
  return Boolean(process.env.AGENTCORE_GATEWAY_URL) || ['bma', 'converse'].includes(process.env.PROMPTLOCK_MODEL_MODE ?? '');
}

async function readBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > 8_192) {
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function handleDemoRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const operation = url.pathname.split('/').at(-1);
  if (request.method !== (operation === 'incident' ? 'GET' : 'POST')) {
    return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }
  try {
    const active = service();
    if (operation === 'incident') {
      return json({
        incidentId: DEMO.incidentId, ...scope, state: await active.read(), mode: active.mode, target: active.target,
        investigationRequiresAuth: investigationRequiresAuth(),
      });
    }
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) {
      return json({ error: 'OPERATOR_UNAUTHORIZED' }, 403);
    }
    const operatorToken = /^Bearer ([^\s]+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
    if (operation === 'investigate' && investigationRequiresAuth() && !active.isOperator(operatorToken)) {
      return json({ error: 'OPERATOR_UNAUTHORIZED' }, 403);
    }
    const text = await readBody(request);
    if (text === null) return json({ error: 'REQUEST_TOO_LARGE' }, 413);
    const body: unknown = JSON.parse(text);
    if (!isRecord(body)) return json({ error: 'INVALID_REQUEST' }, 400);
    if (operation === 'investigate') {
      if (body.incidentId !== DEMO.incidentId) return json({ error: 'INCIDENT_NOT_FOUND' }, 404);
      const state = await active.read();
      const context = await getContext();
      const recommendation = await recommend(state, context.artifacts);
      const jobId = randomUUID();
      const plan = state === 'degraded' && recommendation.recommendedAction === DEMO.action ? active.plan : null;
      const fingerprint = plan ? digest(plan) : null;
      for (const [id, job] of jobs) {
        if (job.expiresAt <= Date.now()) jobs.delete(id);
      }
      if (fingerprint) {
        if (jobs.size >= 64) jobs.delete(jobs.keys().next().value!);
        jobs.set(jobId, { expiresAt: Date.now() + jobLifetime, planDigest: fingerprint });
      }
      const investigation: Investigation = {
        jobId, status: 'complete', recommendation, context, plan: plan ? displayPlan(plan, active.target) : null,
        planDigest: fingerprint,
      };
      return json(investigation);
    }
    if (operation === 'approve') {
      const job = typeof body.jobId === 'string' ? jobs.get(body.jobId) : undefined;
      if (!job || job.expiresAt <= Date.now() || body.planDigest !== job.planDigest || job.planDigest !== digest(active.plan)) {
        return json({ error: 'PLAN_UNAVAILABLE_OR_CHANGED' }, 409);
      }
      const approval = await active.approve(active.plan, operatorToken);
      return json(approval);
    }
    if (operation === 'execute') {
      const plan = parsePlan(body.plan, active);
      if (typeof body.jobId !== 'string' || typeof body.approvalId !== 'string' || !plan) {
        return json({ status: 'denied', mode: active.mode, mutationAttempted: false, reason: 'APPROVAL_INVALID' });
      }
      return json(await active.execute(body.approvalId, plan, operatorToken));
    }
    return json({ error: 'UNKNOWN_OPERATION' }, 404);
  } catch (error) {
    if (error instanceof SyntaxError) return json({ error: 'INVALID_REQUEST' }, 400);
    if (isRecord(error) && (error.code === 'OPERATOR_UNAUTHORIZED' || error.message === 'OPERATOR_UNAUTHORIZED')) {
      return json({ error: 'OPERATOR_UNAUTHORIZED' }, 403);
    }
    return json({ error: 'DEMO_UNAVAILABLE' }, 503);
  }
}
