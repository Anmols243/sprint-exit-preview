import type {
  BoardEvidence, CaptureResult, Choice, ChoiceResult, Id, Incomplete, Issue, Selection, Stale, Unavailable,
} from '../preview/types'
import { isJiraConsentError, type JiraGet } from './transport'

type Row = Record<string, unknown>
type Query = Readonly<Record<string, string>>
type Pair<T> = readonly [T, T]
type ListedSprint = Choice & { state: 'active' | 'future' | 'closed'; originBoardId?: Id }
type Sprint = ListedSprint & { originBoardId: Id }
type BoardScope = Choice & { projectIds: readonly Id[]; singleProjectKey?: string }
type ColumnMapping = { columns: readonly (readonly Id[])[]; columnNames: readonly (string | null)[] }
type ConfiguredBoard = BoardScope & ColumnMapping & { filterId: Id; jql: string }
type ReadIssue = Omit<Issue, 'kind'> & { projectId: Id; typeId: Id | undefined; subtask: boolean }
export type ChoiceInput = { boardIds?: Selection['boardIds']; activeSprintId?: Id }

type Proof<T> = (input: T) => boolean | Promise<boolean>
type ProjectShapeReason = 'board-project-style-missing' | 'board-project-style-unrecognized' | 'board-project-type-unrecognized'
export type ProjectScopeDiagnostic = { boardId: Id; reason: ProjectShapeReason; resolution: 'verified-fixture' }

// Bind evidence to the current Jira site and caller when supplying these checks on the server.
export type TrustedEvidence = {
  destinationFromCallerReads?: true
  destinationEligible?: Proof<{ activeSprint: Sprint; destinationSprint: Sprint; boards: Pair<ConfiguredBoard> }>
  emptyMembershipVerified?: Proof<{ activeSprint: Sprint; board: ConfiguredBoard }>
  companyManagedSoftwareVerified?: (input: { boardId: Id; projectId: Id }) => boolean
  onProjectScopeFallback?: (diagnostic: ProjectScopeDiagnostic) => void
}

const agile = '/rest/agile/1.0'
const software = '/rest/software/1.0'
const maxRequests = 100
const maxVisibleIssues = 200
const pageSize = '50'
const issueFields = 'project,status,issuetype,parent,sprint,subtasks'

class ReadFailure extends Error {
  constructor(readonly result: Unavailable | Incomplete | Stale, readonly forbiddenIssueContinuation = false) {
    super(result.state)
  }
}

function incomplete(reason: string): never {
  throw new ReadFailure({ state: 'incomplete', reasons: [reason] })
}

function stale(reason: Stale['reason'] = 'inputs-changed'): never {
  throw new ReadFailure({ state: 'stale', reason })
}

function failure(error: unknown): Unavailable | Incomplete | Stale {
  // Forge prompts for consent only if this exception escapes the invocation.
  if (isJiraConsentError(error)) throw error
  return error instanceof ReadFailure ? error.result : { state: 'unavailable', reason: 'request-failed' }
}

function record(value: unknown): Row | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined
}

function isId(value: unknown): value is Id {
  return typeof value === 'string' && /^[1-9][0-9]*$/.test(value)
}

function readId(value: unknown): Id | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  if (isId(value)) return value
}

function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) incomplete('response-invalid')
  return value
}

function readChoice(value: unknown): Choice {
  const row = record(value)
  const id = readId(row?.id)
  if (!id) incomplete('response-invalid')
  return { id, label: label(row?.name) }
}

function isBoardPair(value: unknown): value is Selection['boardIds'] {
  return Array.isArray(value) && value.length === 2 && isId(value[0]) && isId(value[1]) && value[0] !== value[1]
}

function sameValues(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second)
}

async function withinDeadline<T>(deadline: number, action: () => T | Promise<T>): Promise<T> {
  const remaining = deadline - Date.now()
  if (remaining <= 0) incomplete('page-failed')
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ReadFailure({ state: 'incomplete', reasons: ['page-failed'] })), remaining)
    })
    return await Promise.race([Promise.resolve().then(action), timeout])
  } finally {
    clearTimeout(timer)
  }
}

