import { useState } from 'react'
import { invoke } from '@forge/bridge'
import ForgeReconciler, { Button, CodeBlock, Label, Stack, Text, Textfield } from '@forge/react'
import type { Selection } from '../../preview/types'

const inputs = [
  { id: 'mobile', label: 'Mobile board ID' },
  { id: 'broad', label: 'All Engineering board ID' },
  { id: 'active', label: 'Active sprint ID' },
  { id: 'future', label: 'Future sprint ID' },
] as const

type Action = 'runCapture' | 'review' | 'lock' | 'open'

function ValidationPage() {
  const [ids, setIds] = useState({ mobile: '', broad: '', active: '', future: '' })
  const [running, setRunning] = useState(false)
  const [report, setReport] = useState('')
  const [reviewedHash, setReviewedHash] = useState('')
  const [previewId, setPreviewId] = useState('')
  const valid = inputs.every(({ id }) => /^[1-9][0-9]*$/.test(ids[id]))

  async function run(action: Action) {
    setRunning(true)
    setReport('')
    if (action === 'review') setReviewedHash('')
    const selection: Selection = {
      boardIds: [ids.mobile, ids.broad], activeSprintId: ids.active, destinationSprintId: ids.future,
    }
    const payloads = {
      runCapture: selection, review: selection,
      lock: { selection, reviewedHash }, open: { id: previewId },
    }
    try {
      const response = await invoke<{ state?: string; reviewedHash?: string; id?: string }>(action, payloads[action])
      const result = 'body' in response ? response.body : response
      if (action === 'review' && result.state === 'ready' && result.reviewedHash) setReviewedHash(result.reviewedHash)
      if (action === 'lock' && result.state === 'locked' && result.id) setPreviewId(result.id)
      setReport(JSON.stringify(result, null, 2))
    } catch {
      setReport('The request did not return a result. Complete any Jira authorization prompt before retrying.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Stack space="space.200">
      <Text>Site B development validation</Text>
      {inputs.map(({ id, label }) => (
        <Stack key={id} space="space.050">
          <Label labelFor={id}>{label}</Label>
          <Textfield id={id} value={ids[id]} isDisabled={running}
            onChange={(event) => {
              setIds({ ...ids, [id]: event.target.value.trim() })
              setReviewedHash('')
            }} />
        </Stack>
      ))}
      <Button appearance="primary" isDisabled={!valid || running} onClick={() => void run('runCapture')}>Run capture</Button>
      <Button isDisabled={!valid || running} onClick={() => void run('review')}>Review inputs</Button>
      <Button isDisabled={!valid || !reviewedHash || running} onClick={() => void run('lock')}>Lock reviewed preview</Button>
      <Stack space="space.050">
        <Label labelFor="preview-id">Preview ID</Label>
        <Textfield id="preview-id" value={previewId} isDisabled={running}
          onChange={(event) => setPreviewId(event.target.value.trim())} />
      </Stack>
      <Button isDisabled={!previewId || running} onClick={() => void run('open')}>Open preview</Button>
      {running && <Text>Checking Jira and saved previews…</Text>}
      {report && <CodeBlock language="json" text={report} />}
    </Stack>
  )
}

ForgeReconciler.render(<ValidationPage />)
