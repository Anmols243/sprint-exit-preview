# Native Jira comparison results

The trials below record historical builds and their expectations at the time. See the [2026-12-14 QA follow-up](release-evidence.md#local-carryover-guard-2026-12-14) for later v3.6.0 mismatches and the change to off-board predictions released in v3.7.0. Use the [quick start](quick-start.md) for the current walkthrough.

The original Site B protocol used two equivalent disposable fixtures. It called for recording and locking predictions before the Jira operator closed each sprint. Add or edit one supported issue in either run and refresh before locking. Record decimal Jira IDs and UTC timestamps. Verify the observed destination, backlog, and completed sets independently in Jira. Record the verification source with each set.

## Site B comparison exercise

These results were reported from Site B development v4.2.0 at `2cf8728`, using the licensed non-admin fixture caller and active sprint `5208`. Preview references are the reported ID prefixes.

| Check | Fixture and caller scope | Expected | Observed and evidence |
| --- | --- | --- | --- |
| Happy path | Mobile `181`, All Engineering `180`, future `5209` | Ready with changed rows followed by all visible rows | Passed. Locked preview `d299f520`. |
| Zero differences | Add `sprint-exit-mobile` to SXB-2 so both boards see all three issues | Ready with no changed rows and locking available | Passed on retest. "No visible issue changes destination." Lock `b50b6dd2` and its reopen both retained the zero result. |
| Stale input | Change Jira inputs after review and then lock the original review | Refuse the lock and display "Stale preview" when the supported, caller-verified inputs differ | Lock was refused and nothing was saved. v4.2.0 showed a generic Incomplete message. The live stale-warning retest was reported as passing on Site B development v4.3.0 on 2026-11-28. |
| Permission loss | Reopen with reduced access, then restore it | Suppress saved details while access is denied | Passed. Reopen returned Unavailable with no keys or counts. Restored access returned Fresh on reopen `f2fda2b7`. |

The fixture was restored. Sprint `5208` remained active and no sprint was closed during this exercise.

To retest the stale warning, review the original fixture, then move SXB-1 from To Do to Done in Jira. Use the original review to attempt a lock. Expect **Stale preview**, no rows, and no new preview ID. Return SXB-1 to To Do and review again.

## Second Site B fixture for the All Engineering close path

Reuse the disposable company-managed Scrum project `SXB` (ID `10202`) and its Scrum boards, SXB All Engineering (`180`) and SXB Mobile (`181`). Keep the shared filters `project = SXB ORDER BY Rank ASC` and `project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC`, respectively. Keep identical To Do, In Progress, and Done status mappings in that order. Reuse the licensed non-admin SXB Member with access to both shared filters.

Anmol set up this fixture on 2026-11-28 in **7m26s**. **SXB Gate Broad Active** (`5210`) was active from 28 Nov to 12 Dec 2026. **SXB Gate Broad Next** (`5211`) was future. The site-level parallel sprints setting in Jira Software was enabled to start `5210` alongside `5208`.

| Jira issue | Issue ID | Sprint | Status | Label |
| --- | --- | --- | --- | --- |
| SXB-5 | `66404` | `5210` | To Do | `sprint-exit-mobile` |
| SXB-6 | `66405` | `5210` | To Do | None |
| SXB-7 | `66406` | `5210` | Done | `sprint-exit-mobile` |
| SXB-8 (anchor) | `66407` | `5211` | To Do | `sprint-exit-mobile` |

All Engineering showed SXB-5, SXB-6, and SXB-7 in `5210`. Mobile showed SXB-5 and SXB-7. Both native Complete Sprint dialogs offered **SXB Gate Broad Next** for sprint `5210` and were cancelled.

| Closing board | Native dialog destination options in order |
| --- | --- |
| All Engineering (`180`) | SXB Sprint 1, SXB Shared Next, SXB Gate Broad Next, New sprint, Backlog |
| Mobile (`181`) | SXB Shared Next, SXB Gate Broad Next, New sprint, Backlog |

Register the exact pair and active issue IDs in the order active sprint, future sprint, Mobile unfinished, API unfinished, Mobile done. Apply it with a development deploy of the comparison handler. [Forge variable deployment reference](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/)

~~~powershell
forge.cmd variables set --environment development SITE_B_SECOND_FIXTURE '5210:5211:66404:66405:66406'
~~~

Forge development v4.4.0 deployed with this registration. The pre-close comparison used Mobile `181`, All Engineering `180`, active sprint `5210`, and future sprint `5211`. SXB-6 was the only changed row. SXB-8 was the future-sprint anchor.

The development resolver checks the actual board filters, column mappings, sprint origins and states, statuses, and exact issue membership. A caller cannot register a pair through the UI. Without a valid registration, the second pair is unavailable for review. The original fixture supplied the Mobile close path.

## Dec 9 gate evidence

The two Site B native closures and both post-close reopen checks were reported on **2026-11-28**. Each prediction was locked before its native Jira close. The UTC timestamps below are the lock timestamps. Separate capture, close, and observation timestamps were not supplied.

| Path | Closing board | Active to destination sprint | Locked preview | Saved at (UTC) | Native Complete Sprint dialog | Reopen |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Mobile (`181`) | `5208` to `5209` | `a85297e3-230c-4b80-9a72-3f7fefd85826` | `2026-11-28T12:35:38.829Z` | 1 completed, 2 open. Confirmed with SXB Shared Next (`5209`). | Closed-sprint verification succeeded. |
| 2 | All Engineering (`180`) | `5210` to `5211` | `3aa8dd4d-e705-4ae5-aeca-97939d914ada` | `2026-11-28T12:43:37.727Z` | 1 completed, 2 open. Changed the destination from SXB Sprint 1 to SXB Gate Broad Next (`5211`) before confirming. | Closed-sprint verification succeeded. |

### Predicted and observed issue sets

These sets cover the active issues included in each locked prediction. Observations are the reported native Jira outcomes after closure.

| Path | Outcome | Predicted | Observed in Jira | Agreement |
| --- | --- | --- | --- | --- |
| 1 | Destination `5209` | SXB-1 | SXB-1 | Exact |
| 1 | Backlog | SXB-2 (`66401`) | SXB-2 (`66401`) | Exact |
| 1 | Completed | SXB-3 | SXB-3 | Exact |
| 2 | Destination `5211` | SXB-5 (`66404`), SXB-6 (`66405`) | SXB-5 (`66404`), SXB-6 (`66405`) | Exact |
| 2 | Backlog | Empty | Empty | Exact |
| 2 | Completed | SXB-7 (`66406`) | SXB-7 (`66406`) | Exact |

The gate edit added `(gate edit)` to the SXB-6 summary before locking Path 2. The second-fixture binding rejected a review with SXB-5 in **In Progress**. Restoring SXB-5 to **To Do** returned Ready. The binding requires the recorded **To Do / To Do / Done** status pattern even when a different unfinished status maps to an earlier column. The summary edit left the decision inputs unchanged.

## Native dialog and incumbent check

Try Sprint Automation first. Evaluate the same prospective two-board decision with the same access and inputs. Record unavailable trials with their reason.

| Workflow | Setup and permissions | Inputs, elapsed time and manual inspections | Prospective issue-level result | Evidence or unavailable reason |
| --- | --- | --- | --- | --- |
| Jira Complete sprint dialog | Site B, one closing board at a time | Both dialogs showed 1 completed and 2 open. The operator selected the destination for each close. Time and manual inspections were unrecorded. | The reported dialogs showed aggregate counts. | See both native closes above. |
| Sprint Automation (DiViM) | Vendor documentation review | Per-board destination configuration for automatic start, close, and rollover. Automation logs record actions after they run. | The reviewed documentation showed no prospective two-board per-issue comparison. | Hands-on trial pending. Time and manual inspections are unrecorded. [DiViM app documentation](https://www.divim.io/sprint-automation-documentation/) and [automation log documentation](https://www.divim.io/sprint-automation-smarter-logs-sort-memory-csv-json-export-and-a-fuller-audit-trail/). |

## Gate decision

Pass requires a board-dependent destination change, exact agreement on supported stable issues in both runs, and setup within 15 minutes. Record limitations, excluded or still-changing issues, and every stable mismatch. Stop the competitive bid if the stable prediction disagrees with native outcomes, setup cannot reasonably meet 15 minutes, or an incumbent answers the same decision with comparable effort.

| Task 5 gate leg | Status | Evidence |
| --- | --- | --- |
| Board-dependent destination | **Pass** | The equivalent API issue went to backlog from Mobile (SXB-2, `66401`) and to the selected sprint from All Engineering (SXB-6, `66405`). |
| Exact native agreement | **Pass** | Both paths matched all three outcome sets. All six predicted issue outcomes agreed with native Jira. |
| Saved prediction verification | **Pass** | Both locked previews reopened with closed-sprint verification success. |
| Setup within 15 minutes | **Pass** | Second fixture set up in **7m26s**, with site-level parallel sprints enabled. |
| Changed-input exercise | **Recorded with limitation** | SXB-6 received a summary edit. A decision-relevant status edit to SXB-5 was blocked by the fixture binding and reverted before lock. |
| Incumbent comparison | **Pending** | The DiViM documentation review is recorded above. Hands-on comparison remains open. |

**Verdict.** Both native close paths passed on the recorded fixtures. The competitive comparison remains pending the hands-on incumbent trial.


## Task 6 replay of the saved gate predictions

The gate table above records independent native Jira outcomes. Use the same licensed caller and the Site B **Sprint Exit (DEVELOPMENT)** project page to exercise the new verification resolver against them. Keep both closed sprint records in their current state.

| Saved preview | Jira closing board | Expected settled result |
| --- | --- | --- |
| a85297e3-230c-4b80-9a72-3f7fefd85826 | Mobile (181) | Match. SXB-1 in 5209, SXB-2 in backlog, SXB-3 completed. |
| 3aa8dd4d-e705-4ae5-aeca-97939d914ada | All Engineering (180) | Match. SXB-5 and SXB-6 in 5211, SXB-7 completed. |

For each preview, open the saved ID, choose the closing board above, and select **Verify sprint outcomes**. If the first observation has complete evidence, select **Recheck outcomes** to settle it. If completion remains Pending because Jira omits the current issue fields, consult the native completed-work report for that close. Enter the caller-visible numeric issue IDs and the report reference using **Use a completed-work report**, then recheck with the same evidence. Save the verification ID, UTC observation time, evidence sources, and exact outcome sets. Record a settled mismatch even if a later observation matches.

**Task 6 live acceptance complete.** The reported Site B replay ran on development v4.5.0 on 2026-11-28. Verification IDs below are the reported prefixes. Times are UTC.

| Saved preview prefix | Closing board | First observation | Recheck |
| --- | --- | --- | --- |
| a85297e3 | Mobile (181) | Pending, 130a78b5 at 14:12:28Z | Match, c0f76d3d at 14:12:39Z |
| 3aa8dd4d | All Engineering (180) | Pending, 969af82f at 14:13:18Z | Match, 2ce4dbd5 at 14:13:28Z |

Both matches agreed with the independent native outcome sets above. Both used automatic Jira evidence from the source sprint, destination sprint, both board backlogs, and current status and sprint fields for completion. Neither used operator-confirmed IDs. Both returned empty missing, unexpected, and changed ID sets.


## Fresh-fixture eligibility acceptance

**Passed on Site B development v4.6.0 on 2026-11-28**, using the standard resolver at source revision 4a1e8bf. Fresh Active (5212) contained SXB-9 (labeled, To Do), SXB-10 (unlabeled, To Do), and SXB-11 (labeled, Done). SXB-12 anchored Fresh Next (5213).

- Review showed **Ready to lock**. SXB-10 was the only issue in the changed-first section.
- Preview ffcd167c-5ebb-493f-a175-1745ba968a6f locked at 2026-11-28T14:56:32.272Z.
- Jira closed sprint 5212 from board 181 into 5213. The dialog showed 1 completed and 2 open. Native outcomes were SXB-9 in 5213, SXB-10 in backlog, and SXB-11 completed.
- Verification b2f7dc5a was Pending at 15:00:36Z. Recheck 1cb5a0ba returned Match at 15:00:50Z using automatic Jira evidence. The verification IDs are the reported prefixes.

Production validation and the Task 7 release matrix remain open.

## Task 7 release evaluation

Current production release as of 2026-12-09 is v3.3.0, deployed from `c61b815b24cc2ff5732b4178bcb644781effb629`. Repository revision `03ea9cede021d5e39cb12b6b31f6491a5f12ee8d` adds documentation and harness tests after that deployment. The original evaluation package used candidate `1869f778f83ccded16f4b0da16eee827afd99773`. The closure matrix and dated trials retain their original evidence scope. They do not establish 12 completed closures on v3.3.0.

The current workflow supports comparison, review, locking, reauthorized reopening, and post-close verification with caller-visible Jira evidence and supported single-project board filters. Distribution declares **Stores personal data? Yes**, confirmed on 2026-12-06. Status summaries use a Forge Frame, with the local and live evidence limits recorded below.

The 2026-12-09 audit passed 203 tests, typecheck, production Forge lint, and the local Chromium status-region test. Nine stress cases cover 200-issue pagination, 201/202 rejection, 43-board discovery, selected-pair destination checks, repeated and overlapping operations, the 240 KiB snapshot guard, and page-two 403/500 failures. The harness mocks Jira and storage. Its timings exclude real network latency, storage contention, and Forge quotas. [Stress tests](../tests/stress.test.ts)

**Scope exclusion, 2026-12-10.** Same-name future-sprint destinations are outside the supported scope. If Jira's native close dialog shows indistinguishable options, keep the active sprint open. Rename one of the future sprints so the intended destination has a unique name, then refresh the preview and confirm the destination before closing. F08 and H03 are excluded from supported evaluation scope. The matrix preserves their historical blocked results and records sprints 5230 and 5253 as left open. Live N02 remains **OPEN** on both sites, with harness evidence standing. Fresh independent-site installation, cold-admin timing and comprehension, the benchmark, and hands-on incumbent comparison remain unmet. Screen-reader playback and phone-width layout remain unverified. The 2026-12-09 minimatch finding is preserved below. Repository commit a4c0ad8 updates minimatch to 11.0.12. An AI evaluation audit is inapplicable because the predictor and verifier are deterministic.

**Dependency risk acceptance, 2026-12-10 (Anmol).** The full and production-only npm audits each reported six moderate findings rooted in `css-what@6.2.2`, covering selector delimiter handling and stack exhaustion during parsing or serialization. The only usage identified was Forge's build-time resource validator, which applies a fixed selector to local HTML. The review found no path from Jira data or user input to those selector functions. The patched release, `8.1.0`, falls outside both consumers' `^6.1.0` ranges. Anmol accepted the advisory risk because npm's proposed `@forge/bridge` downgrade from `7.4.0` to `5.5.0` poses a greater compatibility risk. Revisit when the Forge dependency chain updates and check whether it can resolve a patched release. A registry recheck on 2026-12-13 found that Forge Manifest 13.10.0 still depends on `cheerio@^1.2.0`, and the newest `cheerio-select` still requires `css-what@^6.1.0`. The audit still listed six moderate findings. [Selector handling](https://github.com/advisories/GHSA-4x64-245j-54h4), [parser](https://github.com/advisories/GHSA-2xp8-p559-r942), and [serializer](https://github.com/advisories/GHSA-9j36-46c5-8qff).

Historical release checks at candidate `1869f77` passed 171 tests and typecheck. Production Forge lint at that candidate required `MAJOR_VERSION_RULE` approval for the scope change, with zero errors and zero warnings. At deployed revision `1287da8`, lint with that approval subsequently reported no issues. These records apply to those revisions.

### Sealed held-out fixtures

**SEALED before tuning.** The four cases H01-H04 are fixed by the commit adding this section. The evaluator retains the answer sets during execution. Keep these fixtures out of tuning and never change predictions or expected sets after viewing their results. A failure stays in the log. If an owner later diagnoses or fixes a failure using a held-out case, that case is spent and cannot count as an unseen pass on a new build. Bind symbolic issue and sprint identifiers to actual Jira IDs on fixture creation and retain that mapping with the run.

For each fixture use its own disposable company-managed Scrum project named by the fixture key. Use the two filters shown below, ordered by Rank ascending, shared with the licensed non-admin evaluator. Map the same status IDs on both boards in this order: **To Do**, **In Progress**, **Done**. Every listed issue is a standard Task with no subtasks. Give each task exactly the labels shown. Put all rows in the one source sprint unless marked as an anchor. Create both sprints on the closing board (First or Second below) and confirm both dialogs offer the same destination by ID before locking. The anchor remains in the destination throughout and is excluded from the close's outcome sets. D = moves to destination, B = returns to backlog, C = completes. The table freezes the chosen close path. The opposite-path expectations below are also sealed for the paired benchmark.

| Fixture and coverage | First board filter | Second board filter | Closing board and source to future sprint names | Task key, status, labels | Locked expected sets |
| --- | --- | --- | --- | --- | --- |
| H01 Narrow close | `project = SHN AND labels = mobile ORDER BY Rank ASC` | `project = SHN ORDER BY Rank ASC` | First, H01 Active to H01 Next | SHN-1 To Do mobile; SHN-2 In Progress none; SHN-3 Done mobile; SHN-4 To Do mobile (anchor) | D {SHN-1}; B {SHN-2}; C {SHN-3} |
| H02 Overlapping filters | `project = SHO AND labels = mobile ORDER BY Rank ASC` | `project = SHO AND labels = platform ORDER BY Rank ASC` | Second, H02 Active to H02 Next | SHO-1 To Do mobile; SHO-2 In Progress platform; SHO-3 To Do mobile and platform; SHO-4 Done mobile and platform; SHO-5 To Do mobile and platform (anchor) | D {SHO-2, SHO-3}; B {SHO-1}; C {SHO-4} |
| H03 Same-name futures and broad close | `project = SHS AND labels = mobile ORDER BY Rank ASC` | `project = SHS ORDER BY Rank ASC` | Second, H03 Active to H03 Next, by the destination ID bound to SHS-4 | SHS-1 In Progress mobile; SHS-2 To Do none; SHS-3 Done mobile; SHS-4 To Do mobile (anchor) | D {SHS-1, SHS-2}; B {}; C {SHS-3} |
| H04 Genuine zero difference | `project = SHZ AND labels = mobile ORDER BY Rank ASC` | `project = SHZ ORDER BY Rank ASC` | First, H04 Active to H04 Next | SHZ-1 To Do mobile; SHZ-2 In Progress mobile; SHZ-3 Done mobile; SHZ-4 To Do mobile (anchor) | Both paths D {SHZ-1, SHZ-2}; B {}; C {SHZ-3}. Expect Ready with zero differences. |

| Fixture | Opposite board | Expected sets |
| --- | --- | --- |
| H01 | Second | D {SHN-1, SHN-2}; B {}; C {SHN-3} |
| H02 | First | D {SHO-1, SHO-3}; B {SHO-2}; C {SHO-4} |
| H03 | First | D {SHS-1}; B {SHS-2}; C {SHS-3} |
| H04 | Second | D {SHZ-1, SHZ-2}; B {}; C {SHZ-3} |

H03 also creates a second future sprint named **H03 Next**, with SHS-5 (standard Task, To Do, label mobile) as its sole anchor. Record both distinct future sprint IDs and use the native dialog position established by the disposable setup and independently confirmed membership. If the operator cannot distinguish the intended selection, record a blocked trial and keep the sprint open.

### Native closure matrix

Each F case is a fresh copy of the judge guide sample with a unique disposable project and new IDs. Refer to issues by role below and record actual IDs before capturing. The sample roles are M (Mobile unfinished), A (API unfinished), and C (Mobile finished). Controls can be used for tuning before the candidate freeze. Once tuning stops, restart the release matrix on one identified build. In every row write the predicted sets at the pre-close lock, then inspect destination membership, backlog placement and completed work separately in native Jira. The post-close app check is a separate observation. Keep all stable mismatches and log any exclusions or Pending result. A trial with incomplete evidence cannot satisfy the exact-set gate.

Sites A and B below are allocations for the later run using two installs of the same distributed build. L means the site-specific licensed non-admin with both boards, filters and all sample issues visible. Record actual site alias, account role, permission boundaries and any restrictions. In the ID column N = narrow, W = broad. Enter numeric closing board, source and destination IDs for every completed row. The fixture descriptions supply planned expectations. Record the app's actual locked output separately under Expected sets, even if different. The evidence column records reported trial verdicts. Pending detail cells indicate that the underlying case records were not supplied for this update.

| Trial / fixture variant | Build | Capture UTC | Install / access | Closing board / source to target IDs | Expected sets (planned, then locked) | Observed D / B / C sets | Evidence refs | Limits / exclusions | Mismatches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F01 sample narrow | Pending | Pending | A / L | N, IDs pending | D M / B A / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F02 sample broad | Pending | Pending | B / L | W, IDs pending | D M,A / B empty / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F03 sample narrow, add an unlabelled To Do Task X to active sprint | Pending | Pending | A / L | N, IDs pending | D M / B A,X / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F04 sample broad, set M to In Progress before capture | Pending | Pending | B / L | W, IDs pending | D M,A / B empty / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F05 sample narrow, add Mobile label to A after first review, then refresh and lock | Pending | Pending | A / L | N, IDs pending | D M,A / B empty / C C; Ready zero; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F06 sample broad, move A to In Progress after first review, then refresh and lock | Pending | Pending | B / L | W, IDs pending | D M,A / B empty / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F07 distinct partial filters per recipe below, close First | Pending | Pending | A / L | First, IDs pending | D M,X / B A / C C; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| F08 sample narrow with a same-name future decoy and independent ID confirmation | Pending | Pending | B / L | N, IDs pending | D M / B A / C C; decoy anchor excluded; lock pending | Pending | **BLOCKED** (reported) | Indistinguishable native F08 Next options. Sprint 5230 remains open. | Pending |
| H01 sealed narrow | Pending | Pending | B / L | First, IDs pending | D SHN-1 / B SHN-2 / C SHN-3; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| H02 sealed overlap | Pending | Pending | A / L | Second, IDs pending | D SHO-2,SHO-3 / B SHO-1 / C SHO-4; lock pending | Pending | **PASS** (reported) | Pending | Pending |
| H03 sealed same-name broad | Pending | Pending | B / L | Second, IDs pending | D SHS-1,SHS-2 / B empty / C SHS-3; lock pending | Pending | **BLOCKED** (reported) | Indistinguishable native H03 Next options. Sprint 5253 remains open. | Pending |
| H04 sealed zero | Pending | Pending | A / L | First, IDs pending | D SHZ-1,SHZ-2 / B empty / C SHZ-3; lock pending | Pending | **PASS** (reported) | Pending | Pending |


For F07, use the sample project filter narrowed to the Mobile label on First and to label platform on Second. M has both labels, A has only platform, C has both labels. Add X in To Do with only the Mobile label. Give the destination anchor both labels. M and A remain To Do and C remains Done.

Evidence references should identify the locked prediction, board filter and mappings, native close dialog, independently inspected Jira destination/backlog/completed records, and app verification ID and evidence source. Enter UTC capture time in its own column. In Evidence refs, record distinct UTC lock, native close and observation timestamps alongside the evidence identifiers. For a stable discrepancy, record the exact missing, unexpected and changed IDs. A fresh trial requires new source and destination IDs. The already-closed Dec 9 fixtures are evidence for that gate only.

### Negative and access matrix

Run every case on both release installs with the licensed fixture caller and an administrator or second licensed account appropriate to the test. Record each account's actual access and test lane separately. Rows have no planned native closure. Log an attempted board and selected sprint IDs only in the authorized test log. Use sanitized evidence that does not reveal inaccessible keys or counts. Avoid injecting failures into a shared production site. If a fault can only be induced in a disposable harness, record the harness/build and leave the live-production evidence open.

| Case / fixture-version | Capture UTC | Install / access | Board and sprint IDs | Expected behavior | Actual sets/state | Evidence refs | Limits / mismatch |
| --- | --- | --- | --- | --- | --- | --- | --- |
| N01 sample, board or filter denied | Pending | A and B / limited caller | Pending | Fail closed. No membership inferred from denial or ambiguous empty response. No closure. | **PASS** on both production sites (reported). | Pending | Pending |
| N02 sample with a second Jira API page, then a failed page read | Pending | A and B / L, controlled fault | Pending | Incomplete. No partial comparison or lock. No closure. | **PASS** in harness. Page two HTTP 500 returned Incomplete (page-failed), with zero rows, locking disabled, and no storage write. | [N02 resolver test](../tests/jira-capture.test.ts) | Live N02 **OPEN** on both sites. |
| N03 sample with conflicting or unmapped status mapping | Pending | A and B / L | Pending | Incomplete or explicitly unresolved. No lock or closure on unsupported inputs. | **PASS** on both production sites (reported). | Pending | Pending |
| N04 sample with a relevant unfinished subtask | Pending | A and B / L | Pending | Subtask-dependent outcome withheld and lock blocked. No closure. | **PASS** on both production sites (reported). | Pending | Pending |
| N05 sample, revoke one saved issue or filter after capture | Pending | A and B / L then restricted; separate account control | Pending | Reopen suppressed. No saved keys, IDs, counts or observation details. Restore permission and confirm authorized reopen. No closure. | **PASS** on both production sites (reported). | Pending | Pending |
| N06 sample, recent status or membership edit after review | Pending | A and B / L | Pending | Old lock refused as Stale or Incomplete. Refresh from settled evidence. No closure. Check post-close Pending handling separately using the first verification observations for F01 and F02. Link those closure rows. | **PASS** on both production sites (reported). | Pending | Pending |

### N02 live failure assessment

On 2026-12-07, the assessment found no safe, deterministic way to make Jira return HTTP 500 specifically on page two for the deployed v3.3.0 app. Forge makes the continuation request server-side, beyond browser request interception. Permission changes cannot reliably isolate page two. The harness evidence stands, and live N02 remains **OPEN** on Sites A and B.

An optional, separately authorized follow-up would use a compatible development installation and a disposable open sprint with 51 caller-visible issues. Let page one reach Jira normally and inject a single HTTP 500 only for that sprint's continuation request at the local tunnel transport boundary. Record the result as live-site fault injection. Production evidence would require an actual Jira continuation failure correlated with the app result. [Forge tunneling](https://developer.atlassian.com/platform/forge/tunneling/)

### SER destination eligibility follow-up

**PASS on Site B production v3.1.0.** The original v3.0.0 trial used boards `216` and `217`, filters `10238` and `10239`, and active sprint `5257`. SER-1 was labeled To Do, SER-2 was unlabeled To Do, SER-3 was labeled Done, and SER-4 was the labeled future-sprint anchor. Selecting the active sprint returned **Incomplete** (`destination-unverified`), with destination selection, Review, and Lock disabled. The active sprint was left open.

The standard resolver checks destination eligibility during `listChoices`, before it reads issue membership for a comparison. F01 and F02 passed with the planned narrow/broad filter pair and the same split-membership pattern. H04 passed with all active issues on both boards. The reported passes establish those outcomes. The trial matrix has no caller-scoped response records for a field-by-field comparison with SER.

The follow-up REST evidence reported filter `10238` as `project = SER` and `10239` as `project = SER AND labels = sprint-exit-mobile`. Both boards map to project `10214` with matching status mappings `10000 / 3 / 10002`. Both board sprint lists include active `5257` and future `5260` with origin board `216`. SER-4's issue sprint field reports only future sprint `5260` with `boardId: 216`. The live chooser still reported `destination-unverified`.

The [resolver tests](../tests/jira-capture.test.ts) now use those reported values. With modeled HTTP 200 direct sprint responses that match the lists, the chooser offers `5260`, review is Ready, and only SER-2 changes destination. Labeling SER-2 keeps the review Ready with zero differences and causes the old lock to return Stale (`inputs-changed`) without a storage write. A single-project `IN` filter, a missing future entry, a conflicting direct future origin, and a modeled direct response with only an issue-style `boardId` all return `destination-unverified`.

The same reason can follow an unreadable or invalid saved filter, a filter outside the supported single-project form, missing or conflicting project evidence, a future sprint missing from either board list, or a direct future-sprint read that fails the state or origin checks. The active sprint's origin can also fail eligibility if it is outside the selected board pair. A conflict between the direct and listed active-sprint states or origins instead surfaces as `inputs-changed`.

The affected caller subsequently confirmed HTTP 200 from the direct sprint endpoint for `5257` (**SER Sprint 1**, active) and `5260` (**SER Sprint 4**, future), with matching IDs and `originBoardId: 216` on both. These values satisfy the direct sprint decoder and rule out the modeled missing-origin and conflicting-origin cases for those reads.

The 2026-12-03 10:55 UTC retest (minute-level timestamps, approximately three seconds elapsed) again left the destination blank with `destination-unverified` and Review and Lock disabled. No labels changed, no lock was attempted, and the sprint stayed open. The browser view did not expose the Forge invocation ID or console/network details. The production logs query around that timestamp yielded no resolver evidence. The reported duration is below the resolver's 22-second deadline.

The Site B follow-up returned successful JSON from `/rest/agile/1.0/board/216/project/full` and `/rest/agile/1.0/board/217/project/full`. Both report `id: "10214"`, `key: "SER"`, and `projectTypeKey: "software"` and omit `style`. The browser view did not expose the numeric HTTP status. This response shape triggers the resolver's direct project check at `/rest/api/3/project/10214`. The resolver requires a matching project ID, a software project type, and `style: "classic"` on that read. With the reported board responses, the harness offers `5260` when the modeled direct project response supplies classic style. It returns `destination-unverified` when the modeled direct response also omits style.

The affected session's direct project read returned successful JSON with `id: "10214"`, `key: "SER"`, `style: "classic"`, `projectTypeKey: "software"`, and `simplified: false`. The browser did not expose the numeric status. The fields corroborate the board responses. With those fields and modeled successful responses throughout the invocation, the SER harness still offers `5260`.

The same Site B caller's board discovery response reports `total: 43`, `isLast: true`, and 43 values. The browser view did not expose the numeric HTTP status. The regression fixture uses that count and models each board as requiring a project read plus direct project corroboration, consistent with the two observed SER boards. Before the change, the board-pair selection offered `5257`. After selection, the 100th Jira read verified `5257` and the resolver could not request `5260`. The chooser returned `destination-unverified` with no destination choices. The full per-board call cost of the deployed invocation was outside the live evidence.

The fix keeps the full board list for the picker. After a pair is selected, the resolver verifies only those boards' project scope and sprint choices. Both boards still need to appear in Jira's Scrum board list, and the filter, sprint listing, and direct sprint checks remain required. In the 43-board regression, the chooser now offers **SER Sprint 4** (`5260`), and the UI still allows switching to another board from the original list. The seven approved SER commits were pushed by fast-forward to `main` at `7f5c7c82dccfab6534f6ebcb5793f3b3a3a6f953`. Forge deployed production v3.1.0 on 2026-12-04 at 07:45:48 UTC.

During the reported Site B live retest on **2026-12-04, 07:54–07:56 UTC**, destination `5260` was selectable and the comparison returned **Ready**. SER-2 was predicted to move to the destination from All Engineering and return to the backlog from Mobile. After the `sprint-exit-mobile` label was added to SER-2, attempting to lock the old review returned **Stale**. Refreshing returned **Ready** with zero differences. **SER Sprint 1** (`5257`) was left open.

### Native baseline benchmark

Use the four sealed fixtures H01-H04 as the four unseen benchmark cases. Run the timed predictions before their native closures. A separate evaluator controls the specs and expected sets. Both operators get the same initial inputs and no access to the sealed answers or each other's work. Use the same fixture for both predictions and keep its Jira state unchanged until both have recorded their answers. A competent native Jira operator may use both boards, Complete Sprint dialog (cancel before commit), Issue Navigator, saved filters and column settings. The app operator gets the same Jira permissions and the installed app. Counterbalance workflow order across cases.

Score both predicted paths against the sealed per-board expectations and use each corresponding H-row native closure to independently verify the chosen close path. The opposite path is a sealed expectation and has no separate native close in this 12-closure protocol. Record any difference between the sealed expectation and observed native Jira as an evaluation gap and retain both records.

Start the timer when the operator receives board and sprint IDs. Stop when they submit complete per-board issue outcomes and flag changed destinations, or record the timeout. Record each distinct deliberate lookup as one inspection under either workflow, including issue detail, board/filter/column settings, issue lists, dialogs and checking a prediction view. Record actions as they occur and apply the same counting rule to both workflows. Score incorrect destinations by issue ID and board against the recorded reference sets, with independent observations for the chosen close path. Count omissions separately. Pass requires zero missed changed destinations and strictly fewer manual inspections than the native workflow in each nontrivial case. Publish elapsed time and incorrect destinations for both workflows even when the pass condition fails. Marketplace/DiViM findings remain a separate comparison.

| Case | Fixture/version and scope | Native seconds / incorrect / inspections | App seconds / incorrect / inspections | Missed changed IDs | Evidence / verdict |
| --- | --- | --- | --- | --- | --- |
| B01 / H01 narrow | Pending | Pending | Pending | Pending | Pending |
| B02 / H03 broad and repeated name | Pending | Pending | Pending | Pending | Pending |
| B03 / H02 overlap | Pending | Pending | Pending | Pending | Pending |
| B04 / H04 zero difference | Pending | Pending | Pending | Pending | Pending |

### New administrator trial

Use a new administrator on an independent disposable site with the shared production link, a licensed Jira caller and the [cold setup guide](judge-setup.md). No coaching. Record the build, permission roles and setup elapsed time from opening the link until the sample is ready. Budget at most 15 minutes. Start a second clock at the requested sample issue change and stop at independently verified post-close results. Require change, refresh, lock, native close and independent verification in under five minutes. Record interventions, app verification result, both durations and the exact observed sets. Ask which board changed the issue's destination and what visibility limit applies to the result. Record their answers and any misunderstandings.

### Gate audit and open work

| Gate | Status and evidence |
| --- | --- |
| Production installation and health | Production v3.5.0 is deployed and Sites A and B were up to date in Forge CLI. Production UI deletion remains unverified. [Deployment and development deletion evidence](release-evidence.md#production-v350--2026-12-13). The 2026-12-07 Site B SER recheck passed Ready and the comparison table. Earlier v2.1.0 health on two sites and the v3.0.0 production smoke (preview `31829c52`, Match `aabb89e6`) are historical. A fresh independent-site install remains **OPEN**. |
| Judge sharing link | Regeneration **DONE** in Developer Console on 2026-12-03. Regeneration disabled the old link. The new link loaded the Sprint Exit **For Jira** install flow without error, with **Get app** and Sites A and B as choices. The check ended before any install, upgrade, or uninstall. |
| Dec 9 board-dependent prediction and native agreement | Passed on both recorded Site B development closures. The summary-edit exercise did not change outcome inputs and the fixture rejected a legitimate status variation. Those limitations remain. |
| Setup and familiarity | The prior second fixture took 7m26s with parallel sprints enabled. The cold-admin trial remains **OPEN**, including setup time, the under-five-minute flow, and comprehension answers. |
| Pre-close UI and permission checks | Historical happy, zero-difference, stale retry and retained-detail suppression checks are recorded above. N01 and N03–N06 **PASS** on both production sites. N02 **PASS** in the harness. Live N02 remains **OPEN** on both sites. |
| Post-close verification | Task 6 live acceptance passed on both stored predictions with automatic Jira evidence. Native rendered accessibility was outside that replay. The two-read rule is an intentional, stricter deviation from the plan. Verification requires two consecutive complete observations with matching signatures before settling a result. The plan also allowed explicit independent confirmation to establish stability. Operator-confirmed completion evidence can contribute to an observation, but does not bypass the two-read rule. [Verification implementation](../src/verification/record.ts#L348) |
| Destination eligibility on fresh fixtures | Historical Site B development v4.6.0 fresh-fixture review, lock, native close and automatic verification passed. SER production v3.1.0 subsequently passed destination eligibility, stale lock refusal and zero differences. Site B v3.3.0 Ready and table recheck passed. A fresh independent-site install remains open. See the closure matrix for ten reported passes and the historical blocked results for the two now-excluded same-name cases. |
| Release closure matrix and benchmark | F01–F07 and H01/H02/H04 have reported passes, with required evidence fields still pending in the matrix. F08 and H03 are **OUT OF SCOPE** as of 2026-12-10. Their historical blocked results remain in the matrix. The paired benchmark remains **BLOCKED**. |
| Incumbent check | DiViM vendor documentation review recorded. Hands-on prospective comparison and competitive conclusion remain pending. |
| Release checks | The 2026-12-09 audit at `03ea9ce` passed 203 tests, typecheck, production Forge lint, and the local Chromium status test. Production and full dependency audits each reported one low-severity minimatch advisory. The audit finding applies to the checked revision. |
| Accessibility and layout | Local Chromium exposed a polite, atomic Frame status region. Site B v3.3.0 showed changing hidden announcement text. Jira snapshot live attributes, screen-reader playback, and phone-width layout remain unverified. |
| Feature freeze and package | Dec 15 freeze, under-five-minute demo, and any later authorized release activity remain pending. Dec 18 is the plan target for eligible submission only. |

At the 2026-12-03 link regeneration, Developer Console showed **Sharing with anyone**, company **Sprint Exit**, a privacy-policy link, and **Stores personal data? No**. The deployment shown at that time was **2026-11-28 15:12:47 UTC**. [Support profile](https://github.com/Anmols243)

On **2026-12-06**, the owner confirmed that Developer Console Distribution was corrected to **Stores personal data? Yes** for production v3.1.0. The updated policy discloses the caller's Atlassian account ID, Jira metadata and predictions, verification history, and optional report text in Forge storage. Records still have no automatic expiry. That release predated owner deletion. The privacy correction used the existing judge link. The December 13, 2026 update covers the owner deletion control shipped in v3.5.0. [Updated privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38)

### Status announcement accessibility

On 2026-12-07, the Site B SER check on production v3.2.0 found the Ready text, labels, and comparison table in Jira's accessibility tree. The native status Box appeared as plain text without a live role. Local Forge reconciliation retained the role prop, so the failure is at the native Jira rendering boundary. The exact host mapping is unverified. UI Kit does not expose a programmatic focus API for its Heading component. [Forge UI overview](https://developer.atlassian.com/platform/forge/ui-kit/overview/)

Production v3.3.0 (`c61b815b24cc2ff5732b4178bcb644781effb629`) uses one Forge Frame for status announcements. Only summary text travels through Forge Bridge, with issue details, IDs, and counts omitted. The native inputs, tables, and guard behavior remain in UI Kit. [Forge Frame](https://developer.atlassian.com/platform/forge/ui-kit/components/frame/)

On 2026-12-07, the live Site B SER recheck on v3.3.0 passed for Ready and the comparison table. The hidden announcement text inside the Frame changed with the app state. The Jira snapshot did not expose role or `aria-live` attributes, so live status semantics remain unverified. A separate headless Chromium test using a local Forge Bridge stub exposed a persistent `status` node with `live=polite` and `atomic=true`. Screen-reader playback in Jira remains unverified. [Browser test](../tests/status-frame-browser.mjs)
