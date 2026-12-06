import { events } from '@forge/bridge'
import { statusEvents } from './events'

async function connectStatusRegion() {
  const region = document.getElementById('status')
  if (!region) return

  await events.on(statusEvents.update, async (message: unknown) => {
    if (typeof message === 'string' && region.textContent !== message) {
      region.textContent = message
    }
  })

  // Either side may finish subscribing first.
  const ready = () => events.emit(statusEvents.ready)
  await events.on(statusEvents.probe, ready)
  await ready()
}

void connectStatusRegion().catch(() => {})
