#!/usr/bin/env node
// Generates vapor-ui/src/generated/*.vue from ui/src/components/ (add name to COMPONENTS, run pnpm build)

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  existsSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'
import { COMPONENTS, OWN_ENTRY } from './component-names.mjs'
import { collectBarrelEntries } from './collect-barrel-entries.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UI_SRC_DIR = join(__dirname, '../ui/src')
const UI_COMPONENTS_DIR = join(__dirname, '../ui/src/components')
const UI_INDEX_PATH = join(__dirname, '../ui/src/index.ts')

// Modules the vdom build ships as their own files. Vapor components import these by path and the
// Vapor build points them at the vdom files, so both builds share one copy.
const SHARED_MODULES = new Set([
  ...Object.keys(collectBarrelEntries(UI_INDEX_PATH, UI_SRC_DIR)),
  // Shared but not public (src/internal.ts).
  ...Object.keys(collectBarrelEntries(join(UI_SRC_DIR, 'internal.ts'), UI_SRC_DIR)),
  // vael-ui/motion.
  ...Object.keys(collectBarrelEntries(join(UI_SRC_DIR, 'motion/index.ts'), UI_SRC_DIR, 'motion/')),
])
// Stateless helpers each build may bundle on its own.
const PER_BUILD_MODULES = new Set([
  'composables/vaporAttrs',
  // Tour provides, Popover injects: always the same build's pair.
  'composables/anchorGlideKey',
  'motion/transitionProps',
  // Once per build: each compiles its own panels.
  'composables/warmFirst',
  'components/internal/statusIcons',
  'motion/ids',
  'motion/springTokens',
  'themeParts',
  'themeExtras',
  'themeExtrasLazy',
  'composables/useLazySortable',
  'composables/panelWidth',
  'composables/safeAttrs',
  'cssSafety',
  'composables/valueSwap',
  'composables/useFocusableScroller',
  'composables/selectGroups',
  'composables/selectSections',
  'composables/dragDom',
  'composables/listScroll',
  'composables/useRememberedSelection',
  'composables/useVirtualTree',
  'composables/lazyVirtualTree',
  'composables/lazyVirtualizer',
  'composables/indicatorStretch',
  'composables/dateText',
  'composables/stepMath',
  'composables/tableSort',
  'composables/tableState',
  'composables/treeCheck',
  'composables/treeFlatten',
  'composables/cascadePaths',
  'composables/useFormReset',
  'composables/autofocusOnMount',
  'composables/useServerStamp',
  'motion/springNames',
  'motion/freshFrame',
  'composables/useEasedHeight',
  'composables/listen',
  'composables/watchRendered',
  'composables/perRender',
  'composables/useModelProp',
  'composables/sidewaysWheel',
  'motion/later',
  'composables/useSegmentDrag',
  'composables/useFold',
  'components/Dialog/dialogTypes',
  'components/Menu/menuTypes',
  'components/Accordion/accordionTypes',
  'components/Chip/chipTypes',
  'components/RadioGroup/radioGroupTypes',
  'components/Tree/treeTypes',
  'components/Popover/popoverTypes',
  'components/Tooltip/tooltipTypes',
  'composables/tourGlide',
  'composables/useChipRowWidth',
  'composables/useChipTransition',
  'composables/useSelectPanelMotion',
  'composables/useTooltipMotion',
  'composables/useMessageMotion',
  'composables/useIndicatorMotion',
  'composables/componentHaptic',
  'composables/lazyParts',
  'composables/lazyComponent',
  'composables/sortableSettle',
  'composables/sortableAutoScroll',
  'composables/useActiveDescendant',
  'composables/buttonGroup',
  'composables/loaderType',
  'composables/numberParts',
  'composables/cachedNumberFormat',
  'composables/useTextOverlay',
  'composables/watchResize',
  'motion/styleHolder',
  'motion/holdStyle',
  'motion/hook',
  'components/Chart/chartData',
  'components/Chart/types/index',
])
const OUT_DIR = join(__dirname, '../vapor-ui/src/generated')

