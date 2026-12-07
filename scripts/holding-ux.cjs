const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true});
 fs.mkdirSync('holding-evidence',{recursive:true});
 try {
  for(const [w,h] of [[390,844],[844,390],[1440,900]]) {
   for(const theme of ['light','dark']) {
    const page=await browser.newPage({viewport:{width:w,height:h},colorScheme:theme});
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    for(const path of ['application-login.html','application-dashboard.html','components-core-controls.html','components-feedback-status.html']) {
     const response=await page.goto('http://127.0.0.1:8765/'+path,{waitUntil:'domcontentloaded'});
     assert.equal(response.status(),200,path);
     await page.evaluate(t=>{document.documentElement.dataset.theme=t},theme);
     assert.ok((await page.locator('body').innerText()).trim().length>20,path);
     await page.screenshot({path:'holding-evidence/'+path.replace('.html','')+'-'+w+'x'+h+'-'+theme+'.png',fullPage:true});
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Horizontal overflow: '+path+' '+w+' '+theme);
    }
    assert.deepEqual(errors,[]);await page.close();
   }
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
