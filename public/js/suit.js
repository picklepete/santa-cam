// Santa coat with a fur collar and centre trim, drawn across your shoulders.
import { add, furRow, hash, len, lerp, mul, norm, perp, quadPoint, sub } from './geometry.js'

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

  return g
}

/** Traces the body outline across the shoulders, down off the bottom of the picture. */
export function traceBody(ctx, g) {
  const { U, Dn, S } = g
  const far = 3 * S
  const bottomL = add(add(g.outerL, mul(Dn, far)), mul(U, -0.2 * S))
  const bottomR = add(add(g.outerR, mul(Dn, far)), mul(U, 0.2 * S))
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
}

export class Suit {
  constructor(puffSprite) {
    this.sprite = puffSprite
  }

  draw(ctx, g, alpha, colours) {
    if (!g || alpha <= 0.01) return
    const { U, Dn, S } = g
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
    traceBody(ctx, g)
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

    // Centre trim: a column of fur balls from the collar down.
    const trimTop = quadPoint(g.neckL, g.collarCtrl, g.neckR, 0.5)
    const canvasH = ctx.canvas.height
    const trim = []
    for (let i = 0; i < 60; i++) {
      const p = add(trimTop, mul(Dn, i * 0.085 * S))
      if (p.y > canvasH + 0.2 * S) break
      const jitter = (hash(i + 300) - 0.5) * 0.02 * S
      trim.push([p.x + U.x * jitter, p.y + U.y * jitter, 0.085 * S * (0.92 + hash(i + 200) * 0.16)])
    }
    furRow(ctx, trim)

    // Black belt with a gold buckle, across the body: at your waist, or just
    // inside the bottom of the picture when your waist is out of shot.
    const toBottom = Dn.y > 0.2 ? (canvasH - trimTop.y) / Dn.y - 0.12 * S : 1.2 * S
    const beltC = add(trimTop, mul(Dn, Math.max(0.4 * S, Math.min(1.2 * S, toBottom))))
    const beltH = 0.14 * S
    ctx.save()
    traceBody(ctx, g)
    ctx.clip()
    ctx.translate(beltC.x, beltC.y)
    ctx.rotate(Math.atan2(U.y, U.x))
    ctx.fillStyle = '#1e1a1b'
    ctx.fillRect(-3 * S, -beltH / 2, 6 * S, beltH)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(-3 * S, -beltH / 2, 6 * S, beltH * 0.18)
    ctx.strokeStyle = '#e7b84a'
    ctx.lineWidth = 0.035 * S
    ctx.beginPath()
    ctx.roundRect(-0.13 * S, -0.11 * S, 0.26 * S, 0.22 * S, 0.03 * S)
    ctx.stroke()
    ctx.fillStyle = '#e7b84a'
    ctx.fillRect(-0.012 * S, -0.06 * S, 0.024 * S, 0.12 * S)
    ctx.restore()

    // Wide fur collar: big balls along the neckline with a smaller row on top.
    const collarA = lerp(g.neckL, g.topL, 0.3)
    const collarB = lerp(g.neckR, g.topR, 0.3)
    const collarRow = (count, r, lift, seed) => {
      const balls = []
      for (let i = 0; i < count; i++) {
        const p = add(quadPoint(collarA, g.collarCtrl, collarB, i / (count - 1)), mul(Dn, lift * S))
        balls.push([p.x, p.y, r * S * (0.9 + hash(seed + i) * 0.2)])
      }
      return balls
    }
    furRow(ctx, collarRow(13, 0.085, 0.03, 100))
    furRow(ctx, collarRow(10, 0.065, -0.03, 140))

    ctx.restore()
  }
}
