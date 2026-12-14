import { createElement } from 'react'
import { act, create } from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import { invoke } from '@forge/bridge'
import { App } from '../src/frontend/index'
import { toPreviewView } from '../src/frontend/preview-view'
import type { LockReply, OpenReply, ReviewReply } from '../src/index'
import type { ChoiceInput } from '../src/jira/capture'
import { predict } from '../src/preview/predict'
import type { Capture, ChoiceResult } from '../src/preview/types'
import type { ObservationView, RecordVerificationReply } from '../src/verification/record'
import { legacyPrediction, fixtureCapture } from './fixtures/shared-sprint'

const statusBridge = vi.hoisted(() => ({ message: '' }))
vi.mock('@forge/bridge', () => {
  const invoke = vi.fn()
  return { invoke, makeInvoke: () => invoke, events: {
    on: async (event: string, receive: () => void) => {
      if (event === 'sprint-exit:status-ready') receive()
      return { unsubscribe: () => {} }
    },
    emit: async (event: string, payload?: string) => {
      if (event === 'sprint-exit:status-update') statusBridge.message = payload ?? ''
    },
  } }
})
vi.mock('@forge/react', () => ({
  default: { render: vi.fn() },
  Modal: 'Modal', ModalHeader: 'ModalHeader', ModalTitle: 'ModalTitle', ModalBody: 'ModalBody', ModalFooter: 'ModalFooter',
  Box: 'Box', Button: 'Button', DynamicTable: 'DynamicTable', Frame: 'Frame', Heading: 'Heading', Inline: 'Inline',
  Label: 'Label', LoadingButton: 'LoadingButton', SectionMessage: 'SectionMessage', Select: 'Select', Stack: 'Stack',
  Strong: 'Strong', Text: 'Text', TextArea: 'TextArea', Textfield: 'Textfield',
  xcss: (styles: unknown) => styles,
}))

const demoReply = {
  state: 'ready',
  selection: fixtureCapture.selection,
  boardLabels: ['Mobile', 'All Engineering'],
  prediction: legacyPrediction,
  reviewedHash: 'a'.repeat(64),
} satisfies ReviewReply

const [mobile, broad] = fixtureCapture.boards
const zeroCapture: Capture = { ...fixtureCapture, boards: [{ ...mobile, memberIds: broad.memberIds }, broad] }
const zeroReply = {
  ...demoReply,
  prediction: predict(zeroCapture),
}

test('shows changed issues first and exposes all three visible rows', () => {
  const view = toPreviewView(demoReply)
  expect(view.changedRows.map(row => row.issue.id)).toEqual(['10002'])
  expect(view.allRows.map(row => row.issue.id)).toEqual(['10001', '10002', '10003'])
  expect(view.canLock).toBe(true)
})
test('keeps a successful zero distinct from blocked captures', () => {
  expect(toPreviewView(zeroReply)).toMatchObject({ state: 'ready', changedRows: [], canLock: true })
  expect(toPreviewView({ state: 'unavailable', reason: 'access' })).toEqual({
    state: 'unavailable', changedRows: [], allRows: [], canLock: false,
  })
})

test('exposes validated unresolved rows without permitting a lock', () => {
  const issues = fixtureCapture.issues.map(issue => issue.id === '10003'
    ? { ...issue, hasRelevantSubtasks: true } : issue)
  const view = toPreviewView({
    state: 'incomplete', reasons: ['unresolved-issues'], partial: predict({ ...fixtureCapture, issues }),
  })

  expect(view.state).toBe('incomplete')
  expect(view.changedRows).toEqual([])
  expect(view.allRows[1].decisions.map(decision => decision.outcome)).toEqual(['unresolved', 'destination'])
  expect(view.allRows[2].decisions.map(decision => decision.outcome)).toEqual(['unresolved', 'unresolved'])
  expect(view.canLock).toBe(false)
})

const boardChoices = [{ id: '21', label: 'Mobile' }, { id: '22', label: 'All Engineering' }]

function phasedChoices(input?: ChoiceInput): ChoiceResult {
  return {
    state: 'ready', boards: boardChoices,
    activeSprints: input?.boardIds ? [{ id: '107', label: 'Shared Sprint' }] : [],
    futureSprints: input?.activeSprintId ? [{ id: '108', label: 'Next Sprint' }] : [],
  }
}

