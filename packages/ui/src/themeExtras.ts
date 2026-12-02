// @experimental Everything a theme says beyond its seeds and `ui` classes: colours, dark mode and
// component parts. Its own chunk, so a theme of seeds alone never pays for it.
import { SEEDS, seedBlock } from './theme'
import type { UiTheme } from './theme'
import { componentCss } from './themeParts'

export { watchParts } from './themeParts'

const TOKEN_KEYS = [
  'background',
  'text',
  'textMuted',
  'surface',
  'muted',
  'mutedHover',
  'border',
  'borderStrong',
  'panelShadow',
] as const
// The colours that flip by themselves in dark mode.
const NEUTRALS = new Set<string>(['background', 'text', 'textMuted', 'surface', 'muted', 'border'])
const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
// Lightness inverts (kept off pure black and white), hue and transparency stay, and chroma halves:
// a light tint keeps its full colour, but at dark lightness that colour reads as mud. Written
// in CSS, so any colour the browser reads works, a `var()` too, and the server needs no parser.
const flip = (colour: string) =>
  `oklch(from ${colour} clamp(0.15, calc(1.14 - 0.94 * l), 0.97) calc(c * 0.5) h)`
const isColour = (value: string) => typeof CSS === 'undefined' || CSS.supports('color', value)

const said = new Set<string>()
function warn(message: string): void {
  if (process.env.NODE_ENV === 'production' || said.has(message)) return
  said.add(message)
  // eslint-disable-next-line no-console -- dev-only theme warnings, stripped in production
  console.warn(`[vael-ui theme] ${message}`)
}

/** The CSS for a theme's colours, dark mode and component parts, scoped to the provider. */
export function extrasCss(theme: UiTheme, scope: string): string {
  const root: string[] = []
  const dark: string[] = []
  // Dark values worked out from the light ones: only where the browser can compute them.
  const derived: string[] = []

  // A brand colour keeps its hue in dark mode, unless you pick another for it.
  for (const token of SEEDS) {
    const own = theme.dark?.[token]
    if (own) dark.push(...seedBlock(token, own).dark)
  }
  if (theme.fontFamily) root.push(`font-family: ${theme.fontFamily};`)
  // A theme drawn for one scheme only keeps it, and tells native controls (scrollbars, inputs).
  const fixed = theme.colorScheme === 'light' || theme.colorScheme === 'dark'
  if (theme.colorScheme) root.push(`color-scheme: ${theme.colorScheme};`)

  for (const key of TOKEN_KEYS) {
    const value = theme[key]
    const name = `--ui-${kebab(key)}`
    if (value) {
      if (!isColour(value) && NEUTRALS.has(key))
        warn(`theme.${key}: "${value}" is not a CSS colour`)
      root.push(`${name}: ${value};`)
      if (!fixed && NEUTRALS.has(key) && !theme.dark?.[key])
        derived.push(`${name}: ${flip(value)};`)
    }
    const own = theme.dark?.[key]
    if (own) dark.push(`${name}: ${own};`)
  }
  // Hover and the firmer line follow what they sit on, in both schemes, unless you set them.
  if (theme.muted && !theme.mutedHover)
    root.push(`--ui-muted-hover: color-mix(in oklch, var(--ui-muted) 90%, var(--ui-text));`)
  if (theme.border && !theme.borderStrong)
    root.push(`--ui-border-strong: color-mix(in oklch, var(--ui-border) 92%, var(--ui-text));`)

  const parts = root.length ? [`${scope} { ${root.join(' ')} }`] : []
  if (dark.length > 0 || derived.length > 0) {
    // `data-theme` is only ever set on `:root`, so dark checks its attribute while the override
    // applies to the descendant scope selector.
    const isRootScope = scope === ':root'
    const mediaSelector = isRootScope
      ? `:root:not([data-theme='light'])`
      : `:root:not([data-theme='light']) ${scope}`
    const attrSelector = isRootScope
      ? `:root[data-theme='dark']`
      : `:root[data-theme='dark'] ${scope}`
    const both = (block: string[]) =>
      `@media (prefers-color-scheme: dark) { ${mediaSelector} { ${block.join(' ')} } }\n${attrSelector} { ${block.join(' ')} }`
    // Derived first, so what you wrote for dark wins over it.
    if (derived.length)
      parts.push(`@supports (color: oklch(from red l c h)) {\n${both(derived)}\n}`)
    if (dark.length) parts.push(both(dark))
  }
  // In a layer right after the library's: it beats the components' own rules, and your own
  // classes (a `ui` prop, Tailwind's utilities) beat it.
  const rules = componentCss(theme as Record<string, unknown>, scope, warn, fixed)
  if (rules.length) parts.push(`@layer ui-theme {\n${rules.join('\n')}\n}`)
  return parts.join('\n')
}
