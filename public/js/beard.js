// Storybook Santa beard: one full beard with a curly edge and curls inside, an
// upturned moustache, bushy brows and rosy cheeks. Built from face points so it
// follows your jaw and opens with your mouth.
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

    // A curly outer edge: every other point pushed out a little.
    const beardCentre = lerp(lm[1], lm[152], 0.5)
    const curly = resample([templeL, ...outer, templeR], 44).map((p, i) => {
      const out = norm(sub(p, beardCentre))
      return add(p, mul(out, (i % 2 ? 0.035 : -0.005) * w))
    })
    const shape = [...curly, ...inner]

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

    // Curls all over the beard.
    ctx.strokeStyle = 'rgba(140,152,175,0.42)'
    ctx.lineWidth = 0.012 * w
    ctx.lineCap = 'round'
    const outerSamples = resample(outer, 40)
    for (let k = 0; k <= 10; k++) {
      const u = k / 10
      const start = add(lerp(lm[61], lm[291], 0.15 + u * 0.7), mul(down, 0.13 * w))
      const edge = outerSamples[Math.round((0.1 + 0.8 * u) * 39)]
      for (const v of [0.3, 0.58, 0.84]) {
        const seed = k * 7 + v * 100
        const p = lerp(start, edge, v + (hash(seed) - 0.5) * 0.08)
        const r = w * (0.03 + hash(seed + 1) * 0.012)
        const a = f.roll + Math.PI * (0.95 + (hash(seed + 2) - 0.5) * 0.5)
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, a, a + Math.PI * 1.25)
        ctx.stroke()
      }
    }

    // Soft blend where the beard meets the cheeks.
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
      // The ends sweep out and curl upwards.
      const tip = add(add(corner, mul(right, side * 0.27 * w)), mul(down, -0.13 * w))
      const topStart = add(base, mul(down, -0.07 * w))
      const topCtrl = add(lerp(base, corner, 0.5), mul(down, -0.16 * w))
      const botCtrl = add(add(corner, mul(down, 0.1 * w)), mul(right, side * 0.07 * w))
      const botEnd = add(base, mul(down, 0.1 * w))

      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.25)'
      ctx.shadowBlur = 0.03 * w
      ctx.shadowOffsetY = 0.01 * w
      ctx.fillStyle = '#f7f8fa'
      ctx.strokeStyle = '#d4dbe4'
      ctx.lineWidth = 0.008 * w
      ctx.beginPath()
      ctx.moveTo(topStart.x, topStart.y)
      ctx.quadraticCurveTo(topCtrl.x, topCtrl.y, tip.x, tip.y)
      ctx.quadraticCurveTo(botCtrl.x, botCtrl.y, botEnd.x, botEnd.y)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
      ctx.stroke()
      // Curl at the tip.
      const curl = add(tip, mul(down, 0.025 * w))
      ctx.fillStyle = '#f7f8fa'
      ctx.beginPath()
      ctx.arc(curl.x, curl.y, 0.036 * w, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(140,152,175,0.45)'
      ctx.lineWidth = 0.01 * w
      ctx.beginPath()
      ctx.arc(curl.x, curl.y, 0.018 * w, f.roll + Math.PI * (side > 0 ? 0.6 : -0.6), f.roll + Math.PI * (side > 0 ? 1.9 : 0.7))
      ctx.stroke()
      // Two hair lines along each side.
      for (const t of [0.4, 0.65]) {
        const a = lerp(topStart, tip, t)
        const b = lerp(botEnd, tip, t)
        const m = lerp(a, b, 0.45)
        ctx.beginPath()
        ctx.moveTo(m.x - side * 0.03 * w, m.y)
        ctx.quadraticCurveTo(m.x, m.y - 0.02 * w, m.x + side * 0.04 * w, m.y - 0.015 * w)
        ctx.stroke()
      }
    }
  }

  drawBrows(ctx, lm, w) {
    // Bushy white brows: a thick stroke through each eyebrow, with a shadow
    // under it and a few hairs flicking up at the outer end.
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    BROWS.forEach((brow) => {
      const pts = brow.map(([upper, lower]) => lerp(lm[upper], lm[lower], 0.35)).reverse()
      for (const [colour, width, dy] of [['rgba(120,130,150,0.35)', 0.075, 0.012], ['#fbfcfd', 0.065, 0]]) {
        ctx.strokeStyle = colour
        ctx.lineWidth = width * w
        ctx.beginPath()
        splinePath(ctx, pts.map((p) => ({ x: p.x, y: p.y + dy * w })), false)
        ctx.stroke()
      }
      const outerEnd = pts[pts.length - 1]
      const prev = pts[pts.length - 2]
      const dir = norm(sub(outerEnd, prev))
      ctx.strokeStyle = '#fbfcfd'
      ctx.lineWidth = 0.02 * w
      for (const [along, lift] of [[0.05, -0.05], [0.08, -0.02], [0.03, -0.07]]) {
        ctx.beginPath()
        ctx.moveTo(outerEnd.x, outerEnd.y)
        ctx.lineTo(outerEnd.x + dir.x * along * w, outerEnd.y + dir.y * along * w + lift * w)
        ctx.stroke()
      }
    })
  }
}
