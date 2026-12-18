'use strict';
const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal'), form=$('#form');
if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) {
  document.documentElement.classList.add('standalone');
}
const pounds = new Intl.NumberFormat('en-GB', {style: 'currency', currency: 'GBP'});
const money = n => pounds.format(n / 100);
const figure = n => `<span class="figure">${displayMoney(n)}</span>`;
const displayMoney=n=>data.privacyEnabled&&privacyHidden?'£••••••':money(n);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const monthSettle = {duration: 280, easing: 'cubic-bezier(.22,.68,.3,1)'};
const settle = {duration: 300, easing: 'cubic-bezier(.2,.75,.25,1)'};

function animate(element, frames, timing = settle) {
  if (!reducedMotion()) return element?.animate?.(frames, timing);
}

function enter(element, x = 0, y = 6) {
  animate(element, [
    {opacity: .65, transform: `translate(${x}px, ${y}px)`},
    {opacity: 1, transform: 'none'}
  ]);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const shift=(m,n)=>{let [y,k]=m.split('-').map(Number);const d=new Date(2000,0,1);d.setFullYear(y,k-1+n,1);return String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')};
const monthName=(m,short=false)=>new Date(m+'-01T12:00:00').toLocaleDateString('en-GB',{month:short?'short':'long',year:'numeric'});
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const fresh=()=>({version:1,months:{},series:[],lastBackup:null});
const APP_VERSION='2.1.3';
let pendingUpdate=null, pendingInfo=null, waitingCheck=0, dismissedWorker=null, approvedWorker=null, warningWorker=null, checkingUpdate=false, updateTimer=null;
let privacyHidden=true, previousTab='overview', layoutEditing=false, spendFilter='all';
let reorder=false, registration=null, updating=false, saveRevision=0;
let data=fresh(), month=key(new Date()), tab='overview', billTab='recurring', savingsTab='savings', db, ready=false, saved=true, queue=Promise.resolve(), toastTimer, submitAction;
const storageKey='budgetbuddy-v1';
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('BudgetBuddy',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function readDB(){return new Promise((resolve,reject)=>{const r=db.transaction('state').objectStore('state').get('budget');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function writeDB(value){return new Promise((resolve,reject)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put(value,'budget');t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
function save(){const revision=++saveRevision;const snapshot=JSON.parse(JSON.stringify(data));saved=false;updateStatus();queue=queue.catch(()=>{}).then(async()=>{try{if(db)await writeDB(snapshot);else localStorage.setItem(storageKey,JSON.stringify(snapshot));if(revision===saveRevision){saved=true;updateStatus()}}catch(e){saved=false;updateStatus();toast('Saving failed. Export a backup now.')}});return queue}
function updateStatus(){const s=$('#saveStatus');if(s){if(saved&&s.classList.contains('error'))enter(s,0,3);s.textContent=saved?'✓ Saved on device':'Not yet saved';s.classList.toggle('error',!saved)}}
let undoAction=null;
function toast(message, undo=null) {
  const el = $('#toast');
  undoAction=undo;
  el.textContent = message;
  if(undo){const button=document.createElement('button');button.type='button';button.textContent='Undo';button.className='undo-button';button.onclick=()=>{const action=undoAction;undoAction=null;el.classList.remove('visible');if(action)action()};el.append(button)}
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {el.classList.remove('visible');undoAction=null}, undo?10000:3500);
}

/* Weekly plans are additive: monthly salary and all legacy records stay intact.
   Schedules are month-effective; calendar arithmetic is UTC, local today is local. */
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function localDay(d=new Date()){return key(d)+'-'+String(d.getDate()).padStart(2,'0')}
function monthEnd(m){const [y,n]=m.split('-').map(Number);const d=new Date(0);d.setUTCFullYear(y,n,0);return m+'-'+String(d.getUTCDate()).padStart(2,'0')}
function paySchedule(m){return (data.paySchedules||[]).filter(x=>x.from<=m).sort((a,b)=>a.from.localeCompare(b.from)).at(-1)||{frequency:'monthly'}}
function weeklyMode(m=month){return paySchedule(m).frequency==='weekly'}
function payDates(m,day=paySchedule(m).day){if(!Number.isInteger(day)||day<0||day>6)return [];const dates=[];for(let i=1;i<=Number(monthEnd(m).slice(-2));i++){const date=m+'-'+String(i).padStart(2,'0');if(new Date(date+'T12:00:00Z').getUTCDay()===day)dates.push(date)}return dates}
function weeklyDefault(m){const own=data.months[m]?.weeklyPay?.amount;if(own!=null)return own;const from=paySchedule(m).from;return Object.keys(data.months).filter(k=>k<m&&k>=from&&data.months[k]?.weeklyPay?.amount!=null).sort().reverse().map(k=>data.months[k].weeklyPay.amount)[0]??null}
function weeklyRows(m){if(!weeklyMode(m))return [];const p=data.months[m]?.weeklyPay||{},amount=weeklyDefault(m);return payDates(m).map(date=>({date,expected:p.received?.[date]??p.overrides?.[date]??amount??0,received:p.received?.[date]??null,known:p.received?.[date]!=null||p.overrides?.[date]!=null||amount!=null}))}
function salaryValue(m){return weeklyMode(m)?weeklyRows(m).reduce((n,p)=>n+p.expected,0):data.months[m]?.salary||0}
function weeklyRecord(){return ensure().weeklyPay??={}}
function commitmentDate(b,m){if(!Number.isInteger(b.day)||b.day<1||b.day>31)return null;const last=Number(monthEnd(m).slice(-2));if(!b.recurring&&b.day>last)return null;return m+'-'+String(Math.min(last,b.day)).padStart(2,'0')}
function commitments(m){return [...allRecurring(m),...(data.months[m]?.oneoffs||[]).map(b=>({...b,recurring:false}))].map(b=>({...b,month:m,date:commitmentDate(b,m)}))}
function missingDates(m,kind){return commitments(m).filter(b=>!b.date&&(kind==='allocations'?!!b.kind:kind==='bills'?!b.kind:true))}
function weeklyForecast(m,today=localDay()){
 const next=shift(m,1),row=data.months[m]||{},p=row.weeklyPay||{},months=weeklyMode(next)?[m,next]:[m],items=months.flatMap(commitments),missing=items.filter(b=>!b.date),pay=months.flatMap(weeklyRows),nextPay=pay.find(x=>x.date>today)?.date||null;
 const received=weeklyRows(m).filter(x=>x.date<=today&&x.received!=null).reduce((a,x)=>a+x.received,0);
 const outstanding=items.filter(b=>b.date>today&&b.date<=nextPay&&(b.kind||!isPaid(b,b.month)));
 const result={missing,nextPay,received,due:outstanding.reduce((a,b)=>a+b.amount,0),upcoming:outstanding,allowance:null,shortfall:0,reserve:0,reason:''};
 if(m!==today.slice(0,7)){result.reason='The live allowance is available for the current month only.';return result}
 if(missing.length){result.reason='Add all missing bill and allocation dates before calculating an allowance.';return result}
 if(p.opening==null){result.reason='Confirm your opening funds in Income first.';return result}
 if(pay.some(x=>!x.known)){result.reason='Set expected wages for the current and upcoming weekly paydays first.';return result}
 if(!nextPay){result.reason='No next weekly payday is scheduled. Check pay frequency.';return result}
 // Never use forecast rollover or unreceived wages as cash. Paid early bills
 // are deducted once, not again on their scheduled dates. Due commitments
 // are earmarked even when the optional payment tracker is switched off.
 let cash=p.opening+received+Math.min(p.extraReceived||0,row.extra||0);
 const events=[];for(const b of items){if((b.month===m&&b.date<=today)||(!b.kind&&isPaid(b,b.month)))cash-=b.amount;else events.push({date:b.date,amount:-b.amount,priority:0})}
 for(const k of months)for(const spend of data.months[k]?.spending||[]){if(k===m&&spend.date<=today)cash-=spend.amount;else if(spend.amount>0)events.push({date:spend.date,amount:-spend.amount,priority:0})}
 for(const payday of pay){if(payday.date>today)events.push({date:payday.date,amount:payday.expected,priority:1})}
 // All same-day bills are reserved before wages; future wages may fund
 // future commitments but can never increase the money available today.
 let running=cash,min=cash;events.sort((a,b)=>a.date.localeCompare(b.date)||a.priority-b.priority);for(const e of events){running+=e.amount;min=Math.min(min,running)}
 result.allowance=Math.max(0,min);result.shortfall=Math.max(0,-min);result.reserve=Math.max(0,cash-result.allowance);result.cash=cash;return result
}
function validWeekly(d){
 if(!d||typeof d!=='object')return false;
 if(d.paySchedules!=null&&(!Array.isArray(d.paySchedules)||!d.paySchedules.every(x=>x&&validMonth(x.from)&&['monthly','weekly'].includes(x.frequency)&&(x.frequency==='weekly'?Number.isInteger(x.day)&&x.day>=0&&x.day<=6:x.day==null))||new Set(d.paySchedules.map(x=>x.from)).size!==d.paySchedules.length))return false;
 return Object.entries(d.months||{}).every(([m,c])=>{const p=c?.weeklyPay;if(p==null)return true;if(!object(p)||p.amount!=null&&!validAmount(p.amount)||p.opening!=null&&!validSigned(p.opening)||p.extraReceived!=null&&!validAmount(p.extraReceived))return false;return ['overrides','received'].every(k=>p[k]==null||object(p[k])&&Object.entries(p[k]).every(([date,n])=>validSpendDate(date,m)&&validAmount(n)))})
}

function current(){return data.months[month]||{salary:0,rollover:0,extra:0,oneoffs:[],overrides:{}}}
function ensure(){return data.months[month]||(data.months[month]={salary:0,rollover:0,extra:0,oneoffs:[],overrides:{}})}
function allRecurring(m=month){let overrides=data.months[m]?.overrides||{};return data.series.flatMap(s=>{let v=s.versions.filter(v=>v.from<=m).sort((a,b)=>a.from.localeCompare(b.from)).at(-1);if(!v||v.deleted||(v.endMonth&&m>v.endMonth))return [];let o=overrides[s.id];if(o?.deleted)return [];return [{...v,...o,endMonth:v.endMonth||null,id:s.id,recurring:true}]})}
function recurring(m=month){return orderList(allRecurring(m).filter(b=>!b.kind),'recurring')}
function allocations(kind){return orderList([...allRecurring(),...current().oneoffs.map(b=>({...b,recurring:false}))].filter(b=>b.kind===kind),kind)}
function ordinaryOneoffs(){return orderList(current().oneoffs.filter(b=>!b.kind),'oneoff')}
function spendTotal(m){return (data.months[m]?.spending||[]).reduce((a,b)=>a+b.amount,0)}
function rolloverValue(m){const c=data.months[m];const start=data.autoRolloverFrom;if(!start||m<=start)return c?.rollover||0;
  // Explicit manual entries (including zero) stop the automatic chain.
  let previous=0;for(let k=start;k<=m;k=shift(k,1)){const row=data.months[k];const manual=k===start||row?.rolloverOverride===true||(row?.rolloverOverride!==false&&!!row?.rollover);
    const roll=manual?(row?.rollover||0):previous;if(k===m)return roll;
    const bills=[...allRecurring(k),...(row?.oneoffs||[])].reduce((a,b)=>a+b.amount,0);
    previous=salaryValue(k)+(row?.extra||0)+roll-bills-spendTotal(k);
  }return 0}
function autoFor(m){const c=data.months[m];return !!data.autoRolloverFrom&&m>data.autoRolloverFrom&&c?.rolloverOverride!==true&&(c?.rolloverOverride===false||!c?.rollover)}
function totals(){let c=current(),r=recurring().reduce((a,b)=>a+b.amount,0),o=ordinaryOneoffs().reduce((a,b)=>a+b.amount,0),i=salaryValue(month)+rolloverValue(month)+c.extra,s=allocations("savings").reduce((a,b)=>a+b.amount,0),v=allocations("investments").reduce((a,b)=>a+b.amount,0);return {r,o,i,s,v,left:i-r-o-s-v-spendTotal(month)}}
const uiPaths={"repeat":"<path d=\"m17 2 4 4-4 4\" /><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\" /><path d=\"m7 22-4-4 4-4\" /><path d=\"M21 13v1a4 4 0 0 1-4 4H3\" />","receipt":"<path d=\"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z\" /><path d=\"M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8\" /><path d=\"M12 17.5v-11\" />","banknote":"<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\" /><circle cx=\"12\" cy=\"12\" r=\"2\" /><path d=\"M6 12h.01M18 12h.01\" />","plus":"<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />","chevron":"<path d=\"m9 18 6-6-6-6\" />","shopping":"<path d=\"M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z\" /><path d=\"M3 6h18\" /><path d=\"M16 10a4 4 0 0 1-8 0\" />","shield":"<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /><path d=\"m9 12 2 2 4-4\" />","download":"<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><polyline points=\"7 10 12 15 17 10\" /><line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\" />","upload":"<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><polyline points=\"17 8 12 3 7 8\" /><line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\" />","check":"<path d=\"M20 6 9 17l-5-5\" />","grip":"<circle cx=\"9\" cy=\"12\" r=\"1\" /><circle cx=\"9\" cy=\"5\" r=\"1\" /><circle cx=\"9\" cy=\"19\" r=\"1\" /><circle cx=\"15\" cy=\"12\" r=\"1\" /><circle cx=\"15\" cy=\"5\" r=\"1\" /><circle cx=\"15\" cy=\"19\" r=\"1\" />","up":"<path d=\"m5 12 7-7 7 7\" /><path d=\"M12 19V5\" />","down":"<path d=\"M12 5v14\" /><path d=\"m19 12-7 7-7-7\" />","eye":"<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />","eyeOff":"<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49\" /><path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\" /><path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\" /><path d=\"m2 2 20 20\" />","expand":"<path d=\"m6 9 6 6 6-6\" />","collapse":"<path d=\"m18 15-6-6-6 6\" />","back":"<path d=\"m15 18-6-6 6-6\" />","wallet":"<path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\" /><path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\" />","layout":"<rect width=\"7\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"14\" y=\"3\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"14\" y=\"14\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\" />","sun":"<circle cx=\"12\" cy=\"12\" r=\"4\" /><path d=\"M12 2v2\" /><path d=\"M12 20v2\" /><path d=\"m4.93 4.93 1.41 1.41\" /><path d=\"m17.66 17.66 1.41 1.41\" /><path d=\"M2 12h2\" /><path d=\"M20 12h2\" /><path d=\"m6.34 17.66-1.41 1.41\" /><path d=\"m19.07 4.93-1.41 1.41\" />","refresh":"<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\" /><path d=\"M21 3v5h-5\" /><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\" /><path d=\"M8 16H3v5\" />","info":"<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M12 16v-4\" /><path d=\"M12 8h.01\" />","list":"<path d=\"m3 17 2 2 4-4\" /><path d=\"m3 7 2 2 4-4\" /><path d=\"M13 6h8\" /><path d=\"M13 12h8\" /><path d=\"M13 18h8\" />","settings":"<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />","house":"<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\" /><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\" />","piggy":"<path d=\"M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z\" /><path d=\"M2 9v1c0 1.1.9 2 2 2h1\" /><path d=\"M16 11h.01\" />"};
const uiIcon=(name,size=24)=>'<svg class="ui-icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(uiPaths[name]||'')+'</svg>';
const icons={overview:uiPaths.house,bills:uiPaths.receipt,savings:uiPaths.piggy,settings:uiPaths.settings,spending:uiPaths.wallet};
const spendingCategories=['Groceries','Eating out','Transport','Shopping','Entertainment','Health','Household','Other'];
const layoutDefaults={overview:['income','recurring','oneoff','allocations'],bills:['recurring','oneoff'],savings:['savings','investments'],spending:['categories','transactions']};
const categoryKey=b=>b.adjustment?'adjustment':b.category?'category:'+b.category:'uncategorised';
function availableCategories(){const names=new Map();const add=n=>{if(typeof n==='string'&&n.trim()&&!names.has(n.toLocaleLowerCase('en-GB')))names.set(n.toLocaleLowerCase('en-GB'),n)};spendingCategories.forEach(add);(data.customCategories||[]).forEach(add);for(const c of Object.values(data.months))for(const b of c.spending||[])if(!b.adjustment)add(b.category);return [...names.values()]}
function chooseCategory(f,b){if(b?.adjustment)return undefined;const raw=f.newCategory?.trim(),selected=f.category||'';if(!raw){if(selected&&!availableCategories().includes(selected)&&selected!==b?.category)throw Error('Choose a valid category.');return selected||undefined}if(raw.length>60||['uncategorised','balance adjustment'].includes(raw.toLocaleLowerCase('en-GB')))throw Error('Choose a different category name (up to 60 characters).');const existing=availableCategories().find(n=>n.toLocaleLowerCase('en-GB')===raw.toLocaleLowerCase('en-GB'));if(existing)return existing;if((data.customCategories||[]).length>=500)throw Error('Custom category limit reached.');return raw}
function rememberCategory(name){if(!name||spendingCategories.some(n=>n.toLocaleLowerCase('en-GB')===name.toLocaleLowerCase('en-GB')))return;const list=data.customCategories||[];if(!list.some(n=>n.toLocaleLowerCase('en-GB')===name.toLocaleLowerCase('en-GB'))&&list.length<500)(data.customCategories??=[]).push(name)}
function purchaseTotal(list){return list.filter(b=>!b.adjustment).reduce((n,b)=>n+b.amount,0)}
function adjustmentTotal(list){return list.filter(b=>b.adjustment).reduce((n,b)=>n+b.amount,0)}
function categoryGroups(list){const groups=new Map();for(const b of list){if(b.adjustment)continue;const k=categoryKey(b),g=groups.get(k)||{key:k,name:b.category||'Uncategorised',amount:0};g.amount+=b.amount;groups.set(k,g)}return [...groups.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name,'en-GB'))}
function layoutOrder(page){const defaults=layoutDefaults[page],stored=data.dashboardLayout?.[page]?.order||[];return [...new Set([...stored.filter(k=>defaults.includes(k)),...defaults])]}
function isExpanded(page,id){return !(data.dashboardLayout?.[page]?.collapsed||[]).includes(id)}
function layoutPrefs(page){return ((data.dashboardLayout??={})[page]??={})}
function setLayoutOrder(page,ids,redraw=true){if(!layoutDefaults[page]||ids.length!==layoutDefaults[page].length||new Set(ids).size!==ids.length||!ids.every(k=>layoutDefaults[page].includes(k)))return;layoutPrefs(page).order=[...ids];save();if(redraw)render()}
function moveSection(page,id,dir){const ids=layoutOrder(page),i=ids.indexOf(id),j=i+dir;if(i<0||j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];setLayoutOrder(page,ids)}
function toggleSection(id){if(!layoutDefaults[tab]?.includes(id)||layoutEditing)return;const expanded=!isExpanded(tab,id),prefs=layoutPrefs(tab);prefs.collapsed=[...new Set((prefs.collapsed||[]).filter(k=>k!==id).concat(expanded?[]:[id]))];const panel=app.querySelector('.month-page:not(.month-preview) [data-section-id="'+id+'"]');if(panel){panel.classList.toggle('collapsed',!expanded);const button=panel.querySelector('.section-toggle'),body=panel.querySelector('.section-content');button.setAttribute('aria-expanded',String(expanded));button.querySelector('.section-chevron').innerHTML=uiIcon(expanded?'collapse':'expand',16);body.inert=!expanded;body.setAttribute('aria-hidden',String(!expanded))}save()}
function validLayout(d){if(d.customCategories!=null&&(!Array.isArray(d.customCategories)||d.customCategories.length>500||!d.customCategories.every(n=>typeof n==='string'&&n.trim()&&n.length<=60)))return false;if(d.dashboardLayout==null)return true;if(!object(d.dashboardLayout))return false;return Object.entries(d.dashboardLayout).every(([page,p])=>Object.hasOwn(layoutDefaults,page)&&object(p)&&['order','collapsed'].every(k=>p[k]==null||(Array.isArray(p[k])&&new Set(p[k]).size===p[k].length&&p[k].every(id=>layoutDefaults[page].includes(id)))))}
const paidKey=(id,type)=>type+':'+id;
function isPaid(b,m=month){return (data.months[m]?.paidBills||[]).includes(paidKey(b.id,b.recurring?'recurring':'oneoff'))}
function togglePaid(id,type){if(!data.trackPayments||!['recurring','oneoff'].includes(type))return;const b=findBill(id,type);if(!b||b.kind)return;const k=paidKey(id,type),row=ensure(),old=row.paidBills||[];row.paidBills=old.includes(k)?old.filter(x=>x!==k):[...old,k];changed();document.querySelectorAll('[data-act="paid"]').forEach(el=>{if(el.dataset.id===id&&el.dataset.type===type)el.focus({preventScroll:true})})}
function paymentButton(b){if(!data.trackPayments||b.kind||reorder)return '';const paid=isPaid(b);return '<button type="button" class="paid-toggle '+(paid?'is-paid':'')+'" data-act="paid" data-id="'+esc(b.id)+'" data-type="'+(b.recurring?'recurring':'oneoff')+'" aria-pressed="'+paid+'" aria-label="'+(paid?'Mark unpaid: ':'Mark paid: ')+esc(b.name)+'"><span class="paid-box">'+(paid?uiIcon('check',16):'')+'</span></button>'}
function paymentSummary(list,showOutstanding=false){if(!data.trackPayments||!list.length)return '';const paid=list.filter(b=>isPaid(b));const amount=(showOutstanding?list.filter(b=>!isPaid(b)):paid).reduce((a,b)=>a+b.amount,0);return '<div class="payment-summary"><small>'+paid.length+' of '+list.length+' paid</small><small>'+figure(amount)+(showOutstanding?' left to pay':' paid')+'</small></div>'}
function billSection(title,total,list,empty,manage=false){return section(title,total,paymentSummary(list)+list.map(b=>billRow(b,manage)).join(''),empty)}
function privacyControl(){if(!data.privacyEnabled)return '';return '<button class="privacy-button" data-act="privacyvisibility" aria-pressed="'+privacyHidden+'" aria-label="'+(privacyHidden?'Show amounts':'Hide amounts')+'" title="'+(privacyHidden?'Show amounts':'Hide amounts')+'">'+uiIcon(privacyHidden?'eyeOff':'eye')+'</button>'}
function categoryEnabled(){return !!data.trackSpending}
function categoryName(b){return b.adjustment?'Balance adjustment':b.category||'Uncategorised'}
function categoryField(b){if(!categoryEnabled()||b?.adjustment)return '';const options=['',...availableCategories()];if(b?.category&&!options.includes(b.category))options.push(b.category);return '<label for="category">Category (optional)</label><select id="category" name="category">'+options.map(x=>'<option value="'+esc(x)+'" '+((b?.category||'')===x?'selected':'')+'>'+esc(x||'Uncategorised')+'</option>').join('')+'</select><label for="newCategory">Or create a new category</label><input id="newCategory" name="newCategory" maxlength="60" placeholder="New category name"><p class="note">A new category will be remembered for future purchases.</p>'}
function categorySummary(list,filter){const total=purchaseTotal(list),groups=categoryGroups(list),masked=data.privacyEnabled&&privacyHidden;return groups.map(c=>{const pct=total>0?Math.round(c.amount/total*100):0;return '<button class="category-row" data-act="spendfilter" data-filter="'+esc(c.key)+'" aria-pressed="'+(filter===c.key)+'"><span class="category-line"><span class="label">'+esc(c.name)+'</span><strong>'+figure(c.amount)+'</strong>'+(!masked?'<small class="category-percent">'+pct+'%</small>':'')+'</span>'+(!masked?'<span class="category-track"><span style="width:'+Math.max(0,Math.min(100,total?c.amount/total*100:0))+'%"></span></span>':'')+'</button>'}).join('')}
function featureSwitch(action,label,description,on,icon){return '<button class="row setting" data-act="'+action+'" role="switch" aria-checked="'+!!on+'">'+(icon?'<span class="glyph">'+uiIcon(icon)+'</span>':'')+'<span class="label"><strong>'+label+'</strong><small>'+description+'</small></span><span class="toggle '+(on?'on':'')+'" aria-hidden="true"></span></button>'}
function validOptionalFeatures(d){if(!d||['privacyEnabled','trackPayments','spendingCategories'].some(k=>d[k]!=null&&typeof d[k]!=='boolean'))return false;return Object.values(d.months||{}).every(c=>c&&(!('paidBills'in c)||(Array.isArray(c.paidBills)&&c.paidBills.every(k=>typeof k==='string'&&/^(recurring|oneoff):/.test(k)&&validId(k.slice(k.indexOf(':')+1)))&&new Set(c.paidBills).size===c.paidBills.length))&&(!Array.isArray(c.spending)||c.spending.every(b=>b&&(b.category==null||(typeof b.category==='string'&&b.category.trim()&&b.category.length<=60)))))}


function prettyDate(date){return new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}
function weeklyPrefs(){const now=key(new Date()),p=paySchedule(now),on=p.frequency==='weekly',missing=on?missingDates(now).length:0;return '<div class="pay-preferences"><div class="row"><span class="glyph">'+uiIcon('banknote')+'</span><span class="label"><strong>Pay frequency</strong><small>Choose how you receive wages</small></span></div><div class="themebuttons appearance-options">'+['monthly','weekly'].map(v=>'<button data-act="payfrequency" data-value="'+v+'" class="'+(p.frequency===v?'selected':'')+'" aria-pressed="'+(p.frequency===v)+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join('')+'</div>'+(on?settingAction('paydaychange','repeat','Payday · '+weekdays[p.day],'Day of the week you get paid')+(missing?'<button class="row setting weekly-warning" data-act="reviewdates" data-month="'+now+'"><span class="glyph">'+uiIcon('info')+'</span><span class="label"><strong>'+missing+' missing payment dates</strong><small>Review bills and allocations for an accurate forecast</small></span>'+uiIcon('chevron',16)+'</button>':''):'')+'</div>'}
function setPayFrequency(frequency,day){const now=key(new Date()),old=paySchedule(now);if(frequency==='weekly'&&(!Number.isInteger(day)||day<0||day>6))throw Error('Choose a payday.');const recorded=Object.keys(data.months[now]?.weeklyPay?.received||{});if(frequency==='weekly'&&recorded.some(d=>new Date(d+'T12:00:00Z').getUTCDay()!==day))throw Error('This month has confirmed wages on another weekday. Change the payday in a later month.');if(old.frequency===frequency&&(frequency==='monthly'||old.day===day))return;
 data.paySchedules=[...(data.paySchedules||[]).filter(x=>x.from!==now),{from:now,frequency,...(frequency==='weekly'?{day}:{})}].sort((a,b)=>a.from.localeCompare(b.from));changed()
}
function choosePayFrequency(value){const now=key(new Date()),p=paySchedule(now);if(!['weekly','monthly'].includes(value)||p.frequency===value)return;if(value==='monthly'){if(confirm('Switch to monthly budgeting from this month? Your saved monthly salary and weekly pay records will be kept separately.'))setPayFrequency('monthly');return}paydaySetup()}
function paydaySetup(){const now=key(new Date()),p=paySchedule(now),count=missingDates(now).length;dialog('<h2>'+(p.frequency==='weekly'?'Change payday':'Welcome to weekly budgeting')+'</h2><p class="note">Weekly mode uses your payday and payment dates to estimate money available between paydays. Each bill and allocation needs a date. Existing monthly salary is kept separately; earlier months stay unchanged.</p>'+(count?'<p class="weekly-warning" role="status">'+count+' bills or allocations need dates this month. You can review them after setup.</p>':'')+'<label for="payday">Payday</label><select id="payday" name="payday" required>'+[1,2,3,4,5,6,0].map(d=>'<option value="'+d+'" '+((p.day??5)===d?'selected':'')+'>'+weekdays[d]+'</option>').join('')+'</select><p class="note">Enter weekly wages and confirm received pay in Income. No money is moved.</p>',f=>{setPayFrequency('weekly',Number(f.payday))})}
function incomeRow(label,amount,act,attrs='',description='',icon='banknote'){return '<button class="row editrow" data-act="'+act+'" '+attrs+'><span class="glyph">'+uiIcon(icon)+'</span><span class="label">'+label+(description?'<small>'+description+'</small>':'')+'</span><strong class="amount">'+(amount==null?'Not set':figure(amount))+'</strong><span class="chev">'+uiIcon('chevron',16)+'</span></button>'}
function weeklyIncomeRows(){const c=current(),p=c.weeklyPay||{},rows=weeklyRows(month),today=localDay();return incomeRow('Weekly wages',weeklyDefault(month),'weeklyamount','','Expected net pay per payday')+incomeRow('Opening funds',p.opening,'weeklyopening','','Confirm actual funds at start of month','wallet')+incomeRow(autoFor(month)?'Rollover income · Auto':'Rollover income',rolloverValue(month),'income','data-key="rollover"','Monthly budget projection','repeat')+incomeRow('Extra income',c.extra,'income','data-key="extra"','Monthly budget projection','plus')+(c.extra||p.extraReceived?incomeRow('Extra income received',Math.min(p.extraReceived||0,c.extra),'weeklyextra','','Only confirmed cash counts','check'):'')+'<div class="weekly-caption"><strong>'+rows.length+' paydays this month</strong><small>Tap a payday to change its expected pay or confirm receipt.</small></div>'+rows.map(x=>incomeRow(esc(prettyDate(x.date)),x.known?x.expected:null,'weeklypay','data-date="'+x.date+'"',x.received!=null?'Received':x.date<=today?'Not confirmed':'Expected',x.received!=null?'check':'banknote')).join('')}
function weeklyAmount(){if(!weeklyMode())return;dialog('<h2>Weekly wages</h2><p class="note">Set expected take-home pay for '+esc(monthName(month))+'. Future weekly months use this amount until you enter a new amount. Confirmed pay and individual overrides are not changed.</p>'+amountInput(weeklyDefault(month)),f=>{weeklyRecord().amount=cents(f.amount);changed()})}
function weeklyOpening(){if(!weeklyMode())return;dialog('<h2>Opening funds</h2><p class="note">Enter actual funds available at the start of '+esc(monthName(month))+', before that month’s income, bills and spending. The monthly rollover is a projection and is not automatically treated as cash. A negative opening balance is allowed.</p>'+signedInput(current().weeklyPay?.opening??rolloverValue(month)),f=>{weeklyRecord().opening=signedCents(f.amount);changed()})}
function weeklyExtra(){if(!weeklyMode())return;dialog('<h2>Extra income received</h2><p class="note">Enter the portion of this month’s extra income already received. Do not include wages or opening funds.</p>'+amountInput(current().weeklyPay?.extraReceived||0),f=>{const n=cents(f.amount);if(n>current().extra)throw Error('Cannot exceed planned extra income.');weeklyRecord().extraReceived=n;changed()})}
function weeklyPay(date){if(!weeklyMode())return;const x=weeklyRows(month).find(p=>p.date===date);if(!x)return;const canReceive=date<=localDay();dialog('<h2>'+esc(prettyDate(date))+'</h2><p class="note">Edit this payday only. Other paydays and monthly salary records are not changed.</p>'+amountInput(x.expected)+'<label for="paystatus">Status</label><select id="paystatus" name="paystatus"><option value="expected" '+(x.received==null?'selected':'')+'>Expected / not confirmed</option>'+(canReceive?'<option value="received" '+(x.received!=null?'selected':'')+'>Received</option>':'')+'</select><p class="note">Confirm receipt only once the money has arrived.</p>',f=>{const n=cents(f.amount);if(!['expected','received'].includes(f.paystatus)||f.paystatus==='received'&&!canReceive)throw Error('Invalid payment status.');const p=weeklyRecord();(p.overrides??={})[date]=n;if(f.paystatus==='received')(p.received??={})[date]=n;else if(p.received)delete p.received[date];changed()})}
function dateReview(m,kind){const all=commitments(m).filter(b=>kind==='allocations'?!!b.kind:!b.kind),missing=all.filter(b=>!b.date);if(!weeklyMode(m)||!missing.length)return '';return '<section class="panel weekly-review"><div class="heading"><h2>Payment dates</h2><strong>'+ (all.length-missing.length)+' of '+all.length+'</strong></div><div class="weekly-review-body"><p class="weekly-warning">'+uiIcon('info',16)+' '+missing.length+' missing '+(missing.length===1?'date':'dates')+'. Weekly forecasts require payment dates.</p><progress max="'+all.length+'" value="'+(all.length-missing.length)+'" aria-label="Payment date completeness"></progress></div>'+missing.map(b=>'<button class="row editrow" data-act="edit" data-id="'+esc(b.id)+'" data-type="'+(b.recurring?'recurring':'oneoff')+'"><span class="label">'+esc(b.name)+'<small>Payment date missing or invalid</small></span><strong class="amount">'+figure(b.amount)+'</strong>'+uiIcon('chevron',16)+'</button>').join('')+'</section>'}
function weeklyPanel(){if(!weeklyMode())return '';const f=weeklyForecast(month),rows=weeklyRows(month),expected=rows.reduce((a,x)=>a+x.expected,0);const links=[...new Set(f.missing.map(b=>b.month))].map(m=>'<button class="secondary wide" data-act="reviewdates" data-month="'+m+'">Review '+esc(monthName(m))+' dates</button>').join('');return '<section class="panel weekly-planner"><div class="weekly-panel-head"><small>Available until next payday</small>'+(f.allowance==null?'<h2 class="weekly-unavailable">Forecast incomplete</h2>':'<div class="weekly-balance">'+figure(f.allowance)+'</div>')+(f.reason?'<p class="weekly-warning">'+uiIcon('info',16)+' '+esc(f.reason)+'</p>':'')+(f.shortfall?'<p class="weekly-warning" role="status">Projected shortfall: '+figure(f.shortfall)+' before upcoming commitments are covered.</p>':'')+'<div class="totals"><div><small>Wages received</small><strong>'+figure(f.received)+'</strong></div><div><small>Expected total wages</small><strong>'+figure(expected)+'</strong></div></div>'+(f.nextPay?'<p class="note">Next payday: '+esc(prettyDate(f.nextPay))+' · Dated commitments due: '+figure(f.due)+'</p>':'')+(rows.some(x=>x.date<=localDay()&&x.received==null)?'<p class="note">Past paydays not confirmed are excluded from available cash.</p>':'')+(f.allowance!=null?'<p class="note">Reserved from available funds: '+figure(f.reserve)+'. Includes bills, allocations and recorded spending through next month where weekly mode continues.</p>':'')+links+(f.allowance==null&&!f.missing.length&&month===key(new Date())?'<button class="secondary wide" data-act="weeklyincome">Review income</button>':'')+'</div><details class="weekly-detail"><summary>Upcoming bills &amp; allocations</summary><div class="weekly-review-body"><p class="note">Commitments due through the next payday, including that day.</p>'+(f.upcoming.length?f.upcoming.map(b=>'<div class="weekly-due"><span>'+esc(b.name)+'<small>'+esc(prettyDate(b.date))+'</small></span><strong>'+figure(b.amount)+'</strong></div>').join(''):'<p class="note">No dated commitments before next payday.</p>')+'</div></details><p class="note weekly-footnote">Estimate from confirmed income and recorded spending, not a bank balance. '+(!data.trackSpending?'Record everyday spending for a more accurate estimate. ':'')+'Future pay is assumed to arrive as planned. Bills on a payday are reserved before wages. Unrecorded spending can reduce available funds.</p></section>'}
function reviewWeeklyDates(m){if(!validMonth(m)||!weeklyMode(m))return;month=m;tab=missingDates(m,'bills').length?'bills':'savings';reorder=false;layoutEditing=false;render();window.scrollTo(0,0)}
function billDateField(b,kind,isRec){if(!weeklyMode())return kind?'':'<label for="day">Due day (optional)</label><input id="day" name="day" type="number" inputmode="numeric" min="1" max="31" value="'+(b?.day||'')+'">';
 const label=kind?'Allocation':'Bill';if(isRec||kind&&!b)return '<label for="day">'+label+' payment day (required)</label><input id="day" name="day" type="number" inputmode="numeric" min="1" max="31" required value="'+(b?.day||'')+'"><p class="note">Required for weekly forecasts. Recurring dates use the last day of shorter months.</p>';
 return '<label for="paymentDate">'+label+' payment date (required)</label><input id="paymentDate" name="paymentDate" type="date" required min="'+month+'-01" max="'+monthEnd(month)+'" value="'+(b?commitmentDate(b,month)||'':'')+'"><p class="note">Required for accurate weekly forecasts.</p>'
}
function billPaymentDay(f,b,kind,isRec){if(!weeklyMode())return kind?b?.day??null:f.day?Number(f.day):null;const recurring=isRec||kind&&!b&&f.type==='recurring';if(f.paymentDate){if(!validSpendDate(f.paymentDate,month))throw Error('Choose a payment date in this month.');return Number(f.paymentDate.slice(-2))}const d=Number(f.day);if(!Number.isInteger(d)||d<1||d>31||!recurring&&d>Number(monthEnd(month).slice(-2)))throw Error('Enter a valid payment date for weekly budgeting.');return d}

function monthbar() {
  const months = [-1, 0, 1].map(slot => {
    const value = shift(month, slot);
    const label = new Date(value+'-01T12:00:00').toLocaleDateString('en-GB', {
      month: slot ? 'short' : 'long'
    });
    return `<button class="month ${slot ? '' : 'active'}" data-act="month"
      data-month="${value}" style="--slot:${slot}" aria-label="${monthName(value)}"
      ${slot ? '' : 'aria-current="date"'}><span>${label}</span></button>`;
  });
  return `<div class="monthpicker"><div class="month-top">${privacyControl()||'<span></span>'}<div class="year">${month.slice(0,4)}</div><button class="settings-cog" data-act="opensettings" aria-label="Settings">${uiIcon("settings")}${backupHealth().level==="overdue"?'<span class="backup-dot" aria-label="Backup needed"></span>':''}</button></div>
    <div class="months" id="monthPicker">${months.join('')}</div></div>`;
}
function selectMonth(value) {
  if (value === month) return;
  const direction = value > month ? 1 : -1;
  const focused = $('#monthPicker')?.contains(document.activeElement);
  month = value;
  render();
  const picker = $('#monthPicker');
  if (focused) picker?.querySelector('.active').focus({preventScroll: true});
  if (!picker || reducedMotion()) return;

  const timing = {duration: 280, easing: 'cubic-bezier(.2,.75,.25,1)'};
  picker.querySelectorAll('.month').forEach((button, index) => {
    const slot = index - 1;
    const oldSlot = slot + direction;
    button.animate([
      {left: `calc(50% + ${oldSlot} * 36%)`, opacity: Math.abs(oldSlot) > 1 ? 0 : 1},
      {left: `calc(50% + ${slot} * 36%)`, opacity: 1}
    ], timing);
    button.firstElementChild.animate([
      {transform: `scale(${oldSlot === 0 ? 1 : .64})`},
      {transform: `scale(${slot === 0 ? 1 : .64})`}
    ], timing);
  });
  app.querySelectorAll('.figure').forEach(el => el.animate(
    [{opacity: .25, transform: 'translateY(3px)'}, {opacity: 1, transform: 'none'}],
    timing
  ));
}
function billRow(b,manage=false){let group=b.kind|| (b.recurring?'recurring':'oneoff');return `<div class="billcard" data-row-id="${esc(b.id)}" data-group="${group}">${paymentButton(b)}<button class="row editrow" data-act="edit" data-id="${esc(b.id)}" data-type="${b.recurring?'recurring':'oneoff'}" ${manage&&reorder?'disabled':''}><span class="glyph">${uiIcon(b.recurring?'repeat':'receipt')}</span><span class="label">${esc(b.name)}${data.trackPayments&&!b.kind?`<small class="payment-status ${isPaid(b)?'is-paid':''}">${isPaid(b)?'Paid':'Awaiting payment'}</small>`:''}${b.kind?`<small>${b.recurring?'Recurring monthly':'One-off'}</small>`:''}${weeklyMode()?commitmentDate(b,month)?`<small>Due ${esc(prettyDate(commitmentDate(b,month)))}</small>`:'<small class="weekly-warning">Payment date missing</small>':b.day?`<small>Due day ${b.day}${b.recurring?' of each month':''}</small>`:''}${b.recurring&&b.endMonth?`<small>Final payment: ${esc(monthName(b.endMonth))}</small>`:''}</span><strong class="amount">${figure(b.amount)}</strong>${manage&&reorder?'':`<span class="chev">${uiIcon("chevron",16)}</span>`}</button>${manage&&reorder?`<button class="grip" aria-label="Drag ${esc(b.name)} to reorder" data-grip="${esc(b.id)}" data-group="${group}">${uiIcon("grip")}</button><button class="move" data-act="move" data-id="${esc(b.id)}" data-group="${group}" data-dir="-1" aria-label="Move up">${uiIcon("up",16)}</button><button class="move" data-act="move" data-id="${esc(b.id)}" data-group="${group}" data-dir="1" aria-label="Move down">${uiIcon("down",16)}</button>`:''}</div>`}
function orderList(list,group){let ids=data.order?.[group==='recurring'?'recurring':month+':'+group]||[];return [...list].sort((a,b)=>{let i=ids.indexOf(a.id),j=ids.indexOf(b.id);return (i<0?Infinity:i)-(j<0?Infinity:j)||0})}
function groupList(g){return g==='recurring'?recurring():g==='oneoff'?ordinaryOneoffs():allocations(g)}
function setOrder(g, ids, redraw = true) {
  (data.order ??= {})[g === 'recurring' ? 'recurring' : month+':'+g] = ids;
  save();
  if (redraw) render();
}
function reorderControl(){return `<div class="reorderbar"><span class="note">${reorder?'Drag the grip or use arrows to move items.':'Tap a card to edit or delete.'}</span><button class="secondary" data-act="reorder">${reorder?'Done':'Reorder'}</button></div>`}
function section(title,total,rows,empty){return `<section class="panel"><div class="heading"><h2>${title}</h2><strong>${figure(total)}</strong></div>${rows||`<div class="empty">${empty}</div>`}</section>`}
function summaryPanel(title,total,stats,extra='',negative=false){return '<section class="panel summary"><small>'+title+'</small><div class="balance '+(negative?'negative':'')+'">'+figure(total)+'</div><div class="totals">'+stats.map(([label,amount,raw])=>'<div><small>'+label+'</small><strong>'+(raw?esc(amount):figure(amount))+'</strong></div>').join('')+'</div>'+extra+'</section>'}
function sectionCard(page,id,title,total,rows,empty,action='',detail=''){const expanded=isExpanded(page,id)&&!layoutEditing;const i=layoutOrder(page).indexOf(id),last=layoutDefaults[page].length-1;return '<section class="panel dashboard-section '+(expanded?'':'collapsed')+'" data-section-id="'+id+'" data-layout-page="'+page+'"><div class="section-header">'+(layoutEditing?'<button class="layout-grip" data-layout-grip aria-label="Drag '+esc(title)+'">'+uiIcon('grip')+'</button>':'')+'<button class="section-toggle" data-act="sectiontoggle" data-id="'+id+'" aria-expanded="'+expanded+'" '+(layoutEditing?'disabled':'')+'><span class="section-title">'+title+'</span><strong>'+figure(total)+'</strong><span class="section-chevron">'+uiIcon(expanded?'collapse':'expand',16)+'</span></button>'+(layoutEditing?'<button class="move" data-act="sectionmove" data-id="'+id+'" data-dir="-1" aria-label="Move '+esc(title)+' up" '+(i===0?'disabled':'')+'>'+uiIcon('up',16)+'</button><button class="move" data-act="sectionmove" data-id="'+id+'" data-dir="1" aria-label="Move '+esc(title)+' down" '+(i===last?'disabled':'')+'>'+uiIcon('down',16)+'</button>':'')+'</div><div class="section-content" '+(expanded?'':'inert aria-hidden="true"')+'><div class="section-inner">'+detail+(rows||'<div class="empty">'+empty+'</div>')+action+'</div></div></section>'}
function dashboard(page,sections,items=false){return '<div class="reorderbar dashboard-controls"><span class="note">'+(layoutEditing?'Drag sections or use arrows.':reorder?'Drag individual rows or use arrows.':'Monthly breakdown')+'</span><div class="dashboard-buttons">'+(items&&!layoutEditing?'<button class="secondary" data-act="reorder">'+(reorder?'Done':'Reorder items')+'</button>':'')+(!reorder?'<button class="secondary" data-act="layoutmode">'+(layoutEditing?'Done':'Reorder sections')+'</button>':'')+'</div></div><div class="dashboard-sections" data-page-layout="'+page+'">'+layoutOrder(page).map(id=>sections[id]).join('')+'</div>'}
function addControl(label,act,kind='',type=''){return '<button class="secondary wide section-add" data-act="'+act+'" '+(kind?'data-kind="'+kind+'"':'')+' '+(type?'data-type="'+type+'"':'')+'>'+uiIcon('plus',16)+' '+label+'</button>'}
function billCardSection(page,id,title,total,list,manage=false){return sectionCard(page,id,title,total,list.map(b=>billRow(b,manage)).join(''),'No bills this month.',manage?addControl(id==='recurring'?'Add recurring bill':'Add one-off bill','add','',id):'',paymentSummary(list,id==='recurring'))}
function overview(){const c=current(),t=totals(),spend=spendTotal(month),hasSpending=!!data.trackSpending;const extra=hasSpending?'<button class="summary-link" data-act="tab" data-value="spending"><span>Everyday spending'+(adjustmentTotal(c.spending||[])?' (net)':'')+'</span><strong>'+figure(spend)+'</strong>'+uiIcon('chevron',16)+'</button>':spend?'<div class="summary-link"><span>Recorded spending</span><strong>'+figure(spend)+'</strong></div><p class="note">Previously recorded spending remains included.</p>':'';
const incomeRows=weeklyMode()?weeklyIncomeRows():[['salary','Salary','banknote'],['rollover',autoFor(month)?'Rollover income · Auto':'Rollover income','repeat'],['extra','Extra income','plus']].map(([k,l,g])=>'<button class="row editrow" data-act="income" data-key="'+k+'"><span class="glyph">'+uiIcon(g)+'</span><span class="label">'+l+'</span><strong class="amount">'+figure(k==='rollover'?rolloverValue(month):c[k])+'</strong><span class="chev">'+uiIcon('chevron',16)+'</span></button>').join('');
return monthbar()+summaryPanel(weeklyMode()?'Projected monthly balance':'Remaining balance',t.left,[['Total income',t.i],['Total bills',t.r+t.o],['Savings',t.s],['Investments',t.v]],extra,t.left<0)+weeklyPanel()+dashboard('overview',{income:sectionCard('overview','income','Income',t.i,incomeRows,''),recurring:billCardSection('overview','recurring','Recurring bills',t.r,recurring()),oneoff:billCardSection('overview','oneoff','One-off bills',t.o,ordinaryOneoffs()),allocations:sectionCard('overview','allocations','Savings &amp; investments',t.s+t.v,[...allocations('savings'),...allocations('investments')].map(b=>billRow(b)).join(''),'No allocations this month.')})}
function spending(){const list=current().spending||[],purchases=purchaseTotal(list),adjust=adjustmentTotal(list),groups=categoryGroups(list);const filters=[['all','All transactions'],...groups.map(c=>[c.key,c.name]),...(list.some(b=>b.adjustment)?[['adjustment','Balance adjustments']]:[])];const filter=filters.some(([k])=>k===spendFilter)?spendFilter:'all';const filtered=list.filter(b=>filter==='all'||categoryKey(b)===filter).slice().sort((a,b)=>b.date.localeCompare(a.date));const tx=filtered.map(b=>'<button class="row editrow" data-act="spend" data-id="'+esc(b.id)+'"><span class="glyph">'+uiIcon(b.adjustment?'repeat':'shopping')+'</span><span class="label">'+esc(b.name)+'<small>'+esc(b.date)+' · '+esc(categoryName(b))+'</small></span><strong class="amount">'+figure(b.amount)+'</strong><span class="chev">'+uiIcon('chevron',16)+'</span></button>').join('');const selector='<div class="filter-row"><label for="spendingFilter">Filter transactions</label><select id="spendingFilter">'+filters.map(([k,n])=>'<option value="'+esc(k)+'" '+(k===filter?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
const extra=list.some(b=>b.adjustment)?'<div class="summary-link"><span>Balance adjustments</span><strong>'+figure(adjust)+'</strong></div><div class="summary-link"><span>Net budget deduction</span><strong>'+figure(spendTotal(month))+'</strong></div>':'';
return monthbar()+summaryPanel('Total everyday spending',purchases,[['Remaining balance',totals().left],['Transactions',list.filter(b=>!b.adjustment).length,true]],extra)+'<div class="spend-actions"><button class="primary" data-act="spend">'+uiIcon('plus',16)+' Add spending</button><button class="secondary" data-act="reconcile">Reconcile balance</button></div>'+dashboard('spending',{categories:sectionCard('spending','categories','Category breakdown',purchases,categorySummary(list,filter),'No purchases recorded.'),transactions:sectionCard('spending','transactions','Transactions',filtered.reduce((n,b)=>n+b.amount,0),tx,'No matching transactions.', '',selector)})}

function signedCents(v){const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||Math.abs(n)>9999999900)throw Error('Enter a valid amount.');return n}
function signedInput(n){return amountInput(n).replace('min="0"','min="-99999999"')}
function spend(id){const b=(current().spending||[]).find(x=>x.id===id);const today=key(new Date())===month?new Date().getDate():1;dialog(`<h2>${b?'Edit':'Add'} spending</h2><label for="name">Description</label><input id="name" name="name" maxlength="100" required value="${esc(b?.name||'')}">${b?.adjustment?signedInput(b.amount):amountInput(b?.amount)}${categoryField(b)}<label for="date">Date</label><input id="date" name="date" type="date" required min="${month}-01" max="${month}-${new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()}" value="${b?.date||month+'-'+String(today).padStart(2,'0')}">${b?'<button type="button" class="danger wide" id="deleteSpend">Delete spending</button>':''}`,f=>{const name=f.name.trim();if(!name||!validSpendDate(f.date,month))throw Error('Enter a description and date in this month.');const amount=b?.adjustment?signedCents(f.amount):cents(f.amount);if(!amount)throw Error('Enter a non-zero amount.');const category=categoryEnabled()?chooseCategory(f,b):b?.category;rememberCategory(category);const list=ensure().spending??=[];const entry={...b,id:b?.id||uid(),name,amount,date:f.date};if(category&&!b?.adjustment)entry.category=category;else delete entry.category;if(b)list[list.findIndex(x=>x.id===id)]=entry;else list.push(entry);changed()});if(b)$('#deleteSpend').onclick=()=>{if(!confirm('Delete this spending entry?'))return;const snapshot=JSON.parse(JSON.stringify(data));ensure().spending=ensure().spending.filter(x=>x.id!==id);modal.close();changed();const revision=saveRevision;toast('Spending deleted',()=>{if(saveRevision!==revision){toast('Cannot undo after further changes.');return}data=snapshot;changed()})}}
function reconcile(){dialog(`<h2>Reconcile balance</h2><p class="note">Enter your actual remaining spending money after allowing for all budgeted bills and allocations. This records the difference as a spending adjustment, not a bank balance.</p>${signedInput(totals().left)}`,f=>{const diff=totals().left-signedCents(f.amount);if(Math.abs(diff)>9999999900)throw Error('Adjustment too large.');if(diff){const day=key(new Date())===month?new Date().getDate():1;(ensure().spending??=[]).push({id:uid(),name:'Balance adjustment',amount:diff,date:month+'-'+String(day).padStart(2,'0'),adjustment:true});changed()}})}
function bills(){const t=totals();return monthbar()+summaryPanel('Total monthly bills',t.r+t.o,[['Recurring bills',t.r],['One-off bills',t.o]])+dateReview(month,'bills')+dashboard('bills',{recurring:billCardSection('bills','recurring','Recurring bills',t.r,recurring(),true),oneoff:billCardSection('bills','oneoff','One-off bills',t.o,ordinaryOneoffs(),true)},true)+(weeklyMode()&&missingDates(month,'allocations').length?'<p class="note">Savings and investment allocations also need payment dates.</p><button class="secondary wide" data-act="tab" data-value="savings">Review allocation dates</button>':'')+'<p class="note">Recurring changes can apply to this month only or this month and future months. Earlier months stay unchanged.</p>'}
function savings(){const t=totals();return monthbar()+summaryPanel('Total allocated this month',t.s+t.v,[['Savings',t.s],['Investments',t.v]])+dateReview(month,'allocations')+dashboard('savings',{savings:sectionCard('savings','savings','Savings',t.s,allocations('savings').map(b=>billRow(b,true)).join(''),'No savings allocations.',addControl('Add savings','addallocation','savings')),investments:sectionCard('savings','investments','Investments',t.v,allocations('investments').map(b=>billRow(b,true)).join(''),'No investment allocations.',addControl('Add investment','addallocation','investments'))},true)+'<p class="note">Allocations reduce your remaining budget. They are not account balances or investment valuations.</p>'}

function backupHealth(now=Date.now(),last=data.lastBackup){
  const days=last?Math.max(0,Math.floor((now-Date.parse(last))/86400000)):null;
  return {days,level:days===null||days>30?'overdue':days>14?'recommended':'recent',label:days===null?'Backup needed':days>30?'Backup overdue':days>14?'Backup recommended':'Recent backup'};
}
function backupHealthCard(){const h=backupHealth();return '<div class="row backup-health '+h.level+'"><span class="glyph">'+uiIcon('shield')+'</span><span class="label"><strong>'+h.label+'</strong><small>'+(h.days===null?'No backup prepared':h.days===0?'Last backup prepared today':'Last backup prepared '+h.days+' day'+(h.days===1?'':'s')+' ago')+'</small></span></div>'}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme(){return data.theme==='system'?(systemTheme.matches?'dark':'light'):data.theme==='light'?'light':'dark'}
systemTheme.addEventListener?.('change',()=>{if(ready&&data.theme==='system'){applyAppearance()}});
function applyAppearance(){const t=effectiveTheme();document.documentElement.dataset.theme=t;document.querySelector('meta[name=theme-color]').content=t==='light'?'#F5F5F5':'#090909'}
function settingAction(action,icon,title,desc=''){return '<button class="row setting" data-act="'+action+'"><span class="glyph">'+uiIcon(icon)+'</span><span class="label"><strong>'+title+'</strong>'+(desc?'<small>'+desc+'</small>':'')+'</span><span class="chev">'+uiIcon('chevron',16)+'</span></button>'}
function settings(){return '<header class="settings-header"><button class="back-button" data-act="closesettings">'+uiIcon('back')+' Back</button><h1>Settings</h1><span></span></header><div class="sectionlabel">BUDGET PREFERENCES</div><section class="panel">'+weeklyPrefs()+featureSwitch('autorollover','Automatic rollover','Carry unused funds into the next month',data.autoRolloverFrom,'repeat')+featureSwitch('trackspending','Everyday spending','Track purchases and spending categories',data.trackSpending,'wallet')+featureSwitch('paymentfeature','Bill payment tracking','Mark monthly bills as paid',data.trackPayments,'list')+featureSwitch('privacyfeature','Privacy mode','Temporarily hide monetary values',data.privacyEnabled,'eyeOff')+'</section><div class="sectionlabel">APPEARANCE &amp; LAYOUT</div><section class="panel"><div class="row"><span class="glyph">'+uiIcon('sun')+'</span><strong class="label">Appearance</strong></div><div class="themebuttons appearance-options">'+['dark','light','system'].map(v=>'<button data-act="theme" data-value="'+v+'" class="'+((data.theme||'dark')===v?'selected':'')+'" aria-pressed="'+((data.theme||'dark')===v)+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join('')+'</div>'+settingAction('resetlayout','layout','Reset dashboard layout','Restore default section positions')+'</section><div class="sectionlabel">DATA &amp; BACKUP</div><section class="panel"><div class="row"><span class="glyph">'+uiIcon('shield')+'</span><div class="label"><strong>Local storage</strong><small>Private data stored on this device</small></div><span id="saveStatus" class="status" role="status"></span></div>'+backupHealthCard()+settingAction('backup','download','Back up to Files','Export your complete budget')+settingAction('restore','upload','Restore from backup','Import a saved budget file')+'<div class="row"><span class="label muted">Last backup prepared</span><small>'+(data.lastBackup?esc(new Date(data.lastBackup).toLocaleDateString('en-GB')):'Never')+'</small></div></section><p class="note">Keep a separate backup in Files. iPhone may clear website data in some circumstances.</p><div class="sectionlabel">ABOUT</div><section class="panel"><div class="row"><span class="glyph">'+uiIcon('info')+'</span><span class="label">App version</span><small>'+APP_VERSION+'</small></div>'+settingAction('update','refresh',pendingUpdate?'Update available':'Check for updates')+settingAction('releasehistory','receipt','Release notes')+'</section><p class="note">No account, cloud database or bank connection.</p><footer class="gmg-footer"><img src="GMG_Logo_Master.png" width="1254" height="1254" alt="GMG Solutions"><span>BudgetBuddy · Version '+APP_VERSION+'</span></footer>'}
function monthContent(){return tab==='overview'?overview():tab==='bills'?bills():tab==='savings'?savings():spending()}
function navigate(value){if(!['overview','bills','savings','spending'].includes(value)||value==='spending'&&!data.trackSpending)return;if(tab===value)return;reorder=false;layoutEditing=false;tab=value;render();window.scrollTo(0,0);enter(app);enter($('#nav .active svg'),0,3)}
function render(){if(!ready)return;if(tab==='spending'&&!data.trackSpending)tab='overview';endSwipe();app.getAnimations().forEach(a=>a.cancel());applyAppearance();document.body.classList.toggle('settings-open',tab==='settings');app.innerHTML=tab==='settings'?settings():'<div class="month-page">'+monthContent()+'</div>';const nav=$('#nav');nav.hidden=tab==='settings';const navItems=Object.entries(icons).filter(([k])=>k!=='settings'&&(k!=='spending'||data.trackSpending));nav.setAttribute('style','--nav-count:'+navItems.length+';--nav-index:'+Math.max(0,navItems.findIndex(([k])=>k===tab)));nav.innerHTML=navItems.map(([k,v])=>'<button class="'+(tab===k?'active':'')+'" data-act="tab" data-value="'+k+'" '+(tab===k?'aria-current="page"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true">'+v+'</svg>'+k[0].toUpperCase()+k.slice(1)+'</button>').join('');paintUpdate();app.setAttribute('aria-label',tab[0].toUpperCase()+tab.slice(1));updateStatus();app.querySelectorAll('[data-grip],[data-layout-grip]').forEach(grip=>grip.addEventListener('pointerdown',beginCardDrag));$('#spendingFilter')?.addEventListener('change',e=>{spendFilter=e.target.value;render();$('#spendingFilter')?.focus({preventScroll:true})})}

function dialog(html, action) {
  endSwipe();
  $('#fields').innerHTML = html;
  submitAction = action;
  if (!modal.open) modal.showModal();
  enter(modal, 0, 10);
}
function amountInput(n){return `<label for="amount">Amount (£)</label><input id="amount" name="amount" type="number" inputmode="decimal" min="0" max="99999999" step="0.01" placeholder="0.00" value="${!n?'':(n/100).toFixed(2)}">`}
function cents(v){let n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||n<0||n>9999999900)throw Error('Enter a valid amount.');return n}
function priorSalary(){return data.months[shift(month,-1)]?.salary}
function salaryShortcut(k){const n=priorSalary();return k==='salary'&&Number.isSafeInteger(n)&&n>0?'<button type="button" class="secondary wide salary-copy" id="copySalary">Use '+esc(monthName(shift(month,-1)))+' salary · '+displayMoney(n)+'</button>':''}
function income(k){if(k==='rollover'){dialog(`<h2>Rollover income</h2><p class="note">${monthName(month)}${autoFor(month)?' · Automatically calculated':''}</p>${signedInput(rolloverValue(month))}${data.autoRolloverFrom&&month>data.autoRolloverFrom?'<button type="button" class="secondary wide" id="useAuto">Use automatic rollover</button>':''}`,f=>{const n=signedCents(f.amount);ensure().rollover=n;ensure().rolloverOverride=true;changed()});if($('#useAuto'))$('#useAuto').onclick=()=>{ensure().rolloverOverride=false;modal.close();changed()};return}let labels={salary:'Salary',rollover:'Rollover income',extra:'Extra income'};dialog(`<h2>Edit ${labels[k].toLowerCase()}</h2><p class="note">${monthName(month)}</p>${amountInput(current()[k])}${salaryShortcut(k)}`,f=>{ensure()[k]=cents(f.amount);changed()});const copy=$('#copySalary');if(copy)copy.onclick=()=>{$('#amount').value=(priorSalary()/100).toFixed(2);$('#amount').focus()}}
function findBill(id,type){return (type==='recurring'?allRecurring():current().oneoffs).find(b=>b.id===id)}
function allocationNames(kind){
  const names=new Map();
  const add=b=>{if(b?.kind===kind&&typeof b.name==='string'&&b.name.trim())names.set(b.name.trim().toLocaleLowerCase('en-GB'),b.name.trim())};
  for(const c of Object.values(data.months)){c.oneoffs.forEach(add);Object.values(c.overrides).forEach(add)}
  for(const item of data.series)item.versions.forEach(add);
  (data.allocationNames?.[kind]||[]).forEach(name=>add({kind,name}));
  return [...names.values()].sort((a,b)=>a.localeCompare(b,'en-GB'));
}
function rememberAllocation(kind,name){if(!kind)return;const names=(data.allocationNames??={});const old=names[kind]||[];names[kind]=[name,...old.filter(n=>n.toLocaleLowerCase('en-GB')!==name.toLocaleLowerCase('en-GB'))].slice(0,200)}
function bindAllocationNames(kind){
  const input=$('#name'), list=$('#allocationSuggestions');if(!input||!list)return;
  const update=()=>{const q=input.value.trim().toLocaleLowerCase('en-GB');list.replaceChildren();const matches=allocationNames(kind).filter(n=>n.toLocaleLowerCase('en-GB').includes(q)&&n.toLocaleLowerCase('en-GB')!==q).slice(0,5);
  list.hidden=!matches.length;for(const name of matches){const b=document.createElement('button');b.type='button';b.className='suggestion';b.textContent=name;b.onclick=()=>{input.value=name;update();$('#amount').focus()};list.append(b)}};
  input.addEventListener('input',update);update();
}
function endDateField(b,kind){return kind?'':'<div id="endDateField"><label for="hasEnd"><input type="checkbox" id="hasEnd" '+(b?.endMonth?'checked':'')+'> Has a planned end date</label><label for="endMonth">Final payment month</label><input id="endMonth" name="endMonth" type="month" min="'+month+'" value="'+esc(b?.endMonth||'')+'"><p class="note">Includes the final payment month. Leave blank to continue indefinitely.</p></div>'}
function bindEndDate(isRec){const field=$('#endDateField'),input=$('#endMonth');if(!field||!input)return;const update=()=>{const recurring=$('#type')?$('#type').value==='recurring':isRec;const enabled=recurring&&$('#scope')?.value!=='single';field.hidden=!enabled;const toggle=$('#hasEnd');toggle.disabled=!enabled;input.hidden=!toggle.checked;input.disabled=!enabled||!toggle.checked;input.required=enabled&&toggle.checked;input.previousElementSibling.hidden=!toggle.checked};$('#type')?.addEventListener('change',update);$('#scope')?.addEventListener('change',update);$('#hasEnd')?.addEventListener('change',update);update()}
function editBill(id,type,kind,defaultType){let b=id?findBill(id,type):null;if(id&&!b)return;kind=b?.kind||kind||'';if(!b&&!kind&&!['recurring','oneoff'].includes(defaultType))return;let noun=kind?'allocation':'bill';let isRec=b?!!b.recurring:kind?false:defaultType==='recurring';dialog(`<h2>${b?'Edit':'Add'} ${!kind&&!b?(isRec?'recurring ':'one-off '):''}${noun}</h2><p class="note">${monthName(month)}</p><label for="name"> ${kind?"Allocation name":"Bill name"}</label><input id="name" name="name" maxlength="100" required value="${esc(b?.name||'')}">${kind&&!b?'<div id="allocationSuggestions" class="suggestions" hidden></div>':''}${amountInput(b?.amount)}${billDateField(b,kind,isRec)}${b?`<p class="note">${isRec?'Recurring':'One-off'} ${noun}</p>`:kind?`<label for="type">Frequency</label><select id="type" name="type"><option value="recurring" ${isRec?'selected':''}>Recurring monthly</option><option value="oneoff" ${!isRec?'selected':''}>One-off</option></select>`:''}${b&&isRec?'<label for="scope">Apply changes to</label><select id="scope" name="scope"><option value="future">This month and future months</option><option value="single">This month only</option></select>':''}${endDateField(b,kind)}${b?`<button type="button" class="danger wide" id="deleteInModal">Delete ${noun}</button>`:''}`,f=>{let name=f.name.trim();if(!name)throw Error('Enter a bill name.');let val={name,amount:cents(f.amount),day:billPaymentDay(f,b,kind,isRec),...(kind?{kind}:{})};if(!kind&&isRec&&f.endMonth){if(!validMonth(f.endMonth)||f.endMonth<month)throw Error('Choose a final payment month on or after this month.');val.endMonth=f.endMonth}else if(!kind&&isRec&&f.scope==='single'&&b?.endMonth)val.endMonth=b.endMonth;rememberAllocation(kind,name);if(b){if(isRec){if(f.scope==='single')ensure().overrides[id]=val;else {let s=data.series.find(s=>s.id===id);s.versions=s.versions.filter(v=>v.from<month);s.versions.push({...val,from:month});delete ensure().overrides[id]}}else Object.assign(ensure().oneoffs.find(x=>x.id===id),val)}else if(kind?f.type==='recurring':isRec)data.series.push({id:uid(),versions:[{...val,from:month}]});else ensure().oneoffs.push({...val,id:uid()});changed()});if(kind&&!b)bindAllocationNames(kind);bindEndDate(isRec);if(b)$('#deleteInModal').onclick=()=>{deleteBill(id,type)}}
function deleteBill(id,type){let b=findBill(id,type);if(!b)return;dialog(`<h2>Delete ${b.kind?"allocation":"bill"}?</h2><p>${esc(b.name)} · ${displayMoney(b.amount)}</p>${type==='recurring'?'<label for="scope">Remove from</label><select id="scope" name="scope"><option value="future">This month and future months</option><option value="single">This month only</option></select>':'<p class="note">This removes the entry from this month.</p>'}`,f=>{const snapshot=JSON.parse(JSON.stringify(data));if(type==='recurring'){if(f.scope==='single')ensure().overrides[id]={deleted:true};else {let s=data.series.find(s=>s.id===id);s.versions=s.versions.filter(v=>v.from<month);s.versions.push({from:month,deleted:true});delete ensure().overrides[id]}}else ensure().oneoffs=ensure().oneoffs.filter(b=>b.id!==id);changed();const revision=saveRevision;toast((b.kind?'Allocation':'Bill')+' deleted',()=>{if(saveRevision!==revision){toast('Cannot undo after further changes.');return}data=snapshot;changed();toast('Deletion undone')})});form.querySelector('[type=submit]').textContent='Delete'}
function changed() {
  const previousFigures = [...app.querySelectorAll('.figure')].map(el => el.textContent);
  const rows = () => [...app.querySelectorAll('.billcard')].map(el => [JSON.stringify([el.dataset.group, el.dataset.rowId]), el]);
  const previousRows = new Map(rows());
  const bounds = new Map([...previousRows].map(([key, el]) => [key, el.getBoundingClientRect()]));
  save();
  render();
  if (reducedMotion()) return;

  const currentRows = new Map(rows());
  for (const [key, el] of currentRows) {
    if (!previousRows.has(key)) enter(el);
  }
  for (const [key, el] of previousRows) {
    const rect = bounds.get(key);
    if (currentRows.has(key) || rect.bottom <= 0 || rect.top >= innerHeight) continue;
    el.classList.add('deleted-row');
    el.inert = true;
    Object.assign(el.style, {left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`});
    document.body.append(el);
    const exit = animate(el, [
      {opacity: .7, transform: 'none'},
      {opacity: 0, transform: 'translateY(-6px) scale(.98)'}
    ]);
    if (exit) exit.finished.then(() => el.remove(), () => el.remove());
    else el.remove();
  }
  app.querySelectorAll('.figure').forEach((el, index) => {
    if (el.textContent !== previousFigures[index]) enter(el, 0, 3);
  });
}
form.addEventListener('submit',e=>{e.preventDefault();try{submitAction(Object.fromEntries(new FormData(form)));modal.close();form.querySelector('[type=submit]').textContent='Save'}catch(e){toast(e.message)}});$('#cancel').onclick=()=>modal.close();modal.addEventListener('close',()=>{if(!modal.open)form.querySelector('[type=submit]').textContent='Save'});
function backup(onPrepared=null){let now=new Date().toISOString(),copy={...data,lastBackup:now},file=new File([JSON.stringify(copy,null,2)],`BudgetBuddy-${now.slice(0,10)}.json`,{type:'application/json'});const done=()=>{data.lastBackup=now;changed();toast('Backup prepared. Keep it in Files or iCloud Drive.');if(typeof onPrepared==='function')onPrepared()};if(navigator.canShare?.({files:[file]})){navigator.share({files:[file],title:'BudgetBuddy backup'}).then(done).catch(e=>{if(e.name!=='AbortError')download()})}else download();function download(){let url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);done()}}
const validSpendDate=(d,m)=>typeof d==='string'&&d.startsWith(m+'-')&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;const validSigned=n=>Number.isSafeInteger(n)&&Math.abs(n)<=9999999900;const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);const validAmount=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999900;const validId=s=>typeof s==='string'&&s.length>0&&s.length<200&&!['__proto__','constructor','prototype'].includes(s);const validBill=b=>b&&(b.endMonth==null||validMonth(b.endMonth))&&(b.kind==null||['savings','investments'].includes(b.kind))&&typeof b.name==='string'&&b.name.trim().length>0&&b.name.length<=100&&validAmount(b.amount)&&(b.day==null||Number.isInteger(b.day)&&b.day>=1&&b.day<=31);const object=o=>o&&typeof o==='object'&&!Array.isArray(o);
function validate(d){if(!validWeekly(d)||!validOptionalFeatures(d)||!validLayout(d))return false;if((d?.autoRolloverFrom!=null&&!validMonth(d.autoRolloverFrom))||(d?.trackSpending!=null&&typeof d.trackSpending!=='boolean')||!object(d)||(d.allocationNames!=null&&(!object(d.allocationNames)||!Object.entries(d.allocationNames).every(([k,v])=>['savings','investments'].includes(k)&&Array.isArray(v)&&v.length<=200&&v.every(n=>typeof n==='string'&&n.trim()&&n.length<=100))))||(d.theme!=null&&!['dark','light','system'].includes(d.theme))||(d.order!=null&&(!object(d.order)||!Object.values(d.order).every(v=>Array.isArray(v)&&v.every(validId))))||d.version!==1||!object(d.months)||!Array.isArray(d.series))return false;let ids=new Set();for(let s of d.series){if(!object(s)||!validId(s.id)||ids.has(s.id)||!Array.isArray(s.versions)||!s.versions.length)return false;ids.add(s.id);if(!s.versions.every(v=>object(v)&&validMonth(v.from)&&(v.deleted===true||validBill(v))))return false}for(let [m,c] of Object.entries(d.months)){if(!validMonth(m)||!object(c)||!['salary','extra'].every(k=>validAmount(c[k]))||!validSigned(c.rollover)||(c.rolloverOverride!=null&&typeof c.rolloverOverride!=='boolean')||(c.spending!=null&&(!Array.isArray(c.spending)||!c.spending.every(b=>object(b)&&validId(b.id)&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=100&&validSpendDate(b.date,m)&& (b.adjustment===true?validSigned(b.amount):validAmount(b.amount)))||new Set(c.spending.map(b=>b.id)).size!==c.spending.length))||!Array.isArray(c.oneoffs)||!c.oneoffs.every(b=>validBill(b)&&validId(b.id))||!object(c.overrides))return false;for(let [id,b] of Object.entries(c.overrides))if(!ids.has(id)||!object(b)||!(b.deleted===true||validBill(b)))return false}return d.lastBackup==null||typeof d.lastBackup==='string'&&Number.isFinite(Date.parse(d.lastBackup))}
$('#restore').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>20*1024*1024)throw Error();let d=JSON.parse(await f.text());if(!validate(d))throw Error();if(!confirm('Replace all current budget data with this backup?'))return;data=d;privacyHidden=true;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());save();render();toast('Backup restored.')}catch{toast('Invalid or unsupported backup. Your data was not changed.')}};
document.addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(!b||!ready)return;let a=b.dataset;if(data.privacyEnabled&&privacyHidden&&['income','spend','reconcile','add','addallocation','edit','delete','weeklyamount','weeklyopening','weeklyextra','weeklypay'].includes(a.act)){toast('Show amounts first to edit your budget.');return}switch(a.act){case'tab':navigate(a.value);break;case'opensettings':if(tab!=='settings'){previousTab=tab;tab='settings';reorder=false;layoutEditing=false;render();window.scrollTo(0,0);enter(app)}break;case'closesettings':navigate(previousTab==='spending'&&!data.trackSpending?'overview':previousTab);break;case'layoutmode':if(tab!=='settings'){layoutEditing=!layoutEditing;reorder=false;render()}break;case'sectiontoggle':toggleSection(a.id);break;case'sectionmove':if(layoutEditing&&layoutDefaults[tab])moveSection(tab,a.id,Number(a.dir));break;case'resetlayout':if(confirm('Reset section positions and expansion preferences? Your budget data will not change.')){delete data.dashboardLayout;save();render();toast('Dashboard layout reset.')}break;case'spendfilter':if(tab==='spending'){spendFilter=spendFilter===a.filter?'all':a.filter;const prefs=layoutPrefs('spending');prefs.collapsed=(prefs.collapsed||[]).filter(k=>k!=='transactions');save();render();app.querySelector('[data-section-id="transactions"]')?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'instant':'smooth'})}break;case'month':selectMonth(a.month);break;case'payfrequency':choosePayFrequency(a.value);break;case'paydaychange':paydaySetup();break;case'reviewdates':reviewWeeklyDates(a.month);break;case'weeklyamount':weeklyAmount();break;case'weeklyopening':weeklyOpening();break;case'weeklyextra':weeklyExtra();break;case'weeklypay':weeklyPay(a.date);break;case'weeklyincome':{const prefs=layoutPrefs('overview');prefs.collapsed=(prefs.collapsed||[]).filter(k=>k!=='income');layoutEditing=false;save();render();app.querySelector('[data-section-id="income"]')?.scrollIntoView({block:'start'});break}case'income':income(a.key);break;case'spend':if(data.trackSpending)spend(a.id);break;case'reconcile':if(data.trackSpending)reconcile();break;case'paid':togglePaid(a.id,a.type);break;case'paymentfeature':data.trackPayments=!data.trackPayments;changed();break;case'privacyfeature':data.privacyEnabled=!data.privacyEnabled;privacyHidden=true;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());save();render();break;case'privacyvisibility':if(data.privacyEnabled){privacyHidden=!privacyHidden;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());render();$('.privacy-button')?.focus({preventScroll:true})}break;case'trackspending':data.trackSpending=!data.trackSpending;changed();break;case'autorollover':if(data.autoRolloverFrom){if(!confirm('Turn off automatic rollover? Existing calculated rollover amounts through the current month will be kept as manual values. Future months return to manual rollover.'))break;const now=key(new Date());const values=[];for(let k=shift(data.autoRolloverFrom,1);k<=now;k=shift(k,1))if(autoFor(k))values.push([k,rolloverValue(k)]);for(const [k,n] of values){const c=data.months[k]??={salary:0,rollover:0,extra:0,oneoffs:[],overrides:{}};c.rollover=n;c.rolloverOverride=true}delete data.autoRolloverFrom}else{if(!confirm('Start automatic rollover from the current month into next month? Existing manual rollover amounts are preserved.'))break;data.autoRolloverFrom=key(new Date())}changed();break;case'add':editBill(null,null,null,a.type);break;case'addallocation':editBill(null,null,a.kind);break;case'edit':editBill(a.id,a.type);break;case'delete':deleteBill(a.id,a.type);break;case'reorder':reorder=!reorder;layoutEditing=false;render();break;case'theme':if(data.theme===a.value)break;data.theme=a.value;changed();enter($('.themebuttons .selected'),0,2);break;case'move':{let ids=groupList(a.group).map(x=>x.id),i=ids.indexOf(a.id),j=i+Number(a.dir);if(i>=0&&j>=0&&j<ids.length){[ids[i],ids[j]]=[ids[j],ids[i]];setOrder(a.group,ids)}break}case'update':checkUpdate(true);break;case'releasehistory':showHistory();break;case'backup':backup();break;case'restore':$('#restore').click();break}});
(async()=>{app.innerHTML='<p>Loading your budget…</p>';try{db=await openDB();let d=await readDB();if(d){if(!validate(d))throw Error('Stored data invalid');data=d}else{let legacy=localStorage.getItem(storageKey);if(legacy){let parsed=JSON.parse(legacy);if(!validate(parsed))throw Error();data=parsed;await writeDB(data)}}}catch(e){if(db){app.innerHTML='<h1>Unable to load budget</h1><p>Your existing data has not been overwritten. Reopen the app and try again.</p>';return}try{let d=localStorage.getItem(storageKey);if(d){let parsed=JSON.parse(d);if(!validate(parsed))throw Error();data=parsed}}catch{app.innerHTML='<h1>Storage unavailable</h1><p>Open in a normal Safari window and try again.</p>';return}}ready=true;render();navigator.storage?.persist?.().catch(()=>{});if('serviceWorker'in navigator&&location.protocol!=='file:')setupUpdates()})();

let swipe;
let blockSwipeClickUntil = 0;

function endSwipe(keepPreview = false) {
  if (!swipe) return;
  const gesture = swipe;
  swipe = undefined;
  gesture.page.style.transform = '';
  if (keepPreview !== true) gesture.preview?.remove();
  if (gesture.horizontal) blockSwipeClickUntil = performance.now() + 400;
  return gesture;
}

app.addEventListener('touchstart', event => {
  if (swipe) {
    endSwipe();
    return;
  }
  if (event.touches.length !== 1 || reorder || layoutEditing || modal.open || $('#updateDialog').open || tab === 'settings') return;
  if (event.target.closest('input, select, textarea, [contenteditable]')) return;
  const {identifier, clientX, clientY} = event.touches[0];
  const width = document.documentElement.clientWidth;
  const edge = Math.max(26, width * .05);
  const style = getComputedStyle(app);
  const inset = side => parseFloat(style.getPropertyValue(`--swipe-inset-${side}`)) || 0;
  if (clientX < Math.max(edge, inset('left')) ||
      clientX > width - Math.max(edge, inset('right')) ||
      clientY < Math.max(24, inset('top')) ||
      clientY > innerHeight - Math.max(24, inset('bottom'))) return;

  blockSwipeClickUntil = 0;
  const page = $('.month-page');
  if (!page) return;
  app.querySelectorAll('.month-preview').forEach(preview => preview.remove());
  page.getAnimations().forEach(animation => animation.cancel());
  swipe = {identifier, x: clientX, y: clientY, page, width: page.offsetWidth, offset: 0};
}, {passive: true});

app.addEventListener('touchmove', event => {
  if (!swipe) return;
  if (!event.cancelable || event.touches.length !== 1 || reorder || layoutEditing || modal.open) {
    endSwipe();
    return;
  }
  const touch = event.touches[0];
  if (touch.identifier !== swipe.identifier) { endSwipe(); return; }
  const dx = touch.clientX - swipe.x;
  const dy = touch.clientY - swipe.y;
  if (!swipe.horizontal) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.3) {
      endSwipe();
      return;
    }
    swipe.horizontal = true;
  }
  event.preventDefault();
  swipe.offset = Math.max(-swipe.width, Math.min(swipe.width, dx));
  if (reducedMotion()) return;

  const direction = dx < 0 ? 1 : -1;
  if (direction !== swipe.direction) {
    swipe.preview?.remove();
    const preview = document.createElement('div');
    preview.className = 'month-page month-preview';
    preview.inert = true;
    preview.style.maxHeight = `${swipe.page.offsetHeight}px`;
    preview.setAttribute('aria-hidden', 'true');
    const originalMonth = month;
    try {
      month = shift(month, direction);
      preview.innerHTML = monthContent();
    } finally {
      month = originalMonth;
    }
    preview.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    app.append(preview);
    swipe.preview = preview;
    swipe.direction = direction;
  }
  swipe.page.style.transform = `translateX(${swipe.offset}px)`;
  swipe.preview.style.transform = `translateX(${swipe.offset + direction * swipe.width}px)`;
}, {passive: false});

function slideMonth(page, from, to, remove = false) {
  const motion = animate(page, [
    {transform: `translateX(${from}px)`},
    {transform: `translateX(${to}px)`}
  ], {...monthSettle, fill: remove ? 'both' : 'none'});
  if (!remove) return;
  if (motion) motion.finished.then(() => page.remove(), () => page.remove());
  else page.remove();
}

app.addEventListener('touchend', event => {
  if (!swipe || ![...event.changedTouches].some(touch => touch.identifier === swipe.identifier)) return;
  const {horizontal, offset, width, page, preview, direction} = endSwipe(true);
  if (!horizontal) return;
  if (Math.abs(offset) >= Math.min(72, width * .18)) {
    const step = offset < 0 ? 1 : -1;
    const height = page.offsetHeight;
    month = shift(month, step);
    render();
    if (reducedMotion()) return;

    const outgoing = page;
    outgoing.classList.add('month-preview');
    outgoing.inert = true;
    outgoing.setAttribute('aria-hidden', 'true');
    outgoing.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    outgoing.style.maxHeight = `${height}px`;
    app.append(outgoing);
    slideMonth($('.month-page'), offset + step * width, 0);
    slideMonth(outgoing, offset, -step * width, true);
  } else {
    slideMonth(page, offset, 0);
    if (preview) slideMonth(preview, offset + direction * width, direction * width, true);
  }
}, {passive: true});
app.addEventListener('touchcancel', endSwipe, {passive: true});
app.addEventListener('click', event => {
  if (event.detail && performance.now() < blockSwipeClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

function beginCardDrag(event) {
  if (!event.isPrimary || event.button !== 0 || document.querySelector('.drag-preview')) return;
  event.preventDefault();
  const grip = event.currentTarget;
  const sectionDrag=grip.hasAttribute('data-layout-grip');
  const row=grip.closest(sectionDrag?'.dashboard-section':'.billcard');
  if(!row)return;
  const parent=row.parentElement;
  const group=sectionDrag?row.dataset.layoutPage:row.dataset.group;
  const sameGroup=card=>sectionDrag?card.dataset.layoutPage===group:card.dataset.group===group;
  const rowId=card=>sectionDrag?card.dataset.sectionId:card.dataset.rowId;
  const original=[...parent.children].filter(sameGroup);
  const originalNext = row.nextElementSibling;
  const bounds = row.getBoundingClientRect();
  const preview = row.cloneNode(true);
  preview.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  preview.classList.add('drag-preview');
  preview.setAttribute('aria-hidden', 'true');
  preview.inert = true;
  Object.assign(preview.style, {width: `${bounds.width}px`, left: `${bounds.left}px`, top: `${bounds.top}px`});
  document.body.append(preview);
  row.classList.add('drag-placeholder');
  parent.setPointerCapture(event.pointerId);

  let x = event.clientX;
  let y = event.clientY;
  let frame;

  function place() {
    if (!parent.isConnected) {
      finish();
      return;
    }
    if (y < 70) window.scrollBy(0, -10);
    if (y > innerHeight - 100) window.scrollBy(0, 10);
    const dx = x - event.clientX;
    const dy = y - event.clientY;
    preview.style.transform = `translate(${dx}px,${dy}px)`;
    const rows = [...parent.children].filter(sameGroup);
    const index = rows.indexOf(row);
    const centre = bounds.top + dy + bounds.height / 2;
    const parentTop = parent.getBoundingClientRect().top;
    const midpoint = card => parentTop + parent.clientTop + card.offsetTop + card.offsetHeight / 2;
    let next = row.nextElementSibling;
    if (index > 0 && centre < midpoint(rows[index - 1])) {
      next = rows.slice(0, index).find(card => centre < midpoint(card));
    } else if (index < rows.length - 1 && centre > midpoint(rows[index + 1])) {
      const later = rows.slice(index + 1);
      next = later.find(card => centre < midpoint(card)) ?? later.at(-1).nextElementSibling;
    }
    if (next !== row.nextElementSibling) {
      const neighbours = rows.filter(card => card !== row);
      const before = neighbours.map(card => card.getBoundingClientRect().top);
      parent.insertBefore(row, next);
      neighbours.forEach((card, i) => {
        card.getAnimations().forEach(animation => animation.cancel());
        const delta = before[i] - card.getBoundingClientRect().top;
        if (delta && !reducedMotion()) {
          card.animate([{transform: `translateY(${delta}px)`}, {transform: 'none'}],
            {duration: 250, easing: 'ease-out'});
        }
      });
    }
    frame = requestAnimationFrame(place);
  }

  function move(e) {
    if (e.pointerId !== event.pointerId) return;
    x = e.clientX;
    y = e.clientY;
  }

  function finish(e) {
    if (e && e.pointerId !== event.pointerId) return;
    cancelAnimationFrame(frame);
    parent.removeEventListener('pointermove', move);
    parent.removeEventListener('pointerup', finish);
    parent.removeEventListener('pointercancel', finish);
    parent.removeEventListener('lostpointercapture', finish);
    if (parent.hasPointerCapture(event.pointerId)) parent.releasePointerCapture(event.pointerId);

    if (!parent.isConnected) {
      preview.remove();
      return;
    }
    if (e?.type === 'pointerup') {
      const ids=[...parent.children].filter(sameGroup).map(rowId);
      if(ids.some((id,i)=>id!==rowId(original[i]))){if(sectionDrag)setLayoutOrder(group,ids,false);else setOrder(group,ids,false)}
    } else {
      parent.insertBefore(row, originalNext);
    }
    const from = preview.getBoundingClientRect();
    preview.remove();
    row.classList.remove('drag-placeholder');
    if(sectionDrag){render();return}
    const to = row.getBoundingClientRect();
    if (!reducedMotion()) {
      row.animate([
        {transform: `translate(${from.left-to.left}px,${from.top-to.top}px) scale(1.02)`},
        {transform: 'none'}
      ], {duration: 250, easing: 'ease-out'});
    }
  }

  parent.addEventListener('pointermove', move);
  parent.addEventListener('pointerup', finish);
  parent.addEventListener('pointercancel', finish);
  parent.addEventListener('lostpointercapture', finish);
  frame = requestAnimationFrame(place);
}

const BUILTIN_RELEASES=[{"version":"2.1.3","notes":["Recurring bills now show the amount left to pay alongside the existing paid bill count when bill payment tracking is enabled.","No changes to budget calculations, saved data or one-off bill summaries."]},{"version":"2.1.2","notes":["Improved month swiping on touchscreens to prevent the page shifting or scaling during horizontal gestures. Vertical scrolling and intentional pinch zoom remain available.","Improved offline cache recovery when app files are missing. Only verified files from the installed release are restored; saved budgets are not cleared.","No changes to budget calculations, database or backup format."]},{"version":"2.1.1","notes":["Adaptive dashboard for larger unfolded and tablet-size displays, with a two-column overview when enough screen space is available.","Existing compact iPhone layouts, Settings and editing forms retain their original styling. Section reordering stays single-column.","No changes to financial calculations, weekly planning, storage or user data."]},{"version":"2.1.0","notes":["Choose Monthly or Weekly pay frequency in Settings. Weekly mode adds a weekday payday, automatic four- or five-payday months, expected wages and individual receipt confirmations.","Weekly Overview shows projected monthly balance and a conservative spending allowance from confirmed income, opening funds and dated commitments, including early next-month bills. Missing dates prevent an allowance from being shown.","Bills and allocations need dates in weekly mode, with date-completeness notices and direct edit links. Monthly mode remains unchanged.","Monthly salary records, bill history and stored data are preserved; weekly plans are stored separately."]},{"version":"2.0.3","notes":["Settings now uses the exact original GMG_Logo_Master.png from GMG Brand Kit v1.0, preserving its aspect ratio, wordmark and original dark background.","Aligned typography weights, icon sizing and shared design tokens with the approved GMG standards. The existing neutral provisional light appearance is unchanged.","The original logo is bundled for offline use. No changes to budgeting features, calculations, update logic or saved data.","Settings release notes now show only the installed version, rather than the full release history."]},{"version":"2.0.2","notes":["Update notifications and the Settings indicator now appear only for a verified newer version.","Duplicate, older and unverified service worker versions no longer offer an update. Version checks are repeated before installation.","No changes to financial calculations, storage or the budgeting interface."]},{"version":"2.0.1","notes":["Removed duplicate Add bill buttons from Overview and Bills. Use Add recurring bill or Add one-off bill inside the Bills page sections.","Bill forms now use the type selected by the section button, without a redundant Bill type selector. Savings and investment frequency selection is unchanged.","Added a subtle bottom fade behind the floating navigation, with clear scrolling space and an opaque fallback for reduced transparency. The top status bar stays unchanged.","No changes to financial calculations or saved budget records."]},{"version":"2.0.0","notes":["Redesigned navigation: Settings moves to a top-right cog; optional Spending tab appears only with Everyday Spending enabled.","Overview keeps the main balance fixed and shows a compact spending shortcut; financial sections can expand, collapse and be reordered.","Bills and Savings & Investments now use the same expandable cards, with individual and section reordering.","Spending has a dedicated page, automatic categorisation support, custom categories, blue category bars, percentage breakdowns and filterable transactions. Reconciliation adjustments are separate from purchase statistics.","Settings has a dedicated screen with budget preferences, appearance and layout, backups and release information.","Refined GMG typography, controls, safe-area layout, motion and privacy controls.","Existing financial calculations, local database and backup format are retained. Back up to Files before upgrading."]},{"version":"1.9.1","notes":["Fixed bill and allocation rows displaying raw code instead of the chevron icon.","Restored normal row spacing. No changes to financial calculations or saved data."]},{"version":"1.9","notes":["Update notifications have more clearance from the iPhone status bar.","Optional privacy mode hides monetary values with a quick visibility control.","Optional monthly bill payment tracking, without changing budget calculations.","Optional everyday spending categories and monthly category totals."]},{"version":"1.8.1","notes":["Manrope is now bundled locally for consistent typography, including offline use.","Refined rounded outline icons across the budget and Settings screens.","Improved visual motion and reduced-motion support.","No changes to financial calculations or stored budget data."]},{"version":"1.8","notes":["In-app update availability notifications and Settings indicator.","Choose when to install an update, with an optional backup reminder.","Release notes and installation confirmation."]},{"version":"1.7","notes":["GMG Solutions house style and company logo in Settings."]},{"version":"1.6","notes":["Optional automatic rollover and everyday spending.","Balance reconciliation and removable recurring bill end dates."]},{"version":"1.5.2","notes":["Sharper vector-based app icon."]}];
const updateDialog=$('#updateDialog');
function updateModal(html){if(modal.open||updating)return false;updateDialog.innerHTML=html; if(!updateDialog.open)updateDialog.showModal();return true}
function noteList(releases){return releases.map(r=>'<h3>Version '+esc(r.version)+'</h3><ul>'+r.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>').join('')}
function showHistory(){const current=BUILTIN_RELEASES.filter(r=>r.version===APP_VERSION);updateModal('<h2>Release notes</h2>'+(current.length?noteList(current):'<p>Release notes are unavailable for this version.</p>')+'<button class="primary wide" data-up="close">Done</button>')}
function paintUpdate(){const banner=$('#updateBanner');if(!banner)return;const updateLabel=app.querySelector('[data-act="update"] strong');if(updateLabel)updateLabel.textContent=pendingUpdate?'Update available':'Check for updates';const visible=!!pendingUpdate&&pendingUpdate!==dismissedWorker&&!updating&&!modal.open;banner.hidden=!visible;banner.innerHTML=visible?'<div><strong>Update available</strong><small>A new BudgetBuddy version is ready.</small></div><button class="secondary" data-up="later">Later</button><button class="primary" data-up="details">View</button>':'';const settingsButton=$('.month-page:not(.month-preview) .settings-cog');if(settingsButton){settingsButton.querySelector('.update-dot')?.remove();if(pendingUpdate){const dot=document.createElement('span');dot.className='update-dot';dot.setAttribute('aria-label','Update available');settingsButton.append(dot)}}}
async function getPendingNotes(worker){return new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(null)},2000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();const d=e.data;resolve(d&&typeof d.version==='string'&&Array.isArray(d.releases)&&d.releases.every(r=>typeof r.version==='string'&&Array.isArray(r.notes)&&r.notes.every(n=>typeof n==='string'))?d:null)};try{worker.postMessage({type:'RELEASE_INFO'},[channel.port2])}catch{clearTimeout(timer);channel.port1.close();resolve(null)}})}
// Accept stable numeric release versions, including historical two-part versions.
function compareRelease(a,b){const parse=v=>typeof v==='string'&&/^\d+\.\d+(?:\.\d+)?$/.test(v)?v.split('.').map(Number):null;const x=parse(a),y=parse(b);if(!x||!y||![...x,...y].every(Number.isSafeInteger))return null;for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d)}return 0}
function newerRelease(info){return !!info&&compareRelease(info.version,APP_VERSION)===1}
function clearPending(){pendingUpdate=null;pendingInfo=null;paintUpdate()}
async function showUpdate(){const worker=pendingUpdate,info=pendingInfo;if(!worker||!newerRelease(info)||worker!==registration?.waiting||modal.open||updating)return;const notes=info.releases.filter(r=>r.version===info.version);updateModal('<h2>Update available</h2><p class="note">BudgetBuddy '+esc(info.version)+'</p>'+(notes.length?noteList(notes):'<p>Release notes are unavailable for this update.</p>')+'<button class="primary wide" data-up="warning">Update now</button><button class="secondary wide" data-up="later">Later</button>')}

function showWarning(){if(!pendingUpdate||!newerRelease(pendingInfo)||pendingUpdate!==registration?.waiting){updateDialog.close();return}warningWorker=pendingUpdate;updateModal('<h2>Before you update</h2><p>We recommend backing up your budget to Files before installing this update.</p><button class="primary wide" data-up="backup">Back up first</button><button class="secondary wide" data-up="install">Continue without backup</button><button class="secondary wide" data-up="close">Cancel</button>')}
async function installUpdate(){if(!pendingUpdate||updating||modal.open)return;if(warningWorker!==pendingUpdate){updateDialog.close();toast('The available update changed. Review it again.');return}const worker=pendingUpdate;updating=true;await queue;const info=await getPendingNotes(worker);if(!saved||modal.open||worker!==registration?.waiting||worker!==pendingUpdate||!newerRelease(info)||info.version!==pendingInfo?.version){updating=false;updateDialog.close();await detectWaiting();toast('Update not installed. Check for updates again.');return}approvedWorker=worker;updateDialog.close();paintUpdate();try{sessionStorage.setItem('bb-update-from',APP_VERSION)}catch{};worker.postMessage('ACTIVATE');clearTimeout(updateTimer);updateTimer=setTimeout(()=>{updating=false;approvedWorker=null;paintUpdate();toast('Update is still pending. Check for updates again.')},15000)}

document.addEventListener('click',e=>{const a=e.target.closest('[data-up]')?.dataset.up;if(!a||!ready)return;switch(a){case'later':dismissedWorker=pendingUpdate;updateDialog.close();paintUpdate();break;case'close':updateDialog.close();break;case'details':showUpdate();break;case'warning':showWarning();break;case'backup':updateDialog.close();backup(()=>{if(pendingUpdate&&warningWorker===pendingUpdate&&!modal.open)updateModal('<h2>Backup prepared</h2><p>Check that your backup is saved in Files. Install the update when ready.</p><button class="primary wide" data-up="install">Install update</button><button class="secondary wide" data-up="close">Later</button>')});break;case'install':installUpdate();break}});
modal.addEventListener('close',paintUpdate);
async function detectWaiting(){const check=++waitingCheck,worker=registration?.waiting;if(!worker||!navigator.serviceWorker.controller){clearPending();return 'none'}if(worker!==pendingUpdate)clearPending();const info=await getPendingNotes(worker);if(check!==waitingCheck||worker!==registration?.waiting||!navigator.serviceWorker.controller)return 'superseded';if(!newerRelease(info)){clearPending();return info&&compareRelease(info.version,APP_VERSION)!==null?'current':'unverified'}pendingUpdate=worker;pendingInfo=info;paintUpdate();return 'newer'}

async function setupUpdates(){try{let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',async()=>{if(!had){had=true;return}clearTimeout(updateTimer);if(!approvedWorker){++waitingCheck;clearPending();const controller=navigator.serviceWorker.controller;const info=controller?await getPendingNotes(controller):null;if(controller===navigator.serviceWorker.controller&&newerRelease(info))toast('A new version is ready. Reopen BudgetBuddy after saving your work.');return}await queue;if(!saved||modal.open){updating=false;toast('Update installed. Finish editing and reopen BudgetBuddy.');return}location.reload()});registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed')detectWaiting()})}registration.addEventListener('updatefound',()=>watch(registration.installing));watch(registration.installing);await checkUpdate(false);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdate(false)});try{const from=sessionStorage.getItem('bb-update-from');if(from){sessionStorage.removeItem('bb-update-from');if(compareRelease(APP_VERSION,from)===1)toast('BudgetBuddy '+APP_VERSION+' installed successfully.')}}catch{}}catch(e){console.warn(e)}}
async function checkUpdate(manual){if(checkingUpdate)return;checkingUpdate=true;try{if(!registration)throw Error();await registration.update();const status=await detectWaiting();if(manual){if(pendingUpdate&&newerRelease(pendingInfo))await showUpdate();else if(status==='unverified')toast('Could not verify the available version. Check again later.');else if(status==='superseded'||registration.installing)toast('Checking for update…');else toast('Checked for updates. You are up to date.')}}catch(e){if(manual)toast('Could not check for updates. Connect to the internet and try again.')}finally{checkingUpdate=false}}
