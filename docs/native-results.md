# Native Jira comparison results

Use two equivalent disposable Site B fixtures. Record and lock each prediction before the Jira operator closes the sprint. Add or edit one supported issue in either run and refresh before locking. Record decimal Jira IDs and UTC timestamps. Verify the observed destination, backlog, and completed sets independently in Jira. Record the verification source with each set.

## Site B comparison exercise

| Check | Fixture and caller scope | Expected | Observed and evidence |
| --- | --- | --- | --- |
| Happy path | | Ready with changed rows followed by all visible rows | |
| Zero differences | | Ready with no changed rows and locking available | |
| Stale input | | Old review cleared or lock refused after decision inputs change | |
| Permission loss | | Saved details suppressed when a selected issue becomes inaccessible | |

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
| Sprint Automation | | | | |

## Gate decision

Pass requires a board-dependent destination change, exact agreement on supported stable issues in both runs, and setup within 15 minutes. Record limitations, excluded or still-changing issues, and every stable mismatch. Stop the competitive bid if the stable prediction disagrees with native outcomes, setup cannot reasonably meet 15 minutes, or an incumbent answers the same decision with comparable effort.

| Board-dependent issue IDs | Exact agreement across both paths | Setup duration | Incumbent finding or evidence gap | Decision and rationale |
| --- | --- | --- | --- | --- |
| | | | | |
