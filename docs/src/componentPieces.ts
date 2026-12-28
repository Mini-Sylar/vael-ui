/** The pieces that go inside a component, shown with it. */
export const PIECES: Record<string, string[]> = {
  Accordion: ['AccordionItem'],
  AvatarGroup: ['Avatar'],
  Breadcrumb: ['BreadcrumbItem', 'BreadcrumbSeparator'],
  ButtonGroup: ['Button'],
  RadioGroup: ['Radio'],
}

/**
 * Sub-components that only render inside a specific parent (Column needs DataTable, AccordionItem
 * needs Accordion) are documented on its page instead of getting one that can't show anything live.
 */
export const RELATED: Record<string, string[]> = {
  DataTable: ['Column'],
  Accordion: ['AccordionItem'],
  Breadcrumb: ['BreadcrumbItem', 'BreadcrumbSeparator'],
}
