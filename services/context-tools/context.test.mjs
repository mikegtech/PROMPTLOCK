import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { resolveDemoContext } from './src/handler.ts';
import fixture from './src/pinned-demo.json' with { type: 'json' };
import schema from './tools.json' with { type: 'json' };

const scope = { appId: fixture.appId, releaseId: fixture.releaseId };

test('the published fixture projects the pinned public source bytes', () => {
  const repoRoot = new URL('../../', import.meta.url);
  const evidence = resolveDemoContext('context_search', scope);
  assert.equal(evidence.results.length, fixture.artifacts.length);
  for (const artifact of fixture.artifacts) {
    const content = execFileSync('git', ['show', `${fixture.sourceCommit}:${artifact.path}`], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    assert.deepEqual(evidence.results.find(({ id }) => id === artifact.id), {
      id: artifact.id,
      kind: artifact.kind,
      content,
      ...scope,
      sourceRevision: fixture.sourceRevision,
      classification: 'public',
    });
  }
  assert.deepEqual(resolveDemoContext('release_inspect', scope), {
    ...scope,
    sourceRevision: fixture.sourceRevision,
    published: true,
    provider: 'synthetic-fixture',
    deployed: false,
  });
});

test('each read-only tool denies a wrong application or wrong release', () => {
  for (const { name } of schema.inlinePayload) {
    assert.throws(() => resolveDemoContext(name, { ...scope, appId: 'unapproved-app' }), /UNAUTHORIZED_APPLICATION/);
    assert.throws(() => resolveDemoContext(name, { ...scope, releaseId: 'unapproved-release' }), /UNAUTHORIZED_RELEASE/);
  }
});

test('tool input cannot add an authority claim or inject a search object', () => {
  assert.throws(() => resolveDemoContext('context_search', { ...scope, classification: 'internal' }), /INVALID_CONTEXT_QUERY/);
  assert.throws(() => resolveDemoContext('runbook_resolve', { ...scope, search: {} }), /INVALID_CONTEXT_QUERY/);
  assert.throws(() => resolveDemoContext('execute', scope), /UNKNOWN_TOOL/);
});
