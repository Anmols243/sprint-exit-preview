import { useEffect, useState } from 'react'
import { requestJira } from '@forge/bridge'
import ForgeReconciler, { Stack, Text } from '@forge/react'
import { collectDevReads } from './collect'

function DevProbe() {
  const [report, setReport] = useState<Awaited<ReturnType<typeof collectDevReads>>>()

  useEffect(() => {
    let active = true
    void collectDevReads((path) => requestJira(path, { headers: { Accept: 'application/json' } }))
      .then((result) => { if (active) setReport(result) })
    return () => { active = false }
  }, [])

  if (!report) return <Text>Checking Jira reads…</Text>

  return (
    <Stack space="space.100">
      <Text>{report.status}</Text>
      {report.results.map(({ route, outcome, httpStatus, reason }) => (
        <Text key={route}>{route} · {outcome} · {httpStatus ?? 'NO_HTTP_RESPONSE'} · {reason}</Text>
      ))}
    </Stack>
  )
}

ForgeReconciler.render(<DevProbe />)
