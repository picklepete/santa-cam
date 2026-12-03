// Santa cam server: serves the overlay and control panel, and keeps the shared
// effect settings. The control panel changes settings with POST /api/state and
// every open overlay and panel hears about it through GET /api/events.
// No dependencies beyond Node itself.
import { createServer } from 'node:http'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { readFileSync, watch } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'
import { randomBytes, timingSafeEqual } from 'node:crypto'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)))
const PORT = Number(process.env.PORT || 8765)
const HOST = process.env.HOST || '127.0.0.1'
const STATE_FILE = join(ROOT, 'state.json')
const LAN = HOST === '0.0.0.0'
// In --lan mode other devices must present this key (it's in the printed URL).
const LAN_KEY = LAN ? randomBytes(12).toString('base64url') : null

// URL prefix -> folder on disk.
const MOUNTS = [
  ['/vendor/', join(ROOT, 'node_modules/@mediapipe/tasks-vision/')],
  ['/', join(ROOT, 'public/')],
]

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.task': 'application/octet-stream',
}

// ---------------------------------------------------------------------------
// Effect settings

const DEFAULT_STATE = {
  enabled: true,
  hat: true,
  beard: true,
  suit: true,
  snow: true,
  snowAmount: 0.45,
  wind: 0.15,
  reindeerRate: 0.45,
  outfit: 'red',
  character: 'santa',
  debug: false,
}

// Keep in step with public/js/outfits.js.
const OUTFITS = ['red', 'green', 'blue', 'purple', 'pink', 'gold']

// key -> 'bool', [min, max], or { oneOf: [...] }
const SCHEMA = {
  enabled: 'bool',
  hat: 'bool',
  beard: 'bool',
  suit: 'bool',
  snow: 'bool',
  debug: 'bool',
  snowAmount: [0, 1],
  wind: [-1, 1],
  reindeerRate: [0, 1],
  outfit: { oneOf: OUTFITS },
  character: { oneOf: ['santa', 'kuma'] },
}

function sanitize(patch) {
  const clean = {}
  if (!patch || typeof patch !== 'object') return clean
  for (const [key, rule] of Object.entries(SCHEMA)) {
    if (!(key in patch)) continue
    const value = patch[key]
    if (rule === 'bool') {
      if (typeof value === 'boolean') clean[key] = value
    } else if (rule.oneOf) {
      if (rule.oneOf.includes(value)) clean[key] = value
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = Math.min(rule[1], Math.max(rule[0], value))
    }
  }
  return clean
}

function loadState() {
  try {
    return { ...DEFAULT_STATE, ...sanitize(JSON.parse(readFileSync(STATE_FILE, 'utf8'))) }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

let state = loadState()
let saveTimer = null
function saveStateSoon() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    writeFile(STATE_FILE, JSON.stringify(state, null, 2)).catch((e) =>
      console.warn('Could not save state', e.message)
    )
  }, 300)
}

// ---------------------------------------------------------------------------
// Live updates (Server-Sent Events)

const clients = new Set() // { res, role }
let overlayStats = null
let overlayStatsAt = 0

function sendEvent(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function broadcast(event, data, role = null) {
  for (const client of clients) {
    if (!role || client.role === role) sendEvent(client.res, event, data)
  }
}

function status() {
  let overlays = 0
  for (const c of clients) if (c.role === 'overlay') overlays++
  const fresh = Date.now() - overlayStatsAt < 6000
  return { overlays, stats: fresh ? overlayStats : null }
}

setInterval(() => {
  for (const { res } of clients) res.write(': ping\n\n')
  broadcast('status', status(), 'panel')
}, 5000)

// Reload pages when their files change, so edits show up in OBS straight away.
let reloadTimer = null
try {
  watch(join(ROOT, 'public'), { recursive: true }, () => {
    clearTimeout(reloadTimer)
    reloadTimer = setTimeout(() => broadcast('reload', {}), 200)
  })
} catch {
  // Watching is a convenience only.
}

// ---------------------------------------------------------------------------
// Request checks
//
// Only this server's own pages may use it: other websites open in your browser
// must not be able to change your video, and DNS rebinding must not let them
// read it either.

function lanAddresses() {
  const out = []
  for (const addrs of Object.values(networkInterfaces())) {
    for (const a of addrs || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address)
  }
  return out
}

function allowedHost(hostHeader) {
  if (!hostHeader) return false
  const names = ['127.0.0.1', 'localhost', ...(LAN ? lanAddresses() : [])]
  return names.some((n) => hostHeader === `${n}:${PORT}`)
}

const isLoopback = (req) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)

