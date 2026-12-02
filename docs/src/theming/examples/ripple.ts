import type { UiTheme } from 'vael-ui'
import { ripple } from '../ripple'

export default {
  button: {
    root: { overflow: 'hidden', use: ripple() },
    variant: { ghost: { root: { use: false } } },
  },
} satisfies UiTheme
