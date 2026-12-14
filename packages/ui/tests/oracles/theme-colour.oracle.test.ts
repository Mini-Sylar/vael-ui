/**
 * This oracle owns `resolveRgb`'s promise to read a CSS colour as the browser does, and the readable
 * text colour that `seedBlock` picks for a seed from it, checked on the channels `resolveRgb` returns
 * and the `--ui-<seed>-contrast` line. It owns `src/theme.ts#resolveRgb` and `src/theme.ts#seedBlock`.
 *
 * ```ts
 * resolveRgb('hsl(0.5turn 80% 50%)') // → [25, 230, 230]: cyan, the hue read in its unit
 * resolveRgb('hsl(-120 100% 50%)') // → [0, 0, 255]: a negative hue goes round the circle
 * resolveRgb('oklch(0.6 0.15 200)') // → the sRGB the browser paints, within 2 a channel
 * seedBlock('primary', '#ffd60a').root // → '--ui-primary-contrast: #18181b;' (the ink that reads better)
 * ```
 *
 * A hue is where it goes wrong. CSS reads `0.5turn`, `3.14rad` and `200grad` as half a turn and
 * `-120` as 240 degrees; a parser that takes the number as degrees reads `0.5turn` as red, and the
 * seed then gets the ink that reads worse, white on a pale cyan.
 *
 * Two parts carry it. The reading turns hex, `rgb()`, `hsl()`, `oklch()` and `oklab()` into sRGB
 * channels; the ink choice compares the seed's WCAG contrast with the library's near-black and
 * near-white text.
 *
 * For every colour in those five syntaxes, with any hue unit and sign, `resolveRgb` returns the
 * sRGB channels CSS Color 4 gives it, within 2 a channel ("parsed the same way on the server and in
 * the browser", theme.ts). For every seed in those syntaxes, the `-contrast` ink has at least the
 * contrast of the other one ("Whichever ink reads better on it, by WCAG contrast", theme.ts).
 *
 * The model converts each colour by CSS Color 4: hue units to degrees and round the circle, HSL by
 * its chroma sectors, OKLab and OKLCH through linear sRGB, clipped to the sRGB cube as the browser
 * paints it. It shares no code with production. Histories draw each syntax with its own ranges,
 * hues from -720 to 720 degrees written in every unit, and both the space and comma forms.
 *
 * Limits: alpha is drawn but not compared (the channels are the promise); named colours run on a stub
 * canvas that serialises fills as Chromium does, since this file runs in node; `color()` isn't drawn.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import { SEEDS, resolveRgb, seedBlock } from '../../src/theme'

const SYNTAXES = ['name', 'hex', '#rgb', 'rgb', 'rgb%', 'hsl', 'hsl,', 'oklch', 'oklab'] as const
const UNITS = ['', 'deg', 'turn', 'rad', 'grad'] as const
const NAMES = ['red', 'rebeccapurple', 'transparent', 'notacolour'] as const
const ENVS = ['server', 'browser', 'no 2d'] as const
type Syntax = (typeof SYNTAXES)[number]
type Unit = (typeof UNITS)[number]

/** Three channels as whole numbers, each read by the syntax's own range; `hue` in degrees. */
interface History {
  syntax: Syntax
  x: number
  y: number
  z: number
  hue: number
  unit: Unit
  alpha: boolean
  /** The third channel written as `none`, which CSS reads as 0. Hex has no `none`. */
  none: boolean
  token: (typeof SEEDS)[number]
  /** A colour by name, read where it is read: on the server, in a browser, or where no 2d canvas opens. */
  name: (typeof NAMES)[number]
  env: (typeof ENVS)[number]
}
interface Plan {
  history: History
  css: string
}
type Rgb = [number, number, number]

// --- Writing the colour. --------------------------------------------------------------------------

const hueText = (deg: number, unit: Unit) =>
  unit === 'turn'
    ? `${deg / 360}turn`
    : unit === 'rad'
      ? `${(deg * Math.PI) / 180}rad`
      : unit === 'grad'
        ? `${(deg * 400) / 360}grad`
        : `${deg}${unit}`
