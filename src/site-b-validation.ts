import { randomUUID } from 'node:crypto'
import { getAppContext } from '@forge/api'
import { makeResolver, type Request } from '@forge/resolver'
import { isAccountId, makePreviewHandlers } from './index'
import { capturePreview, listChoices, type ProjectScopeDiagnostic, type TrustedEvidence } from './jira/capture'
import { jiraGetAsCaller } from './jira/transport'
import type { Capture, Incomplete, Selection } from './preview/types'
import { readSelection } from './previews/snapshots'

type ReadEvidence = { path: string; status: number; outcome: string }

// Site B's public tenant_info response binds one-atlas-qaax.atlassian.net to this Jira site ARI.
const fixtureInstallContext = 'ari:cloud:jira::site/cc73337f-72d6-46b8-80ce-3494c96a1429'
const broadBoardId = '180'
const mobileBoardId = '181'
const fixtureProjectId = '10202'
const fixtureActiveSprintId = '5208'
const fixtureDestinationSprintId = '5209'

function matchesFixtureBoards(boardIds: readonly string[] | undefined): boolean {
  return Array.isArray(boardIds) && boardIds.length === 2 &&
    boardIds.includes(broadBoardId) && boardIds.includes(mobileBoardId)
}

function matchesFixtureFilter(jql: string, isMobile: boolean): boolean {
  const [predicates, ranking, ...extra] = jql.trim().split(/\s+order\s+by\s+/i)
  // Jira requires ascending Rank for board ranking, and the Rank field's spelling is case sensitive.
  if (extra.length || !ranking || !/^(?:Rank|"Rank"|'Rank')\s+[Aa][Ss][Cc]$/.test(ranking)) return false
  const clauses = predicates.split(/\s+and\s+/i)
  const project = /^project\s*=\s*(?:SXB|"SXB"|'SXB')$/i
  if (!isMobile) return clauses.length === 1 && project.test(clauses[0])

  return clauses.length === 2 && clauses.some((clause) => project.test(clause)) && clauses.some((clause) => {
    const label = /^labels\s*=\s*(.+)$/i.exec(clause)?.[1]
    return label === 'sprint-exit-mobile' || label === '"sprint-exit-mobile"' || label === "'sprint-exit-mobile'"
  })
}

const expectedColumnNames = ['to do', 'in progress', 'done']
const fixtureStatusByIssueKey = new Map([
  ['SXB-1', 'to do'], ['SXB-2', 'to do'], ['SXB-3', 'done'],
])

function fixtureEvidence(installContext: unknown, selection: Selection): TrustedEvidence {
  if (installContext !== fixtureInstallContext || selection?.activeSprintId !== fixtureActiveSprintId ||
      !matchesFixtureBoards(selection.boardIds)) return {}

  return {
    companyManagedSoftwareVerified: ({ boardId, projectId }) =>
      (boardId === broadBoardId || boardId === mobileBoardId) && projectId === fixtureProjectId,
    // Both native Complete Sprint dialogs offered this destination for the disposable fixture.
    destinationEligible: ({ activeSprint, destinationSprint, boards }) =>
      activeSprint.id === fixtureActiveSprintId && destinationSprint.id === fixtureDestinationSprintId &&
      activeSprint.originBoardId === broadBoardId && destinationSprint.originBoardId === broadBoardId &&
      matchesFixtureBoards(boards.map(({ id }) => id)) &&
      boards.every(({ id, projectIds, jql, columns, columnNames }) =>
        projectIds.length === 1 && projectIds[0] === fixtureProjectId &&
        matchesFixtureFilter(jql, id === mobileBoardId) &&
        columns.length === expectedColumnNames.length && columns.every((ids, index) =>
          ids.length === 1 && columnNames[index]?.trim().toLowerCase() === expectedColumnNames[index],
        ),
      ),
  }
}

function hasFixtureMembership(capture: Capture): boolean {
  const keyById = new Map(capture.issues.map(({ id, key }) => [id, key]))
  const broadKeys = [...fixtureStatusByIssueKey.keys()]
  const mobileKeys = ['SXB-1', 'SXB-3']
  const matches = (ids: readonly string[], expected: readonly string[]) => {
    const keys = new Set(ids.map((id) => keyById.get(id)))
    return ids.length === expected.length && expected.every((key) => keys.has(key))
  }
  return matches([...keyById.keys()], broadKeys) &&
    capture.boards.every(({ id, memberIds }) =>
      matches(memberIds, broadKeys) || (id === mobileBoardId && matches(memberIds, mobileKeys)),
    )
}