function boundedReader(get: JiraGet) {
  let requests = 0
  const deadline = Date.now() + 22_000

  async function read(path: string, query?: Query): Promise<unknown> {
    if (requests >= maxRequests) incomplete('page-limit')
    requests += 1
    let response: Awaited<ReturnType<JiraGet>>
    try {
      response = await withinDeadline(deadline, () => get(path, query))
    } catch (error) {
      if (isJiraConsentError(error)) throw error
      return incomplete('page-failed')
    }
    if ([401, 403, 404].includes(response.status)) {
      const forbiddenIssueContinuation = response.status === 403 && query?.nextPageToken !== undefined
      throw new ReadFailure({ state: 'unavailable', reason: 'access' }, forbiddenIssueContinuation)
    }
    if (response.status !== 200) incomplete('page-failed')
    return response.body
  }

  async function proves<T>(proof: Proof<T> | undefined, input: T): Promise<boolean> {
    return proof !== undefined && (await withinDeadline(deadline, () => proof(input))) === true
  }

  return { read, proves }
}

type Read = ReturnType<typeof boundedReader>['read']

async function readOffsetPages(read: Read, path: string, query: Query, bareArray = false): Promise<unknown[]> {
  const values: unknown[] = []
  let total: number | undefined
  for (;;) {
    const startAt = values.length
    const pageQuery = { ...query, maxResults: pageSize, startAt: String(startAt) }
    const response = await read(path, bareArray && startAt === 0 ? undefined : pageQuery)
    if (bareArray && startAt === 0 && Array.isArray(response)) return response

    const page = record(response)
    if (!page || !Array.isArray(page.values)) incomplete('response-invalid')
    const { values: entries, isLast } = page
    if (page.total !== undefined) {
      if (typeof page.total !== 'number' || !Number.isSafeInteger(page.total) || page.total < 0 ||
          (total !== undefined && page.total !== total)) incomplete('pagination-invalid')
      total = page.total
    }
    const end = startAt + entries.length
    const more = total === undefined ? isLast === false : end < total
    if (page.startAt !== startAt || (isLast !== undefined && typeof isLast !== 'boolean') ||
        (total === undefined && isLast === undefined) || (total !== undefined && end > total) ||
        (isLast === true && more) || (isLast === false && !more) || (more && entries.length === 0)) {
      incomplete('pagination-invalid')
    }

    values.push(...entries)
    if (!more) return values
  }
}

function uniqueById<T extends { id: Id }>(values: readonly T[]): Map<Id, T> {
  const result = new Map(values.map((value) => [value.id, value]))
  if (values.length !== result.size) incomplete('response-invalid')
  return result
}

function projectTypeKey(value: unknown): string | undefined {
  const key = record(value)?.key ?? value
  if (typeof key !== 'string') return undefined
  return (/^ProjectTypeKey\{key='([a-z][a-z0-9_-]*)'\}$/i.exec(key)?.[1] ??
    /^[a-z][a-z0-9_-]*$/i.exec(key)?.[0])?.toLowerCase()
}

function rejectProjectConflict(row: Row, source: 'board' | 'issue'): void {
  const type = projectTypeKey(row.projectTypeKey)
  if (type !== undefined && type !== 'software') incomplete(source + '-project-type-unexpected')
  const styleValue = record(row.style)?.key ?? row.style
  const style = typeof styleValue === 'string' ? styleValue.toLowerCase().trim().replace(/[ _]/g, '-') : undefined
  if (style === 'next-gen' || style === 'nextgen' || style === 'team-managed') {
    incomplete(source + '-project-style-non-classic')
  }
}

