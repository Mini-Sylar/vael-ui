import { TOKEN_ORDER } from './keys'
import type { ThemeJson } from './types'

const IDENT = /^[A-Za-z_$][\w$]*$/
const keyOf = (key: string) => (IDENT.test(key) ? key : `'${key}'`)
// Single quotes, as the docs write them; double where the value holds one (a font stack).
const quote = (value: string) => (value.includes("'") ? JSON.stringify(value) : `'${value}'`)

// The theme's own keys first, in the docs' order, then components, then dark.
function ordered(theme: ThemeJson): [string, string | ThemeJson][] {
  const rank = (key: string) => {
    const at = TOKEN_ORDER.indexOf(key)
    return key === 'dark' ? 1e4 : at === -1 ? 1e3 : at
  }
  return Object.entries(theme).sort(([a], [b]) => rank(a) - rank(b))
}

function print(value: ThemeJson, depth: number, top: boolean): string {
  const entries = top ? ordered(value) : Object.entries(value)
  if (!entries.length) return '{}'
  const pad = '  '.repeat(depth + 1)
  const lines = entries.map(
    ([key, inner]) =>
      `${pad}${keyOf(key)}: ${typeof inner === 'string' ? quote(inner) : print(inner, depth + 1, false)},`,
  )
  return `{\n${lines.join('\n')}\n${'  '.repeat(depth)}}`
}

// Keys that load nothing extra: a theme of only these stays a plain object.
const SEED_KEYS = new Set(['primary', 'danger', 'success', 'warning', 'info', 'radius', 'fontSize'])

/** The theme as the file you'd paste into an app. */
export function sourceOf(theme: ThemeJson): string {
  const body = print(theme, 0, true)
  if (Object.keys(theme).every((key) => SEED_KEYS.has(key)))
    return `import type { UiTheme } from 'vael-ui'\n\nexport const theme = ${body} satisfies UiTheme\n`
  return `import { defineTheme } from 'vael-ui'\n\nexport const theme = defineTheme(${body})\n`
}