function cssOf(h: History): string {
  const slash = h.alpha ? ' / 0.5' : ''
  const hex2 = (n: number) => n.toString(16).padStart(2, '0')
  const third = (written: string) => (h.none && h.syntax !== 'hsl,' ? 'none' : written)
  switch (h.syntax) {
    case 'name':
      return h.name
    case 'hex':
      return `#${hex2(h.x)}${hex2(h.y)}${hex2(h.z)}${h.alpha ? '80' : ''}`
    case '#rgb':
      return `#${[h.x, h.y, h.z].map((n) => (n % 16).toString(16)).join('')}${h.alpha ? '8' : ''}`
    case 'rgb':
      return `rgb(${h.x} ${h.y} ${third(String(h.z))}${slash})`
    case 'rgb%':
      return `rgb(${(h.x * 100) / 255}% ${(h.y * 100) / 255}% ${third(`${(h.z * 100) / 255}%`)}${slash})`
    case 'hsl':
      return `hsl(${hueText(h.hue, h.unit)} ${h.y % 101}% ${third(`${h.z % 101}%`)}${slash})`
    case 'hsl,':
      return `hsl(${hueText(h.hue, h.unit)}, ${h.y % 101}%, ${h.z % 101}%)`
    case 'oklch':
      return `oklch(${(h.x % 101) / 100} ${(h.y % 38) / 100} ${third(hueText(h.hue, h.unit))}${slash})`
    case 'oklab':
      return `oklab(${(h.x % 101) / 100} ${((h.y % 81) - 40) / 100} ${third(String(((h.z % 81) - 40) / 100))}${slash})`
  }
}
const resolve = (history: History): Plan => ({ history, css: cssOf(history) })

// --- The model: CSS Color 4, written apart from production. -------------------------------------

const round360 = (deg: number) => ((deg % 360) + 360) % 360
const gamma = (c: number) => {
  const v = Math.min(1, Math.max(0, c))
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
}
function hslRgb(deg: number, s: number, l: number): Rgb {
  // The chroma and its six 60° sectors.
  const h = round360(deg) / 60
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs((h % 2) - 1))
  const m = l - c / 2
  const sector = Math.floor(h) % 6
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector]!
  return [(r! + m) * 255, (g! + m) * 255, (b! + m) * 255]
}
function oklabRgb(L: number, a: number, b: number): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}
function model({ history }: Plan): Rgb {
  // `none` is 0 in its channel (CSS Color 4, "missing components").
  const none = history.none && !['name', 'hex', '#rgb', 'hsl,'].includes(history.syntax)
  const h = none ? { ...history, z: 0, hue: history.syntax === 'oklch' ? 0 : history.hue } : history
  switch (h.syntax) {
    case 'name':
      // CSS named colours; the server, and a fill the canvas won't give as hex, read mid grey.
      return h.env !== 'browser' ? [128, 128, 128] : NAMED_RGB[h.name]
    case 'hex':
    case 'rgb':
    case 'rgb%':
      return [h.x, h.y, h.z]
    case '#rgb':
      return [h.x, h.y, h.z].map((n) => (n % 16) * 17) as Rgb
    case 'hsl':
    case 'hsl,':
      return hslRgb(h.hue, (h.y % 101) / 100, (h.z % 101) / 100)
    case 'oklch': {
      const c = (h.y % 38) / 100
      const r = (round360(h.hue) * Math.PI) / 180
      return oklabRgb((h.x % 101) / 100, c * Math.cos(r), c * Math.sin(r))
    }
    case 'oklab':
      return oklabRgb(
        (h.x % 101) / 100,
        ((h.y % 81) - 40) / 100,
        none ? 0 : ((h.z % 81) - 40) / 100,
      )
  }
}

const NAMED_RGB: Record<(typeof NAMES)[number], Rgb> = {
  red: [255, 0, 0],
  rebeccapurple: [102, 51, 153],
  transparent: [128, 128, 128],
  // A canvas keeps its old fill, black, for a name it can't read.
  notacolour: [0, 0, 0],
}

