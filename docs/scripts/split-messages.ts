// Splits en.json at build time: the shell gets every page's names, and each guide's own words load
// with its pages. The locale files stay whole, so translating them is unchanged.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

type Messages = { [key: string]: string | Messages }

/** What each guide keeps in the shell: keys the header, sidebar, footer and shared parts read. */
const SHELL_KEYS: Record<string, string[]> = {
  motionDocs: ['nav', 'mode', 'presets', 'tour', 'logoToV', 'logoToOrb', 'showpieces', 'anatomy'],
  chartDocs: ['nav', 'mode', 'playgroundHint', 'moreTypes'],
  formsDocs: ['nav', 'mode', 'hint'],
  theming: ['nav', 'mode', 'gallery.names'],
  agentDocs: ['nav', 'mode'],
  benchmarks: [],
  animation: [],
  stylingLayers: [],
}

const file = fileURLToPath(new URL('../src/locales/en.json', import.meta.url))
const PREFIX = 'virtual:en/'

function split(messages: Messages): Record<string, Messages> {
  const shell: Messages = { ...messages }
  const parts: Record<string, Messages> = { shell }
  for (const [guide, keys] of Object.entries(SHELL_KEYS)) {
    const words = messages[guide] as Messages
    const kept: Messages = {}
    const keep = (path: string[]) => {
      let from: string | Messages | undefined = words
      for (const key of path) from = (from as Messages | undefined)?.[key]
      if (from === undefined) throw new Error(`en.json has no ${guide}.${path.join('.')}`)
      let to = kept
      for (const key of path.slice(0, -1)) to = (to[key] ??= {}) as Messages
      to[path.at(-1)!] = from
    }
    for (const key of keys) keep(key.split('.'))
    // The sidebar names every chapter.
    for (const id of Object.keys((words.chapters as Messages | undefined) ?? {}))
      if ((words.chapters as Messages)[id] instanceof Object) keep(['chapters', id, 'title'])
    shell[guide] = kept
    parts[guide] = { [guide]: words }
  }
  return parts
}

export function splitMessages(): Plugin {
  return {
    name: 'docs:split-messages',
    resolveId: (id) => (id.startsWith(PREFIX) ? `\0${id}` : undefined),
    load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return
      this.addWatchFile(file)
      const part = split(JSON.parse(readFileSync(file, 'utf8')))[id.slice(PREFIX.length + 1)]
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(part))})`
    },
  }
}
