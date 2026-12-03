// Falling snow with drift and gusts. Flakes that land on your shoulders pile
// up there, melt slowly, and fall off if you move quickly.
import { len, lerp, makeFlakeSprite, puff, sub } from './geometry.js'

const BINS = 28

function curveHit(curve, x) {
  const segs = curve.length - 1
  for (let i = 0; i < segs; i++) {
    const a = curve[i]
    const b = curve[i + 1]
    const lo = Math.min(a.x, b.x)
    const hi = Math.max(a.x, b.x)
    if (x < lo || x > hi || hi - lo < 0.5) continue
    const t = (x - a.x) / (b.x - a.x)
    return {
      y: a.y + (b.y - a.y) * t,
      param: (i + t) / segs,
      slope: (b.y - a.y) / (b.x - a.x),
    }
  }
  return null
}

function curvePoint(curve, param) {
  const segs = curve.length - 1
  const f = Math.min(segs - 1e-6, Math.max(0, param * segs))
  const i = Math.floor(f)
  return lerp(curve[i], curve[i + 1], f - i)
}

export class Snow {
  constructor() {
    this.sprite = makeFlakeSprite()
    this.flakes = []
    this.time = 0
    this.spawnAcc = 0
    this.piles = [new Float32Array(BINS), new Float32Array(BINS)]
    this.prevMid = null
  }

  clear() {
    this.flakes.length = 0
    this.piles.forEach((p) => p.fill(0))
  }

  spawn(W, H, scale, windPx) {
    const d = Math.pow(Math.random(), 1.6) // 0 = far and small, 1 = close and big
    const r = scale * (1.2 + d * 5.5)
    this.flakes.push({
      x: Math.random() * W * 1.2 - W * 0.1 - windPx * 2,
      y: -r - Math.random() * H * 0.08,
      r,
      d,
      vy: scale * (45 + d * 85),
      amp: scale * (8 + Math.random() * 22),
      freq: 0.6 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      a: 0.45 + 0.5 * d,
    })
  }

  update(dt, W, H, { active, amount, wind }, shoulders) {
    dt = Math.min(dt, 0.1)
    this.time += dt
    const scale = H / 1080
    const gust = 0.35 * Math.sin(this.time * 0.23) + 0.15 * Math.sin(this.time * 0.71 + 1.3)
    const windPx = (wind + gust * 0.4) * 70 * scale

    const target = active ? Math.round(25 + amount * 560) : 0
    if (active) {
      this.spawnAcc += Math.max(target / 5, 5) * dt
      while (this.spawnAcc >= 1 && this.flakes.length < target) {
        this.spawn(W, H, scale, windPx)
        this.spawnAcc--
      }
      this.spawnAcc = Math.min(this.spawnAcc, 5)
    }

    const curves = shoulders?.curves
    const maxPile = shoulders ? 0.07 * shoulders.S : 0
    const kept = []
    for (const f of this.flakes) {
      f.y += f.vy * dt
      f.x += (windPx * (0.5 + f.d) + Math.cos(this.time * f.freq + f.phase) * f.amp) * dt
      if (f.y > H + 20 || f.x < -W * 0.15 || f.x > W * 1.15) continue
      if (curves && this.settle(f, curves, maxPile, scale)) continue
      kept.push(f)
    }
    this.flakes = kept

    // Melt, smooth, and shake off when the shoulders move fast.
    let shake = 0
    if (shoulders) {
      const mid = lerp(shoulders.topL, shoulders.topR, 0.5)
      if (this.prevMid && dt > 0) {
        const speed = len(sub(mid, this.prevMid)) / dt / shoulders.S
        if (speed > 1.2) shake = Math.min(0.9, dt * 8)
      }
      this.prevMid = mid
    } else {
      this.prevMid = null
    }
    const melt = (curves ? 0.4 : 25) * scale * dt
    for (const pile of this.piles) {
      for (let i = 0; i < BINS; i++) {
        const left = pile[i - 1] ?? pile[i]
        const right = pile[i + 1] ?? pile[i]
        let h = pile[i] * 0.96 + (left + right) * 0.02
        h = h * (1 - shake) - melt
        pile[i] = Math.max(0, h)
      }
    }
  }

  settle(f, curves, maxPile, scale) {
    for (let side = 0; side < 2; side++) {
      const hit = curveHit(curves[side], f.x)
      if (!hit || Math.abs(hit.slope) > 1.1) continue
      const pile = this.piles[side]
      const bin = Math.round(hit.param * (BINS - 1))
      const top = hit.y - pile[bin]
      if (f.y >= top && f.y <= hit.y + 8 * scale) {
        const add = f.r * 1.6
        pile[bin] = Math.min(maxPile, pile[bin] + add)
        if (bin > 0) pile[bin - 1] = Math.min(maxPile, pile[bin - 1] + add * 0.4)
        if (bin < BINS - 1) pile[bin + 1] = Math.min(maxPile, pile[bin + 1] + add * 0.4)
        return true
      }
    }
    return false
  }

  drawPiles(ctx, shoulders, puffSprite, alpha) {
    if (!shoulders || alpha <= 0.01) return
    const up = { x: -shoulders.Dn.x, y: -shoulders.Dn.y }
    const scale = ctx.canvas.height / 1080
    ctx.save()
    ctx.globalAlpha = alpha
    shoulders.curves.forEach((curve, side) => {
      const pile = this.piles[side]
      if (!pile.some((h) => h > 1.5 * scale)) return
      const base = []
      const top = []
      for (let i = 0; i < BINS; i++) {
        const p = curvePoint(curve, i / (BINS - 1))
        base.push(p)
        top.push({ x: p.x + up.x * pile[i], y: p.y + up.y * pile[i] })
      }
      ctx.fillStyle = '#f4f7fb'
      ctx.beginPath()
      ctx.moveTo(base[0].x, base[0].y)
      top.forEach((p) => ctx.lineTo(p.x, p.y))
      for (let i = base.length - 1; i >= 0; i--) ctx.lineTo(base[i].x, base[i].y)
      ctx.closePath()
      ctx.fill()
      for (let i = 0; i < BINS; i++) {
        const h = pile[i]
        if (h < 1.5 * scale) continue
        const p = base[i]
        puff(ctx, puffSprite, p.x + up.x * h * 0.55, p.y + up.y * h * 0.55, h * 1.1 + 4 * scale)
      }
    })
    ctx.restore()
  }

  draw(ctx, alpha) {
    if (alpha <= 0.01) return
    ctx.save()
    for (const f of this.flakes) {
      ctx.globalAlpha = f.a * alpha
      puff(ctx, this.sprite, f.x, f.y, f.r)
    }
    ctx.restore()
  }
}
