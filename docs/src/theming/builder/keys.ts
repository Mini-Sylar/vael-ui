// The theme's own keys the Tokens tab edits: the first rungs of the ladder.

/** Colour keys, by group, each with the `--ui-*` variable it resolves to. */
export const COLOUR_GROUPS = [
  {
    id: 'brand',
    keys: [
      { key: 'primary', css: 'primary' },
      { key: 'danger', css: 'danger' },
      { key: 'success', css: 'success' },
      { key: 'warning', css: 'warning' },
      { key: 'info', css: 'info' },
    ],
  },
  {
    id: 'neutrals',
    keys: [
      { key: 'background', css: 'background' },
      { key: 'surface', css: 'surface' },
      { key: 'muted', css: 'muted' },
      { key: 'mutedHover', css: 'muted-hover' },
      { key: 'text', css: 'text' },
      { key: 'textMuted', css: 'text-muted' },
      { key: 'border', css: 'border' },
      { key: 'borderStrong', css: 'border-strong' },
    ],
  },
] as const

export type ColourKey = (typeof COLOUR_GROUPS)[number]['keys'][number]['key']
export const COLOUR_KEYS: readonly string[] = COLOUR_GROUPS.flatMap((group) =>
  group.keys.map((entry) => entry.key),
)

/** The theme's top-level keys, in the order the docs write them. */
export const TOKEN_ORDER = [
  ...COLOUR_KEYS.slice(0, 5),
  'background',
  'surface',
  'text',
  'textMuted',
  'muted',
  'mutedHover',
  'border',
  'borderStrong',
  'radius',
  'fontSize',
  'fontFamily',
  'panelShadow',
  'colorScheme',
  'vars',
  'keyframes',
]

/** What a contrast readout compares: a text colour on the fill it sits on. */
export const CONTRAST: Partial<Record<ColourKey, { on: string; css: string }>> = {
  text: { on: 'surface', css: 'text' },
  textMuted: { on: 'surface', css: 'text-muted' },
  primary: { on: 'primary', css: 'primary-contrast' },
  danger: { on: 'danger', css: 'danger-contrast' },
}

/** The library's own radius and text size, from tokens.css. */
export const DEFAULT_RADIUS = 10
export const RADIUS_MAX = 32
export const DEFAULT_FONT_SIZE = 16

/** Font stacks that need no hosting, from modern-font-stacks (MIT): each finds a face on every platform. */
export const FONTS = [
  {
    id: 'humanist',
    stack: "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', source-sans-pro, sans-serif",
  },
  {
    id: 'geometric',
    stack: "Avenir, Montserrat, Corbel, 'URW Gothic', source-sans-pro, sans-serif",
  },
  {
    id: 'rounded',
    stack:
      "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Comfortaa, Manjari, 'Arial Rounded MT', 'Arial Rounded MT Bold', Calibri, source-sans-pro, sans-serif",
  },
  { id: 'serif', stack: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif" },
  {
    id: 'mono',
    stack:
      "ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, 'DejaVu Sans Mono', monospace",
  },
] as const

/** Panel shadows by depth: layered, low alpha, from none to floating, and a hard offset. */
export const SHADOWS = [
  { id: 'flat', value: 'none' },
  {
    id: 'soft',
    value: '0 1px 2px rgb(0 0 0 / 0.04), 0 4px 12px -2px rgb(0 0 0 / 0.06)',
  },
  {
    id: 'raised',
    value:
      '0 1px 2px rgb(0 0 0 / 0.05), 0 8px 24px -6px rgb(0 0 0 / 0.12), 0 24px 48px -12px rgb(0 0 0 / 0.12)',
  },
  { id: 'hard', value: '4px 4px 0 var(--ui-text)' },
] as const

/** Every `--ui-*` variable a value can point at, by group. */
export const TOKENS = [
  {
    id: 'colour',
    names: [
      'primary',
      'primary-hover',
      'primary-contrast',
      'danger',
      'danger-hover',
      'danger-contrast',
      'success',
      'success-contrast',
      'warning',
      'warning-contrast',
      'info',
      'info-contrast',
      'background',
      'surface',
      'muted',
      'muted-hover',
      'text',
      'text-muted',
      'border',
      'border-strong',
      'overlay',
    ],
  },
  { id: 'shape', names: ['radius', 'radius-surface', 'panel-shadow', 'font-size'] },
  {
    id: 'motion',
    names: [
      'duration-press',
      'duration-enter',
      'duration-exit',
      'ease-out',
      'ease-in-out',
      'ease-pop',
    ],
  },
] as const
