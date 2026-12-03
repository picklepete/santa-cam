// Kuma: a white cube head with blue ear discs, worn like a costume: your own
// face shows through a window framed by Kuma's blue face panel and bear ears.
// Plus a white body with "Kuma" on the chest.
import { add, dot, mul, sub } from './geometry.js'

const NAVY = '#1d2b55'
const BLUE = '#4f9be8'
const BLUE_DARK = '#2f78cc'
const BLUE_LIGHT = '#a9d3f7'
const SIDE = '#c7d0dc'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export class KumaHead {
  draw(ctx, lm, f, alpha) {
    if (alpha <= 0.01) return
    const yaw = f.yaw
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
      x: left - 0.12,
      y: top + 0.02,
      w: right - left + 0.24,
      h: chin - top + 0.12,
    }
    win.r = Math.min(win.w, win.h) * 0.36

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

    // The cube sits around your face; when you turn, the back of it swings the
    // other way and one side shows.
    const W = 2.15
    const H = chin - top + 1.05
    const R = 0.34
    const cx = win.x + win.w / 2 - yaw * 0.28
    const cy = top - 0.68 + H / 2
    const squash = 1 - 0.1 * Math.abs(yaw)
    const fw = W * squash
    const side = Math.sign(yaw || 1)

    this.drawEarDisc(ctx, cx + side * (fw / 2), cy + 0.08, 0.1, false)
    for (let i = 8; i >= 1; i--) {
      const back = cx - (i / 8) * yaw * 0.42
      ctx.fillStyle = i > 4 ? SIDE : '#d9e0e9'
      roundRect(ctx, back - fw / 2, cy - H / 2, fw, H, R)
      ctx.fill()
    }
    this.drawEarDisc(ctx, cx - side * (fw / 2 + Math.abs(yaw) * 0.18), cy + 0.08,
      0.1 + Math.abs(yaw) * 0.12, true)

    const g = ctx.createRadialGradient(cx - 0.4, cy - 0.6, 0.1, cx, cy, 1.5)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.7, '#f3f6fa')
    g.addColorStop(1, '#dfe5ee')
    ctx.fillStyle = g
    roundRect(ctx, cx - fw / 2, cy - H / 2, fw, H, R)
    ctx.fill()
    ctx.strokeStyle = 'rgba(120,140,170,0.45)'
    ctx.lineWidth = 0.025
    ctx.stroke()

    // Bear ears on the top corners of the face panel.
    for (const ex of [win.x + 0.16, win.x + win.w - 0.16]) {
      ctx.fillStyle = BLUE
      ctx.strokeStyle = BLUE_DARK
      ctx.lineWidth = 0.03
      ctx.beginPath()
      ctx.arc(ex, win.y - 0.04, 0.18, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = BLUE_LIGHT
      ctx.beginPath()
      ctx.arc(ex, win.y - 0.06, 0.09, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Blue face panel framing your face.
    roundRect(ctx, win.x, win.y, win.w, win.h, win.r)
    ctx.strokeStyle = BLUE_DARK
    ctx.lineWidth = 0.2
    ctx.stroke()
    ctx.strokeStyle = BLUE
    ctx.lineWidth = 0.14
    ctx.stroke()
    ctx.strokeStyle = 'rgba(29,43,85,0.35)'
    ctx.lineWidth = 0.02
    roundRect(ctx, win.x + 0.07, win.y + 0.07, win.w - 0.14, win.h - 0.14, Math.max(0, win.r - 0.07))
    ctx.stroke()
    ctx.restore()
  }

  drawEarDisc(ctx, x, y, rx, near) {
    ctx.fillStyle = BLUE_DARK
    ctx.beginPath()
    ctx.ellipse(x, y, rx, 0.3, 0, 0, Math.PI * 2)
    ctx.fill()
    if (!near) return
    ctx.fillStyle = BLUE
    ctx.beginPath()
    ctx.ellipse(x, y, rx * 0.72, 0.23, 0, 0, Math.PI * 2)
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
