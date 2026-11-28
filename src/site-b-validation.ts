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
const fixtureBoardIds = [mobileBoardId, broadBoardId] as const

type Fixture = Pick<Selection, 'activeSprintId' | 'destinationSprintId'> & {
  issueIdentity: 'key' | 'id'
  issueIdentities: readonly [mobileUnfinished: string, apiUnfinished: string, mobileDone: string]
  allowFullMobileMembership?: boolean
}

const baseline: Fixture = {
  activeSprintId: '5208',
  destinationSprintId: '5209',
  issueIdentity: 'key',
  issueIdentities: ['SXB-1', 'SXB-2', 'SXB-3'],
  allowFullMobileMembership: true,
}

function registeredFixtures(): readonly Fixture[] {
  // Set only after both native dialogs offer the exact second destination.
  const ids = process.env.SITE_B_SECOND_FIXTURE?.split(':') ?? []
  if (ids.length !== 5 || ids.some(id => !/^[1-9][0-9]{0,18}$/.test(id)) || new Set(ids.slice(2)).size !== 3) return [baseline]
  const [activeSprintId, destinationSprintId, mobileUnfinished, apiUnfinished, mobileDone] = ids
  if ([activeSprintId, destinationSprintId].some(id => id === baseline.activeSprintId || id === baseline.destinationSprintId) ||
      !readSelection({ boardIds: fixtureBoardIds, activeSprintId, destinationSprintId })) return [baseline]
  return [baseline, {
    activeSprintId, destinationSprintId, issueIdentity: 'id',
    issueIdentities: [mobileUnfinished, apiUnfinished, mobileDone],
  }]
}

function findFixture(selection: Selection | undefined): Fixture | undefined {
  if (!selection || !matchesFixtureBoards(selection.boardIds)) return
  return registeredFixtures().find(fixture => fixture.activeSprintId === selection.activeSprintId &&
    fixture.destinationSprintId === selection.destinationSprintId)
}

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

function fixtureEvidence(installContext: unknown): TrustedEvidence {
  if (installContext !== fixtureInstallContext) return {}

  return {
    companyManagedSoftwareVerified: ({ boardId, projectId }) =>
      (boardId === broadBoardId || boardId === mobileBoardId) && projectId === fixtureProjectId,
    // Both native Complete Sprint dialogs offered this destination for the disposable fixture.
    destinationEligible: ({ activeSprint, destinationSprint, boards }) =>
      registeredFixtures().some(fixture =>
        fixture.activeSprintId === activeSprint.id && fixture.destinationSprintId === destinationSprint.id) &&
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

function hasFixtureMembership(capture: Capture, fixture: Fixture): boolean {
  const identitiesById = new Map(capture.issues.map(issue => [issue.id, issue[fixture.issueIdentity]]))
  const broadIssues = fixture.issueIdentities
  const mobileIssues = [broadIssues[0], broadIssues[2]]
  const matches = (ids: readonly string[], expected: readonly string[]) => {
    const identities = new Set(ids.map(id => identitiesById.get(id)))
    return ids.length === expected.length && expected.every(identity => identities.has(identity))
  }
  return matches([...identitiesById.keys()], broadIssues) &&
    capture.boards.every(({ id, memberIds }) =>
      id === mobileBoardId
        ? matches(memberIds, mobileIssues) || (fixture.allowFullMobileMembership === true && matches(memberIds, broadIssues))
        : matches(memberIds, broadIssues),
    )
}

function matchesFixtureStatuses({ boards: [board], issues }: Capture, fixture: Fixture): boolean {
  const columnByStatus = new Map(board.columns.map(([id], index) => [id, expectedColumnNames[index]]))
  return issues.every(issue => {
    const observed = issue.statusName.trim().toLowerCase()
    const expected = issue[fixture.issueIdentity] === fixture.issueIdentities[2] ? 'done' : 'to do'
    return observed === expected && observed === columnByStatus.get(issue.statusId)
  })
}

function validateFixtureCapture(capture: Capture): Incomplete | undefined {
  const fixture = findFixture(capture.selection)
  if (!fixture) return { state: 'incomplete', reasons: ['destination-unverified'] }
  if (!hasFixtureMembership(capture, fixture)) return { state: 'incomplete', reasons: ['fixture-membership-mismatch'] }
  if (!matchesFixtureStatuses(capture, fixture)) return { state: 'incomplete', reasons: ['destination-unverified'] }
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
    if (select && !findFixture(readSelection(select(request.payload)))) {
      return { state: 'incomplete', reasons: ['destination-unverified'] }
    }
    return handler(request)
  }
}

const get = jiraGetAsCaller()
const evidence = fixtureEvidence(fixtureInstallContext)
const preview = makePreviewHandlers({
  get,
  now: () => new Date().toISOString(),
  newId: randomUUID,
  evidence,
  validateCapture: validateFixtureCapture,
})

export const handler = makeResolver({
  listChoices: forSiteB(({ payload, context }) => isAccountId(context.accountId)
    ? listChoices(get, payload ?? {}, evidence, { boardIds: fixtureBoardIds, sprintPairs: registeredFixtures() })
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
    const registeredScope = matchesFixtureBoards(payload?.boardIds) &&
      registeredFixtures().some(fixture => fixture.activeSprintId === payload.activeSprintId)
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
      ...(registeredScope ? fixtureEvidence(context.installContext) : {}),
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