// Only changed files are written and only files no longer produced are removed, so a running
// `tsdown --watch` on the Vapor build sees real edits instead of a deleted and recreated folder.
const written = new Set()
function writeIfChanged(path, content) {
  written.add(path)
  if (existsSync(path) && readFileSync(path, 'utf8') === content) return
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}
function removeStale(dir) {
  for (const entry of readdirSync(dir, { recursive: true })) {
    const path = join(dir, String(entry))
    if (statSync(path).isFile() && !written.has(path)) rmSync(path)
  }
}

// Some components have migrated from a flat `<Name>.vue` to a folder
// (`<Name>/<Name>.vue`, CSS split out per-component — see
// components/Button/, ButtonGroup/, Loader/, PullToRefresh/). Resolves a
// bare requested name to whichever layout actually exists on disk, so this
// script keeps working through an incremental, component-by-component
// migration rather than needing every component moved at once.
function resolveModuleId(name) {
  if (existsSync(join(UI_COMPONENTS_DIR, name, `${name}.vue`))) return `${name}/${name}`
  return name
}

// Base names the script can rewrite to vael-ui, regardless of how many
// '../' precede them — internal/*.vue components sit one directory deeper
// than top-level components, so their imports are '../../composables/...'
// rather than '../composables/...'.
const REWRITABLE_BASENAMES = [
  'composables/',
  'motion/',
  'classes',
  'theme',
  'messages',
  'directives/',
  'ssr',
  'config',
]

function isRewritable(specifier) {
  const stripped = specifier.replace(/^(\.\.\/)+/, '')
  return REWRITABLE_BASENAMES.some((base) => stripped.startsWith(base))
}

function collectPublicExports(indexSource) {
  const names = new Set()
  const re = /export\s+(?:type\s+)?\{([^}]+)\}\s+from/g
  let match
  while ((match = re.exec(indexSource))) {
    for (const raw of match[1].split(',')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      // `a as b` exports local name b that import sites use
      const asMatch = trimmed.match(/\bas\s+(\S+)/)
      names.add(asMatch ? asMatch[1] : trimmed)
    }
  }
  return names
}

// A component's own .vue file can export more than its default (e.g. Tree.vue's
// findTreeNode/findTreeParent/removeTreeNode, alongside `export default`). The
// barrel's `export * from './X.vue'` below is meant to carry those through, but
// tsdown's own bundling doesn't reliably resolve a wildcard re-export for plain
// function/const exports the way it does for the default — silently dropping
// them from the final dist barrel with no build error. Listing them explicitly
// here, the same way collectNonComponentExports already does for composables,
// is what actually makes them survive.
function collectComponentExtraExports(indexSource) {
  const byModuleId = new Map() // moduleId ('Tree/Tree') -> Set<name>
  const re = /export\s+\{([^}]+)\}\s+from\s+'\.\/components\/([^']+)\.vue'/g
  let match
  while ((match = re.exec(indexSource))) {
    const [, namedClause, moduleId] = match
    const names = new Set()
    for (const raw of namedClause.split(',')) {
      const trimmed = raw.trim()
      if (!trimmed || /^default(\s+as\s+\S+)?$/.test(trimmed)) continue
      const asMatch = trimmed.match(/\bas\s+(\S+)/)
      names.add(asMatch ? asMatch[1] : trimmed)
    }
    if (names.size > 0) byModuleId.set(moduleId, names)
  }
  return byModuleId
}

// Handled elsewhere: the vTooltip/vScrollMask alias lines and generateConfirmActionSource below.
const NON_COMPONENT_EXPORTS_EXCLUDED = new Set([
  'vTooltip',
  'vScrollMask',
  'vTooltipVapor',
  'vScrollMaskVapor',
  'vDraggable',
  'vDraggableVapor',
  'vAnimate',
  'vAnimateVapor',
  'vHoverIndicator',
  'vHoverIndicatorVapor',
  'vTruncate',
  'vTruncateVapor',
  'confirmAction',
])