function keyMatches(given) {
  if (!LAN_KEY || typeof given !== 'string') return false
  const a = Buffer.from(given)
  const b = Buffer.from(LAN_KEY)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Returns an error message, or null when the request may go ahead.
function rejectReason(req) {
  if (!allowedHost(req.headers.host)) return 'Unknown host'
  if (req.method !== 'POST') return null
  const origin = req.headers.origin
  if (origin) {
    let originHost = null
    try {
      originHost = new URL(origin).host
    } catch {}
    if (originHost !== req.headers.host) return 'Cross-origin request'
  }
  // Forces a CORS preflight for any cross-site attempt, which we never answer.
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    return 'Expected application/json'
  }
  if (!isLoopback(req) && !keyMatches(req.headers['x-santa-key'])) return 'Missing key'
  return null
}

// ---------------------------------------------------------------------------
// HTTP

function readJson(req, limit = 16 * 1024) {
  return new Promise((resolveBody, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('Body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function resolveFile(urlPath) {
  for (const [prefix, dir] of MOUNTS) {
    if (!urlPath.startsWith(prefix)) continue
    const rel = normalize(decodeURIComponent(urlPath.slice(prefix.length)))
    if (rel.startsWith('..')) return null
    let file = join(dir, rel)
    if (file !== dir.replace(/\/$/, '') && !file.startsWith(dir)) return null
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
      await stat(file)
      return file
    } catch {
      return null
    }
  }
  return null
}

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`

  if (route === 'GET /api/events') {
    const role = url.searchParams.get('role') === 'overlay' ? 'overlay' : 'panel'
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    })
    res.write('retry: 1500\n\n')
    const client = { res, role }
    clients.add(client)
    sendEvent(res, 'state', state)
    sendEvent(res, 'status', status())
    if (role === 'overlay') broadcast('status', status(), 'panel')
    req.on('close', () => {
      clients.delete(client)
      if (role === 'overlay') broadcast('status', status(), 'panel')
    })
    return
  }

  if (route === 'GET /api/state') {
    json(res, 200, { state, ...status() })
    return
  }

  if (route === 'POST /api/state') {
    const patch = sanitize(await readJson(req))
    state = { ...state, ...patch }
    saveStateSoon()
    broadcast('state', state)
    json(res, 200, { state })
    return
  }

  if (route === 'POST /api/stats') {
    const body = await readJson(req)
    overlayStats = {
      stage: String(body.stage ?? '').slice(0, 40),
      error: body.error ? String(body.error).slice(0, 200) : null,
      camera: body.camera ? String(body.camera).slice(0, 80) : null,
      fps: Number(body.fps) || 0,
      faceMs: Number(body.faceMs) || 0,
      poseMs: Number(body.poseMs) || 0,
      faceFound: Boolean(body.faceFound),
      shouldersFound: Boolean(body.shouldersFound),
    }
    overlayStatsAt = Date.now()
    broadcast('status', status(), 'panel')
    json(res, 200, { ok: true })
    return
  }

  if (route === 'POST /api/reindeer' || route === 'POST /api/snowman') {
    broadcast(url.pathname.slice('/api/'.length), {}, 'overlay')
    json(res, 200, { ok: true })
    return
  }

  if (route === 'POST /api/reload') {
    broadcast('reload', {}, 'overlay')
    json(res, 200, { ok: true })
    return
  }

  json(res, 404, { error: 'Not found' })
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const reason = rejectReason(req)
  if (reason) {
    json(res, 403, { error: reason })
    return
  }
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url)
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end()
      return
    }
    const file = await resolveFile(url.pathname)
    if (!file) {
      res.writeHead(404).end('Not found')
      return
    }
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(req.method === 'HEAD' ? undefined : await readFile(file))
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: e.message })
    else res.end()
  }
}).listen(PORT, HOST, () => {
  console.log(`Santa cam overlay:       http://127.0.0.1:${PORT}/`)
  console.log(`Santa cam control panel: http://127.0.0.1:${PORT}/control`)
  if (LAN) {
    for (const address of lanAddresses()) {
      console.log(`From your phone:         http://${address}:${PORT}/control?key=${LAN_KEY}`)
    }
  }
})
