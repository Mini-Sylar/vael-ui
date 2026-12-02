import type { UiTheme } from 'vael-ui'
import { ripple } from '../ripple'

export const material = {
  primary: '#6750a4',
  danger: '#b3261e',
  background: '#fef7ff',
  surface: '#f3edf7',
  text: '#1d1b20',
  textMuted: '#49454f',
  border: '#79747e',
  muted: '#e8def8',
  radius: '20px',
  fontFamily: 'Roboto, system-ui, sans-serif',
  panelShadow: '0 1px 2px rgb(0 0 0 / .3), 0 1px 3px 1px rgb(0 0 0 / .15)',
  // Material's own dark palette: its tones are chosen, not flipped.
  dark: {
    primary: '#d0bcff',
    danger: '#f2b8b5',
    background: '#141218',
    surface: '#211f26',
    text: '#e6e0e9',
    textMuted: '#cac4d0',
    border: '#938f99',
    muted: '#4a4458',
  },

  button: {
    root: { borderRadius: '999px', overflow: 'hidden', use: ripple() },
    variant: {
      secondary: { root: { background: 'var(--ui-muted)', color: 'var(--ui-primary)' } },
      ghost: { root: { color: 'var(--ui-primary)' } },
    },
  },
  // An underlined field: no box, a line that thickens into the brand colour on focus.
  input: {
    root: {
      background: 'transparent',
      borderWidth: '0 0 1px',
      borderRadius: '4px 4px 0 0',
      focus: { borderColor: 'var(--ui-primary)', boxShadow: 'inset 0 -2px 0 var(--ui-primary)' },
    },
  },
  // A prefix or suffix joins the underlined field as a filled cell with a line under it.
  field: {
    prepend: { borderWidth: '0 0 1px', borderStartStartRadius: '4px', borderEndStartRadius: 0 },
    append: { borderWidth: '0 0 1px', borderStartEndRadius: '4px', borderEndEndRadius: 0 },
  },
  // A segmented button: outlined, the chosen segment filled with the secondary container.
  selectButton: {
    root: { background: 'transparent', border: '1px solid var(--ui-border)' },
    indicator: { background: 'var(--ui-muted)' },
  },
  tabs: { root: { background: 'transparent' }, indicator: { background: 'var(--ui-muted)' } },
  switch: { track: { checked: { background: 'var(--ui-primary)' } } },
} satisfies UiTheme
