// Outfit colours for the hat and suit. Each outfit is a hue, a saturation and a
// lightness shift; every shade of the hat and coat is worked out from those, so
// a new colour needs one line here (and its id in server.js).

export const OUTFITS = [
  { id: 'red', label: 'Red', h: 353, s: 80, l: 0 },
  { id: 'green', label: 'Green', h: 146, s: 62, l: -3 },
  { id: 'blue', label: 'Blue', h: 216, s: 72, l: 0 },
  { id: 'purple', label: 'Purple', h: 276, s: 55, l: 3 },
  { id: 'pink', label: 'Pink', h: 328, s: 75, l: 10 },
  { id: 'gold', label: 'Gold', h: 40, s: 82, l: 6 },
]

export const DEFAULT_OUTFIT = OUTFITS[0]

export function findOutfit(id) {
  return OUTFITS.find((o) => o.id === id) || DEFAULT_OUTFIT
}

const clamp = (v) => Math.min(100, Math.max(0, v))
const hsl = ({ h, s, l }, sat, light, alpha = 1) =>
  `hsla(${h.toFixed(1)}, ${clamp(s * sat).toFixed(1)}%, ${clamp(light + l).toFixed(1)}%, ${alpha})`

/** The colours the hat and suit draw with. The red outfit matches the original look. */
export function palette(o) {
  return {
    hatLight: hsl(o, 1.05, 59),
    hatMid: hsl(o, 1, 44),
    hatDark: hsl(o, 1.04, 27),
    hatHighlight: hsl(o, 1.25, 83, 0.22),
    coatEdge: hsl(o, 1.06, 24),
    coatShade: hsl(o, 0.98, 39),
    coatMid: hsl(o, 0.84, 50),
    coatLight: hsl(o, 0.93, 43),
    coatDeep: hsl(o, 1.06, 21),
    fold: hsl(o, 1.25, 8, 0.35),
  }
}

/**
 * Moves the shown colour towards the chosen one so a switch fades instead of
 * jumping. Hue goes the short way round the colour wheel.
 */
export class OutfitBlend {
  constructor(outfit = DEFAULT_OUTFIT) {
    this.current = { h: outfit.h, s: outfit.s, l: outfit.l }
    this.colours = palette(this.current)
  }

  update(target, dt) {
    const c = this.current
    const k = 1 - Math.exp(-dt * 6)
    let dh = target.h - c.h
    if (dh > 180) dh -= 360
    if (dh < -180) dh += 360
    const moving = Math.abs(dh) > 0.05 || Math.abs(target.s - c.s) > 0.05 || Math.abs(target.l - c.l) > 0.05
    if (!moving) return this.colours
    c.h = (c.h + dh * k + 360) % 360
    c.s += (target.s - c.s) * k
    c.l += (target.l - c.l) * k
    this.colours = palette(c)
    return this.colours
  }
}
