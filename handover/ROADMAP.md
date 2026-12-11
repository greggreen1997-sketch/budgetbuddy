# Project status and future roadmap
Owner George · GMG Solutions · 11 December 2026.
Status: maintenance mode, stable baseline 2.1.1. Existing PWA remains available. No new feature work or redesign unless separately approved. Existing scope: monthly budgeting, weekly mode, recurring/one-off bills, planned end dates, income/rollover, savings/investments, spending/category tracking, reconciliation, privacy, paid bill flags, appearance, local backup/restore, user-controlled updates. No cloud or bank connection; Monzo integration previously deferred because server/open banking added complexity.

## Maintenance
Fix defects, security issues, OS/browser compatibility, performance and reliability. Real-device checks on compact iPhones and foldable outer/inner displays remain useful. Keep all changes incremental with versioned releases and test/approval gates. Preserve existing monthly and weekly functionality and GMG standards.

## Future milestone: iOS App Store
Not started; no approval to submit or charge. No Xcode project, native binaries, developer account setup, signing assets or store listing included. Decide architecture after checking then-current Apple guidance and platform support (native rewrite vs native wrapper with genuinely useful app experience). Do not assume wrapping the PWA automatically meets App Review requirements.
1. Confirm scope, Apple developer membership and costs, App Review rules and business model. George prefers free/low-cost apps and has not selected a price. Avoid subscriptions/paywalls unless expressly agreed.
2. Choose implementation and migration plan. PWA origin storage and native app storage are not assumed shared. Provide explicit tested backup/export and import route, preserve IDs, history and pennies; do not silently transfer or overwrite budgets. Keep privacy/local-first.
3. Prototype and evaluate native capabilities/accessibility/SwiftUI or WKWebView trade-offs, offline operation, secure local storage, file import/export, App Store updates, safe areas, keyboard, navigation, themes and foldable/tablet layouts. Decide whether service-worker updater remains only in web version. No unnecessary backend.
4. Reopen official brand kit, prepare approved app icon, store screenshots and description. Validate licenses and app privacy declarations, support/contact URL, data practices, terms and required policy. Do not claim encryption if not implemented. Keep user privacy central.
5. Test migration, old and new installations, upgrades, failures, backup restore, native lifecycle, actual devices and TestFlight. Verify currently supported OS versions. Obtain explicit approval for store submission, pricing and publication.
6. Keep web PWA functioning for existing users; decide long-term support separately. Do not force migration.

## Known limitations / open decisions
Forecast is not a bank balance; income and spending depend on accurate manual entry. Bank holiday pay shifts not automatic. Weekly forecast live allowance limited to current month, next-month commitments considered only when weekly continues. No live bank connection. Plaintext JSON backups and local browser storage may be removed by device/browser; separate backup is necessary. Privacy masking is not authentication/encryption. Real foldable/iPhone device QA outstanding; don't treat tested viewports as confirmation of a device model or platform behavior. Light palette, app icon variants, vector/transparent GMG assets and shared spacing/type scales not final brand standards. Apple distribution, monetisation, account and migration decisions open.

Do not implement any roadmap item until George authorises active development again.
