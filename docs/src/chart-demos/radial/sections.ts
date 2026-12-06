import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'radar', demo: 'radial/01-Radar' },
  { id: 'radialBar', demo: 'radial/02-RadialBar' },
  { id: 'rose', demo: 'radial/03-Rose' },
  { id: 'gauge', demo: 'radial/04-Gauge' },
] satisfies ChartChapter['sections']