// Grouped by specifier, not flattened to one 'vael-ui' re-export — that would be
// circular now that vael-ui's own root has a `vapor` condition pointing back here.
function collectNonComponentExports(indexSource) {
  const groups = new Map() // specifier -> { values: Set, types: Set }
  const re = /export\s+(type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'/g
  let match
  while ((match = re.exec(indexSource))) {
    const [, typeOnly, namedClause, specifier] = match
    if (specifier.endsWith('.vue')) continue // component export, handled separately
    let group = groups.get(specifier)
    if (!group) {
      group = { values: new Set(), types: new Set() }
      groups.set(specifier, group)
    }
    for (const raw of namedClause.split(',')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      const isTypeMember = typeOnly || trimmed.startsWith('type ')
      const name = trimmed.replace(/^type\s+/, '')
      const asMatch = name.match(/\bas\s+(\S+)/)
      const exported = asMatch ? asMatch[1] : name
      if (NON_COMPONENT_EXPORTS_EXCLUDED.has(exported)) continue
      ;(isTypeMember ? group.types : group.values).add(exported)
    }
  }
  return groups
}

// Finds sibling .vue imports (not composables or third-party). `fromId` is
// the importing module's own id (e.g. 'Message/Message' or 'Select') so
// './' and '../' specifiers resolve against its real directory — a
// folder-nested component reaching a top-level internal/ helper writes
// '../internal/LoaderMark.vue', not './internal/LoaderMark.vue'.
function findSiblingModuleIds(source, fromId) {
  const ids = new Set()
  // Static (`from './X.vue'`) and lazy (`import('./X.vue')`) alike: a lazy one still ships.
  const re = /(?:from\s+|import\(\s*)'(\.\.?\/[^']+)\.vue'/g
  const fromDir = dirname(fromId) // 'Message/Message' -> 'Message'; 'Select' -> '.'
  let match
  while ((match = re.exec(source))) {
    ids.add(join(fromDir, match[1])) // join() normalizes away the '../'
  }
  return ids
}

// BFS pulls in transitive deps so DataTable includes Button, Checkbox, etc.
function resolveDependencyGraph(requested) {
  const resolved = requested.map(resolveModuleId)
  const toGenerate = new Set(resolved)
  const queue = [...resolved]
  while (queue.length > 0) {
    const id = queue.shift()
    const source = readFileSync(join(UI_COMPONENTS_DIR, `${id}.vue`), 'utf8')
    for (const dep of findSiblingModuleIds(source, id)) {
      if (!toGenerate.has(dep)) {
        toGenerate.add(dep)
        queue.push(dep)
      }
    }
  }
  return toGenerate
}

// Mirrors each CSS side-effect import into OUT_DIR (relative to
// UI_COMPONENTS_DIR, the same root OUT_DIR itself mirrors) and rewrites the
// import line to match, so vapor's build gets the exact same per-component
// CSS-splitting the vdom tsdown build already does. The resolution is
// anchored to the CSS file's own absolute location, not the importing file's
// original directory.
function copyCssImports(source, origFileDir, outFileDir) {
  const importLineRe = /^import\s+'([^']+\.css)'\s*$/gm
  return source.replace(importLineRe, (_full, relPath) => {
    const absSrc = resolve(origFileDir, relPath)
    // Outside components (motion's timing.css): the original, so every build shares one file.
    const absOut = relative(UI_COMPONENTS_DIR, absSrc).startsWith('..') ? absSrc : copyCss(absSrc)
    let newRel = relative(outFileDir, absOut).split('\\').join('/')
    if (!newRel.startsWith('.')) newRel = `./${newRel}`
    return `import '${newRel}'`
  })
}

