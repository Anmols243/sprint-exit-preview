type Id = string
type Route =
  | { label: string; path: string; kind: 'board'; boardId: Id }
  | { label: string; path: string; kind: 'configuration'; boardId: Id; filterId: Id }
  | { label: string; path: string; kind: 'projects' | 'sprints' | 'issues'; expectedIds: readonly Id[] }

type RouteOutcome = 'succeeded' | 'denied' | 'filtered' | 'incomplete'
export type RouteResult = {
  route: string
  outcome: RouteOutcome
  httpStatus: number | null
  reason: string
}

type Request = (path: string) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

const boards = [
  { id: '3', name: 'Mobile', filterId: '10002', sprintIds: ['1', '2', '4'], issueIds: ['10000', '10002'] },
  { id: '2', name: 'SEL broad', filterId: '10001', sprintIds: ['1', '2', '3'], issueIds: ['10000', '10001', '10002'] },
] as const

const issueFields = 'project,status,issuetype,parent,sprint'
const activeSprintId = '1'
const routes: Route[] = [
  ...boards.flatMap(({ id, name, filterId, sprintIds, issueIds }): Route[] => {
    const boardPath = '/rest/agile/1.0/board/' + id
    return [
      { label: name + ' metadata', path: boardPath, kind: 'board', boardId: id },
      { label: name + ' configuration', path: boardPath + '/configuration', kind: 'configuration', boardId: id, filterId },
      { label: name + ' project coverage', path: boardPath + '/project/full', kind: 'projects', expectedIds: ['10001'] },
      { label: name + ' sprint list', path: boardPath + '/sprint?state=active,future', kind: 'sprints', expectedIds: sprintIds },
      { label: name + ' sprint intersection', path: '/rest/software/1.0/board/' + id + '/sprint/' + activeSprintId + '/issue?fields=' + issueFields, kind: 'issues', expectedIds: issueIds },
    ]
  }),
  { label: 'Sprint-wide issues', path: '/rest/software/1.0/sprint/' + activeSprintId + '/issue?fields=' + issueFields, kind: 'issues', expectedIds: boards[1].issueIds },
]

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function id(value: unknown): Id | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === 'string' && /^[1-9][0-9]*$/.test(value)) return value
}

function hasColumnMappings(value: unknown): boolean {
  const columns = record(value)?.columns
  if (!Array.isArray(columns) || columns.length === 0) return false
  const seen = new Set<Id>()
  for (const [index, column] of columns.entries()) {
    const statuses = record(column)?.statuses
    if (!Array.isArray(statuses) || (index === columns.length - 1 && statuses.length === 0)) return false
    for (const status of statuses) {
      const statusId = id(record(status)?.id)
      if (!statusId || seen.has(statusId)) return false
      seen.add(statusId)
    }
  }
  return true
}

function withQuery(path: string, key: string, value: string | number): string {
  return path + (path.includes('?') ? '&' : '?') + key + '=' + encodeURIComponent(value)
}

