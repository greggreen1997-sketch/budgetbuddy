# Development, tests and releases
## Setup
Node.js 22 for tests (same as CI). App requires only static HTTP(S). Use localhost server from root. For installed iOS/PWA behavior test secure HTTPS or localhost, not file://. Keep production data isolated. Never ask users to clear Safari website data to upgrade.

## Tests from ZIP without .git
```sh
node handover/run-regression.cjs
node tests/update-version.cjs
npm install --no-save --no-package-lock playwright@1.51.1
npx playwright install chromium webkit
node handover/run-browser.cjs
node handover/verify-source.cjs
```
On Linux if system dependencies are missing: `npx playwright install --with-deps chromium webkit`. Browser launcher is derived from the production test with only historical fixture loading changed. The test starts its own local HTTP server and uses synthetic budgets. Fixture source is exact historical blobs, not user data. Do not expose the full handover folder on a live host. Dependency installation requires internet. Browser tests use a UTC test context and the actual running date for some fixture paths; test failures must be investigated, not hidden.

Original tests with full Git history: `node tests/regression.cjs`, `node tests/update-version.cjs`, `node tests/browser-smoke.cjs`. Original regression uses feb75a733c829f6ba0cc29b7185b3f230fcd872d:app.js as compatibility baseline. Browser smoke uses 1c6b26c76fd4e8bcb6645504fe81c287c1c22fcb for real upgrade from 2.1.0. Portable tests use handover/fixtures instead of git show. Snapshot tests hardcode current version expectations; update them deliberately for new release and keep independent legacy checks.

## Verified release evidence
- 274 regression checks and 39 updater checks passed (313 total).
- Final isolated QA: commit 807cd6a55afbfefaec3ba343700ff41b1a49830a, run 48535485260, job 149113587985.
- Final run passed Chromium real 2.1.0 -> 2.1.1 with unchanged IndexedDB, compact geometry comparisons, adaptive wide layouts, resize state/open unsubmitted modal, navigation, sections, payment, spending, privacy, persistence, responsive layouts, offline Chromium reload, original GMG logo and weekly onboarding/required dates/wage confirmation/monthly restoration. WebKit passed compact/wide checks, same navigation and weekly flows.
- Candidate b3e3eb8669284f7d9d7831322a27899b2cb4159f matched QA source; PR #15 merged as c9f422363bcea6ce61ee5103d137852ff7e9e982.
- Earlier test attempts reported geometry mismatches while swapping stylesheets (font/style reload), then a transient WebKit Settings padding comparison. The final test isolates new media rules using CSSOM and waits for settled layout. No production logic changed in those test corrections.
- This is browser emulation and synthetic test evidence, not real iPhone foldable certification. Actual Pages publishing was not independently verified. Portable wrappers are new export helpers; original browser QA was run from Git checkout. Verify portable wrappers locally before reliance.

## Release checklist
1. Inspect current main and user request; work on release candidate branch, not handover branch. Preserve exact assets and data contract. Keep changes narrowly scoped.
2. Test missing/invalid dates, negative balances, month transitions, recurring changes/ends/deletions, paid tracking, custom categories, allocations, signed reconciliation, auto rollover, weekly receipt confirmation, missing future dates, privacy in both modes, dark/light/system, date boundaries, shortfalls and backup validation. Exercise read/write failure, restore confirmation and upgrade.
3. Keep APP_VERSION, built-in notes, worker CACHE/RELEASE_INFO/precache, HTML versioned URLs, release-notes.json and tests in sync. Only incoming/current release shown to users.
4. Run compatibility and updater tests, browser test real old-to-new upgrade with exact state compare, offline and narrow/wide layout parity. Verify master logo blob and SHA-256. For visual changes check keyboard, focus, text overflow, safe-area, reduced-motion, real iOS if possible.
5. Use isolated QA branch v2.0-browser-qa with existing workflow (workflow name historically 2.0; main source tree does not contain that QA-only workflow). Record exact source hashes between candidate and QA. Draft PR and wait for George's explicit deploy approval. Do not publish if tests fail. Merge expected head only after base check.
6. Verify main SHA and version; check real Pages URL when possible. Recommend exporting backup before installing. No guarantees of losslessness; test evidence only. Never clear user storage as an update step.

## Source integrity / history
`node handover/verify-source.cjs` verifies exact bytes of the original production tree using Git blob SHA-1 (format blob <length> NUL <bytes>). New handover files are deliberately outside the production manifest. No .git directory included in GitHub source ZIP. To recover full history separately: git clone https://github.com/greggreen1997-sketch/budgetbuddy.git; git checkout c9f422363bcea6ce61ee5103d137852ff7e9e982. Keep a backup of data in Files, not in Git. GitHub Pages base URL must stay same for normal web upgrades.

Rollback: do not assume old service-worker cache or old code safely understands newer optional fields. If needed, prepare a new higher version with known-good fixes and test backwards/forwards data compatibility. Never tell a user to remove the installed app or delete storage. A full backup and validated restore is fallback, with explicit replacement confirmation.
