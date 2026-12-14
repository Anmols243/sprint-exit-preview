# Verified scenarios

The rows below describe historical builds. The [2026-12-14 QA follow-up](release-evidence.md#local-carryover-guard-2026-12-14) records four later v3.6.0 mismatches and the local guard they support.

This page summarizes the [native results ledger](native-results.md). Entries span several recorded builds. “Reported pass” means the ledger supplies a verdict. Where the ledger has no observed issue sets, the table labels the counts as planned. Counts are destination / backlog / completed and exclude existing destination anchors.

## Recorded Jira exercises

| Scenario | Build | Board pair | Filter pattern | What happened | Result |
| --- | --- | --- | --- | --- | --- |
| [Site B happy path](native-results.md#site-b-comparison-exercise) | Development v4.2.0 | Mobile 181 / All Engineering 180 | SXB project plus Mobile label / SXB project only | Ready; a preview locked. | Pass reported |
| Site B zero differences | Development v4.2.0 | Mobile 181 / All Engineering 180 | Same SXB filters; label added to SXB-2 | Both boards saw all three issues. Lock and reopen retained zero differences. | Pass on retest |
| Site B stale input | Development v4.2.0, retest v4.3.0 | Mobile 181 / All Engineering 180 | Same SXB fixture | Lock refused after inputs changed. v4.2.0 showed generic Incomplete; stale-warning retest passed on v4.3.0. | Pass on retest |
| Site B permission loss | Development v4.2.0 | Mobile 181 / All Engineering 180 | Same SXB fixture | Reopen became Unavailable with no keys or counts; restored access returned Fresh. | Pass reported |
| [Second fixture setup](native-results.md#second-site-b-fixture-for-the-all-engineering-close-path) | Development v4.4.0 (comparison) | Mobile 181 / All Engineering 180 | `project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC` / `project = SXB ORDER BY Rank ASC` | Mobile showed two active issues; All Engineering showed three. Both dialogs offered the future sprint and were cancelled. SXB-6 was the only changed row. | Setup and comparison recorded |
| [Gate path 1](native-results.md#predicted-and-observed-issue-sets) | Development (version not recorded) | Mobile 181 / All Engineering 180 | SXB label-filtered / project-wide | Closed from Mobile. Observed **1 / 1 / 1**. | Exact agreement |
| Gate path 2 | Development v4.4.0 (pre-close comparison) | Mobile 181 / All Engineering 180 | SXB label-filtered / project-wide, with Rank ASC | Closed from All Engineering. Observed **2 / 0 / 1**. A summary edit held; a status edit was rejected by the development fixture binding and reverted. | Exact agreement |
| [Verification replay, path 1](native-results.md#task-6-replay-of-the-saved-gate-predictions) | Development v4.5.0 | Mobile 181 / All Engineering 180 | Gate path 1 filters | Same locked preview: Pending, then Match; verified **1 / 1 / 1**. | Match using automatic Jira evidence |
| Verification replay, path 2 | Development v4.5.0 | Mobile 181 / All Engineering 180 | Gate path 2 filters | Same locked preview: Pending, then Match; verified **2 / 0 / 1**. | Match using automatic Jira evidence |
| [Fresh fixture](native-results.md#fresh-fixture-eligibility-acceptance) | Development v4.6.0 | Mobile 181 / other board not restated | Broad and narrow membership represented by labeled and unlabeled tasks; exact JQL not restated | Standard resolver returned Ready with SXB-10 as the only changed issue. Closed from Mobile and observed **1 / 1 / 1**. | Pending, then Match |
| [SER destination eligibility](native-results.md#ser-destination-eligibility-follow-up) | Production v3.0.0, retest v3.1.0 | Boards 216 / 217 | `project = SER` / `project = SER AND labels = sprint-exit-mobile` | v3.0.0 withheld the destination. v3.1.0 offered it and showed SER-2 as the differing issue. Adding the label made the old review Stale; refresh returned Ready with zero differences. Sprint stayed open. | Pass on v3.1.0 retest |
| [Production smoke](native-results.md#gate-audit-and-open-work) | Production v3.0.0 | Not recorded in gate summary | Not recorded | Historical v3.0.0 smoke returned Match. | Match reported |
| [Status announcement recheck](native-results.md#status-announcement-accessibility) | Production v3.2.0 and v3.3.0 | SER boards 216 / 217 | Same SER project and label filters | v3.2.0 showed Ready, labels and table; native live role was absent. v3.3.0 showed Ready, table and changing Frame text. | UI observations recorded; hosted live semantics and playback unverified |

The two gate paths matched **six** issue outcomes in total. The replay checks cover the same two existing closes.

## Release closure matrix

The [source matrix](native-results.md#native-closure-matrix) records **ten reported passes**. Its per-case build, numeric board and sprint IDs, and observed sets are pending. The counts below come from the **planned** sets.

| Case | Build | Board pair | Filter pattern | Recorded scenario | Planned D / B / C | Result |
| --- | --- | --- | --- | --- | --- | --- |
| F01 | Pending | Narrow / broad | Mobile label / project only | Close from narrow | 1 / 1 / 1 | Reported pass |
| F02 | Pending | Narrow / broad | Mobile label / project only | Close from broad | 2 / 0 / 1 | Reported pass |
| F03 | Pending | Narrow / broad | Mobile label / project only | Add an unlabeled To Do task; close from narrow | 1 / 2 / 1 | Reported pass |
| F04 | Pending | Narrow / broad | Mobile label / project only | Set the Mobile task In Progress; close from broad | 2 / 0 / 1 | Reported pass |
| F05 | Pending | Narrow / broad | Mobile label / project only | Add the label after review, refresh and lock; close from narrow | 2 / 0 / 1 | Reported pass; planned zero differences |
| F06 | Pending | Narrow / broad | Mobile label / project only | Move the API task to In Progress after review, refresh and lock; close from broad | 2 / 0 / 1 | Reported pass |
| F07 | Pending | First / Second | Mobile label / platform label, in one project | Overlapping filters; close from First | 2 / 1 / 1 | Reported pass |
| H01 | Pending | First / Second | SHN Mobile label / SHN project only, both Rank ASC | Close from First | 1 / 1 / 1 | Reported pass |
| H02 | Pending | First / Second | SHO Mobile label / SHO platform label, both Rank ASC | Overlapping filters; close from Second | 2 / 1 / 1 | Reported pass |
| H04 | Pending | First / Second | SHZ Mobile label / SHZ project only, both Rank ASC | All active issues on both boards; close from First | 2 / 0 / 1 | Reported pass; planned zero differences |

## Negative and access checks

The [negative matrix](native-results.md#negative-and-access-matrix) uses the sample two-board filter pattern. Per-case board IDs and exact filter text were not supplied.

| Case | Build | Board pair / filter pattern | What the ledger records | Result |
| --- | --- | --- | --- | --- |
| N01 | Production (version not recorded) | Sample pair / sample filters | Board or filter denied | Reported pass on both production sites |
| N02 | Harness (version not recorded) | Sample pair / sample filters | Page two returned HTTP 500 in the harness: Incomplete, zero rows, locking disabled, no write. | Harness pass; live open on both sites |
| N03 | Production (version not recorded) | Sample pair / sample filters | Conflicting or unmapped status mapping | Reported pass on both production sites |
| N04 | Production (version not recorded) | Sample pair / sample filters | Relevant unfinished subtask | Reported pass on both production sites |
| N05 | Production (version not recorded) | Sample pair / sample filters | Saved issue or filter access revoked after capture | Reported pass on both production sites |
| N06 | Production (version not recorded) | Sample pair / sample filters | Status or membership changed after review | Reported pass on both production sites |

## Excluded from supported scope

| Case | Build | Board pair | Filter pattern | What happened | Result |
| --- | --- | --- | --- | --- | --- |
| F08 | Pending | Narrow / broad | Mobile label / project only | Native dialog offered indistinguishable `F08 Next` options. Sprint 5230 stayed open. | Reported blocked; excluded |
| H03 | Pending | First / Second | SHS Mobile label / SHS project only, both Rank ASC | Native dialog offered indistinguishable `H03 Next` options. Sprint 5253 stayed open. | Reported blocked; excluded |

For the dated exclusion and the open independent install, cold-admin, benchmark, and incumbent work, see the [gate audit](native-results.md#gate-audit-and-open-work).
