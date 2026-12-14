import { defineTheme } from 'vael-ui'
import type { PartStyle } from 'vael-ui'

// A late-90s desktop: grey bevels, sunken wells, navy selection, a gradient title bar.
// Values from the Windows 98 palette (as published by 98.css): face #c0c0c0, light #dfdfdf,
// highlight #fff, shadow #808080, frame #0a0a0a, selection #000080.
const hi = 'var(--bevel-hi)'
const lo = 'var(--bevel-lo)'
const face = 'var(--bevel-face)'
const frame = 'var(--bevel-frame)'
const raised = `inset -1px -1px ${frame}, inset 1px 1px ${hi}, inset -2px -2px ${lo}, inset 2px 2px ${face}`
const sunken = `inset -1px -1px ${hi}, inset 1px 1px ${frame}, inset -2px -2px ${face}, inset 2px 2px ${lo}`
// A well: a field, a list, a track. Sunken, square, on the field colour.
const well = {
  borderWidth: 0,
  borderRadius: 0,
  background: 'var(--bevel-field)',
  boxShadow: sunken,
  hover: { boxShadow: sunken },
  focus: { boxShadow: sunken, outline: 'none' },
  invalid: { boxShadow: `${sunken}, 0 0 0 1px var(--ui-danger)` },
  disabled: { background: 'var(--ui-surface)', color: lo },
} satisfies PartStyle
// Raised: a button, a thumb, a header cell. Pressing sinks it.
const bump = {
  borderWidth: 0,
  borderRadius: 0,
  background: 'var(--ui-surface)',
  boxShadow: raised,
  hover: { background: 'var(--ui-surface)', boxShadow: raised },
  active: { boxShadow: sunken },
} satisfies PartStyle
// A window: the outer frame of a dialog, menu, popover or panel.
const window = {
  borderWidth: 0,
  borderRadius: 0,
  background: 'var(--ui-surface)',
  boxShadow: `${raised}, 2px 2px 0 rgb(0 0 0 / 0.25)`,
} satisfies PartStyle
// Keyboard focus: a dotted rectangle inside the control.
const dotted = {
  '::after': {
    position: 'absolute',
    inset: '4px',
    border: `1px dotted ${frame}`,
    pointerEvents: 'none',
  },
} satisfies PartStyle
// Disabled text is embossed: grey, with a white shadow under it.
const embossed = { color: lo, textShadow: `1px 1px 0 ${hi}` }
// The selection bar: navy, white text.
const chosen = { background: 'var(--sel-bg)', color: 'var(--sel-text)' }
const titleBar = {
  background: 'linear-gradient(90deg, var(--title-from), var(--title-to))',
  color: '#ffffff',
  fontWeight: 700,
  padding: '3px 4px 3px 6px',
  margin: '3px 3px 0',
}