function matchesFixtureStatuses({ boards: [board], issues }: Capture): boolean {
  const columnByStatus = new Map(board.columns.map(([id], index) => [id, expectedColumnNames[index]]))
  return issues.every(({ key, statusId, statusName }) => {
    const observed = statusName.trim().toLowerCase()
    return observed === fixtureStatusByIssueKey.get(key) && observed === columnByStatus.get(statusId)
  })
}

const fixtureSelection: Selection = {
  activeSprintId: fixtureActiveSprintId,
  boardIds: [mobileBoardId, broadBoardId],
  destinationSprintId: fixtureDestinationSprintId,
}

function matchesFixtureSelection(selection: Selection | undefined): boolean {
  return selection?.activeSprintId === fixtureActiveSprintId &&
    selection.destinationSprintId === fixtureDestinationSprintId && matchesFixtureBoards(selection.boardIds)
}

function validateFixtureCapture(capture: Capture): Incomplete | undefined {
  if (!matchesFixtureSelection(capture.selection)) return { state: 'incomplete', reasons: ['destination-unverified'] }
  if (!hasFixtureMembership(capture)) return { state: 'incomplete', reasons: ['fixture-membership-mismatch'] }
  if (!matchesFixtureStatuses(capture)) return { state: 'incomplete', reasons: ['destination-unverified'] }
}

function isDevelopment(): boolean {
  return getAppContext().environmentType?.toUpperCase() === 'DEVELOPMENT'
}

function forSiteB<Result>(
  handler: (request: Request<unknown>) => Result,
  select?: (payload: unknown) => unknown,
) {
  return (request: Request<unknown>): Incomplete | Result => {
    if (!isDevelopment()) return { state: 'incomplete', reasons: ['development-only'] }
    if (request.context.installContext !== fixtureInstallContext) {
      return { state: 'incomplete', reasons: ['site-unverified'] }
    }
    if (select && !matchesFixtureSelection(readSelection(select(request.payload)))) {
      return { state: 'incomplete', reasons: ['destination-unverified'] }
    }
    return handler(request)
  }
}

const get = jiraGetAsCaller()
const evidence = fixtureEvidence(fixtureInstallContext, fixtureSelection)
const preview = makePreviewHandlers({
  get,
  now: () => new Date().toISOString(),
  newId: randomUUID,
  evidence,
  validateCapture: validateFixtureCapture,
})

export const handler = makeResolver({
  listChoices: forSiteB(({ payload, context }) => isAccountId(context.accountId)
    ? listChoices(get, payload ?? {}, evidence, fixtureSelection)
    : { state: 'unavailable', reason: 'access' } as const),
  review: forSiteB(preview.review, payload => payload),
  lock: forSiteB(preview.lock, payload => (payload as { selection?: unknown } | null)?.selection),
  open: forSiteB(preview.open),
  runCapture: async ({ payload, context }: Request<Selection>) => {
    if (!isDevelopment()) {
      return { summary: { state: 'incomplete', reasons: ['development-only'] }, routes: [], diagnostics: [] }
    }

    const read = jiraGetAsCaller()
    const routes: ReadEvidence[] = []
    const diagnostics = new Map<string, ProjectScopeDiagnostic>()
    const result = await capturePreview(async (path, query) => {
      const response = await read(path, query)
      const { status, body } = response
      const empty = body !== null && typeof body === 'object' &&
        (('issues' in body && Array.isArray(body.issues) && body.issues.length === 0) ||
          ('values' in body && Array.isArray(body.values) && body.values.length === 0) ||
          (Array.isArray(body) && body.length === 0))
      const outcome = status === 200 ? (empty ? 'empty response' : 'response received')
        : [401, 403, 404].includes(status) ? 'denied' : 'failed'
      routes.push({ path, status, outcome })
      return response
    }, payload, {
      ...fixtureEvidence(context.installContext, payload),
      onProjectScopeFallback: (diagnostic) => {
        diagnostics.set(diagnostic.boardId + ':' + diagnostic.reason, diagnostic)
      },
    })

    const evidenceReport = { routes, diagnostics: [...diagnostics.values()] }
    if (result.state !== 'ready') return { summary: result, ...evidenceReport }
    const { capture } = result
    const invalidCapture = validateFixtureCapture(capture)
    if (invalidCapture) return { summary: invalidCapture, ...evidenceReport }
    return {
      summary: {
        state: result.state,
        sprintMemberIds: capture.issues.map(({ id }) => id),
        boards: capture.boards.map(({ id, memberIds }) => ({ id, memberIds })),
      },
      ...evidenceReport,
    }
  },
})
