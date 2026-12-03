// Santa cam overlay: transparent page that OBS layers over the camera.
// Query params:
//   ?camera=<label substring>  camera to track (default "Link 2C")
//   ?image=<url>               track a still image instead of the camera (testing)
//   ?video=1                   draw the camera/image underneath (testing outside OBS)
import { faceFrame, makePuffSprite } from './geometry.js'
import { Beard } from './beard.js'
import { Hat } from './hat.js'
import { OutfitBlend, findOutfit } from './outfits.js'
import { Reindeer } from './reindeer.js'
import { Snow } from './snow.js'
import { Snowman } from './snowman.js'
import { Suit, shoulderGeometry, traceBody } from './suit.js'
import { KumaHead, drawKumaBody } from './kuma.js'
import { createTracking } from './tracking.js'

const params = new URLSearchParams(location.search)
const CAMERA_MATCH = params.get('camera') || 'Link 2C'
const IMAGE_URL = params.get('image')
const DRAW_SOURCE = params.get('video') === '1' || Boolean(IMAGE_URL)

const canvas = document.getElementById('stage')
const ctx = canvas.getContext('2d')
const hud = document.getElementById('hud')

// ---------------------------------------------------------------------------
// Settings from the control panel

let settings = {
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

const events = new EventSource('/api/events?role=overlay')
events.addEventListener('state', (e) => {
  settings = { ...settings, ...JSON.parse(e.data) }
})
events.addEventListener('reload', () => location.reload())
// Set once the drawing loop is running.
let sendReindeer = () => {}
let sendSnowman = () => {}
events.addEventListener('reindeer', () => sendReindeer())
events.addEventListener('snowman', () => sendSnowman())

// ---------------------------------------------------------------------------
// Status, shown in the debug HUD and sent to the control panel

const status = {
  stage: 'starting',
  error: null,
  camera: null,
  delegate: null,
  fps: 0,
  faceMs: 0,
  poseMs: 0,
  faceFound: false,
  shouldersFound: false,
}
window.__santa = status

function renderHud() {
  hud.classList.toggle('hidden', !settings.debug && !status.error)
  if (hud.classList.contains('hidden')) return
  hud.textContent = [
    `Stage: ${status.stage}`,
    status.error ? `Error: ${status.error}` : null,
    `Camera: ${status.camera ?? '-'}`,
    `Tracker: ${status.delegate ?? '-'}`,
    `Face: ${status.faceFound ? 'yes' : 'no'} · Shoulders: ${status.shouldersFound ? 'yes' : 'no'}`,
    `Tracking: ${status.fps.toFixed(0)} fps · face ${status.faceMs.toFixed(1)} ms · body ${status.poseMs.toFixed(1)} ms`,
  ]
    .filter(Boolean)
    .join('\n')
}

function setStage(stage, error = null) {
  status.stage = stage
  status.error = error
  renderHud()
  postStats()
}

function postStats() {
  fetch('/api/stats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(status),
  }).catch(() => {})
}
setInterval(postStats, 2000)

// ---------------------------------------------------------------------------
// Drawing

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}

// Map normalised source coordinates onto the canvas, cropping like object-fit: cover.
function makeMapper(srcW, srcH) {
  const scale = Math.max(canvas.width / srcW, canvas.height / srcH)
  const dx = (canvas.width - srcW * scale) / 2
  const dy = (canvas.height - srcH * scale) / 2
  return {
    scale,
    dx,
    dy,
    point: (p) => ({ x: dx + p.x * srcW * scale, y: dy + p.y * srcH * scale }),
  }
}

function approach(current, target, perSecond, dt) {
  const step = perSecond * dt
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step)
}

function drawDebug(lm, g) {
  ctx.save()
  ctx.fillStyle = 'rgba(80,255,140,0.85)'
  const r = Math.max(2, canvas.width / 800)
  if (lm) for (const p of lm) ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r)
  if (g) {
    ctx.strokeStyle = 'rgba(80,200,255,0.9)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(g.outerL.x, g.outerL.y)
    ctx.quadraticCurveTo(g.ctrlOuterL.x, g.ctrlOuterL.y, g.topL.x, g.topL.y)
    ctx.quadraticCurveTo(g.ctrlNeckL.x, g.ctrlNeckL.y, g.neckL.x, g.neckL.y)
    ctx.moveTo(g.outerR.x, g.outerR.y)
    ctx.quadraticCurveTo(g.ctrlOuterR.x, g.ctrlOuterR.y, g.topR.x, g.topR.y)
    ctx.quadraticCurveTo(g.ctrlNeckR.x, g.ctrlNeckR.y, g.neckR.x, g.neckR.y)
    ctx.stroke()
  }
  ctx.restore()
}

