// Each component's element tree, read from its template: every `ui` part with its element and
// nesting, the root, what is teleported, and which elements carry your scoped-CSS id (the root of a
// single-root component, what a teleporting one stamps with `useOwnerScope`, the parts in its
// overlay whose classes it lists there, and the outer element a multi-root one stamps with
// `useRootScope`). The skill's component pages print it, so an agent
// can tell a plain scoped class from `:deep()`.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const COMPONENTS = join(here, '../../packages/ui/src/components')

const TAG = /<(\/?)([A-Za-z][\w.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
const VOID = /^(input|img|br|hr|col|area|meta|link|source|wbr|path|circle|rect|line|polyline)$/
const PASS = /^(Transition|BaseTransition|KeepAlive|Suspense|template|slot)$/
const PART_KEY = /(?:themedUi\(\)|props\.ui|ui\(\))\?\.(\w+)/
// A part's own class: `resolveUiPart(cx, themedUi()?.body, 'ui-dialog-body')`.
const PART_CLASS = /(?:themedUi\(\)|props\.ui|ui\(\)|\bui)\?\.(\w+),\s*'(ui-[\w-]+)'/g
// Overlays that render a slot's content in their teleported panel (all but `#trigger`).
const OVERLAY = /^(Dialog|Popover|Menu|Tooltip)$/

const anatomy = JSON.parse(readFileSync(join(here, '../src/generated/anatomy.json'), 'utf8'))
const meta = JSON.parse(readFileSync(join(here, '../src/generated/component-meta.json'), 'utf8'))
// Its `ui` keys: the parts read from its source and the ones its `ui` prop's type names.
function keysOf(name) {
  const type = meta[name]?.props?.find((p) => p.name === 'ui')?.type ?? ''
  return new Set([
    ...Object.keys(anatomy[name]?.parts ?? {}),
    ...[...type.matchAll(/(\w+)\??: UiPartValue/g)].map((m) => m[1]),
  ])
}

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const attr = (attrs, name) =>
  attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ??
  attrs.match(new RegExp(`(?:^|\\s)${name}='([^']*)'`))?.[1]
const conditional = (attrs) =>
  /(?:^|\s)v-if=/.test(attrs) ? 'if' : /(?:^|\s)v-else(?:-if)?(?:=|\s|$)/.test(attrs) ? 'else' : ''

function parseTemplate(source) {
  const template = source.match(/^<template>([\s\S]*)^<\/template>/m)?.[1] ?? ''
  const root = { tag: '#root', attrs: '', children: [] }
  const stack = [root]
  for (const [, close, tag, attrs, self] of template
    .replace(/<!--[\s\S]*?-->/g, '')
    .matchAll(TAG)) {
    if (close) {
      const at = stack.findLastIndex((el) => el.tag === tag)
      if (at > 0) stack.length = at
      continue
    }
    const node = { tag, attrs, children: [] }
    stack.at(-1).children.push(node)
    if (!self && !VOID.test(tag)) stack.push(node)
  }
  return root
}

// Declarations in the script: name → its text, up to the next top-level statement.
function declarations(source) {
  const script = [...source.matchAll(/<script(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .join('\n')
  const out = {}
  const re = /^(?:export )?(?:const|let|function)\s+(\w+)/gm
  const starts = [...script.matchAll(re)]
  starts.forEach((m, i) => {
    const end = script.slice(m.index + 1).search(/\n(?![\s)\]}])/)
    out[m[1]] = script.slice(m.index, end === -1 ? undefined : m.index + 1 + end)
    if (starts[i + 1] && end === -1) out[m[1]] = script.slice(m.index, starts[i + 1].index)
  })
  // `const { rootAttrs, inputAttrs } = useControlAttrs(attrs)`: the split hands `class` to the root.
  for (const m of script.matchAll(/^const \{([^}]+)\} = (.*)$/gm))
    for (const name of m[1].split(',').map((n) => n.trim().split(':').at(-1).trim()))
      if (name) out[name] = /root/i.test(name) || !/\battrs\b/.test(m[2]) ? m[2] : ''
  return { script, decls: out }
}

// Which `ui` key each script name resolves (a computed part, or a function that hands one out).
function partNames(decls, keys, seed = {}) {
  const keyOf = { ...seed }
  for (const [name, body] of Object.entries(decls)) {
    const key = body.match(PART_KEY)?.[1]
    if (key && keys.has(key)) keyOf[name] = key
  }
  // One that only spreads another (`indicatorProps` returning `indicatorPart`).
  for (let pass = 0; pass < 2; pass++)
    for (const [name, raw] of Object.entries(decls)) {
      const body = withoutComments(raw)
      if (keyOf[name] || !/^(?:function|const \w+ = (?:computed\(|\())/.test(body)) continue
      const ref = [...body.matchAll(/\b(\w+)(?:\.(?:value\.)?class\b|\()/g)].find(
        (m) => m[1] !== name && keyOf[m[1]],
      )
      if (ref) keyOf[name] = keyOf[ref[1]]
    }
  return keyOf
}

function partOf(attrs, keyOf, keys) {
  for (const value of [attr(attrs, ':class'), attr(attrs, 'v-bind')].filter(Boolean)) {
    const inline = value.match(PART_KEY)?.[1]
    if (inline && keys.has(inline)) return inline
    const code = value.replace(/'[^']*'|`[^`]*`/g, "''")
    // A variable holding one part (`labelPart.class`) first.
    for (const [, name] of code.matchAll(/\b(\w+)(?:\.value)?\.(?:class|style)\b/g))
      if (keyOf[name]) return keyOf[name]
    // One object holding every part (Button's `partUi().inner.class`): the key after the dot.
    const dotted = code.match(/\b\w+(?:\(\))?\.(\w+)\.(?:class|style)\b/)?.[1]
    if (dotted && keys.has(dotted)) return dotted
    for (const [, name] of code.matchAll(/\b(\w+)\b/g)) if (keyOf[name]) return keyOf[name]
  }
  return null
}

// Whether a `v-bind` object carries your `class`: `attrs` itself, or a copy that doesn't pick
// keys (`isTriggerAttr(key)`) or drop `class`.
function keepsClass(value, decls, depth = 0) {
  if (/^\$?attrs$/.test(value)) return true
  if (!/^\w+$/.test(value) || depth > 3) return false
  const body = decls[value] ?? ''
  if (
    /\bclass\s*:\s*_/.test(body) ||
    /omit\w*\(\s*\w+,\s*\[[^\]]*'class'/.test(body) ||
    /filter\(\(\[key\]\)\s*=>\s*\w+\(key\)\)/.test(body)
  )
    return false
  if (/\battrs\b/.test(body)) return true
  // A copy of another one (`useAttrListeners(el, () => panelOwnAttrs.value)`).
  const from = [...body.matchAll(/(?:\(\)\s*=>\s*(\w+)|\b(\w+)\.value)\b/g)].map(
    (m) => m[1] ?? m[2],
  )
  return from.some((name) => name !== value && decls[name] && keepsClass(name, decls, depth + 1))
}

// The tags a `<component :is>` can be: the strings the function it calls returns.
function tagsOf(is, decls) {
  const fn = is?.match(/(\w+)\((?:[\w.]+)\)\)?$/)?.[1]
  const body = (fn && decls[fn]) || ''
  const tags = [
    ...new Set([...`${body} ${is ?? ''}`.matchAll(/'([a-z][a-z0-9]*)'/g)].map((m) => m[1])),
  ]
  return tags.length ? { tags, as: /\.as\b/.test(body) } : null
}

const literalClass = (attrs) =>
  [...`${attr(attrs, 'class') ?? ''} ${attr(attrs, ':class') ?? ''}`.matchAll(/(ui-[\w-]+)/g)]
    .map((m) => m[1])
    .find((cls) => !cls.includes('--'))

function componentFiles(name) {
  const dir = join(COMPONENTS, name)
  const local = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.vue')) : []
  return Object.fromEntries(local.map((f) => [f.slice(0, -4), join(dir, f)]))
}
const INTERNAL = Object.fromEntries(
  readdirSync(join(COMPONENTS, 'internal'))
    .filter((f) => f.endsWith('.vue'))
    .map((f) => [f.slice(0, -4), join(COMPONENTS, 'internal', f)]),
)

/**
 * The tree for one component: nodes `{ key, tag, cls, slots, scoped, attrs, teleported, root,
 * component, children }`, with only parts, the elements around them and named elements kept.
 */
export function partTree(name) {
  const keys = keysOf(name)
  const pieces = componentFiles(name)
  const seen = new Set()
  // Parts its pieces read from the component (`ctx.branchPart` in Tree's rows).
  let shared = {}
  for (let pass = 0; pass < 2; pass++)
    for (const f of Object.values(pieces))
      shared = { ...shared, ...partNames(declarations(read(f)).decls, keys, shared) }
  // A getter handed to the pieces (`get branchPart() { return uiParts.value.branch }`).
  for (const f of Object.values(pieces))
    for (const [, name, key] of read(f).matchAll(
      /get (\w+)\(\)\s*\{\s*return \w+(?:\.value)?\.(\w+)\b/g,
    ))
      if (keys.has(key)) shared[name] ??= key
  // The part classes `useOwnerScope` stamps inside its overlay, and each part's own class.
  const stampedCls = new Set()
  const clsOf = {}
  for (const f of Object.values(pieces)) {
    const { script } = declarations(read(f))
    for (const [, args] of script.matchAll(/useOwnerScope\(([\s\S]*?)\)\s*\n/g))
      for (const [, list] of args.matchAll(/'(\.[^']+)'/g))
        for (const cls of list.split(',')) stampedCls.add(cls.trim().slice(1))
  }

  function build(file, ctx) {
    if (seen.has(file)) return []
    seen.add(file)
    const source = read(file)
    const { script, decls } = declarations(source)
    const keyOf = partNames(decls, keys, shared)
    // One computed of every part (`navButton: resolveUiPart(cx, ui?.button, …)`): its names map
    // back to their `ui` key.
    for (const [, alias, key] of script.matchAll(/(\w+):\s*resolveUiPart\(\s*\w+,\s*ui\?\.(\w+)/g))
      if (keys.has(key) && !keys.has(alias)) keyOf[alias] ??= key
    for (const [, key, cls] of script.matchAll(PART_CLASS)) clsOf[key] ??= cls
    // Refs `useOwnerScope` stamps with your scoped-CSS id.
    const refName = {}
    for (const [, v, r] of script.matchAll(
      /const (\w+) = useTemplateRef(?:<[^>]*>)?\('([\w-]+)'\)/g,
    ))
      refName[v] = r
    const stamped = new Set()
    // And the outer element of a multi-root one, which `useRootScope` stamps the same way.
    const owner = [...script.matchAll(/use(?:Owner|Root)Scope\(([\s\S]*?)\)\s*\n/g)]
      .map((m) => m[1])
      .join(' ')
    for (const [, v] of owner.matchAll(/\(\)\s*=>\s*(\w+)\.value/g)) {
      // `el`, a computed of a component ref (`inputRef.value?.el`): that ref's element.
      const via = decls[v]?.match(/\b(\w+)\.value\b/)?.[1]
      stamped.add(refName[v] ?? (via && refName[via]) ?? v)
    }
    const asDefault = script.match(/\bas:\s*'([\w-]+)'/)?.[1] ?? 'component'
    const noInherit = /inheritAttrs:\s*false/.test(script)
    const tree = parseTemplate(source)

    // v-if / v-else chains count as one root; keep the branch with the most parts.
    const count = (n) =>
      (partOf(n.attrs, keyOf, keys) ? 1 : 0) + n.children.reduce((s, c) => s + count(c), 0)
    const keysIn = (n, out = new Set()) => {
      const k = partOf(n.attrs, keyOf, keys)
      if (k) out.add(k)
      for (const c of n.children) keysIn(c, out)
      return out
    }
    // Each branch of a chain that shows a part the bigger ones don't (MenuList's separator and
    // item rows); a smaller copy of a bigger branch (Button without its badge wrapper) folds away.
    function chains(children) {
      const groups = []
      for (const child of children) {
        const cond = conditional(child.attrs)
        if (cond === 'else' && groups.length && groups.at(-1).open) groups.at(-1).nodes.push(child)
        else groups.push({ open: cond === 'if', nodes: [child] })
      }
      return groups.flatMap(({ nodes }) => {
        const kept = []
        // Most parts first; on a tie the later branch (the `v-else`, the usual case).
        const isEl = (n) => (/^(slot|template)$/.test(n.tag) ? 0 : 1)
        const order = nodes
          .map((n, i) => [n, i])
          .sort(([a, i], [b, j]) => count(b) - count(a) || isEl(b) - isEl(a) || j - i)
        // A `<slot v-if>` beside a copy of its own fallback (`<template v-else>`): the slot, which names it.
        if (nodes.length === 2 && nodes[0].tag === 'slot' && count(nodes[0]) >= count(nodes[1]))
          order.sort(([, i], [, j]) => i - j)
        for (const [n] of order) {
          const own = keysIn(n)
          if (kept.some((k) => [...own].every((key) => keysIn(k).has(key)))) continue
          kept.push(n)
        }
        if (kept.length < nodes.length && kept.length === 1)
          kept[0].onlyWhen = attr(kept[0].attrs, 'v-if')
        return nodes.filter((n) => kept.includes(n))
      })
    }
    let top = chains(tree.children)
    // A root `<Transition>` renders its child as the root.
    while (top.length === 1 && /^(Transition|BaseTransition|KeepAlive)$/.test(top[0].tag))
      top = chains(top[0].children)
    const single = top.length === 1 && top[0].tag !== 'Teleport' ? top[0] : null
    // The element your attributes land on: the single root, else the first one outside a Teleport.
    const mainRoot =
      single ?? top.find((n) => !/^(Teleport|template|slot|input)$/.test(n.tag) && !INTERNAL[n.tag])

    function walk(node, state) {
      const { tag, attrs } = node
      if (tag === 'Teleport')
        return node.children.flatMap((c) =>
          walk(c, { ...state, teleported: true, first: true, overlay: true }),
        )
      if (tag === 'slot') {
        const slotName = attr(attrs, 'name') ?? 'default'
        const fallback = chains(node.children).flatMap((c) => walk(c, { ...state, first: false }))
        return [{ slot: slotName }, ...fallback]
      }
      if (PASS.test(tag) || (tag === 'TransitionGroup' && !attr(attrs, 'tag')))
        return chains(node.children).flatMap((c) => walk(c, state))
      const isRoot = state.root && node === mainRoot
      const key = partOf(attrs, keyOf, keys)
      const isComponent = /^[A-Z]/.test(tag) && tag !== 'TransitionGroup'
      const inner = isComponent ? (pieces[tag] ?? INTERNAL[tag]) : null
      // What this template hands a child component, slot by slot (`<template #trigger>`).
      const groups = []
      if (isComponent) {
        const into = {}
        for (const c of node.children) {
          const slotName =
            c.tag === 'template'
              ? (c.attrs.match(/(?:^|\s)(?:#|v-slot:)([\w-]+)/)?.[1] ??
                // A bare `<template v-for>` is default-slot content; `#[name]` can't be read.
                (/(?:^|\s)(?:#|v-slot)/.test(c.attrs) ? null : 'default'))
              : 'default'
          if (!slotName) continue
          // An overlay renders all but its trigger in its teleported panel.
          const overlay = state.overlay || (OVERLAY.test(tag) && slotName !== 'trigger')
          const kids = (c.tag === 'template' ? chains(c.children) : [c]).flatMap((k) =>
            walk(k, { ...state, root: false, first: false, overlay }),
          )
          ;(into[slotName] ??= []).push(...kids)
        }
        for (const [slotName, kids] of Object.entries(into))
          if (kids.length)
            groups.push({
              group: slotName,
              slots: kids.filter((k) => k.slot).map((k) => k.slot),
              children: kids.filter((k) => !k.slot),
            })
      }
      if (inner && tag !== name && !key) {
        // A piece of its own (an option list): its parts are this component's, and what this
        // template gives its slots goes where the piece renders them.
        const sub = build(inner, { root: false, overlay: state.overlay }).map((n) => ({
          ...n,
          teleported: n.teleported || (state.teleported && state.first),
        }))
        const place = (nodes, g) => {
          for (const n of nodes) {
            if (n.slots?.includes(g.group)) {
              // The piece's slot is filled here: what shows is the slots of yours inside it.
              n.slots = [...new Set([...n.slots.filter((slot) => slot !== g.group), ...g.slots])]
              n.children.push(...g.children)
              return true
            }
            if (place(n.children ?? [], g)) return true
          }
          return false
        }
        for (const g of groups) {
          // A slot the piece also renders bare, beside its own parts (Menu's rows outside a group):
          // what it's given sits at the piece's own level.
          const bare = sub.findIndex((n) => n.slot === g.group)
          if (bare >= 0) sub.splice(bare, 1, ...g.slots.map((slot) => ({ slot })), ...g.children)
          else if (!place(sub, g)) sub.push(g)
        }
        return sub
      }
      const ref = attr(attrs, 'ref')
      const vbind = attr(attrs, 'v-bind') ?? ''
      const out = {
        key,
        tag: isComponent
          ? `<${tag}>`
          : tag === 'TransitionGroup'
            ? (attr(attrs, 'tag') ?? attr(attrs, ':tag')?.match(/'(\w+)'/)?.[1] ?? 'span')
            : tag === 'component'
              ? /\bas\)|props\.as\b/.test(attr(attrs, ':is') ?? '')
                ? asDefault
                : `component :is="${attr(attrs, ':is')}"`
              : tag,
        cls:
          literalClass(attrs) ??
          // `:class="controlClass"`: the class a computed of its own returns.
          (/^\w+$/.test(attr(attrs, ':class') ?? '') && !key
            ? literalClass(
                `class="${decls[attr(attrs, ':class')]?.match(/'(ui-[\w-]+)'/)?.[1] ?? ''}"`,
              )
            : undefined),
        is: tag === 'component' ? tagsOf(attr(attrs, ':is'), decls) : null,
        type: attr(attrs, 'type'),
        component: isComponent && tag !== 'TransitionGroup' ? tag : null,
        root: isRoot,
        teleported: state.teleported && state.first,
        scoped:
          (isRoot && !!single) ||
          !!(ref && stamped.has(ref)) ||
          !!(state.overlay && key && stampedCls.has(clsOf[key])),
        onlyWhen: node.onlyWhen,
        attrs:
          (isRoot && !noInherit) ||
          /\$attrs\.class/.test(attr(attrs, ':class') ?? '') ||
          keepsClass(vbind, decls) ||
          /\battrs\.class\b/.test(
            Object.entries(keyOf)
              .filter(([, k]) => k === key)
              .map(([n]) => decls[n])
              .join(''),
          ),
        children: [],
      }
      const kids = isComponent
        ? groups
        : chains(node.children).flatMap((c) => walk(c, { ...state, root: false, first: false }))
      // A slot of yours it only forwards (`<template #item><slot name="item" /></template>`) is
      // listed on the component, not as a group of its own.
      const forwarded = kids.filter((k) => k.group && !k.children.length)
      out.slots = [
        ...kids.filter((k) => k.slot).map((k) => k.slot),
        ...forwarded.flatMap((k) => k.slots),
      ]
      out.children = kids.filter((k) => !k.slot && !forwarded.includes(k))
      // Keep parts, components, inputs and the named elements around them; fold the rest away.
      const keep =
        out.key ||
        out.root ||
        out.teleported ||
        out.scoped ||
        out.component ||
        /^(input|textarea|select)$/.test(out.tag) ||
        (out.cls && (out.children.length || out.slots.length))
      if (!keep) return [...out.slots.map((slot) => ({ slot })), ...out.children]
      return [out]
    }
    return top
      .flatMap((n) =>
        walk(n, { root: ctx.root, teleported: false, first: false, overlay: !!ctx.overlay }),
      )
      .filter((n) => !n.slot)
  }

  const main = componentFiles(name)[name] ?? join(COMPONENTS, name, `${name}.vue`)
  // A slot only passed through at the top (Menu's to its panel), with nothing around it, adds no line.
  return build(main, { root: true }).filter((n) => !(n.group && !n.children.length))
}

// A wrapper (Drawer is a Dialog) whose root is another component: that one's tree under it.
function expand(nodes, depth = 0) {
  return nodes.map((n) => {
    if (n.root && n.component && depth < 3) {
      const inner = expand(partTree(n.component), depth + 1)
      // Its root is only scoped when this one's is (Combobox renders an Input among other roots).
      const sole = n.scoped
      const strip = (c) => ({ ...c, attrs: false, children: c.children.map(strip) })
      // An overlay's parts behind a slot it leaves empty don't render (BottomSheet fills no `#header`).
      const filled = new Set([...(n.slots ?? []), ...n.children.map((g) => g.group)])
      const own = (list) =>
        list.flatMap((c) =>
          c.slots?.length && !c.slots.some((x) => filled.has(x))
            ? []
            : [{ ...c, children: own(c.children ?? []) }],
        )
      const nodes = (OVERLAY.test(n.component) ? own(inner) : inner).map((c) =>
        sole ? c : c.root ? { ...strip(c), scoped: false, attrs: n.attrs, via: n.component } : c,
      )
      // What it renders into the inner one's slots (CommandPalette's list in Dialog's body).
      const place = (list, g) =>
        list.some((c) => {
          if (c.slots?.includes(g.group)) {
            c.slots = [...c.slots.filter((x) => x !== g.group), ...g.slots]
            c.children = [...c.children, ...expand(g.children, depth)]
            return true
          }
          return place(c.children ?? [], g)
        })
      for (const g of n.children) if (g.group && !place(nodes, g)) nodes.push(g)
      if (inner.length) return { wraps: n.component, nodes }
    }
    return { ...n, children: expand(n.children, depth) }
  })
}

function line(n) {
  const bits = []
  bits.push(n.key ? `\`${n.key}\`` : '(no `ui` key)')
  let tag = n.component ? `\`${n.tag}\`` : `\`<${n.tag ?? 'component'}>\``
  if (n.is) tag = n.is.tags.map((t) => `\`<${t}>\``).join(' or ') + (n.is.as ? ' (its `as`)' : '')
  if (n.tag === 'input' && n.type && !n.type.includes('{')) tag = `\`<input type="${n.type}">\``
  bits.push(n.cls && !n.component ? `${tag} \`.${n.cls}\`` : tag)
  const notes = []
  if (n.root) notes.push(n.via ? `root (a \`<${n.via}>\`)` : 'root')
  if (n.teleported) notes.push('teleported to `body`')
  if (n.scoped) notes.push('takes a plain scoped class')
  if (n.attrs) notes.push('gets your `class`')
  if (n.onlyWhen && n.onlyWhen.length < 60) notes.push(`only when \`${n.onlyWhen}\``)
  if (n.slots?.length) notes.push(n.slots.map((s) => `#${s}`).join(', '))
  return `${bits.join(' ')}${notes.length ? `: ${notes.join(', ')}` : ''}`
}

function lines(nodes, depth = 0) {
  return nodes.flatMap((n) =>
    n.wraps
      ? lines(n.nodes, depth)
      : n.group
        ? [
            `${'  '.repeat(depth)}- into its \`#${n.group}\`${n.slots.length ? `: ${n.slots.map((x) => `#${x}`).join(', ')}` : ''}`,
            ...lines(n.children, depth + 1),
          ]
        : [`${'  '.repeat(depth)}- ${line(n)}`, ...lines(n.children, depth + 1)],
  )
}

/** The "Parts" section for a component page, or '' when it has no parts. */
export function partsSection(name, level = 2) {
  if (!existsSync(join(COMPONENTS, name))) return ''
  const tree = expand(partTree(name))
  if (!tree.length) return ''
  const keyed = (nodes) =>
    nodes.some((n) => n.key || n.component || keyed(n.children ?? n.nodes ?? []))
  if (!keyed(tree)) return ''
  const rendered = lines(tree)
  const wraps = tree.length === 1 && tree[0].wraps
  for (const n of tree) if (wraps && n.nodes) for (const c of n.nodes) delete c.via
  const scoped = rendered.some((l) => l.includes('takes a plain scoped class'))
  return (
    `${'#'.repeat(level)} Parts\n\n` +
    (wraps ? `It renders a \`<${wraps}>\` and passes \`ui\` on to it. ` : '') +
    'Each `ui` key, its element and what sits inside it. ' +
    (scoped
      ? 'Only the parts marked "takes a plain scoped class" carry your scoped-CSS id; every other part needs `:deep()` from an element of yours around it.'
      : 'No part carries your scoped-CSS id: style them with `:deep()` from an element of yours around the component.') +
    '\n\n' +
    rendered.join('\n') +
    '\n'
  )
}

// --- CSS variables ---

const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const withoutComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
// Variables the library sets from script (a dial's rotation, a tree row's depth): plumbing, not yours.
const SET_IN_SCRIPT = (() => {
  const out = new Set()
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, f.name)
      if (f.isDirectory()) walk(path)
      else if (/\.(vue|ts)$/.test(f.name) && !/\.test\./.test(f.name)) {
        const code = withoutComments(read(path).replace(/<style[\s\S]*?<\/style>/g, ''))
        for (const m of code.matchAll(/['"](--ui-[\w-]+)['"]/g)) out.add(m[1])
      }
    }
  }
  walk(join(COMPONENTS, '..'))
  return out
})()

/** The component's own `--ui-<name>-*` variables: name, default, and the sentence that documents it. */
export function cssVarsOf(name) {
  const dir = join(COMPONENTS, name)
  // Its prop types too (`tooltipTypes.ts`), where a variable's sentence can live.
  const types = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('Types.ts')) : []
  const sources = [...Object.values(componentFiles(name)), ...types.map((f) => join(dir, f))]
    .map(read)
    .join('\n')
  // Its own sheet and the shared ones it imports (Tooltip's look lives in shared/tooltip.css).
  const sheets = new Set([join(COMPONENTS, name, `${name}.css`)])
  for (const [, path] of sources.matchAll(/import '(\.\.?\/[^']+\.css)'/g))
    sheets.add(join(COMPONENTS, name, path))
  const css = [...sheets].map(read).join('\n')
  if (!css) return []
  const prefix = `--ui-${kebab(name).replace(/-host$/, '')}-`
  const docs = sources + css
  const out = new Map()
  const bare = withoutComments(css)
  for (const [, v] of bare.matchAll(/(--ui-[\w-]+)/g)) {
    if (!v.startsWith(prefix) || v.endsWith('-') || SET_IN_SCRIPT.has(v) || out.has(v)) continue
    const values = new Set(
      [...bare.matchAll(new RegExp(`${v}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1].trim()),
    )
    // Fallbacks set per size rule (a padding by size) say so, as several declared values do.
    const fallbacks = new Set()
    for (const m of bare.matchAll(
      new RegExp(`var\\(\\s*${v}\\s*,\\s*([^;]+?)\\)\\s*(?:-|\\+|;|\\))`, 'g'),
    )) {
      const open = bare.lastIndexOf('{', m.index)
      const selector = bare.slice(bare.lastIndexOf('}', open) + 1, open)
      if (/--(xs|sm|md|lg|xl)\b/.test(selector)) fallbacks.add(m[1].trim())
    }
    const declared =
      values.size > 1
        ? 'several, by variant or state'
        : fallbacks.size > 1
          ? 'several, by size'
          : [...values][0]
    const plain = values.size > 1 || fallbacks.size > 1
    let fallback
    const use = bare.indexOf(`var(${v},`) + 1 || bare.search(new RegExp(`var\\(\\s*${v}\\s*,`)) + 1
    if (use > 0) {
      let i = bare.indexOf(',', use) + 1
      let depth = 1
      let j = i
      for (; j < bare.length && depth; j++) depth += bare[j] === '(' ? 1 : bare[j] === ')' ? -1 : 0
      fallback = bare.slice(i, j - 1)
    }
    const sentence = docs
      .match(new RegExp(`([^.*\\n]*\`${v}\`[^.\\n]*\\.)`))?.[1]
      ?.replace(/^[\s/*]+/, '')
      .trim()
    out.set(v, {
      name: v,
      default: (declared ?? fallback)?.replace(/\s+/g, ' ').trim(),
      plain,
      description: sentence ?? '',
    })
  }
  return [...out.values()]
}

/** The "CSS variables" section for a component page, or '' when it has none. */
export function cssVarsSection(name, level = 2) {
  const vars = cssVarsOf(name)
  if (!vars.length) return ''
  const cell = (s) => (s ?? '').replace(/\|/g, '\\|')
  return (
    `${'#'.repeat(level)} CSS variables\n\n` +
    'Set them on the component (its `class` or `ui.root`) or any element around it.\n\n' +
    'Variable | Default | Description\n--- | --- | ---\n' +
    vars
      .map(
        (v) =>
          `\`${v.name}\` | ${v.plain ? v.default : v.default ? `\`${cell(v.default)}\`` : 'unset'} | ${cell(v.description)}`,
      )
      .join('\n') +
    '\n'
  )
}
