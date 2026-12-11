# BudgetBuddy | Project handover
**GMG Solutions · 2.1.1 · 11 December 2026**

Status: maintenance mode. Future milestone: iOS App Store release (not yet approved for implementation). This archive is a continuation kit for George or any future AI/developer, not an update to deploy.

## Resume in a new AI session
1. Extract this ZIP. Retain the complete directory, including assets and tests.
2. Supply this ZIP or its extracted directory to the new AI project. Start with AGENTS.md, then this file, handover/ARCHITECTURE.md, handover/DEVELOPMENT.md, handover/ROADMAP.md, and handover/BRAND_REFERENCE.md. Supply the original GMG_Brand_Kit_v1.0.zip alongside it for authoritative artwork and the original design document.
3. Tell the assistant: "Resume BudgetBuddy from this 2.1.1 maintenance handover. Follow AGENTS.md, verify the source and current GitHub main, and do not deploy without my approval."
4. Treat release-notes.json as the historical release record and the code as the source of truth for existing functionality. README.txt is an old v1.3 document, preserved for provenance only.

## Run locally
From the extracted directory, run `python3 -m http.server 8080 --bind 127.0.0.1` and open http://localhost:8080 in a browser on the same computer. No package installation is required to run the app. Do not open index.html via file:// for realistic PWA testing. Use a separate local test origin, never live production data.

## What's in this pack
- Exact 29-file production tree at commit c9f422363bcea6ce61ee5103d137852ff7e9e982, including all runtime source, PWA assets, approved GMG master logo, original app icons, dependencies/assets and their license notices.
- AGENTS.md and detailed project/architecture/maintenance/QA/brand/roadmap documents.
- Source inventory with Git blob hashes and a portable integrity check.
- Unmodified original test suite plus historical fixture source and portable test launchers for a ZIP without Git history.
- Original GMG brand reference tokens and project instruction; full original GMG Brand Kit ZIP is a separate companion file. The actual master PNG is already in this tree.

## Repository and production
Repository: https://github.com/greggreen1997-sketch/budgetbuddy
Live PWA: https://greggreen1997-sketch.github.io/budgetbuddy/
Production snapshot: c9f422363bcea6ce61ee5103d137852ff7e9e982. Main was verified at export time; public Pages delivery was not independently verified. Archive source is a point-in-time copy; later changes may exist.
Export branch is documentation only and is NOT to be merged into main. No live deployment was changed by preparing this handover.

This ZIP is not a backup of anyone's finances. Each user's budget lives on their own device. Use Settings > Back up to Files separately and protect the unencrypted JSON. No personal budget exports, credentials, account tokens or actual user transactions are included.

For full Git history, clone the repository and check out the recorded source commit. The ZIP contains source files, not .git history. See handover/DEVELOPMENT.md for test commands.
