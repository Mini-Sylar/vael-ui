import type { UiTheme } from 'vael-ui'

export default {
  primary: '#6750a4',
  surface: '#f3edf7', // inverted for you in dark mode
  muted: '#e8def8',
  dark: {
    primary: '#d0bcff', // your choice
    muted: '#4a4458', // replaces the inverted value
  },
} satisfies UiTheme