async function boardScope(read: Read, board: Choice, evidence: TrustedEvidence = {}): Promise<BoardScope> {
  const values = await readOffsetPages(read, agile + '/board/' + board.id + '/project/full', {}, true)
  if (values.length === 0) incomplete('board-projects-absent')
  const projects = await Promise.all(values.map(async (value) => {
    const row = record(value)
    const id = readId(row?.id)
    if (!row || !id) incomplete('response-invalid')

    rejectProjectConflict(row, 'board')
    const unresolved: ProjectShapeReason[] = []
    const style = typeof row.style === 'string' ? row.style.toLowerCase() : undefined
    if (style !== 'classic') {
      unresolved.push(row.style == null || style?.trim() === '' ? 'board-project-style-missing' : 'board-project-style-unrecognized')
    }
    if (row.projectTypeKey !== undefined && row.projectTypeKey !== 'software' &&
        row.projectTypeKey !== "ProjectTypeKey{key='software'}") {
      unresolved.push('board-project-type-unrecognized')
    }
    let key = typeof row.key === 'string' ? row.key.toUpperCase() : undefined
    if (evidence.destinationFromCallerReads && values.length === 1 &&
        (unresolved.length > 0 || projectTypeKey(row.projectTypeKey) !== 'software')) {
      const project = record(await callerEvidence(() => read('/rest/api/3/project/' + id)))
      if (readId(project?.id) !== id || projectTypeKey(project?.projectTypeKey) !== 'software' ||
          typeof project?.style !== 'string' || project.style.toLowerCase() !== 'classic') {
        incomplete('destination-unverified')
      }
      const directKey = typeof project.key === 'string' ? project.key.toUpperCase() : undefined
      if (key && directKey && key !== directKey) incomplete('destination-unverified')
      key = directKey ?? key
    } else if (unresolved.length > 0) {
      if (values.length !== 1 || !evidence.companyManagedSoftwareVerified?.({ boardId: board.id, projectId: id })) {
        incomplete(unresolved[0])
      }
      for (const reason of unresolved) {
        evidence.onProjectScopeFallback?.({ boardId: board.id, reason, resolution: 'verified-fixture' })
      }
    }
    return { id, key }
  }))
  return {
    ...board, projectIds: [...uniqueById(projects).keys()].sort(),
    singleProjectKey: projects.length === 1 ? projects[0].key : undefined,
  }
}

function readColumns(value: unknown): ColumnMapping {
  const columns = record(value)?.columns
  if (!Array.isArray(columns) || columns.length === 0) incomplete('mapping-invalid')

  const seen = new Set<Id>()
  const columnNames: (string | null)[] = []
  const mappings = columns.map((column, index) => {
    const row = record(column)
    const statuses = row?.statuses
    if (!Array.isArray(statuses) || (index === columns.length - 1 && statuses.length === 0)) {
      incomplete('mapping-invalid')
    }
    columnNames.push(typeof row?.name === 'string' ? row.name : null)
    return statuses.map((status) => {
      const id = readId(record(status)?.id)
      if (!id || seen.has(id)) incomplete('mapping-invalid')
      seen.add(id)
      return id
    }).sort()
  })
  return { columns: mappings, columnNames }
}

async function readBoard(read: Read, boardId: Id, evidence?: TrustedEvidence): Promise<ConfiguredBoard> {
  const path = agile + '/board/' + boardId
  const [metadata, configuration] = await Promise.all([read(path), read(path + '/configuration')])
  const choice = readChoice(metadata)
  const config = record(configuration)
  if (!config || choice.id !== boardId || readId(config.id) !== boardId) incomplete('response-invalid')
  if (record(metadata)?.type !== 'scrum' || (config.type !== undefined && config.type !== 'scrum')) {
    incomplete('board-type-unverified')
  }

  const filterId = readId(record(config.filter)?.id)
  const fromCallerReads = evidence?.destinationFromCallerReads === true
  if (!filterId) incomplete(fromCallerReads ? 'destination-unverified' : 'board-filter-missing')
  const mapping = readColumns(config.columnConfig)
  const readFilter = () => read('/rest/api/3/filter/' + filterId)
  const [scope, filter] = await Promise.all([
    boardScope(read, choice, evidence), fromCallerReads ? callerEvidence(readFilter) : readFilter(),
  ])
  const filterRow = record(filter)
  if (readId(filterRow?.id) !== filterId || typeof filterRow?.jql !== 'string' || !filterRow.jql.trim()) {
    incomplete(fromCallerReads ? 'destination-unverified' : 'response-invalid')
  }

  return { ...scope, filterId, ...mapping, jql: filterRow.jql }
}