async function mountPage() {
  let page: ReturnType<typeof create>
  await act(async () => { page = create(createElement(App)) })
  const select = (name: string) => page.root.findAllByType('Select').find(control => control.props.name === name)
  const change = async (name: string, value: string | null) => {
    await act(async () => {
      const control = select(name)
      const option = value === null ? null : control.props.options.find(option => option.value === value)
      if (value !== null) expect(option).toBeDefined()
      control.props.onChange(option)
    })
  }
  const button = (label: string) => page.root.findAllByType('Button').find(control => control.props.children === label)
  const click = async (label: string) => {
    await act(async () => {
      expect(button(label).props.isDisabled).toBe(false)
      button(label).props.onClick()
    })
  }
  const editId = async (value: string) => {
    await act(async () => { page.root.findByType('Textfield').props.onChange({ target: { value } }) })
  }
  const tables = () => page.root.findAllByType('DynamicTable')
  const statusRegions = () => page.root.findAllByType('Frame').filter(frame => frame.props.resource === 'status-frame')
  const announcements = () => [statusBridge.message]
  return { page, select, change, button, click, editId, tables, statusRegions, announcements }
}

test('keeps the third catalog board selectable after a pair-specific choice response', async () => {
  const mockedInvoke = vi.mocked(invoke)
  const catalog = [...boardChoices, { id: '23', label: 'Platform' }]
  mockedInvoke.mockImplementation((method, payload: ChoiceInput) => {
    if (method !== 'listChoices') throw new Error('Unexpected invocation: ' + method)
    return Promise.resolve({
      ...phasedChoices(payload),
      boards: payload.boardIds ? catalog.filter(board => payload.boardIds?.includes(board.id)) : catalog,
    })
  })
  const { page, select, change } = await mountPage()

  try {
    await change('first-board', '21')
    await change('second-board', '22')
    await change('active-sprint', '107')
    await change('destination-sprint', '108')
    await change('second-board', '23')

    expect(mockedInvoke).toHaveBeenLastCalledWith('listChoices', { boardIds: ['21', '23'] })
    expect(select('active-sprint').props.value).toBeNull()
    expect(select('destination-sprint').props.value).toBeNull()
  } finally {
    await act(async () => { page.unmount() })
    mockedInvoke.mockReset()
  }
})

test('discards pending choices, reviews, locks, and opens after leaving and returning to their input', async () => {
  const mockedInvoke = vi.mocked(invoke)
  const obsoleteChoices = Promise.withResolvers<ChoiceResult>()
  const review = Promise.withResolvers<ReviewReply>()
  const lock = Promise.withResolvers<LockReply>()
  const open = Promise.withResolvers<OpenReply>()
  let activeChoiceRequests = 0
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices' && payload?.boardIds && !payload.activeSprintId && activeChoiceRequests++ === 0) {
      return obsoleteChoices.promise
    }
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'review') return review.promise
    if (method === 'lock') return lock.promise
    if (method === 'open') return open.promise
    throw new Error('Unexpected invocation: ' + method)
  })
  const { page, select, change, button, click, editId, tables, announcements, statusRegions } = await mountPage()

  try {
    const [status] = statusRegions()
    expect(status).toBeDefined()
    await change('first-board', '21')
    await change('second-board', '22')
    expect(announcements()).toEqual(['Loading Jira choices…'])
    await change('second-board', null)
    await change('second-board', '22')
    await act(async () => { obsoleteChoices.resolve({
      state: 'ready', boards: boardChoices, activeSprints: [{ id: '110', label: 'Obsolete sprint' }], futureSprints: [],
    }) })
    expect(select('active-sprint').props.options.map(option => option.value)).toEqual(['107'])
    await change('active-sprint', '107')
    await change('destination-sprint', '108')

    await click('Review comparison')
    expect(announcements()).toEqual(['Reviewing Jira inputs…'])
    expect(button('Lock preview').props.isDisabled).toBe(true)
    await change('destination-sprint', null)
    await change('destination-sprint', '108')
    await act(async () => { review.resolve(demoReply) })
    expect(announcements()).toEqual([''])
    expect(tables()).toHaveLength(0)
    expect(button('Lock preview').props.isDisabled).toBe(true)

    await click('Review comparison')
    expect(statusRegions()[0]).toBe(status)
    expect(announcements()).toEqual(['Ready to lock.'])
    expect(tables().map(table => table.props.rows.map(row => row.key))).toEqual([['10002'], ['10001', '10002', '10003']])
    await click('Lock preview')
    expect(announcements()).toEqual(['Checking Jira inputs and locking the preview…'])
    expect(button('Lock preview').props.isDisabled).toBe(true)
    await change('destination-sprint', null)
    await change('destination-sprint', '108')
    await act(async () => { lock.resolve({ state: 'locked', id: 'old-lock', savedAt: '2026-11-27T13:00:00Z' }) })
    expect(announcements()).toEqual([''])
    expect(JSON.stringify(page.toJSON())).not.toContain('old-lock')
    expect(tables()).toHaveLength(0)

    await editId('saved-preview')
    await click('Open saved preview')
    expect(announcements()).toEqual(['Checking current Jira access to the saved preview…'])
    expect(button('Lock preview').props.isDisabled).toBe(true)
    await editId('other-preview')
    await editId('saved-preview')
    await act(async () => { open.resolve({
      state: 'closed', id: 'saved-preview', savedAt: '2026-11-27T13:00:00Z',
      selection: demoReply.selection, boardLabels: demoReply.boardLabels, prediction: demoReply.prediction,
    }) })
    expect(tables()).toHaveLength(0)
    await click('Open saved preview')
    expect(tables()).toHaveLength(2)
    expect(page.root.findByType('SectionMessage').props.title).toBe('Verification status')
  } finally {
    await act(async () => { page?.unmount() })
    mockedInvoke.mockReset()
  }
})

