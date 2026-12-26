import { defineTheme } from 'vael-ui'

// Thick ink lines and hard offset shadows, in the text colour so dark mode inverts them.
const line = '3px solid var(--ui-text)'
const hard = '5px 5px 0 var(--ui-text)'
const block = { border: line, borderRadius: 0, boxShadow: hard }
// A box with the line but no shadow: smaller controls and things inside a block.
const boxed = { border: line, borderRadius: 0, boxShadow: 'none' }
// The chosen row or page: solid brand, not a tint.
const chosen = { background: 'var(--ui-primary)', color: 'var(--ui-primary-contrast)' }
const row = { borderRadius: 0, selected: chosen }
const caps = { textTransform: 'uppercase', letterSpacing: '.02em' } as const
// Tags are solid: a seed as text on its own pale tint is unreadable for yellow.
const solid = (v: string) => ({
  root: { background: `var(--ui-${v})`, color: `var(--ui-${v}-contrast)` },
})

export const brutalist = defineTheme({
  primary: '#ff5c00',
  danger: '#e00000',
  success: '#00a83e',
  warning: '#ffc400',
  info: '#0057ff',
  background: '#f4efe6',
  surface: '#ffffff',
  text: '#000000',
  textMuted: '#333333',
  border: '#000000',
  muted: '#ffe8a3',
  radius: '0px',
  fontFamily: "'Archivo Black', 'Arial Black', system-ui, sans-serif",
  panelShadow: hard,
  dark: {
    primary: '#c6ff00',
    background: '#111111',
    surface: '#1b1b1b',
    text: '#ffffff',
    textMuted: '#cccccc',
    border: '#ffffff',
    muted: '#333333',
  },

  // Actions
  button: {
    root: {
      ...block,
      ...caps,
      pressed: chosen,
      hover: { translate: '-2px -2px', boxShadow: '7px 7px 0 var(--ui-text)' },
      active: { translate: '5px 5px', boxShadow: 'none' },
    },
    variant: {
      ghost: { root: { border: 'none', boxShadow: 'none' } },
      link: { root: { border: 'none', boxShadow: 'none' } },
      text: { root: { border: 'none', boxShadow: 'none' } },
    },
  },
  buttonGroup: { root: block },
  toolbar: { root: block },
  dock: { root: block, item: boxed },
  speedDial: { trigger: block, action: block },
  // The current page is its own filled box: no sliding highlight under the boxes.
  pagination: {
    pageButton: { ...boxed, current: chosen },
    indicator: { display: 'none' },
    indicatorLabels: { display: 'none' },
  },

  // Fields
  input: { root: block },
  textarea: { root: block },
  select: { trigger: block, panel: block, option: row },
  cascadeSelect: { trigger: block, panel: block },
  treeSelect: { trigger: block, node: row },
  otpInput: { cell: block },
  colorPicker: { swatch: block, panel: block, area: boxed, preset: boxed },
  editable: { preview: { ...caps } },
  fileUpload: { dropzone: { border: '3px dashed var(--ui-text)', borderRadius: 0 } },
  field: { group: block },
  checkbox: { box: { ...boxed, checked: { background: 'var(--ui-primary)' } } },
  radio: { control: { border: line } },
  switch: { track: boxed, thumb: { borderRadius: 0 } },
  slider: { root: { '--ui-slider-track': '6px' }, track: { borderRadius: 0 }, thumb: boxed },
  selectButton: {
    root: block,
    option: { ...caps, checked: { color: 'var(--ui-primary-contrast)' } },
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
  },

  // Panels
  card: { root: { ...block, boxShadow: '8px 8px 0 var(--ui-text)' } },
  dialog: { panel: { ...block, boxShadow: '8px 8px 0 var(--ui-text)' } },
  bottomSheet: { panel: block },
  popover: { panel: block },
  tooltip: { panel: { ...boxed, background: 'var(--ui-text)', color: 'var(--ui-background)' } },
  menu: { panel: block, item: { borderRadius: 0 } },
  menuList: { item: { borderRadius: 0, current: chosen } },
  commandPalette: { panel: block, item: { borderRadius: 0 } },
  toaster: { toast: block, action: boxed },
  message: { root: block },
  dataTable: { root: block, th: caps },

  // Small things
  tabs: {
    // As wide as its tabs: a track stretched by a grid or a column leaves a dead strip.
    root: { ...block, inlineSize: 'fit-content' },
    item: { selected: { color: 'var(--ui-primary-contrast)' } },
    indicator: { background: 'var(--ui-primary)', borderRadius: 0 },
  },
  tag: {
    root: { ...boxed, borderWidth: '2px', ...caps },
    variant: {
      primary: solid('primary'),
      success: solid('success'),
      warning: solid('warning'),
      danger: solid('danger'),
      info: solid('info'),
    },
  },
  badge: { root: { borderRadius: 0 } },
  chip: { root: { ...boxed, borderWidth: '2px' } },
  kbd: { root: { ...boxed, borderWidth: '2px', boxShadow: '2px 2px 0 var(--ui-text)' } },
  // On the frame, which keeps the avatar's shape: a box on the root sits square around a circle.
  avatar: { frame: { border: line, borderWidth: '2px' } },
  progress: { track: { ...boxed, borderWidth: '2px' }, fill: { borderRadius: 0 } },
  skeleton: { bone: { borderRadius: 0 } },
  stepper: { circle: boxed },
  timeline: { dot: { ...boxed, borderWidth: '2px' } },
  sortable: { item: block },
  tree: { node: row },
  accordionItem: { root: { borderBottom: line } },
  separator: { line: { borderTopWidth: '3px' } },
})
