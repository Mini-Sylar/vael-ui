// Reads theme.ts back: the object literal after `theme =`, as data. No code runs, so a typo is an
// error on its line, never a crash; strings, numbers and nested objects only.
import type { ThemeJson } from './types'

export interface ParseError {
  message: string
  /** Offset in the text. */
  at: number
}
export type ParseResult =
  | { theme: ThemeJson; error?: undefined }
  | { theme?: undefined; error: ParseError }

const IDENT_START = /[A-Za-z_$]/
const IDENT = /[\w$]/

/** Where the theme's object starts: the `{` after `theme =`, else the first `{`. */
export function objectStart(text: string): number {
  const named = /\btheme\s*(?::[^=]*)?=\s*\{/.exec(text)
  return named ? named.index + named[0].length - 1 : text.indexOf('{')
}

class Reader {
  at: number
  constructor(
    readonly text: string,
    at: number,
  ) {
    this.at = at
  }
  fail(message: string, at = this.at): never {
    throw { message, at } satisfies ParseError
  }
  // Whitespace and comments.
  skip() {
    const { text } = this
    for (;;) {
      while (/\s/.test(text[this.at] ?? '')) this.at++
      if (text.startsWith('//', this.at)) {
        const end = text.indexOf('\n', this.at)
        this.at = end === -1 ? text.length : end
      } else if (text.startsWith('/*', this.at)) {
        const end = text.indexOf('*/', this.at + 2)
        if (end === -1) this.fail('Unclosed comment')
        this.at = end + 2
      } else return
    }
  }
  string(): string {
    const quote = this.text[this.at]!
    const start = this.at++
    let out = ''
    for (;;) {
      const c = this.text[this.at++]
      if (c === undefined || c === '\n') this.fail('Unclosed string', start)
      if (c === quote) return out
      if (c === '\\') {
        const next = this.text[this.at++]
        out += next === 'n' ? '\n' : next === 't' ? '\t' : (next ?? '')
      } else if (quote === '`' && c === '$' && this.text[this.at] === '{')
        this.fail('Template expressions aren’t data: write the value itself', this.at - 1)
      else out += c
    }
  }
  key(): string {
    const c = this.text[this.at] ?? ''
    if (c === "'" || c === '"' || c === '`') return this.string()
    if (!IDENT_START.test(c)) this.fail('Expected a key')
    const start = this.at
    while (IDENT.test(this.text[this.at] ?? '')) this.at++
    return this.text.slice(start, this.at)
  }
  value(): string | ThemeJson {
    this.skip()
    const c = this.text[this.at] ?? ''
    if (c === '{') return this.object()
    if (c === "'" || c === '"' || c === '`') return this.string()
    const number = /^-?\d+(\.\d+)?/.exec(this.text.slice(this.at))
    if (number) {
      this.at += number[0].length
      return number[0]
    }
    if (IDENT_START.test(c))
      this.fail('Only text, numbers and objects: a name or function can’t travel in a theme link')
    this.fail('Expected a value')
  }
  object(): ThemeJson {
    const out: ThemeJson = {}
    this.at++
    for (;;) {
      this.skip()
      if (this.text[this.at] === '}') {
        this.at++
        return out
      }
      const start = this.at
      const key = this.key()
      this.skip()
      if (this.text[this.at] !== ':') this.fail(`Expected ':' after ${key}`)
      this.at++
      const value = this.value()
      if (key in out) this.fail(`${key} is written twice`, start)
      out[key] = value
      this.skip()
      const next = this.text[this.at]
      if (next === ',') this.at++
      else if (next !== '}') this.fail("Expected ',' or '}'")
    }
  }
}

export function parseTheme(text: string): ParseResult {
  const start = objectStart(text)
  if (start === -1) return { error: { message: 'No theme object found', at: 0 } }
  try {
    return { theme: new Reader(text, start).object() }
  } catch (error) {
    if (error && typeof error === 'object' && 'at' in error) return { error: error as ParseError }
    throw error
  }
}

/** Where the cursor is: the keys of the objects around it, and whether it's at a key or a value. */
export interface Context {
  path: string[]
  slot: 'key' | 'value'
  /** The key whose value the cursor is in. */
  key?: string
}

export function contextAt(text: string, pos: number): Context | undefined {
  const start = objectStart(text)
  if (start === -1 || pos <= start) return undefined
  const path: string[] = []
  let slot: Context['slot'] = 'key'
  let lastKey: string | undefined
  let at = start + 1
  while (at < pos) {
    const c = text[at]!
    if (c === "'" || c === '"' || c === '`') {
      const end = closing(text, at, pos)
      if (end === -1) break
      if (slot === 'key') lastKey = text.slice(at + 1, end)
      at = end + 1
      continue
    }
    if (text.startsWith('//', at)) {
      const end = text.indexOf('\n', at)
      if (end === -1 || end >= pos) return undefined
      at = end
      continue
    }
    if (c === '{') {
      path.push(lastKey ?? '')
      slot = 'key'
      lastKey = undefined
    } else if (c === '}') {
      path.pop()
      slot = 'key'
    } else if (c === ':') slot = 'value'
    else if (c === ',') {
      slot = 'key'
      lastKey = undefined
    } else if (slot === 'key' && IDENT_START.test(c)) {
      let end = at
      while (IDENT.test(text[end] ?? '')) end++
      if (end >= pos) break
      lastKey = text.slice(at, end)
      at = end
      continue
    }
    at++
  }
  return { path, slot, key: slot === 'value' ? lastKey : undefined }
}

// The end of a string started at `at`, or -1 if the cursor is inside it.
function closing(text: string, at: number, pos: number): number {
  const quote = text[at]
  for (let i = at + 1; i < pos; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === quote) return i
    else if (text[i] === '\n') return i
  }
  return -1
}
