# Archived README evidence

Captured on 2026-12-10 from repository revision a4c0ad84969bd61bb805f30bec6febf22056a0b4. The README below preserves the historical evidence, with relative link targets corrected for this file's location. For the referenced records, use [Jira spike](jira-spike.md), [judge setup](judge-setup.md), [native results](native-results.md), [capture acceptance](archive/task-2-site-b.md), and [predictor review](archive/task-3-REVIEW.md).

The minimatch follow-up mentioned in the snapshot was subsequently completed locally and pushed in the captured revision. The snapshot wording remains as originally written.

---

﻿# Sprint Exit Preview for Jira

Sprint Exit compares how closing the same Jira Cloud sprint from two Scrum boards could affect the issues the caller can see. It uses each board's issue membership and ordered status mappings to predict which issues would move to the selected future sprint, return to backlog, or count as complete. Unsupported and ambiguous outcomes remain unresolved.

## Current status

- Production v3.3.0 was deployed from `c61b815b24cc2ff5732b4178bcb644781effb629`. It supports comparison, review, locking, reauthorized reopening, and verification after native Jira closure. The standard resolver derives destination eligibility from caller-visible Jira evidence for supported single-project filters. Both company-managed Scrum boards must have matching ordered status mappings and share the selected sprint IDs. Previews support at most 200 visible issues. Unsupported or ambiguous inputs fail closed.
- Native outcomes matched both historical Site B close paths, and saved predictions replayed Pending to Match. Subsequent SER production checks covered destination eligibility, stale lock refusal, and zero differences. The full release evaluation remains incomplete.
- The 2026-12-09 audit at `03ea9ce` passed 203 tests, typecheck, and production Forge lint. Nine stress cases use mocked Jira and storage. Their local timings exclude Jira latency and Forge quotas. The low-severity minimatch advisory remains separate follow-up work.
- Status summaries use a Forge Frame. Local Chromium exposes a polite, atomic status region. The v3.3.0 Site B recheck observed changing announcement text, Ready, and the comparison table. The Jira snapshot did not expose live-region attributes. Screen-reader playback and phone-width layout remain unverified.
- Distribution declares **Stores personal data? Yes**, confirmed on 2026-12-06. The [privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38) discloses account IDs, Jira metadata, predictions, verification history, optional report text, and retention without automatic expiry or in-app deletion.
- F08/H03 remain blocked. Live N02 remains open on both sites with harness evidence recorded. Fresh independent-site installation, cold-admin timing and comprehension, the benchmark, and hands-on incumbent comparison remain unmet. See the [release evidence and limitations](native-results.md).

## Run locally

Use Node.js 24 and npm from the Forge app checkout.

```sh
npm ci
npm run typecheck
npm test
```

Run `npm run build:status` before Forge lint or deploy. The build packages the bundled status Frame in `dist/status-frame`. Run `npm run test:status-browser` with `CHROMIUM_PATH` set to an Edge or Chromium executable to check the rendered live region.

The tests cover Jira capture, deterministic predictions, and snapshot ownership, freshness, and reauthorization. Jira requests run with the caller's permissions. Saved previews use Forge KVS and are isolated by installation and owner. Sprint closure takes place in Jira.

## Project records

- [Jira read spike and Site A caller evidence](jira-spike.md)
- [Production scaffold installation and health evidence](judge-setup.md)
- [Site B capture and snapshot acceptance](archive/task-2-site-b.md)
- [Task 3 predictor review](archive/task-3-REVIEW.md)


## Owner deletion source change ? 2026-12-12

Local source only; not deployed to production v3.4.0. Adds explicit owner-confirmed deletion of a saved preview and all linked verification observations. The owner comes from Forge context. Missing and other-owner records are indistinguishable, with no stored details or counts returned. Deletes are read back before success; observations are removed newest-first and the snapshot last. Partial failure does not report success and can be retried with the same ID. A shared conditional-insert write lock prevents verification appends racing with deletion. No Jira write, scope, manifest, dependency, version, TTL, or automatic expiry change.

An invocation terminated while holding the write lock may require support recovery; automatic unlocking is not implemented. Live Forge deletion, modal focus, keyboard/screen-reader playback, and crash recovery have not been exercised. A separate deployment and disposable-record live acceptance check are required before announcing availability.

Privacy policy follow-up (policy not edited): replace the statement that there is no in-app deletion path with: ?In app versions that include owner deletion, you can permanently delete an individual saved preview and its linked verification history, including optional report references, using the confirmation control. This does not change Jira records. Records have no automatic expiry. If deletion fails or remains blocked, contact support; deletion may be partial until confirmed.? Publish that wording with the release that actually deploys the feature. Keep account-ID, Jira metadata, Forge storage, and support-request disclosures.

Local validation: the first deletion run failed all six cases because the resolver was absent. The first confirmation UI test failed because the deletion control was absent. Final validation passed npm ci, typecheck, 213 tests across 10 files, build:status, production Forge lint (No issues found), and git diff --check. npm ci reported six moderate dependency advisories and peer/install-script warnings; dependency versions were unchanged. The test suite covers deletion, another preview remaining intact, spoofed owner/missing indistinguishability, explicit confirmation, reopen after deletion, partial failure/retry, unconfirmed removal, verification/deletion serialization, and UI success/failure. Full GSD phase orchestration is unavailable without a roadmap phase; the scoped UI contract is recorded locally under ignored .planning/ui-reviews/. The confirmation UI was reviewed against the fetched Web Interface Guidelines and Impeccable Operate-mode guidance. No live UI or deletion acceptance is claimed.
