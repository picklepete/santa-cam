// A snowman that rises out of a snowdrift at the bottom of the picture, points
// its carrot nose at you, blinks, and waves with a stick arm. Drawn in units of
// its own size; y = 0 is the bottom edge, negative y is up.
import { lookAt, visitProgress } from './visitor.js'

const BALLS = [
  [0, -0.18, 0.5],
  [0, -0.86, 0.36],
  [0, -1.36, 0.27],
]
const COAL = '#26262b'
const STICK = '#6b4423'

export class Snowman {
  constructor() {
    this.visit = null
  }

  trigger(now, W, H, face, avoidX = null) {
    if (this.visit) return
    const faceX = face ? face.x : W / 2
    const toRight = faceX < W / 2 // the side away from your face
    let x = toRight ? W * (0.8 + Math.random() * 0.08) : W * (0.12 + Math.random() * 0.08)
    // Don't stand on top of a reindeer that's visiting the same corner.
    if (avoidX !== null && Math.abs(avoidX - x) < W * 0.3) x = W - x
    this.visit = {
      start: now,
      x,
      y: H,
      rot: (Math.random() - 0.5) * 0.08,
      stay: 4200 + Math.random() * 1800,
      size: H * 0.26,
    }
  }

  update(now) {
    if (this.visit && visitProgress(this.visit, now).done) this.visit = null
  }

  clear() {
    this.visit = null
  }

  draw(ctx, now, face, alpha) {
    const v = this.visit
    if (!v || alpha <= 0.01) return
    const { p, secs } = visitProgress(v, now)
    const look = lookAt(v, face)

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(v.x, v.y)
    ctx.rotate(v.rot)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.save()
    ctx.translate(0, (1 - p) * 2.1 * v.size)
    ctx.scale(v.size, v.size)
    ctx.rotate(Math.sin(secs * 2.2) * 0.035)
    this.drawBody(ctx, secs, look)
    ctx.restore()

    // The drift stays put at the edge; the snowman rises out of it.
    ctx.save()
    ctx.scale(v.size, v.size)
    this.drawDrift(ctx, Math.min(1, Math.max(0, p * 1.5)))
    ctx.restore()
    ctx.restore()
  }

