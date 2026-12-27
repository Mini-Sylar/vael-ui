import { useHead } from '@unhead/vue'

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', nbsp: ' ' }
const LIMIT = 160

/** A page's intro as plain text, cut after its last whole sentence that fits. */
export function toDescription(intro: string): string {
  const text = intro
    // `<Dialog>` in a code span is a component's name; every other tag is markup.
    .replace(/`<(\w+)>`/g, '$1')
    .replace(/<[^>]*>|`/g, '')
    .replace(/&(\w+);/g, (entity, name: string) => ENTITIES[name] ?? entity)
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= LIMIT) return text
  const cut = text.slice(0, LIMIT)
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('。'))
  if (sentence > LIMIT / 3) return cut.slice(0, sentence + 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')}…`
}

/** The page's own description for search results: without one it repeats the site's. */
export function usePageDescription(intro: () => string | null | undefined): void {
  useHead({
    meta: [
      {
        name: 'description',
        content: () => {
          const text = intro()
          return text ? toDescription(text) : undefined
        },
      },
    ],
  })
}
