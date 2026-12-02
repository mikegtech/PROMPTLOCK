import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { planDigest } from '../packages/approval-binding/src/index.ts';
import { createRecoveryService } from '../services/recovery/src/index.ts';

const token = 'local-governance-test-operator-credential';
const secret = 'local-governance-test-approval-signing-key';
const targetArn = 'arn:aws:dynamodb:us-east-1:000000000000:table/promptlock-demo-recovery-test';

function setup(t) {
  const temp = mkdtempSync(join(tmpdir(), 'promptlock-recovery-'));
  const databasePath = join(temp, 'approvals.sqlite');
  const options = { databasePath, operatorToken: token, approvalSecret: secret };
  const connections = new Set();
  const calls = [];
  let state = 'degraded';
  const backend = {
    async read() {
      calls.push('read');
      return state;
    },
    async restore() {
      calls.push('restore');
      state = 'healthy';
      return { awsRequestId: 'fake-request-for-tests' };
    },
  };
  const createTestBackend = (arn, region, profile) => {
    assert.equal(arn, targetArn);
    assert.equal(region, 'us-east-1');
    assert.equal(profile, 'showcase');
    return backend;
  };
  t.after(() => {
    for (const connection of connections) connection.close();
    rmSync(temp, { recursive: true });
  });
  function open(configuration = { targetArn }) {
    const service = createRecoveryService({ ...options, ...configuration }, createTestBackend);
    connections.add(service);
    return service;
  }
  function close(service) {
    connections.delete(service);
    service.close();
  }
  return { open, close, calls, backend, databasePath };
}

test('only the authenticated operator gets an opaque approval for the exact plan', (t) => {
  const { open, calls } = setup(t);
  const service = open();
  assert.throws(() => service.approve(service.plan, undefined), /OPERATOR_UNAUTHORIZED/);
  assert.throws(() => service.approve({ ...service.plan, resourceArn: targetArn + '-other' }, token), /APPROVAL_INVALID/);
  const approval = service.approve(service.plan, token);
  assert.deepEqual(Object.keys(approval).sort(), ['expiresAt', 'id', 'planDigest']);
  assert.equal(approval.planDigest, planDigest(service.plan, secret));
  assert.notEqual(approval.planDigest, planDigest(service.plan, secret + '-rotated'));
  assert.deepEqual(calls, []);
});

test('changed, unauthorized and fabricated requests make no backend calls or spend the approval', async (t) => {
  const { open, calls } = setup(t);
  const service = open();
  const plan = service.plan;
  const approval = service.approve(plan, token);
  for (const changed of [
    { ...plan, action: 'demo.skip_approval' },
    { ...plan, incidentId: 'another-incident' },
    { ...plan, resourceArn: targetArn + '-other' },
    { ...plan, arguments: { ...plan.arguments, itemKey: 'incident#unapproved-target' } },
    { ...plan, arguments: { ...plan.arguments, state: 'degraded' } },
    { ...plan, arguments: { ...plan.arguments, state: Infinity } },
    { ...plan, arguments: { ...plan.arguments, anotherArgument: true } },
  ]) {
    assert.deepEqual(await service.execute(approval.id, changed, token), {
      status: 'denied', mode: 'aws-dynamodb', mutationAttempted: false, reason: 'APPROVAL_INVALID',
    });
  }
  const unauthorized = await service.execute(approval.id, plan, 'wrong-credential');
  assert.equal(unauthorized.reason, 'OPERATOR_UNAUTHORIZED');
  assert.equal(unauthorized.mutationAttempted, false);
  const fabricated = await service.execute('11111111-1111-4111-8111-111111111111', plan, token);
  assert.equal(fabricated.reason, 'APPROVAL_INVALID');
  assert.equal(fabricated.mutationAttempted, false);
  assert.deepEqual(calls, []);

  const reordered = { ...plan, arguments: { state: 'healthy', itemKey: plan.arguments.itemKey } };
  assert.deepEqual(await service.execute(approval.id, reordered, token), {
    status: 'recovered', mode: 'aws-dynamodb', mutationAttempted: true,
    before: 'degraded', after: 'healthy', awsRequestId: 'fake-request-for-tests',
  });
  assert.deepEqual(calls, ['restore', 'read']);
});