async function discoverBoards(read: Read, evidence: TrustedEvidence, allowedIds?: Pair<Id>): Promise<Choice[]> {
  const rows = await readOffsetPages(read, agile + '/board', { type: 'scrum' })
  const candidates = rows.flatMap((value) => {
    const row = record(value)
    if (allowedIds && !allowedIds.some((id) => id === readId(row?.id))) return []
    const type = row?.type
    if (typeof type !== 'string') incomplete('response-invalid')
    return type === 'scrum' ? [readChoice(value)] : []
  })
  const boards: Choice[] = []
  for (const candidate of uniqueById(candidates).values()) {
    try {
      await boardScope(read, candidate, evidence)
    } catch (error) {
      const result = failure(error)
      if (result.state === 'incomplete' &&
          (result.reasons[0].startsWith('board-project') || result.reasons[0] === 'destination-unverified')) continue
      if (result.state === 'unavailable' && result.reason === 'access') continue
      throw error
    }
    boards.push(candidate)
  }
  return boards
}

function readListedSprint(value: unknown): ListedSprint {
  const choice = readChoice(value)
  const row = record(value)
  const state = row?.state
  const originBoardId = readId(row?.originBoardId)
  if ((row?.originBoardId !== undefined && !originBoardId) ||
      (state !== 'active' && state !== 'future' && state !== 'closed')) incomplete('response-invalid')
  return { ...choice, state, originBoardId }
}

function readSprint(value: unknown): Sprint {
  return requireSprintOrigin(readListedSprint(value))
}

function requireSprintOrigin(sprint: ListedSprint): Sprint {
  if (sprint.originBoardId === undefined) incomplete('response-invalid')
  return { ...sprint, originBoardId: sprint.originBoardId }
}

function sameSprint(first: Sprint, second: Sprint): boolean {
  return first.id === second.id && first.state === second.state && first.originBoardId === second.originBoardId
}

function compatibleListedSprints(first: ListedSprint, second: ListedSprint): boolean {
  return first.id === second.id && first.state === second.state &&
    (first.originBoardId === undefined || second.originBoardId === undefined || first.originBoardId === second.originBoardId)
}

async function sprintById(read: Read, id: Id): Promise<Sprint> {
  const sprint = readSprint(await read(agile + '/sprint/' + id))
  if (sprint.id !== id) incomplete('response-invalid')
  return sprint
}

async function sharedSprints<T extends ListedSprint>(
  read: Read, [first, second]: Pair<Id>, decode: (value: unknown) => T,
  activeSprintIdForCallerProof?: Id,
): Promise<Map<Id, T>> {
  async function forBoard(id: Id): Promise<Map<Id, T>> {
    const rows = await readOffsetPages(read, agile + '/board/' + id + '/sprint', { state: 'active,future' })
    if (!activeSprintIdForCallerProof) return uniqueById(rows.map(decode))

    const seen = new Set<Id>()
    const sprints = new Map<Id, T>()
    for (const row of rows) {
      const sprintId = readId(record(row)?.id)
      if (!sprintId) incomplete('response-invalid')
      if (seen.has(sprintId)) {
        if (sprintId === activeSprintIdForCallerProof) incomplete('response-invalid')
        sprints.delete(sprintId)
        continue
      }
      seen.add(sprintId)
      try {
        sprints.set(sprintId, decode(row))
      } catch (error) {
        if (sprintId === activeSprintIdForCallerProof) throw error
        failure(error)
      }
    }
    return sprints
  }
  const [firstSprints, secondSprints] = await Promise.all([forBoard(first), forBoard(second)])
  const shared = new Map<Id, T>()
  for (const sprint of firstSprints.values()) {
    const other = secondSprints.get(sprint.id)
    if (!other) continue
    if (!compatibleListedSprints(sprint, other) || sprint.state === 'closed') {
      if (activeSprintIdForCallerProof && sprint.id !== activeSprintIdForCallerProof) continue
      stale()
    }
    shared.set(sprint.id, sprint.originBoardId === undefined ? other : sprint)
  }
  return shared
}

