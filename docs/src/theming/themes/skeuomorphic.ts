import type { UiTheme } from 'vael-ui'

// Light from above: a bright edge on top, a soft shadow below, and gloss between.
const raised = {
  boxShadow: 'inset 0 1px 0 rgb(255 255 255 / .7), 0 1px 2px rgb(0 0 0 / .35)',
  dark: { boxShadow: 'inset 0 1px 0 rgb(255 255 255 / .14), 0 1px 2px rgb(0 0 0 / .6)' },
}
// Engraved type: a highlight under it on light stock, a shadow over it on dark.
const engraved = {
  textShadow: '0 1px 0 rgb(255 255 255 / .5)',
  dark: { textShadow: '0 -1px 0 rgb(0 0 0 / .55)' },
}
// The gloss is made from the tokens, so dark mode turns it with them.
const gloss = 'linear-gradient(color-mix(in oklch, var(--ui-muted), white 45%), var(--ui-muted))'

export const skeuomorphic = {
  primary: '#2f6fd6',
  danger: '#c0392b',
  background: '#cdbf9c',
  surface: '#f4efe3',
  text: '#2b2b2b',
  textMuted: '#6b6558',
  muted: '#e3dccb',
  border: '#a39a86',
  radius: '9px',
  fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  panelShadow:
    'inset 0 1px 0 rgb(255 255 255 / .8), 0 6px 14px rgb(40 30 10 / .25), 0 1px 2px rgb(0 0 0 / .4)',
  // Dark leather under the panels, not a flipped linen: the hue is a choice.
  dark: {
    background: '#2a241c',
    panelShadow:
      'inset 0 1px 0 rgb(255 255 255 / .08), 0 6px 14px rgb(0 0 0 / .45), 0 1px 2px rgb(0 0 0 / .6)',
  },

  card: { root: { boxShadow: 'var(--ui-panel-shadow)' } },
  button: {
    root: {
      background: gloss,
      boxShadow: raised.boxShadow,
      textShadow: engraved.textShadow,
      dark: { ...raised.dark, ...engraved.dark },
    },
    variant: {
      primary: {
        root: {
          background: 'linear-gradient(#5b97ef, #2f6fd6 50%, #2260c4 51%, #2a6bd0)',
          textShadow: '0 -1px 0 rgb(0 0 0 / .35)',
          // Coloured gel reads the same on light and dark stock.
          dark: {},
        },
      },
      danger: {
        root: {
          background: 'linear-gradient(#e0665a, #c0392b 50%, #a93226 51%, #b8392d)',
          textShadow: '0 -1px 0 rgb(0 0 0 / .35)',
          // Coloured gel reads the same on light and dark stock.
          dark: {},
        },
      },
      ghost: {
        root: {
          background: 'transparent',
          boxShadow: 'none',
          textShadow: 'none',
          // The chosen item is a key held down: darker, with a shadow inside the top edge.
          pressed: { background: 'var(--ui-muted)', boxShadow: 'inset 0 1px 3px rgb(0 0 0 / .3)' },
        },
      },
    },
  },
  input: { root: { boxShadow: 'inset 0 2px 3px rgb(0 0 0 / .22)' } },
  select: {
    trigger: {
      background: gloss,
      ...raised,
      ...engraved,
      dark: { ...raised.dark, ...engraved.dark },
    },
  },
  selectButton: { indicator: { background: gloss, ...raised } },
  tabs: { indicator: { background: gloss, ...raised } },
} satisfies UiTheme