async function collectRoute(
  route: Route,
  request: Request,
  budget: { remaining: number; issueIds: Set<Id> },
): Promise<RouteResult> {
  let httpStatus: number | null = null
  const result = (outcome: RouteOutcome, reason: string): RouteResult =>
    ({ route: route.label, outcome, httpStatus, reason })
  const incomplete = (reason: string) => result('incomplete', reason)
  const seenPages = new Set<string>()
  const routeIds = new Set<Id>()
  let next: string | undefined = route.path
  let offset = 0
  let total: number | undefined

  while (next) {
    if (budget.remaining === 0) return incomplete('REQUEST_BUDGET_EXHAUSTED')
    if (seenPages.has(next)) return incomplete('REPEATED_PAGE')
    seenPages.add(next)
    budget.remaining -= 1

    let body: unknown
    try {
      httpStatus = null
      const response = await request(next)
      httpStatus = response.status
      if (!response.ok) {
        const outcome = [401, 403, 404].includes(httpStatus) ? 'denied' : 'incomplete'
        return result(outcome, 'HTTP_' + httpStatus)
      }
      body = await response.json()
    } catch {
      return incomplete('REQUEST_OR_PARSE_FAILED')
    }

    const object = record(body)
    if (route.kind === 'board') {
      return id(object?.id) === route.boardId && object?.type === 'scrum'
        ? result('succeeded', 'OK')
        : incomplete('MISSING_OR_INVALID_BOARD_METADATA')
    }
    if (route.kind === 'configuration') {
      if (!hasColumnMappings(object?.columnConfig)) return incomplete('MISSING_OR_INVALID_COLUMN_MAPPINGS')
      if (id(object?.id) !== route.boardId || object?.type !== 'scrum' || id(record(object.filter)?.id) !== route.filterId) {
        return incomplete('MISSING_OR_INVALID_BOARD_CONFIGURATION')
      }
      return result('succeeded', 'OK')
    }

    const bareProjects = route.kind === 'projects' && Array.isArray(body)
    const entries = bareProjects ? body : route.kind === 'issues' ? object?.issues : object?.values
    if (!Array.isArray(entries)) return incomplete('MISSING_EXPECTED_RESPONSE_DATA')
    for (const entry of entries) {
      const row = record(entry)
      const rowId = id(row?.id)
      if (!rowId) return incomplete('INVALID_RECORD_ID')
      if (routeIds.has(rowId)) return incomplete('DUPLICATE_RECORD_ID')
      routeIds.add(rowId)
      if (route.kind === 'sprints') {
        if (row?.state !== (rowId === activeSprintId ? 'active' : 'future') || !id(row.originBoardId)) {
          return incomplete('MISSING_OR_INVALID_SPRINT_METADATA')
        }
      }
      if (route.kind === 'issues') {
        const fields = record(row?.fields)
        if (!id(record(fields?.project)?.id) || !id(record(fields?.status)?.id) || record(fields?.issuetype)?.subtask !== false) {
          return incomplete('MISSING_OR_INVALID_ISSUE_FIELDS')
        }
        budget.issueIds.add(rowId)
        if (budget.issueIds.size > 200) return incomplete('ISSUE_LIMIT_EXCEEDED')
      }
    }

    next = undefined
    if (bareProjects) break
    if (!object) return incomplete('MISSING_EXPECTED_RESPONSE_DATA')
    if (route.kind === 'issues') {
      if (object.isLast === true && !object.nextPageToken) break
      if (object.isLast === true || typeof object.nextPageToken !== 'string' || !object.nextPageToken) {
        return incomplete('INCONSISTENT_TOKEN_PAGINATION')
      }
      next = withQuery(route.path, 'nextPageToken', object.nextPageToken)
      continue
    }

    const pageTotal = object.total
    if (typeof pageTotal === 'number' && Number.isSafeInteger(pageTotal) && pageTotal >= 0) {
      if (total !== undefined && pageTotal !== total) return incomplete('OFFSET_TOTAL_CHANGED')
      total = pageTotal
    } else if (pageTotal !== undefined) {
      return incomplete('INCONSISTENT_OFFSET_PAGINATION')
    }

    const end = offset + entries.length
    const more = total === undefined ? object.isLast === false : end < total
    if (object.startAt !== offset ||
        (total === undefined && typeof object.isLast !== 'boolean') ||
        (total !== undefined && end > total) ||
        (object.isLast === true && more) ||
        (object.isLast === false && !more) ||
        (more && end === offset)) {
      return incomplete('INCONSISTENT_OFFSET_PAGINATION')
    }
    if (more) {
      offset = end
      next = withQuery(route.path, 'startAt', offset)
    }
  }

  if (!('expectedIds' in route)) return incomplete('MISSING_EXPECTED_RESPONSE_DATA')
  const expectedIds = new Set(route.expectedIds)
  if ([...routeIds].some((value) => !expectedIds.has(value))) return incomplete('FIXTURE_CHANGED')
  return routeIds.size === expectedIds.size
    ? result('succeeded', 'OK')
    : result('filtered', 'MISSING_EXPECTED_FIXTURE_RECORDS')
}

export async function collectDevReads(request: Request) {
  const budget = { remaining: 100, issueIds: new Set<Id>() }
  const results: RouteResult[] = []
  for (const route of routes) {
    results.push(await collectRoute(route, request, budget))
  }
  return {
    status: results.every(({ outcome }) => outcome === 'succeeded')
      ? 'Collected for fixture validation' as const
      : 'Incomplete' as const,
    results,
  }
}
