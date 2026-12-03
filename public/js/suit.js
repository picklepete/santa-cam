// Santa coat with a fur collar and centre trim, drawn across your shoulders.
// Also returns the shoulder-top curves that snow settles on.
import { add, hash, len, lerp, mul, norm, perp, puff, quadPoint, sub } from './geometry.js'

/**
 * Shoulder geometry in canvas pixels, from tracked shoulders when visible,
 * otherwise estimated from the face. Returns null when neither is available.
 */
export function shoulderGeometry(shouldersPx, lm, f) {
  let sL
  let sR
  if (shouldersPx) {
    sL = shouldersPx.imgLeft
    sR = shouldersPx.imgRight
  } else if (lm) {
    const base = add(lm[152], mul(f.down, 0.8 * f.w))
    sL = add(base, mul(f.right, -1.15 * f.w))
    sR = add(base, mul(f.right, 1.15 * f.w))
  } else {
    return null
  }

  const U = norm(sub(sR, sL))
  const Dn = perp(U)
  const S = len(sub(sR, sL))
  let neckC = lerp(sL, sR, 0.5)
  if (lm) {
    // Keep the collar under the chin when you lean sideways.
    const chinOffset = (lm[152].x - neckC.x) * U.x + (lm[152].y - neckC.y) * U.y
    neckC = add(neckC, mul(U, chinOffset * 0.6))
  }
  neckC = sub(neckC, mul(Dn, 0.1 * S))

  const at = (p, u, d) => add(add(p, mul(U, u * S)), mul(Dn, d * S))
  const g = {
    U,
    Dn,
    S,
    neckC,
    outerL: at(sL, -0.3, 0.2),
    topL: at(sL, -0.02, -0.13),
    neckL: at(neckC, -0.16, -0.04),
    outerR: at(sR, 0.3, 0.2),
    topR: at(sR, 0.02, -0.13),
    neckR: at(neckC, 0.16, -0.04),
    ctrlOuterL: at(sL, -0.28, -0.1),
    ctrlOuterR: at(sR, 0.28, -0.1),
    collarCtrl: at(neckC, 0, 0.24),
  }
  g.ctrlNeckL = add(lerp(g.topL, g.neckL, 0.5), mul(Dn, -0.03 * S))
  g.ctrlNeckR = add(lerp(g.topR, g.neckR, 0.5), mul(Dn, -0.03 * S))

  // Shoulder-top curves from the outside in, for settling snow.
  const curve = (outer, c1, top, c2, neck) => {
    const pts = []
    for (let i = 0; i <= 6; i++) pts.push(quadPoint(outer, c1, top, i / 6))
    for (let i = 1; i <= 6; i++) pts.push(quadPoint(top, c2, neck, i / 6))
    return pts
  }
  g.curves = [
    curve(g.outerL, g.ctrlOuterL, g.topL, g.ctrlNeckL, g.neckL),
    curve(g.outerR, g.ctrlOuterR, g.topR, g.ctrlNeckR, g.neckR),
  ]
  return g
}

export class Suit {
  constructor(puffSprite) {
    this.sprite = puffSprite
  }

  draw(ctx, g, alpha, colours) {
    if (!g || alpha <= 0.01) return
    const { U, Dn, S } = g
    const far = 3 * S
    const bottomL = add(add(g.outerL, mul(Dn, far)), mul(U, -0.2 * S))
    const bottomR = add(add(g.outerR, mul(Dn, far)), mul(U, 0.2 * S))

    ctx.save()
    ctx.globalAlpha = alpha

    // Coat.
    const grad = ctx.createLinearGradient(g.outerL.x, g.outerL.y, g.outerR.x, g.outerR.y)
    grad.addColorStop(0, colours.coatEdge)
    grad.addColorStop(0.2, colours.coatShade)
    grad.addColorStop(0.45, colours.coatMid)
    grad.addColorStop(0.75, colours.coatLight)
    grad.addColorStop(1, colours.coatDeep)
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(bottomL.x, bottomL.y)
    ctx.lineTo(g.outerL.x, g.outerL.y)
    ctx.quadraticCurveTo(g.ctrlOuterL.x, g.ctrlOuterL.y, g.topL.x, g.topL.y)
    ctx.quadraticCurveTo(g.ctrlNeckL.x, g.ctrlNeckL.y, g.neckL.x, g.neckL.y)
    ctx.quadraticCurveTo(g.collarCtrl.x, g.collarCtrl.y, g.neckR.x, g.neckR.y)
    ctx.quadraticCurveTo(g.ctrlNeckR.x, g.ctrlNeckR.y, g.topR.x, g.topR.y)
    ctx.quadraticCurveTo(g.ctrlOuterR.x, g.ctrlOuterR.y, g.outerR.x, g.outerR.y)
    ctx.lineTo(bottomR.x, bottomR.y)
    ctx.closePath()
    ctx.fill()

    // Folds under the arms.
    ctx.strokeStyle = colours.fold
    ctx.lineWidth = 0.035 * S
    ctx.lineCap = 'round'
    for (const [outer, side] of [[g.outerL, 1], [g.outerR, -1]]) {
      const a = add(add(outer, mul(Dn, 0.28 * S)), mul(U, side * 0.1 * S))
      const b = add(add(outer, mul(Dn, 1.3 * S)), mul(U, side * 0.16 * S))
      const c = add(lerp(a, b, 0.5), mul(U, side * 0.05 * S))
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.quadraticCurveTo(c.x, c.y, b.x, b.y)
      ctx.stroke()
    }

    // Centre trim, from the collar down.
    const trimTop = quadPoint(g.neckL, g.collarCtrl, g.neckR, 0.5)
    const trimW = 0.15 * S
    ctx.fillStyle = '#eef0f4'
    ctx.beginPath()
    const tl = add(trimTop, mul(U, -trimW / 2))
    const tr = add(trimTop, mul(U, trimW / 2))
    ctx.moveTo(tl.x, tl.y)
    ctx.lineTo(tr.x, tr.y)
    ctx.lineTo(tr.x + Dn.x * far, tr.y + Dn.y * far)
    ctx.lineTo(tl.x + Dn.x * far, tl.y + Dn.y * far)
    ctx.closePath()
    ctx.fill()
    const canvasH = ctx.canvas.height
    for (let i = 0; i < 60; i++) {
      const p = add(trimTop, mul(Dn, i * 0.05 * S))
      if (p.y > canvasH + 0.2 * S) break
      const jitter = (hash(i + 300) - 0.5) * 0.04 * S
      puff(ctx, this.sprite, p.x + U.x * jitter, p.y + U.y * jitter,
        0.1 * S * (0.85 + hash(i + 200) * 0.3))
    }

    // Fur collar.
    ctx.strokeStyle = '#f2f4f7'
    ctx.lineWidth = 0.11 * S
    ctx.beginPath()
    ctx.moveTo(g.neckL.x, g.neckL.y)
    ctx.quadraticCurveTo(g.collarCtrl.x, g.collarCtrl.y, g.neckR.x, g.neckR.y)
    ctx.stroke()
    for (let i = 0; i <= 22; i++) {
      const p = quadPoint(g.neckL, g.collarCtrl, g.neckR, i / 22)
      puff(ctx, this.sprite, p.x, p.y, 0.11 * S * (0.85 + hash(i + 100) * 0.35))
    }

    ctx.restore()
  }
}
