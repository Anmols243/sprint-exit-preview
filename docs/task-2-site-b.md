# Site B capture and snapshot validation

The Task 2 capture evidence below was collected with Sprint Exit development v3.1.0 installed through Forge on one-atlas-qaax.atlassian.net. Open **Task 2 Capture Dev** from an accessible disposable Jira project and enter the four numeric IDs. Keep the caller signed in as a licensed non-admin. The page records the capture state, reason codes, and HTTP results per attempted route. A 200 row records a response, and the capture code separately checks its contents and pagination.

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
| Filtered route | Hold actual fixture records fixed. Compare caller results to the permitted baseline. Record any observed 200 with missing required board/sprint evidence. A 200 empty board intersection alone cannot distinguish filtering from an empty board. | `Incomplete / active-sprint-unverified` if the active sprint is missing from either board list. `Incomplete / membership-unverified` if both lists confirm the sprint but an issue intersection returns HTTP 200 and is empty without corroborating evidence. |
| Mapping mismatch | Change a mapping on Mobile while keeping the final column valid and the broad board unchanged. Restore the mapping after the check. | `Incomplete / mapping-mismatch`. |
| Destination absent | Use the numeric ID of an existing, readable future control sprint that one board does not offer. Verify both dialogs and cancel them. | `Incomplete / destination-unverified` when the selected ID is missing from a board's eligible candidate list or trusted evidence. |

On Nov 28, Anmol confirmed that both Site B native dialogs offered future sprint 5209 for active sprint 5208, with boards 180 and 181 on project 10202. The development resolver binds this observation to the Site B installation and exact selection. To rerun, enter Mobile board 181, All Engineering board 180, active sprint 5208, and future sprint 5209. A Ready report must contain the Jira-read numeric issue IDs for SXB-1/2/3 on All Engineering and SXB-1/3 on Mobile. The capture checks the saved filters from the fixture, ordered columns, the sprint origins, and the caller-read To Do / To Do / Done baseline. If project details are incomplete, the development report identifies the scope check that used the verified SXB project evidence. The v3.1.0 rerun diagnosed missing project style on both boards, which the v3.0.0 aggregate report could not identify. Raw Jira responses stay on the server. The demo projects MOBL, PLAT, and TD supply no evidence for this fixture.

## Live acceptance — complete

Anmol reported these Site B results from development v3.1.0 at tested revision `c896d7c534554214a9bb5cc80c3f307f9a9198d2`. The licensed non-admin caller ran the probe from **MSD → Task 2 Capture Dev**. Anmol verified the signed-in account before each switch.

| Case | Observed result |
| --- | --- |
| Permitted | **Ready**. Sprint-wide IDs `66400, 66401, 66402`. All Engineering (180) IDs `66400, 66401, 66402`. Mobile (181) IDs `66400, 66402`. Both boards reported `board-project-style-missing / verified-fixture`. All 28 routes returned HTTP 200. |
| Destination absent | Future sprint 5207 returned `Incomplete / destination-unverified`. All 12 routes returned HTTP 200. |
| Mapping mismatch | Swapping In Progress and Done on Mobile returned `Incomplete / mapping-mismatch`. The original mapping was restored and verified. |
| Denied board | Removing the SXB Member role returned `Incomplete / route-denied`. `/rest/agile/1.0/board/181/configuration` returned HTTP 404. The role was restored. |
| Mobile labels removed | Removing the labels from SXB-1 and SXB-3 returned `Incomplete / active-sprint-unverified`. All 12 routes returned HTTP 200 and the report contained no member IDs. The labels were restored. |
| Final recheck | A retry returned **Ready** with the same issue IDs and scope diagnostics as the permitted run. One transient `page-failed` preceded it, and another was reported in the earlier session. |

The label-removal run stopped at the shared active-sprint check, before the issue-intersection requests. The separate HTTP 200 empty-intersection regression keeps the active sprint visible in both board lists and verifies `membership-unverified`. Both results are correct for the evidence available at their respective checks.

The initial Ready and mapping runs were observed live. Their individual route paths were not retained verbatim. Anmol reported a full 28-row transcript for the final Ready run and verbatim routes for the other negative runs. The table records the supplied results without reconstructing missing route rows.

Sprint 5208 remained active. Mobile mappings, labels, and caller membership were restored. Task 3 has yet to start.

## Task 4 live snapshot acceptance

Anmol reported this Site B check on development v4.0.0, build commit `aab59ed6e9af13872eaa8f59f478ed8f8f3fba91`. The licensed non-admin caller locked preview `56758cb0-244a-40f9-a061-88b78c233239`. The baseline reopen returned `fresh`, with SXB-1, SXB-2, SXB-3 and `changedIds: ["66401"]`.

An admin restricted only SXB-2 with a test issue-security level. The caller could see SXB-1 and SXB-3, while direct access and search both withheld SXB-2. Reopening the same preview returned exactly `{"state":"unavailable","reason":"access"}`. The response contained no saved issue keys, IDs, rows, counts, or changed IDs.

After the admin removed the restriction, disassociated the test scheme, and reverted temporary permission and role changes, SXB-2 was visible again and the same preview returned `fresh` with its original rows. Sprint 5208 remained active throughout.

**Task 4 live acceptance passed.** Development v4.0.0 exposes **Review inputs**, **Lock reviewed preview**, and **Open preview** under **Task 4 Snapshots Dev**. Use the licensed caller and the same four fixture IDs above for a baseline review and lock.
