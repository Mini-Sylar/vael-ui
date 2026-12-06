import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'histogram', demo: 'distributions/01-Histogram' },
  { id: 'box', demo: 'distributions/02-Box' },
  { id: 'violin', demo: 'distributions/03-Violin' },
  { id: 'ridgeline', demo: 'distributions/04-Ridgeline' },
  { id: 'density', demo: 'distributions/05-Density' },
] satisfies ChartChapter['sections']