test('shows zero differences after locking and reopening only complete predictions', async () => {
  const mockedInvoke = vi.mocked(invoke)
  const id = 'zero-preview'
  const savedAt = '2026-11-27T13:00:00Z'
  const saved = { id, savedAt, selection: zeroReply.selection, boardLabels: zeroReply.boardLabels, prediction: zeroReply.prediction }
  const openReplies: OpenReply[] = [
    { state: 'fresh', ...saved }, { state: 'closed', ...saved }, { state: 'unavailable', reason: 'access' },
  ]
  const reviewed: ReviewReply[] = [zeroReply, {
    state: 'incomplete', reasons: ['unresolved-issues'], partial: predict({
      ...fixtureCapture,
      issues: fixtureCapture.issues.map(issue => issue.id === '10001' ? { ...issue, hasRelevantSubtasks: true } : issue),
    }),
  }, { state: 'incomplete', reasons: ['page-failed'] }]
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'review') return Promise.resolve(reviewed.shift())
    if (method === 'lock') return Promise.resolve({ state: 'locked', id, savedAt } satisfies LockReply)
    if (method === 'open') return Promise.resolve(openReplies.shift())
    throw new Error('Unexpected invocation: ' + method)
  })
  const { page, change, button, click, editId, tables, announcements } = await mountPage()
  const zeroIsVisible = () => page.root.findAllByType('Text')
    .some(text => text.props.children === 'No visible issue changes destination.')
  const message = () => page.root.findByType('SectionMessage').props.title

  try {
    await change('first-board', '21')
    await change('second-board', '22')
    await change('active-sprint', '107')
    await change('destination-sprint', '108')
    await click('Review comparison')
    expect(zeroIsVisible()).toBe(true)
    await click('Lock preview')
    expect(message()).toBe('Preview locked')
    expect(announcements()).toEqual(['Preview locked.'])
    expect(zeroIsVisible()).toBe(true)

    await editId(id)
    for (const title of ['Saved preview is current', 'Verification status']) {
      await click('Open saved preview')
      expect(message()).toBe(title)
      expect(zeroIsVisible()).toBe(true)
      expect(tables()).toHaveLength(1)
    }
    await click('Open saved preview')
    expect(message()).toBe('Unavailable')
    expect(announcements()).toEqual([
      'Unavailable. Check your Jira access and confirm that the saved preview belongs to your account if you are opening one.',
    ])
    expect(zeroIsVisible()).toBe(false)
    expect(tables()).toHaveLength(0)

    await click('Review comparison')
    expect(message()).toBe('Incomplete')
    expect(announcements()).toEqual([
      'Incomplete. Check board membership, issue types, subtasks and status mappings in Jira. Review again before locking.',
    ])
    expect(tables()[0].props.caption).toBe('All validated rows')
    const decision = tables()[0].props.rows[1].cells[2].content
    expect(decision.props.decision).toMatchObject({ member: false, outcome: 'unresolved', reason: 'off-board-unfinished' })
    expect(zeroIsVisible()).toBe(false)
    expect(button('Lock preview').props.isDisabled).toBe(true)

    await click('Review comparison')
    expect(announcements()).toEqual(['Incomplete. A Jira page could not be read. Try again.'])
    expect(tables()).toHaveLength(0)
    expect(button('Lock preview').props.isDisabled).toBe(true)
  } finally {
    await act(async () => { page?.unmount() })
    mockedInvoke.mockReset()
  }
})


