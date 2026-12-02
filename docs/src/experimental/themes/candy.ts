import type { UiTheme } from 'vael-ui'

// Chunky and tactile: thick outlines, and a solid edge underneath that a press sinks into.
const outline = '2.5px solid var(--ui-text)'
const edge = (depth: number) => `0 ${depth}px 0 var(--ui-text)`
const block = { border: outline, boxShadow: edge(4) }

export const candy = {
  primary: '#ff5fa2',
  danger: '#ff6b4a',
  background: '#fff4d6',
  surface: '#ffffff',
  text: '#3b2a4d',
  textMuted: '#7a6688',
  muted: '#ffe1ee',
  border: '#3b2a4d',
  radius: '16px',
  fontFamily: "'Baloo 2', 'Nunito', ui-rounded, system-ui, sans-serif",
  panelShadow: edge(6),

  button: {
    root: {
      ...block,
      fontWeight: 700,
      hover: { translate: '0 -1px', boxShadow: edge(5) },
      active: { translate: '0 4px', boxShadow: edge(0) },
    },
    variant: {
      // A second sweet: sky blue by day, a deep teal by night, so its label still reads.
      secondary: { root: { background: '#c6f1ff', dark: { background: '#1f4f63' } } },
      ghost: { root: { border: 'none', boxShadow: 'none' } },
    },
  },
  card: { root: { border: outline, boxShadow: edge(6), borderRadius: '22px' } },
  dialog: { panel: { border: outline, boxShadow: edge(8), borderRadius: '22px' } },
  popover: { panel: { ...block, borderRadius: '18px' } },
  select: { trigger: block, panel: { ...block, borderRadius: '18px' } },
  input: { root: { ...block, focus: { boxShadow: `${edge(4)}, 0 0 0 4px var(--ui-muted)` } } },
  selectButton: {
    root: block,
    indicator: { background: 'var(--ui-primary)' },
    option: { checked: { color: '#fff' } },
  },
  tabs: {
    root: block,
    indicator: { background: '#ffd84d', dark: { background: '#7a5c00' } },
  },
  switch: { track: { border: outline, checked: { background: 'var(--ui-primary)' } } },
  checkbox: {
    box: { border: outline, borderRadius: '6px', checked: { background: 'var(--ui-primary)' } },
  },
} satisfies UiTheme
