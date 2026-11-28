# Native Jira comparison results

Use two equivalent disposable Site B fixtures. Record and lock each prediction before the Jira operator closes the sprint. Add or edit one supported issue in either run and refresh before locking. Record decimal Jira IDs and UTC timestamps. Verify the observed destination, backlog, and completed sets independently in Jira. Record the verification source with each set.

## Site B comparison exercise

Anmol reported these results from Site B development v4.2.0 at `2cf8728`, using the licensed non-admin fixture caller and active sprint `5208`. Preview references are the reported ID prefixes.

| Check | Fixture and caller scope | Expected | Observed and evidence |
| --- | --- | --- | --- |
| Happy path | Mobile `181`, All Engineering `180`, future `5209` | Ready with changed rows followed by all visible rows | Passed. Locked preview `d299f520`. |
| Zero differences | Add `sprint-exit-mobile` to SXB-2 so both boards see all three issues | Ready with no changed rows and locking available | Passed on retest. "No visible issue changes destination." Lock `b50b6dd2` and its reopen both retained the zero result. |
| Stale input | Change Jira inputs after review and then lock the original review | Refuse the lock and display "Stale preview" when the supported, caller-verified inputs differ | Lock was refused and nothing was saved. v4.2.0 showed a generic Incomplete message. The resolver and UI regressions cover the fix. Live wording retest pending. |
| Permission loss | Reopen with reduced access, then restore it | Suppress saved details while access is denied | Passed. Reopen returned Unavailable with no keys or counts. Restored access returned Fresh on reopen `f2fda2b7`. |

The fixture was restored. Sprint `5208` remained active and no sprint was closed during this exercise.

To retest the stale warning, review the original fixture, then move SXB-1 from To Do to Done in Jira. Use the original review to attempt a lock. Expect **Stale preview**, no rows, and no new preview ID. Return SXB-1 to To Do and review again.

## Second Site B fixture for the All Engineering close path

Reuse the disposable company-managed Scrum project `SXB` (ID `10202`) and its Scrum boards, SXB All Engineering (`180`) and SXB Mobile (`181`). Keep the shared filters `project = SXB ORDER BY Rank ASC` and `project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC`, respectively. Keep identical To Do, In Progress, and Done status mappings in that order. Reuse the licensed non-admin SXB Member with access to both shared filters.

1. Create **SXB Gate Broad Active** and **SXB Gate Broad Next** on All Engineering. Use new sprint IDs. Start Gate Broad Active when Jira permits it and leave Gate Broad Next in Future.
2. Create three new standard Tasks with no subtasks in Gate Broad Active. Create the fourth Task in Gate Broad Next only. Record the actual keys and numeric issue IDs.

| Issue summary | Sprint | Status | Label | Expected on Mobile |
| --- | --- | --- | --- | --- |
| Gate Broad Mobile unfinished | Gate Broad Active | To Do | `sprint-exit-mobile` | Yes |
| Gate Broad API unfinished | Gate Broad Active | To Do | none | No |
| Gate Broad Mobile done | Gate Broad Active | Done | `sprint-exit-mobile` | Yes |
| Gate Broad Future anchor | Gate Broad Next | To Do | `sprint-exit-mobile` | Yes |

3. As the sprint operator, open the native Complete Sprint dialog for Gate Broad Active on each board. Verify that the exact Gate Broad Next ID is selectable in both and cancel both dialogs. Record those observations and the two sprint IDs before registration.
4. Register the observed pair and the three active issue IDs in role order using the Forge development runtime variable `SITE_B_SECOND_FIXTURE`. Substitute the actual Jira IDs for the five uppercase placeholders in this command. Deploy the development comparison handler afterward. [Forge variable deployment reference](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/)

~~~powershell
forge.cmd variables set --environment development SITE_B_SECOND_FIXTURE 'ACTIVE_ID:FUTURE_ID:MOBILE_UNFINISHED_ID:API_UNFINISHED_ID:MOBILE_DONE_ID'
~~~

5. As the licensed caller in **Task 5 Comparison**, select Mobile `181`, All Engineering `180`, and the newly registered pair. Verify both boards include the labeled active Tasks, only All Engineering includes the API Task, and the future anchor is absent from the active results. Expect Ready with the API Task as the only changed row. Lock and record the prediction before the separate native gate. The second fixture's Jira IDs and live results are pending.

The development resolver checks the actual board filters, column mappings, sprint origins and states, statuses, and exact issue membership. A caller cannot register a pair through the UI. Without a valid registration, the second pair is unavailable for review. The original `5208` / `5209` fixture remains available for the Mobile gate and the zero-difference retest.

## Native close paths

| Closing path | Build, caller scope, fixture, setup duration | Active and destination sprint IDs | Changed input and affected issue IDs | Prediction ID, capture and lock timestamps | Native close timestamp |
| --- | --- | --- | --- | --- | --- |
| Mobile | | | | | |
| All Engineering | | | | | |

| Closing path | Outcome | Predicted issue IDs | Independently observed issue IDs | Evidence source and observation timestamp | Match or mismatch |
| --- | --- | --- | --- | --- | --- |
| Mobile | Selected destination | | | | |
| Mobile | Backlog | | | | |
| Mobile | Completed | | | | |
| All Engineering | Selected destination | | | | |
| All Engineering | Backlog | | | | |
| All Engineering | Completed | | | | |

## Native dialog and incumbent check

Try Sprint Automation first. Evaluate the same prospective two-board decision with the same access and inputs. Record unavailable trials with their reason.

| Workflow | Setup and permissions | Inputs, elapsed time and manual inspections | Prospective issue-level result | Evidence or unavailable reason |
| --- | --- | --- | --- | --- |
| Jira Complete sprint dialog | | | | |
| Sprint Automation (DiViM) | Vendor documentation review | Per-board destination configuration for automatic start, close, and rollover. Automation logs record actions after they run. | The reviewed documentation showed no prospective two-board per-issue comparison. | Hands-on trial, time, and manual inspections are unrecorded. [DiViM app documentation](https://www.divim.io/sprint-automation-documentation/) and [automation log documentation](https://www.divim.io/sprint-automation-smarter-logs-sort-memory-csv-json-export-and-a-fuller-audit-trail/). |

## Gate decision

Pass requires a board-dependent destination change, exact agreement on supported stable issues in both runs, and setup within 15 minutes. Record limitations, excluded or still-changing issues, and every stable mismatch. Stop the competitive bid if the stable prediction disagrees with native outcomes, setup cannot reasonably meet 15 minutes, or an incumbent answers the same decision with comparable effort.

| Board-dependent issue IDs | Exact agreement across both paths | Setup duration | Incumbent finding or evidence gap | Decision and rationale |
| --- | --- | --- | --- | --- |
| | | | | |
