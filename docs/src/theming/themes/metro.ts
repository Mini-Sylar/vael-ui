import type { UiTheme } from 'vael-ui'

const frame = { border: '2px solid var(--ui-text)', borderRadius: 0, boxShadow: 'none' }

export const metro = {
  primary: '#0078d7',
  danger: '#e81123',
  background: '#ffffff',
  text: '#000000',
  textMuted: '#555555',
  surface: '#ffffff',
  muted: '#cccccc',
  border: '#000000',
  radius: '0px',
  fontFamily: "'Segoe UI', 'Segoe UI Light', system-ui, sans-serif",
  panelShadow: 'none',

  button: {
    root: {
      borderRadius: 0,
      fontWeight: 400,
      // Pressed, a tile turns to its negative.
      active: { background: 'var(--ui-text)', color: 'var(--ui-surface)' },
    },
  },
  card: { root: frame },
  dialog: { panel: frame },
  popover: { panel: frame },
  select: { trigger: frame, panel: frame },
  input: { root: frame },
  selectButton: {
    root: frame,
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
    option: { checked: { color: '#fff' } },
  },
  tabs: {
    root: { background: 'transparent' },
    item: { fontSize: '1.2rem', fontWeight: 300, selected: { color: 'var(--ui-primary)' } },
    indicator: { background: 'transparent' },
  },
} satisfies UiTheme
