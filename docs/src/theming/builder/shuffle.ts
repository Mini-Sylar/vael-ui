// @env browser
// A random theme that still looks designed: a style first, then a palette built in OKLCH to suit
// it, so every value says the same thing (Emil: one personality, every value).
import { contrast, toHex } from '../colour'
import { FONTS } from './keys'
import type { ThemeJson } from './types'

export const STYLES = ['soft', 'crisp', 'editorial', 'playful', 'brutalist', 'terminal'] as const
export type StyleId = (typeof STYLES)[number]

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!
const between = (min: number, max: number) => min + Math.random() * (max - min)
const hex = (l: number, c: number, h: number) => toHex(`oklch(${l} ${c} ${h})`)
const stack = (id: (typeof FONTS)[number]['id']) => FONTS.find((font) => font.id === id)!.stack

// Hues that read as a brand: skip the olive band, where a mid-light colour turns muddy.
const brandHue = () => {
  const hue = between(0, 330)
  return hue >= 85 && hue < 115 ? hue + 40 : hue
}

/** The four status seeds, in the brand's lightness and chroma so they sit with it. */
function seeds(l: number, c: number): ThemeJson {
  return {
    danger: hex(l, Math.max(c, 0.14), 25),
    success: hex(l, Math.max(c * 0.85, 0.1), 150),
    warning: hex(Math.min(l + 0.12, 0.75), Math.max(c, 0.13), 70),
    info: hex(l, Math.max(c * 0.9, 0.1), 245),
  }
}