test('shows a refused stale lock as changed inputs and requires a new review', async () => {
  const mockedInvoke = vi.mocked(invoke)
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'review') return Promise.resolve(demoReply)
    if (method === 'lock') return Promise.resolve({ state: 'stale', reason: 'inputs-changed' } satisfies LockReply)
    throw new Error('Unexpected invocation: ' + method)
  })
  const { page, change, button, click, tables, announcements } = await mountPage()
  try {
    await change('first-board', '21')
    await change('second-board', '22')
    await change('active-sprint', '107')
    await change('destination-sprint', '108')
    await click('Review comparison')
    await click('Lock preview')

    expect(announcements()).toEqual([
      'Preview was not locked. Stale preview. Jira inputs changed. Review the current comparison before locking a new preview.',
    ])
    expect(page.root.findByType('SectionMessage').props.title).toBe('Stale preview')
    expect(page.root.findAllByType('Text').map(text => text.props.children))
      .toContain('Jira inputs changed. Review the current comparison before locking a new preview.')
    expect(tables()).toHaveLength(0)
    expect(button('Lock preview').props.isDisabled).toBe(true)
    await click('Review comparison')
    expect(button('Lock preview').props.isDisabled).toBe(false)
  } finally {
    await act(async () => { page?.unmount() })
    mockedInvoke.mockReset()
  }
})

test('announces verification progress and reauthorized results without record details', async () => {
  const mockedInvoke = vi.mocked(invoke)
  const saved = {
    state: 'closed', id: 'saved-preview', savedAt: '2026-11-27T13:00:00Z',
    selection: demoReply.selection, boardLabels: demoReply.boardLabels, prediction: demoReply.prediction,
  } satisfies OpenReply
  let observation: ObservationView | undefined
  let recording = Promise.withResolvers<RecordVerificationReply>()
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'open') return Promise.resolve({
      ...saved, verification: observation ? [{ boardId: '21', latest: observation }] : [],
    })
    if (method === 'recordVerification') return recording.promise
    throw new Error('Unexpected invocation: ' + method)
  })
  const { page, change, click, editId, announcements, statusRegions } = await mountPage()

  try {
    await editId(saved.id)
    await click('Open saved preview')
    await change('verification-board', '21')
    const [region] = statusRegions()
    expect(region).toBeDefined()
    expect(announcements().at(-1)).toBe('Saved preview opened. Jira confirms the sprint is closed.')

    const results = [
      ['pending', 'Verification Pending. Jira evidence is incomplete or still changing. Recheck outcomes when more evidence is available.'],
      ['match', 'Verification Match. The observed outcomes match the saved prediction.'],
      ['mismatch', 'Verification Mismatch. Settled Jira observations differ from the saved prediction. Review the differences below.'],
    ] as const
    for (const [state, expected] of results) {
      recording = Promise.withResolvers<RecordVerificationReply>()
      await act(async () => { page.root.findByType('LoadingButton').props.onClick() })
      expect(announcements().at(-1)).toBe('Checking Jira outcomes…')
      const result = { state, missingIds: [], unexpectedIds: [], changed: [] }
      observation = {
        verificationId: 'observation-' + state, observedAt: saved.savedAt, references: ['report details'],
        result, observed: [{ issueId: '10001', outcome: 'destination' }],
      }
      await act(async () => { recording.resolve({ verificationId: observation!.verificationId, result }) })
      expect(statusRegions()[0]).toBe(region)
      expect(announcements().at(-1)).toBe(expected)
    }

    recording = Promise.withResolvers<RecordVerificationReply>()
    await act(async () => { page.root.findByType('LoadingButton').props.onClick() })
    await change('verification-board', '22')
    await act(async () => { recording.resolve({ state: 'unavailable', reason: 'access' }) })
    expect(announcements().at(-1)).toBe('Saved preview opened. Jira confirms the sprint is closed.')

    recording = Promise.withResolvers<RecordVerificationReply>()
    await act(async () => { page.root.findByType('LoadingButton').props.onClick() })
    await act(async () => { recording.resolve({ state: 'unavailable', reason: 'access' }) })
    expect(announcements()).toEqual(['Unavailable. Check your Jira access and reopen the saved preview.'])
    expect(page.root.findAllByType('DynamicTable')).toHaveLength(0)
  } finally {
    await act(async () => { page.unmount() })
    mockedInvoke.mockReset()
  }
})


