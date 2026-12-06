import type { ChartChapter } from '../../chartChapters'

// This chapter's sections, in order: a demo under chart-demos, or a code snippet.
export default [
  { id: 'treemap', demo: 'hierarchies/01-Treemap' },
  { id: 'sunburst', demo: 'hierarchies/02-Sunburst' },
  { id: 'waffle', demo: 'hierarchies/03-Waffle' },
  { id: 'funnel', demo: 'hierarchies/04-Funnel' },
] satisfies ChartChapter['sections']
