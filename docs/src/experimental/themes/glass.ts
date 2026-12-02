import type { UiTheme } from 'vael-ui'
import { lens } from '../lens'

// Light catches the top edge; in dark it is a fainter line.
const rim = {
  boxShadow: 'inset 0 1px 0 rgb(255 255 255 / .75), inset 0 0 0 1px rgb(255 255 255 / .3)',
  dark: {
    boxShadow: 'inset 0 1px 0 rgb(255 255 255 / .16), inset 0 0 0 1px rgb(255 255 255 / .07)',
  },
}
// A milky pane: frosted everywhere, refracting at its edge where the browser can.
const pane = {
  borderRadius: '28px',
  backdropFilter: 'blur(28px) saturate(180%)',
  boxShadow:
    'inset 0 1px 0 rgb(255 255 255 / .75), inset 0 0 0 1px rgb(255 255 255 / .3), 0 12px 32px rgb(0 0 0 / .1)',
  dark: {
    boxShadow:
      'inset 0 1px 0 rgb(255 255 255 / .16), inset 0 0 0 1px rgb(255 255 255 / .07), 0 12px 32px rgb(0 0 0 / .4)',
  },
  reducedTransparency: {
    backdropFilter: 'none',
    background: 'oklch(from var(--ui-surface) l c h / 1)',
  },
}
// The selected pill in a segmented control or tab strip: nearly solid white, smoked in dark.
const selected = {
  background: 'rgb(255 255 255 / .92)',
  boxShadow: '0 1px 3px rgb(0 0 0 / .12)',
  dark: { background: 'rgb(255 255 255 / .18)' },
}
// A control on a pane: whiter than the pane and lifted by a soft shadow; a smoked pill in dark.
const lifted =
  'inset 0 1px 0 rgb(255 255 255 / .9), 0 1px 3px rgb(0 0 0 / .1), 0 0 0 1px rgb(0 0 0 / .04)'
const field = {
  background: 'rgb(255 255 255 / .9)',
  boxShadow: lifted,
  dark: { ...rim.dark, background: 'rgb(255 255 255 / .07)' },
}

export const glass = {
  primary: '#0a84ff',
  danger: '#ff375f',
  background: '#ececee',
  surface: 'rgb(255 255 255 / .6)',
  text: '#111111',
  textMuted: 'rgb(0 0 0 / .55)',
  border: 'transparent',
  muted: 'rgb(0 0 0 / .05)',
  radius: '999px',
  fontFamily: "-apple-system, 'SF Pro Text', system-ui, sans-serif",
  panelShadow: '0 12px 32px rgb(0 0 0 / .1)',
  dark: {
    background: '#0b0b0f',
    surface: 'rgb(40 40 44 / .55)',
    text: '#f5f5f7',
    textMuted: 'rgb(255 255 255 / .6)',
    muted: 'rgb(255 255 255 / .08)',
  },

  card: { root: { ...pane, use: lens({ frost: 3 }) } },
  dialog: { panel: { ...pane, use: lens({ frost: 3 }) } },
  popover: { panel: { ...pane, borderRadius: '22px' } },
  select: { trigger: field, panel: { ...pane, borderRadius: '22px' } },
  input: { root: field },
  selectButton: { indicator: selected },
  tabs: { indicator: selected },
  switch: { track: { checked: { background: '#34c759' } } },
  checkbox: {
    box: {
      background: 'rgb(255 255 255 / .75)',
      boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .18)',
      dark: {
        background: 'rgb(255 255 255 / .08)',
        boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / .25)',
      },
      checked: { background: 'var(--ui-primary)', boxShadow: 'none' },
    },
  },
  // Buttons are lenses of their own: over the colour behind them they bend it.
  button: {
    root: {
      fontWeight: 600,
      ...rim,
      use: lens({ bezel: 12, strength: 2.6, frost: 1, dispersion: 0.06 }),
    },
    variant: {
      primary: { root: { background: 'rgb(10 132 255 / .85)', color: '#fff' } },
      secondary: {
        root: {
          background: 'rgb(255 255 255 / .7)',
          boxShadow: lifted,
          dark: { background: 'rgb(255 255 255 / .1)', boxShadow: rim.dark.boxShadow },
        },
      },
      // The theme's border is clear, so an outline draws its own thin line.
      outline: {
        root: {
          background: 'transparent',
          boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .14)',
          dark: { boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / .2)' },
        },
      },
      danger: { root: { background: 'rgb(255 55 95 / .85)', color: '#fff' } },
      ghost: { root: { boxShadow: 'none', color: 'var(--ui-primary)', use: false } },
    },
  },
} satisfies UiTheme
