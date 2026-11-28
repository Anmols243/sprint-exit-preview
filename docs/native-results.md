# Native Jira comparison results

Use two equivalent disposable Site B fixtures. Record and lock each prediction before the Jira operator closes the sprint. Add or edit one supported issue in either run and refresh before locking. Record decimal Jira IDs and UTC timestamps. Verify the observed destination, backlog, and completed sets independently in Jira. Record the verification source with each set.

## Site B comparison exercise

Anmol reported these results from Site B development v4.2.0 at `2cf8728`, using the licensed non-admin fixture caller and active sprint `5208`. Preview references are the reported ID prefixes.

| Check | Fixture and caller scope | Expected | Observed and evidence |
| --- | --- | --- | --- |
| Happy path | Mobile `181`, All Engineering `180`, future `5209` | Ready with changed rows followed by all visible rows | Passed. Locked preview `d299f520`. |
| Zero differences | Add `sprint-exit-mobile` to SXB-2 so both boards see all three issues | Ready with no changed rows and locking available | Passed on retest. "No visible issue changes destination." Lock `b50b6dd2` and its reopen both retained the zero result. |
| Stale input | Change Jira inputs after review and then lock the original review | Refuse the lock and display "Stale preview" when the supported, caller-verified inputs differ | Lock was refused and nothing was saved. v4.2.0 showed a generic Incomplete message. Anmol reported that the live stale-warning retest passed on Site B development v4.3.0 on 2026-11-28. |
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

Anmol reported the two Site B native closures and both post-close reopen checks on **2026-11-28**. Each prediction was locked before its native Jira close. The UTC timestamps below are the lock timestamps. Separate capture, close, and observation timestamps were not supplied.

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
