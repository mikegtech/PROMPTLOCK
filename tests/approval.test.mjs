import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { approveDemoPlan, checkDemoApproval } from '../packages/approval-binding/src/index.ts';
const key='not-a-secret-test-key-at-least-32-characters';
const plan={incidentId:'i1', action:'demo.restore_healthy', resourceArn:'arn:aws:dynamodb:us-east-1:000000000000:table/promptlock-demo-test',arguments:{state:'healthy',attempts:1}};
const now=Date.now();
test('approved exact plan succeeds',()=>{
 const ticket=approveDemoPlan(plan,key,now+60000,now);
 assert.equal(checkDemoApproval(ticket,plan,key,new Set(),now),true);
});
test('changed target and arguments fail',()=>{
 const ticket=approveDemoPlan(plan,key,now+60000,now);
 assert.equal(checkDemoApproval(ticket,{...plan,resourceArn:plan.resourceArn+'-other'},key,new Set(),now),false);
 assert.equal(checkDemoApproval(ticket,{...plan,arguments:{state:'degraded',attempts:1}},key,new Set(),now),false);
});
test('expired or consumed approval fails',()=>{
 const ticket=approveDemoPlan(plan,key,now+1000,now);
 assert.equal(checkDemoApproval(ticket,plan,key,new Set(),now+1001),false);
 assert.equal(checkDemoApproval(ticket,plan,key,new Set([ticket.id]),now),false);
});
test('disallowed action or resource refused at approval',()=>{
 assert.throws(()=>approveDemoPlan({...plan,action:'aws.iam.attach_policy'},key,now+60000,now),/ACTION_NOT_ALLOWED/);
 assert.throws(()=>approveDemoPlan({...plan,resourceArn:'arn:aws:iam::000000000000:role/Admin'},key,now+60000,now),/DEMO_TARGET_ONLY/);
});
