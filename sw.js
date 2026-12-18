const CACHE='budgetbuddy-v2.1.2';const RELEASE_INFO={"version":"2.1.2","releases":[{"version":"2.1.2","notes":["Improved month swiping on touchscreens to prevent the page shifting or scaling during horizontal gestures. Vertical scrolling and intentional pinch zoom remain available.","Improved offline cache recovery when app files are missing. Only verified files from the installed release are restored; saved budgets are not cleared.","No changes to budget calculations, database or backup format."]},{"version":"2.1.1","notes":["Adaptive dashboard for larger unfolded and tablet-size displays, with a two-column overview when enough screen space is available.","Existing compact iPhone layouts, Settings and editing forms retain their original styling. Section reordering stays single-column.","No changes to financial calculations, weekly planning, storage or user data."]},{"version":"2.1.0","notes":["Choose Monthly or Weekly pay frequency in Settings. Weekly mode adds a weekday payday, automatic four- or five-payday months, expected wages and individual receipt confirmations.","Weekly Overview shows projected monthly balance and a conservative spending allowance from confirmed income, opening funds and dated commitments, including early next-month bills. Missing dates prevent an allowance from being shown.","Bills and allocations need dates in weekly mode, with date-completeness notices and direct edit links. Monthly mode remains unchanged.","Monthly salary records, bill history and stored data are preserved; weekly plans are stored separately."]},{"version":"2.0.3","notes":["Settings now uses the exact original GMG_Logo_Master.png from GMG Brand Kit v1.0, preserving its aspect ratio, wordmark and original dark background.","Aligned typography weights, icon sizing and shared design tokens with the approved GMG standards. The existing neutral provisional light appearance is unchanged.","The original logo is bundled for offline use. No changes to budgeting features, calculations, update logic or saved data.","Settings release notes now show only the installed version, rather than the full release history."]},{"version":"2.0.2","notes":["Update notifications and the Settings indicator now appear only for a verified newer version.","Duplicate, older and unverified service worker versions no longer offer an update. Version checks are repeated before installation.","No changes to financial calculations, storage or the budgeting interface."]},{"version":"2.0.1","notes":["Removed duplicate Add bill buttons from Overview and Bills. Use Add recurring bill or Add one-off bill inside the Bills page sections.","Bill forms now use the type selected by the section button, without a redundant Bill type selector. Savings and investment frequency selection is unchanged.","Added a subtle bottom fade behind the floating navigation, with clear scrolling space and an opaque fallback for reduced transparency. The top status bar stays unchanged.","No changes to financial calculations or saved budget records."]},{"version":"2.0.0","notes":["Redesigned navigation: Settings moves to a top-right cog; optional Spending tab appears only with Everyday Spending enabled.","Overview keeps the main balance fixed and shows a compact spending shortcut; financial sections can expand, collapse and be reordered.","Bills and Savings & Investments now use the same expandable cards, with individual and section reordering.","Spending has a dedicated page, automatic categorisation support, custom categories, blue category bars, percentage breakdowns and filterable transactions. Reconciliation adjustments are separate from purchase statistics.","Settings has a dedicated screen with budget preferences, appearance and layout, backups and release information.","Refined GMG typography, controls, safe-area layout, motion and privacy controls.","Existing financial calculations, local database and backup format are retained. Back up to Files before upgrading."]},{"version":"1.9.1","notes":["Fixed bill and allocation rows displaying raw code instead of the chevron icon.","Restored normal row spacing. No changes to financial calculations or saved data."]},{"version":"1.9","notes":["Update notifications have more clearance from the iPhone status bar.","Optional privacy mode hides monetary values with a quick visibility control.","Optional monthly bill payment tracking, without changing budget calculations.","Optional everyday spending categories and monthly category totals."]},{"version":"1.8.1","notes":["Manrope is now bundled locally for consistent typography, including offline use.","Refined rounded outline icons across the budget and Settings screens.","Improved visual motion and reduced-motion support.","No changes to financial calculations or stored budget data."]},{"version":"1.8","notes":["In-app update availability notifications and Settings indicator.","Choose when to install an update, with an optional backup reminder.","Release notes and installation confirmation."]},{"version":"1.7","notes":["GMG Solutions house style and company logo in Settings."]},{"version":"1.6","notes":["Optional automatic rollover and everyday spending.","Balance reconciliation and removable recurring bill end dates."]},{"version":"1.5.2","notes":["Sharper vector-based app icon."]}]};
const FILES=['./','./index.html','./style.css?v=2.1.2','./app.js?v=2.1.2','./manifest.webmanifest','./release-notes.json','./manrope-variable.ttf','./GMG_Logo_Master.png','./wallet-v152-dark-180.png','./wallet-v152-dark-192.png','./wallet-v152-dark-512.png','./wallet-v152-light-192.png','./wallet-v152-light-512.png'];
const FILE_HASHES={"./":"78780c214d2e7abd6e4c1ed8a38f89d52d9ca5323d8560784d95639d6dbeae13","./index.html":"78780c214d2e7abd6e4c1ed8a38f89d52d9ca5323d8560784d95639d6dbeae13","./style.css?v=2.1.2":"f8aa7725dee4b927b3005e8926aee8e65a32fa502349e801245d204a08d00a1e","./app.js?v=2.1.2":"3b201e65a54401e3829dc5a896a7f043a768151b9c0482a01205218e8a0774bd","./manifest.webmanifest":"542ba2171aa7536d7dd032453f5b84596bbe56bf1e4bab84adbd3efc4b423715","./release-notes.json":"ddc518de24239ced145877c415eb1f06cf5504f3874292dfddaa5bc993d32f5f","./manrope-variable.ttf":"3ae11c49db0455a3cc33e37d380f20fdb8c7f8b41dc07625c177e3d87a9d6ae6","./GMG_Logo_Master.png":"c55116d2bb91f398b5323a8dcd5f512d23287141d6baa088609a0cfd2bfd2715","./wallet-v152-dark-180.png":"2b390a7f5558565b2197c803c0d38566387eb3862aa174cb0f271fcad3f71730","./wallet-v152-dark-192.png":"a3c511969680e4e48be171290e9c87a32aa5ef007dfe12caca6d3faa23bb894c","./wallet-v152-dark-512.png":"cc88b590f780ce450efeb7070580ef3b675cc643baaa6467652910b0c0001d52","./wallet-v152-light-192.png":"81ba9c777d76bddbca1975c5b34eb61f011ee4e99eb8c0165422dc5ca0799fd4","./wallet-v152-light-512.png":"45155d757b976e4349e7da62f88cdf0604127402e0cdc6b57dec1915b54f75ab"};
// A version query alone does not guarantee the server returned that version.
async function verifiedNetwork(path) {
  const response = await fetch(new Request(path, {cache:'reload'}));
  if (!response.ok || response.redirected) throw Error('App file unavailable');
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  if (hash !== FILE_HASHES[path]) throw Error('App file version mismatch');
  return response;
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const responses = await Promise.all(FILES.map(verifiedNetwork));
  await Promise.all(FILES.map((path, i) => cache.put(path, responses[i])));
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith('budgetbuddy-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')self.skipWaiting();if(e.data?.type==='RELEASE_INFO')e.ports[0]?.postMessage(RELEASE_INFO)});
async function cachedOrRecover(path) {
  let cache;
  try {
    cache = await caches.open(CACHE);
    const cached = await cache.match(path) || (path === './index.html' ? await cache.match('./') : null);
    if (cached) return cached;
  } catch {}
  const response = await verifiedNetwork(path);
  // Cache writes are best effort: storage pressure must not stop online use.
  try { await cache?.put(path, response.clone()); } catch {}
  return response;
}
function unavailable() {
  return new Response('<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BudgetBuddy</title><body style="font:1rem system-ui;background:#090909;color:#fff;padding:24px"><h1>BudgetBuddy could not load</h1><p>Some app files are unavailable. Connect to the internet and reopen the app or try again. Do not delete BudgetBuddy or clear website data.</p><p>This loading error has not changed your budget.</p><a style="color:#38BDF8" href="./">Try again</a></body></html>', {status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
self.addEventListener('fetch', e => {
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  const url=new URL(e.request.url),scope=new URL(self.registration.scope);
  const path='./'+url.pathname.slice(scope.pathname.length)+url.search;
  if (e.request.mode==='navigate') {
    e.respondWith((async () => {
      try {
        // Check critical files before delivering the HTML, to avoid a blank app.
        const [html] = await Promise.all(['./index.html', './app.js?v=2.1.2', './style.css?v=2.1.2'].map(cachedOrRecover));
        return html;
      } catch { return unavailable(); }
    })());
  } else if(FILES.includes(path)) {
    e.respondWith(cachedOrRecover(path).catch(()=>Response.error()));
  }
});
