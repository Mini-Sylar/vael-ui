import { shallowRef } from 'vue'
import type { ThemeId } from '../../theming/themes'

/** The gallery themes the showcase dashboard can wear, and the one it wears now. */
export const DASH_THEMES: ThemeId[] = [
  'standard',
  'github',
  'material',
  'google',
  'android',
  'ledger',
]
export const dashTheme = shallowRef<ThemeId>('standard')
// Any theme but the one showing, so each pick is a visible change.
export const nextDashTheme = () => {
  const others = DASH_THEMES.filter((id) => id !== dashTheme.value)
  return others[Math.floor(Math.random() * others.length)]!
}
