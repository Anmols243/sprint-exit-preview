# Task 2 Site B validation

Use Sprint Exit development v3.1.0 installed through Forge on one-atlas-qaax.atlassian.net. Open **Task 2 Capture Dev** from an accessible disposable Jira project and enter the four numeric IDs. Keep the caller signed in as a licensed non-admin. The page records the capture state, reason codes, and HTTP results per attempted route. A 200 row records a response, and the capture code separately checks its contents and pagination.

## Disposable fixture

1. Create a company-managed Scrum project named **Sprint Exit Site B Lab** with key **SXB**. If a new Jira project automatically provides a broad Scrum board, rename it **SXB All Engineering**. Save its shared filter as `project = SXB ORDER BY Rank ASC`.
2. Create **SXB Mobile** as a Scrum board from the saved filter `project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC`. Share both filters with the fixture project as appropriate for the control. Use the same To Do, In Progress, and Done status IDs in the same ordered columns on both boards.
3. Create **SXB Shared Active** on the broad board with exactly three standard Tasks and no subtasks. Use **Mobile unfinished** (To Do, label `sprint-exit-mobile`), **API unfinished** (To Do, no Mobile label), and **Mobile done** (Done, label `sprint-exit-mobile`). Start that sprint.
4. Create **SXB Shared Next** on the broad board as the future destination. Add one separately labeled Mobile Task to anchor it on both boards. Keep the task out of the active sprint. If useful for the negative test, create an empty board-local future control. Record the exact IDs and native choices. In each board's Complete sprint dialog, verify the shared destination is selectable and cancel the dialog.
5. Give the separate Jira User caller Browse Projects on SXB and read access to both filters for the permitted run. Reserve a separate, disposable project page that remains accessible in the denied run, so the caller can run the probe targeting SXB even after its access is restricted. Use a separate administrator session to change and restore test grants. The caller needs no sprint-management permission for the app's reads.

## Record evidence

Record capture time, caller role, and test fixture IDs. In the permitted case the independently expected membership is all three IDs on All Engineering and only the two labeled IDs on Mobile. Use IDs for the comparison.

| Case | Setup or observation | Expected capture |
| --- | --- | --- |
| Permitted | Both native dialogs offer the same future ID. Compare the sprint-wide set and both intersections with Jira. | Ready with the sprint-wide issue IDs and the issue IDs for each board if all caller reads agree. |
| Denied board | Revoke the caller's access to a fixture board or its filter while keeping the launch project accessible. Record the failing route's 401, 403, or 404 and restore access after the run. | `Incomplete / route-denied`. |
| Filtered route | Hold actual fixture records fixed. Compare caller results to the permitted baseline. Record any observed 200 with missing required board/sprint evidence. A 200 empty board intersection alone cannot distinguish filtering from an empty board. | `Incomplete / membership-unverified` for an unverified empty intersection, or the applicable missing-evidence code. If Jira returns an explicit denial, record the filtered case as pending. |
| Mapping mismatch | Change a mapping on Mobile while keeping the final column valid and the broad board unchanged. Restore the mapping after the check. | `Incomplete / mapping-mismatch`. |
| Destination absent | Use the numeric ID of an existing, readable future control sprint that one board does not offer. Verify both dialogs and cancel them. | `Incomplete / destination-unverified` when the selected ID is missing from a board's eligible candidate list or trusted evidence. |

On Nov 28, Anmol confirmed that both Site B native dialogs offered future sprint 5209 for active sprint 5208, with boards 180 and 181 on project 10202. The development resolver binds this observation to the Site B installation and exact selection. To rerun, enter Mobile board 181, All Engineering board 180, active sprint 5208, and future sprint 5209. A Ready report must contain the Jira-read numeric issue IDs for SXB-1/2/3 on All Engineering and SXB-1/3 on Mobile. The capture checks the saved filters from the fixture, ordered columns, the sprint origins, and the caller-read To Do / To Do / Done baseline. If project details are incomplete, the development report identifies the scope check that used the verified SXB project evidence. The earlier v3.0.0 report with nine HTTP 200 responses does not identify that check. Record the v3.1.0 diagnostics and exact numeric membership IDs from the caller rerun. Raw Jira responses stay on the server. The demo projects MOBL, PLAT, and TD supply no evidence for this fixture.