const BUILD: Record<StyleId, (hue: number) => ThemeJson> = {
  // Rounded, airy, tinted neutrals, a gentle lift.
  soft: (hue) => ({
    primary: hex(0.6, 0.13, hue),
    ...seeds(0.62, 0.12),
    background: hex(0.975, 0.012, hue),
    surface: '#ffffff',
    muted: hex(0.95, 0.018, hue),
    text: hex(0.25, 0.02, hue),
    textMuted: hex(0.5, 0.02, hue),
    border: hex(0.91, 0.015, hue),
    radius: `${pick([14, 16, 18])}px`,
    fontFamily: stack(pick(['humanist', 'rounded'] as const)),
    panelShadow: '0 1px 2px rgb(0 0 0 / 0.04), 0 8px 24px -6px rgb(0 0 0 / 0.08)',
    dark: { primary: hex(0.72, 0.12, hue) },
    button: { root: { '--ui-radius': '999px' } },
    selectButton: { root: { borderRadius: '999px' }, indicator: { borderRadius: '999px' } },
  }),
  // Sharp and quiet: neutral greys, small corners, one strong colour.
  crisp: (hue) => ({
    primary: hex(0.55, 0.2, hue),
    ...seeds(0.56, 0.17),
    background: '#fafafa',
    surface: '#ffffff',
    text: '#0a0a0a',
    textMuted: '#6b6b6b',
    border: '#e5e5e5',
    radius: `${pick([4, 6, 8])}px`,
    fontSize: '14px',
    panelShadow: '0 1px 2px rgb(0 0 0 / 0.05), 0 4px 12px -4px rgb(0 0 0 / 0.08)',
    dark: { primary: hex(0.68, 0.17, hue) },
    button: { root: { fontWeight: '500' } },
  }),
  // Paper, ink and a serif: warm neutrals, almost no radius, borders instead of shadows.
  editorial: (hue) => ({
    primary: hex(0.45, 0.12, hue),
    ...seeds(0.5, 0.11),
    background: hex(0.97, 0.014, 80),
    surface: hex(0.99, 0.008, 80),
    muted: hex(0.94, 0.016, 80),
    text: hex(0.22, 0.015, 60),
    textMuted: hex(0.48, 0.02, 60),
    border: hex(0.87, 0.02, 75),
    radius: `${pick([0, 2, 3])}px`,
    fontFamily: stack('serif'),
    fontSize: '17px',
    panelShadow: 'none',
    dark: { primary: hex(0.7, 0.1, hue) },
    card: { root: { boxShadow: 'none', borderColor: 'var(--ui-border)' } },
    button: { root: { letterSpacing: '0.01em' } },
  }),
  // Saturated and bouncy: a bright tint behind everything, big round corners, heavy type.
  playful: (hue) => ({
    primary: hex(0.62, 0.21, hue),
    ...seeds(0.64, 0.19),
    background: hex(0.95, 0.04, hue + 30),
    surface: '#ffffff',
    muted: hex(0.93, 0.05, hue),
    text: hex(0.24, 0.06, hue),
    textMuted: hex(0.48, 0.06, hue),
    border: hex(0.88, 0.05, hue),
    radius: `${pick([18, 22, 24])}px`,
    fontFamily: stack(pick(['rounded', 'geometric'] as const)),
    panelShadow: `0 2px 0 ${hex(0.85, 0.06, hue)}, 0 12px 28px -10px rgb(0 0 0 / 0.18)`,
    dark: { primary: hex(0.74, 0.17, hue) },
    button: {
      root: { '--ui-radius': '999px', fontWeight: '700' },
      variant: { primary: { root: { boxShadow: `0 3px 0 ${hex(0.45, 0.18, hue)}` } } },
    },
  }),
  // Square, loud and outlined: thick ink borders and hard offset shadows that press flat.
  brutalist: (hue) => ({
    primary: hex(0.62, 0.22, hue),
    ...seeds(0.6, 0.2),
    background: hex(0.94, 0.09, pick([95, 350, 200, 140])),
    surface: '#ffffff',
    muted: '#f2f2f2',
    text: '#000000',
    textMuted: '#3a3a3a',
    border: '#000000',
    radius: '0px',
    fontFamily: stack(pick(['mono', 'geometric'] as const)),
    panelShadow: '5px 5px 0 #000000',
    dark: { primary: hex(0.74, 0.2, hue), border: '#f2f2f2', panelShadow: '5px 5px 0 #f2f2f2' },
    button: {
      root: {
        borderWidth: '2px',
        borderColor: 'var(--ui-text)',
        boxShadow: '3px 3px 0 var(--ui-text)',
        fontWeight: '700',
        active: { translate: '3px 3px', boxShadow: 'none', reducedMotion: { translate: 'none' } },
      },
      variant: { ghost: { root: { borderWidth: '0', boxShadow: 'none' } } },
    },
    card: { root: { borderWidth: '2px', borderColor: 'var(--ui-text)' } },
    input: { root: { borderWidth: '2px', borderColor: 'var(--ui-text)' } },
    select: { trigger: { borderWidth: '2px', borderColor: 'var(--ui-text)' } },
  }),
  // A terminal: dark only, one phosphor colour, monospace, hairlines.
  terminal: (hue) => {
    const glow = pick([145, 75, 200, hue])
    return {
      colorScheme: 'dark',
      primary: hex(0.82, 0.17, glow),
      ...seeds(0.72, 0.16),
      background: hex(0.14, 0.01, glow),
      surface: hex(0.18, 0.012, glow),
      muted: hex(0.23, 0.015, glow),
      text: hex(0.9, 0.08, glow),
      textMuted: hex(0.68, 0.06, glow),
      border: hex(0.32, 0.03, glow),
      radius: `${pick([0, 2, 4])}px`,
      fontFamily: stack('mono'),
      fontSize: '14px',
      panelShadow: `0 0 0 1px ${hex(0.32, 0.03, glow)}, 0 0 32px -8px ${hex(0.5, 0.12, glow)}`,
    }
  },
}

/** A new theme in the given style, or a random one. */
export function shuffle(style: StyleId = pick(STYLES)): { style: StyleId; theme: ThemeJson } {
  return { style, theme: BUILD[style](brandHue()) }
}

