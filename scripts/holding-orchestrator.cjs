'use strict';
const SUCCESS = 'success';
const latest = runs => [...runs].sort((a,b) => Date.parse(b.created_at || 0)-Date.parse(a.created_at || 0) || b.id-a.id || (b.run_attempt||1)-(a.run_attempt||1))[0];
const jobStatus = j => !j ? 'NOT_RUN' : j.status !== 'completed' ? 'PENDING' : j.conclusion === SUCCESS ? 'PASS' : j.conclusion === 'failure' ? 'FAIL' : 'NOT_RUN';
const runStatus = r => !r ? 'NOT_RUN' : r.status !== 'completed' ? 'PENDING' : r.conclusion === SUCCESS ? 'PASS' : r.conclusion === 'failure' ? 'FAIL' : 'NOT_RUN';
const emulatorStep = s => /android-emulator-runner|android emulator smoke/i.test(s.name || '');
function evaluate(run, jobs, androidRequired, isKoki) {
  const names = ['Development Agent','UX Agent','QA Agent','Release Agent'];
  const stages = Object.fromEntries(names.map(name => [name, jobStatus(jobs.find(j=>j.name===name))]));
  const android = jobs.find(j=>j.name===(isKoki?'QA Agent':'QA Agent - Android emulator'));
  const emulator = android?.steps?.find(emulatorStep);
  stages['Android emulator'] = androidRequired === false ? 'NOT_APPLICABLE' :
    androidRequired !== true ? 'NOT_RUN' : !android ? 'NOT_RUN' :
    android.status !== 'completed' ? 'PENDING' : !emulator ? 'NOT_RUN' : jobStatus(emulator);
  const failed = jobs.filter(j=>j.conclusion==='failure' && j.name!=='Release Agent' && j.name!=='Record gate failure')
    .sort((a,b)=>Date.parse(a.completed_at || a.started_at || 0)-Date.parse(b.completed_at || b.started_at || 0) || a.id-b.id)[0];
  const firstFailure = failed ? {job:failed.name, id:failed.id, url:failed.html_url,
    step:failed.steps?.find(s=>s.conclusion==='failure')?.name || null} : null;
  let status = 'BLOCKED';
  if(Object.values(stages).includes('FAIL') || runStatus(run)==='FAIL') status='FAIL';
  else if(Object.values(stages).includes('PENDING') || runStatus(run)==='PENDING') status='PENDING';
  else if(runStatus(run)==='PASS' && Object.values(stages).every(s=>s==='PASS'||s==='NOT_APPLICABLE')) status='BASELINE_PASS';
  return {status, stages, firstFailure, nextOwner: status==='FAIL'?'Orchestrator -> Business Analyst / Architecture -> Development (only if authorized)':status==='BASELINE_PASS'?'Release evidence review (not approval)': 'Orchestrator'};
}
async function inspect(github, repo) {
  const {owner,repo: name} = repo, isKoki = name==='koki-ui-playground';
  const base=(await github.rest.repos.get({...repo})).data.default_branch;
  const main=(await github.rest.repos.getBranch({...repo,branch:base})).data.commit.sha;
  const pulls=await github.paginate(github.rest.pulls.list,{...repo,state:'open',per_page:100});
  const targets=[{branch:base,sha:main,pr:null}, ...pulls.map(p=>({branch:p.head.ref,sha:p.head.sha,pr:p.number}))];
  const reports=[];
  for(const t of targets) {
    try {
      const runs=await github.paginate(github.rest.actions.listWorkflowRunsForRepo,{...repo,head_sha:t.sha,per_page:100});
      const exact=runs.filter(r=>r.head_sha===t.sha);
      const gate=latest(exact.filter(r=>r.name==='Holding Quality Gate' && (t.pr===null ? r.head_branch===base && r.event!=='pull_request' : r.head_branch===t.branch)));
      const jobs=gate?await github.paginate(github.rest.actions.listJobsForWorkflowRun,{...repo,run_id:gate.id,filter:'latest',per_page:100}):[];
      let required=null;
      try {
        await github.rest.repos.getContent({...repo,ref:t.sha,path:isKoki?'android-shell/app/build.gradle.kts':'apps/android/app/build.gradle.kts'});
        required=true;
      } catch(e) {
        if(e.status===404 && !isKoki) {
          // Confirm this SHA is readable before interpreting a missing path.
          await github.rest.repos.getCommit({...repo,ref:t.sha});
          required=false;
        } else if(isKoki && e.status===404) {
          // KOKI may use Groovy Gradle files; never assume its emulator is inapplicable.
          required=true;
        }
      }
      const result=evaluate(gate,jobs,required,isKoki);
      const extra = (!isKoki && t.pr===141) ? ['MITKO Manual QA','ANT-85 Garage UX regression','Average Speed Dataset'].map(n=>{
        const r=latest(exact.filter(x=>x.name===n&&x.head_branch===t.branch));
        return {name:n,status:runStatus(r),url:r?.html_url||null};
      }):[];
      if(extra.some(x=>x.status!=='PASS')&&result.status==='BASELINE_PASS')result.status='BLOCKED';
      reports.push({...t,...result,run:gate?.html_url||null,runId:gate?.id||null,extra});
    } catch(e) {
      // Do not expose API response bodies, logs, or credentials.
      reports.push({...t,status:'BLOCKED',reason:'API evidence unavailable',httpStatus:e.status||null});
    }
  }
  return {repository:owner+'/'+name,checkedAt:new Date().toISOString(),reports,releaseApproved:false,agentRuntimeInvoked:false};
}
module.exports={latest,jobStatus,runStatus,evaluate,inspect};
