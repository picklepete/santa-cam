// Shared timing for characters that pop in from the edge of the picture.
// A visit is { start, x, y, rot, stay, ... } where (x, y) is the point on the
// screen edge it comes from and rot turns its "up" towards the picture.

export const IN_MS = 650
export const OUT_MS = 550

const C1 = 1.70158
const C3 = C1 + 1
const easeOutBack = (t) => 1 + C3 * Math.pow(t - 1, 3) + C1 * Math.pow(t - 1, 2)
const easeInBack = (t) => C3 * t * t * t - C1 * t * t

/** How far in the visitor is (0 hidden, 1 fully in, overshoots a little). */
export function visitProgress(v, now) {
  const t = now - v.start
  let p
  if (t < IN_MS) p = easeOutBack(t / IN_MS)
  else if (t < IN_MS + v.stay) p = 1
  else p = 1 - easeInBack(Math.min(1, (t - IN_MS - v.stay) / OUT_MS))
  return { p, secs: t / 1000, done: t > IN_MS + v.stay + OUT_MS }
}

/** Unit vector towards your face in the visitor's own (rotated) frame. */
export function lookAt(v, face) {
  if (!face) return { x: 0, y: -1 }
  const dx = face.x - v.x
  const dy = face.y - v.y
  const c = Math.cos(-v.rot)
  const s = Math.sin(-v.rot)
  const lx = dx * c - dy * s
  const ly = dx * s + dy * c
  const l = Math.hypot(lx, ly) || 1
  return { x: lx / l, y: ly / l }
}
