import { defineTheme } from 'vael-ui'

// Chunky and tactile: thick outlines, and a solid edge underneath that a press sinks into.
const line = '2.5px'
const edge = (depth: number) => `0 ${depth}px 0 var(--ui-text)`
// Width only: the colour stays the component's, so an invalid field still turns red.
const block = { borderWidth: line, boxShadow: edge(4) }
const field = {
  ...block,
  focus: { borderColor: 'var(--ui-primary)', boxShadow: `${edge(4)}, 0 0 0 4px var(--ui-muted)` },
}

export const candy = defineTheme({
  // Pinks and reds deep enough to read as text on cream, not only as fills.
  primary: '#cc2470',
  danger: '#c62d1f',
  success: '#167a4f',
  warning: '#965200',
  info: '#1a66c2',
  background: '#fff4d6',
  surface: '#ffffff',
  text: '#3b2a4d',
  textMuted: '#6e5a7d',
  muted: '#ffe1ee',
  border: '#3b2a4d',
  radius: '16px',
  fontFamily: "'Baloo 2', 'Nunito', ui-rounded, system-ui, sans-serif",
  // Every popup gets the outline and the edge from the shadow alone: menus, toasts, tooltips.
  panelShadow: `0 0 0 ${line} var(--ui-text), 0 6px 0 ${line} var(--ui-text)`,
  // At night: a plum sky, and the sweets turn bright again.
  dark: {
    primary: '#ff7eb6',
    danger: '#ff8a70',
    success: '#5fd6a0',
    warning: '#ffc14d',
    info: '#7cc4ff',
    background: '#1d1429',
    surface: '#2a1d3a',
    muted: '#4a2a4f',
    text: '#fbeaf5',
    textMuted: '#c9b3d8',
    border: '#fbeaf5',
  },

  button: {
    root: {
      ...block,
      fontWeight: 700,
      hover: { translate: '0 -1px', boxShadow: edge(5) },
      active: { translate: '0 4px', boxShadow: edge(0) },
      pressed: { background: 'var(--ui-primary)', color: 'var(--ui-primary-contrast)' },
    },
    variant: {
      // A second sweet: sky blue by day, a deep teal by night, so its label still reads.
      secondary: { root: { background: '#c6f1ff', dark: { background: '#1f4f63' } } },
      ghost: { root: { borderWidth: 0, boxShadow: 'none' } },
      link: { root: { borderWidth: 0, boxShadow: 'none' } },
      text: { root: { borderWidth: 0, boxShadow: 'none' } },
    },
  },
  card: { root: { borderWidth: line, boxShadow: edge(6), borderRadius: '22px' } },
  dialog: { panel: { borderRadius: '22px' } },
  message: { root: block },
  dataTable: { root: block },
  dock: { root: block },

  input: { root: field },
  textarea: { root: field },
  select: { trigger: field },
  cascadeSelect: { trigger: field },
  treeSelect: { trigger: field },
  otpInput: { cell: block },
  // A prefix and suffix are part of the same block: only their outer edge draws a line.
  field: {
    prepend: { borderBlockWidth: line, borderInlineStartWidth: line, boxShadow: edge(4) },
    append: { borderBlockWidth: line, borderInlineEndWidth: line, boxShadow: edge(4) },
  },

  selectButton: {
    root: block,
    indicator: { background: 'var(--ui-primary)' },
    option: { checked: { color: 'var(--ui-primary-contrast)' } },
  },
  tabs: {
    // Tabs draw no border of their own, so the style is set here too.
    root: {
      ...block,
      inlineSize: 'fit-content',
      borderStyle: 'solid',
      borderColor: 'var(--ui-border)',
      borderRadius: 'var(--ui-radius)',
      padding: '3px',
    },
    indicator: { background: '#ffd84d', dark: { background: '#7a5c00' } },
  },
  switch: { track: { borderWidth: line, checked: { background: 'var(--ui-primary)' } } },
  checkbox: {
    box: { borderWidth: line, borderRadius: '6px', checked: { background: 'var(--ui-primary)' } },
  },
  radio: { control: { borderWidth: line } },
  slider: { thumb: { borderWidth: line } },
})
