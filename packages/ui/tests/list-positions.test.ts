// A list also holds a highlight, and items on their way out: a position read without them is wrong
// (skill.md, "When two features meet"). Each exception below holds neither.
import { expect, test } from 'vitest'

const css = import.meta.glob<string>('../src/**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const code = import.meta.glob<string>(['../src/**/*.{ts,vue}', '!../src/theme/generated/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** File → what its lines may contain, and why. */
type Allowed = Record<string, string[]>
const CSS_ALLOWED: Allowed = {
  // The parts of one spinner.
  'loader-spinner.css': ['.ui-loader-part:nth-child'],
  // A header, a row's cells, a step's buttons: fixed parts, not a list.
  'Calendar.css': ['.ui-calendar-header--year-nav > :nth-last-child(2)'],
  'Combobox.css': ['.ui-combobox-chips:only-child', '.ui-combobox-chips:empty:only-child'],
  'DataTable.css': ['.ui-datatable-th:last-child', '.ui-datatable-td:last-child'],
  'Tour.css': ['.ui-tour-back:first-child'],
  // Asks about the leaving row itself.
  'FileUpload.css': ['.ui-file-upload-item > :only-child', '.ui-file-item-leave-to:'],
}
const CODE_ALLOWED: Allowed = {
  // The two readers, which leave them out.
  'dragDom.ts': ['[...list.children]'],
  'vDraggable.ts': ['Array.from(container.children)'],
  // Filtered on the next line.
  'list.ts': ['[...(container?.children ?? [])]'],
  'FileUpload.vue': ['[...(listEl.value?.children ?? [])]'],
  'Chip.vue': ['Array.from(el.parentElement.children)'],
  'useCollapse.ts': ['[...panel.children]'],
  // Only sizes to watch or measure: their order doesn't matter.
  'useScrollProgress.ts': ['...root.children'],
  'size.ts': ['...el.children'],
  // Where focus was, for the row now in that place.
  'Sortable.vue': ['[...row.parentElement!.children]'],
}

const SKIPS = ':where(:not(.ui-indicator, [data-leaving]))'
const POSITION_CSS = /:(?:first|last|only)-(?:child|of-type)|:nth-(?:last-)?(?:child|of-type)\(/
const POSITION_CODE = /(?:\.\.\.|\.from)\(?[\w.!?]*\.children\b|(?<!node)\.children\[/

function offenders(files: Record<string, string>, pattern: RegExp, allowed: Allowed) {
  const found: string[] = []
  const used = new Set<string>()
  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').pop()!
    text.split('\n').forEach((line, i) => {
      if (
        !pattern.test(
          line.replaceAll(
            /:nth-(?:last-)?child\(1 of :where\(:not\(\.ui-indicator, \[data-leaving\]\)\)\)/g,
            '',
          ),
        )
      )
        return
      const reason = allowed[name]?.find((part) => line.includes(part))
      if (reason) used.add(`${name} ${reason}`)
      else found.push(`${path.replace('../', '')}:${i + 1} ${line.trim()}`)
    })
  }
  const unused = Object.entries(allowed)
    .flatMap(([name, parts]) => parts.map((part) => `${name} ${part}`))
    .filter((key) => !used.has(key))
  return { found, unused }
}

test(`CSS asks for the first or last item with \`of ${SKIPS}\``, () => {
  expect(Object.keys(css).length).toBeGreaterThan(50)
  expect(offenders(css, POSITION_CSS, CSS_ALLOWED)).toEqual({ found: [], unused: [] })
})

test('code reads a list with itemsIn(), not its children', () => {
  expect(Object.keys(code).length).toBeGreaterThan(200)
  expect(offenders(code, POSITION_CODE, CODE_ALLOWED)).toEqual({ found: [], unused: [] })
})