test('deletion requires irreversible confirmation and clears saved rows on success', async () => {
  const mockedInvoke = vi.mocked(invoke)
  const saved = { ...demoReply, state: 'fresh', id: 'saved', savedAt: '2026-12-12T00:00:00Z' }
  const deletion = Promise.withResolvers<unknown>()
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'open') return Promise.resolve(saved)
    if (method === 'deletePreview') return deletion.promise
    throw Error(method)
  })
  const { page, editId, click, tables } = await mountPage()
  try {
    await editId('saved'); await click('Open saved preview')
    expect(tables().length).toBeGreaterThan(0)
    await click('Delete saved preview')
    expect(mockedInvoke.mock.calls.filter(([name]) => name === 'deletePreview')).toHaveLength(0)
    expect(page.root.findByType('ModalTitle').props.children).toBe('Permanently delete saved preview?')
    await click('Cancel')
    expect(page.root.findAllByType('Modal')).toHaveLength(0)
    await click('Delete saved preview')
    await act(async () => { page.root.findAllByType('Button').find(b => b.props.children === 'Permanently delete')!.props.onClick() })
    expect(mockedInvoke).toHaveBeenCalledWith('deletePreview', { id: 'saved', confirmed: true })
    await act(async () => { deletion.resolve({ state: 'deleted' }) })
    expect(tables()).toHaveLength(0)
    expect(page.root.findAllByType('Text').map(t => t.props.children)).toContain('Saved preview and linked verification history deleted. This cannot be undone.')
  } finally { await act(async () => page.unmount()); mockedInvoke.mockReset() }
})


test('failed deletion gives partial-failure guidance without showing success or saved details', async () => {
  const mockedInvoke = vi.mocked(invoke)
  mockedInvoke.mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'deletePreview') return Promise.resolve({ state: 'incomplete', reasons: ['deletion-incomplete'] })
    throw Error(method)
  })
  const { page, editId, click, tables } = await mountPage()
  try {
    await editId('saved'); await click('Delete saved preview'); await click('Permanently delete')
    const texts = page.root.findAllByType('Text').map(t => t.props.children)
    expect(texts).toContain('Deletion could not be confirmed and may be partial. Retry with the same preview ID. If it remains blocked, contact support.')
    expect(texts).not.toContain('Saved preview and linked verification history deleted. This cannot be undone.')
    expect(tables()).toHaveLength(0)
  } finally { await act(async () => page.unmount()); mockedInvoke.mockReset() }
})


