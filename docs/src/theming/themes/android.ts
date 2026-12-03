import type { UiTheme } from 'vael-ui'

// An Android phone (Samsung's One UI guide): big rounded blocks (26dp) on a background that contrasts with them.
const block = { borderRadius: '26px', border: 'none', boxShadow: 'none' }

export const android = {
  primary: '#0381fe',
  danger: '#f2463c',
  success: '#1e9e5a',
  background: '#f2f2f2',
  surface: '#fcfcfc',
  text: '#010101',
  textMuted: '#6b6b6b',
  border: '#e1e1e1',
  muted: '#e9e9e9',
  radius: '18px',
  fontFamily: "system-ui, 'Roboto', 'Segoe UI', sans-serif",
  panelShadow: '0 12px 32px rgb(0 0 0 / 0.14)',
  dark: {
    primary: '#3e91ff',
    background: '#000000',
    surface: '#171717',
    muted: '#2b2b2b',
    text: '#fafafa',
    textMuted: '#a3a3a3',
    border: '#2e2e2e',
  },

  button: { root: { borderRadius: '999px', fontWeight: 600 } },
  card: { root: block },
  dialog: { panel: block },
  popover: { panel: { borderRadius: '22px' } },
  message: { root: block },
  toaster: { toast: { borderRadius: '999px' } },
  switch: { track: { checked: { background: 'var(--ui-primary)' } } },
  slider: { root: { '--ui-slider-track': '0.375rem' } },
  selectButton: { root: { borderRadius: '999px' }, indicator: { borderRadius: '999px' } },
  tabs: { root: { borderRadius: '999px' }, indicator: { borderRadius: '999px' } },
} satisfies UiTheme
