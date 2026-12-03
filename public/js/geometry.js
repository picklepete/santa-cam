// Small 2D helpers shared by the effects.

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a, s) => ({ x: a.x * s, y: a.y * s })
export const dot = (a, b) => a.x * b.x + a.y * b.y
export const len = (a) => Math.hypot(a.x, a.y)
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const norm = (a) => {
  const l = Math.hypot(a.x, a.y) || 1
  return { x: a.x / l, y: a.y / l }
}
// Rotate 90° clockwise on screen: "right" becomes "down".
export const perp = (a) => ({ x: -a.y, y: a.x })

// Stable pseudo-random number in [0, 1) for an index, so fluff doesn't flicker.
export function hash(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

export function quadPoint(p0, c, p1, t) {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
  }
}

// Smooth curve through points (Catmull-Rom drawn as Béziers).
export function splinePath(ctx, pts, closed = true, moveTo = true) {
  const n = pts.length
  if (n < 2) return
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  if (moveTo) ctx.moveTo(pts[0].x, pts[0].y)
  else ctx.lineTo(pts[0].x, pts[0].y)
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y
    )
  }
  if (closed) ctx.closePath()
}

// Evenly spaced points along a polyline.
export function resample(pts, count, closed = false) {
  const n = pts.length
  const segCount = closed ? n : n - 1
  const lens = new Array(segCount)
  let total = 0
  for (let i = 0; i < segCount; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    lens[i] = Math.hypot(b.x - a.x, b.y - a.y)
    total += lens[i]
  }
  const out = []
  if (!total) return out
  const div = closed ? count : count - 1
  let seg = 0
  let acc = 0
  for (let k = 0; k < count; k++) {
    const d = (total * k) / div
    while (seg < segCount - 1 && acc + lens[seg] < d) acc += lens[seg++]
    const a = pts[seg]
    const b = pts[(seg + 1) % n]
    const t = lens[seg] ? Math.min(1, (d - acc) / lens[seg]) : 0
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return out
}

function makeSprite(size, paint) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  paint(c.getContext('2d'), size)
  return c
}

// Soft cloud of overlapping white blobs, lit from the top left. Overlapping
// puffs merge into fluffy fur instead of reading as separate balls.
export function makePuffSprite() {
  return makeSprite(128, (g, s) => {
    const blobs = [
      [0.5, 0.52, 0.36],
      [0.34, 0.44, 0.24],
      [0.66, 0.44, 0.24],
      [0.4, 0.66, 0.22],
      [0.62, 0.66, 0.22],
      [0.5, 0.3, 0.2],
      [0.26, 0.6, 0.16],
      [0.75, 0.58, 0.16],
    ]
    for (const [x, y, r] of blobs) {
      const grad = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s)
      grad.addColorStop(0, 'rgba(255,255,255,0.95)')
      grad.addColorStop(0.55, 'rgba(252,253,255,0.8)')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grad
      g.fillRect(0, 0, s, s)
    }
    // Shade the lower right so the fur has volume.
    g.globalCompositeOperation = 'source-atop'
    const shade = g.createLinearGradient(s * 0.25, s * 0.2, s * 0.8, s * 0.9)
    shade.addColorStop(0, 'rgba(255,255,255,0)')
    shade.addColorStop(1, 'rgba(176,188,206,0.35)')
    g.fillStyle = shade
    g.fillRect(0, 0, s, s)
  })
}

// Snowflake: bright centre, soft edge.
export function makeFlakeSprite() {
  return makeSprite(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.9)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
  })
}

export function puff(ctx, sprite, x, y, r) {
  ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2)
}

/**
 * Head frame from face points in canvas pixels:
 * right/down unit vectors along the face, w = face width, roll, yaw (-1..1).
 */
export function faceFrame(lm) {
  const l = lm[234]
  const r = lm[454]
  const right = norm(sub(r, l))
  const down = perp(right)
  const w = len(sub(r, l))
  const mid = lerp(l, r, 0.5)
  const yaw = clamp(dot(sub(lm[1], mid), right) / (w / 2), -1, 1)
  return { right, down, w, mid, yaw, roll: Math.atan2(right.y, right.x) }
}

/**
 * Storybook fur: round balls, each with a soft grey shadow underneath and a
 * white top. All shadows go first so they never sit over a neighbour's top.
 * `balls` is a list of [x, y, r].
 */
export function furRow(ctx, balls, shadow = 0.18) {
  ctx.fillStyle = '#d3dae4'
  for (const [x, y, r] of balls) {
    ctx.beginPath()
    ctx.arc(x, y + r * shadow, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const [x, y, r] of balls) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(1, '#e5eaf0')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}