export const classic = defineTheme({
  primary: '#000080',
  danger: '#a80000',
  success: '#008000',
  warning: '#806000',
  info: '#0000a8',
  radius: '0px',
  fontSize: '13px',
  background: '#008080',
  surface: '#c0c0c0',
  muted: '#c0c0c0',
  text: '#000000',
  textMuted: '#404040',
  border: '#808080',
  fontFamily: "Tahoma, 'MS Sans Serif', 'Microsoft Sans Serif', Geneva, Verdana, sans-serif",
  panelShadow: 'none',
  vars: {
    '--bevel-hi': '#ffffff',
    '--bevel-face': '#dfdfdf',
    '--bevel-lo': '#808080',
    '--bevel-frame': '#0a0a0a',
    '--bevel-field': '#ffffff',
    '--sel-bg': '#000080',
    '--sel-text': '#ffffff',
    '--title-from': '#000080',
    '--title-to': '#1084d0',
    // A selected tree row highlights its label only, as Explorer did.
    '--ui-tree-selected-bg': 'transparent',
  },
  // Night: the same desktop in charcoal. The bevels come from the surface, so they stay bevels.
  dark: {
    primary: '#6f8cff',
    danger: '#ff7a70',
    background: '#0c2f2f',
    surface: '#3a3a3e',
    muted: '#3a3a3e',
    text: '#f0f0f0',
    textMuted: '#bdbdbd',
    border: '#6a6a70',
    vars: {
      '--bevel-hi': 'oklch(from var(--ui-surface) calc(l + 0.22) c h)',
      '--bevel-face': 'oklch(from var(--ui-surface) calc(l + 0.1) c h)',
      '--bevel-lo': 'oklch(from var(--ui-surface) calc(l - 0.12) c h)',
      '--bevel-frame': '#050505',
      '--bevel-field': '#1e1e22',
      '--sel-bg': '#2f4fd0',
      '--title-from': '#1a2a6c',
      '--title-to': '#3a6fb8',
    },
  },
  keyframes: {
    // The indeterminate bar: blocks marching across.
    marquee: { from: { backgroundPosition: '0 0' }, to: { backgroundPosition: '20px 0' } },
  },

  button: {
    root: {
      ...bump,
      minInlineSize: '75px',
      color: 'var(--ui-text)',
      fontWeight: 400,
      focus: { ...dotted, outline: 'none' },
      pressed: {
        boxShadow: sunken,
        background: `repeating-conic-gradient(${face} 0 25%, ${hi} 0 50%) 0 0 / 2px 2px`,
      },
      disabled: { ...embossed, opacity: 1 },
      highContrast: { outline: '1px solid CanvasText' },
    },
    label: { disabled: embossed },
    variant: {
      // Primary: the default button, with the extra black frame.
      primary: {
        root: {
          boxShadow: `0 0 0 1px ${frame}, ${raised}`,
          active: { boxShadow: `0 0 0 1px ${frame}, ${sunken}` },
        },
      },
      danger: { root: { color: 'var(--ui-danger)' } },
      ghost: {
        root: {
          boxShadow: 'none',
          background: 'transparent',
          minInlineSize: 0,
          hover: { boxShadow: raised },
          active: { boxShadow: sunken },
        },
      },
      text: {
        root: {
          boxShadow: 'none',
          background: 'transparent',
          minInlineSize: 0,
          hover: { boxShadow: 'none' },
          active: { boxShadow: 'none' },
        },
      },
      link: {
        root: {
          boxShadow: 'none',
          background: 'transparent',
          minInlineSize: 0,
          color: '#0000ee',
          textDecoration: 'underline',
          hover: { boxShadow: 'none' },
          active: { boxShadow: 'none' },
          dark: { color: '#8ab4ff' },
        },
      },
    },
    size: { sm: { root: { minInlineSize: 0 } } },
  },
  buttonGroup: { root: { gap: '2px' } },
  splitButton: { chevron: { borderInlineStart: 0 } },

  input: { root: well },
  textarea: { root: well },
  inputNumber: { steppers: { gap: 0 }, increment: bump, decrement: bump },
  passwordInput: { toggle: { borderRadius: 0 } },
  otpInput: { cell: well },
  select: {
    trigger: { ...well, paddingInlineEnd: '2px' },
    // The drop-down button: raised, flush in the frame, a solid triangle that never turns.
    chevron: {
      ...bump,
      inlineSize: '17px',
      blockSize: 'calc(100% - 4px)',
      color: 'transparent',
      open: { transform: 'none' },
      disabled: { '::after': { borderBlockStartColor: lo } },
      '::after': {
        position: 'absolute',
        inset: 0,
        margin: 'auto',
        inlineSize: 0,
        blockSize: 0,
        borderInline: '4px solid transparent',
        borderBlockStart: '4px solid var(--ui-text)',
      },
    },
    // Focused, the value shows chosen, as a Windows drop-down list did.
    value: { focus: { ...chosen, paddingInline: '2px', marginInlineStart: '-2px' } },
    // 98's highlight jumps from row to row: no sliding one behind it.
    panel: { ...window, padding: '2px', '--ui-indicator-bg': 'transparent' },
    option: { borderRadius: 0, selected: chosen, highlighted: chosen },
  },
  combobox: {
    // 98's highlight jumps from row to row: no sliding one behind it.
    panel: { ...window, padding: '2px', '--ui-indicator-bg': 'transparent' },
    option: { borderRadius: 0, selected: chosen, highlighted: chosen },
  },
  treeSelect: {
    trigger: well,
    panel: window,
    label: { flex: '0 1 auto', borderRadius: 0, paddingInline: '2px', selected: chosen },
  },
  cascadeSelect: { trigger: well, panel: window },
  datePicker: { panel: window, today: { fontWeight: 700 } },
  colorPicker: { swatch: { borderRadius: 0, boxShadow: sunken }, panel: window },
  editable: { input: well },
  field: {
    prepend: { ...bump, active: undefined },
    append: { ...bump, active: undefined },
    error: { color: 'var(--ui-danger)' },
  },

  checkbox: {
    box: {
      ...well,
      inlineSize: '13px',
      blockSize: '13px',
      checked: { background: 'var(--bevel-field)', color: 'var(--ui-text)' },
      indeterminate: { background: 'var(--bevel-field)', color: 'var(--ui-text)' },
    },
    label: { disabled: embossed },
  },
  radio: {
    frame: { borderRadius: '50%' },
    control: { ...well, borderRadius: '50%', checked: { background: 'var(--bevel-field)' } },
    dot: { background: 'var(--ui-text)' },
  },
  switch: {
    track: { ...well, checked: { background: 'var(--sel-bg)' } },
    thumb: { ...bump, borderRadius: 0 },
  },
  slider: {
    track: { ...well, blockSize: '4px' },
    fill: { background: 'transparent' },
    thumb: {
      ...bump,
      inlineSize: '11px',
      blockSize: '21px',
      focus: { outline: `1px dotted ${frame}`, outlineOffset: '2px' },
    },
  },
  selectButton: {
    root: { ...well, padding: '2px', gap: '2px' },
    indicator: { ...bump, active: undefined },
    option: { checked: { color: 'var(--ui-text)' } },
  },
  rating: { icon: { color: 'var(--title-from)' } },

  card: {
    root: window,
    header: titleBar,
    title: { color: 'inherit', fontSize: '13px' },
    description: { color: 'inherit', opacity: 0.85 },
  },
  dialog: {
    panel: { ...window, padding: 0 },
    header: titleBar,
    title: { color: 'inherit', fontSize: '13px' },
    description: { color: 'inherit', opacity: 0.85 },
    close: {
      ...bump,
      color: 'var(--ui-text)',
      inlineSize: '18px',
      blockSize: '16px',
      minInlineSize: 0,
    },
    footer: { justifyContent: 'flex-end' },
  },
  bottomSheet: { panel: window, handle: { borderRadius: 0 } },
  popover: { panel: window },
  tooltip: {
    panel: {
      background: '#ffffe1',
      color: '#000000',
      borderRadius: 0,
      boxShadow: `0 0 0 1px ${frame}`,
      fontSize: '12px',
      dark: { background: '#3b3a24', color: '#f4f1c8', boxShadow: `0 0 0 1px #000` },
    },
  },
  menu: {
    panel: { ...window, padding: '2px' },
    item: { borderRadius: 0, focus: chosen, active: chosen, disabled: embossed },
    separator: {
      borderBlockStart: `1px solid ${lo}`,
      borderBlockEnd: `1px solid ${hi}`,
      background: 'none',
    },
  },
  commandPalette: { panel: window, input: well, item: { borderRadius: 0, active: chosen } },
  menuList: {
    item: { borderRadius: 0, current: chosen, hover: chosen },
    indicator: { display: 'none' },
  },
  toaster: { toast: { ...window, borderRadius: 0 } },
  message: { root: { ...window, borderRadius: 0 } },

  tabs: {
    root: { background: 'transparent', padding: 0, gap: 0, borderRadius: 0 },
    item: {
      ...bump,
      boxShadow: `inset 1px 1px ${hi}, inset -1px 0 ${frame}, inset -2px 0 ${lo}`,
      marginBlockStart: '2px',
      selected: {
        marginBlockStart: 0,
        paddingBlock: '6px',
        boxShadow: `inset 1px 1px ${hi}, inset -1px 0 ${frame}, inset -2px 0 ${lo}`,
        color: 'var(--ui-text)',
      },
    },
    indicator: { display: 'none' },
  },
  accordionItem: {
    trigger: { ...bump, active: undefined },
    panel: { boxShadow: sunken, background: 'var(--bevel-field)' },
  },
  collapsible: { trigger: bump },
  // The current page is the sunken button: no sliding highlight under the bevels.
  pagination: {
    pageButton: { ...bump, current: { boxShadow: sunken, fontWeight: 700 } },
    indicator: { display: 'none' },
    indicatorLabels: { display: 'none' },
  },
  breadcrumbItem: {
    link: { color: '#0000ee', textDecoration: 'underline', dark: { color: '#8ab4ff' } },
  },
  stepper: { circle: { ...bump, current: chosen }, connector: { background: lo } },
  toolbar: { root: { ...window, boxShadow: raised, padding: '2px' } },
  dock: { root: window },
  speedDial: { trigger: bump, action: bump },

  progress: {
    track: { ...well, blockSize: '18px', padding: '3px' },
    // Blocks, not a bar.
    fill: {
      background: 'linear-gradient(90deg, var(--sel-bg) 80%, transparent 80%)',
      backgroundSize: '10px 100%',
      borderRadius: 0,
      indeterminate: {
        backgroundSize: '10px 100%',
        animation: 'marquee 0.6s steps(2) infinite',
        reducedMotion: { animation: 'none' },
      },
    },
    ringTrack: { stroke: lo },
  },
  loader: { part: { borderRadius: 0 } },
  skeleton: { bone: { borderRadius: 0 } },
  tag: { root: { ...bump, active: undefined, color: 'var(--ui-text)' } },
  badge: { root: { borderRadius: 0, boxShadow: `0 0 0 1px ${frame}` } },
  chip: { root: { ...bump, active: undefined }, remove: { borderRadius: 0 } },
  kbd: { root: { ...bump, active: undefined, fontFamily: 'inherit' } },
  // On the frame, the part that holds the fill and keeps the avatar's shape: on the root, the
  // frame covers the bevel.
  avatar: { frame: { boxShadow: sunken } },
  separator: {
    line: {
      background: 'none',
      borderBlockStart: `1px solid ${lo}`,
      borderBlockEnd: `1px solid ${hi}`,
    },
  },
  scrollArea: { root: well },

  dataTable: {
    // No sliding hover: a 98 list only marks the selected row.
    root: { ...well, background: 'var(--bevel-field)', '--ui-indicator-bg': 'transparent' },
    th: { ...bump, active: undefined, fontWeight: 400 },
    tr: { selected: chosen },
    td: { selected: { color: 'var(--sel-text)' } },
  },
  tree: {
    root: well,
    label: { flex: '0 1 auto', borderRadius: 0, paddingInline: '2px', selected: chosen },
  },
  calendar: { cell: { borderRadius: 0, selected: chosen }, navButton: bump },
  timeline: { dot: { borderRadius: 0 } },
  fileUpload: { dropzone: { ...well, borderStyle: 'dashed' } },
  sortable: { item: { ...bump, active: undefined } },
})
