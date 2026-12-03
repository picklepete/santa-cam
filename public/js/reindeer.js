// A cartoon reindeer that pops in from the screen edge now and then, looks at
// you, blinks, wiggles its ears, and ducks back out. Drawn in units of its own
// size; y = 0 is the screen edge it peeks from, negative y is into the picture.

const IN_MS = 650
const OUT_MS = 550

const easeOutBack = (t) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
const easeInBack = (t) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return c3 * t * t * t - c1 * t * t
}

const OUTLINE = '#4a2c1a'

export class Reindeer {
  constructor() {
    this.visit = null
    this.nextAt = null
    this.lastRate = null
  }

  // rate 0..1 -> average seconds between visits: about 3 minutes down to 15 s.
  intervalMs(rate) {
    const base = 180 * Math.pow(15 / 180, rate)
    return base * (0.6 + Math.random() * 0.8) * 1000
  }

  trigger(now, W, H, face) {
    if (this.visit) return
    const faceX = face ? face.x : W / 2
    const toRight = faceX < W / 2 // come in on the side away from your face
    const fromSide = Math.random() < 0.55
    let x
    let y
    let rot
    if (fromSide) {
      x = toRight ? W : 0
      y = H * (0.5 + Math.random() * 0.25)
      rot = toRight ? -1.05 : 1.05
    } else {
      x = toRight ? W * (0.72 + Math.random() * 0.14) : W * (0.14 + Math.random() * 0.14)
      y = H
      rot = (toRight ? -1 : 1) * 0.15
    }
    // How far past the edge it leans in, in its own size units.
    const reach = fromSide ? 0.42 : 0.08
    this.visit = { start: now, x, y, rot, reach, stay: 3200 + Math.random() * 2200, size: H * 0.3 }
  }

  update(now, W, H, { active, rate }, face) {
    const v = this.visit
    if (v && now - v.start > IN_MS + v.stay + OUT_MS) this.visit = null
    if (!active || rate <= 0.001) {
      this.nextAt = null
      return
    }
    if (this.nextAt === null || Math.abs(rate - this.lastRate) > 0.05) {
      this.nextAt = now + this.intervalMs(rate)
      this.lastRate = rate
    }
    if (!this.visit && now >= this.nextAt) {
      this.trigger(now, W, H, face)
      this.nextAt = now + this.intervalMs(rate)
    }
  }

  clear() {
    this.visit = null
  }

  draw(ctx, now, face, alpha) {
    const v = this.visit
    if (!v || alpha <= 0.01) return
    const t = now - v.start
    let p
    if (t < IN_MS) p = easeOutBack(t / IN_MS)
    else if (t < IN_MS + v.stay) p = 1
    else p = 1 - easeInBack(Math.min(1, (t - IN_MS - v.stay) / OUT_MS))

    const secs = t / 1000
    // Which way is your face, in the reindeer's own frame?
    let look = { x: 0, y: -1 }
    if (face) {
      const dx = face.x - v.x
      const dy = face.y - v.y
      const c = Math.cos(-v.rot)
      const s = Math.sin(-v.rot)
      const lx = dx * c - dy * s
      const ly = dx * s + dy * c
      const l = Math.hypot(lx, ly) || 1
      look = { x: lx / l, y: ly / l }
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(v.x, v.y)
    ctx.rotate(v.rot)
    ctx.translate(0, ((1 - p) * (1.9 + v.reach) - v.reach) * v.size)
    ctx.scale(v.size, v.size)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    this.drawNeck(ctx)
    // Head pivots on top of the neck: tilts towards you and bobs.
    const tilt = look.x * 0.2 + Math.sin(secs * 1.7) * 0.05
    const bob = Math.sin(secs * 3.2) * 0.02
    ctx.translate(0, -0.3 + bob)
    ctx.rotate(tilt)
    ctx.translate(0, 0.3)
    this.drawHead(ctx, secs, look)
    ctx.restore()
  }

  drawNeck(ctx) {
    const g = ctx.createLinearGradient(-0.25, 0, 0.25, 0)
    g.addColorStop(0, '#6e4127')
    g.addColorStop(0.5, '#93603d')
    g.addColorStop(1, '#6a3e25')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-0.27, 1.9)
    ctx.lineTo(-0.2, -0.3)
    ctx.quadraticCurveTo(0, -0.4, 0.2, -0.3)
    ctx.lineTo(0.28, 1.9)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 0.025
    ctx.stroke()

    // Red collar with a gold bell.
    ctx.fillStyle = '#c8182d'
    ctx.beginPath()
    ctx.moveTo(-0.215, -0.1)
    ctx.quadraticCurveTo(0, -0.02, 0.22, -0.1)
    ctx.lineTo(0.225, 0)
    ctx.quadraticCurveTo(0, 0.08, -0.22, 0)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    const bell = ctx.createRadialGradient(-0.025, 0.08, 0.01, 0, 0.1, 0.075)
    bell.addColorStop(0, '#fff3c4')
    bell.addColorStop(0.4, '#f2c14e')
    bell.addColorStop(1, '#b8862a')
    ctx.fillStyle = bell
    ctx.beginPath()
    ctx.arc(0, 0.1, 0.07, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#7a5518'
    ctx.lineWidth = 0.015
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-0.035, 0.12)
    ctx.lineTo(0.035, 0.12)
    ctx.stroke()
  }

