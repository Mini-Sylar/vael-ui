import { brutalist } from './brutalist'
import { candy } from './candy'
import { github } from './github'
import { ledger } from './ledger'
import { material } from './material'
import { metro } from './metro'
import { skeuomorphic } from './skeuomorphic'
import { soft } from './soft'
import { standard } from './standard'

export const THEMES = {
  standard,
  ledger,
  candy,
  material,
  soft,
  brutalist,
  github,
  metro,
  skeuomorphic,
}
export type ThemeId = keyof typeof THEMES
export const THEME_IDS = Object.keys(THEMES) as ThemeId[]

// Each theme's source, to show next to it.
const sources = import.meta.glob<string>('./*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export const sourceOf = (id: ThemeId) => sources[`./${id}.ts`] ?? ''
