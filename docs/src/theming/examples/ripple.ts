import { defineTheme } from 'vael-ui'
import { ripple } from '../ripple'

export default defineTheme({
  button: {
    root: { overflow: 'hidden', use: ripple() },
    variant: { ghost: { root: { use: false } } },
  },
})
