'use strict';
/* Run with Playwright installed. All budgets here are synthetic; nothing touches Pages or real users. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process');
const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..');process.chdir(root);
const oldCommit='482162333eebbc25d9ce312ed4f6de428760cbb0',shell=['index.html','app.js','style.css','sw.js','release-notes.json'];
const old=Object.fromEntries(shell.map(p=>[p,cp.execFileSync('git',['show',oldCommit+':'+p])]));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.ttf':'font/ttf','.webp':'image/webp','.png':'image/png'};
let mode='old';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=u.pathname==='/'?'index.html':u.pathname.slice(1);
 res.setHeader('Cache-Control','no-store');
 if(p==='seed.html'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Test seed</title>');return}
 if(!/^[a-zA-Z0-9._-]+$/.test(p)){res.writeHead(404);res.end();return}
 try{const body=mode==='old'&&old[p]?old[p]:fs.readFileSync(path.join(root,p));res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404);res.end()}
});
const month=new Date().toISOString().slice(0,7);
const fixture={version:1,months:{[month]:{salary:250000,rollover:0,extra:0,oneoffs:[{id:'one',name:'Car service',amount:15000},{id:'sav',name:'Holiday',amount:30000,kind:'savings'},{id:'inv',name:'ISA',amount:10000,kind:'investments'}],overrides:{},spending:[{id:'s1',name:'Tesco',amount:4500,date:month+'-01',category:'Groceries'},{id:'s2',name:'Balance adjustment',amount:-500,date:month+'-01',adjustment:true}],paidBills:['recurring:rent']}},series:[{id:'rent',versions:[{from:month,name:'Rent',amount:70000}]}],trackSpending:true,trackPayments:true,privacyEnabled:false,spendingCategories:false,theme:'dark',lastBackup:null};
async function seed(page,url){await page.goto(url+'seed.html');await page.evaluate(d=>new Promise((resolve,reject)=>{const r=indexedDB.open('BudgetBuddy',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('state','readwrite');t.objectStore('state').put(d,'budget');t.oncomplete=()=>{db.close();resolve()};t.onerror=()=>reject(t.error)}}),fixture);await page.goto(url);await page.locator('.balance').waitFor()}
async function read(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('BudgetBuddy',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('budget');q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>reject(q.error)}}))}
const button=(page,act,attrs='')=>page.locator('button[data-act="'+act+'"]'+attrs).first();
async function click(page,act,attrs=''){await button(page,act,attrs).click()}
async function navigate(page,tab){await click(page,'tab','[data-value="'+tab+'"]')}
async function balance(page,value){assert.equal((await page.locator('.balance').textContent()).trim(),value)}
async function readySW(page){await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))})}
async function ui(page){
 await balance(page,'£1,210.00');assert.equal(await page.locator('[data-act=add]').count(),0);assert.equal(await page.locator('#nav button').count(),4);assert.equal(await page.locator('.dashboard-section').count(),4);assert.equal(await page.locator('#app').getByText('Tesco',{exact:true}).count(),0);
 await click(page,'sectiontoggle','[data-id="recurring"]');assert.equal(await button(page,'sectiontoggle','[data-id="recurring"]').getAttribute('aria-expanded'),'false');
 await click(page,'layoutmode');await click(page,'sectionmove','[data-id="income"][data-dir="1"]');assert.equal(await page.locator('.dashboard-sections > section').first().getAttribute('data-section-id'),'recurring');
 const grip=page.locator('[data-section-id="income"] [data-layout-grip]'),target=page.locator('[data-section-id="recurring"]');await grip.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();const g=await grip.boundingBox(),t=await target.boundingBox();assert.ok(g&&t);await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(t.x+g.width/2,t.y+8,{steps:12});await page.waitForTimeout(300);await page.mouse.up();assert.equal(await page.locator('.dashboard-sections > section').first().getAttribute('data-section-id'),'income');await click(page,'sectionmove','[data-id="income"][data-dir="1"]');await click(page,'layoutmode');
 await navigate(page,'bills');assert.equal(await page.locator('.dashboard-section').count(),2);assert.equal(await page.locator('[data-act=add]:not([data-type])').count(),0);for(const type of ['recurring','oneoff']){await click(page,'add','[data-type="'+type+'"]');assert.equal(await page.locator('#type').count(),0);assert.equal(await page.locator('#endDateField').isVisible(),type==='recurring');await page.locator('#cancel').click()}assert.equal(await page.locator('[data-act="paid"][data-id="rent"]').getAttribute('aria-pressed'),'true');await click(page,'paid','[data-id="rent"]');assert.equal(await page.locator('[data-act="paid"][data-id="rent"]').getAttribute('aria-pressed'),'false');
 await navigate(page,'savings');assert.equal(await page.locator('.dashboard-section').count(),2);
 await navigate(page,'spending');await balance(page,'£45.00');assert.equal(await page.locator('.category-track').count(),1);await click(page,'spendfilter','[data-filter="category:Groceries"]');assert.equal(await page.locator('[data-act="spend"][data-id="s2"]').count(),0);await click(page,'spendfilter','[data-filter="category:Groceries"]');
 await click(page,'spend',':not([data-id])');await page.locator('#name').fill('Train fare');await page.locator('#amount').fill('12.50');await page.locator('#newCategory').fill('Travel');await page.locator('#date').fill(month+'-01');await page.locator('#form button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});await balance(page,'£57.50');
 await navigate(page,'overview');await balance(page,'£1,197.50');
 await click(page,'opensettings');assert.equal(await page.locator('#nav').isVisible(),false);assert.equal(await page.locator('[data-act=categoryfeature]').count(),0);await click(page,'privacyfeature');await click(page,'closesettings');await balance(page,'£••••••');await click(page,'privacyvisibility');await balance(page,'£1,197.50');
 await click(page,'opensettings');await click(page,'trackspending');await click(page,'closesettings');assert.equal(await page.locator('#nav button').count(),3);await balance(page,'£1,197.50');
 await click(page,'opensettings');await click(page,'trackspending');await click(page,'theme','[data-value="light"]');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');await click(page,'theme','[data-value="dark"]');await click(page,'closesettings');assert.equal(await page.locator('#nav button').count(),4);
 await click(page,'opensettings');await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Saved on device'));await click(page,'closesettings');
 await page.reload();await page.locator('.balance').waitFor();await balance(page,'£••••••');await click(page,'privacyvisibility');await balance(page,'£1,197.50');assert.equal(await page.locator('.dashboard-sections > section').first().getAttribute('data-section-id'),'recurring');assert.equal(await button(page,'sectiontoggle','[data-id="recurring"]').getAttribute('aria-expanded'),'false');
 for(const width of [320,375,393,430,768]){await page.setViewportSize({width,height:850});for(const tab of ['overview','bills','savings','spending']){await navigate(page,tab);const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);assert.ok(fits,tab+' at '+width+'px');assert.ok(!(await page.locator('#app').innerText()).includes('$'+'{'),'No raw template on '+tab)}}
 await navigate(page,'overview');
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/';
 try{
  for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
   const browser=await engine.launch({headless:true});try{
    mode=name==='Chromium'?'old':'new';const context=await browser.newContext({viewport:{width:430,height:932},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:'reduce'});const page=await context.newPage();page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',err=>errors.push(String(err)));
    await seed(page,url);
    if(name==='Chromium'){
     await balance(page,'£1,210.00');await readySW(page);assert.deepEqual(await read(page),fixture);
     mode='new';await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update()});
     await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting);
     await page.locator('#updateBanner [data-up=details]').click();await page.locator('#updateDialog').getByText('BudgetBuddy 2.0.2',{exact:true}).waitFor();
     await page.locator('#updateDialog [data-up=warning]').click();await page.locator('#updateDialog [data-up=install]').click();await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('app.js?v=2.0.2')),{},{timeout:30000});await button(page,'opensettings').waitFor({timeout:30000});
     assert.deepEqual(await read(page),fixture);console.log('PASS Chromium real 2.0.1 → 2.0.2 update with unchanged IndexedDB');
    }
    await ui(page);assert.deepEqual(errors,[]);console.log('PASS '+name+' navigation, sections, payment, spending, privacy, persistence and responsive layouts');
    if(name==='Chromium'){await readySW(page);await context.setOffline(true);await page.reload();await page.locator('.balance').waitFor();await balance(page,'£••••••');console.log('PASS Chromium offline reload from 2.0 cache');await context.setOffline(false)}
    await context.close();
   }finally{await browser.close()}
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
