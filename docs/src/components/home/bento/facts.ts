import meta from '../../../generated/component-meta.json'

// Parts and hosts of a component, not components you'd reach for on their own.
const PARTS = new Set([
  'Column',
  'AccordionItem',
  'BreadcrumbItem',
  'BreadcrumbSeparator',
  'DialogHost',
  'PopoverHost',
  'TooltipHost',
])

export const COMPONENT_NAMES = Object.keys(meta)
  .filter((name) => !PARTS.has(name))
  .sort((a, b) => a.localeCompare(b))

export const STATS = {
  components: COMPONENT_NAMES.length,
  composables: 54,
  directives: 6,
  charts: 27,
  builds: 2,
}