function asChoice({ id, label }: Choice): Choice {
  return { id, label }
}

// Accept a project equality, an optional single label equality, and optional rank sorting.
// Both board project reads must independently resolve the same single project.
const projectFilter = /^\s*project\s*=\s*(?:"([a-z0-9_]+)"|([a-z0-9_]+))(?:\s+and\s+labels\s*=\s*(?:"[a-z0-9_-]+"|[a-z0-9_-]+))?(?:\s+order\s+by\s+rank(?:\s+(?:asc|desc))?)?\s*$/i

function provesCallerDestination(
  boards: Pair<ConfiguredBoard>, activeSprint: Sprint, destination: Sprint | undefined, listed: ListedSprint | undefined,
): destination is Sprint {
  if (!destination || destination.state !== 'future' || !listed || !compatibleListedSprints(destination, listed)) return false
  if (!boards.some(board => board.id === activeSprint.originBoardId) ||
      !boards.some(board => board.id === destination.originBoardId)) return false

  const [first, second] = boards
  const [projectId] = first.projectIds
  if (projectId !== second.projectIds[0] ||
      (first.singleProjectKey && second.singleProjectKey && first.singleProjectKey !== second.singleProjectKey)) return false
  return boards.every(board => {
    if (board.projectIds.length !== 1) return false
    const project = projectFilter.exec(board.jql)
    const operand = (project?.[1] ?? project?.[2])?.toUpperCase()
    return operand !== undefined && (operand === projectId || operand === board.singleProjectKey)
  })
}

function callerEvidence<T>(read: () => Promise<T>): Promise<T | undefined> {
  return read().catch(error => {
    failure(error)
    return undefined
  })
}

type ChoiceScope = {
  boardIds: Selection['boardIds']
  sprintPairs: readonly Pick<Selection, 'activeSprintId' | 'destinationSprintId'>[]
}

export async function listChoices(
  get: JiraGet, input: unknown, evidence: TrustedEvidence = {}, scope?: ChoiceScope,
): Promise<ChoiceResult> {
  try {
    const query = record(input)
    if (!query) incomplete('invalid-selection')
    const { boardIds, activeSprintId } = query
    if ((boardIds !== undefined && !isBoardPair(boardIds)) ||
        (activeSprintId !== undefined && (!boardIds || !isId(activeSprintId)))) incomplete('invalid-selection')
    const scopedPair = scope?.sprintPairs.find(pair => pair.activeSprintId === activeSprintId)
    if (scope && ((boardIds && !boardIds.every((id) => scope.boardIds.includes(id))) ||
        (activeSprintId && !scopedPair))) incomplete('destination-unverified')

    const { read, proves } = boundedReader(get)
    const fromCallerReads = evidence.destinationFromCallerReads === true
    const boards = await discoverBoards(read, evidence, scope?.boardIds ?? (fromCallerReads ? boardIds : undefined))
    const activeSprints: Choice[] = []
    const futureSprints: Choice[] = []
    if (!boardIds) return { state: 'ready', boards, activeSprints, futureSprints }

    const [first, second] = boardIds
    const [firstBoard, secondBoard, sprints] = await Promise.all([
      readBoard(read, first, evidence), readBoard(read, second, evidence),
      sharedSprints(read, boardIds, scope || fromCallerReads ? readListedSprint : readSprint,
        fromCallerReads ? activeSprintId : undefined),
    ])
    if (!boardIds.every((id) => boards.some((board) => board.id === id))) incomplete('board-scope-unverified')
    activeSprints.push(...[...sprints.values()]
      .filter(sprint => sprint.state === 'active' &&
        (!scope || scope.sprintPairs.some(pair => pair.activeSprintId === sprint.id))).map(asChoice))
    if (!activeSprintId) return { state: 'ready', boards, activeSprints, futureSprints }
    if (fromCallerReads && !sameValues(firstBoard.columns, secondBoard.columns)) incomplete('mapping-mismatch')

    // Board listings can omit sprint origins. The direct read supplies the missing evidence.
    async function verifySprint(listing: ListedSprint): Promise<Sprint> {
      if (!scope && !fromCallerReads) return requireSprintOrigin(listing)
      const current = await sprintById(read, listing.id)
      if (!compatibleListedSprints(current, listing)) stale()
      return current
    }

    const listedActive = sprints.get(activeSprintId)
    if (listedActive?.state !== 'active') incomplete('active-sprint-unverified')
    const activeSprint = await verifySprint(listedActive)
    const configuredBoards: Pair<ConfiguredBoard> = [firstBoard, secondBoard]
    for (const listing of sprints.values()) {
      if (listing.state !== 'future' || (scopedPair && listing.id !== scopedPair.destinationSprintId)) continue
      const destinationSprint = fromCallerReads
        ? await callerEvidence(() => sprintById(read, listing.id))
        : await verifySprint(listing)
      if (destinationSprint && (fromCallerReads
        ? provesCallerDestination(configuredBoards, activeSprint, destinationSprint, listing)
        : await proves(evidence.destinationEligible, { activeSprint, destinationSprint, boards: configuredBoards }))) {
        futureSprints.push(asChoice(destinationSprint))
      }
    }
    if (futureSprints.length === 0) incomplete('destination-unverified')
    return { state: 'ready', boards, activeSprints, futureSprints }
  } catch (error) {
    const result = failure(error)
    return result.state === 'stale' ? { state: 'incomplete', reasons: [result.reason] } : result
  }
}

