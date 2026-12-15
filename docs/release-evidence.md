# Sprint Exit release evidence

## Production v3.5.0 · 2026-12-13

Forge deployed source revision `5051b1e51fa0e57b386edc0b19ba5da0220af753` to production at **09:12:38 UTC**. Production stayed on major **3** with the same 17 scopes and required no new consent. Forge CLI listed Sites A and B as up to date on major 3. The `preview-write-lock` entity’s `by-key` index was active. No install link was regenerated. Local release checks passed 227 tests in 11 files, typecheck, the status build, production Forge lint, and whitespace checks. [GitHub CI](https://github.com/Anmols243/sprint-exit-preview/actions/runs/49091198751)

**Development v4.8.0, 2026-12-13 — reported live PASS.** Cancel preserved the saved preview. A confirmed delete announced success in the status Frame. Reopening the same ID showed Unavailable. **Production UI deletion was not separately tested.** Production availability follows the deployment record, and the behavior contract follows the [resolver](../src/index.ts) and [deletion tests](../tests/deletion.test.ts).

Owners can permanently remove a saved preview and its linked verification history, including optional report references. Jira is unchanged and stored records have no automatic expiry. Partial failure is never success. Retry with the same ID or contact support if blocked. The [privacy gist](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38) was updated on 2026-12-13 to cover owner deletion, no automatic expiry, retry and support after partial deletion, and the Custom Entity write lock.

## Archived README evidence

Captured on 2026-12-10 from repository revision a4c0ad84969bd61bb805f30bec6febf22056a0b4. The README below preserves the historical evidence, with relative link targets corrected for this file's location. For the referenced records, use [Jira spike](jira-spike.md), [judge setup](judge-setup.md), [native results](native-results.md), [capture acceptance](archive/task-2-site-b.md), and [predictor review](archive/task-3-REVIEW.md).

The minimatch follow-up mentioned in the snapshot was subsequently completed locally and pushed in the captured revision. The snapshot wording remains as originally written.

---

﻿# Sprint Exit Preview for Jira

Sprint Exit previews whether both Jira boards include the work expected in the next sprint, records supported expectations, and verifies results after native Jira closure. See [production v3.7.0](#production-v370) for the current release and verification status.

## Historical v3.3.0 checkpoint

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


## Owner deletion source change · 2026-12-12

This source checkpoint preceded the production release. It adds explicit owner-confirmed deletion of a saved preview and all linked verification observations. The owner comes from Forge context. Missing and other-owner records are indistinguishable, with no stored details or counts returned. Deletes are read back before success; observations are removed newest-first and the snapshot last. Partial failure does not report success and can be retried with the same ID. A shared conditional-insert write lock prevents verification appends racing with deletion. No Jira write, scope, manifest, dependency, version, TTL, or automatic expiry change.

At this checkpoint, a terminated invocation could leave a write lock requiring support recovery. The next checkpoint added stale-lock recovery. Live Forge deletion, modal focus, keyboard and screen-reader playback, and crash recovery had not been exercised at this point.

The public privacy wording remained open at this checkpoint. See the production release entry above for the published update.

Local validation: the first deletion run failed all six cases because the resolver was absent. The first confirmation UI test failed because the deletion control was absent. Final validation passed npm ci, typecheck, 213 tests across 10 files, build:status, production Forge lint (No issues found), and git diff --check. npm ci reported six moderate dependency advisories and peer/install-script warnings; dependency versions were unchanged. The test suite covers deletion, another preview remaining intact, spoofed owner/missing indistinguishability, explicit confirmation, reopen after deletion, partial failure/retry, unconfirmed removal, verification/deletion serialization, and UI success/failure. Full GSD phase orchestration is unavailable without a roadmap phase; the scoped UI contract is recorded locally under ignored .planning/ui-reviews/. The confirmation UI was reviewed against the fetched Web Interface Guidelines and Impeccable Operate-mode guidance. No live UI or deletion acceptance is claimed.


## Recoverable owner-deletion write locks · 2026-12-12

This pre-release checkpoint addressed the lock recovery limitation in the preceding entry. The manifest change declares Custom Entity `preview-write-lock` with string attributes `token` and `acquiredAt`. Preview and verification KVS records retain their existing keys. Lock keys retain `preview-write:<SHA256(JSON.stringify([owner, previewId]))>`, now in the entity namespace. The previous basic-KVS locking implementation was never deployed; no production lock migration is needed.

A cryptographically random token and ISO acquisition time are written on acquisition. A lock remains live through 60 seconds. Above 60 seconds, reclaim is a transaction conditioned on both the exact observed token and acquisition time. Competing reclaimers fail closed if either changed. Release is a conditional transaction matching only the holder's token. Losing acquire/reclaim or storage failure returns the existing generic retry failure without running the mutation. A request taking 25 seconds to acquire does not start a mutation. Verification and deletion share the same entity lock. No record-retention TTL, background cleanup, new scope, dependency or app version is added.

The bound is 60 seconds because the current UI resolver has a documented 25-second invocation maximum, leaving 35 seconds of margin. Revisit this bound and the protocol before moving either mutation into a longer-running async/scheduled invocation. Invalid/future lock timestamps fail closed. This is application-controlled stale-lock recovery, not Forge TTL. Records still have no automatic expiry; a crashed lock remains until a later request reclaims it.

API evidence: installed `@forge/kvs` transaction types accept `entityName` plus `Filter` conditions for set/delete. The adapter uses `entity().set(..., {keyPolicy: 'FAIL_IF_EXISTS'})` for first acquisition and conditional transactions for reclaim/release. [Conditional entity transactions](https://developer.atlassian.com/platform/forge/storage-reference/entities-transactions/), [UI invocation limits](https://developer.atlassian.com/platform/forge/limits-invocation/), [entity manifest](https://developer.atlassian.com/platform/forge/storage-reference/entities-manifest/).

At this checkpoint hosted Custom Entity transaction behavior and crash/retry had no live evidence. The production release entry records index provisioning and the later development deletion pass. Hosted concurrent verification, stale reclaim after a crash, and modal focus and screen-reader playback remain unverified.

Local validation for recoverable locks: focused write-lock/deletion/stress tests passed 26/26. npm ci completed; typecheck passed; the full suite passed 223 tests in 11 files; build:status passed; production Forge lint reported No issues found; git diff --check passed. npm ci retained six moderate advisories and existing peer/install-script warnings. Tests include live-lock blocking, stale reclaim, own-token release, foreign-token refusal, concurrent reclaim with one mutating winner, interrupted deletion retry, verification serialization, exact 60-second boundary, delayed acquisition refusal, and the entity adapter using conditional transaction filters. The first new-suite run failed because the lock module did not yet exist. These are harness/type/lint results, not hosted storage evidence.

## Production v3.6.0 · 2026-12-13

Forge deployed `5e0fcfc740890330b525ff4869307f981475856b` to production at 12:31:56 UTC and assigned version v3.6.0. The deployed commit declares package version 3.5.1 in `package.json`.

`git diff 5051b1e 5e0fcfc -- src manifest.yml` shows changes only in `src/frontend/index.tsx`. It restores UTF-8 separators, an apostrophe, and an ellipsis in the verification UI, and uses the restored separator to split the operator-confirmed report reference. The manifest and scopes are unchanged.

**Fresh-site verification** — Not yet recorded.


## Local carryover guard (2026-12-14)

Production v3.6.0 predicted backlog for an unfinished issue excluded from Mobile. A recorded disposable QA close showed SXQ-6 in selected future sprint ID 31. Arlo then reported four fresh QA closes on v3.6.0. Each used a labelled unfinished issue, a Done issue, an anchor in the future sprint, and one unlabelled unfinished issue excluded from Mobile. The operator closed from Mobile and explicitly selected the future sprint each time.

| Case | Source sprint origin | Future sprint origin | Excluded issue | v3.6.0 prediction | Reported Jira outcome |
| --- | --- | --- | --- | --- | --- |
| Task | All Engineering | All Engineering | SQA-4 | Backlog | Future sprint 34 |
| Story | All Engineering | All Engineering | SQB-4 | Backlog | Future sprint 37 |
| Task | Mobile | Mobile | SQC-4 | Backlog | Future sprint 40 |
| Task | All Engineering | Mobile | SQD-4 | Backlog | Future sprint 45 |

The four fresh outcomes and QA cleanup are from Arlo's report. The SXQ result is separately backed by the recorded QA clip and still. Earlier Site B trials include a Mobile close where an excluded issue went to backlog and an All Engineering close where an equivalent issue moved forward. The newer runs do not isolate the reason for the different Jira outcomes. The tested issue types and sprint origin arrangements all produced carryover. [Earlier paired outcomes](native-results.md#predicted-and-observed-issue-sets)

The local candidate starting at `9a4a8b1` keeps the guard. It uses Jira's membership and status mapping evidence to mark the excluded board's outcome **Unresolved**, return **Incomplete**, and refuse new locks. The other board can still show **Move to destination sprint** for an unfinished member. An older ambiguous active snapshot cannot reopen as fresh. Closed snapshots retain their original predictions for verification. The guard has local test coverage. The live closures above used the production build, which predates the guard. [Predictor](../src/preview/predict.ts) | [Snapshot service](../src/previews/snapshots.ts) | [Regression test](../tests/jira-capture.test.ts)

For live acceptance of the guarded production build, use a disposable site and record an excluded issue returning **Incomplete** with locking disabled. Include the issue on both boards, review again, lock the complete preview, close in Jira, and compare the settled verification result with Jira's observed issue outcomes. Report the build actually installed.

## Guarded QA acceptance (2026-12-15)

The QA operator reported **PASS** on a disposable Jira site using Forge development v2.0.0 from commit `86a096c609b79efddaab9d505f4fef5e0bb79906`.

- Mobile excluded the unlabeled issue. The comparison showed **Unresolved** and **Incomplete**, with locking disabled.
- After adding the label, the comparison returned **Ready** and the preview was locked. The operator closed the sprint in Jira to Sprint 2. Verification showed **Pending** and then **Match** after recheck.
- The operator reported that the fixture was cleaned up and the QA app was left installed. This acceptance applies to the QA build. Production deployment and submission are separate gates.

## Production v3.7.0

On 2026-12-15, Forge deployed [3e1f65d](https://github.com/Anmols243/sprint-exit-preview/commit/3e1f65d37b4222b62cf8d063267aca343cc30ee3) to production as v3.7.0. Deployment history recorded success at 14:46:59 UTC. The default index on `preview-write-lock` was ACTIVE after deployment. The package version remains 3.6.0. The manifest and scopes are unchanged from Forge v3.6.0.

When a board excludes unfinished work, the comparison marks that outcome **Unresolved** and blocks locking. Reopening a legacy active preview with that uncertainty returns **Incomplete**. Closed previews retain their saved predictions for verification.

The [excluded-ticket regression](../tests/jira-capture.test.ts) and [legacy lock regression](../tests/snapshots.test.ts) failed against the previous production source and passed against this release. A clean install, typecheck, 233 tests across 11 files, status build, Chromium status test and production Forge lint passed. Both npm audits still report six moderate findings rooted in `css-what`. See the [dependency risk assessment](native-results.md).

### Production walkthrough on the QA site

**PASS, reported by the QA operator on 2026-12-15.** The operator installed production v3.7.0 on the QA site using the existing judge link.

1. The comparison showed **Incomplete** and the excluded issue showed **Unresolved**. Locking was disabled.
2. After adding the label, the operator saw **Ready**, locked the preview and closed the sprint in Jira.
3. Verification showed **Pending**, then **Match**.
4. The operator cleaned up the fixture and left the production app installed.

The [development walkthrough](#guarded-qa-acceptance-2026-12-15) used the same application source. This production result covers the reported QA site and fixture. Independent administrator testing remains open.
