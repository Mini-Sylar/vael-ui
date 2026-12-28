// Dev only: a misspelled or missing prop falls through as an HTML attribute and does nothing.
import { getCurrentInstance, onMounted, onUpdated, useAttrs } from 'vue'

// Always fine: they mean the same on every element, or Vue or a child component consumes them. The
// keyboard hints are here because a browser without a touch keyboard may not know them.
const SAFE =
  /^(class|style|id|key|ref|role|slot|part|is|title|lang|dir|tabindex|for|autocapitalize|autocorrect|enterkeyhint|inputmode|xmlns(:.*)?|on[A-Z].*|aria-.*|data-.*)$/

const flat = (key: string) => key.replace(/-/g, '').toLowerCase()
const warned = new Set<string>()
// A component's attribute seen landing where it works: every instance after it is fine too.
const fine = new Set<string>()
const checked = new WeakSet<object>()
const elementProps = new Map<string, Set<string>>()

// Every property an element of this kind has, lowercased: what an attribute name can mean.
function propsOf(el: Element) {
  const id = `${el.namespaceURI} ${el.localName}`
  let props = elementProps.get(id)
  if (!props) {
    props = new Set()
    for (const k in el) props.add(k.toLowerCase())
    elementProps.set(id, props)
  }
  return props
}

// The element a value of this attribute landed on: same name, same value, a standard element.
function landedOn(key: string, value: unknown): Element | undefined {
  if (value == null || value === false || typeof value === 'function') return
  let els: NodeListOf<Element>
  try {
    els = document.querySelectorAll(`[${CSS.escape(key)}]`)
  } catch {
    return
  }
  const text = String(value)
  for (const el of els) {
    if (el.localName.includes('-')) continue
    const attr = el.getAttribute(key)
    if (attr === text || (value === true && attr === '')) return el
  }
}

function warn(name: string, key: string, el: Element) {
  const id = `${name} ${key}`
  if (warned.has(id)) return
  warned.add(id)
  // eslint-disable-next-line no-console -- dev-only, stripped in production
  console.warn(
    `[vael-ui] <${name}> has no \`${key}\` prop, so it rendered as an attribute on a <${el.localName}>, which ignores it. Check the spelling against the component's props; prefix your own attributes with data-.`,
  )
}

/** Warns, in development, when a component receives an attribute that no prop or element takes. */
export function warnUnknownAttrs() {
  const instance = getCurrentInstance()
  if (!instance || checked.has(instance) || typeof document === 'undefined') return
  checked.add(instance)
  const attrs = useAttrs()
  if (!Object.keys(attrs).some((key) => !SAFE.test(key))) return
  const nameOf = (type: unknown) =>
    (type as { name?: string; __name?: string }).name ?? (type as { __name?: string }).__name
  const own = nameOf(instance.type) ?? 'component'
  // Past the wrapper of a panel that loads apart.
  let parent = instance.parent
  while (parent && nameOf(parent.type)?.endsWith('AsyncComponentWrapper')) parent = parent.parent
  const outer = parent && nameOf(parent.type)
  // A panel set up by its component on first open (DialogPanel in Dialog) is named as that one.
  const name = outer && own === `${outer}Panel` ? outer : own
  // Checked once it renders, and again on each update: a panel's attributes land when it opens.
  const check = () => {
    for (const key of Object.keys(attrs)) {
      const id = `${name} ${key}`
      if (SAFE.test(key) || warned.has(id) || fine.has(id)) continue
      const el = landedOn(key, attrs[key])
      if (!el) continue
      if (propsOf(el).has(flat(key))) fine.add(id)
      else warn(name, key, el)
    }
  }
  onMounted(check)
  onUpdated(check)
}
