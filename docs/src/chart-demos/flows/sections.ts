import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'sankey', demo: 'flows/01-Sankey' },
  { id: 'network', demo: 'flows/02-Network' },
  { id: 'map', demo: 'flows/03-Map' },
] satisfies ChartChapter['sections']
