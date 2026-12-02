import type { UiTheme } from 'vael-ui'

const glow = '0 0 12px rgb(57 255 106 / .45)'
const line = { border: '1px solid var(--ui-border)', borderRadius: 0 }

export const terminal = {
  // Drawn for the dark only: it stays green on black in light mode too.
  colorScheme: 'dark',
  primary: '#39ff6a',
  danger: '#ff3b3b',
  background: '#0a0f0a',
  surface: '#0d140d',
  text: '#39ff6a',
  textMuted: '#1f9a40',
  border: '#1f9a40',
  muted: '#0f1f12',
  radius: '0px',
  fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  panelShadow: '0 0 30px rgb(57 255 106 / .08)',

  button: {
    root: {
      ...line,
      textTransform: 'lowercase',
      background: 'transparent',
      hover: {
        background: 'var(--ui-primary)',
        color: 'var(--ui-primary-contrast)',
        boxShadow: glow,
      },
    },
    variant: {
      primary: {
        root: {
          background: 'var(--ui-primary)',
          color: 'var(--ui-primary-contrast)',
          boxShadow: glow,
        },
      },
      ghost: { root: { border: 'none' } },
      danger: { root: { color: 'var(--ui-danger)', borderColor: 'var(--ui-danger)' } },
    },
  },
  card: { root: line },
  dialog: { panel: line },
  select: { trigger: line, panel: line },
  input: { root: { ...line, background: '#000', focus: { boxShadow: glow } } },
  selectButton: {
    root: line,
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
    option: { checked: { color: 'var(--ui-primary-contrast)' } },
  },
  tabs: {
    root: line,
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
    item: { selected: { color: 'var(--ui-primary-contrast)' } },
  },
} satisfies UiTheme