  drawDrift(ctx, grow) {
    if (grow <= 0) return
    const g = ctx.createLinearGradient(0, -0.25, 0, 0.2)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(1, '#d3deeb')
    ctx.fillStyle = g
    for (const [x, y, rx, ry] of [[0, 0.04, 0.8, 0.22], [-0.55, 0.07, 0.45, 0.17], [0.6, 0.06, 0.45, 0.18]]) {
      ctx.beginPath()
      ctx.ellipse(x, y, rx * grow, ry * grow, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  drawArm(ctx, side, angle) {
    const sx = side * 0.31
    const sy = -0.93
    const len = 0.58
    const ex = sx + side * Math.cos(angle) * len
    const ey = sy - Math.sin(angle) * len
    ctx.strokeStyle = STICK
    ctx.lineWidth = 0.045
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(ex, ey)
    // Twig fingers.
    for (const [spread, l] of [[0.55, 0.13], [-0.5, 0.11], [0, 0.12]]) {
      const a = angle + spread
      ctx.moveTo(ex, ey)
      ctx.lineTo(ex + side * Math.cos(a) * l, ey - Math.sin(a) * l)
    }
    // A small twig halfway along.
    const mx = sx + side * Math.cos(angle) * len * 0.55
    const my = sy - Math.sin(angle) * len * 0.55
    ctx.moveTo(mx, my)
    ctx.lineTo(mx + side * Math.cos(angle + 0.8) * 0.1, my - Math.sin(angle + 0.8) * 0.1)
    ctx.stroke()
  }

  drawBody(ctx, secs, look) {
    // Arms behind the body. The one on your side waves.
    const waveSide = look.x >= 0 ? 1 : -1
    const waving = secs % 3 < 1.9
    const waveAngle = 0.95 + (waving ? Math.sin(secs * 9) * 0.38 : 0)
    this.drawArm(ctx, waveSide, waveAngle)
    this.drawArm(ctx, -waveSide, -0.25 + Math.sin(secs * 1.3) * 0.05)

    // Snow balls.
    for (const [x, y, r] of BALLS) {
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.6, '#f1f5fa')
      g.addColorStop(1, '#c6d3e4')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(120,140,170,0.55)'
      ctx.lineWidth = 0.018
      ctx.stroke()
    }

    // Coal buttons.
    ctx.fillStyle = COAL
    for (const y of [-0.99, -0.86, -0.73, -0.36]) {
      ctx.beginPath()
      ctx.arc(0, y, 0.036, 0, Math.PI * 2)
      ctx.fill()
    }

    this.drawScarf(ctx, secs, -waveSide)
    this.drawFace(ctx, secs, look)
    this.drawHat(ctx, secs)
  }

  drawScarf(ctx, secs, tailSide) {
    const red = '#d42a3b'
    const stripe = '#1f8a4c'
    // Band round the neck.
    ctx.fillStyle = red
    ctx.beginPath()
    ctx.moveTo(-0.27, -1.16)
    ctx.quadraticCurveTo(0, -1.08, 0.27, -1.16)
    ctx.lineTo(0.28, -1.06)
    ctx.quadraticCurveTo(0, -0.97, -0.28, -1.06)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = stripe
    ctx.lineWidth = 0.025
    for (const x of [-0.16, 0, 0.16]) {
      ctx.beginPath()
      ctx.moveTo(x, -1.13)
      ctx.lineTo(x, -1.03)
      ctx.stroke()
    }
    // Tail flapping in the wind.
    const flap = Math.sin(secs * 5) * 0.06
    const top = { x: tailSide * 0.12, y: -1.06 }
    const end = { x: tailSide * (0.3 + flap), y: -0.66 }
    ctx.fillStyle = red
    ctx.beginPath()
    ctx.moveTo(top.x - 0.06, top.y)
    ctx.quadraticCurveTo(top.x + tailSide * 0.12, -0.88, end.x - 0.06, end.y)
    ctx.lineTo(end.x + 0.07, end.y - 0.02)
    ctx.quadraticCurveTo(top.x + tailSide * 0.2, -0.9, top.x + 0.07, top.y)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = stripe
    ctx.lineWidth = 0.022
    for (const t of [0.35, 0.65]) {
      const y = top.y + (end.y - top.y) * t
      const x = top.x + (end.x - top.x) * t + tailSide * 0.03
      ctx.beginPath()
      ctx.moveTo(x - 0.065, y + 0.01)
      ctx.lineTo(x + 0.065, y - 0.01)
      ctx.stroke()
    }
    // Fringe.
    ctx.strokeStyle = red
    ctx.lineWidth = 0.014
    for (let i = 0; i < 5; i++) {
      const x = end.x - 0.05 + i * 0.028
      ctx.beginPath()
      ctx.moveTo(x, end.y - 0.01)
      ctx.lineTo(x + flap * 0.3, end.y + 0.06)
      ctx.stroke()
    }
  }

  drawFace(ctx, secs, look) {
    const lx = look.x * 0.04
    const ly = Math.max(-0.02, Math.min(0.02, look.y * 0.02))

    // Rosy cheeks.
    ctx.fillStyle = 'rgba(255,120,140,0.35)'
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(s * 0.16 + lx * 0.5, -1.3, 0.05, 0, Math.PI * 2)
      ctx.fill()
    }

    // Coal eyes that blink.
    const blink = secs % 3.1 > 2.95 ? 0.15 : 1
    ctx.fillStyle = COAL
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 0.09 + lx, -1.43 + ly)
      ctx.scale(1, blink)
      ctx.beginPath()
      ctx.arc(0, 0, 0.036, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // Coal smile.
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath()
      ctx.arc(i * 0.055 + lx * 0.7, -1.255 + (4 - i * i) * 0.009, 0.019, 0, Math.PI * 2)
      ctx.fill()
    }

    // Carrot nose, pointing towards you.
    const dir = look.x >= 0 ? 1 : -1
    const length = 0.18 + 0.12 * Math.abs(look.x)
    const base = { x: lx, y: -1.35 }
    const tip = { x: base.x + dir * length, y: base.y + 0.03 }
    const g = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y)
    g.addColorStop(0, '#ff9f45')
    g.addColorStop(1, '#e0661b')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(base.x, base.y - 0.04)
    ctx.lineTo(tip.x, tip.y)
    ctx.lineTo(base.x, base.y + 0.04)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(150,60,10,0.5)'
    ctx.lineWidth = 0.008
    for (const t of [0.3, 0.55]) {
      const x = base.x + (tip.x - base.x) * t
      const h = 0.04 * (1 - t)
      ctx.beginPath()
      ctx.moveTo(x, base.y - h + 0.03 * t)
      ctx.lineTo(x + dir * 0.012, base.y + h * 0.4 + 0.03 * t)
      ctx.stroke()
    }
  }

  drawHat(ctx, secs) {
    ctx.save()
    ctx.translate(0, -1.57)
    ctx.rotate(-0.14 + Math.sin(secs * 2) * 0.03)
    // Crown.
    const g = ctx.createLinearGradient(-0.19, 0, 0.19, 0)
    g.addColorStop(0, '#3a3a42')
    g.addColorStop(1, '#141417')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-0.18, 0)
    ctx.lineTo(-0.19, -0.36)
    ctx.quadraticCurveTo(0, -0.39, 0.19, -0.36)
    ctx.lineTo(0.18, 0)
    ctx.closePath()
    ctx.fill()
    // Red band with holly.
    ctx.fillStyle = '#c8182d'
    ctx.fillRect(-0.181, -0.1, 0.362, 0.075)
    ctx.fillStyle = '#1f8a4c'
    for (const [x, y, r] of [[0.09, -0.08, -0.5], [0.15, -0.075, 0.4]]) {
      ctx.beginPath()
      ctx.ellipse(x, y, 0.05, 0.022, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#e8262c'
    for (const [x, y] of [[0.115, -0.06], [0.135, -0.04]]) {
      ctx.beginPath()
      ctx.arc(x, y, 0.017, 0, Math.PI * 2)
      ctx.fill()
    }
    // Brim.
    ctx.fillStyle = '#1b1b20'
    ctx.beginPath()
    ctx.ellipse(0, 0, 0.3, 0.05, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}
