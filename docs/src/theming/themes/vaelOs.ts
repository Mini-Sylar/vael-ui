import { defineTheme } from 'vael-ui'
import type { PartStyle } from 'vael-ui'

// Vael OS: a quiet desktop of our own. Ink on warm paper, or paper on near-black; frosted panels
// held by hairlines; pill controls; one signal colour for what is live: a bar filling, a switch
// that is on, an app that is running. How clear the glass is (0.4 to 1) and the signal colour
// are set by the app on an element above, so the theme reads them with a default.
const glassFill = 'rgb(from var(--ui-surface) r g b / var(--glass-alpha, 0.74))'
const hairline = '0 0 0 1px var(--hairline)'
const signal = 'var(--signal, #ff5b14)'
const mono = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace"

// A panel: a window, a card, a toast. Solid when the user asks for less transparency.
const glass = {
  borderWidth: 0,
  background: glassFill,
  backdropFilter: 'blur(var(--glass-blur, 28px)) saturate(160%)',
  boxShadow: `${hairline}, inset 0 1px 0 var(--sheen), var(--float)`,
  reducedTransparency: { background: 'var(--ui-surface)', backdropFilter: 'none' },
  highContrast: {
    background: 'var(--ui-surface)',
    backdropFilter: 'none',
    outline: '1px solid CanvasText',
  },
} satisfies PartStyle
// A menu or list over content: nearly solid, so the text behind doesn't read through.
const popup = {
  ...glass,
  background: 'rgb(from var(--ui-surface) r g b / max(var(--glass-alpha, 0.74), 0.92))',
} satisfies PartStyle
// A field: a soft tint of ink, no border. Keyboard focus draws an ink ring.
const field = {
  borderWidth: 0,
  background: 'var(--fill)',
  boxShadow: 'none',
  hover: { background: 'var(--fill-hover)' },
  focus: { background: 'var(--fill)', outline: '2px solid var(--ui-text)', outlineOffset: '1px' },
  invalid: { boxShadow: 'inset 0 0 0 1px var(--ui-danger)' },
  disabled: { background: 'var(--fill)', opacity: 0.5 },
} satisfies PartStyle
// The selection: an ink pill, paper text.
const chosen = { background: 'var(--ui-text)', color: 'var(--ui-surface)' }
// A control you tick: a fine ring so it reads on glass; filled, the ring goes.
const ring = {
  boxShadow: 'inset 0 0 0 1.5px var(--edge)',
  hover: { background: 'var(--fill-hover)' },
}
const tickedOn = { ...chosen, boxShadow: 'none' }
// The thing that slides in a segmented row: a paper pill lifted off the tint.
const lifted = {
  background: 'var(--ui-surface)',
  borderRadius: '999px',
  boxShadow: `${hairline}, 0 1px 3px rgb(0 0 0 / 0.12)`,
}
// A small label in capitals: table heads, tags.
const caps = {
  fontFamily: mono,
  fontSize: '11px',
  fontWeight: 500,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
} satisfies PartStyle