function readIssue(value: unknown, sprintId: Id, verifiedFixtureProject: (id: Id) => boolean): ReadIssue {
  const row = record(value)
  const fields = record(row?.fields)
  const status = record(fields?.status)
  const id = readId(row?.id)
  const project = record(fields?.project)
  const projectId = readId(project?.id)
  const statusId = readId(status?.id)
  const issueType = record(fields?.issuetype)
  const subtask = issueType?.subtask
  const sprint = record(fields?.sprint)
  const observedSprintId = readId(sprint?.id)
  if (!row || !fields || !id || !projectId || !statusId || !observedSprintId || typeof subtask !== 'boolean' ||
      (sprint?.state !== 'active' && sprint?.state !== 'future' && sprint?.state !== 'closed')) {
    incomplete('response-invalid')
  }
  if (observedSprintId !== sprintId || sprint.state !== 'active') stale()
  if (project && verifiedFixtureProject(projectId)) rejectProjectConflict(project, 'issue')

  const subtasks = fields.subtasks
  if (subtasks !== undefined && (!Array.isArray(subtasks) ||
      subtasks.some((child: unknown) => !readId(record(child)?.id)))) incomplete('response-invalid')

  return {
    id,
    key: label(row.key),
    projectId,
    statusId,
    statusName: label(status?.name),
    typeId: readId(issueType?.id),
    subtask,
    hasRelevantSubtasks: Array.isArray(subtasks) ? subtasks.length > 0 : 'unknown',
  }
}

