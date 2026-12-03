import { android } from './android'
import { brutalist } from './brutalist'
import { candy } from './candy'
import { github } from './github'
import { google } from './google'
import { ledger } from './ledger'
import { material } from './material'
import { metro } from './metro'
import { skeuomorphic } from './skeuomorphic'
import { soft } from './soft'
import { standard } from './standard'

export const THEMES = {
  standard,
  github,
  ledger,
  candy,
  material,
  google,
  soft,
  brutalist,
  metro,
  skeuomorphic,
  android,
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
