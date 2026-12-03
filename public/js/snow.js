// Falling snow with drift and gusts.
import { makeFlakeSprite, puff } from './geometry.js'

export class Snow {
  constructor() {
    this.sprite = makeFlakeSprite()
    this.flakes = []
    this.time = 0
    this.spawnAcc = 0
  }

  clear() {
    this.flakes.length = 0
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

  update(dt, W, H, { active, amount, wind }) {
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

    const kept = []
    for (const f of this.flakes) {
      f.y += f.vy * dt
      f.x += (windPx * (0.5 + f.d) + Math.cos(this.time * f.freq + f.phase) * f.amp) * dt
      if (f.y > H + 20 || f.x < -W * 0.15 || f.x > W * 1.15) continue
      kept.push(f)
    }
    this.flakes = kept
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