async function readIssues(
  read: Read, path: string, sprintId: Id, visible: Set<Id>, verifiedFixtureProject: (id: Id) => boolean,
): Promise<Map<Id, ReadIssue>> {
  const issues = new Map<Id, ReadIssue>()
  const tokens = new Set<string>()
  let nextPageToken: string | undefined
  for (;;) {
    const page = record(await read(path, {
      fields: issueFields, maxResults: pageSize, ...(nextPageToken === undefined ? {} : { nextPageToken }),
    }))
    if (!page || !Array.isArray(page.issues)) incomplete('response-invalid')
    if (page.warningMessages !== undefined &&
        (!Array.isArray(page.warningMessages) || page.warningMessages.length > 0)) incomplete('page-failed')
    const token = page.nextPageToken
    if (page.isLast !== undefined && typeof page.isLast !== 'boolean') incomplete('pagination-invalid')
    if (token !== undefined && token !== null && (typeof token !== 'string' || !token.trim())) {
      incomplete('pagination-invalid')
    }
    if (typeof token === 'string') {
      if (page.isLast === true || tokens.has(token)) incomplete('pagination-invalid')
      tokens.add(token)
    } else if (page.isLast !== true) {
      incomplete('pagination-invalid')
    }

    for (const value of page.issues) {
      const issue = readIssue(value, sprintId, verifiedFixtureProject)
      visible.add(issue.id)
      if (visible.size > maxVisibleIssues) incomplete('issue-limit')
      if (issues.has(issue.id)) incomplete('pagination-invalid')
      issues.set(issue.id, issue)
    }
    if (typeof token !== 'string') return issues
    nextPageToken = token
  }
}

async function classifyIssueTypes(read: Read, sprintIssues: ReadIssue[]): Promise<Issue[]> {
  const standardByTypeId = new Map<Id, boolean>()
  const issues: Issue[] = []

  for (const { typeId, subtask, projectId: _projectId, ...issue } of sprintIssues.sort((a, b) => a.id.localeCompare(b.id))) {
    if (!subtask && typeId && !standardByTypeId.has(typeId)) {
      const type = record(await read('/rest/api/3/issuetype/' + typeId))
      standardByTypeId.set(typeId, readId(type?.id) === typeId && type?.hierarchyLevel === 0 && type.subtask === false)
    }
    const standard = !subtask && typeId !== undefined && standardByTypeId.get(typeId) === true
    issues.push({ ...issue, kind: standard ? 'standard' : 'unsupported' })
  }
  return issues
}

function matchesListedSprint(sprint: Sprint, sprints: Map<Id, ListedSprint>): boolean {
  const listed = sprints.get(sprint.id)
  return listed !== undefined && compatibleListedSprints(sprint, listed)
}

function boardInputs({ filterId, jql, projectIds, columns, columnNames }: ConfiguredBoard) {
  return { filterId, jql, projectIds, columns, columnNames }
}