  drawHead(ctx, secs, look) {
    // Antlers (behind the head).
    for (const s of [-1, 1]) {
      const paths = [
        [[s * 0.13, -0.92], [s * 0.18, -1.24], [s * 0.44, -1.34], [s * 0.56, -1.62]],
        [[s * 0.25, -1.2], null, [s * 0.18, -1.42], [s * 0.23, -1.56]],
        [[s * 0.42, -1.36], null, [s * 0.58, -1.36], [s * 0.72, -1.34]],
        [[s * 0.17, -1.04], null, [s * 0.32, -1.04], [s * 0.4, -0.97]],
      ]
      for (const [width, colour] of [[0.1, OUTLINE], [0.062, '#e6cb9f']]) {
        ctx.strokeStyle = colour
        ctx.lineWidth = width
        ctx.beginPath()
        for (const [a, b, c, d] of paths) {
          ctx.moveTo(a[0], a[1])
          if (b) ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1])
          else ctx.quadraticCurveTo(c[0], c[1], d[0], d[1])
        }
        ctx.stroke()
      }
    }

    // Ears, wiggling in short bursts.
    const wiggle = Math.sin(secs * 0.9) > 0.55 ? Math.sin(secs * 18) * 0.18 : 0
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 0.33, -0.8)
      ctx.rotate(s * (1.0 + wiggle))
      ctx.fillStyle = '#86532f'
      ctx.beginPath()
      ctx.ellipse(0, -0.12, 0.085, 0.19, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = OUTLINE
      ctx.lineWidth = 0.025
      ctx.stroke()
      ctx.fillStyle = '#e9b59b'
      ctx.beginPath()
      ctx.ellipse(0, -0.12, 0.045, 0.12, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // Head.
    const head = ctx.createRadialGradient(-0.1, -0.75, 0.05, 0, -0.62, 0.45)
    head.addColorStop(0, '#b07a51')
    head.addColorStop(1, '#7b4a2c')
    ctx.fillStyle = head
    ctx.beginPath()
    ctx.ellipse(0, -0.62, 0.36, 0.4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 0.025
    ctx.stroke()

    // Tuft of fur on top.
    ctx.fillStyle = '#5f3820'
    for (const [x, y, r] of [[-0.07, -1.0, 0.06], [0.04, -1.02, 0.065], [0.11, -0.98, 0.045]]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }

    // Rosy cheeks.
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(255,120,140,0.35)'
      ctx.beginPath()
      ctx.arc(s * 0.25, -0.48, 0.065, 0, Math.PI * 2)
      ctx.fill()
    }

    // Eyes that follow you and blink.
    const blinkPhase = secs % 2.7
    const blink = blinkPhase > 2.55 ? 0.12 : 1
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 0.15, -0.7)
      ctx.scale(1, blink)
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(0, 0, 0.085, 0.1, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = OUTLINE
      ctx.lineWidth = 0.02
      ctx.stroke()
      const px = look.x * 0.035
      const py = look.y * 0.035
      ctx.fillStyle = '#1d1410'
      ctx.beginPath()
      ctx.arc(px, py, 0.052, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(px - 0.018, py - 0.02, 0.018, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // Snout and smile.
    ctx.fillStyle = '#dbb38c'
    ctx.beginPath()
    ctx.ellipse(0, -0.36, 0.27, 0.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 0.025
    ctx.stroke()
    ctx.lineWidth = 0.022
    ctx.beginPath()
    ctx.moveTo(-0.09, -0.27)
    ctx.quadraticCurveTo(0, -0.19, 0.09, -0.27)
    ctx.stroke()

    // Glowing red nose.
    const pulse = 0.65 + 0.35 * Math.sin(secs * 4)
    const glow = ctx.createRadialGradient(0, -0.42, 0.02, 0, -0.42, 0.3 * pulse + 0.1)
    glow.addColorStop(0, 'rgba(255,80,70,0.6)')
    glow.addColorStop(1, 'rgba(255,80,70,0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(0, -0.42, 0.4, 0, Math.PI * 2)
    ctx.fill()
    const nose = ctx.createRadialGradient(-0.03, -0.45, 0.01, 0, -0.42, 0.11)
    nose.addColorStop(0, '#ff7a6e')
    nose.addColorStop(0.5, '#e8262c')
    nose.addColorStop(1, '#b0121a')
    ctx.fillStyle = nose
    ctx.beginPath()
    ctx.arc(0, -0.42, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.beginPath()
    ctx.ellipse(-0.035, -0.455, 0.028, 0.018, -0.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
