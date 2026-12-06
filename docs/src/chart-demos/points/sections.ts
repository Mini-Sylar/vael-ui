import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'scatter', demo: 'points/01-Scatter' },
  { id: 'bubble', demo: 'points/02-Bubble' },
  { id: 'heatmap', demo: 'points/03-Heatmap' },
  { id: 'hexbin', demo: 'points/04-Hexbin' },
] satisfies ChartChapter['sections']
