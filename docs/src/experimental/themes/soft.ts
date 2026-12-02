import type { UiTheme } from 'vael-ui'

// Light from the top left, shade to the bottom right, both made from the surface so dark follows.
const light = 'oklch(from var(--ui-surface) calc(l + 0.06) c h)'
const shade = 'oklch(from var(--ui-surface) calc(l - 0.09) c h)'
const raised = `6px 6px 12px ${shade}, -6px -6px 12px ${light}`
const pressed = `inset 4px 4px 8px ${shade}, inset -4px -4px 8px ${light}`
// Smaller, for a pill sitting inside a pressed track and for a checkbox.
const raisedSmall = `2px 2px 4px ${shade}, -2px -2px 4px ${light}`
const pressedSmall = `inset 2px 2px 4px ${shade}, inset -2px -2px 4px ${light}`
const flat = { background: 'var(--ui-surface)', border: 'none' }

export const soft = {
  primary: '#5b7cfa',
  danger: '#f0567a',
  background: '#e6e9ef',
  surface: '#e6e9ef',
  text: '#3a4256',
  textMuted: '#6b7386',
  border: 'transparent',
  muted: '#e6e9ef',
  radius: '16px',
  fontFamily: "'Nunito', ui-rounded, system-ui, sans-serif",
  panelShadow: raised,

  card: { root: { ...flat, borderRadius: '28px', boxShadow: raised } },
  dialog: { panel: { ...flat, borderRadius: '28px', boxShadow: raised } },
  button: {
    root: { ...flat, color: 'var(--ui-text)', boxShadow: raised, active: { boxShadow: pressed } },
    variant: {
      primary: { root: { ...flat, color: 'var(--ui-primary)' } },
      danger: { root: { ...flat, color: 'var(--ui-danger)' } },
    },
  },
  input: { root: { ...flat, boxShadow: pressed } },
  select: { trigger: { ...flat, boxShadow: raised } },
  selectButton: {
    root: { ...flat, boxShadow: pressed },
    indicator: { ...flat, boxShadow: raisedSmall },
  },
  tabs: {
    root: { ...flat, borderRadius: 'var(--ui-radius)', boxShadow: pressed },
    indicator: { ...flat, boxShadow: raisedSmall },
  },
  checkbox: {
    box: {
      ...flat,
      boxShadow: pressedSmall,
      checked: { background: 'var(--ui-primary)', boxShadow: raisedSmall },
    },
  },
  switch: { track: { boxShadow: pressed } },
} satisfies UiTheme
