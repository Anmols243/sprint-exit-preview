import { useEffect, useState } from 'react'
import { invoke } from '@forge/bridge'
import ForgeReconciler, { Text } from '@forge/react'

function App() {
  const [available, setAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true

    async function checkHealth() {
      try {
        const health = await invoke<{ available: true }>('health')
        if (active) {
          setAvailable(health != null && 'available' in health && health.available === true)
        }
      } catch {
        if (active) {
          setAvailable(false)
        }
      }
    }

    void checkHealth()

    return () => {
      active = false
    }
  }, [])

  if (available === null) {
    return <Text>Checking availability…</Text>
  }

  return <Text>{available ? 'Sprint Exit is available.' : 'Sprint Exit is unavailable.'}</Text>
}

ForgeReconciler.render(<App />)
