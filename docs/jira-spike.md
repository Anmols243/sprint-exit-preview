# Jira read spike

**Result: Incomplete.** No authenticated Forge identity or disposable Jira sites were available. The API behavior below describes the documented contract. The fixture, caller reads, and native dialogs still need live evidence.

## Build the disposable fixture

1. Create two company-managed software projects, Mobile (`MOB`) and Platform (`PLAT`). Confirm the management type in each project's menu. Create two Scrum boards with saved filters. Use `project = MOB ORDER BY Rank ASC` for **Mobile** and `project in (MOB, PLAT) ORDER BY Rank ASC` for **All Engineering**.
2. Configure a rightmost Done column on each board and record the actual status IDs it maps to. On All Engineering, create one active sprint named **Sprint Exit Shared**. Give it an open Mobile issue, an open Platform issue, and a Done Mobile issue. Verify both boards identify the active sprint by the same numeric ID. Capture the sprint ID and origin board ID once and record each board's observations separately.
3. Create **Sprint Exit Shared Next** on All Engineering as a future sprint. Add one disposable Mobile issue to this future sprint so it can appear on both boards. Create a separate empty future sprint on each board with a unique name for controls. Capture their IDs as well as their display names. This tests whether a future sprint's presence, origin board, or issue membership correlates with native choices. [Atlassian guidance on sprint visibility](https://support.atlassian.com/jira/kb/sprints-not-showing-up-on-the-scrum-board/)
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

Run the requests below as each signed-in Jira caller on the Forge project page. Use `requestJira` from `@forge/bridge`, which uses the current user's identity. Use the same input IDs with both callers and capture each HTTP status and the returned IDs or denial. Offset pages use `startAt` and `maxResults`. Advance until the full result is collected. The enhanced issue endpoints use `nextPageToken`. Follow every returned token and deduplicate issue IDs. [Forge bridge](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/) · [Board API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/) · [Sprint API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-sprint/)

| Read | GET path | Required scopes | Evidence |
| --- | --- | --- | --- |
| Board metadata, both boards | `/rest/agile/1.0/board/{boardId}` | `read:board-scope:jira-software`, `read:issue-details:jira` | Board ID, type and location when visible |
| Board configuration, both boards | `/rest/agile/1.0/board/{boardId}/configuration` | `read:board-scope.admin:jira-software`, `read:project:jira` | Filter ID, ordered columns and status IDs |
| Board project coverage, both boards | `/rest/agile/1.0/board/{boardId}/project/full` | `read:board-scope.admin:jira-software`, `read:project:jira` | Visible project IDs and any returned project type or management fields. Cross-check against the project menus and saved filters. |
| Board sprint lists, both boards | `/rest/agile/1.0/board/{boardId}/sprint?state=active,future` | `read:sprint:jira-software` | Active and future sprint IDs, state and origin board ID |
| Sprint-wide issue set | `/rest/software/1.0/sprint/{activeId}/issue?fields=project,status,issuetype,parent,sprint` | `read:sprint:jira-software`, `read:issue-details:jira`, `read:jql:jira` | Caller-visible issue IDs with project and status IDs |
| Both board intersections | `/rest/software/1.0/board/{boardId}/sprint/{activeId}/issue?fields=project,status,issuetype,parent,sprint` | `read:sprint:jira-software`, `read:issue-details:jira`, `read:jql:jira` | Caller-visible issue IDs belonging to this sprint on each board |

To collect the reads without changing the production preview, temporarily import `requestJira` beside `invoke` in `src/frontend/index.tsx` in a local copy. Replace the sample ID values with the recorded values and add the following effect inside `App`. Deploy that copy to development and read the responses from that project's browser console. Request subsequent pages with the pagination values from the first responses. Keep only sanitized fixture data in the evidence.

~~~ts
useEffect(() => {
  const boardIds = ['MOBILE_BOARD_ID', 'ALL_ENGINEERING_BOARD_ID']
  const activeId = 'SHARED_ACTIVE_SPRINT_ID'
  const fields = 'project,status,issuetype,parent,sprint'
  const paths = [
    ...boardIds.flatMap((boardId) => [
      `/rest/agile/1.0/board/${boardId}`,
      `/rest/agile/1.0/board/${boardId}/configuration`,
      `/rest/agile/1.0/board/${boardId}/project/full`,
      `/rest/agile/1.0/board/${boardId}/sprint?state=active,future`,
      `/rest/software/1.0/board/${boardId}/sprint/${activeId}/issue?fields=${fields}`,
    ]),
    `/rest/software/1.0/sprint/${activeId}/issue?fields=${fields}`,
  ]

  for (const path of paths) {
    void requestJira(path, { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        console.log(path, response.status, await response.text())
      })
      .catch((error: unknown) => console.error(path, error))
  }
}, [])
~~~

For each read, record the caller alias, board or sprint ID, HTTP status, pagination completion, returned IDs, and missing fixture IDs. Keep explicit denials such as `401`, `403`, or permission-masked `404` separate from successful visibility filtering or empty results. A successful read can omit work the caller cannot browse. If a restricted caller receives all expected data for an endpoint, record that outcome and explain the fixture's grants. Repeat with a fixture or a signed-in caller that exercises the permission restriction when possible.

Compare each board intersection with the sprint-wide set under the same caller. In the fixture, the full caller should see both Mobile issues on Mobile and all three issues on All Engineering. Verify this from the returned IDs and saved filters. Board location identifies where a board is hosted. Project coverage and the saved filters describe which projects may contribute work, and the issue endpoints establish observed membership for this caller. Use each board's rightmost-column status IDs for its Done classification. [Atlassian guidance on completing shared sprints](https://support.atlassian.com/jira-software-cloud/docs/complete-a-sprint/)

## Compare the native destinations

Open **Complete sprint** on Mobile and All Engineering for the same active sprint ID as the full caller. Capture all choices shown in the destination dropdown in each dialog, including the future sprint names, then dismiss both dialogs. Correlate each unique fixture name with a numeric ID from the board sprint lists and the sprint created in the fixture. If a choice maps to several IDs, leave that choice unresolved. Repeat with the restricted caller if Jira allows them to open the dialogs and record any blocked access.

| Evidence | Mobile | All Engineering |
| --- | --- | --- |
| Active sprint ID from the caller's board read | Pending | Pending |
| Future IDs from the caller's board read | Pending | Pending |
| Native dropdown choices | Pending | Pending |
| Shared future ID selectable in native dialog | Pending | Pending |
| How the choices correlate with the public reads | Pending | Pending |

The board sprint API documents sprint visibility for the caller. The native completion flow has additional permission and board-filter considerations. The public reads above do not expose a documented Complete sprint destination eligibility field. Treat a matching future sprint ID in both API lists as a candidate and compare it against both native dialogs and the board-local controls. Keep the app result **Incomplete** if the evidence cannot establish which public inputs reliably prove that the same ID is eligible from both boards. [Board sprint API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/#api-rest-agile-1-0-board-boardid-sprint-get) · [Atlassian completion permissions](https://support.atlassian.com/jira/kb/users-unable-to-complete-the-sprint-with-error-you-dont-have-permission-to-complete-the-sprint/)
