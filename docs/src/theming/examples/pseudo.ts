import type { UiTheme } from 'vael-ui'

export default {
  input: {
    root: {
      // A line below the field, grown from the middle while it has focus.
      '::after': {
        position: 'absolute',
        insetInline: '12px',
        insetBlockEnd: '-6px',
        blockSize: '2px',
        borderRadius: '2px',
        background: 'var(--ui-primary)',
        scale: '0 1',
        transition: 'scale 200ms ease-out',
      },
      focus: { '::after': { scale: '1 1' } },
      reducedMotion: { '::after': { transition: 'none' } },
    },
  },
} satisfies UiTheme
