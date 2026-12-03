// Kuma: a plush white cube head with blue ear discs, worn like a costume: your
// own face shows through a window framed by Kuma's blue face panel, with his
// bear ears on its top corners. Plus a white body with "Kuma" on the chest.
import { add, dot, mul, sub } from './geometry.js'

const NAVY = '#1d2b55'
const BLUE = '#4f9be8'
const BLUE_DARK = '#2f78cc'
const BLUE_LIGHT = '#a9d3f7'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export class KumaHead {
  /** The face window in the face's own frame (face widths from the cheek midpoint). */
  faceWindow(lm, f) {
    // Landmarks in the face's own frame, in face widths from the cheek midpoint.
    const local = (p) => {
      const d = sub(p, f.mid)
      return { x: dot(d, f.right) / f.w, y: dot(d, f.down) / f.w }
    }
    const top = local(lm[10]).y
    const chin = local(lm[152]).y
    const left = local(lm[234]).x
    const right = local(lm[454]).x

    // The window your face shows through.
    const win = {
      x: left - 0.14,
      y: top + 0.02,
      w: right - left + 0.28,
      h: chin - top + 0.12,
    }
    win.r = Math.min(win.w, win.h) * 0.36
    return win
  }

  /** Clips the face window out of whatever is drawn next, so Kuma's body never covers your face. */
  clipOutFace(ctx, lm, f) {
    const win = this.faceWindow(lm, f)
    const m = ctx.getTransform()
    ctx.translate(f.mid.x, f.mid.y)
    ctx.rotate(f.roll)
    ctx.scale(f.w, f.w)
    ctx.beginPath()
    ctx.rect(-40, -40, 80, 80)
    ctx.roundRect(win.x, win.y, win.w, win.h, win.r)
    ctx.clip('evenodd')
    ctx.setTransform(m)
  }

  draw(ctx, lm, f, alpha) {
    if (alpha <= 0.01) return
    const yaw = f.yaw
    const turn = Math.abs(yaw)
    const side = Math.sign(yaw || 1)
    const win = this.faceWindow(lm, f)

    // The cube: snug around the face panel, tall enough to hide your hair.
    // When you turn, its back swings the other way and one side shows.
    const W = Math.max(1.85, win.w + 0.5)
    const fw = W * (1 - 0.1 * turn)
    const cubeTop = win.y - 0.72
    const H = win.y + win.h + 0.14 - cubeTop
    const R = fw * 0.25
    // Swing with the turn, but always keep the face panel inside the cube.
    const margin = 0.14
    const cx = Math.min(win.x + fw / 2 - margin,
      Math.max(win.x + win.w - fw / 2 + margin, win.x + win.w / 2 - yaw * 0.28))
    const cy = cubeTop + H / 2
    const discY = win.y + win.h * 0.45

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(f.mid.x, f.mid.y)
    ctx.rotate(f.roll)
    ctx.scale(f.w, f.w)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    // Everything except the window.
    ctx.save()
    ctx.beginPath()
    ctx.rect(-20, -20, 40, 40)
    ctx.roundRect(win.x, win.y, win.w, win.h, win.r)
    ctx.clip('evenodd')

    // Far ear disc, peeking out from behind the cube.
    this.drawEarDisc(ctx, cx + side * (fw / 2), discY, 0.13 * (1 - 0.6 * turn), turn < 0.35 ? side : 0)

    // Side of the cube.
    const backShift = -yaw * 0.42
    const sideGrad = ctx.createLinearGradient(cx + backShift - side * fw / 2, 0, cx - side * fw / 2, 0)
    sideGrad.addColorStop(0, '#bcc6d3')
    sideGrad.addColorStop(1, '#d6dde7')
    ctx.fillStyle = sideGrad
    for (let i = 8; i >= 1; i--) {
      roundRect(ctx, cx + backShift * (i / 8) - fw / 2, cubeTop, fw, H, R)
      ctx.fill()
    }
    if (turn > 0.05) {
      roundRect(ctx, cx + backShift - fw / 2, cubeTop, fw, H, R)
      ctx.strokeStyle = '#b0bccb'
      ctx.lineWidth = 0.015
      ctx.stroke()
    }
    // Near ear disc, on the side you can see.
    this.drawEarDisc(ctx, cx - side * (fw / 2 + turn * 0.18), discY, 0.13 + turn * 0.1, -side)

    // Front of the cube: soft white, a little shaded towards the bottom.
    const g = ctx.createLinearGradient(0, cubeTop, 0, cubeTop + H)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.65, '#f3f6fa')
    g.addColorStop(1, '#dce3ed')
    ctx.fillStyle = g
    roundRect(ctx, cx - fw / 2, cubeTop, fw, H, R)
    ctx.fill()
    ctx.strokeStyle = '#b9c4d2'
    ctx.lineWidth = 0.015
    ctx.stroke()
    // Stitched seam and a highlight along the top.
    ctx.save()
    ctx.setLineDash([0.03, 0.037])
    ctx.strokeStyle = '#d3dae4'
    ctx.lineWidth = 0.011
    roundRect(ctx, cx - fw / 2 + 0.08, cubeTop + 0.08, fw - 0.16, H - 0.16, Math.max(0, R - 0.07))
    ctx.stroke()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 0.06
    ctx.beginPath()
    ctx.moveTo(cx - fw * 0.24, cubeTop + 0.15)
    ctx.quadraticCurveTo(cx, cubeTop + 0.05, cx + fw * 0.24, cubeTop + 0.15)
    ctx.stroke()

    // Bear ears on the top corners of the face panel.
    for (const ex of [win.x + 0.19, win.x + win.w - 0.19]) {
      ctx.fillStyle = BLUE
      ctx.strokeStyle = BLUE_DARK
      ctx.lineWidth = 0.022
      ctx.beginPath()
      ctx.arc(ex, win.y - 0.045, 0.235, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = BLUE_LIGHT
      ctx.beginPath()
      ctx.arc(ex, win.y - 0.09, 0.11, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Blue face panel framing your face.
    roundRect(ctx, win.x, win.y, win.w, win.h, win.r)
    ctx.strokeStyle = BLUE_DARK
    ctx.lineWidth = 0.15
    ctx.stroke()
    ctx.strokeStyle = BLUE
    ctx.lineWidth = 0.105
    ctx.stroke()
    ctx.restore()
  }

  /** An ear disc on the side of the cube; `outward` (-1 or 1) shows its lighter centre, 0 hides it. */
  drawEarDisc(ctx, x, y, rx, outward) {
    ctx.fillStyle = BLUE_DARK
    ctx.beginPath()
    ctx.ellipse(x, y, rx, 0.35, 0, 0, Math.PI * 2)
    ctx.fill()
    if (!outward) return
    ctx.fillStyle = BLUE
    ctx.beginPath()
    ctx.ellipse(x + outward * rx * 0.28, y, rx * 0.57, 0.25, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Kuma's white body with the chest print, on the same shoulder outline as the Santa coat. */
export function drawKumaBody(ctx, g, alpha, tracePath) {
  if (!g || alpha <= 0.01) return
  const { U, Dn, S } = g
  ctx.save()
  ctx.globalAlpha = alpha

  const grad = ctx.createLinearGradient(g.outerL.x, g.outerL.y, g.outerR.x, g.outerR.y)
  grad.addColorStop(0, '#c9d2de')
  grad.addColorStop(0.25, '#f1f4f8')
  grad.addColorStop(0.5, '#ffffff')
  grad.addColorStop(0.75, '#eef2f7')
  grad.addColorStop(1, '#c3ccd9')
  ctx.fillStyle = grad
  tracePath(ctx, g)
  ctx.fill()
  ctx.strokeStyle = 'rgba(120,140,170,0.5)'
  ctx.lineWidth = 0.012 * S
  ctx.stroke()

  // Blue arms down the sides.
  ctx.strokeStyle = 'rgba(79,155,232,0.9)'
  ctx.lineWidth = 0.09 * S
  for (const [outer, side] of [[g.outerL, 1], [g.outerR, -1]]) {
    const a = add(add(outer, mul(Dn, 0.35 * S)), mul(U, side * 0.07 * S))
    const b = add(add(outer, mul(Dn, 2 * S)), mul(U, side * 0.14 * S))
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }

  // Chest print.
  const chest = add(g.neckC, mul(Dn, 0.62 * S))
  ctx.translate(chest.x, chest.y)
  ctx.rotate(Math.atan2(U.y, U.x))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#111318'
  ctx.font = `800 ${0.2 * S}px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif`
  ctx.fillText('Kuma', 0, 0)
  ctx.fillStyle = NAVY
  ctx.font = `700 ${0.085 * S}px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif`
  ctx.fillText('Baserow', 0, 0.19 * S)
  ctx.restore()
}