export async function capturePreview(get: JiraGet, selection: Selection, evidence: TrustedEvidence = {}): Promise<CaptureResult> {
  try {
    if (!selection || !isBoardPair(selection.boardIds) || !isId(selection.activeSprintId) ||
        !isId(selection.destinationSprintId) || selection.activeSprintId === selection.destinationSprintId) {
      incomplete('invalid-selection')
    }
    const { activeSprintId, boardIds, destinationSprintId } = selection
    const [first, second] = boardIds
    const { read, proves } = boundedReader(get)
    const fromCallerReads = evidence.destinationFromCallerReads === true
    const callerProof = fromCallerReads ? activeSprintId : undefined
    const readDestination = () => fromCallerReads
      ? callerEvidence(() => sprintById(read, destinationSprintId))
      : sprintById(read, destinationSprintId)
    const [activeSprint, destinationSprint, firstBoard, secondBoard, sprints] = await Promise.all([
      sprintById(read, activeSprintId), readDestination(),
      readBoard(read, first, evidence), readBoard(read, second, evidence),
      sharedSprints(read, boardIds, readListedSprint, callerProof),
    ])
    if (activeSprint.state === 'closed') stale('sprint-closed')
    if (activeSprint.state !== 'active') stale()
    const sharedActive = sprints.get(activeSprintId)
    if (!sharedActive) incomplete('active-sprint-unverified')
    if (!compatibleListedSprints(activeSprint, sharedActive)) stale()
    if (!sameValues(firstBoard.columns, secondBoard.columns)) incomplete('mapping-mismatch')

    const sharedDestination = sprints.get(destinationSprintId)
    const boards: Pair<ConfiguredBoard> = [firstBoard, secondBoard]
    if (!sharedDestination || destinationSprint?.state !== 'future' ||
        !compatibleListedSprints(destinationSprint, sharedDestination) ||
        (fromCallerReads && !provesCallerDestination(boards, activeSprint, destinationSprint, sharedDestination))) {
      incomplete('destination-unverified')
    }

    const visible = new Set<Id>()
    const verifiedFixtureProject = (projectId: Id) =>
      boards.some(({ id }) => evidence.companyManagedSoftwareVerified?.({ boardId: id, projectId }) === true)
    const sprintIssuePath = '/sprint/' + activeSprintId + '/issue'
    const sprintIssues = await readIssues(read, software + sprintIssuePath, activeSprintId, visible, verifiedFixtureProject)
    const boardIssues: Pair<Map<Id, ReadIssue>> = [
      await readIssues(read, software + '/board/' + first + sprintIssuePath, activeSprintId, visible, verifiedFixtureProject),
      await readIssues(read, software + '/board/' + second + sprintIssuePath, activeSprintId, visible, verifiedFixtureProject),
    ]

    const issues = await classifyIssueTypes(read, [...sprintIssues.values()])
    const membershipVerified = await Promise.all(boards.map((board, index) =>
      boardIssues[index].size > 0 || proves(evidence.emptyMembershipVerified, { activeSprint, board }),
    ))

    const destinationVerified = fromCallerReads || await proves(evidence.destinationEligible, { activeSprint, destinationSprint, boards })

    const [finalActive, finalDestination, finalFirst, finalSecond, finalSprints] = await Promise.all([
      sprintById(read, activeSprintId), readDestination(),
      readBoard(read, first, evidence), readBoard(read, second, evidence),
      sharedSprints(read, boardIds, readListedSprint, callerProof),
    ])
    if (finalActive.state === 'closed') stale('sprint-closed')
    if (fromCallerReads && !provesCallerDestination(
      [finalFirst, finalSecond], finalActive, finalDestination, finalSprints.get(destinationSprintId),
    )) incomplete('destination-unverified')
    if (!sameSprint(activeSprint, finalActive) || !finalDestination || !sameSprint(destinationSprint, finalDestination) ||
        !sameValues(boardInputs(firstBoard), boardInputs(finalFirst)) ||
        !sameValues(boardInputs(secondBoard), boardInputs(finalSecond)) ||
        !matchesListedSprint(finalActive, finalSprints) || !matchesListedSprint(finalDestination, finalSprints)) stale()

    if (membershipVerified.some((verified) => !verified)) incomplete('membership-unverified')

    const toBoardEvidence = (board: ConfiguredBoard, members: Map<Id, ReadIssue>): BoardEvidence => {
      for (const member of members.values()) {
        const sprintIssue = sprintIssues.get(member.id)
        if (!sprintIssue || !board.projectIds.includes(member.projectId) ||
            member.projectId !== sprintIssue.projectId || member.statusId !== sprintIssue.statusId ||
            member.subtask !== sprintIssue.subtask ||
            (member.typeId !== undefined && sprintIssue.typeId !== undefined && member.typeId !== sprintIssue.typeId) ||
            (member.hasRelevantSubtasks !== 'unknown' &&
              sprintIssue.hasRelevantSubtasks !== 'unknown' &&
              member.hasRelevantSubtasks !== sprintIssue.hasRelevantSubtasks)) stale()
      }
      const { id, label, filterId, columns } = board
      return { id, label, filterId, columns, memberIds: [...members.keys()].sort() }
    }
    const capturedBoards: Pair<BoardEvidence> = [
      toBoardEvidence(finalFirst, boardIssues[0]), toBoardEvidence(finalSecond, boardIssues[1]),
    ]
    if (!destinationVerified) incomplete('destination-unverified')
    return {
      state: 'ready',
      capture: {
        selection: { activeSprintId, boardIds: [first, second], destinationSprintId },
        capturedAt: new Date().toISOString(),
        issues,
        boards: capturedBoards,
      },
    }
  } catch (error) {
    const result = failure(error)
    if (error instanceof ReadFailure && error.forbiddenIssueContinuation) return result
    return result.state === 'unavailable' && result.reason === 'access'
      ? { state: 'incomplete', reasons: ['route-denied'] }
      : result
  }
}
