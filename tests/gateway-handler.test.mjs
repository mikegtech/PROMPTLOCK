import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { handler } from '../services/context-tools/src/handler.ts';
const ctx={clientContext:{custom:{bedrockAgentCoreToolName:'PromptlockContext___runbook_resolve'}}};
test('demo gateway tool returns approved runbook with provenance',async()=>{
 process.env.PROMPTLOCK_CONTEXT_MODE='demo';
 const res=await handler({appId:'showcase-approval',releaseId:'hackathon-v1'},ctx);
 assert.equal(res.results[0].sourceRevision,'demo-fixture-001');
 assert.equal(res.results[0].kind,'runbook');
});
test('wrong application cannot read context',async()=>{
 process.env.PROMPTLOCK_CONTEXT_MODE='demo';
 await assert.rejects(()=>handler({appId:'banking',releaseId:'hackathon-v1'},ctx),/UNAUTHORIZED_APPLICATION/);
});
test('non-demo environment fails closed',async()=>{
 process.env.PROMPTLOCK_CONTEXT_MODE='production';
 await assert.rejects(()=>handler({appId:'showcase-approval',releaseId:'hackathon-v1'},ctx),/PRODUCTION_AUTH_NOT_CONFIGURED/);
});
