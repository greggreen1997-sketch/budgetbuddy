'use strict';
/* Run with Playwright installed. All budgets here are synthetic; nothing touches Pages or real users. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process');
const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..');process.chdir(root);
const oldCommit='fd14d59864e7a1e34e46ac9a4f1d92383e77e4b4',shell=['index.html','app.js','style.css','sw.js','release-notes.json'];
const old=Object.fromEntries(shell.map(p=>[p,cp.execFileSync('git',['show',oldCommit+':'+p])]));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.ttf':'font/ttf','.webp':'image/webp','.png':'image/png'};
let mode='old', blockRecovery=false;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=u.pathname==='/'?'index.html':u.pathname.slice(1);
 res.setHeader('Cache-Control','no-store');
 if(blockRecovery && p==='app.js'){res.writeHead(503);res.end('Synthetic unavailable script');return}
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


// Real Chromium touch input (not a synthetic DOM touch event); actual iPhone
// Safari/Home Screen testing is still required.
async function touchUI(page, context){
 const cdp=await context.newCDPSession(page);
 const current=()=>page.locator('.month-page:not(.month-preview) .month.active').getAttribute('data-month');
 const step=async (x,y,dx,dy)=>{
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&Math.abs(visualViewport.scale-1)<.01),'No horizontal overflow or unintended zoom');
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>!document.querySelector('.month-preview'));
 };
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.setViewportSize({width:375,height:660});
 const initial=await current(),before=await read(page);
 await step(285,220,-160,0);
 assert.notEqual(await current(),initial);
 await step(90,220,160,0);
 assert.equal(await current(),initial);
 await step(200,420,0,-125);
 assert.equal(await current(),initial);
 assert.deepEqual(await read(page),before);
 await page.setViewportSize({width:430,height:932});
 await page.emulateMedia({reducedMotion:'reduce'});
 console.log('PASS real Chromium touch swipes, vertical gesture, viewport stability and unchanged stored budget');
}
async function cacheRecoveryUI(page,context){
 const before=await read(page);
 const cache='budgetbuddy-v2.1.3',file='./app.js?v=2.1.3';
 await readySW(page);
 await page.evaluate(async ({cache,file})=>{const c=await caches.open(cache);if(!await c.delete(file))throw Error('Expected cached script')},{cache,file});
 // Chromium's offline emulation may not cover SW-initiated fetches.
 // Reject the network request at the synthetic server to exercise recovery failure.
 blockRecovery=true;
 try { const response=await page.reload();assert.equal(response.status(),503);await page.getByRole('heading',{name:'BudgetBuddy could not load'}).waitFor(); }
 finally { blockRecovery=false; }
 await page.reload();await page.locator('.balance').waitFor();
 assert.deepEqual(await read(page),before);
 assert.ok(await page.evaluate(async ({cache,file})=>!!(await (await caches.open(cache)).match(file)),{cache,file}));
 await context.setOffline(true);await page.reload();await page.locator('.balance').waitFor();
 assert.deepEqual(await read(page),before);await context.setOffline(false);
 console.log('PASS actual worker missing-cache recovery, offline fallback, refill and unchanged IndexedDB');
}

async function verifyBrand(page,theme){
 const img=page.locator('.gmg-footer img');await img.evaluate(el=>el.decode());
 const actual=await img.evaluate(el=>{const cs=getComputedStyle(el),rect=el.getBoundingClientRect(),root=getComputedStyle(document.documentElement);return {src:el.getAttribute('src'),width:el.naturalWidth,height:el.naturalHeight,ratio:rect.width/rect.height,filter:cs.filter,radius:cs.borderRadius,fit:cs.objectFit,theme:document.documentElement.dataset.theme,font:root.fontFamily,bg:root.getPropertyValue('--bg').trim(),weight:root.fontWeight,blue:root.getPropertyValue('--gmg-blue').trim()}});
 assert.equal(actual.src,'GMG_Logo_Master.png');assert.equal(actual.width,1254);assert.equal(actual.height,1254);assert.ok(Math.abs(actual.ratio-1)<0.01);assert.equal(actual.filter,'none');assert.equal(actual.radius,'0px');assert.equal(actual.fit,'contain');assert.equal(actual.theme,theme);assert.ok(actual.font.includes('Manrope'));assert.equal(actual.weight,'400');assert.equal(actual.blue,'#38BDF8');if(theme==='dark')assert.equal(actual.bg,'#090909');
 const bytes=await page.evaluate(async()=>{const r=await fetch('./GMG_Logo_Master.png');if(!r.ok)throw Error('Logo unavailable');const bytes=await r.arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')});
 assert.equal(bytes,'c55116d2bb91f398b5323a8dcd5f512d23287141d6baa088609a0cfd2bfd2715');console.log('PASS GMG master logo integrity and styling '+theme);
}


async function weeklyUI(page){
 const original=await read(page),today=await page.evaluate(()=>{const d=new Date();return {day:d.getDay(),date:d.toISOString().slice(0,10)}});
 const submit=async()=>{await page.locator('#form button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'})};
 await click(page,'opensettings');assert.equal(await page.locator('[data-act=payfrequency][data-value=monthly]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[data-act=paydaychange]').count(),0);
 await click(page,'payfrequency','[data-value="weekly"]');await page.locator('#modal').getByText('Welcome to weekly budgeting',{exact:true}).waitFor();await page.locator('#payday').selectOption(String(today.day));await submit();assert.equal(await page.locator('[data-act=paydaychange]').count(),1);
 await click(page,'reviewdates');assert.equal(await page.locator('.weekly-review').count(),1);assert.equal(await page.locator('.weekly-review [data-act=edit]').count(),2);
 for(const [id,selector,value] of [['rent','#day','1'],['one','#paymentDate',month+'-01']]){await page.locator('.weekly-review [data-id="'+id+'"]').click();assert.equal(await page.locator(selector).getAttribute('required'),'');await page.locator(selector).fill(value);await submit()}
 assert.equal(await page.locator('.weekly-review').count(),0);await navigate(page,'savings');assert.equal(await page.locator('.weekly-review [data-act=edit]').count(),2);
 for(const id of ['sav','inv']){await page.locator('.weekly-review [data-id="'+id+'"]').click();await page.locator('#paymentDate').fill(month+'-01');await submit()}
 assert.equal(await page.locator('.weekly-review').count(),0);await navigate(page,'overview');assert.equal(await page.locator('.weekly-planner').count(),1);assert.ok((await page.locator('.weekly-planner').textContent()).includes('Forecast incomplete'));
 await click(page,'weeklyamount');await page.locator('#amount').fill('400');await submit();await click(page,'weeklyopening');await page.locator('#amount').fill('3000');await submit();
 await click(page,'weeklypay','[data-date="'+today.date+'"]');await page.locator('#amount').fill('450');await page.locator('#paystatus').selectOption('received');await submit();
 assert.equal(await page.locator('.weekly-planner .weekly-balance').count(),1);assert.equal(await page.locator('[data-act=weeklypay][data-date="'+today.date+'"] small').textContent(),'Received');
 await click(page,'opensettings');await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Saved on device'));await click(page,'closesettings');
 let saved=await read(page);assert.equal(saved.months[month].salary,original.months[month].salary);assert.equal(saved.months[month].weeklyPay.received[today.date],45000);assert.equal(saved.months[month].weeklyPay.amount,40000);
 for(const width of [320,375,430,768]){await page.setViewportSize({width,height:850});for(const tab of ['overview','bills','savings','spending']){if(tab!=='overview'||await page.locator('.weekly-planner').count()===0)await navigate(page,tab);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Weekly '+tab+' at '+width);}}
 await navigate(page,'overview');await click(page,'opensettings');await click(page,'privacyfeature');await click(page,'closesettings');assert.equal((await page.locator('.weekly-balance').textContent()).trim(),'£••••••');await click(page,'privacyvisibility');
 await click(page,'opensettings');page.once('dialog',d=>d.accept());await click(page,'payfrequency','[data-value="monthly"]');assert.equal(await page.locator('[data-act=paydaychange]').count(),0);await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Saved on device'));await click(page,'closesettings');assert.equal(await page.locator('.weekly-planner').count(),0);await balance(page,'£1,210.00');saved=await read(page);assert.equal(saved.months[month].salary,original.months[month].salary);assert.equal(saved.months[month].weeklyPay.received[today.date],45000);
 console.log('PASS weekly onboarding, missing-date review, required dates, wage confirmation, privacy, responsive layouts and monthly-mode restoration');
}


async function adaptiveUI(page){
 const before=await read(page);
 const geometry=()=>page.evaluate(()=>[...document.querySelectorAll('#app,#nav,#modal,.monthpicker,.panel,.dashboard-section,.row,.section-toggle,.gmg-footer img')].map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return [e.tagName,e.className,r.x,r.y,r.width,r.height,s.display,s.gridTemplateColumns,s.fontSize,s.fontWeight,s.color,s.backgroundColor,s.borderRadius,s.padding,s.margin]}));
 async function equalCompact(label){
  const settle=async()=>{
   // WebKit's viewport/font reflow can continue after two animation frames.
   // Wait for stable geometry; never relax the exact equality assertion.
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   let last=JSON.stringify(await geometry()), stable=0;
   for(let attempt=0;attempt<20;attempt++){
    await page.waitForTimeout(100);
    const next=JSON.stringify(await geometry());
    if(next===last){if(++stable===3)return}else stable=0;
    last=next;
   }
   throw Error('Layout did not settle: '+label);
  };
  await settle();
  const now=await geometry();
  const rules=await page.evaluate(()=>{const sheet=document.querySelector('link[rel=stylesheet]').sheet;const entries=[...sheet.cssRules].slice(-2);if(entries.length!==2||!entries[0].conditionText?.includes('650px')||!entries[1].conditionText?.includes('800px'))throw Error('Unexpected responsive rules');const text=entries.map(r=>r.cssText);sheet.deleteRule(sheet.cssRules.length-1);sheet.deleteRule(sheet.cssRules.length-1);return text});
  await settle();const baseline=await geometry();
  await page.evaluate(rules=>{const sheet=document.querySelector('link[rel=stylesheet]').sheet;for(const rule of rules)sheet.insertRule(rule,sheet.cssRules.length)},rules);
  await settle();assert.deepEqual(now,baseline,'Compact computed styles and geometry: '+label);assert.deepEqual(await geometry(),now,'Restored adaptive rules: '+label);
 }
 async function currentTab(name){if(await page.locator('#nav button[aria-current=page]').getAttribute('data-value')!==name)await navigate(page,name)}
 async function gridColumns(){return page.locator('.dashboard-sections').evaluate(e=>getComputedStyle(e).display==='grid'?getComputedStyle(e).gridTemplateColumns.split(' ').length:1)}
 for(const [width,height] of [[320,680],[375,812],[382,800],[393,852],[430,932],[440,956],[649,800],[932,430]]){
  await page.setViewportSize({width,height});for(const tab of ['overview','bills','savings','spending']){await currentTab(tab);assert.equal(await gridColumns(),1);await equalCompact(tab+' '+width+'x'+height)}
  await click(page,'opensettings');await equalCompact('settings '+width+'x'+height);await click(page,'closesettings');
 }
 await page.setViewportSize({width:382,height:800});await currentTab('overview');
 const selected=await page.locator('.month.active').getAttribute('data-month');const balanceBefore=await page.locator('.balance').textContent();
 await click(page,'sectiontoggle','[data-id="recurring"]');const collapsed=await page.locator('[data-id=recurring][data-act=sectiontoggle]').getAttribute('aria-expanded');
 await page.setViewportSize({width:669,height:951});assert.equal(await gridColumns(),2);assert.equal(await page.locator('.month.active').getAttribute('data-month'),selected);assert.equal(await page.locator('.balance').textContent(),balanceBefore);assert.equal(await page.locator('[data-id=recurring][data-act=sectiontoggle]').getAttribute('aria-expanded'),collapsed);
 await click(page,'layoutmode');assert.equal(await gridColumns(),1);await click(page,'layoutmode');assert.equal(await gridColumns(),2);
 await currentTab('bills');assert.equal(await gridColumns(),1);await page.setViewportSize({width:951,height:669});assert.equal(await gridColumns(),2);await currentTab('savings');assert.equal(await gridColumns(),2);await currentTab('spending');assert.equal(await gridColumns(),1);
 for(const [width,height] of [[669,951],[951,669],[768,1024],[1024,768],[385,951]]){await page.setViewportSize({width,height});for(const tab of ['overview','bills','savings','spending']){await currentTab(tab);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' '+width+'x'+height)}}
 await page.setViewportSize({width:669,height:951});await currentTab('bills');await click(page,'add','[data-type="oneoff"]');await page.locator('#name').fill('Unsubmitted draft');await page.locator('#amount').fill('12.34');await page.setViewportSize({width:382,height:800});assert.equal(await page.locator('#modal').isVisible(),true);assert.equal(await page.locator('#name').inputValue(),'Unsubmitted draft');assert.equal(await page.locator('#amount').inputValue(),'12.34');await page.setViewportSize({width:951,height:669});assert.equal(await page.locator('#name').inputValue(),'Unsubmitted draft');await page.locator('#cancel').click();await currentTab('overview');await page.setViewportSize({width:382,height:800});assert.equal(await gridColumns(),1);assert.equal(await page.locator('.month.active').getAttribute('data-month'),selected);
 await click(page,'opensettings');await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Saved on device'));await click(page,'closesettings');
 const after=await read(page);delete before.dashboardLayout;delete after.dashboardLayout;assert.deepEqual(after,before);console.log('PASS compact geometry unchanged, wide layouts, resize state and unsubmitted modal preserved');
}

async function ui(page){
 await balance(page,'£1,210.00');assert.equal(await page.locator('[data-act=add]').count(),0);assert.equal(await page.locator('#nav button').count(),4);assert.equal(await page.locator('.dashboard-section').count(),4);assert.equal(await page.locator('#app').getByText('Tesco',{exact:true}).count(),0);
 await click(page,'sectiontoggle','[data-id="recurring"]');assert.equal(await button(page,'sectiontoggle','[data-id="recurring"]').getAttribute('aria-expanded'),'false');
 await click(page,'layoutmode');await click(page,'sectionmove','[data-id="income"][data-dir="1"]');assert.equal(await page.locator('.dashboard-sections > section').first().getAttribute('data-section-id'),'recurring');
 const grip=page.locator('[data-section-id="income"] [data-layout-grip]'),target=page.locator('[data-section-id="recurring"]');await grip.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();const g=await grip.boundingBox(),t=await target.boundingBox();assert.ok(g&&t);await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(t.x+g.width/2,t.y+8,{steps:12});await page.waitForTimeout(300);await page.mouse.up();assert.equal(await page.locator('.dashboard-sections > section').first().getAttribute('data-section-id'),'income');await click(page,'sectionmove','[data-id="income"][data-dir="1"]');await click(page,'layoutmode');
 await navigate(page,'bills');assert.equal(await page.locator('.dashboard-section').count(),2);assert.equal(await page.locator('[data-act=add]:not([data-type])').count(),0);for(const type of ['recurring','oneoff']){await click(page,'add','[data-type="'+type+'"]');assert.equal(await page.locator('#type').count(),0);assert.equal(await page.locator('#endDateField').isVisible(),type==='recurring');await page.locator('#cancel').click()}assert.equal(await page.locator('[data-act="paid"][data-id="rent"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[data-section-id=recurring] .payment-summary small').last().textContent(),'£0.00 left to pay');await click(page,'paid','[data-id="rent"]');assert.equal(await page.locator('[data-act="paid"][data-id="rent"]').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('[data-section-id=recurring] .payment-summary small').last().textContent(),'£700.00 left to pay');
 await navigate(page,'savings');assert.equal(await page.locator('.dashboard-section').count(),2);
 await navigate(page,'spending');await balance(page,'£45.00');assert.equal(await page.locator('.category-track').count(),1);await click(page,'spendfilter','[data-filter="category:Groceries"]');assert.equal(await page.locator('[data-act="spend"][data-id="s2"]').count(),0);await click(page,'spendfilter','[data-filter="category:Groceries"]');
 await click(page,'spend',':not([data-id])');await page.locator('#name').fill('Train fare');await page.locator('#amount').fill('12.50');await page.locator('#newCategory').fill('Travel');await page.locator('#date').fill(month+'-01');await page.locator('#form button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});await balance(page,'£57.50');
 await navigate(page,'overview');await balance(page,'£1,197.50');
 await click(page,'opensettings');assert.equal(await page.locator('#nav').isVisible(),false);await verifyBrand(page,'dark');await click(page,'releasehistory');assert.equal(await page.locator('#updateDialog h3').count(),1);assert.equal(await page.locator('#updateDialog h3').textContent(),'Version 2.1.3');assert.ok((await page.locator('#updateDialog').textContent()).includes('Recurring bills now show the amount left to pay'));await page.locator('#updateDialog [data-up=close]').click();console.log('PASS Settings release notes show current version only');assert.equal(await page.locator('[data-act=categoryfeature]').count(),0);await click(page,'privacyfeature');await click(page,'closesettings');await balance(page,'£••••••');await click(page,'privacyvisibility');await balance(page,'£1,197.50');
 await click(page,'opensettings');await click(page,'trackspending');await click(page,'closesettings');assert.equal(await page.locator('#nav button').count(),3);await balance(page,'£1,197.50');
 await click(page,'opensettings');await click(page,'trackspending');await click(page,'theme','[data-value="light"]');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');await verifyBrand(page,'light');await click(page,'theme','[data-value="dark"]');await click(page,'closesettings');assert.equal(await page.locator('#nav button').count(),4);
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
     await page.locator('#updateBanner [data-up=details]').click();await page.locator('#updateDialog').getByText('BudgetBuddy 2.1.3',{exact:true}).waitFor();
     await page.locator('#updateDialog [data-up=warning]').click();await page.locator('#updateDialog [data-up=install]').click();await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('app.js?v=2.1.3')),{},{timeout:30000});await button(page,'opensettings').waitFor({timeout:30000});
     assert.deepEqual(await read(page),fixture);console.log('PASS Chromium real 2.1.2 → 2.1.3 update with unchanged IndexedDB');
    }
    if(name==='Chromium'){await touchUI(page,context);await cacheRecoveryUI(page,context)}
    await ui(page);await adaptiveUI(page);assert.deepEqual(errors,[]);console.log('PASS '+name+' navigation, sections, payment, spending, privacy, persistence and responsive layouts');
    if(name==='Chromium'){await readySW(page);await context.setOffline(true);await page.reload();await page.locator('.balance').waitFor();await balance(page,'£••••••');console.log('PASS Chromium offline reload from current cache');await click(page,'opensettings');await verifyBrand(page,'dark');console.log('PASS original logo available offline');await context.setOffline(false)}
    await context.close();
    const weeklyContext=await browser.newContext({viewport:{width:430,height:932},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:'reduce'});const weeklyPage=await weeklyContext.newPage();weeklyPage.setDefaultTimeout(20000);const weeklyErrors=[];weeklyPage.on('pageerror',err=>weeklyErrors.push(String(err)));await seed(weeklyPage,url);await weeklyUI(weeklyPage);assert.deepEqual(weeklyErrors,[]);await weeklyContext.close();
   }finally{await browser.close()}
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