// Any @imports point back at the originals from the copy.
function copyCss(absSrc) {
  const absOut = join(OUT_DIR, relative(UI_COMPONENTS_DIR, absSrc))
  const css = readFileSync(absSrc, 'utf8').replace(
    /^@import\s+'(\.[^']+\.css)'/gm,
    (_full, relPath) =>
      `@import '${relative(dirname(absOut), resolve(dirname(absSrc), relPath))
        .split('\\')
        .join('/')}'`,
  )
  writeIfChanged(absOut, css)
  return absOut
}

// vdom skips <Transition>'s functional instance with BaseTransition; Vapor compiles <Transition> itself.
function restoreTransition(source) {
  return source
    .replace(/<BaseTransition\b/g, '<Transition')
    .replace(/<\/BaseTransition>/g, '</Transition>')
    .replace(/\btransitionProps\(/g, 'mergeTransitionProps(')
    .replace(/import \{ transitionProps \} from/, 'import { mergeTransitionProps } from')
    .replace(/(import \{[^}]*?)\bBaseTransition,\s*/, '$1')
}

// Vapor ignores v-memo and warns about it at build time, so the copies drop it.
function stripVMemo(source) {
  return source.replace(/\s+v-memo="[^"]*"/g, '')
}

// vdom skips a slot's fragment with `<slot v-if="$slots.x">…</slot><template v-else>…</template>`;
// in Vapor that v-if costs more memory than the slot's own fallback, so the copies keep the slot.
function collapseSlotFallbacks(source) {
  return source.replace(
    /<slot\s+v-if="\$slots(?:\.[\w]+|\['[\w-]+'\])"(\s[^>]*?)?>((?:(?!<\/?slot)[\s\S])*?)<\/slot\s*>\s*<(template|span|svg)\s+v-else\b[\s\S]*?<\/\3>/g,
    (_full, attrs = '', fallback) => `<slot${attrs}>${fallback}</slot>`,
  )
}

// The usual tag of each `<component :is>`, by file and `:is` expression: [tag, when it's that tag].
const NATIVE_TAGS = {
  'Button/Button': { 'nativeTag(as)': ['button', "as === 'button'"] },
  'Card/Card': { 'nativeTag(as)': ['div', "as === 'div'"] },
  'BreadcrumbItem/BreadcrumbItem': { 'nativeTag(as)': ['a', "as === 'a'"] },
  'MenuList/MenuList': {
    'nativeTag(props.as)': ['nav', "props.as === 'nav'"],
    'nativeTag(tagOf(row.entry))': ['button', "tagOf(row.entry) === 'button'"],
  },
  'Menu/MenuPanel': { 'nativeTag(tagOf(entry))': ['button', "tagOf(entry) === 'button'"] },
  'Stepper/Stepper': { "nativeTag(clickable ? 'button' : 'div')": ['button', 'clickable'] },
  'AccordionItem/AccordionItem': { 'headingTag()': ['h3', "headingTag() === 'H3'"] },
}

// Vapor mounts `<component :is>` through its component path even for a plain tag: the copies give
// the usual tag its own static branch and keep `<component>` for the rest.
function splitNativeTags(source, moduleId) {
  const tags = NATIVE_TAGS[moduleId]
  if (!tags) return source
  const used = new Set()
  const split = (source) => {
    const open = /<component\s+(?:[^>"]|"[^"]*")*?:is="([^"]+)"(?:[^>"]|"[^"]*")*>/g
    let out = ''
    let last = 0
    for (let m; (m = open.exec(source));) {
      const entry = tags[m[1]]
      if (!entry) continue
      const [tag, when] = entry
      used.add(m[1])
      // Its closing tag, counting nested <component>s.
      const re = /<component\b(?:[^>"]|"[^"]*")*?(\/?)>|<\/component\s*>/g
      re.lastIndex = m.index + m[0].length
      let depth = 1
      let close
      while (depth && (close = re.exec(source)))
        depth += close[0][1] === '/' ? -1 : close[1] === '/' ? 0 : 1
      if (depth) throw new Error(`${moduleId}: unclosed <component>`)
      const inner = split(source.slice(m.index + m[0].length, close.index))
      let attrs = m[0].slice('<component'.length, -1).replace(/\s+:is="[^"]*"/, '')
      if (/\sv-for=/.test(attrs)) throw new Error(`${moduleId}: v-for on a split <component>`)
      // Its own v-if / v-else goes into the pair, one flat chain: in a wrapper, Vue's server compiler
      // drops a root's inherited attributes, a parent's scoped styles among them.
      let [first, second] = [`v-if="${when}"`, 'v-else']
      attrs = attrs.replace(
        /\s+(?:(v-(?:else-)?if)="([^"]*)"|v-else)(?=[\s/>]|$)/,
        (_full, dir, test) => {
          first = dir ? `${dir}="(${test}) && ${when}"` : `v-else-if="${when}"`
          second = dir ? `v-else-if="${test}"` : 'v-else'
          return ''
        },
      )
      out +=
        source.slice(last, m.index) +
        `<${tag} ${first}${attrs}>${inner}</${tag}>` +
        `<component :is="${m[1]}" ${second}${attrs}>${inner}</component>`
      last = close.index + close[0].length
      open.lastIndex = last
    }
    return out + source.slice(last)
  }
  const out = split(source)
  for (const is of Object.keys(tags))
    if (!used.has(is)) throw new Error(`${moduleId}: no <component :is="${is}"> to split`)
  return out
}

