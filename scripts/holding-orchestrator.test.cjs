'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {latest,evaluate,inspect}=require('./holding-orchestrator.cjs');
const run={status:'completed',conclusion:'success'};
const j=(name,conclusion='success',steps=[])=>({name,id:1,status:'completed',conclusion,steps});
const emu={name:'Run reactivecircus/android-emulator-runner@v2.35.0',status:'completed',conclusion:'success'};
const base=()=>['Development Agent','UX Agent','QA Agent','Release Agent'].map(n=>j(n));
test('same run with all required steps is baseline only',()=>assert.equal(evaluate(run,[...base(),j('QA Agent - Android emulator','success',[emu])],true,false).status,'BASELINE_PASS'));
test('missing or skipped emulator never counts as success',()=>{
 assert.equal(evaluate(run,base(),true,false).status,'BLOCKED');
 assert.equal(evaluate(run,[...base(),j('QA Agent - Android emulator','success',[{...emu,conclusion:'skipped'}])],true,false).status,'BLOCKED');
 assert.equal(evaluate(run,base(),null,false).status,'BLOCKED');
});
test('explicitly inapplicable Android is not PASS',()=>assert.equal(evaluate(run,base(),false,false).stages['Android emulator'],'NOT_APPLICABLE'));
test('KOKI QA must include actual emulator step',()=>{
 const jobs=base(); jobs[2]=j('QA Agent','success',[emu]);
 assert.equal(evaluate(run,jobs,true,true).status,'BASELINE_PASS');
 assert.equal(evaluate(run,base(),true,true).status,'BLOCKED');
});
test('UX failure not masked by release failure or skipped QA',()=>{
 const jobs=[j('Development Agent'),j('UX Agent','failure'),j('QA Agent','skipped'),j('Release Agent','failure')];
 const r=evaluate({...run,conclusion:'failure'},jobs,false,false);
 assert.equal(r.status,'FAIL');assert.equal(r.firstFailure.job,'UX Agent');assert.equal(r.stages['QA Agent'],'NOT_RUN');
});
test('latest run selected without relying on API order',()=>assert.equal(latest([{id:2,created_at:'2026-01-02'},{id:1,created_at:'2026-01-01'}]).id,2));
test('inspection ignores stale SHA and preserves no-release policy',async()=>{
 const stale={id:9,head_sha:'old',name:'Holding Quality Gate',head_branch:'main',event:'push',...run};
 const gh={rest:{repos:{get:async()=>({data:{default_branch:'main'}}),getBranch:async()=>({data:{commit:{sha:'new'}}}),getContent:async()=>{throw Object.assign(new Error('missing'),{status:404})},getCommit:async()=>({})},pulls:{list:()=>{}},actions:{listWorkflowRunsForRepo:()=>{},listJobsForWorkflowRun:()=>{}}},paginate:async fn=>fn===gh.rest.pulls.list?[]:fn===gh.rest.actions.listWorkflowRunsForRepo?[stale]:[]};
 const result=await inspect(gh,{owner:'test',repo:'mitko-platform'});
 assert.equal(result.reports[0].status,'BLOCKED');assert.equal(result.reports[0].runId,null);assert.equal(result.releaseApproved,false);assert.equal(result.agentRuntimeInvoked,false);
});
