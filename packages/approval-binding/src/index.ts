import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
export interface RecoveryPlan {
  incidentId: string;
  action: string;
  resourceArn: string;
  arguments: Record<string, string | number | boolean>;
}
export interface ApprovalTicket {
  id: string;
  plan: RecoveryPlan;
  expiresAt: number;
  signature: string;
}
const ACTION_ALLOWLIST = new Set(['demo.restore_healthy']);
export function canonicalPlan(plan: RecoveryPlan): string {
  return JSON.stringify({
    incidentId: plan.incidentId,
    action: plan.action,
    resourceArn: plan.resourceArn,
    arguments: Object.fromEntries(Object.entries(plan.arguments).sort(([a], [b]) => a.localeCompare(b))),
  });
}
function sign(secret: string, id: string, expiresAt: number, plan: RecoveryPlan): string {
  return createHmac('sha256', secret).update(JSON.stringify([id, expiresAt, canonicalPlan(plan)])).digest('hex');
}
export function approveDemoPlan(plan: RecoveryPlan, secret: string, expiresAt: number, now = Date.now()): ApprovalTicket {
  if (!secret || secret.length < 32) throw new Error('APPROVAL_KEY_TOO_SHORT');
  if (!ACTION_ALLOWLIST.has(plan.action)) throw new Error('ACTION_NOT_ALLOWED');
  if (!plan.resourceArn.startsWith('arn:aws:dynamodb:') || !plan.resourceArn.includes(':table/promptlock-demo-')) {
    throw new Error('DEMO_TARGET_ONLY');
  }
  if (expiresAt <= now) throw new Error('ALREADY_EXPIRED');
  const id = randomUUID();
  return { id, plan, expiresAt, signature: sign(secret, id, expiresAt, plan) };
}
export function checkDemoApproval(ticket: ApprovalTicket, proposed: RecoveryPlan, secret: string, used: ReadonlySet<string>, now = Date.now()): boolean {
  if (!ACTION_ALLOWLIST.has(proposed.action) || used.has(ticket.id) || ticket.expiresAt <= now) return false;
  if (ticket.plan.resourceArn !== proposed.resourceArn) return false;
  const expected = Buffer.from(sign(secret, ticket.id, ticket.expiresAt, proposed), 'hex');
  const supplied = Buffer.from(ticket.signature, 'hex');
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
/* Demo note: a process-local used-ID set is not durable. Production execution MUST atomically consume the approval
   in an external store (e.g. DynamoDB conditional write) BEFORE any AWS mutation. */