async function main() {
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)

  const tracking = await createTracking({
    cameraMatch: CAMERA_MATCH,
    imageUrl: IMAGE_URL,
    onStage: setStage,
  })
  status.camera = tracking.label
  status.delegate = tracking.delegate
  setStage('running')

  const puffSprite = makePuffSprite()
  const hat = new Hat(puffSprite)
  const beard = new Beard(puffSprite)
  const suit = new Suit(puffSprite)
  const kuma = new KumaHead()
  const outfit = new OutfitBlend(findOutfit(settings.outfit))
  const snow = new Snow()
  const reindeer = new Reindeer()
  const snowman = new Snowman()
  let lastFaceCentre = null
  sendReindeer = () => {
    if (settings.enabled) reindeer.trigger(performance.now(), canvas.width, canvas.height, lastFaceCentre)
  }
  sendSnowman = () => {
    if (!settings.enabled) return
    snowman.trigger(performance.now(), canvas.width, canvas.height, lastFaceCentre,
      reindeer.visit ? reindeer.visit.x : null)
  }

  const fade = { hat: 0, beard: 0, suit: 0, kuma: 0, kumaBody: 0, layer: 0, face: 0, shoulders: 0 }
  let lastLm = null
  let lastF = null
  let last = performance.now()
  let fpsFrames = 0
  let fpsStart = last
  let lastFrameNo = 0

  function drawFrame(now) {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now

    const res = tracking.update(now)
    if (res.frame !== lastFrameNo) {
      fpsFrames += res.frame - lastFrameNo
      lastFrameNo = res.frame
    }
    if (now - fpsStart >= 1000) {
      status.fps = (fpsFrames * 1000) / (now - fpsStart)
      status.faceMs = res.faceMs
      status.poseMs = res.poseMs
      fpsFrames = 0
      fpsStart = now
      renderHud()
    }

    const map = makeMapper(tracking.width, tracking.height)
    let lm = null
    let f = null
    if (res.face) {
      lm = res.face.map(map.point)
      f = faceFrame(lm)
      lastLm = lm
      lastF = f
      lastFaceCentre = f.mid
    }
    status.faceFound = Boolean(lm)
    status.shouldersFound = Boolean(res.shoulders)

    const shouldersPx = res.shoulders
      ? { imgLeft: map.point(res.shoulders.imgLeft), imgRight: map.point(res.shoulders.imgRight) }
      : null
    const g = shoulderGeometry(shouldersPx, lm || (fade.face > 0 ? lastLm : null), f || lastF)

    const on = settings.enabled
    fade.layer = approach(fade.layer, on ? 1 : 0, 4, dt)
    const santa = settings.character !== 'kuma'
    fade.hat = approach(fade.hat, on && santa && settings.hat ? 1 : 0, 4, dt)
    fade.beard = approach(fade.beard, on && santa && settings.beard ? 1 : 0, 4, dt)
    fade.suit = approach(fade.suit, on && santa && settings.suit ? 1 : 0, 4, dt)
    fade.kuma = approach(fade.kuma, on && !santa ? 1 : 0, 4, dt)
    fade.kumaBody = approach(fade.kumaBody, on && !santa && settings.suit ? 1 : 0, 4, dt)
    fade.face = approach(fade.face, lm ? 1 : 0, lm ? 6 : 3, dt)
    fade.shoulders = approach(fade.shoulders, g ? 1 : 0, 3, dt)

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (DRAW_SOURCE) {
      ctx.drawImage(tracking.source, map.dx, map.dy, tracking.width * map.scale,
        tracking.height * map.scale)
    }

    const colours = outfit.update(findOutfit(settings.outfit), dt)
    suit.draw(ctx, g, fade.suit * fade.shoulders, colours)
    ctx.save()
    if (lastLm && fade.kuma > 0.01) kuma.clipOutFace(ctx, lastLm, lastF)
    drawKumaBody(ctx, g, fade.kumaBody * fade.shoulders, traceBody)
    ctx.restore()
    if (lastLm && fade.face > 0.01) {
      beard.draw(ctx, lastLm, lastF, fade.beard * fade.face)
      hat.draw(ctx, lastLm, lastF, fade.hat * fade.face, dt, colours)
      kuma.draw(ctx, lastLm, lastF, fade.kuma * fade.face)
    }

    reindeer.update(now, canvas.width, canvas.height, {
      active: on,
      rate: settings.reindeerRate,
    }, lastFaceCentre)
    reindeer.draw(ctx, now, lastFaceCentre, fade.layer)
    snowman.update(now)
    snowman.draw(ctx, now, lastFaceCentre, fade.layer)
    if (!on && fade.layer === 0) {
      reindeer.clear()
      snowman.clear()
    }

    snow.update(dt, canvas.width, canvas.height, {
      active: on && settings.snow,
      amount: settings.snowAmount,
      wind: settings.wind,
    })
    snow.draw(ctx, fade.layer)
    if (!on && fade.layer === 0) snow.clear()

    if (settings.debug) drawDebug(lm, g)
  }

  // A drawing error stops the loop; report it so the panel shows "Overlay error"
  // instead of a frozen picture that still says Live.
  function frame(now) {
    try {
      drawFrame(now)
    } catch (e) {
      const detail = `${e?.name || 'Error'}: ${e?.message || e}`
      console.error(`Santa cam stopped drawing: ${detail}`)
      setStage('failed', `Drawing: ${detail}`)
      return
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

main().catch((e) => {
  const detail = `${e?.name || 'Error'}: ${e?.message || e}`
  console.error(`Santa cam failed at "${status.stage}": ${detail}`)
  setStage('failed', detail)
})
