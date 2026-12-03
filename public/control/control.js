// Control panel: switches and sliders that change the overlay live.
import { OUTFITS, findOutfit, palette } from '/js/outfits.js'

const KEYS = { h: 'hat', b: 'beard', u: 'suit', s: 'snow' }

const $ = (id) => document.getElementById(id)
const panel = document.querySelector('.panel')
const master = $('master')
const tiles = [...document.querySelectorAll('.tile')]
const snowAmount = $('snowAmount')
const wind = $('wind')
const debug = $('debug')
const reindeerRate = $('reindeerRate')
const sendReindeer = $('send-reindeer')
const sendSnowman = $('send-snowman')
const characters = [...document.querySelectorAll('.character')]
const swatches = OUTFITS.map((o) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'swatch'
  button.setAttribute('role', 'radio')
  button.setAttribute('aria-label', o.label)
  button.title = o.label
  button.style.setProperty('--swatch', palette(o).coatMid)
  button.addEventListener('click', () => update({ outfit: o.id }))
  $('swatches').append(button)
  return { outfit: o, button }
})

let state = null

// In --lan mode the server prints a URL with ?key=…; remember it for this device.
const urlKey = new URLSearchParams(location.search).get('key')
if (urlKey) localStorage.setItem('santaKey', urlKey)
const key = localStorage.getItem('santaKey')

function post(path, body = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (key) headers['X-Santa-Key'] = key
  return fetch(path, { method: 'POST', headers, body: JSON.stringify(body) })
}

function snowLabel(v) {
  if (v < 0.15) return 'Flurry'
  if (v < 0.45) return 'Light'
  if (v < 0.7) return 'Steady'
  if (v < 0.9) return 'Heavy'
  return 'Blizzard'
}

function windLabel(v) {
  const a = Math.abs(v)
  if (a < 0.1) return 'Calm'
  const word = a < 0.5 ? 'Breeze' : 'Gale'
  return v < 0 ? `← ${word}` : `${word} →`
}

function reindeerLabel(v) {
  if (v < 0.02) return 'Never'
  if (v < 0.35) return 'Rarely'
  if (v < 0.7) return 'Sometimes'
  return 'Often'
}

function render() {
  if (!state) return
  master.setAttribute('aria-pressed', String(state.enabled))
  $('master-label').textContent = state.enabled ? 'Effects on' : 'Effects off'
  panel.dataset.off = String(!state.enabled)
  for (const tile of tiles) tile.setAttribute('aria-pressed', String(state[tile.dataset.key]))
  if (document.activeElement !== snowAmount) snowAmount.value = state.snowAmount
  if (document.activeElement !== wind) wind.value = state.wind
  $('snowAmount-value').textContent = snowLabel(Number(snowAmount.value))
  $('wind-value').textContent = windLabel(Number(wind.value))
  if (document.activeElement !== reindeerRate) reindeerRate.value = state.reindeerRate
  $('reindeerRate-value').textContent = reindeerLabel(Number(reindeerRate.value))
  sendReindeer.disabled = !state.enabled
  sendSnowman.disabled = !state.enabled
  debug.checked = state.debug
  const kuma = state.character === 'kuma'
  for (const button of characters) {
    const chosen = button.dataset.character === state.character
    button.setAttribute('aria-checked', String(chosen))
    button.tabIndex = chosen ? 0 : -1
  }
  // Hat, beard and outfit colour only apply to Santa.
  for (const tile of tiles) tile.dataset.inactive = String(kuma && tile.dataset.key !== 'suit' && tile.dataset.key !== 'snow')
  $('outfit-section').dataset.inactive = String(kuma)
  $('suit-name').textContent = kuma ? 'Body' : 'Suit'
  const outfit = findOutfit(state.outfit)
  panel.style.setProperty('--outfit', palette(outfit).coatMid)
  $('outfit-value').textContent = outfit.label
  for (const { outfit: o, button } of swatches) {
    const chosen = o.id === outfit.id
    button.setAttribute('aria-checked', String(chosen))
    button.tabIndex = chosen ? 0 : -1
  }
}

