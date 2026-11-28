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

function ValidationPage() {
  const [ids, setIds] = useState({ mobile: '', broad: '', active: '', future: '' })
  const [running, setRunning] = useState(false)
  const [report, setReport] = useState('')
  const valid = inputs.every(({ id }) => /^[1-9][0-9]*$/.test(ids[id]))

  async function run() {
    setRunning(true)
    setReport('')
    const selection: Selection = {
      boardIds: [ids.mobile, ids.broad], activeSprintId: ids.active, destinationSprintId: ids.future,
    }
    try {
      setReport(JSON.stringify(await invoke('runCapture', selection), null, 2))
    } catch {
      setReport('The capture did not return a result. Complete any Jira authorization prompt before retrying.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Stack space="space.200">
      <Text>Task 2 Site B validation</Text>
      {inputs.map(({ id, label }) => (
        <Stack key={id} space="space.050">
          <Label labelFor={id}>{label}</Label>
          <Textfield id={id} value={ids[id]} isDisabled={running}
            onChange={(event) => setIds({ ...ids, [id]: event.target.value.trim() })} />
        </Stack>
      ))}
      <Button appearance="primary" isDisabled={!valid || running} onClick={() => void run()}>Run capture</Button>
      {running && <Text>Reading Jira as the current caller…</Text>}
      {report && <CodeBlock language="json" text={report} />}
    </Stack>
  )
}

ForgeReconciler.render(<ValidationPage />)