// A VDOM async wrapper around a Vapor component renders nothing and hides its ref; Vapor has its own.
// Attrs spreads Vapor patches on their own (composables/vaporAttrs.ts), by file. The spread must
// leave out class, style and the element's own listeners: Vue merges those, the directive doesn't.
const ATTR_SPREADS = {
  'Input/Input': ['restAttrs()'],
  'Textarea/Textarea': ['restAttrs()'],
  'CascadeSelect/CascadeSelect': ['restAttrs'],
}

// `v-bind="x"` on an element with bindings of its own becomes `v-spread-attrs.<own keys>="x"`.
function spreadAttrs(source, moduleId) {
  const spreads = ATTR_SPREADS[moduleId]
  if (!spreads) return source
  for (const name of spreads) {
    const tagRe = new RegExp(
      `<([\\w-]+)((?:[^>"]|"[^"]*")*?)\\s+v-bind="${name.replace('()', '\\(\\)')}"((?:[^>"]|"[^"]*")*)>`,
    )
    const match = source.match(tagRe)
    if (!match) throw new Error(`${moduleId}: no v-bind="${name}" to patch on its own`)
    const [full, tag, before, after] = match
    // Bound before the spread, a key loses to it; the directive can't do that.
    if (/\s(?::|@|v-bind:|v-on:|v-model)[\w-]/.test(before)) {
      throw new Error(`${moduleId}: put v-bind="${name}" before the element's other bindings`)
    }
    if (/\sv-model\b/.test(after)) throw new Error(`${moduleId}: v-model beside v-bind="${name}"`)
    const own = new Set()
    // One attribute at a time, its quoted value consumed, so words inside values don't count.
    const attrRe = /\s+(@|:|v-bind:|v-on:)?([\w-]+)(?:\.[\w-]+)*(?:="[^"]*")?/g
    for (const [, prefix = '', key] of after.matchAll(attrRe)) {
      if (!prefix && key.startsWith('v-')) continue
      own.add(prefix === '@' || prefix === 'v-on:' ? `on${key}`.toLowerCase() : key.toLowerCase())
    }
    const modifiers = [...own].map((key) => `.${key}`).join('')
    source = source.replace(full, `<${tag}${before} v-spread-attrs${modifiers}="${name}"${after}>`)
  }
  return source.replace(
    /^(<script\s+setup(?:[^>"]|"[^"]*")*>)/m,
    `$1\nimport { vSpreadAttrs } from '../../composables/vaporAttrs'`,
  )
}

function useVaporAsync(source) {
  return source.replace(/import\s*\{([^}]*)\}\s*from\s*'vue'/, (full, names) =>
    full.replace(
      names,
      names.replace(
        /\bdefineAsyncComponent\b/,
        'defineVaporAsyncComponent as defineAsyncComponent',
      ),
    ),
  )
}

function injectVaporMarker(source, moduleId) {
  // Regex skips quoted values & uses multiline anchor to avoid matching comment prose
  const scriptSetupRe = /^<script\s+setup((?:[^>"]|"[^"]*")*)>/m
  const match = source.match(scriptSetupRe)
  if (!match) {
    throw new Error(`${moduleId}: no <script setup> block found — can't mark it vapor.`)
  }
  if (/\bvapor\b/.test(match[1])) return source // already marked
  return source.replace(scriptSetupRe, (full, attrs) => `<script setup${attrs} vapor>`)
}

// Local identifiers whose vapor-only implementation lives in a differently-named
// export, possibly from a different module than the vdom import site names —
// aliased so component templates/call sites need no changes. Value is
// [vaporExportName, sourceModulePath relative to ui/src].
const VAPOR_ALIASES = {
  vTooltip: ['vTooltipVapor', 'directives/vTooltip'],
  vScrollMask: ['vScrollMaskVapor', 'directives/vScrollMask'],
  vDraggable: ['vDraggableVapor', 'directives/vDraggable'],
  vAnimate: ['vAnimateVapor', 'motion/vAnimate'],
  vHoverIndicator: ['vHoverIndicatorVapor', 'directives/vHoverIndicator'],
  vTruncate: ['vTruncateVapor', 'directives/vTruncate'],
  // See useSlotRelay.ts: a plain functional component forwarding a captured
  // slot renders as [object Object] under vaporInteropPlugin
  // (https://github.com/vuejs/core/issues/15596) — the vapor build needs the
  // defineVaporComponent-wrapped variant instead.
  createSlotRelay: ['createSlotRelayVapor', 'composables/useSlotRelay'],
}

function relativeImportPath(specifier, fromDir = '') {
  const targetPath = join(UI_SRC_DIR, specifier)
  let relPath = relative(join(OUT_DIR, fromDir), targetPath).split('\\').join('/')
  if (!relPath.startsWith('.')) relPath = `./${relPath}`
  return relPath
}

function rewriteImports(source, moduleId) {
  const importLineRe = /^import\s+(type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'\s*$/gm
  return source.replace(importLineRe, (full, typeOnly, namedClause, specifier) => {
    // 'vue', third-party and sibling .vue/.css imports: untouched. A sibling module (Chart's
    // chartData) points at the source, like the folders above.
    const sibling = /^\.\.?\//.test(specifier) && !/\.(vue|css)$/.test(specifier)
    if (!isRewritable(specifier) && !sibling) return full

    const names = namedClause
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
    const localNames = names.map((n) => {
      const asMatch = n.match(/\bas\s+(\S+)/)
      return asMatch ? asMatch[1] : n.replace(/^type\s+/, '')
    })

    // vTooltip/vScrollMask/createSlotRelay etc. import their own file directly
    // — the barrel only exports them aliased (vTooltipVapor as vTooltip), not
    // under the raw name.
    const fromDir = dirname(moduleId)
    const directiveLines = []
    const otherNames = []
    for (let i = 0; i < names.length; i++) {
      const localName = localNames[i]
      const alias = VAPOR_ALIASES[localName]
      if (!alias) {
        otherNames.push(names[i])
        continue
      }
      const [vaporName, modulePath] = alias
      const importPath = relativeImportPath(modulePath, fromDir)
      directiveLines.push(
        `import ${typeOnly ?? ''}{${vaporName} as ${localName}} from '${importPath}'`,
      )
    }

    // Imported by source path, not through 'vael-ui': without the `vapor` condition that name is
    // the vdom build, and with it the Vapor build. The Vapor tsdown config turns these into
    // imports of the vdom build's own files, so both builds share one copy of their state.
    const lines = [...directiveLines]
    if (otherNames.length > 0) {
      // Forward slashes, as the module lists spell them, on Windows too.
      const sourcePath = relative(UI_SRC_DIR, resolve(UI_COMPONENTS_DIR, fromDir, specifier))
        .split('\\')
        .join('/')
      const typesOnly = typeOnly || otherNames.every((n) => n.startsWith('type '))
      if (!typesOnly && !SHARED_MODULES.has(sourcePath) && !PER_BUILD_MODULES.has(sourcePath)) {
        throw new Error(
          `${moduleId}: imports '${sourcePath}', which the vdom build doesn't ship as its own file, ` +
            `so the Vapor build would get a second copy with its own state. Export it from ` +
            `src/index.ts, or add it to PER_BUILD_MODULES if it holds no state.`,
        )
      }
      lines.push(
        `import ${typeOnly ?? ''}{${otherNames.join(', ')}} from '${relativeImportPath(sourcePath, fromDir)}'`,
      )
    }
    return lines.join('\n')
  })
}

// confirmAction.ts renders real components, so its .vue imports need the same
// rewriting a component would get — seeded into the dependency graph in main().
const CONFIRM_ACTION_VUE_DEPS = [
  'internal/ConfirmDialogFooter',
  'internal/ConfirmPopoverBody',
  'internal/ConfirmEmptyBody',
]

function generateConfirmActionSource(publicExports) {
  const source = readFileSync(join(UI_SRC_DIR, 'composables/confirmAction.ts'), 'utf8')
  const rewritten = source
    .replace(/'\.\.\/components\/Button\/Button\.vue'/g, `'../Button/Button.vue'`)
    .replace(/'\.\.\/components\/Dialog\/Dialog\.vue'/g, `'../Dialog/Dialog.vue'`)
    .replace(/'\.\.\/components\/Popover\/Popover\.vue'/g, `'../Popover/Popover.vue'`)
    .replace(
      /'\.\.\/components\/internal\/(Confirm\w+)\.vue'/g,
      (_full, name) => `'../internal/${name}.vue'`,
    )
    .replace(
      /from '\.\/useDialogService'/,
      `from '${relativeImportPath('composables/useDialogService', 'composables')}'`,
    )
    .replace(
      /from '\.\/usePopoverService'/,
      `from '${relativeImportPath('composables/usePopoverService', 'composables')}'`,
    )

  for (const name of ['Button', 'DialogProps', 'PopoverProps']) {
    if (!publicExports.has(name)) {
      throw new Error(`confirmAction.ts: '${name}' is no longer in vael-ui's public exports`)
    }
  }
  return rewritten
}

function main() {
  const indexSource = readFileSync(UI_INDEX_PATH, 'utf8')
  const publicExports = collectPublicExports(indexSource)
  const requestedModuleIds = new Set(COMPONENTS.map(resolveModuleId))
  const toGenerate = resolveDependencyGraph([...COMPONENTS, ...CONFIRM_ACTION_VUE_DEPS])

  mkdirSync(OUT_DIR, { recursive: true })

  const errors = []
  for (const moduleId of toGenerate) {
    try {
      const srcPath = join(UI_COMPONENTS_DIR, `${moduleId}.vue`)
      let source = readFileSync(srcPath, 'utf8')
      const outPath = join(OUT_DIR, `${moduleId}.vue`)
      mkdirSync(dirname(outPath), { recursive: true }) // for internal/*.vue
      source = copyCssImports(source, dirname(srcPath), dirname(outPath))
      source = useVaporAsync(
        splitNativeTags(collapseSlotFallbacks(stripVMemo(restoreTransition(source))), moduleId),
      )
      source = spreadAttrs(source, moduleId)
      source = injectVaporMarker(source, moduleId)
      source = rewriteImports(source, moduleId)
      writeIfChanged(outPath, source)
      const dep = requestedModuleIds.has(moduleId) ? '' : ' (dependency)'
      console.log(`generated src/generated/${moduleId}.vue${dep}`)
    } catch (err) {
      errors.push(err.message)
    }
  }

  try {
    const confirmActionSource = generateConfirmActionSource(publicExports)
    const outPath = join(OUT_DIR, 'composables/confirmAction.ts')
    writeIfChanged(outPath, confirmActionSource)
    console.log('generated src/generated/composables/confirmAction.ts')
  } catch (err) {
    errors.push(err.message)
  }

  if (errors.length > 0) {
    console.error(`\n${errors.length} component(s) failed:\n`)
    for (const message of errors) console.error(`  - ${message}`)
    process.exitCode = 1
    return
  }

  const extraComponentExports = collectComponentExtraExports(indexSource)
  // Components on an optional peer get their own entry (below), not the barrel.
  const barrelLines = COMPONENTS.filter((name) => !OWN_ENTRY[name]).flatMap((name) => {
    const moduleId = resolveModuleId(name)
    const lines = [
      `export { default as ${name} } from './${moduleId}.vue'`,
      `export * from './${moduleId}.vue'`,
    ]
    const extra = extraComponentExports.get(moduleId)
    if (extra) lines.push(`export { ${[...extra].join(', ')} } from './${moduleId}.vue'`)
    return lines
  })
  barrelLines.push(
    `export { vTooltipVapor as vTooltip } from '${relativeImportPath('directives/vTooltip')}'`,
    `export { vScrollMaskVapor as vScrollMask } from '${relativeImportPath('directives/vScrollMask')}'`,
    `export { vDraggableVapor as vDraggable } from '${relativeImportPath('directives/vDraggable')}'`,
    `export { vHoverIndicatorVapor as vHoverIndicator } from '${relativeImportPath('directives/vHoverIndicator')}'`,
    `export { vTruncateVapor as vTruncate } from '${relativeImportPath('directives/vTruncate')}'`,
    `export { confirmAction } from './composables/confirmAction'`,
    `export type { ConfirmActionHandle, ConfirmActionOptions } from './composables/confirmAction'`,
  )

  const composableGroups = collectNonComponentExports(indexSource)
  let composableCount = 0
  for (const [specifier, { values, types }] of composableGroups) {
    const relPath = relativeImportPath(specifier)
    if (values.size > 0) {
      barrelLines.push(`export { ${[...values].join(', ')} } from '${relPath}'`)
      composableCount += values.size
    }
    if (types.size > 0) {
      barrelLines.push(`export type { ${[...types].join(', ')} } from '${relPath}'`)
    }
  }

  writeIfChanged(join(OUT_DIR, 'index.ts'), barrelLines.join('\n') + '\n')

  // vael-ui/motion under the `vapor` condition: `vAnimate` is the Vapor form (also as
  // `vAnimateVapor`); the rest is shared code.
  const motionSource = readFileSync(join(UI_SRC_DIR, 'motion/index.ts'), 'utf8')
  const motionLines = []
  for (const [, typeOnly, clause, spec] of motionSource.matchAll(
    /export\s+(type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'/g,
  )) {
    const path = relativeImportPath(join('motion', spec))
    const names = clause
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name && name !== 'vAnimate')
      .map((name) => (name === 'vAnimateVapor' ? 'vAnimateVapor as vAnimate, vAnimateVapor' : name))
    if (names.length)
      motionLines.push(`export ${typeOnly ?? ''}{ ${names.join(', ')} } from '${path}'`)
  }
  writeIfChanged(join(OUT_DIR, 'motion.ts'), motionLines.join('\n') + '\n')
  // vael-ui/vapor/chart and the like: the component on its own.
  for (const [name, entry] of Object.entries(OWN_ENTRY))
    writeIfChanged(
      join(OUT_DIR, `${entry}.ts`),
      `export { default as ${name} } from './${resolveModuleId(name)}.vue'\n`,
    )
  removeStale(OUT_DIR)
  console.log(
    `\ngenerated src/generated/index.ts (${COMPONENTS.length} public component(s), ${toGenerate.size} file(s) total, ${composableCount} composable(s)/utilit(y/ies))`,
  )
}

main()
