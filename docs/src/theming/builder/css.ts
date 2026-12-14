// The CSS properties offered when adding one, by group, in the camelCase a theme writes.

export const PROPERTY_GROUPS = [
  {
    id: 'colour',
    names: ['color', 'background', 'backgroundColor', 'backgroundImage', 'opacity', 'accentColor'],
  },
  {
    id: 'border',
    names: [
      'border',
      'borderWidth',
      'borderStyle',
      'borderColor',
      'borderRadius',
      'borderBlockEnd',
      'borderBlockStart',
      'outline',
      'outlineColor',
      'outlineOffset',
    ],
  },
  {
    id: 'depth',
    names: ['boxShadow', 'filter', 'backdropFilter', 'mixBlendMode', 'textShadow'],
  },
  {
    id: 'type',
    names: [
      'fontFamily',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'lineHeight',
      'textTransform',
      'textDecoration',
      'fontVariantNumeric',
    ],
  },
  {
    id: 'space',
    names: [
      'padding',
      'paddingInline',
      'paddingBlock',
      'margin',
      'gap',
      'blockSize',
      'minBlockSize',
      'inlineSize',
      'minInlineSize',
    ],
  },
  {
    id: 'motion',
    names: ['transition', 'animation', 'translate', 'scale', 'rotate', 'transformOrigin'],
  },
  {
    id: 'other',
    names: [
      'content',
      'cursor',
      'position',
      'inset',
      'zIndex',
      'overflow',
      'clipPath',
      'backgroundSize',
      'backgroundPosition',
      'backgroundRepeat',
      'fill',
      'stroke',
      'strokeWidth',
    ],
  },
] as const

/** A property name a theme takes: camelCase CSS, or a custom property. */
export const PROPERTY = /^(--[\w-]+|[a-z][a-zA-Z]*)$/

const COLOUR_PROPS = /(^color$|Color$|^background$|^fill$|^stroke$|^--.*(bg|color|colour|border)$)/

/** Whether a property takes a colour, so its row offers a picker. */
export const takesColour = (name: string): boolean => COLOUR_PROPS.test(name)

/** `borderRadius` → `border-radius`, as the CSS reads. */
export const cssName = (name: string): string =>
  name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** `border-radius` → `borderRadius`, so either spelling can be typed. */
export const camelName = (name: string): string =>
  name.startsWith('--') ? name : name.trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