// WCAG 2 contrast, from the model's channels.
const INKS = { '#18181b': [24, 24, 27] as Rgb, '#fafafa': [250, 250, 250] as Rgb }
function luminance(rgb: Rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// --- The driver. ----------------------------------------------------------------------------------

// A production error is an observation, so a crash counts against the law that reads it.
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
// The environment, not the model: a 2d canvas that serialises fillStyle as Chromium does.
const FILL: Record<string, string> = {
  red: '#ff0000',
  rebeccapurple: '#663399',
  transparent: 'rgba(0, 0, 0, 0)',
}
function canvasDocument(env: (typeof ENVS)[number]) {
  let fill = '#000000'
  const ctx = {
    get fillStyle() {
      return fill
    },
    set fillStyle(value: string) {
      fill = FILL[value] ?? fill
    },
  }
  return { createElement: () => ({ getContext: () => (env === 'no 2d' ? null : ctx) }) }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const g = globalThis as { document?: unknown }
  if (plan.history.syntax === 'name' && plan.history.env !== 'server')
    g.document = canvasDocument(plan.history.env)
  try {
    observe(
      'rgb',
      attempt(() => resolveRgb(plan.css)),
    )
    const block = attempt(() => seedBlock(plan.history.token, plan.css))
    const prefix = `--ui-${plan.history.token}-contrast:`
    const root = (block as { root?: unknown } | undefined)?.root
    const line = Array.isArray(root) ? root.find((l: string) => l.startsWith(prefix)) : undefined
    observe('ink', line?.slice(prefix.length, -1).trim() ?? null)
    observe('block', block)
  } finally {
    delete g.document
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  syntax: fc.constantFrom(...SYNTAXES),
  x: fc.integer({ min: 0, max: 255 }),
  y: fc.integer({ min: 0, max: 255 }),
  z: fc.integer({ min: 0, max: 255 }),
  hue: fc.integer({ min: -720, max: 720 }),
  unit: fc.constantFrom(...UNITS),
  alpha: fc.boolean(),
  none: fc.boolean(),
  token: fc.constantFrom(...SEEDS),
  name: fc.constantFrom(...NAMES),
  env: fc.constantFrom(...ENVS),
})
const huesIn =
  (unit: Unit, hue: number, syntax: Syntax = 'hsl') =>
  (base: History): History => ({ ...base, syntax, x: 60, y: 80, z: 50, hue, unit, none: false })
const constructed = [
  { name: 'a hue in turns', enters: ['hue unit'], build: huesIn('turn', 180) },
  { name: 'a hue in radians', enters: ['hue unit'], build: huesIn('rad', 180) },
  { name: 'a hue in gradians', enters: ['hue unit'], build: huesIn('grad', 180) },
  { name: 'a negative hue', enters: ['negative hue'], build: huesIn('', -180) },
  { name: 'an oklch hue in turns', enters: ['hue unit'], build: huesIn('turn', 90, 'oklch') },
  {
    name: 'a short hex with alpha',
    enters: ['short hex'],
    build: (base: History): History => ({
      ...base,
      syntax: '#rgb',
      x: 15,
      y: 6,
      z: 0,
      alpha: true,
    }),
  },
  {
    name: 'a lightness of none',
    enters: ['none'],
    build: (base: History): History => ({ ...huesIn('', 120)(base), none: true }),
  },
  ...ENVS.flatMap((env) =>
    NAMES.map((name) => ({
      name: `${name}, read ${env === 'server' ? 'on the server' : env === 'browser' ? 'in a browser' : 'with no 2d canvas'}`,
      enters: ['named'],
      build: (base: History): History => ({ ...base, syntax: 'name', name, env }),
    })),
  ),
  {
    name: 'a danger seed',
    enters: ['danger'],
    build: (base: History): History => ({
      ...base,
      syntax: 'hex',
      x: 220,
      y: 38,
      z: 38,
      token: 'danger',
    }),
  },
  {
    name: 'an info seed',
    enters: ['info'],
    build: (base: History): History => ({
      ...base,
      syntax: 'hex',
      x: 14,
      y: 116,
      z: 230,
      token: 'info',
    }),
  },
]
const hued = (h: History) => h.syntax === 'hsl' || h.syntax === 'hsl,' || h.syntax === 'oklch'
const histories = {
  arbitrary,
  states: ['hue unit', 'negative hue', 'short hex', 'none', 'danger', 'info', 'named'],
  runs: 300,
  fixedSeeds: [20261203],
  constructed,
}
const reached = (plan: Plan) => [
  ...(hued(plan.history) && plan.history.unit !== '' && plan.history.unit !== 'deg'
    ? ['hue unit']
    : []),
  ...(hued(plan.history) && plan.history.hue < 0 ? ['negative hue'] : []),
  ...(plan.history.syntax === '#rgb' ? ['short hex'] : []),
  ...(plan.history.syntax === 'name' ? ['named'] : []),
  ...(/\bnone\b/.test(plan.css) ? ['none'] : []),
  ...(plan.history.token === 'danger' ? ['danger'] : []),
  ...(plan.history.token === 'info' ? ['info'] : []),
]

// --- The laws. ------------------------------------------------------------------------------------

oracleProperty({
  id: 'theme-colour-reading',
  law: {
    statement:
      'For every colour written as hex, rgb(), hsl(), oklch() or oklab(), with any hue unit (deg, turn, rad, grad or none), any sign and `none` in a channel, resolveRgb returns the sRGB channels CSS Color 4 gives it, within 2 a channel; a colour by name reads as a 2d canvas fills it, and as mid grey on the server, with no 2d canvas, or when the canvas gives no hex.',
    authority:
      'theme.ts, resolveRgb: "A CSS colour’s sRGB channels, parsed the same way on the server and in the browser (hex, `rgb()`, `hsl()`, `oklch()`, `oklab()`)"; CSS Color 4 for hue units, out-of-range hues and `none`; "Anything else (a colour name) goes through a canvas in the browser". Mid grey where no canvas reads it: decision by Mini-Sylar (GitHub Mini-Sylar), 2026-12-03, keeping the shipped fallback.',
    limits:
      'Alpha is not compared. The canvas is a stub that serialises fills as Chromium does, for four names; color() is not drawn.',
  },
  owns: ['src/theme.ts#resolveRgb'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) => {
    const rgb = seen(obs, 'rgb')
    if (!Array.isArray(rgb))
      return violation('rgb', `resolveRgb gave ${JSON.stringify(rgb)}`, 'reading')
    const off = Math.max(...expected.map((v, i) => Math.abs(v - (rgb[i] as number))))
    return off > 2
      ? (differs(
          'rgb',
          'reading',
          rgb.map(Math.round),
          expected.map(Math.round),
          `off by ${off.toFixed(1)}`,
        ) ?? pass)
      : pass
  },
  calibrations: [
    {
      name: 'a turn read as degrees',
      law: 'reading',
      history: { constructed: 'a hue in turns' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'rgb' ? { ...o, value: [230, 27, 25] } : o)),
    },
  ],
})

