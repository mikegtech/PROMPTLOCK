import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { handleDemoRequest } from '../integration/demo-api.ts';

const scratch = mkdtempSync(join(tmpdir(), 'promptlock-demo-api-'));
process.env.PROMPTLOCK_APPROVAL_DB = join(scratch, 'approvals.sqlite');
process.env.PROMPTLOCK_APPROVAL_SECRET = 'test-approval-signing-secret'.repeat(2);
process.env.PROMPTLOCK_OPERATOR_TOKEN = 'test-operator-token'.repeat(2);
delete process.env.PROMPTLOCK_TARGET_ARN;
delete process.env.AGENTCORE_GATEWAY_URL;
after(() => rmSync(scratch, { recursive: true, force: true }));

const origin = 'http://127.0.0.1:3000';

test('a live investigation requires an operator credential before invoking AWS', async () => {
  process.env.PROMPTLOCK_MODEL_MODE = 'converse';
  const incident = await handleDemoRequest(new Request(`${origin}/api/demo/incident`));
  assert.equal((await incident.json()).investigationRequiresAuth, true);
  const options = { method: 'POST', body: JSON.stringify({ incidentId: 'showcase-health' }) };
  for (const headers of [{}, { authorization: 'Bearer invalid' }]) {
    const result = await handleDemoRequest(new Request(`${origin}/api/demo/investigate`, { ...options, headers }));
    assert.equal(result.status, 403);
    assert.deepEqual(await result.json(), { error: 'OPERATOR_UNAUTHORIZED' });
  }
  process.env.PROMPTLOCK_MODEL_MODE = 'offline';
  const offline = await handleDemoRequest(new Request(`${origin}/api/demo/investigate`, options));
  assert.equal(offline.status, 200);
  assert.equal((await offline.json()).recommendation.provider, 'offline');
});

test('oversized request streams are canceled at the byte limit', async () => {
  let canceled = false;
  const body = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(5_000)); },
    cancel() { canceled = true; },
  });
  const result = await handleDemoRequest(new Request(`${origin}/api/demo/approve`, { method: 'POST', body, duplex: 'half' }));
  assert.equal(result.status, 413);
  assert.equal(canceled, true);
});
