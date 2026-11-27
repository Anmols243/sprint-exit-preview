# Jira read spike

**Live acceptance: passed, as reported by Anmol.** Site A production health, the shared native destination, the permitted Forge probe, and both Jira page-level and Forge API-level denial were observed. A route-by-route denial matrix and a general destination-eligibility rule remain unverified.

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

Anmol confirmed that Sprint Exit Shared Next was selectable in both native Complete sprint dialogs and cancelled both. Sprint Exit Shared stayed active. This confirms eligibility for sprint 2 in this fixture. The board-local control options and a generalizable public API rule remain unverified. First caller verified in the live Sprint Exit Dev page on Site A. Development v2.1.0 displayed “Collected for fixture validation” with no reason code. This confirms the probe completed its reads and pagination checks for this caller. The Site B production install and health check passed, as reported by Anmol. Anmol completed the separate-caller check on Site A with a licensed non-admin caller.

## Separate-caller results

Anmol reported the following observations on Site A using the same licensed non-admin account:

| Run | Observed result |
| --- | --- |
| Permitted | After filter 10002 was shared with SEL, the development page displayed “Collected for fixture validation.” The result repeated under the restricted scheme while the caller retained access. |
| Denied | After Browse access was restricted, the caller could open neither SEL-1 nor the app page. No SEL data was visible. |

The SEL run establishes page- and issue-level denial. Anmol then opened the probe from the accessible KAN space, where its reads still targeted the SEL fixture. The non-Member caller saw “Incomplete (HTTP_404).” The Member comparison run saw “Collected for fixture validation.” This confirms the aggregate Forge probe surfaced an API denial. The recorded output does not identify the rejected route or report a result for every route.

Anmol reported the live results against revision `65acfe5`. The later follow-up review still records an open success-path validation finding for malformed HTTP 200 board metadata and configuration responses. No sprint was closed. Task 2 remains on hold.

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

### Install the probe on the fixture site

1. In a local copy, import `requestJira` beside `invoke` in `src/frontend/index.tsx`. Replace the sample IDs below with those from the fixture and add the effect inside `App`.
2. As the Forge app owner or authorized contributor, deploy and install the same development environment on the disposable fixture site. Use the site's actual hostname in place of `<fixture-site>`. Add `--upgrade` to the install command if the environment is already installed and Jira needs to approve changed scopes. [Forge environments](https://developer.atlassian.com/platform/forge/environments-and-versions/) · [Forge install](https://developer.atlassian.com/platform/forge/cli-reference/install/)

   ~~~sh
   forge deploy --environment development
   forge install --environment development --site <fixture-site> --product jira
   ~~~

