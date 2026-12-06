import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const chromium = process.env.CHROMIUM_PATH
assert.ok(chromium, 'Set CHROMIUM_PATH to a Chromium or Edge executable')
const profile = await mkdtemp(join(tmpdir(), 'sprint-exit-status-'))
const contentType = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' }
const server = createServer(async (req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html')
    return res.end('<!doctype html><button>Review comparison</button><iframe title="Sprint Exit status" height="1" src="/index.html"></iframe>')
  }
  if (!/^\/(index\.html|assets\/[\w.-]+\.(js|css))$/.test(req.url)) {
    res.writeHead(404).end()
    return
  }
  try {
    const asset = await readFile('dist/status-frame' + req.url)
    res.setHeader('Content-Type', contentType[extname(req.url)])
    res.end(asset)
  } catch {
    res.writeHead(404).end()
  }
})

async function until(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await check()
    if (value) return value
    await delay(50)
  }
  throw new Error('Timed out waiting for the status Frame test')
}

let browser
let socket
let browserClosed
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  browser = spawn(chromium, [
    '--headless', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true })
  browserClosed = once(browser, 'close')
  const debug = await until(async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0])
  const tabs = await (await fetch('http://127.0.0.1:' + debug + '/json/list')).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await once(socket, 'open')
  let requestId = 0
  const pending = new Map()
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data)
    const request = pending.get(reply.id)
    if (!request) return
    pending.delete(reply.id)
    if (reply.error) request.reject(new Error(reply.error.message))
    else request.resolve(reply.result)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++requestId
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
  await send('Page.enable')
  await send('Accessibility.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const subscribers = new Map();
    window.__bridge = { callBridge: async (command, { event, callback }) => {
      if (command === 'on') {
        subscribers.set(event, callback);
        return { unsubscribe: () => subscribers.delete(event) };
      }
    }};
    window.deliverStatus = value => subscribers.get('sprint-exit:status-update')?.(value);
    window.statusSubscribed = () => subscribers.has('sprint-exit:status-update');
  ` })
  await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port })
  await until(() => evaluate("document.querySelector('iframe')?.contentWindow.statusSubscribed?.()"))
  await evaluate("document.querySelector('button').focus()")
  const { frameTree } = await send('Page.getFrameTree')
  const frameId = frameTree.childFrames[0].frame.id
  const tree = () => send('Accessibility.getFullAXTree', { frameId })
  const region = async () => (await tree()).nodes.find(node => node.role.value === 'status')
  const initial = await region()
  assert.equal(initial?.ignored, false)
  assert.equal(initial.properties.find(prop => prop.name === 'live')?.value.value, 'polite')
  assert.equal(initial.properties.find(prop => prop.name === 'atomic')?.value.value, true)
  for (const message of ['Reviewing Jira inputs…', 'Ready to lock.', 'Incomplete. A Jira page could not be read. Try again.']) {
    await evaluate(`document.querySelector('iframe').contentWindow.deliverStatus(${JSON.stringify(message)})`)
    await until(async () => (await tree()).nodes.some(node => node.role.value === 'StaticText' && node.name.value === message))
    assert.equal((await region()).backendDOMNodeId, initial.backendDOMNodeId)
    assert.equal(await evaluate('document.activeElement.tagName'), 'BUTTON')
  }
  console.log('Chromium exposed one persistent polite, atomic status across loading, Ready, and Incomplete without moving focus.')
} finally {
  socket?.close()
  browser?.kill()
  await browserClosed?.catch(() => {})
  server.close()
  assert.equal(dirname(resolve(profile)), resolve(tmpdir()))
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
