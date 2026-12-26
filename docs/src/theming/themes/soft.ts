import { defineTheme } from 'vael-ui'

// Light from the top left, shade to the bottom right, both made from the surface so dark follows.
const light = 'oklch(from var(--ui-surface) calc(l + 0.06) c h)'
const shade = 'oklch(from var(--ui-surface) calc(l - 0.09) c h)'
const raised = `6px 6px 12px ${shade}, -6px -6px 12px ${light}`
const pressed = `inset 4px 4px 8px ${shade}, inset -4px -4px 8px ${light}`
// Smaller, for a pill sitting inside a pressed track and for little controls.
const raisedSmall = `2px 2px 4px ${shade}, -2px -2px 4px ${light}`
const pressedSmall = `inset 2px 2px 4px ${shade}, inset -2px -2px 4px ${light}`
const flat = { background: 'var(--ui-surface)', border: 'none' }
// Fields and tracks are pressed into the surface; controls and panels stand out of it.
const well = { ...flat, boxShadow: pressed }
const bump = { ...flat, boxShadow: raisedSmall }

export const soft = defineTheme({
  // Dark enough to read as text on the surface: buttons here are coloured text, not fills.
  primary: '#3d5ce0',
  danger: '#c22e57',
  success: '#126b41',
  warning: '#94490a',
  background: '#e6e9ef',
  surface: '#e6e9ef',
  text: '#3a4256',
  textMuted: '#5e6679',
  border: 'transparent',
  // A shade under the surface, so hovers, tracks and rows still show on one colour.
  muted: '#dde1e8',
  radius: '16px',
  fontFamily: "'Nunito', ui-rounded, system-ui, sans-serif",
  panelShadow: raised,
  dark: { primary: '#8ea4ff', danger: '#ff7f9c', success: '#5fd49a', warning: '#f0a35e' },

  // Actions
  button: {
    root: { ...flat, color: 'var(--ui-text)', boxShadow: raised, active: { boxShadow: pressed } },
    variant: {
      primary: { root: { ...flat, color: 'var(--ui-primary)' } },
      danger: { root: { ...flat, color: 'var(--ui-danger)' } },
      // The chosen item sinks into the surface, like a pressed key.
      ghost: {
        root: {
          boxShadow: 'none',
          pressed: { boxShadow: pressedSmall, color: 'var(--ui-primary)' },
        },
      },
      link: { root: { boxShadow: 'none' } },
      text: { root: { boxShadow: 'none' } },
    },
  },
  buttonGroup: { root: { boxShadow: raised, borderRadius: 'var(--ui-radius)' } },
  toolbar: { root: { ...flat, boxShadow: raised } },
  dock: { root: { ...flat, boxShadow: raised }, item: bump },

  // Fields
  input: { root: well },
  textarea: { root: well },
  otpInput: { cell: well },
  field: { group: well },
  select: { trigger: { ...flat, boxShadow: raised } },
  cascadeSelect: { trigger: { ...flat, boxShadow: raised } },
  treeSelect: { trigger: { ...flat, boxShadow: raised } },
  colorPicker: { swatch: { boxShadow: raisedSmall } },
  fileUpload: { dropzone: well },
  checkbox: {
    box: {
      ...flat,
      boxShadow: pressedSmall,
      checked: { background: 'var(--ui-primary)', boxShadow: raisedSmall },
    },
  },
  radio: { control: { boxShadow: pressedSmall } },
  switch: { track: { boxShadow: pressed }, thumb: { boxShadow: raisedSmall } },
  slider: { track: { boxShadow: pressedSmall }, thumb: bump },
  selectButton: { root: well, indicator: bump },

  // Panels
  card: { root: { ...flat, borderRadius: '28px', boxShadow: raised } },
  dialog: { panel: { ...flat, borderRadius: '28px', boxShadow: raised } },
  message: { root: { ...flat, boxShadow: raised } },
  toaster: { toast: { ...flat, boxShadow: raised } },
  dataTable: { root: { ...flat, boxShadow: raised } },

  // Small things
  tabs: {
    root: { ...well, inlineSize: 'fit-content', borderRadius: 'var(--ui-radius)' },
    indicator: bump,
  },
  tag: { root: bump },
  chip: { root: bump },
  kbd: { root: bump },
  progress: { track: { boxShadow: pressedSmall } },
  stepper: { circle: { boxShadow: raisedSmall } },
  sortable: { item: { ...flat, boxShadow: raised } },
})
