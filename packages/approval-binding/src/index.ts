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
const DEMO_TABLE_ARN = /^arn:aws:dynamodb:(?<region>[a-z]{2}(?:-[a-z]+)+-[0-9]+):[0-9]{12}:table\/(?<tableName>promptlock-demo-[A-Za-z0-9_.-]{1,239})$/;

export function parseDemoTableArn(arn: string): { region: string; tableName: string } {
  const match = DEMO_TABLE_ARN.exec(arn);
  if (!match || match[0] !== arn) throw new Error('DEMO_TARGET_ONLY');
  const [, region, tableName] = match;
  return { region, tableName };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

export function canonicalPlan(plan: RecoveryPlan): string {
  if (!isPlainRecord(plan) || Object.keys(plan).length !== 4 ||
      !Object.hasOwn(plan, 'incidentId') || typeof plan.incidentId !== 'string' || !plan.incidentId ||
      !Object.hasOwn(plan, 'action') || typeof plan.action !== 'string' || !plan.action ||
      !Object.hasOwn(plan, 'resourceArn') || typeof plan.resourceArn !== 'string' || !plan.resourceArn ||
      !Object.hasOwn(plan, 'arguments') || !isPlainRecord(plan.arguments)) {
    throw new Error('APPROVAL_INVALID');
  }
  const entries = Object.entries(plan.arguments);
  if (!entries.every(([, value]) => typeof value === 'string' || typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value)))) {
    throw new Error('APPROVAL_INVALID');
  }
  entries.sort(([first], [second]) => first < second ? -1 : first > second ? 1 : 0);
  return JSON.stringify({
    incidentId: plan.incidentId,
    action: plan.action,
    resourceArn: plan.resourceArn,
    arguments: Object.fromEntries(entries),
  });
}

export function planDigest(plan: RecoveryPlan, secret: string): string {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('APPROVAL_KEY_TOO_SHORT');
  const payload = JSON.stringify(['promptlock:operator-display:v1', canonicalPlan(plan)]);
  return createHmac('sha256', secret).update(payload).digest('hex');
}

function sign(secret: string, id: string, expiresAt: number, canonical: string): string {
  return createHmac('sha256', secret).update(JSON.stringify([id, expiresAt, canonical])).digest('hex');
}

export function approveDemoPlan(plan: RecoveryPlan, secret: string, expiresAt: number, now = Date.now()): ApprovalTicket {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('APPROVAL_KEY_TOO_SHORT');
  const canonical = canonicalPlan(plan);
  if (!ACTION_ALLOWLIST.has(plan.action)) throw new Error('ACTION_NOT_ALLOWED');
  parseDemoTableArn(plan.resourceArn);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) throw new Error('ALREADY_EXPIRED');
  const id = randomUUID();
  return { id, plan: JSON.parse(canonical), expiresAt, signature: sign(secret, id, expiresAt, canonical) };
}

export function checkDemoApproval(
  ticket: ApprovalTicket,
  proposed: RecoveryPlan,
  secret: string,
  used: ReadonlySet<string>,
  now = Date.now(),
): boolean {
  if (!secret || Buffer.byteLength(secret) < 32 || !ACTION_ALLOWLIST.has(proposed?.action) ||
      used.has(ticket?.id) || !Number.isSafeInteger(ticket?.expiresAt) || ticket.expiresAt <= now ||
      typeof ticket.id !== 'string' || !/^[0-9a-f]{64}$/.test(ticket.signature)) return false;
  try {
    const canonical = canonicalPlan(proposed);
    parseDemoTableArn(proposed.resourceArn);
    if (canonical !== canonicalPlan(ticket.plan)) return false;
    const expected = Buffer.from(sign(secret, ticket.id, ticket.expiresAt, canonical), 'hex');
    const supplied = Buffer.from(ticket.signature, 'hex');
    return timingSafeEqual(expected, supplied);
  } catch {
    return false;
  }
}
