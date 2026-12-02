import type { UiTheme } from 'vael-ui'

const glow = '0 0 12px rgb(57 255 106 / .45)'
const square = { borderRadius: 0 }

export const terminal = {
  // Drawn for the dark only: it stays green on black in light mode too.
  colorScheme: 'dark',
  primary: '#39ff6a',
  danger: '#ff3b3b',
  success: '#39ff6a',
  warning: '#ffb000',
  info: '#2fd7ff',
  background: '#0a0f0a',
  surface: '#0d140d',
  text: '#39ff6a',
  textMuted: '#1f9a40',
  border: '#1f9a40',
  muted: '#0f1f12',
  mutedHover: '#16361d',
  radius: '0px',
  fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  // Every panel is framed by a phosphor line and glows faintly.
  panelShadow: '0 0 0 1px var(--ui-border), 0 0 30px rgb(57 255 106 / .08)',

  button: {
    root: {
      border: '1px solid var(--ui-border)',
      textTransform: 'lowercase',
      background: 'var(--ui-surface)',
      hover: {
        background: 'var(--ui-primary)',
        color: 'var(--ui-primary-contrast)',
        boxShadow: glow,
      },
      // The root's own fill would hide a toggled-on segment, so it says it again.
      pressed: { background: 'var(--ui-primary)', color: 'var(--ui-primary-contrast)' },
    },
    variant: {
      primary: {
        root: {
          background: 'var(--ui-primary)',
          color: 'var(--ui-primary-contrast)',
          boxShadow: glow,
        },
      },
      ghost: { root: { border: 'none', background: 'transparent' } },
      danger: {
        root: {
          color: 'var(--ui-danger)',
          borderColor: 'var(--ui-danger)',
          hover: { background: 'var(--ui-danger)', color: 'var(--ui-danger-contrast)' },
        },
      },
    },
  },
  input: { root: { background: '#000', focus: { boxShadow: glow } } },
  textarea: { root: { background: '#000', focus: { boxShadow: glow } } },
  selectButton: {
    indicator: { background: 'var(--ui-primary)' },
    option: { checked: { color: 'var(--ui-primary-contrast)' } },
  },
  tabs: {
    root: { border: '1px solid var(--ui-border)' },
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
    item: { selected: { color: 'var(--ui-primary-contrast)' } },
  },
  // Pills keep their own round ends at any radius; a terminal has none.
  badge: { root: square },
  chip: { root: square },
  dock: { root: square, itemBadge: square },
  speedDial: { trigger: square },
  bottomSheet: { panel: square },
  progress: { track: square, fill: square },
  slider: { track: square, thumb: square },
  switch: { track: square, thumb: square },
} satisfies UiTheme