// Hex ↔ OKLCH, for turning a theme's hue without touching its lightness or chroma.
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
function hexToOklch(hex: string): { l: number; c: number; h: number; alpha: string } {
  let digits = hex.slice(1)
  if (digits.length <= 4) digits = [...digits].map((d) => d + d).join('')
  const [r, g, b] = [0, 2, 4].map((at) => toLinear(parseInt(digits.slice(at, at + 2), 16) / 255))
  const l_ = Math.cbrt(0.4122214708 * r! + 0.5363325363 * g! + 0.0514459929 * b!)
  const m_ = Math.cbrt(0.2119034982 * r! + 0.6806995451 * g! + 0.1073969566 * b!)
  const s_ = Math.cbrt(0.0883024619 * r! + 0.2817188376 * g! + 0.6299787005 * b!)
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  const h = (Math.atan2(B, A) * 180) / Math.PI
  return { l: L, c: Math.hypot(A, B), h: (h + 360) % 360, alpha: digits.slice(6) }
}
const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

// The status seeds keep their meaning: red stays danger whatever the brand turns to.
const STATUS = new Set(['danger', 'success', 'warning', 'info'])
// The library's light text on a seed (tokens.css).
const INK = '#fafafa'

/**
 * The same theme in new colours: the brand hue turns to a random one, and so does every colour tinted
 * toward it (soft fills, tinted neutrals, a shadow's glow). Greys, status colours, lightness and chroma
 * stay, so the look and its contrast hold. A theme with a grey brand gets a coloured one.
 */
export function recolour(theme: ThemeJson): ThemeJson {
  const seed = typeof theme.primary === 'string' && HEX.test(theme.primary) ? theme.primary : ''
  HEX.lastIndex = 0
  const brand = seed ? hexToOklch(seed.match(HEX)![0]) : undefined
  // A brand near the danger colour would read as an error: the new hue keeps clear of it.
  const danger =
    typeof theme.danger === 'string' && theme.danger.match(HEX)
      ? hexToOklch(theme.danger.match(HEX)![0]).h
      : 25
  const near = (hue: number) =>
    hueGap(hue, danger) < 35 || (!!brand && brand.c >= 0.03 && hueGap(hue, brand.h) < 50)
  let hue = brandHue()
  while (near(hue)) hue = brandHue()
  // A grey brand has no hue to turn: it gets a colour of its own.
  if (!brand || brand.c < 0.03) {
    const dark = typeof theme.dark === 'object' ? theme.dark : {}
    return {
      ...theme,
      primary: hex(0.55, 0.17, hue),
      dark: { ...dark, primary: hex(0.72, 0.14, hue) },
    }
  }
  const turn = (value: string) =>
    value.replace(HEX, (found) => {
      const colour = hexToOklch(found)
      if (colour.c < 0.008 || hueGap(colour.h, brand.h) > 40) return found
      const next = hex(colour.l, colour.c, (colour.h + hue - brand.h + 360) % 360)
      return colour.alpha ? next + colour.alpha : next
    })
  // Hues differ in how light they look at one lightness: the new brand keeps the light ink readable
  // on it (4.5:1) if the old one did.
  const readable = (next: string, before: string) => {
    if (contrast(before, INK) < 4.5) return next
    let colour = hexToOklch(next)
    for (let step = 0; step < 12 && contrast(next, INK) < 4.5; step++) {
      colour = { ...colour, l: colour.l - 0.015 }
      next = hex(colour.l, colour.c, colour.h)
    }
    return next
  }
  const walk = (node: ThemeJson): ThemeJson =>
    Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        key,
        STATUS.has(key) ? value : typeof value === 'string' ? turn(value) : walk(value),
      ]),
    )
  const next = walk(theme)
  return typeof next.primary === 'string' && typeof theme.primary === 'string'
    ? { ...next, primary: readable(next.primary, theme.primary) }
    : next
}
