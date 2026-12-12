# Jira read spike

This page records development experiments. The proposed cross-project access fixture is outside the [supported preview scope](../README.md#supported-scope).

**Task 1 acceptance: Complete.** Both site health checks and the native shared destination passed. The live caller matrix below records all 11 routes with and without SEL Member access, plus the restored-access run.

## Site A fixture

This initial run uses two filters over one company-managed Scrum space, Sprint Exit Lab (SEL, project ID 10001). The SEL board (ID 2, filter 10001) is broad. Mobile (ID 3, filter 10002) selects the sprint-exit-mobile label. This setup tests board membership with shared mappings. The cross-project restricted-caller test still needs the two-project fixture below.

| Jira record | ID | State |
| --- | --- | --- |
| Sprint Exit Shared | 1 | Active on broad board, with SEL-1, SEL-2 and SEL-3 |
| Sprint Exit Shared Next | 2 | Future on broad board, anchored by SEL-4 |
| SEL-1 | 10000 | Mobile, To Do |
| SEL-2 | 10001 | API, To Do |
| SEL-3 | 10002 | Mobile, Done |
| SEL-4 | 10003 | Mobile, To Do |

The Jira connector confirmed that both boards list active sprint 1 and future sprint 2. Both have identical ordered status mappings (To Do 10003, In Progress 3, Done 10004). Sprint 1 returned SEL-1, SEL-2 and SEL-3 on the SEL board and SEL-1 and SEL-3 on Mobile. The future controls are Broad Control (ID 3, origin board 2) and Mobile Control (ID 4, origin board 3).

Anmol confirmed that Sprint Exit Shared Next was selectable in both native Complete sprint dialogs and cancelled both. Sprint Exit Shared stayed active. This confirms eligibility for sprint 2 in this fixture. The board-local control options and a generalizable public API rule remain unverified. First caller verified in the live Sprint Exit Dev page on Site A. Development v2.1.0 displayed “Collected for fixture validation” with no reason code. This confirms the probe completed its reads and pagination checks for this caller. The Site B production install and health check passed. Anmol completed the separate-caller check on Site A with a licensed non-admin caller.

## Separate-caller results

Anmol reported the following observations on Site A using the same licensed non-admin account:

| Run | Observed result |
| --- | --- |
| Permitted | After filter 10002 was shared with SEL, the development page displayed “Collected for fixture validation.” The result repeated under the restricted scheme while the caller retained access. |
| Denied | After Browse access was restricted, the caller could open neither SEL-1 nor the app page. No SEL data was visible. |

The SEL run establishes page- and issue-level denial. Anmol then opened the probe from the accessible KAN space, where its reads still targeted the SEL fixture. The non-Member caller saw “Incomplete (HTTP_404).” The Member comparison run saw “Collected for fixture validation.” This confirms the aggregate Forge probe surfaced an API denial. The recorded output does not identify the rejected route or report a result for every route.

Anmol reported those aggregate results against revision `65acfe5`. They predate the route-reporting build and its HTTP 200 completeness checks.

## Build the disposable fixture

1. Create two company-managed software projects, Mobile (`MOB`) and Platform (`PLAT`). Confirm the management type in each project's menu. Create two Scrum boards with saved filters. Use `project = MOB ORDER BY Rank ASC` for **Mobile** and `project in (MOB, PLAT) ORDER BY Rank ASC` for **All Engineering**.
2. Give both boards identical ordered columns and the same set of status IDs mapped to each corresponding column, including the rightmost Done column. Verify this with both configuration reads. On All Engineering, create one active sprint named **Sprint Exit Shared**. Add three standard issues with no subtasks, one open Mobile issue, one open Platform issue, and one Done Mobile issue. Verify both boards identify the active sprint by the same numeric ID. Capture the sprint ID and origin board ID once and record each board's observations separately.
3. Create **Sprint Exit Shared Next** on All Engineering as a future sprint. Add one disposable standard Mobile issue with no subtasks so the future sprint can appear on both boards. Create a separate empty future sprint on each board with a unique name for controls. Capture their IDs as well as their display names. This tests whether a future sprint's presence, origin board, or issue membership correlates with native choices. [Atlassian guidance on sprint visibility](https://support.atlassian.com/jira/kb/sprints-not-showing-up-on-the-scrum-board/)
4. Use a licensed Jira user with access to both filters and projects and permission to open Complete sprint on both boards. For a restricted comparison, use a second licensed Jira user with Mobile access and no Platform Browse permission or All Engineering filter access. Record each user's actual grants, including any issue security. Use a non-admin restricted user so administrator visibility does not mask missing access.

| Fixture | ID to record | Display value to record separately |
| --- | --- | --- |
| Projects | Mobile project ID, Platform project ID | Project key and name |
| Boards | Mobile board ID, All Engineering board ID and respective filter IDs | Names and filter descriptions |
| Active sprint | Shared sprint ID and origin board ID | Sprint Exit Shared |
| Destination and controls | Shared future sprint ID and both board-local future IDs, with origin board IDs | The three future sprint names |
| Work items | Issue IDs, project IDs, status IDs and sprint IDs | Issue keys, status names and sprint names |
| Board completion mappings | Status IDs in each ordered column | Column labels |

## Run the caller reads

Run the requests below as each signed-in Jira caller on the Forge project page. Use `requestJira` from `@forge/bridge`, which uses the current user's identity. Keep the input IDs fixed. Follow `startAt` and `maxResults` on offset-paginated routes and `nextPageToken` on the enhanced issue routes. Track the union of distinct caller-visible issue IDs across the sprint-wide set and both intersections for each run. Stop at the 201st distinct issue, mark the result **Incomplete**, and suppress issue keys, counts and movement estimates. At 200 or fewer, the result still requires complete pagination. [Forge bridge](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/) · [Board API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/) · [Sprint API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-sprint/)

| Read | GET path | Required scopes | Evidence |
| --- | --- | --- | --- |
| Board metadata, both boards | `/rest/agile/1.0/board/{boardId}` | `read:board-scope:jira-software`, `read:issue-details:jira` | Board ID, type and location when visible |
| Board configuration, both boards | `/rest/agile/1.0/board/{boardId}/configuration` | `read:board-scope.admin:jira-software`, `read:project:jira` | Filter ID, ordered columns and status IDs |
| Board project coverage, both boards | `/rest/agile/1.0/board/{boardId}/project/full` | `read:board-scope.admin:jira-software`, `read:project:jira` | Visible project IDs and any returned project type or management fields. Cross-check against the project menus and saved filters. |
| Board sprint lists, both boards | `/rest/agile/1.0/board/{boardId}/sprint?state=active,future` | `read:sprint:jira-software` | Active and future sprint IDs, state and origin board ID |
| Sprint-wide issue set | `/rest/software/1.0/sprint/{activeId}/issue?fields=project,status,issuetype,parent,sprint` | `read:sprint:jira-software`, `read:issue-details:jira`, `read:jql:jira` | Caller-visible issue IDs with project and status IDs |
| Both board intersections | `/rest/software/1.0/board/{boardId}/sprint/{activeId}/issue?fields=project,status,issuetype,parent,sprint` | `read:sprint:jira-software`, `read:issue-details:jira`, `read:jql:jira` | Caller-visible issue IDs belonging to this sprint on each board |

### Run the development probe on Site A

The [development probe](../src/frontend/dev-probe/index.tsx) uses a [fixed SEL route list and response checks](../src/frontend/dev-probe/collect.ts). It attempts each route independently so a denial on one does not hide later results. The aggregate stays **Incomplete** if any row fails. A completed HTTP 200 collection missing known fixture records is **filtered**. A 401, 403, or 404 on a known fixture route is **denied** for this comparison. A 404 can also mean the fixture changed, so establish the Member baseline first. Missing board metadata or malformed column mappings return distinct **incomplete** codes. The probe displays route labels, outcomes, HTTP statuses, and reason codes only. It follows pagination, bounds the run to 100 requests and 200 distinct issue IDs, and keeps response data out of the UI and logs.

Development v2.2.0 contains this probe. Forge reports the existing Site A development installation is up to date. For a replacement development build, temporarily point the manifest's `main` resource at `src/frontend/dev-probe/index.tsx` and run `forge deploy --environment development`. Restore the original manifest resource path immediately afterward. The existing development installation picks up this update with its approved scopes. If development has never been installed on the fixture site, install it there explicitly with `forge install --environment development --site anmolsingh0524.atlassian.net --product jira`.

1. Keep Site A SEL Browse Projects limited to **Member** and **Administrators** and keep filter 10002 shared with SEL. In the separate non-admin caller's browser profile, verify access to KAN and confirm that this caller has the SEL **Member** role.
2. From **KAN** space navigation, open **Sprint Exit Dev** and refresh. Wait for the heading and all 11 rows. Record only each row's outcome, HTTP status, and reason code in the Member column below. Expected aggregate is `Collected for fixture validation`.
3. In an administrator session, remove only the test caller's **SEL Member** role for the denied run. Keep the caller licensed and able to open KAN. Wait until the caller cannot open SEL-1. In the same non-admin browser profile, return to **Sprint Exit Dev** from KAN and refresh. Record the 11 rows in the non-Member column. Expected aggregate is `Incomplete`. Do not assume a route was denied if the row instead reports a filtered response or a different failure.
4. Restore the caller's **SEL Member** role. Refresh the same KAN app page and check that the Member result recovers. Leave both sprints in their current states.

If the caller cannot open the KAN probe or sees a consent screen, resolve that access issue before treating any result as fixture evidence.

### Site A caller route matrix

Anmol reported these live Site A results from **KAN → Sprint Exit Dev** on development v2.2.0 at revision `66e4d50801f0e125b43d184a9714d2e9329cb896`. With SEL Member access, the probe returned `Collected for fixture validation`. After the role was removed, the same caller could still open KAN, was denied access to SEL-1 with no SEL data visible, and saw `Incomplete` in the probe. After the role was restored, the probe again returned `Collected for fixture validation`. No sprint was closed.

| Route label | Member | Non-Member | Member restored |
| --- | --- | --- | --- |
| Mobile metadata | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| Mobile configuration | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| Mobile project coverage | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| Mobile sprint list | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| Mobile sprint intersection | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| SEL broad metadata | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| SEL broad configuration | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| SEL broad project coverage | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| SEL broad sprint list | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| SEL broad sprint intersection | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |
| Sprint-wide issues | succeeded · 200 · OK | denied · 404 · HTTP_404 | succeeded · 200 · OK |

### Replay a loss of access

Site B separately passed the saved-preview replay by restricting one issue. The steps below cover the planned cross-project scenario. [Site B snapshot acceptance](archive/task-2-site-b.md#task-4-live-snapshot-acceptance)

1. While signed in as the full caller, collect the baseline using the fixed board and sprint IDs. Once preview results are available, leave the successful preview open and note the synthetic Platform issue key and the displayed counts for comparison.
2. From a separate administrator session, revoke the full caller's Platform Browse Projects permission and access to the All Engineering saved filter. Keep the caller's Jira license, Forge app access and Mobile access. Confirm the revoked grants have taken effect. In that same full-caller session, refresh the preview for the same board and sprint inputs and repeat the read probe. Capture HTTP statuses and which visibility changed alongside the restricted caller's results.
3. Confirm the result becomes **Incomplete** and that prior issue keys, counts, movement estimates and candidate destinations disappear during refresh and stay suppressed after the denied, filtered or partial responses. Check visible results and any copy or export surface the preview provides. If the preview has no result surface yet, record this assertion as pending. Any prior result that survives a failed refresh fails the replay.
4. Restore the fixture grants and repeat the full caller's reads to confirm that the full result can be recovered from a fresh, complete read.

## Compare the native destinations

Open **Complete sprint** on Mobile and All Engineering for the same active sprint ID as the full caller. Capture all choices shown in the destination dropdown in each dialog, including the future sprint names, then dismiss both dialogs. Correlate each unique fixture name with a numeric ID from the board sprint lists and the sprint created in the fixture. If a choice maps to several IDs, leave that choice unresolved. Repeat with the restricted caller if Jira allows them to open the dialogs and record any blocked access.

| Evidence | Mobile | All Engineering |
| --- | --- | --- |
| Active sprint ID from Jira connector board read | 1 | 1 |
| Future IDs from Jira connector board read | 2, 4 | 2, 3 |
| Native dropdown choices | Pending | Pending |
| Shared future ID selectable in native dialog | 2 confirmed by Anmol | 2 confirmed by Anmol |
| How the choices correlate with the public reads | Pending | Pending |

The board sprint API documents sprint visibility for the caller. The native completion flow has additional permission and board-filter considerations. The public reads above do not expose a documented Complete sprint destination eligibility field. Treat a matching future sprint ID in both API lists as a candidate and compare it against both native dialogs and the board-local controls. Keep the app result **Incomplete** if the evidence cannot establish which public inputs reliably prove that the same ID is eligible from both boards. [Board sprint API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/#api-rest-agile-1-0-board-boardid-sprint-get) · [Atlassian completion permissions](https://support.atlassian.com/jira/kb/users-unable-to-complete-the-sprint-with-error-you-dont-have-permission-to-complete-the-sprint/)


## Read evidence after native closure

The verification resolver reopens the owner-scoped snapshot with caller permissions and requires Jira to confirm that the source sprint is closed. It reads the caller-visible source sprint issues for attribution and current issue fields, the selected destination for current membership, and the two saved boards' backlogs for positive backlog placement. A board such as All Engineering can supply backlog evidence for an issue outside Mobile. The read scopes already cover the enhanced Jira endpoints. [Sprint issue API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-sprint/#api-rest-software-1-0-sprint-sprintid-issue-get) ? [Board backlog API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/#api-rest-software-1-0-board-boardid-backlog-get)

The automatic completion check uses a current status in the closing board's final mapped column and an explicitly empty current sprint. The Site B native gate demonstrated the corresponding Jira condition for the completed tasks. Automatic observations require a caller-visible association with the closed source sprint. Jira Cloud retains source history for native rollover. An issue without corroborating source evidence stays Pending unless an authorized completed-work report confirms it. [Jira Cloud sprint history](https://support.atlassian.com/jira/kb/how-to-remove-previously-closed-sprints-from-an-issue/) If the current fields cannot establish completion, use the native completed-work report and enter its confirmed issue IDs with a reference. The resolver validates caller-visible attribution and rejects contradictions. Operator-confirmed evidence is labeled in the result. Verification describes Jira state observed at the recorded time. Later Jira changes can change the outcome.

A first observation is Pending. Recheck to settle two consistent observations with sufficient evidence. Missing, ambiguous or contradictory evidence remains Pending. Each observation receives a separate per-board revision. A conditional write prevents overlapping checks from settling against the same predecessor. Later checks retain the previous settled mismatch. Jira remains read-only during verification.
