import type { UiTheme } from 'vael-ui'
// Google Sans Flex, self-hosted (OFL); the weight axis only.
import '@fontsource-variable/google-sans-flex'

// Google's AI-era look: one calm blue for the app, white space, pills, and the brand's
// four colours kept for light and gradients, not for controls.
const pill = { borderRadius: '999px' }
// Measured off Google's own search bar: a 1px rim, a shadow that falls about 12px below.
const raised =
  '0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.08), 0 4px 12px -2px rgb(0 0 0 / 0.1)'
const raisedDark =
  'inset 0 1px 0 rgb(255 255 255 / 0.08), 0 0 0 1px rgb(255 255 255 / 0.06), 0 4px 12px -2px rgb(0 0 0 / 0.5)'
// Blue, green, yellow, red, left to right, glowing from under the bottom edge.
const underlight = [
  '-10px 4px 6px -5px rgb(58 144 253 / 0.5)',
  '-3px 4px 6px -5px rgb(12 187 94 / 0.4)',
  '3px 4px 6px -5px rgb(254 199 1 / 0.45)',
  '10px 4px 6px -5px rgb(252 65 63 / 0.45)',
].join(', ')

export const google = {
  primary: '#0b57d0',
  danger: '#b3261e',
  success: '#146c2e',
  background: '#ffffff',
  surface: '#f0f4f9',
  text: '#1f1f1f',
  textMuted: '#444746',
  border: '#c4c7c5',
  muted: '#e9eef6',
  radius: '24px',
  fontFamily: "'Google Sans Flex Variable', 'Google Sans', system-ui, sans-serif",
  panelShadow: '0 4px 8px 3px rgb(0 0 0 / 0.08), 0 1px 3px rgb(0 0 0 / 0.16)',
  dark: {
    primary: '#a8c7fa',
    danger: '#f2b8b5',
    success: '#6dd58c',
    background: '#131314',
    surface: '#1e1f20',
    text: '#e3e3e3',
    textMuted: '#c4c7c5',
    border: '#444746',
    muted: '#282a2c',
  },

  button: {
    root: { ...pill, fontWeight: 500 },
    variant: {
      // The AI button: a raised white pill, with the brand's light under its edge.
      secondary: {
        root: {
          background: 'var(--ui-background)',
          boxShadow: `${raised}, ${underlight}`,
          hover: { background: 'var(--ui-surface)' },
          dark: {
            background: 'var(--ui-surface)',
            boxShadow: `${raisedDark}, ${underlight}`,
            hover: { background: 'var(--ui-muted)' },
          },
        },
      },
      outline: { root: { boxShadow: raised, dark: { boxShadow: raisedDark } } },
    },
  },
  // The search bar: raised off the page, a hairline above and a soft shadow below.
  input: {
    root: pill,
    variant: {
      outline: {
        root: {
          background: 'var(--ui-background)',
          borderColor: 'transparent',
          boxShadow: raised,
          dark: { background: 'var(--ui-surface)', boxShadow: raisedDark },
        },
      },
    },
  },
  card: { root: { border: 'none', boxShadow: 'none' } },
  menu: { panel: { borderRadius: '16px' } },
  popover: { panel: { borderRadius: '16px' } },
  tooltip: { content: { borderRadius: '8px' } },
  selectButton: { root: pill, indicator: pill },
  tabs: { root: pill, indicator: pill },
  switch: { track: { checked: { background: 'var(--ui-primary)' } } },
} satisfies UiTheme
