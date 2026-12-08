'use strict';
async function testUpdate(source){
 const checks=[];function ok(n,v){if(!v)throw Error('FAIL '+n);checks.push(n)}
 const start=source.indexOf('function compareRelease('),end=source.indexOf('function showWarning()',start),detectStart=source.indexOf('async function detectWaiting()'),detectEnd=source.indexOf('async function setupUpdates()',detectStart);
 const funcs=source.slice(start,end)+source.slice(detectStart,detectEnd);
 let rendered=0,opened=0;const reg={waiting:null},nav={serviceWorker:{controller:{}}},modal={open:false};
 const worker=(version)=>({info:version===null?null:{version,releases:[]}}),defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
 const api=new Function('registration','navigator','modal','paintUpdate','getPendingNotes','updateModal','esc','noteList',"let APP_VERSION='2.0.2',pendingUpdate=null,pendingInfo=null,waitingCheck=0,updating=false;"+funcs+";return {compareRelease,newerRelease,detectWaiting,showUpdate,state:()=>({pendingUpdate,pendingInfo})}")(reg,nav,modal,()=>rendered++,w=>w.promise||Promise.resolve(w.info),()=>opened++,x=>x,()=> '');
 for(const [a,b,v] of [['2.0.2','2.0.2',0],['2.0.2','2.0.1',1],['2.0.1','2.0.2',-1],['2.0.10','2.0.2',1],['2.10.0','2.9.9',1],['3.0.0','2.99.99',1],['2.0','2.0.0',0],['1.9','2.0.2',-1],['bad','2.0.2',null],['2.0.3-beta','2.0.2',null],['999999999999999999999.0','2.0.2',null]])ok('Compare '+a+' / '+b,api.compareRelease(a,b)===v);
 for(const [version,status] of [['2.0.2','current'],['2.0.1','current'],['1.9','current'],[null,'unverified'],['invalid','unverified'],['2.0.3','newer'],['2.0.10','newer']]){reg.waiting=worker(version);ok('Status '+version,await api.detectWaiting()===status);ok('Pending '+version,!!api.state().pendingUpdate===(status==='newer'));const before=opened;await api.showUpdate();ok('Dialog '+version,opened-before===(status==='newer'?1:0))}
 reg.waiting=null;await api.detectWaiting();ok('No worker clears pending and indicator',api.state().pendingUpdate===null&&api.state().pendingInfo===null);
 const slow=defer();reg.waiting={promise:slow.promise};const earlier=api.detectWaiting();reg.waiting=worker('2.0.2');await api.detectWaiting();slow.resolve({version:'3.0.0',releases:[]});ok('Stale asynchronous result ignored',await earlier==='superseded'&&!api.state().pendingUpdate);
 const slow2=defer();reg.waiting={promise:slow2.promise};const earlier2=api.detectWaiting();reg.waiting=null;await api.detectWaiting();slow2.resolve({version:'3.0.0',releases:[]});ok('Disappeared worker cannot resurrect banner',await earlier2==='superseded'&&!api.state().pendingUpdate);
 reg.waiting=worker('2.0.3');await api.detectWaiting();nav.serviceWorker.controller=null;await api.detectWaiting();ok('Uncontrolled first install does not advertise update',!api.state().pendingUpdate);
 ok('UI refreshed after clearing pending state',rendered>0);ok('Activation requires a verified newer release',source.includes('!newerRelease(info)||info.version!==pendingInfo?.version'));ok('Same-version activation does not show success toast',source.includes('compareRelease(APP_VERSION,from)===1'));return checks
}
module.exports=testUpdate;
if(require.main===module)testUpdate(require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8')).then(c=>{for(const n of c)console.log('PASS '+n);console.log(c.length+' update checks passed')}).catch(e=>{console.error(e);process.exitCode=1});
