import type { UiTheme } from 'vael-ui'

// The small themes the Theming chapters show, each live beside its own source.
const modules = import.meta.glob<UiTheme>('./examples/*.ts', { import: 'default', eager: true })
const sources = import.meta.glob<string>('./examples/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export const exampleTheme = (name: string) => modules[`./examples/${name}.ts`]!
// Shown as you'd write it in your app: no type import, and a name instead of the default export.
export const exampleSource = (name: string) =>
  (sources[`./examples/${name}.ts`] ?? '')
    .replace(/^import type .*\n+/, '')
    .replace("'../ripple'", "'./ripple'")
    .replace('export default', 'const theme =')
    .trim()
