# Forge permissions

The rows below account for every scope in the [manifest](../manifest.yml). Direct usage means the application calls the listed route or storage API. Some Jira routes list granular scopes for related response data, even though Sprint Exit only reads the fields it needs. A scope listed by Jira for a route already called by the app is usage evidence. It does not establish that the scope is independently necessary alongside the classic scope.

| Scope | Where used | Why |
| --- | --- | --- |
| `storage:app` | [Resolver repositories](../src/index.ts) and [write lock](../src/previews/write-lock.ts) | Read, save, and delete owned preview and verification records in Forge KVS. Coordinate deletion and verification through the Custom Entity write lock. |
| `read:jira-work` | [Jira transport](../src/jira/transport.ts) and [verification](../src/verification/record.ts) | Classic scope listed for Get filter, Get project, Get issue type, and JQL issue search. These reads check scope, issue type, and current Jira visibility and outcomes. |
| `read:board-scope:jira-software` | [Jira transport](../src/jira/transport.ts) and [verification](../src/verification/record.ts) | Read accessible boards and closing-board backlog evidence. |
| `read:board-scope.admin:jira-software` | [Jira transport](../src/jira/transport.ts) | Jira lists it for reads of board configuration and full board project coverage. Sprint Exit checks mappings and project scope. |
| `read:project:jira` | [Capture](../src/jira/capture.ts) and [Jira transport](../src/jira/transport.ts) | Read board project information and check project style and identity. |
| `read:sprint:jira-software` | [Capture](../src/jira/capture.ts), [Jira transport](../src/jira/transport.ts), and [verification](../src/verification/record.ts) | Read sprint metadata and issues for the source and destination sprints and the selected boards. |
| `read:issue-details:jira` | [Jira transport](../src/jira/transport.ts) and [verification](../src/verification/record.ts) | Read IDs and issue fields from sprint and backlog results. Jira also lists it for enhanced JQL search. |
| `read:jql:jira` | [Jira transport](../src/jira/transport.ts) and [verification](../src/verification/record.ts) | Jira lists it for enhanced sprint issue reads and Get filter. These routes supply issue membership and saved filter data. |
| `read:filter:jira` | [Capture](../src/jira/capture.ts) and [Jira transport](../src/jira/transport.ts) | Read the saved board filter so the resolver can check its supported single-project scope. |
| `read:group:jira` | [Get filter and Get project calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit makes no standalone group request. |
| `read:project-role:jira` | [Get filter call](../src/jira/transport.ts) | Jira lists it for the saved filter response. Sprint Exit makes no standalone role request. |
| `read:user:jira` | [Get filter and Get project calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit makes no standalone user lookup. |
| `read:application-role:jira` | [Get filter and Get project calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit does not look up application roles separately. |
| `read:avatar:jira` | [Get filter, Get issue type, and JQL search calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit does not request avatars separately. |
| `read:issue-type-hierarchy:jira` | [Get filter and Get project calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit does not call the project issue type hierarchy endpoint. |
| `read:issue-type:jira` | [Capture](../src/jira/capture.ts) and [Jira transport](../src/jira/transport.ts) | Read issue type metadata to establish eligibility when the sprint result leaves it unresolved. |
| `read:project-category:jira` | [Get issue type and Get project calls](../src/jira/transport.ts) | Jira lists it for these routes. Sprint Exit does not list project categories separately. |

All 17 scopes have a source or endpoint reference, so none is labeled as a candidate for removal in a future major version on the basis of absent usage. Whether overlapping classic and granular scopes can be removed needs separate validation against the production routes.

Atlassian endpoint references: [Board](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/), [Sprint](https://developer.atlassian.com/cloud/jira/software/rest/api-group-sprint/), [Filters](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-filters/), [Projects](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-projects/), [Issue types](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-types/), and [Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/).
