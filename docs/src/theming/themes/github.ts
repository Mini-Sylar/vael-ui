import type { UiTheme } from 'vael-ui'

// A code host: flat panels on a grey page, 1px borders, 6px corners, a green call to action.
const hairline = '1px solid var(--ui-border)'
// The sunken fill of a field, and the lift of a button, as the host draws them.
const field = {
  background: '#ffffff',
  boxShadow: 'inset 0 1px 0 rgb(208 215 222 / .2)',
  focus: { borderColor: 'var(--ui-primary)', boxShadow: 'inset 0 0 0 1px var(--ui-primary)' },
  dark: { background: '#0d1117', boxShadow: 'none' },
}
// Primer's transparent control: a grey tint on hover, a firmer one when chosen, per scheme.
const invisible = {
  background: 'transparent',
  boxShadow: 'none',
  hover: { background: 'var(--gh-control-hover)' },
  pressed: { background: '#818b9826' },
  dark: { background: 'transparent', pressed: { background: '#656c763d' } },
}
// An outlined label: coloured text and edge, no fill.
const label = (colour: string) => ({ root: { color: colour, borderColor: colour } })

export const github = {
  primary: '#0969da',
  danger: '#d1242f',
  success: '#1a7f37',
  warning: '#9a6700',
  info: '#0969da',
  background: '#f6f8fa',
  surface: '#ffffff',
  text: '#1f2328',
  textMuted: '#59636e',
  muted: '#eff2f5',
  border: '#d1d9e0',
  radius: '6px',
  fontSize: '14px',
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
  panelShadow:
    '0 8px 16px -4px #25292e14, 0 4px 32px -4px #25292e14, 0 24px 48px -12px #25292e14, 0 48px 96px -24px #25292e14',
  // Primer's other colours. The neutrals are built from --ui-* colours, so dark mode turns them too.
  vars: {
    '--gh-well': 'var(--ui-background)',
    '--gh-border-muted': 'color-mix(in oklab, var(--ui-border) 70%, transparent)',
    '--gh-star': '#eac54f',
    '--gh-sponsor': '#bf3989',
    '--gh-open': '#1a7f37',
    '--gh-done': '#8250df',
    '--gh-emphasis': '#1f883d',
    '--gh-neutral-muted': 'color-mix(in oklab, var(--ui-text-muted) 12%, transparent)',
    '--gh-control-hover': 'color-mix(in oklab, var(--ui-text-muted) 10%, transparent)',
  },
  dark: {
    vars: {
      '--gh-well': '#151b23',
      '--gh-star': '#e3b341',
      '--gh-sponsor': '#db61a2',
      '--gh-open': '#3fb950',
      '--gh-done': '#ab7df8',
      '--gh-emphasis': '#238636',
      '--gh-neutral-muted': '#656c7633',
      '--gh-control-hover': '#656c7633',
    },
    primary: '#4493f8',
    danger: '#f85149',
    success: '#3fb950',
    warning: '#d29922',
    info: '#4493f8',
    // The page sits a step below the panels, as on the feed.
    background: '#010409',
    surface: '#0d1117',
    text: '#f0f6fc',
    textMuted: '#9198a1',
    muted: '#262c36',
    border: '#3d444d',
    panelShadow:
      '0 0 0 1px #3d444d, 0 8px 16px -4px #01040966, 0 4px 32px -4px #01040966, 0 24px 48px -12px #01040966, 0 48px 96px -24px #01040966',
  },

  button: {
    root: {
      background: '#f6f8fa',
      borderColor: 'var(--ui-border)',
      boxShadow: '0 1px 0 rgb(31 35 40 / .04)',
      fontWeight: 500,
      hover: { background: 'var(--ui-muted)' },
      dark: { background: '#212830', boxShadow: 'none' },
    },
    variant: {
      // The one green button on a page.
      primary: {
        root: {
          background: '#1f883d',
          color: '#ffffff',
          borderColor: 'rgb(31 35 40 / .15)',
          hover: { background: '#1c8139' },
          dark: { background: '#238636', borderColor: 'rgb(255 255 255 / .15)' },
        },
      },
      ghost: { root: { ...invisible, borderColor: 'transparent' } },
      // The header's controls: an edge on the bar, no fill.
      outline: { root: invisible },
      danger: {
        root: {
          color: 'var(--ui-danger)',
          hover: { background: '#a40e26', color: '#ffffff' },
          dark: { hover: { background: '#b62324' } },
        },
      },
    },
  },
  card: { root: { boxShadow: 'none' }, title: { fontWeight: 600 }, body: { padding: '1rem' } },
  // The changelog line: small grey dots on a 2px rail, the newest in blue.
  timeline: {
    dot: {
      inlineSize: '8px',
      blockSize: '8px',
      border: 0,
      background: 'var(--ui-border)',
      boxShadow: 'none',
      current: { background: 'var(--ui-primary)' },
    },
    item: { columnGap: '0.5rem' },
    content: { paddingBlockEnd: '1rem' },
  },
  input: { root: field },
  textarea: { root: field },
  select: { trigger: field },
  selectButton: {
    root: { background: '#f6f8fa', border: hairline, dark: { background: '#151b23' } },
    indicator: {
      background: '#ffffff',
      boxShadow: '0 0 0 1px var(--ui-border)',
      dark: { background: '#2d333b' },
    },
    option: { fontWeight: 500 },
  },
  // Underlined tabs: a hairline under the row, a coloured bar under the chosen one.
  tabs: {
    root: { background: 'transparent', borderBottom: hairline, borderRadius: 0, padding: 0 },
    item: {
      borderRadius: 0,
      selected: {
        fontWeight: 600,
        boxShadow: 'inset 0 -2px 0 #fd8c73',
      },
    },
    indicator: { background: 'transparent' },
  },
  // Labels are pills with an edge, not a fill.
  tag: {
    root: {
      borderRadius: '2em',
      background: 'transparent',
      border: hairline,
      color: 'var(--ui-text-muted)',
      fontWeight: 500,
    },
    variant: {
      primary: label('var(--ui-primary)'),
      success: label('var(--ui-success)'),
      warning: label('var(--ui-warning)'),
      danger: label('var(--ui-danger)'),
      info: label('var(--ui-info)'),
    },
  },
  checkbox: { box: { borderRadius: '3px' } },
  dialog: { panel: { borderRadius: '12px' } },
} satisfies UiTheme
