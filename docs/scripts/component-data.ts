// One module per component with what its page shows, so a page doesn't load every component's API
// and examples to show one.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { a11yContent } from '../src/a11yContent.ts'
import { PIECES, RELATED } from '../src/componentPieces.ts'
import { pairedComposables } from '../src/pairedComposables.ts'
import type { DemoManifestEntry } from '../src/types.ts'

const LIST = 'virtual:components'
const ONE = 'virtual:component/'
const src = (path: string) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))
const generated = ['component-meta', 'motion-meta', 'demo-manifest'].map((name) =>
  src(`generated/${name}.json`),
)
const read = () => generated.map((file) => JSON.parse(readFileSync(file, 'utf8')))

const load = (path: string) => `() => import('/src/${path}')`
const source = (path: string) => `() => import('/src/${path}?raw').then((m) => m.default)`

function twinOf(id: string): string | undefined {
  const [folder, file] = id.split('/') as [string, string]
  const prefix = file.match(/^\d+-/)?.[0] ?? ''
  const dir = src(`motion-parity/${folder}`)
  const twin = existsSync(dir) && readdirSync(dir).find((each) => each.startsWith(prefix))
  return twin ? `motion-parity/${folder}/${twin}` : undefined
}

function examplesOf(entry: DemoManifestEntry | undefined): string {
  return (entry?.examples ?? [])
    .map((example) => {
      const folder = example.id.split('/').slice(0, -1).join('/')
      const vdom = `generated/vdom-demos/${example.id}.vue`
      const vapor = `generated/vapor-demos/${example.id}.vue`
      const twin = /^extreme\b/i.test(example.title) ? twinOf(example.id) : undefined
      const parts = (example.files ?? []).map((name) => {
        const path = `${folder ? `${folder}/` : ''}${name}.vue`
        return `{ name: ${JSON.stringify(name)}, vdomSource: ${source(`generated/vdom-demos/${path}`)}${
          example.vaporEligible ? `, vaporSource: ${source(`generated/vapor-demos/${path}`)}` : ''
        } }`
      })
      return `{ ...${JSON.stringify(example)}, vdom: ${load(vdom)}, vdomSource: ${source(vdom)}, ${
        example.vaporEligible ? `vapor: ${load(vapor)}, vaporSource: ${source(vapor)}, ` : ''
      }${twin ? `twin: { component: ${load(twin)}, source: ${source(twin)} }, ` : ''}parts: [${parts.join(', ')}] }`
    })
    .join(',\n')
}

/** Each component's built file, once the browser's build has written it: its page asks for it early. */
export const componentFiles = new Map<string, string>()

export function componentDataModules(): Plugin {
  return {
    name: 'docs:component-data',
    resolveId: (id) => (id === LIST || id.startsWith(ONE) ? `\0${id}` : undefined),
    load(id) {
      if (id !== `\0${LIST}` && !id.startsWith(`\0${ONE}`)) return
      for (const file of generated) this.addWatchFile(file)
      const [meta, motion, manifest] = read()
      if (id === `\0${LIST}`) {
        const names = Object.keys(meta)
        return `export const names = ${JSON.stringify(names)}
export const loaders = {${names.map((name) => `${name}: () => import('${ONE}${name}')`).join(',')}}`
      }
      const name = id.slice(ONE.length + 1)
      const shown = [name, ...(PIECES[name] ?? []), ...(RELATED[name] ?? [])]
      const plain = {
        meta: Object.fromEntries(shown.map((each) => [each, meta[each]])),
        motion: motion[name],
        a11y: a11yContent[name],
        paired: pairedComposables[name] ?? [],
      }
      return `export default { ...${JSON.stringify(plain)}, examples: [${examplesOf(manifest[name])}] }`
    },
    generateBundle(_options, bundle) {
      if (this.environment.config.consumer !== 'client') return
      for (const chunk of Object.values(bundle))
        if (chunk.type === 'chunk' && chunk.facadeModuleId?.startsWith(`\0${ONE}`))
          componentFiles.set(chunk.facadeModuleId.slice(ONE.length + 1), `/${chunk.fileName}`)
    },
  }
}
