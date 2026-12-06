import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'waterfall', demo: 'ranges/01-Waterfall' },
  { id: 'candlestick', demo: 'ranges/02-Candlestick' },
  { id: 'range', demo: 'ranges/03-Range' },
  { id: 'difference', demo: 'ranges/04-Difference' },
] satisfies ChartChapter['sections']
