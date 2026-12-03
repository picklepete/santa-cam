// Santa beard, moustache, bushy brows and rosy cheeks, built from face points
// so the beard follows your jaw and opens with your mouth.
import { add, hash, lerp, mul, norm, puff, resample, splinePath, sub } from './geometry.js'

// Face edge from the left temple, round the chin, to the right temple.
const JAW = [162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378,
  379, 365, 397, 288, 361, 323, 454, 356, 389]
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84,
  181, 91, 146]
// Eyebrows as [upper, lower] pairs, outer end first.
const BROWS = [
  [[70, 46], [63, 53], [105, 52], [66, 65], [107, 55]],
  [[300, 276], [293, 283], [334, 282], [296, 295], [336, 285]],
]

export class Beard {
  constructor(puffSprite) {
    this.sprite = puffSprite
  }

  draw(ctx, lm, f, alpha) {
    if (alpha <= 0.01) return
    const { w, down, right } = f
    ctx.save()
    ctx.globalAlpha = alpha

    this.drawCheeks(ctx, lm, w)

    // Outer edge: jaw pushed outwards, hanging long below the chin.
    const center = lerp(f.mid, lm[152], 0.25)
    const n = JAW.length
    const outer = JAW.map((idx, i) => {
      const t = i / (n - 1)
      const p = lm[idx]
      const s = Math.sin(Math.PI * t)
      const push = 0.07 + 0.07 * s
      const hang = Math.pow(s, 3) * 0.66
      // Widest around the jaw corners, like a full Santa beard.
      const spread = (t - 0.5) * 2 * Math.pow(s, 0.8) * 0.2
      return add(add(add(p, mul(norm(sub(p, center)), push * w)), mul(down, hang * w)),
        mul(right, spread * w))
    })
    const up = mul(down, -0.14 * w)
    const templeL = add(add(lm[162], up), mul(right, -0.05 * w))
    const templeR = add(add(lm[389], up), mul(right, 0.05 * w))

    // Inner edge, right temple back to the left: down the cheeks, over the
    // upper lip under the nose.
    const cheekR = add(lerp(lm[454], lm[291], 0.3), mul(down, -0.03 * w))
    const cheekL = add(lerp(lm[234], lm[61], 0.3), mul(down, -0.03 * w))
    const mouthR = add(add(lm[291], mul(right, 0.06 * w)), mul(down, -0.08 * w))
    const mouthL = add(add(lm[61], mul(right, -0.06 * w)), mul(down, -0.08 * w))
    const inner = [add(lm[389], up), lm[389], lm[356], lm[454], cheekR, mouthR, lm[164],
      mouthL, cheekL, lm[234], lm[127], lm[162], add(lm[162], up)]

    const shape = [templeL, ...outer, templeR, ...inner]

    // Mouth hole so your real lips show through.
    const lips = LIPS.map((i) => lm[i])
    const mouthC = lerp(lm[13], lm[14], 0.5)
    const hole = lips.map((p) => add(mouthC, mul(sub(p, mouthC), 1.08)))

    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 0.05 * w
    ctx.shadowOffsetY = 0.015 * w
    const grad = ctx.createLinearGradient(lm[1].x, lm[1].y, lm[152].x + down.x * w * 0.6,
      lm[152].y + down.y * w * 0.6)
    grad.addColorStop(0, '#fbfbfa')
    grad.addColorStop(1, '#dde2ea')
    ctx.fillStyle = grad
    ctx.beginPath()
    splinePath(ctx, shape, true)
    splinePath(ctx, hole, true)
    ctx.fill('evenodd')
    ctx.restore()

    // Hair strands for texture.
    ctx.strokeStyle = 'rgba(150,160,178,0.35)'
    ctx.lineWidth = 0.012 * w
    ctx.lineCap = 'round'
    const outerSamples = resample(outer, 40)
    for (let k = 1; k < 10; k++) {
      const t = k / 10
      const start = add(lerp(lm[61], lm[291], t), mul(down, 0.13 * w))
      const endP = outerSamples[Math.round((0.28 + 0.44 * t) * 39)]
      const end = lerp(endP, start, 0.12)
      const ctrl = add(lerp(start, end, 0.5), mul(right, (t - 0.5) * 0.12 * w))
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y)
      ctx.stroke()
    }

