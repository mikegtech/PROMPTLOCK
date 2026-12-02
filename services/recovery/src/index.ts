import { createHash, timingSafeEqual } from 'node:crypto';
import { DEMO, type Approval, type ExecutionMode, type ExecutionResult } from '../../../integration/contracts.ts';
import {
  approveDemoPlan,
  canonicalPlan,
  checkDemoApproval,
  parseDemoTableArn,
  planDigest,
  type RecoveryPlan,
} from '../../../packages/approval-binding/src/index.ts';
import { createDynamoBackend, type RecoveryBackend } from './dynamodb.ts';
import { openRecoveryStore } from './store.ts';

const SIMULATION_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/promptlock-demo-simulation';
const APPROVAL_TTL = 5 * 60_000;
const unused = new Set<string>();

interface RecoveryOptions {
  databasePath: string;
  approvalSecret: string;
  operatorToken: string;
  targetArn?: string;
  region?: string;
  profile?: string;
}

export function createRecoveryService(options: RecoveryOptions, liveBackend = createDynamoBackend) {
  const { targetArn, region, profile, databasePath, approvalSecret, operatorToken } = options;
  if (!approvalSecret || Buffer.byteLength(approvalSecret) < 32) throw new Error('APPROVAL_KEY_TOO_SHORT');
  if (!operatorToken || Buffer.byteLength(operatorToken) < 32 || operatorToken === approvalSecret) {
    throw new Error('INVALID_OPERATOR_TOKEN_CONFIGURATION');
  }

  const parsed = targetArn === undefined ? undefined : parseDemoTableArn(targetArn);
  if (targetArn === SIMULATION_ARN) throw new Error('DEMO_TARGET_ONLY');
  if (parsed && region !== undefined && parsed.region !== region) throw new Error('RECOVERY_REGION_MISMATCH');
  if (parsed && profile !== undefined && !profile.trim()) throw new Error('RECOVERY_PROFILE_REQUIRED');
  const mode: ExecutionMode = parsed ? 'aws-dynamodb' : 'simulation';
  const target = parsed?.tableName ?? 'simulated-showcase-health';
  const plan: RecoveryPlan = Object.freeze({
    incidentId: DEMO.incidentId,
    action: DEMO.action,
    resourceArn: targetArn ?? SIMULATION_ARN,
    arguments: Object.freeze({ itemKey: DEMO.itemKey, state: 'healthy' }),
  });
  const expectedPlan = canonicalPlan(plan);
  const digest = planDigest(plan, approvalSecret);
  const operatorHash = createHash('sha256').update(operatorToken).digest();
  const store = openRecoveryStore(databasePath);
  const backend: RecoveryBackend = parsed
    ? liveBackend(plan.resourceArn, parsed.region, profile ?? 'showcase')
    : store.simulation();

  function isOperator(presentedToken: string | undefined): boolean {
    return typeof presentedToken === 'string' && timingSafeEqual(
      operatorHash,
      createHash('sha256').update(presentedToken).digest(),
    );
  }

  function matchesExactPlan(proposed: RecoveryPlan): boolean {
    try {
      return canonicalPlan(proposed) === expectedPlan;
    } catch {
      return false;
    }
  }

  function deny(reason: string): ExecutionResult {
    return { status: 'denied', mode, mutationAttempted: false, reason };
  }

  return {
    plan,
    target,
    mode,
    isOperator,
    async read() {
      try {
        return await backend.read();
      } catch {
        throw new Error('RECOVERY_STATE_UNAVAILABLE');
      }
    },
    approve(proposed: RecoveryPlan, presentedToken: string | undefined): Approval {
      if (!isOperator(presentedToken)) throw new Error('OPERATOR_UNAUTHORIZED');
      if (!matchesExactPlan(proposed)) throw new Error('APPROVAL_INVALID');
      const now = Date.now();
      const ticket = approveDemoPlan(plan, approvalSecret, now + APPROVAL_TTL, now);
      try {
        store.save(ticket, expectedPlan);
      } catch {
        throw new Error('APPROVAL_STORE_UNAVAILABLE');
      }
      return { id: ticket.id, expiresAt: ticket.expiresAt, planDigest: digest };
    },
    async execute(approvalId: string, proposed: RecoveryPlan, presentedToken: string | undefined): Promise<ExecutionResult> {
      if (!isOperator(presentedToken)) return deny('OPERATOR_UNAUTHORIZED');
      if (!matchesExactPlan(proposed)) return deny('APPROVAL_INVALID');
      if (typeof approvalId !== 'string' || !/^[0-9a-f-]{36}$/.test(approvalId)) return deny('APPROVAL_INVALID');

      let expiresAt: number;
      try {
        const approval = store.read(approvalId);
        if (!approval || approval.canonical_plan !== expectedPlan) return deny('APPROVAL_INVALID');
        if (approval.consumed_at !== null) return deny('APPROVAL_REPLAYED');
        const now = Date.now();
        if (approval.expires_at <= now) return deny('APPROVAL_EXPIRED');
        if (!checkDemoApproval({
          id: approvalId,
          plan,
          expiresAt: approval.expires_at,
          signature: approval.signature,
        }, plan, approvalSecret, unused, now)) return deny('APPROVAL_INVALID');
        if (!store.claim(approvalId, approval)) {
          return deny(store.read(approvalId)?.consumed_at != null ? 'APPROVAL_REPLAYED' : 'APPROVAL_EXPIRED');
        }
        expiresAt = approval.expires_at;
        if (expiresAt <= Date.now()) return deny('APPROVAL_EXPIRED');
      } catch {
        return { status: 'failed', mode, mutationAttempted: false, reason: 'APPROVAL_STORE_UNAVAILABLE' };
      }

      let awsRequestId: string | undefined;
      try {
        ({ awsRequestId } = await backend.restore(expiresAt));
      } catch (error) {
        if (error instanceof Error && (error.message === 'APPROVAL_EXPIRED' || error.message === 'RECOVERY_TARGET_UNVERIFIED')) {
          return deny(error.message);
        }
        const stateChanged = error instanceof Error &&
          (error.name === 'ConditionalCheckFailedException' || error.message === 'RECOVERY_STATE_CHANGED');
        return {
          status: 'failed',
          mode,
          mutationAttempted: true,
          reason: stateChanged ? 'RECOVERY_STATE_CHANGED' : 'RECOVERY_WRITE_UNVERIFIED',
        };
      }
      try {
        const after = await backend.read();
        if (after === 'healthy' && (mode === 'simulation' || awsRequestId)) {
          return { status: 'recovered', mode, mutationAttempted: true, before: 'degraded', after, awsRequestId };
        }
      } catch {
        // The write succeeded but a confirmed read-after-write result is unavailable.
      }
      return {
        status: 'failed',
        mode,
        mutationAttempted: true,
        reason: 'RECOVERY_VERIFICATION_FAILED',
        before: 'degraded',
        awsRequestId,
      };
    },
    close: store.close,
  };
}
