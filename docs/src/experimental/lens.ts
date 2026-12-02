import type { PartHook } from 'vael-ui'

// A glass lens for any element: a displacement map bends what is behind its bezel, the middle
// passes straight through. Chromium only (backdrop-filter with an SVG filter): elsewhere the
// assignment is dropped and the theme's own frosted fill stays.
export interface LensOptions {
  /** How far into the shape the bend reaches, in px. */
  bezel?: number
  /** How strongly it bends, as a multiple of the bezel. */
  strength?: number
  /** Blur after the bend, in px. Keep it small: glass is clear, not frosted. */
  frost?: number
  /** How far apart the colours bend, 0–1: each channel refracts a little differently at the rim. */
  dispersion?: number
}

let defs: SVGSVGElement | undefined
let count = 0

// The map: for each pixel, which way the edge is and how hard it bends (strongest at the rim).
function mapOf(w: number, h: number, radius: number, bezel: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const hx = w / 2
  const hy = h / 2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hx
      const py = y + 0.5 - hy
      const qx = Math.abs(px) - (hx - radius)
      const qy = Math.abs(py) - (hy - radius)
      const depth = -(
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        radius
      )
      let bend = 0
      const inside = Math.max(0, depth)
      if (inside > 0 && inside < bezel) {
        const t = 1 - inside / bezel
        bend = t * t * (3 - 2 * t)
      }
      const gx = qx > 0 ? Math.sign(px) * qx : qy > qx ? 0 : Math.sign(px)
      const gy = qy > 0 ? Math.sign(py) * qy : qx >= qy ? 0 : Math.sign(py)
      const length = Math.hypot(gx, gy) || 1
      const i = (y * w + x) * 4
      image.data[i] = 128 + 127 * (gx / length) * bend
      image.data[i + 1] = 128 + 127 * (gy / length) * bend
      image.data[i + 2] = 128
      image.data[i + 3] = 255
    }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

/** `use: lens()` on a part gives it a refracting glass bezel. */
export function lens(options: LensOptions = {}): PartHook {
  return (el) => {
    if (typeof CSS === 'undefined' || matchMedia('(prefers-reduced-transparency: reduce)').matches)
      return
    // Glass on glass turns to mud: inside a surface that already blurs what is behind it, step aside.
    for (let parent = el.parentElement; parent; parent = parent.parentElement)
      if (getComputedStyle(parent).backdropFilter !== 'none') return
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      defs.setAttribute('width', '0')
      defs.setAttribute('height', '0')
      defs.setAttribute('aria-hidden', 'true')
      defs.style.cssText = 'position:absolute;pointer-events:none'
      document.body.append(defs)
    }
    const id = `ui-lens-${count++}`
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
    filter.id = id
    defs.append(filter)

    const apply = () => {
      const { width, height } = el.getBoundingClientRect()
      const w = Math.round(el.offsetWidth || width)
      const h = Math.round(el.offsetHeight || height)
      if (!w || !h) return
      const radius = Math.min(
        parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
        w / 2,
        h / 2,
      )
      const bezel = options.bezel ?? Math.min(34, Math.min(w, h) / 1.9)
      // Big surfaces get a half-size map: the bend is smooth, and it costs a quarter.
      const k = w * h > 40000 ? 0.5 : 1
      const url = mapOf(
        Math.max(1, Math.round(w * k)),
        Math.max(1, Math.round(h * k)),
        radius * k,
        bezel * k,
      )
      filter.setAttribute('filterUnits', 'userSpaceOnUse')
      filter.setAttribute('x', '0')
      filter.setAttribute('y', '0')
      filter.setAttribute('width', String(w))
      filter.setAttribute('height', String(h))
      filter.setAttribute('color-interpolation-filters', 'sRGB')
      const scale = Math.round(bezel * (options.strength ?? 3.6))
      const dispersion = options.dispersion ?? 0.12
      const bend = (name: string, k: number, matrix: string) =>
        `<feDisplacementMap in="SourceGraphic" in2="map" scale="${Math.round(scale * k)}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/><feColorMatrix in="d${name}" type="matrix" values="${matrix}" result="c${name}"/>`
      // One bend for all the colours, or one each (red the most, blue the least), screened back together.
      filter.innerHTML = `<feImage href="${url}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>${
        dispersion > 0
          ? `${bend('R', 1, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}${bend('G', 1 - dispersion / 2, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}${bend('B', 1 - dispersion, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}<feBlend in="cR" in2="cG" mode="screen" result="rg"/><feBlend in="rg" in2="cB" mode="screen"/>`
          : `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>`
      }`
      el.style.backdropFilter = `blur(0.5px) url(#${id}) blur(${options.frost ?? 2}px) saturate(170%) brightness(1.06)`
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    return () => {
      observer.disconnect()
      filter.remove()
      el.style.removeProperty('backdrop-filter')
    }
  }
}