export const vaelOs = defineTheme({
  primary: '#111113',
  danger: '#e5484d',
  success: '#2f9e66',
  warning: '#b7791f',
  info: '#3e63dd',
  radius: '12px',
  fontSize: '13px',
  background: '#e8e7e3',
  surface: '#fbfbf9',
  muted: '#efeeea',
  text: '#111113',
  textMuted: '#69696e',
  border: '#dad9d4',
  fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  panelShadow: 'var(--float)',
  vars: {
    '--hairline': 'rgb(0 0 0 / 0.07)',
    '--edge': 'rgb(17 17 19 / 0.32)',
    '--sheen': 'rgb(255 255 255 / 0.7)',
    '--fill': 'rgb(17 17 19 / 0.05)',
    '--fill-hover': 'rgb(17 17 19 / 0.08)',
    '--float': '0 28px 64px -24px rgb(0 0 0 / 0.28), 0 8px 20px -12px rgb(0 0 0 / 0.14)',
    '--ui-tree-selected-bg': 'var(--fill-hover)',
    // The desktop behind the windows: paper lit from the upper right.
    '--desk': 'radial-gradient(120% 90% at 75% 20%, #f7f6f2, #e4e3de 60%, #d9d8d2)',
  },
  // Dark: paper turns to near-black; the ink becomes the light.
  dark: {
    primary: '#f2f2ef',
    danger: '#ff6369',
    background: '#0b0b0c',
    surface: '#19191b',
    muted: '#222225',
    text: '#f2f2ef',
    textMuted: '#9b9ba1',
    border: '#2f2f33',
    vars: {
      '--hairline': 'rgb(255 255 255 / 0.09)',
      '--edge': 'rgb(255 255 255 / 0.35)',
      '--sheen': 'rgb(255 255 255 / 0.06)',
      '--fill': 'rgb(255 255 255 / 0.06)',
      '--fill-hover': 'rgb(255 255 255 / 0.1)',
      '--float': '0 28px 64px -20px rgb(0 0 0 / 0.7), 0 8px 20px -12px rgb(0 0 0 / 0.5)',
      '--desk': 'radial-gradient(120% 90% at 75% 20%, #1d1d20, #0d0d0e 60%, #050506)',
    },
  },

  button: {
    root: {
      borderWidth: 0,
      borderRadius: '999px',
      background: 'var(--fill)',
      boxShadow: 'none',
      color: 'var(--ui-text)',
      fontWeight: 500,
      hover: { background: 'var(--fill-hover)' },
      focus: { outline: '2px solid var(--ui-text)', outlineOffset: '2px' },
      pressed: chosen,
      highContrast: { outline: '1px solid CanvasText' },
    },
    variant: {
      primary: {
        root: {
          background: 'var(--ui-primary)',
          color: 'var(--ui-primary-contrast)',
          hover: { background: 'var(--ui-primary-hover)' },
        },
      },
      danger: {
        root: {
          background: 'var(--ui-danger)',
          color: '#ffffff',
          hover: { background: 'var(--ui-danger-hover)' },
        },
      },
      ghost: { root: { background: 'transparent' } },
      text: {
        root: { background: 'transparent', hover: { background: 'transparent', opacity: 0.7 } },
      },
      link: {
        root: {
          background: 'transparent',
          textDecoration: 'underline',
          textUnderlineOffset: '3px',
          hover: { background: 'transparent', textDecorationThickness: '2px' },
        },
      },
    },
  },
  buttonGroup: { root: { gap: '4px' } },

  // The framed field only: ghost and plain fields stay bare.
  input: { variant: { outline: { root: field } } },
  textarea: { variant: { outline: { root: field } } },
  otpInput: { cell: field },
  editable: { input: field },
  select: {
    trigger: field,
    variant: { ghost: { trigger: { background: 'transparent' } } },
    panel: {
      ...popup,
      borderRadius: '16px',
      padding: '4px',
      '--ui-indicator-bg': 'var(--fill-hover)',
    },
    option: { borderRadius: '10px' },
  },
  combobox: {
    panel: {
      ...popup,
      borderRadius: '16px',
      padding: '4px',
      '--ui-indicator-bg': 'var(--fill-hover)',
    },
    option: { borderRadius: '10px' },
  },
  treeSelect: {
    trigger: field,
    panel: { ...popup, borderRadius: '16px' },
    label: { flex: '0 1 auto', borderRadius: '8px', paddingInline: '6px', selected: chosen },
  },
  cascadeSelect: { trigger: field, panel: { ...popup, borderRadius: '16px' } },
  datePicker: { panel: { ...popup, borderRadius: '20px' } },
  colorPicker: { swatch: { boxShadow: hairline }, panel: { ...popup, borderRadius: '20px' } },

  // A box or a dot to tick: a fine ink ring, filled in ink once chosen.
  checkbox: {
    box: { ...field, ...ring, borderRadius: '6px', checked: tickedOn, indeterminate: tickedOn },
  },
  radio: {
    control: { ...field, ...ring, checked: tickedOn },
    dot: { background: 'var(--ui-surface)' },
  },
  // A switch that is on is live: the signal colour.
  switch: {
    track: { ...field, checked: { background: signal } },
    thumb: { background: '#ffffff', boxShadow: '0 1px 3px rgb(0 0 0 / 0.25)' },
  },
  slider: {
    track: { background: 'var(--fill-hover)', borderRadius: '999px' },
    fill: { background: signal, borderRadius: '999px' },
    thumb: {
      inlineSize: '18px',
      blockSize: '18px',
      borderRadius: '999px',
      background: '#ffffff',
      boxShadow: `${hairline}, 0 2px 6px rgb(0 0 0 / 0.2)`,
      focus: { outline: '2px solid var(--ui-text)', outlineOffset: '2px' },
    },
  },
  selectButton: {
    root: { ...field, padding: '3px', borderRadius: '999px' },
    indicator: lifted,
    option: { borderRadius: '999px', checked: { color: 'var(--ui-text)' } },
  },
  tabs: {
    // As wide as its tabs: a track stretched by a grid or a column leaves a dead strip.
    root: {
      inlineSize: 'fit-content',
      background: 'var(--fill)',
      padding: '3px',
      gap: '2px',
      borderRadius: '999px',
    },
    indicator: lifted,
    item: { borderRadius: '999px', selected: { color: 'var(--ui-text)' } },
  },

  card: { root: { ...glass, borderRadius: '22px' } },
  dialog: {
    overlay: { background: 'rgb(0 0 0 / 0.2)', backdropFilter: 'blur(4px)' },
    panel: { ...glass, borderRadius: '22px', padding: 0, overflow: 'clip' },
    header: { background: 'transparent', borderWidth: 0 },
    close: { borderRadius: '999px' },
    footer: { justifyContent: 'flex-end' },
  },
  bottomSheet: { panel: { ...glass, borderRadius: '22px 22px 0 0' } },
  popover: { panel: { ...popup, borderRadius: '16px' } },
  // The one solid thing: a tooltip in ink.
  tooltip: {
    panel: {
      background: 'var(--ui-text)',
      color: 'var(--ui-surface)',
      borderWidth: 0,
      borderRadius: '8px',
      boxShadow: 'none',
      fontSize: '12px',
    },
  },
  menu: {
    panel: {
      ...popup,
      borderRadius: '16px',
      padding: '4px',
      '--ui-indicator-bg': 'var(--fill-hover)',
    },
    item: { borderRadius: '10px' },
    separator: { background: 'var(--hairline)' },
  },
  commandPalette: {
    panel: { ...popup, borderRadius: '22px' },
    item: { borderRadius: '10px', focus: { background: 'var(--fill-hover)' } },
  },
  menuList: {
    root: {
      '--ui-menu-list-current-bg': 'var(--fill-hover)',
      '--ui-menu-list-current-color': 'var(--ui-text)',
    },
    item: { borderRadius: '10px', current: { fontWeight: 600 } },
    indicator: { borderRadius: '10px' },
  },
  toaster: { toast: { ...glass, borderRadius: '16px' } },
  message: { root: { ...glass, borderRadius: '16px' } },

  accordionItem: { trigger: { borderRadius: '12px', hover: { background: 'var(--fill)' } } },
  pagination: { pageButton: { borderRadius: '999px', current: chosen } },
  stepper: { circle: { current: chosen } },
  toolbar: { root: { ...glass, padding: '4px', borderRadius: '999px' } },
  dock: { root: { ...glass, borderRadius: '24px' } },
  speedDial: { trigger: chosen },

  // A bar that fills is live: a thin line in the signal colour.
  progress: {
    // The variable, so a segment and the other variants keep a color of their own.
    root: { '--ui-primary': signal },
    track: { background: 'var(--fill-hover)', blockSize: '4px', borderRadius: '999px' },
    fill: { borderRadius: '999px' },
  },
  tag: {
    root: {
      ...caps,
      borderWidth: 0,
      borderRadius: '999px',
      background: 'var(--fill)',
      color: 'var(--ui-text)',
    },
  },
  chip: { root: { borderWidth: 0, borderRadius: '999px', background: 'var(--fill)' } },
  kbd: { root: { fontFamily: mono, borderWidth: 0, background: 'var(--fill)', boxShadow: 'none' } },
  badge: { root: { fontFamily: mono } },
  avatar: { frame: { boxShadow: hairline } },
  separator: { line: { background: 'var(--hairline)' } },

  dataTable: {
    root: { borderWidth: 0, background: 'transparent' },
    th: {
      ...caps,
      background: 'transparent',
      color: 'var(--ui-text-muted)',
      boxShadow: 'inset 0 -1px var(--hairline)',
    },
    tr: { selected: { background: 'var(--fill-hover)' } },
  },
  tree: {
    label: { flex: '0 1 auto', borderRadius: '8px', paddingInline: '6px', selected: chosen },
  },
  calendar: {
    cell: { borderRadius: '999px', selected: chosen },
    navButton: { borderRadius: '999px' },
  },
  fileUpload: {
    dropzone: { borderRadius: '20px', borderColor: 'var(--hairline)', background: 'var(--fill)' },
  },
  // Plain rows draw themselves.
  sortable: { variant: { card: { item: { ...glass, borderRadius: '14px' } } } },
})
