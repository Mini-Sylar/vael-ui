import { defineTheme } from 'vael-ui'

export default defineTheme({
  button: {
    root: { textTransform: 'uppercase', letterSpacing: '0.04em' },
    variant: {
      ghost: { root: { color: 'var(--ui-primary)' } },
    },
    size: {
      sm: { root: { letterSpacing: '0.08em' } },
    },
  },
})