    // Fluffy edges: big soft puffs round the outside, smaller ones where the
    // beard meets the cheeks.
    const fluff = resample([templeL, ...outer, templeR], 34)
    fluff.forEach((p, i) => {
      const jx = (hash(i + 50) - 0.5) * 0.06 * w
      const jy = (hash(i + 90) - 0.5) * 0.06 * w
      puff(ctx, this.sprite, p.x + jx, p.y + jy, w * 0.11 * (0.7 + hash(i) * 0.6))
    })
    const cheekEdge = resample([lm[454], cheekR, mouthR], 6).concat(
      resample([mouthL, cheekL, lm[234]], 6))
    cheekEdge.forEach((p, i) => {
      puff(ctx, this.sprite, p.x, p.y, w * 0.05 * (0.8 + hash(i + 400) * 0.4))
    })

    this.drawMoustache(ctx, lm, f)
    this.drawBrows(ctx, lm, w)
    ctx.restore()
  }

  drawCheeks(ctx, lm, w) {
    for (const idx of [50, 280]) {
      const p = lm[idx]
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, w * 0.17)
      g.addColorStop(0, 'rgba(255,70,85,0.26)')
      g.addColorStop(1, 'rgba(255,70,85,0)')
      ctx.fillStyle = g
      ctx.fillRect(p.x - w * 0.17, p.y - w * 0.17, w * 0.34, w * 0.34)
    }
  }

  drawMoustache(ctx, lm, f) {
    const { w, down, right } = f
    const base = add(lm[164], mul(down, 0.01 * w))
    for (const side of [-1, 1]) {
      const corner = side > 0 ? lm[291] : lm[61]
      const tip = add(add(corner, mul(right, side * 0.22 * w)), mul(down, -0.07 * w))
      const topStart = add(base, mul(down, -0.035 * w))
      const topCtrl = add(lerp(base, corner, 0.55), mul(down, -0.09 * w))
      const botCtrl = add(add(corner, mul(down, 0.07 * w)), mul(right, side * 0.03 * w))
      const botEnd = add(base, mul(down, 0.09 * w))

      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.25)'
      ctx.shadowBlur = 0.03 * w
      ctx.shadowOffsetY = 0.01 * w
      ctx.fillStyle = '#f5f6f8'
      ctx.beginPath()
      ctx.moveTo(topStart.x, topStart.y)
      ctx.quadraticCurveTo(topCtrl.x, topCtrl.y, tip.x, tip.y)
      ctx.quadraticCurveTo(botCtrl.x, botCtrl.y, botEnd.x, botEnd.y)
      ctx.closePath()
      ctx.fill()
      ctx.restore()

      // Fluff along the top of each side.
      for (let i = 0; i <= 7; i++) {
        const t = i / 7
        const a = lerp(lerp(topStart, topCtrl, t), lerp(topCtrl, tip, t), t)
        const b = lerp(lerp(botEnd, botCtrl, 1 - t), lerp(botCtrl, tip, 1 - t), 1 - t)
        const p = lerp(a, b, 0.4)
        puff(ctx, this.sprite, p.x, p.y, w * (0.075 - t * 0.035) * (0.9 + hash(i + side * 9) * 0.3))
      }
    }
    puff(ctx, this.sprite, base.x, base.y + 0.02 * w, 0.075 * w)
  }

  drawBrows(ctx, lm, w) {
    BROWS.forEach((brow, b) => {
      brow.forEach(([upper, lower], i) => {
        const p = lerp(lm[upper], lm[lower], 0.4)
        const r = w * (0.055 + (brow.length - 1 - i) * 0.006) * (0.9 + hash(b * 10 + i) * 0.25)
        puff(ctx, this.sprite, p.x, p.y - r * 0.2, r)
      })
    })
  }
}