oracleProperty({
  id: 'theme-seed-ink',
  law: {
    statement:
      'For every seed written as hex, rgb(), hsl(), oklch() or oklab(), with any hue unit and sign, the --ui-<seed>-contrast ink seedBlock writes has at least the WCAG contrast against the seed of the other ink.',
    authority: 'theme.ts, pickContrast: "Whichever ink reads better on it, by WCAG contrast."',
    limits:
      'Contrast is judged on the model’s sRGB channels; a near tie (within 0.01) accepts either ink.',
  },
  owns: ['src/theme.ts#seedBlock'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) => {
    const ink = seen(obs, 'ink') as keyof typeof INKS
    const other = ink === '#18181b' ? '#fafafa' : '#18181b'
    if (!(ink in INKS)) return violation('ink', `no known ink: ${String(ink)}`, 'ink')
    const mine = contrast(expected, INKS[ink])
    const theirs = contrast(expected, INKS[other])
    return mine < theirs - 0.01
      ? violation(
          'ink',
          `${ink} gives ${mine.toFixed(2)}:1, ${other} would give ${theirs.toFixed(2)}:1`,
          'ink',
        )
      : pass
  },
  calibrations: [
    {
      name: 'the ink that reads worse',
      law: 'ink',
      history: { constructed: 'a negative hue' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'ink'
            ? { ...o, value: o.value === '#18181b' ? '#fafafa' : '#18181b' }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'theme-seed-block',
  law: {
    statement:
      'For every seed token and every seed colour, seedBlock writes the seed, its ink and its hover in that order for both schemes, with the hover mixed 85% toward black in light and toward white in dark and the same seed and ink in both; a danger seed also fills --ui-danger-solid and its hover, an info seed --ui-info-solid, and no other seed writes a solid.',
    authority:
      'theme.ts, seedBlock: "The seed itself never flips between schemes (brand hue stays constant) — only the hover mix direction does"; "Re-declaring seed + contrast (not just -hover) matters"; "A seeded danger fills buttons as-is"; the theming docs list the five seeds.',
    limits:
      'The ink itself is judged by theme-seed-ink; here it only has to be the same in both schemes.',
  },
  owns: ['src/theme.ts#seedBlock'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (plan, obs) => {
    const { token } = plan.history
    const seed = plan.css
    const ink = seen(obs, 'ink')
    const lines = (mix: 'black' | 'white') => {
      const hover = `color-mix(in oklch, ${seed} 85%, ${mix})`
      return [
        `--ui-${token}: ${seed};`,
        `--ui-${token}-contrast: ${String(ink)};`,
        `--ui-${token}-hover: ${hover};`,
        ...(token === 'danger'
          ? [`--ui-danger-solid: ${seed};`, `--ui-danger-solid-hover: ${hover};`]
          : []),
        ...(token === 'info' ? [`--ui-info-solid: ${seed};`] : []),
      ]
    }
    return (
      differs('block', 'block', seen(obs, 'block'), {
        root: lines('black'),
        dark: lines('white'),
      }) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a danger seed that loses its solid fill',
      law: 'block',
      history: { constructed: 'a danger seed' },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'block') return o
          const block = o.value as { root: string[]; dark: string[] }
          return { ...o, value: { ...block, dark: block.dark.slice(0, 3) } }
        }),
    },
  ],
})
