import type { UiTheme } from 'vael-ui'

// Thick ink lines and hard offset shadows, in the text colour so dark mode inverts them.
const line = '3px solid var(--ui-text)'
const hard = '5px 5px 0 var(--ui-text)'
const block = { border: line, borderRadius: 0, boxShadow: hard }

export const brutalist = {
  primary: '#ff5c00',
  danger: '#ff2b2b',
  background: '#f4efe6',
  surface: '#ffffff',
  text: '#000000',
  textMuted: '#333333',
  border: '#000000',
  muted: '#ffe8a3',
  radius: '0px',
  fontFamily: "'Archivo Black', 'Arial Black', system-ui, sans-serif",
  dark: {
    primary: '#c6ff00',
    background: '#111111',
    surface: '#1b1b1b',
    text: '#ffffff',
    textMuted: '#cccccc',
    border: '#ffffff',
    muted: '#333333',
  },

  button: {
    root: {
      ...block,
      textTransform: 'uppercase',
      hover: { translate: '-2px -2px', boxShadow: '7px 7px 0 var(--ui-text)' },
      active: { translate: '5px 5px', boxShadow: 'none' },
    },
    variant: { ghost: { root: { border: 'none', boxShadow: 'none' } } },
  },
  card: { root: { ...block, boxShadow: '8px 8px 0 var(--ui-text)' } },
  dialog: { panel: { ...block, boxShadow: '8px 8px 0 var(--ui-text)' } },
  popover: { panel: block },
  select: { trigger: block, panel: block },
  input: { root: block },
  selectButton: {
    root: block,
    option: { textTransform: 'uppercase', checked: { color: 'var(--ui-primary-contrast)' } },
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
  },
  tabs: {
    root: block,
    item: { textTransform: 'uppercase', selected: { color: 'var(--ui-primary-contrast)' } },
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
  },
} satisfies UiTheme
