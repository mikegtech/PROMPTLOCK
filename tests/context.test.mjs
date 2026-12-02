import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolveApprovedContext } from '../packages/context-contracts/src/index.ts';
const records=[
 {id:'safe',kind:'runbook',appId:'A',releaseId:'r1',sourceRevision:'x',classification:'public',published:true,content:'hello'},
 {id:'wrong-app',kind:'runbook',appId:'B',releaseId:'r1',sourceRevision:'x',classification:'public',published:true,content:'hello'},
 {id:'wrong-release',kind:'runbook',appId:'A',releaseId:'r2',sourceRevision:'x',classification:'public',published:true,content:'hello'},
 {id:'unpublished',kind:'runbook',appId:'A',releaseId:'r1',sourceRevision:'x',classification:'public',published:false,content:'hello'},
 {id:'secret',kind:'runbook',appId:'A',releaseId:'r1',sourceRevision:'x',classification:'restricted',published:true,content:'hello'},
];
test('returns only permitted app/release/classification',()=>{
 const out=resolveApprovedContext({tenantId:'demo',allowedAppIds:['A'],maxClassification:'public'}, {appId:'A',releaseId:'r1'},records);
 assert.deepEqual(out.map(x=>x.id),['safe']);
});
test('cross-app access fails closed',()=>{
 assert.throws(()=>resolveApprovedContext({tenantId:'demo',allowedAppIds:['A'],maxClassification:'public'}, {appId:'B',releaseId:'r1'},records),/UNAUTHORIZED_APPLICATION/);
});
test('release is mandatory',()=>{
 assert.throws(()=>resolveApprovedContext({tenantId:'demo',allowedAppIds:['A'],maxClassification:'public'}, {appId:'A',releaseId:''},records),/SCOPE_REQUIRED/);
});
