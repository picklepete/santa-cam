// Santa hat drawn in face units (1 = face width), anchored to the top of the
// forehead. The crown is a tapered cone that bends over to the right; its tail
// is a damped spring that hangs towards gravity and swings when you move.
import { add, clamp, dot, hash, mul, norm, puff, quadPoint, splinePath, sub } from './geometry.js'

const BRIM = {
  topL: { x: -0.7, y: -0.08 },
  topC: { x: 0, y: -0.18 },
  topR: { x: 0.7, y: -0.08 },
  botR: { x: 0.68, y: 0.13 },
  botC: { x: 0, y: 0.07 },
  botL: { x: -0.68, y: 0.13 },
}

// Centreline of the crown: up from the brim, bending over to the right.
const P0 = { x: 0, y: -0.04 }
const P1 = { x: -0.08, y: -0.64 }
const P2 = { x: 0.24, y: -0.88 }
const BEND_DIR = norm(sub(P2, P1))
const C2 = add(P2, mul(BEND_DIR, 0.3))

const halfWidth = (s) => 0.6 * Math.pow(1 - s, 1.25) + 0.055

export class Hat {
  constructor(puffSprite) {
    this.sprite = puffSprite
    this.theta = 1.0 // tail angle from "right", clockwise, in radians
    this.omega = 0
    this.prevOrigin = null
    this.prevVx = null
  }

  simulate(origin, f, dt) {
    if (this.prevOrigin && dt > 0 && dt < 0.2) {
      const vx = dot(sub(origin, this.prevOrigin), f.right) / f.w / dt
      if (this.prevVx !== null) this.omega += clamp(vx - this.prevVx, -3, 3) * 1.8
      this.prevVx = vx
    } else {
      this.prevVx = null
    }
    this.prevOrigin = origin
    const step = Math.min(dt, 0.05)
    const target = clamp(1.0 - f.roll * 0.9, 0.1, 1.55)
    this.omega += (-38 * (this.theta - target) - 5.5 * this.omega) * step
    this.theta = clamp(this.theta + this.omega * step, -0.3, 1.65)
  }

  draw(ctx, lm, f, alpha, dt, colours) {
    const origin = add(add(lm[10], mul(f.down, 0.02 * f.w)), mul(f.right, f.yaw * 0.06 * f.w))
    this.simulate(origin, f, dt)
    if (alpha <= 0.01) return

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(origin.x, origin.y)
    ctx.rotate(f.roll)
    ctx.scale(f.w * (1 - 0.18 * Math.abs(f.yaw)), f.w)
    this.drawCrown(ctx, colours)
    this.drawBrim(ctx)
    ctx.restore()
  }

  centreline() {
    const tip = add(C2, mul({ x: Math.cos(this.theta), y: Math.sin(this.theta) }, 0.42))
    const pts = []
    for (let i = 0; i <= 14; i++) pts.push({ ...quadPoint(P0, P1, P2, i / 14), s: (i / 14) * 0.6 })
    for (let i = 1; i <= 10; i++) pts.push({ ...quadPoint(P2, C2, tip, i / 10), s: 0.6 + (i / 10) * 0.4 })
    return { pts, tip }
  }

  drawCrown(ctx, colours) {
    const { pts, tip } = this.centreline()
    const left = []
    const right = []
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      const t = norm(sub(b, a))
      const n = { x: -t.y, y: t.x }
      const hw = halfWidth(p.s)
      left.push(sub(p, mul(n, hw)))
      right.push(add(p, mul(n, hw)))
    })
    // Round cap at the tail end so the curve doesn't overshoot into a hook.
    const end = pts[pts.length - 1]
    const endDir = norm(sub(end, pts[pts.length - 2]))
    const cap = add(end, mul(endDir, halfWidth(1) * 0.9))
    const outline = [...left, cap, ...right.reverse()]

    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = 20
    ctx.shadowOffsetY = 5
    const grad = ctx.createLinearGradient(-0.65, -0.6, 1.3, -0.2)
    grad.addColorStop(0, colours.hatLight)
    grad.addColorStop(0.5, colours.hatMid)
    grad.addColorStop(1, colours.hatDark)
    ctx.fillStyle = grad
    ctx.beginPath()
    splinePath(ctx, outline, true)
    ctx.fill()
    ctx.restore()

    // Highlight up the left side.
    ctx.lineCap = 'round'
    ctx.strokeStyle = colours.hatHighlight
    ctx.lineWidth = 0.07
    ctx.beginPath()
    splinePath(ctx, left.slice(1, 11).map((p) => add(p, { x: 0.1, y: 0 })), false)
    ctx.stroke()

    // Pompom.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash(i) * 0.5
      const d = 0.07 + hash(i + 10) * 0.03
      puff(ctx, this.sprite, tip.x + Math.cos(a) * d, tip.y + Math.sin(a) * d, 0.1)
    }
    puff(ctx, this.sprite, tip.x, tip.y, 0.14)
  }

  drawBrim(ctx) {
    const b = BRIM
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 6
    const grad = ctx.createLinearGradient(0, -0.16, 0, 0.14)
    grad.addColorStop(0, '#fbfcfd')
    grad.addColorStop(1, '#dce2ea')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(b.topL.x, b.topL.y)
    ctx.quadraticCurveTo(b.topC.x, b.topC.y, b.topR.x, b.topR.y)
    ctx.lineTo(b.botR.x, b.botR.y)
    ctx.quadraticCurveTo(b.botC.x, b.botC.y, b.botL.x, b.botL.y)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    const mid = (a, c) => ({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 })
    const rows = [
      [b.botL, b.botC, b.botR, 0.1, 22, 80],
      [mid(b.topL, b.botL), mid(b.topC, b.botC), mid(b.topR, b.botR), 0.12, 14, 40],
      [b.topL, b.topC, b.topR, 0.1, 22, 0],
    ]
    for (const [p0, c, p1, r, count, seed] of rows) {
      for (let i = 0; i < count; i++) {
        const p = quadPoint(p0, c, p1, i / (count - 1))
        const jx = (hash(seed + i + 3) - 0.5) * 0.03
        const jy = (hash(seed + i) - 0.5) * 0.04
        puff(ctx, this.sprite, p.x + jx, p.y + jy, r * (0.85 + hash(seed + i + 7) * 0.4))
      }
    }
  }
}
