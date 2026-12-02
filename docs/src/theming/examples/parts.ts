import type { UiTheme } from 'vael-ui'

export default {
  card: { root: { borderRadius: '20px' } },
  input: {
    root: {
      borderWidth: '0 0 1px',
      borderRadius: '0',
      focus: { borderColor: 'var(--ui-primary)' },
    },
  },
  tabs: {
    indicator: { background: 'var(--ui-primary)' },
    item: { selected: { color: 'var(--ui-primary-contrast)' } },
  },
} satisfies UiTheme