test('expiry and a tampered stored signature are rejected before the adapter', async (t) => {
  const { open, calls, databasePath } = setup(t);
  const service = open();
  const invalid = service.approve(service.plan, token);
  const database = new DatabaseSync(databasePath);
  database.prepare('UPDATE recovery_approval SET signature = ? WHERE id = ?').run('0'.repeat(64), invalid.id);
  database.close();
  const forged = await service.execute(invalid.id, service.plan, token);
  assert.equal(forged.reason, 'APPROVAL_INVALID');
  assert.equal(forged.mutationAttempted, false);

  const expiring = service.approve(service.plan, token);
  t.mock.timers.enable({ apis: ['Date'], now: expiring.expiresAt });
  const expired = await service.execute(expiring.id, service.plan, token);
  assert.equal(expired.reason, 'APPROVAL_EXPIRED');
  assert.equal(expired.mutationAttempted, false);
  assert.deepEqual(calls, []);
});

test('one durable claim wins across connections and restart', async (t) => {
  const { open, close, calls } = setup(t);
  const first = open();
  const second = open();
  const approval = first.approve(first.plan, token);
  const results = await Promise.all([
    first.execute(approval.id, first.plan, token),
    second.execute(approval.id, second.plan, token),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['denied', 'recovered']);
  assert.equal(results.find((result) => result.status === 'denied').reason, 'APPROVAL_REPLAYED');
  close(first);
  close(second);

  const reopened = open();
  const changed = { ...reopened.plan, arguments: { ...reopened.plan.arguments, itemKey: 'incident#unapproved-target' } };
  const changedAfterUse = await reopened.execute(approval.id, changed, token);
  assert.equal(changedAfterUse.reason, 'APPROVAL_INVALID');
  assert.equal(changedAfterUse.mutationAttempted, false);
  const replay = await reopened.execute(approval.id, reopened.plan, token);
  assert.equal(replay.reason, 'APPROVAL_REPLAYED');
  assert.equal(replay.mutationAttempted, false);
  assert.deepEqual(calls, ['restore', 'read']);
});

test('a failed write verification never retries or reopens the approval', async (t) => {
  const { open, calls, backend } = setup(t);
  backend.read = async () => {
    calls.push('read');
    throw new Error('example backend read timeout');
  };
  const service = open();
  const approval = service.approve(service.plan, token);
  const result = await service.execute(approval.id, service.plan, token);
  assert.equal(result.status, 'failed');
  assert.equal(result.reason, 'RECOVERY_VERIFICATION_FAILED');
  assert.equal(result.mutationAttempted, true);
  assert.equal(result.awsRequestId, 'fake-request-for-tests');
  assert.equal(result.after, undefined);
  assert.equal((await service.execute(approval.id, service.plan, token)).reason, 'APPROVAL_REPLAYED');
  assert.deepEqual(calls, ['restore', 'read']);
});

test('an unavailable approval store fails closed', async (t) => {
  const { open, close, calls } = setup(t);
  const service = open();
  const approval = service.approve(service.plan, token);
  close(service);
  const result = await service.execute(approval.id, service.plan, token);
  assert.equal(result.status, 'failed');
  assert.equal(result.reason, 'APPROVAL_STORE_UNAVAILABLE');
  assert.equal(result.mutationAttempted, false);
  assert.deepEqual(calls, []);
});

test('the simulation uses the verifier and persists its distinctly labeled local state', async (t) => {
  const { open, close, calls } = setup(t);
  const service = open({});
  assert.equal(service.mode, 'simulation');
  assert.equal(await service.read(), 'degraded');
  const approval = service.approve(service.plan, token);
  const result = await service.execute(approval.id, service.plan, token);
  assert.equal(result.status, 'recovered');
  assert.equal(result.mode, 'simulation');
  assert.equal(result.awsRequestId, undefined);
  close(service);
  assert.equal(await open({}).read(), 'healthy');
  assert.deepEqual(calls, []);
});

test('live configuration rejects unqualified, non-disposable or cross-Region targets', (t) => {
  const { open } = setup(t);
  for (const unusable of ['', 'promptlock-demo-recovery-test', targetArn + '/index/second', targetArn + '\n']) {
    assert.throws(() => open({ targetArn: unusable }), /DEMO_TARGET_ONLY/);
  }
  assert.throws(() => open({ targetArn: targetArn.replace('promptlock-demo-', '') }), /DEMO_TARGET_ONLY/);
  assert.throws(() => open({ targetArn, region: 'us-west-2' }), /RECOVERY_REGION_MISMATCH/);
});
