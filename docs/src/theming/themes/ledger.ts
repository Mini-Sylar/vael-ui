import type { UiTheme } from 'vael-ui'

// An editorial page: paper, ink, hairline rules, a book face, small capitals for labels.
const rule = '1px solid var(--ui-border)'
const smallCaps = { fontVariant: 'all-small-caps', letterSpacing: '.08em', fontWeight: 600 }

export const ledger = {
  primary: '#1f3a5f',
  danger: '#9b2c2c',
  background: '#f4f1ea',
  surface: '#fbf9f4',
  text: '#1b1b1b',
  textMuted: '#6b6558',
  muted: '#ebe6da',
  border: '#cfc6b4',
  radius: '2px',
  fontFamily: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif",
  panelShadow: '0 1px 0 var(--ui-border), 0 10px 24px rgb(40 30 10 / .08)',
  // Ink blue on dark paper would vanish: at night the ink is a pale wash.
  dark: { primary: '#9db6d8' },

  // A card is a column of a page: a heavy rule on top, hairlines elsewhere, no lift.
  card: {
    root: {
      border: 'none',
      borderTop: '3px double var(--ui-text)',
      boxShadow: 'none',
      borderRadius: 0,
    },
    title: { fontSize: '1.15rem', fontWeight: 600, letterSpacing: '-.01em' },
    description: { fontStyle: 'italic' },
  },
  button: {
    root: { ...smallCaps, borderRadius: '2px' },
    variant: {
      secondary: { root: { background: 'transparent', border: rule } },
      outline: { root: { border: '1px solid var(--ui-text)' } },
      ghost: { root: { textDecoration: 'underline', textUnderlineOffset: '3px' } },
    },
  },
  // A field is a line to write on.
  input: {
    root: {
      background: 'transparent',
      borderWidth: '0 0 1px',
      borderRadius: 0,
      focus: { borderColor: 'var(--ui-text)', boxShadow: 'inset 0 -1px 0 var(--ui-text)' },
    },
  },
  select: { trigger: { background: 'transparent', borderWidth: '0 0 1px', borderRadius: 0 } },
  selectButton: {
    // The rule drawn inside, taking no room: the strip stands as tall as a button beside it.
    root: {
      background: 'transparent',
      border: 'none',
      padding: 0,
      boxShadow: 'inset 0 0 0 1px var(--ui-border)',
      borderRadius: 0,
    },
    indicator: { background: 'var(--ui-text)', borderRadius: 0 },
    // On an ink fill, the label turns to paper.
    option: { ...smallCaps, checked: { color: 'var(--ui-surface)' } },
  },
  tabs: {
    root: { background: 'transparent', borderBottom: rule, borderRadius: 0 },
    item: { ...smallCaps, selected: { color: 'var(--ui-text)' } },
    indicator: {
      background: 'transparent',
      borderBottom: '2px solid var(--ui-text)',
      borderRadius: 0,
    },
  },
  dialog: { panel: { borderRadius: 0, borderTop: '3px double var(--ui-text)' } },
} satisfies UiTheme