function renderStatus(s) {
  const el = $('status')
  const text = $('status-text')
  if (!s) {
    el.dataset.tone = 'error'
    text.textContent = 'Server offline'
  } else if (!s.overlays) {
    el.dataset.tone = 'warn'
    text.textContent = 'Overlay not running'
  } else if (s.stats?.error) {
    el.dataset.tone = 'error'
    text.textContent = 'Overlay error'
    el.title = s.stats.error
  } else if (s.stats && s.stats.stage === 'running') {
    el.dataset.tone = 'live'
    text.textContent = s.stats.faceFound
      ? `Live · ${Math.round(s.stats.fps)} fps`
      : 'Live · no face in view'
    el.title = s.stats.camera || ''
  } else {
    el.dataset.tone = 'warn'
    text.textContent = s.stats ? `Overlay ${s.stats.stage}…` : 'Overlay starting…'
  }
}

let pending = {}
let sendTimer = null
function update(patch, { immediate = true } = {}) {
  if (!state) return
  state = { ...state, ...patch }
  render()
  pending = { ...pending, ...patch }
  clearTimeout(sendTimer)
  sendTimer = setTimeout(flush, immediate ? 0 : 60)
}

function flush() {
  const body = pending
  pending = {}
  post('/api/state', body).catch(() => renderStatus(null))
}

master.addEventListener('click', () => update({ enabled: !state.enabled }))
for (const tile of tiles) {
  tile.addEventListener('click', () => update({ [tile.dataset.key]: !state[tile.dataset.key] }))
}
snowAmount.addEventListener('input', () =>
  update({ snowAmount: Number(snowAmount.value) }, { immediate: false })
)
wind.addEventListener('input', () => update({ wind: Number(wind.value) }, { immediate: false }))
// Snap wind back to calm on double-click.
wind.addEventListener('dblclick', () => update({ wind: 0 }))
debug.addEventListener('change', () => update({ debug: debug.checked }))
reindeerRate.addEventListener('input', () =>
  update({ reindeerRate: Number(reindeerRate.value) }, { immediate: false })
)
const toggleCharacter = () => update({ character: state.character === 'kuma' ? 'santa' : 'kuma' })
for (const button of characters) {
  button.addEventListener('click', () => update({ character: button.dataset.character }))
  button.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    toggleCharacter()
    characters.find((b) => b.dataset.character === state.character)?.focus()
  })
}

function nextOutfit(step) {
  const i = OUTFITS.findIndex((o) => o.id === findOutfit(state.outfit).id)
  update({ outfit: OUTFITS[(i + step + OUTFITS.length) % OUTFITS.length].id })
}
// Arrow keys move between swatches, like any radio group.
$('swatches').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  nextOutfit(step)
  swatches.find((s) => s.outfit.id === state.outfit)?.button.focus()
})

const callReindeer = () => {
  if (state?.enabled) post('/api/reindeer')
}
sendReindeer.addEventListener('click', callReindeer)
const callSnowman = () => {
  if (state?.enabled) post('/api/snowman')
}
sendSnowman.addEventListener('click', callSnowman)
$('reload').addEventListener('click', () => post('/api/reload'))

document.addEventListener('keydown', (e) => {
  if (!state || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') return
  const key = e.key.toLowerCase()
  if (key === '0') update({ enabled: !state.enabled })
  else if (key === 'd') update({ debug: !state.debug })
  else if (key === 'r') callReindeer()
  else if (key === 'n') callSnowman()
  else if (key === 'c') nextOutfit(e.shiftKey ? -1 : 1)
  else if (key === 'k') toggleCharacter()
  else if (KEYS[key]) update({ [KEYS[key]]: !state[KEYS[key]] })
})

const events = new EventSource('/api/events?role=panel')
events.addEventListener('state', (e) => {
  state = JSON.parse(e.data)
  render()
})
events.addEventListener('status', (e) => renderStatus(JSON.parse(e.data)))
events.addEventListener('error', () => renderStatus(null))
events.addEventListener('reload', () => location.reload())