test.each(['success', 'partial', 'missing', 'network'] as const)(
  'keeps exactly one persistent Frame through deletion %s and cancel', async outcome => {
    const mockedInvoke = vi.mocked(invoke)
    const saved = { ...demoReply, state: 'fresh', id: 'saved', savedAt: '2026-12-12T00:00:00Z' }
    const deletion = Promise.withResolvers<unknown>()
    mockedInvoke.mockImplementation((method, payload) => {
      if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
      if (method === 'open') return Promise.resolve(saved)
      if (method === 'deletePreview') return deletion.promise
      throw Error(method)
    })
    const { page, editId, click, tables, announcements } = await mountPage()
    const frame = page.root.findByType('Frame')
    const single = () => {
      const frames = page.root.findAllByType('Frame')
      expect(frames).toHaveLength(1)
      expect(frames[0]).toBe(frame)
    }
    try {
      single()
      await editId('saved'); single()
      await click('Open saved preview'); single()
      const rowCount = tables().length
      await click('Delete saved preview'); single()
      await click('Cancel'); single()
      expect(tables()).toHaveLength(rowCount)
      expect(mockedInvoke.mock.calls.filter(([method]) => method === 'deletePreview')).toHaveLength(0)
      await click('Delete saved preview'); single()
      await click('Permanently delete'); single()
      expect(announcements()).toEqual(['Deleting saved preview\u2026'])
      await act(async () => {
        if (outcome === 'network') deletion.reject(Error('transport'))
        else deletion.resolve(outcome === 'success' ? { state: 'deleted' }
          : outcome === 'missing' ? { state: 'unavailable', reason: 'access' }
          : { state: 'incomplete', reasons: ['deletion-incomplete'] })
      })
      single()
      const message = outcome === 'success'
        ? 'Saved preview and linked verification history deleted. This cannot be undone.'
        : outcome === 'missing' ? 'Saved preview not found or not owned by your account. Nothing was deleted.'
        : 'Deletion could not be confirmed and may be partial. Retry with the same preview ID. If it remains blocked, contact support.'
      expect(announcements()).toEqual([message])
      expect(page.root.findAllByType('Text').map(text => text.props.children)).toContain(message)
      expect(tables()).toHaveLength(0)
      await editId('another'); single()
      expect(announcements()[0]).not.toBe(message)
      await click('Open saved preview'); single()
      expect(announcements()[0]).not.toBe(message)
    } finally { await act(async () => page.unmount()); mockedInvoke.mockReset() }
  },
)


function mockClosedVerification(reference: string) {
  const recording = Promise.withResolvers<RecordVerificationReply>()
  const saved = {
    state: 'closed', id: 'saved-preview', savedAt: '2026-11-27T13:00:00Z',
    selection: demoReply.selection, boardLabels: demoReply.boardLabels, prediction: demoReply.prediction,
    verification: [{
      boardId: '21',
      latest: {
        verificationId: 'observation-1',
        observedAt: '2026-11-27T13:05:00Z',
        references: [reference],
        result: { state: 'mismatch', missingIds: ['10003'], unexpectedIds: ['10004'], changed: [] },
        observed: [{ issueId: '10004', outcome: 'destination' }],
      },
    }],
  } satisfies OpenReply
  vi.mocked(invoke).mockImplementation((method, payload) => {
    if (method === 'listChoices') return Promise.resolve(phasedChoices(payload))
    if (method === 'open') return Promise.resolve(saved)
    if (method === 'recordVerification') return recording.promise
    throw new Error('Unexpected invocation: ' + method)
  })
  return { id: saved.id, recording }
}

test('renders verification text without corrupted separators or apostrophes', async () => {
  const { id, recording } = mockClosedVerification('Jira destination sprint')
  const { page, change, click, editId } = await mountPage()
  try {
    await editId(id)
    await click('Open saved preview')
    await change('verification-board', '21')
    await click('Use a completed-work report')

    const lines = page.root.findAllByType('Text').map(node => node.children.join(''))
    expect(lines.join('\n')).not.toMatch(/ \? |\p{L}\?s/gu)
    expect(lines).toContain('Verification ID \u00b7 observation-1')
    expect(lines).toContain('Missing from settled evidence \u00b7 TEAM-10003')
    expect(lines).toContain('Unexpected in settled evidence \u00b7 10004')

    await click('Use Jira issue evidence')
    await act(async () => { page.root.findByType('LoadingButton').props.onClick() })
    expect(page.root.findAllByType('SectionMessage').map(node => node.props.title))
      .toContain('Checking Jira outcomes\u2026')
    await act(async () => { recording.resolve({ state: 'unavailable', reason: 'request-failed' }) })
  } finally {
    await act(async () => page.unmount())
    vi.mocked(invoke).mockReset()
  }
})

test('renders the confirmed report label and reference on separate lines', async () => {
  const label = 'Operator-confirmed Jira completed-work report'
  const reference = 'Sample report 17'
  const { id } = mockClosedVerification(label + ' \u00b7 ' + reference)
  const { page, change, click, editId } = await mountPage()
  try {
    await editId(id)
    await click('Open saved preview')
    await change('verification-board', '21')

    const lines = page.root.findAllByType('Text').map(node => node.children.join(''))
    const labelIndex = lines.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    expect(lines[labelIndex + 1]).toBe(reference)
  } finally {
    await act(async () => page.unmount())
    vi.mocked(invoke).mockReset()
  }
})