3. For an unshared app, add the two licensed Jira users to this disposable Forge app as contributors with the Viewer role. Keep their Jira roles and grants from the fixture. In separate browser profiles, sign in as each caller, open the installed development project page from the Mobile project, and approve **Allow access** if prompted. Confirm each caller can open the page and issue a known permitted Mobile read before collecting any denied results. An app access or consent failure blocks the probe for that caller. [Forge distribution rules](https://developer.atlassian.com/platform/forge/distribute-your-apps/) · [Forge contributor roles](https://developer.atlassian.com/platform/forge/manage-app-contributors/) · [Forge caller authorization](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/)

Read the resulting diagnostics from each caller's browser console. The probe prints response statuses and selected fixture fields. It stops with an **Incomplete** result if it needs more than 100 requests for one caller run or exceeds the distinct-issue limit. Treat contradictory pagination or a page that ends before the reported total as incomplete evidence. Keep console evidence local to the fixture operator.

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

  const incomplete = (reason: string) => ({ status: 'Incomplete' as const, reason })

  async function collect() {
    const evidence: { path: string; httpStatus: number; fields: unknown }[] = []
    const seenIssues = new Set<string>()
    const requestBudget = 100
    let requestCount = 0
    for (const path of paths) {
      const requested = new Set<string>()
      let page = path
      let offset = 0
      let expectedTotal: number | undefined

      while (page) {
        if (requestCount >= requestBudget) {
          return incomplete(path + ': request budget exhausted')
        }
        if (requested.has(page)) {
          return incomplete(path + ': repeated page')
        }
        requested.add(page)
        requestCount += 1

        const response = await requestJira(page, { headers: { Accept: 'application/json' } })
        if (!response.ok) {
          return incomplete(path + ': HTTP ' + response.status)
        }

        const data = await response.json()
        if ((path.includes('/issue?') && !Array.isArray(data.issues)) ||
          (path.includes('/sprint?') && !Array.isArray(data.values)) ||
          (path.endsWith('/project/full') && !Array.isArray(data) && !Array.isArray(data.values))) {
          return incomplete(path + ': missing expected response data')
        }
        const issues = data.issues?.map(
          ({ id, fields }: { id: string; fields: {
            project?: { id: string }; status?: { id: string }; issuetype?: { subtask: boolean }
          } }) => ({
            id, projectId: fields.project?.id, statusId: fields.status?.id, subtask: fields.issuetype?.subtask,
          }),
        )
        for (const issue of issues ?? []) {
          seenIssues.add(String(issue.id))
          if (seenIssues.size > 200) {
            return incomplete(path + ': distinct-issue limit exceeded')
          }
        }

        const values = Array.isArray(data) ? data : data.values
        evidence.push({ path, httpStatus: response.status, fields: {
          board: { id: data.id, type: data.type, projectId: data.location?.projectId },
          filterId: data.filter?.id,
          columns: data.columnConfig?.columns?.map(
            (column: { statuses: { id: string }[] }) => column.statuses.map((status) => status.id),
          ),
          values: values?.map(
            (value: { id: string | number; state?: string; originBoardId?: number; style?: string }) =>
              ({ id: value.id, state: value.state, originBoardId: value.originBoardId, style: value.style }),
          ),
          issues,
        } })

        const separator = path.includes('?') ? '&' : '?'
        page = ''
        if (issues) {
          if (data.isLast === true && !data.nextPageToken) continue
          if (data.isLast !== true && data.nextPageToken) {
            page = `${path}${separator}nextPageToken=${encodeURIComponent(data.nextPageToken)}`
          } else {
            return incomplete(path + ': inconsistent token pagination')
          }
        } else if (Array.isArray(data.values)) {
          if (Number.isInteger(data.total)) {
            if (expectedTotal !== undefined && data.total !== expectedTotal) {
              return incomplete(path + ': offset page total changed')
            }
            expectedTotal = data.total
          }

          const nextOffset = offset + values.length
          const hasMore = expectedTotal === undefined ? !data.isLast : nextOffset < expectedTotal
          if (data.startAt !== offset ||
            (expectedTotal !== undefined && nextOffset > expectedTotal) ||
            (data.isLast === true && hasMore) ||
            (data.isLast === false && !hasMore) ||
            (hasMore && (nextOffset === offset || (expectedTotal === undefined && data.isLast !== false)))) {
            return incomplete(path + ': inconsistent offset pagination')
          } else if (hasMore) {
            offset = nextOffset
            page = `${path}${separator}startAt=${offset}`
          }
        } else if (requested.size > 1 || data.isLast === false || data.nextPageToken) {
          return incomplete(path + ': missing paginated response data')
        }
      }
    }
    return { status: 'Collected' as const, evidence }
  }

  void collect().then((result) => {
    if (result.status === 'Incomplete') console.warn(result.status, result.reason)
    else console.log('Collected for fixture validation', result.evidence)
  }).catch(() => console.error('Incomplete: request or response parsing failed'))
}, [])
~~~

For the restricted caller, run each required route separately using the same fixture IDs and account. Keep the combined probe fail-closed. A denied route in a combined run stops collection of later routes. For each read, record the caller alias, input IDs, HTTP status, pagination completion and IDs actually returned. Use the fixture operator's private records to assess expected filtering. If a required read returns an unexplained `200` with no expected data, `404`, an incomplete page sequence, missing required fields or a partial issue set, mark the result **Incomplete**. A confirmed denial or known loss of access also leaves the required evidence incomplete. Suppress issue keys, counts and movement estimates, including those from earlier successful reads. An empty or partial result can reflect visibility filtering and carries no proof of zero issues or complete membership.

Compare each board intersection with the sprint-wide set under the same caller. In the fixture, the full caller should see both Mobile issues on Mobile and all three issues on All Engineering. Verify this from the returned IDs and saved filters. Board location identifies where a board is hosted. Project coverage and the saved filters describe which projects may contribute work, and the issue endpoints establish observed membership for this caller. Use each board's rightmost-column status IDs for its Done classification. [Atlassian guidance on completing shared sprints](https://support.atlassian.com/jira-software-cloud/docs/complete-a-sprint/)

### Replay a loss of access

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
