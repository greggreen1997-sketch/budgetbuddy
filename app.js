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
const APP_VERSION='1.9.1';
let pendingUpdate=null, dismissedWorker=null, approvedWorker=null, warningWorker=null, checkingUpdate=false, updateTimer=null;
let privacyHidden=true;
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
    previous=(row?.salary||0)+(row?.extra||0)+roll-bills-spendTotal(k);
  }return 0}
function autoFor(m){const c=data.months[m];return !!data.autoRolloverFrom&&m>data.autoRolloverFrom&&c?.rolloverOverride!==true&&(c?.rolloverOverride===false||!c?.rollover)}
function totals(){let c=current(),r=recurring().reduce((a,b)=>a+b.amount,0),o=ordinaryOneoffs().reduce((a,b)=>a+b.amount,0),i=c.salary+rolloverValue(month)+c.extra,s=allocations("savings").reduce((a,b)=>a+b.amount,0),v=allocations("investments").reduce((a,b)=>a+b.amount,0);return {r,o,i,s,v,left:i-r-o-s-v-spendTotal(month)}}
const uiPaths={"repeat":"<path d=\"m17 2 4 4-4 4\"/><path d=\"M3 11V9a3 3 0 0 1 3-3h15\"/><path d=\"m7 22-4-4 4-4\"/><path d=\"M21 13v2a3 3 0 0 1-3 3H3\"/>","receipt":"<path d=\"M4 3v18l4-2 4 2 4-2 4 2V3l-4 2-4-2-4 2z\"/><path d=\"M8 9h8M8 13h6\"/>","banknote":"<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M6 12h.01M18 12h.01\"/>","plus":"<path d=\"M12 5v14M5 12h14\"/>","chevron":"<path d=\"m9 18 6-6-6-6\"/>","shopping":"<path d=\"M6 6h12l2 14H4L6 6z\"/><path d=\"M9 8V6a3 3 0 0 1 6 0v2\"/>","shield":"<path d=\"M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11\"/><path d=\"m9 12 2 2 4-4\"/>","download":"<path d=\"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4\"/>","upload":"<path d=\"M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4\"/>","check":"<path d=\"m5 12 4 4L19 6\"/>","grip":"<circle cx=\"9\" cy=\"5\" r=\"1\"/><circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"9\" cy=\"19\" r=\"1\"/><circle cx=\"15\" cy=\"5\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"19\" r=\"1\"/>","up":"<path d=\"m6 12 6-6 6 6M12 6v12\"/>","down":"<path d=\"m6 12 6 6 6-6M12 6v12\"/>"};
const uiIcon=(name,size=24)=>'<svg class="ui-icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(uiPaths[name]||'')+'</svg>';
const icons={overview:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',bills:'<path d="M4 3h16v18l-4-2-4 2-4-2-4 2z"/><path d="M8 8h8M8 12h8M8 16h4"/>',savings:'<path d="M19 5c-1.5 0-2.8 1.4-3 2-1.2-.7-2.5-1-4-1-4.4 0-8 3-8 7v2H2v3h3l1 3h3v-3h6v3h3l1-4c1.5-1 2-2.5 2-4V8l-2-1z"/><path d="M9 10h4"/><path d="M16 12h.01"/>',settings:'<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.54V21a2 2 0 1 1-4 0v-.08A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15 1.7 1.7 0 0 0 3.06 14H3a2 2 0 1 1 0-4h.08A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.54V3a2 2 0 1 1 4 0v.08A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.54 1H21a2 2 0 1 1 0 4h-.08A1.7 1.7 0 0 0 19.4 15z"/>'};
Object.assign(uiPaths,{eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',eyeOff:'<path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.5 5.3A10 10 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-3 3.7M6.2 6.2A18 18 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5-1.3"/>'});

const spendingCategories=['Groceries','Eating out','Transport','Shopping','Entertainment','Health','Household','Other'];
const paidKey=(id,type)=>type+':'+id;
function isPaid(b,m=month){return (data.months[m]?.paidBills||[]).includes(paidKey(b.id,b.recurring?'recurring':'oneoff'))}
function togglePaid(id,type){if(!data.trackPayments||!['recurring','oneoff'].includes(type))return;const b=findBill(id,type);if(!b||b.kind)return;const k=paidKey(id,type),row=ensure(),old=row.paidBills||[];row.paidBills=old.includes(k)?old.filter(x=>x!==k):[...old,k];changed();document.querySelectorAll('[data-act="paid"]').forEach(el=>{if(el.dataset.id===id&&el.dataset.type===type)el.focus({preventScroll:true})})}
function paymentButton(b){if(!data.trackPayments||b.kind||reorder)return '';const paid=isPaid(b);return '<button type="button" class="paid-toggle '+(paid?'is-paid':'')+'" data-act="paid" data-id="'+esc(b.id)+'" data-type="'+(b.recurring?'recurring':'oneoff')+'" aria-pressed="'+paid+'" aria-label="'+(paid?'Mark unpaid: ':'Mark paid: ')+esc(b.name)+'"><span class="paid-box">'+(paid?uiIcon('check',16):'')+'</span></button>'}
function paymentSummary(list){if(!data.trackPayments||!list.length)return '';const paid=list.filter(b=>isPaid(b));return '<div class="payment-summary"><small>'+paid.length+' of '+list.length+' paid</small><small>'+figure(paid.reduce((a,b)=>a+b.amount,0))+' paid</small></div>'}
function billSection(title,total,list,empty,manage=false){return section(title,total,paymentSummary(list)+list.map(b=>billRow(b,manage)).join(''),empty)}
function privacyControl(){if(!data.privacyEnabled)return '';return '<div class="privacy-toolbar"><button class="secondary privacy-button" data-act="privacyvisibility" aria-pressed="'+privacyHidden+'">'+uiIcon(privacyHidden?'eyeOff':'eye',20)+' '+(privacyHidden?'Show amounts':'Hide amounts')+'</button></div>'}
function categoryEnabled(){return !!(data.trackSpending&&data.spendingCategories)}
function categoryName(b){return b.adjustment?'Balance adjustment':b.category||'Uncategorised'}
function categoryField(b){if(!categoryEnabled()||b?.adjustment)return '';const options=['',...spendingCategories];if(b?.category&&!options.includes(b.category))options.push(b.category);return '<label for="category">Category (optional)</label><select id="category" name="category">'+options.map(x=>'<option value="'+esc(x)+'" '+((b?.category||'')===x?'selected':'')+'>'+esc(x||'Uncategorised')+'</option>').join('')+'</select>'}
function categorySummary(list){if(!categoryEnabled()||!list.length)return '';const sums=new Map();for(const b of list){const name=categoryName(b);sums.set(name,(sums.get(name)||0)+b.amount)}return '<section class="panel"><div class="heading"><h2>Spending by category</h2></div>'+[...sums].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([name,total])=>'<div class="row"><span class="label">'+esc(name)+'</span><strong>'+figure(total)+'</strong></div>').join('')+'</section>'}
function featureSwitch(action,label,description,on){return '<button class="row setting" data-act="'+action+'" role="switch" aria-checked="'+!!on+'"><span class="label"><strong>'+label+'</strong><small>'+description+'</small></span><span class="toggle '+(on?'on':'')+'" aria-hidden="true"></span></button>'}
function validOptionalFeatures(d){if(!d||['privacyEnabled','trackPayments','spendingCategories'].some(k=>d[k]!=null&&typeof d[k]!=='boolean'))return false;return Object.values(d.months||{}).every(c=>c&&(!('paidBills'in c)||(Array.isArray(c.paidBills)&&c.paidBills.every(k=>typeof k==='string'&&/^(recurring|oneoff):/.test(k)&&validId(k.slice(k.indexOf(':')+1)))&&new Set(c.paidBills).size===c.paidBills.length))&&(!Array.isArray(c.spending)||c.spending.every(b=>b&&(b.category==null||(typeof b.category==='string'&&b.category.trim()&&b.category.length<=60)))))}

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
  return `<div class="monthpicker"><div class="year">${month.slice(0,4)}</div>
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
function billRow(b,manage=false){let group=b.kind|| (b.recurring?'recurring':'oneoff');return `<div class="billcard" data-row-id="${esc(b.id)}" data-group="${group}">${paymentButton(b)}<button class="row editrow" data-act="edit" data-id="${esc(b.id)}" data-type="${b.recurring?'recurring':'oneoff'}" ${manage&&reorder?'disabled':''}><span class="glyph">${uiIcon(b.recurring?'repeat':'receipt')}</span><span class="label">${esc(b.name)}${data.trackPayments&&!b.kind?`<small class="payment-status ${isPaid(b)?'is-paid':''}">${isPaid(b)?'Paid':'Awaiting payment'}</small>`:''}${b.kind?`<small>${b.recurring?'Recurring monthly':'One-off'}</small>`:''}${b.day?`<small>Due day ${b.day}${b.recurring?' of each month':''}</small>`:''}${b.recurring&&b.endMonth?`<small>Final payment: ${esc(monthName(b.endMonth))}</small>`:''}</span><strong class="amount">${figure(b.amount)}</strong>${manage&&reorder?'':`<span class="chev">${uiIcon("chevron",16)}</span>`}</button>${manage&&reorder?`<button class="grip" aria-label="Drag ${esc(b.name)} to reorder" data-grip="${esc(b.id)}" data-group="${group}">${uiIcon("grip")}</button><button class="move" data-act="move" data-id="${esc(b.id)}" data-group="${group}" data-dir="-1" aria-label="Move up">${uiIcon("up",16)}</button><button class="move" data-act="move" data-id="${esc(b.id)}" data-group="${group}" data-dir="1" aria-label="Move down">${uiIcon("down",16)}</button>`:''}</div>`}
function orderList(list,group){let ids=data.order?.[group==='recurring'?'recurring':month+':'+group]||[];return [...list].sort((a,b)=>{let i=ids.indexOf(a.id),j=ids.indexOf(b.id);return (i<0?Infinity:i)-(j<0?Infinity:j)||0})}
function groupList(g){return g==='recurring'?recurring():g==='oneoff'?ordinaryOneoffs():allocations(g)}
function setOrder(g, ids, redraw = true) {
  (data.order ??= {})[g === 'recurring' ? 'recurring' : month+':'+g] = ids;
  save();
  if (redraw) render();
}
function reorderControl(){return `<div class="reorderbar"><span class="note">${reorder?'Drag the grip or use arrows to move items.':'Tap a card to edit or delete.'}</span><button class="secondary" data-act="reorder">${reorder?'Done':'Reorder'}</button></div>`}
function section(title,total,rows,empty){return `<section class="panel"><div class="heading"><h2>${title}</h2><strong>${figure(total)}</strong></div>${rows||`<div class="empty">${empty}</div>`}</section>`}
function overview(){let c=current(),t=totals();return monthbar()+`<section class="panel summary"><small>Remaining balance</small><div class="balance ${t.left<0?'negative':''}">${figure(t.left)}</div><div class="totals"><div><small>Total income</small><strong>${figure(t.i)}</strong></div><div><small>Total bills</small><strong>${figure(t.r+t.o)}</strong></div><div><small>Savings</small><strong>${figure(t.s)}</strong></div><div><small>Investments</small><strong>${figure(t.v)}</strong></div></div></section>`+section('Income',t.i,[['salary','Salary','banknote'],['rollover',autoFor(month)?'Rollover income · Auto':'Rollover income','repeat'],['extra','Extra income','plus']].map(([k,l,g])=>`<button class="row editrow" data-act="income" data-key="${k}"><span class="glyph">${uiIcon(g)}</span><span class="label">${l}</span><strong class="amount">${figure(k==='rollover'?rolloverValue(month):c[k])}</strong><span class="chev">${uiIcon("chevron",16)}</span></button>`).join(''),'')+billSection('Recurring bills',t.r,recurring(),'No recurring bills yet.')+billSection('One-off bills',t.o,ordinaryOneoffs(),'No one-off bills this month.')+section('Savings & investments',t.s+t.v,[...allocations('savings'),...allocations('investments')].map(b=>billRow(b)).join(''),'No allocations this month.')+spendingPanel()+`<button class="primary wide" data-act="add">${uiIcon("plus",16)} Add bill</button>`}
function spendingPanel(){const total=spendTotal(month);if(!data.trackSpending)return total?section('Recorded spending',total,'<p class="note">Previously recorded spending is included in your remaining balance. Enable everyday spending in Settings to edit it.</p>',''):'';const list=current().spending||[];return section('Everyday spending',total,list.map(b=>`<button class="row editrow" data-act="spend" data-id="${esc(b.id)}"><span class="glyph">${uiIcon("shopping")}</span><span class="label">${esc(b.name)}<small>${esc(b.date)}${categoryEnabled()?' · '+esc(categoryName(b)):''}</small></span><strong>${figure(b.amount)}</strong><span class="chev">${uiIcon("chevron",16)}</span></button>`).join(''),'No spending recorded.')+categorySummary(list)+`<div class="spend-actions"><button class="secondary" data-act="spend">${uiIcon("plus",16)} Add spending</button><button class="secondary" data-act="reconcile">Reconcile balance</button></div>`}
function signedCents(v){const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||Math.abs(n)>9999999900)throw Error('Enter a valid amount.');return n}
function signedInput(n){return amountInput(n).replace('min="0"','min="-99999999"')}
function spend(id){const b=(current().spending||[]).find(x=>x.id===id);const today=key(new Date())===month?new Date().getDate():1;dialog(`<h2>${b?'Edit':'Add'} spending</h2><label for="name">Description</label><input id="name" name="name" maxlength="100" required value="${esc(b?.name||'')}">${b?.adjustment?signedInput(b.amount):amountInput(b?.amount)}${categoryField(b)}<label for="date">Date</label><input id="date" name="date" type="date" required min="${month}-01" max="${month}-${new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()}" value="${b?.date||month+'-'+String(today).padStart(2,'0')}">${b?'<button type="button" class="danger wide" id="deleteSpend">Delete spending</button>':''}`,f=>{const name=f.name.trim();if(!name||!validSpendDate(f.date,month))throw Error('Enter a description and date in this month.');const amount=b?.adjustment?signedCents(f.amount):cents(f.amount);if(!amount)throw Error('Enter a non-zero amount.');if(categoryEnabled()&&f.category&&!spendingCategories.includes(f.category)&&f.category!==b?.category)throw Error('Choose a valid category.');const list=ensure().spending??=[];const entry={id:b?.id||uid(),name,amount,date:f.date,...(b?.adjustment?{adjustment:true}:{}),...(!b?.adjustment&&(categoryEnabled()?f.category:b?.category)?{category:categoryEnabled()?f.category:b.category}:{})};if(b)list[list.findIndex(x=>x.id===id)]=entry;else list.push(entry);changed()});if(b)$('#deleteSpend').onclick=()=>{if(!confirm('Delete this spending entry?'))return;const snapshot=JSON.parse(JSON.stringify(data));ensure().spending=ensure().spending.filter(x=>x.id!==id);modal.close();changed();const revision=saveRevision;toast('Spending deleted',()=>{if(saveRevision!==revision){toast('Cannot undo after further changes.');return}data=snapshot;changed()})}}
function reconcile(){dialog(`<h2>Reconcile balance</h2><p class="note">Enter your actual remaining spending money after allowing for all budgeted bills and allocations. This records the difference as a spending adjustment, not a bank balance.</p>${signedInput(totals().left)}`,f=>{const diff=totals().left-signedCents(f.amount);if(Math.abs(diff)>9999999900)throw Error('Adjustment too large.');if(diff){const day=key(new Date())===month?new Date().getDate():1;(ensure().spending??=[]).push({id:uid(),name:'Balance adjustment',amount:diff,date:month+'-'+String(day).padStart(2,'0'),adjustment:true});changed()}})}
function monthlySummary(title, first, second) {
  return `<section class="panel summary">
    <small>${title}</small><div class="balance">${figure(first.amount + second.amount)}</div>
    <div class="totals">
      <div><small>${first.label}</small><strong>${figure(first.amount)}</strong></div>
      <div><small>${second.label}</small><strong>${figure(second.amount)}</strong></div>
    </div>
  </section>`;
}

function listSelector(action, selected, options) {
  return `<div class="seg">${Object.entries(options).map(([value, label]) =>
    `<button data-act="${action}" data-value="${value}" class="${selected === value ? 'active' : ''}"
      aria-pressed="${selected === value}">${label}</button>`
  ).join('')}</div>`;
}

function bills() {
  const t = totals();
  const labels = {recurring: 'Recurring', oneoff: 'One-off'};
  const list = groupList(billTab);
  return monthbar() + monthlySummary('Total monthly bills',
    {label: 'Recurring bills', amount: t.r}, {label: 'One-off bills', amount: t.o}) +
    listSelector('billtab', billTab, labels) + reorderControl() +
    billSection(`${labels[billTab]} bills`, billTab === 'recurring' ? t.r : t.o,
      list, 'No bills to show.',true) +
    `<button class="primary wide" data-act="add">＋ Add new bill</button>
    <p class="note">Recurring changes can apply to this month only or this month and future months. Earlier months stay unchanged.</p>`;
}

function savings() {
  const t = totals();
  const labels = {savings: 'Savings', investments: 'Investments'};
  const label = labels[savingsTab];
  const isSavings = savingsTab === 'savings';
  return monthbar() + monthlySummary('Total allocated this month',
    {label: labels.savings, amount: t.s}, {label: labels.investments, amount: t.v}) +
    listSelector('savingstab', savingsTab, labels) + reorderControl() +
    section(label, isSavings ? t.s : t.v, allocations(savingsTab).map(b => billRow(b, true)).join(''),
      isSavings ? 'No savings allocations this month.' : 'No investment allocations this month.') +
    `<button class="primary wide" data-act="addallocation" data-kind="${savingsTab}">＋ Add ${isSavings ? 'savings' : 'investment'}</button>
    <p class="note">Allocations reduce your remaining budget. They are not account balances or investment valuations.</p>`;
}
function backupHealth(now=Date.now(),last=data.lastBackup){
  const days=last?Math.max(0,Math.floor((now-Date.parse(last))/86400000)):null;
  return {days,level:days===null||days>30?'overdue':days>14?'recommended':'recent',label:days===null?'Backup needed':days>30?'Backup overdue':days>14?'Backup recommended':'Recent backup'};
}
function backupHealthCard(){const h=backupHealth();return '<div class="row backup-health '+h.level+'"><span class="glyph">♧</span><span class="label"><strong>'+h.label+'</strong><small>'+(h.days===null?'No backup prepared':h.days===0?'Last backup prepared today':'Last backup prepared '+h.days+' day'+(h.days===1?'':'s')+' ago')+'</small></span></div>'}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme(){return data.theme==='system'?(systemTheme.matches?'dark':'light'):data.theme==='light'?'light':'dark'}
systemTheme.addEventListener?.('change',()=>{if(ready&&data.theme==='system'){applyAppearance()}});
function applyAppearance(){const t=effectiveTheme();document.documentElement.dataset.theme=t;document.querySelector('meta[name=theme-color]').content=t==='light'?'#F5F5F5':'#090909'}
function settings(){return `<section class="panel"><div class="row"><span class="glyph">${uiIcon("check")}</span><div class="label"><strong>Local storage</strong><small>Private data stored on this device</small></div><span id="saveStatus" class="status" role="status"></span></div></section><div class="sectionlabel">DATA & BACKUP</div><section class="panel">${backupHealthCard()}<button class="row setting" data-act="backup"><span class="glyph">${uiIcon("download")}</span><span class="label"><strong>Back up to Files</strong><small>Save your complete budget to iCloud Drive</small></span>›</button><button class="row setting" data-act="restore"><span class="glyph">${uiIcon("upload")}</span><span class="label"><strong>Restore from backup</strong><small>Import a previously exported JSON file</small></span>›</button><div class="row"><span class="label muted">Last backup prepared</span><small>${data.lastBackup?esc(new Date(data.lastBackup).toLocaleDateString('en-GB')):'Never'}</small></div></section><p class="note">Your iPhone may clear website data in some circumstances. Keep a separate backup in Files. ${!data.lastBackup||Date.now()-Date.parse(data.lastBackup)>30*86400000?'A backup is recommended now.':''}</p><div class="sectionlabel">BUDGET PREFERENCES</div><section class="panel"><button class="row setting" data-act="autorollover" role="switch" aria-checked="${!!data.autoRolloverFrom}"><span class="label"><strong>Automatic rollover</strong><small>Carry remaining balance into the next month</small></span><span class="toggle ${data.autoRolloverFrom?'on':''}" aria-hidden="true"></span></button><button class="row setting" data-act="trackspending" role="switch" aria-checked="${!!data.trackSpending}"><span class="label"><strong>Everyday spending</strong><small>Record purchases and reconcile your balance</small></span><span class="toggle ${data.trackSpending?'on':''}" aria-hidden="true"></span></button>${featureSwitch("paymentfeature","Bill payment tracking","Mark bills paid for each month",data.trackPayments)}${featureSwitch("privacyfeature","Privacy mode","Hide monetary values using a quick visibility control",data.privacyEnabled)}${data.trackSpending?featureSwitch("categoryfeature","Spending categories","Group everyday spending by category",data.spendingCategories):''}</section><div class="sectionlabel">ABOUT</div><section class="panel"><div class="row"><span>Appearance</span><div class="themebuttons"><button data-act="theme" data-value="dark" class="${!data.theme||data.theme==='dark'?'selected':''}">Dark</button><button data-act="theme" data-value="light" class="${data.theme==='light'?'selected':''}">Light</button><button data-act="theme" data-value="system" class="${data.theme==='system'?'selected':''}">System</button></div></div><div class="row"><span>Version</span><small>${APP_VERSION}</small></div><button class="row setting" data-act="update"><span class="label">${pendingUpdate?'Update available':'Check for updates'}</span>›</button><button class="row setting" data-act="releasehistory"><span class="label">Release notes</span>›</button></section><p class="note">No account, cloud database or bank connection. To install on iPhone, open the hosted app in Safari, tap Share, then Add to Home Screen.</p><footer class="gmg-footer"><span>Developed by</span><img src="gmg-settings-logo.webp" width="128" height="128" alt="GMG Solutions"></footer>`}
function monthContent() {
  return tab === 'overview' ? overview() : tab === 'bills' ? bills() : savings();
}

function render() {
  if (!ready) return;
  endSwipe();
  app.getAnimations().forEach(animation => animation.cancel());
  applyAppearance();
  app.innerHTML = tab === 'settings' ? settings() : privacyControl()+`<div class="month-page">${monthContent()}</div>`;
  $('#nav').innerHTML = Object.entries(icons).map(([k,v]) => `<button class="${tab===k?'active':''}" data-act="tab" data-value="${k}" ${tab===k?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${v}</svg>${k[0].toUpperCase()+k.slice(1)}${k==='settings'&&backupHealth().level==='overdue'?'<span class="backup-dot" aria-label="Backup needed"></span>':''}</button>`).join('');
  paintUpdate();
  app.setAttribute('aria-label', tab[0].toUpperCase() + tab.slice(1));
  updateStatus();
  app.querySelectorAll('[data-grip]').forEach(grip => grip.addEventListener('pointerdown', beginCardDrag));
}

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
function editBill(id,type,kind){let b=id?findBill(id,type):null;if(id&&!b)return;kind=b?.kind||kind||'';let noun=kind?'allocation':'bill';let isRec=b?b.recurring:kind?false:tab!=='bills'||billTab==='recurring';dialog(`<h2>${b?'Edit':'Add'} ${noun}</h2><p class="note">${monthName(month)}</p><label for="name"> ${kind?"Allocation name":"Bill name"}</label><input id="name" name="name" maxlength="100" required value="${esc(b?.name||'')}">${kind&&!b?'<div id="allocationSuggestions" class="suggestions" hidden></div>':''}${amountInput(b?.amount)}${kind?'':`<label for="day">Due day (optional)</label><input id="day" name="day" type="number" inputmode="numeric" min="1" max="31" value="${b?.day||''}">`}${b?`<p class="note">${isRec?'Recurring':'One-off'} ${noun}</p>`:`<label for="type">${kind?"Frequency":"Bill type"}</label><select id="type" name="type"><option value="recurring" ${isRec?'selected':''}>Recurring monthly</option><option value="oneoff" ${!isRec?'selected':''}>One-off</option></select>`}${b&&isRec?'<label for="scope">Apply changes to</label><select id="scope" name="scope"><option value="future">This month and future months</option><option value="single">This month only</option></select>':''}${endDateField(b,kind)}${b?`<button type="button" class="danger wide" id="deleteInModal">Delete ${noun}</button>`:''}`,f=>{let name=f.name.trim();if(!name)throw Error('Enter a bill name.');let val={name,amount:cents(f.amount),day:f.day?Number(f.day):null,...(kind?{kind}:{})};if(!kind&&f.endMonth){if(!validMonth(f.endMonth)||f.endMonth<month)throw Error('Choose a final payment month on or after this month.');val.endMonth=f.endMonth}else if(!kind&&isRec&&f.scope==='single'&&b?.endMonth)val.endMonth=b.endMonth;rememberAllocation(kind,name);if(b){if(isRec){if(f.scope==='single')ensure().overrides[id]=val;else {let s=data.series.find(s=>s.id===id);s.versions=s.versions.filter(v=>v.from<month);s.versions.push({...val,from:month});delete ensure().overrides[id]}}else Object.assign(ensure().oneoffs.find(x=>x.id===id),val)}else if(f.type==='recurring')data.series.push({id:uid(),versions:[{...val,from:month}]});else ensure().oneoffs.push({...val,id:uid()});changed()});if(kind&&!b)bindAllocationNames(kind);bindEndDate(isRec);if(b)$('#deleteInModal').onclick=()=>{deleteBill(id,type)}}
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
function validate(d){if(!validOptionalFeatures(d))return false;if((d?.autoRolloverFrom!=null&&!validMonth(d.autoRolloverFrom))||(d?.trackSpending!=null&&typeof d.trackSpending!=='boolean')||!object(d)||(d.allocationNames!=null&&(!object(d.allocationNames)||!Object.entries(d.allocationNames).every(([k,v])=>['savings','investments'].includes(k)&&Array.isArray(v)&&v.length<=200&&v.every(n=>typeof n==='string'&&n.trim()&&n.length<=100))))||(d.theme!=null&&!['dark','light','system'].includes(d.theme))||(d.order!=null&&(!object(d.order)||!Object.values(d.order).every(v=>Array.isArray(v)&&v.every(validId))))||d.version!==1||!object(d.months)||!Array.isArray(d.series))return false;let ids=new Set();for(let s of d.series){if(!object(s)||!validId(s.id)||ids.has(s.id)||!Array.isArray(s.versions)||!s.versions.length)return false;ids.add(s.id);if(!s.versions.every(v=>object(v)&&validMonth(v.from)&&(v.deleted===true||validBill(v))))return false}for(let [m,c] of Object.entries(d.months)){if(!validMonth(m)||!object(c)||!['salary','extra'].every(k=>validAmount(c[k]))||!validSigned(c.rollover)||(c.rolloverOverride!=null&&typeof c.rolloverOverride!=='boolean')||(c.spending!=null&&(!Array.isArray(c.spending)||!c.spending.every(b=>object(b)&&validId(b.id)&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=100&&validSpendDate(b.date,m)&& (b.adjustment===true?validSigned(b.amount):validAmount(b.amount)))||new Set(c.spending.map(b=>b.id)).size!==c.spending.length))||!Array.isArray(c.oneoffs)||!c.oneoffs.every(b=>validBill(b)&&validId(b.id))||!object(c.overrides))return false;for(let [id,b] of Object.entries(c.overrides))if(!ids.has(id)||!object(b)||!(b.deleted===true||validBill(b)))return false}return d.lastBackup==null||typeof d.lastBackup==='string'&&Number.isFinite(Date.parse(d.lastBackup))}
$('#restore').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>20*1024*1024)throw Error();let d=JSON.parse(await f.text());if(!validate(d))throw Error();if(!confirm('Replace all current budget data with this backup?'))return;data=d;privacyHidden=true;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());save();render();toast('Backup restored.')}catch{toast('Invalid or unsupported backup. Your data was not changed.')}};
document.addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(!b||!ready)return;let a=b.dataset;if(data.privacyEnabled&&privacyHidden&&['income','spend','reconcile','add','addallocation','edit','delete'].includes(a.act)){toast('Show amounts first to edit your budget.');return}switch(a.act){case'tab':if(tab===a.value)break;reorder=false;tab=a.value;render();window.scrollTo(0,0);enter(app);enter($('#nav .active svg'),0,3);break;case'month':selectMonth(a.month);break;case'billtab':case'savingstab':if(a.act==='billtab')billTab=a.value;else savingsTab=a.value;reorder=false;render();app.querySelector(`.seg [data-value="${a.value}"]`).focus({preventScroll:true});enter($('.seg ~ .panel'));break;case'income':income(a.key);break;case'spend':if(data.trackSpending)spend(a.id);break;case'reconcile':if(data.trackSpending)reconcile();break;case'paid':togglePaid(a.id,a.type);break;case'paymentfeature':data.trackPayments=!data.trackPayments;changed();break;case'privacyfeature':data.privacyEnabled=!data.privacyEnabled;privacyHidden=true;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());save();render();break;case'privacyvisibility':if(data.privacyEnabled){privacyHidden=!privacyHidden;document.querySelectorAll('.deleted-row,.drag-preview,.month-preview').forEach(x=>x.remove());render();$('.privacy-button')?.focus({preventScroll:true})}break;case'categoryfeature':if(data.trackSpending){data.spendingCategories=!data.spendingCategories;changed()}break;case'trackspending':data.trackSpending=!data.trackSpending;changed();break;case'autorollover':if(data.autoRolloverFrom){if(!confirm('Turn off automatic rollover? Existing calculated rollover amounts through the current month will be kept as manual values. Future months return to manual rollover.'))break;const now=key(new Date());const values=[];for(let k=shift(data.autoRolloverFrom,1);k<=now;k=shift(k,1))if(autoFor(k))values.push([k,rolloverValue(k)]);for(const [k,n] of values){const c=data.months[k]??={salary:0,rollover:0,extra:0,oneoffs:[],overrides:{}};c.rollover=n;c.rolloverOverride=true}delete data.autoRolloverFrom}else{if(!confirm('Start automatic rollover from the current month into next month? Existing manual rollover amounts are preserved.'))break;data.autoRolloverFrom=key(new Date())}changed();break;case'add':editBill();break;case'addallocation':editBill(null,null,a.kind);break;case'edit':editBill(a.id,a.type);break;case'delete':deleteBill(a.id,a.type);break;case'reorder':reorder=!reorder;render();break;case'theme':if(data.theme===a.value)break;data.theme=a.value;changed();enter($('.themebuttons .selected'),0,2);break;case'move':{let ids=groupList(a.group).map(x=>x.id),i=ids.indexOf(a.id),j=i+Number(a.dir);if(i>=0&&j>=0&&j<ids.length){[ids[i],ids[j]]=[ids[j],ids[i]];setOrder(a.group,ids)}break}case'update':checkUpdate(true);break;case'releasehistory':showHistory();break;case'backup':backup();break;case'restore':$('#restore').click();break}});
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
  if (event.touches.length !== 1 || reorder || modal.open || tab === 'settings') return;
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
  if (!event.cancelable || event.touches.length !== 1 || reorder || modal.open) {
    endSwipe();
    return;
  }
  const touch = event.touches[0];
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
  const row = grip.closest('.billcard');
  const parent = row.parentElement;
  const group = row.dataset.group;
  const original = [...parent.children].filter(card => card.dataset.group === group);
  const originalNext = row.nextElementSibling;
  const bounds = row.getBoundingClientRect();
  const preview = row.cloneNode(true);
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
    const rows = [...parent.children].filter(card => card.dataset.group === group);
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
      const ids = [...parent.children].filter(card => card.dataset.group === group).map(card => card.dataset.rowId);
      if (ids.some((id, i) => id !== original[i].dataset.rowId)) {
        setOrder(group, ids, false);
      }
    } else {
      parent.insertBefore(row, originalNext);
    }
    const from = preview.getBoundingClientRect();
    preview.remove();
    row.classList.remove('drag-placeholder');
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

const BUILTIN_RELEASES=[{"version":"1.9.1","notes":["Fixed bill and allocation rows displaying raw code instead of the chevron icon.","Restored normal row spacing. No changes to financial calculations or saved data."]},{"version":"1.9","notes":["Update notifications have more clearance from the iPhone status bar.","Optional privacy mode hides monetary values with a quick visibility control.","Optional monthly bill payment tracking, without changing budget calculations.","Optional everyday spending categories and monthly category totals."]},{"version":"1.8.1","notes":["Manrope is now bundled locally for consistent typography, including offline use.","Refined rounded outline icons across the budget and Settings screens.","Improved visual motion and reduced-motion support.","No changes to financial calculations or stored budget data."]},{"version":"1.8","notes":["In-app update availability notifications and Settings indicator.","Choose when to install an update, with an optional backup reminder.","Release notes and installation confirmation."]},{"version":"1.7","notes":["GMG Solutions house style and company logo in Settings."]},{"version":"1.6","notes":["Optional automatic rollover and everyday spending.","Balance reconciliation and removable recurring bill end dates."]},{"version":"1.5.2","notes":["Sharper vector-based app icon."]}];
const updateDialog=$('#updateDialog');
function updateModal(html){if(modal.open||updating)return false;updateDialog.innerHTML=html; if(!updateDialog.open)updateDialog.showModal();return true}
function noteList(releases){return releases.map(r=>'<h3>Version '+esc(r.version)+'</h3><ul>'+r.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>').join('')}
function showHistory(){updateModal('<h2>Release notes</h2>'+noteList(BUILTIN_RELEASES)+'<button class="primary wide" data-up="close">Done</button>')}
function paintUpdate(){const banner=$('#updateBanner');if(!banner)return;const visible=!!pendingUpdate&&pendingUpdate!==dismissedWorker&&!updating&&!modal.open;banner.hidden=!visible;banner.innerHTML=visible?'<div><strong>Update available</strong><small>A new BudgetBuddy version is ready.</small></div><button class="secondary" data-up="later">Later</button><button class="primary" data-up="details">View</button>':'';const settingsButton=$('#nav [data-value="settings"]');if(settingsButton){settingsButton.querySelector('.update-dot')?.remove();if(pendingUpdate){const dot=document.createElement('span');dot.className='update-dot';dot.setAttribute('aria-label','Update available');settingsButton.append(dot)}}}
async function getPendingNotes(worker){return new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(null)},2000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();const d=e.data;resolve(d&&typeof d.version==='string'&&Array.isArray(d.releases)&&d.releases.every(r=>typeof r.version==='string'&&Array.isArray(r.notes)&&r.notes.every(n=>typeof n==='string'))?d:null)};try{worker.postMessage({type:'RELEASE_INFO'},[channel.port2])}catch{clearTimeout(timer);channel.port1.close();resolve(null)}})}
async function showUpdate(){const worker=pendingUpdate;if(!worker||modal.open||updating)return;const info=await getPendingNotes(worker);if(worker!==pendingUpdate||modal.open||updating)return;const notes=info?info.releases.filter(r=>r.version===info.version):[];updateModal('<h2>Update available</h2><p class="note">'+(info?'BudgetBuddy '+esc(info.version):'A new version is ready.')+'</p>'+(notes.length?noteList(notes):'<p>Release notes are unavailable for this update.</p>')+'<button class="primary wide" data-up="warning">Update now</button><button class="secondary wide" data-up="later">Later</button>')}
function showWarning(){warningWorker=pendingUpdate;updateModal('<h2>Before you update</h2><p>We recommend backing up your budget to Files before installing this update.</p><button class="primary wide" data-up="backup">Back up first</button><button class="secondary wide" data-up="install">Continue without backup</button><button class="secondary wide" data-up="close">Cancel</button>')}
async function installUpdate(){if(!pendingUpdate||updating||modal.open)return;if(warningWorker!==pendingUpdate){updateDialog.close();toast('The available update changed. Review it again.');return}const worker=pendingUpdate;updating=true;await queue;if(!saved||modal.open||worker!==registration?.waiting){updating=false;toast('Update not installed. Finish editing or resolve the saving problem first.');return}approvedWorker=worker;updateDialog.close();paintUpdate();try{sessionStorage.setItem('bb-update-from',APP_VERSION)}catch{};worker.postMessage('ACTIVATE');clearTimeout(updateTimer);updateTimer=setTimeout(()=>{updating=false;approvedWorker=null;paintUpdate();toast('Update is still pending. Check for updates again.')},15000)}
document.addEventListener('click',e=>{const a=e.target.closest('[data-up]')?.dataset.up;if(!a||!ready)return;switch(a){case'later':dismissedWorker=pendingUpdate;updateDialog.close();paintUpdate();break;case'close':updateDialog.close();break;case'details':showUpdate();break;case'warning':showWarning();break;case'backup':updateDialog.close();backup(()=>{if(pendingUpdate&&warningWorker===pendingUpdate&&!modal.open)updateModal('<h2>Backup prepared</h2><p>Check that your backup is saved in Files. Install the update when ready.</p><button class="primary wide" data-up="install">Install update</button><button class="secondary wide" data-up="close">Later</button>')});break;case'install':installUpdate();break}});
modal.addEventListener('close',paintUpdate);
function detectWaiting(){const worker=registration?.waiting;if(worker&&navigator.serviceWorker.controller){pendingUpdate=worker;paintUpdate()}else if(!worker){pendingUpdate=null;paintUpdate()}}
async function setupUpdates(){try{let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',async()=>{if(!had){had=true;return}clearTimeout(updateTimer);if(!approvedWorker){pendingUpdate=null;paintUpdate();toast('A new version is ready. Reopen BudgetBuddy after saving your work.');return}await queue;if(!saved||modal.open){updating=false;toast('Update installed. Finish editing and reopen BudgetBuddy.');return}location.reload()});registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed')detectWaiting()})}registration.addEventListener('updatefound',()=>watch(registration.installing));watch(registration.installing);detectWaiting();await checkUpdate(false);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdate(false)});try{const from=sessionStorage.getItem('bb-update-from');if(from&&from!==APP_VERSION){sessionStorage.removeItem('bb-update-from');toast('BudgetBuddy '+APP_VERSION+' installed successfully.')}}catch{}}catch(e){console.warn(e)}}
async function checkUpdate(manual){if(checkingUpdate)return;checkingUpdate=true;try{if(!registration)throw Error();await registration.update();detectWaiting();if(manual){if(pendingUpdate)await showUpdate();else toast(registration.installing?'Checking for update…':'Checked for updates. You are up to date.')}}catch(e){if(manual)toast('Could not check for updates. Connect to the internet and try again.')}finally{checkingUpdate=false}}
