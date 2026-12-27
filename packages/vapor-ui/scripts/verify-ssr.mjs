#!/usr/bin/env node
// Run after `pnpm build`. Server-renders every component from both builds the way an SSR app
// would (through Vite's server module loader), so the "SSR ready" claim holds for `vael-ui` and
// `vael-ui/vapor` alike. Fails when a build can't load on the server, when a component touches
// a browser-only global during server rendering, or when the two builds disagree on which
// components render.
//
// Each component renders with the least it needs: bare, or with the props and parent in NEEDS. Any
// that throws is a problem, so a component that stops rendering can't hide behind a smaller count.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SSR_BUGS =
  /\b(document|window|navigator|localStorage|requestAnimationFrame) is not defined|does not provide an export/

const entry = `
import { createSSRApp, h, withDirectives } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as vdom from 'vael-ui'
import * as vapor from 'vael-ui/vapor'
import { vAnimate, vAnimateVapor } from 'vael-ui/motion'
export const builds = { vdom, vapor }
// A Vapor file renders through VDOM on the server, so vAnimateVapor must work there too.
export const motions = { vAnimate, vAnimateVapor }
export const render = (component, props = null, parent = null, parentProps = null) =>
  renderToString(
    createSSRApp({
      render: () =>
        parent
          ? h(parent, parentProps, () => h(component, props, () => 'x'))
          : h(component, props, () => 'x'),
    }),
  )
// The scope id of a parent's \`<style scoped>\`, which belongs on the component's root.
export const scoped = (component, props = null) =>
  renderToString(
    createSSRApp({
      render: () => {
        const vnode = h(component, props, () => 'x')
        vnode.scopeId = 'data-v-probe'
        return vnode
      },
    }),
  )
// v-animate's first appearance as CSS, from either build's directive.
export const appear = (directive) =>
  renderToString(
    createSSRApp({
      render: () => withDirectives(h('p', 'x'), [[directive, { initial: { opacity: 0 } }]]),
    }),
  )
`

console.warn = () => {}
const vite = await createServer({
  root: join(__dirname, '..'),
  configFile: false,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  plugins: [
    {
      name: 'verify-ssr-entry',
      resolveId: (id) => (id === 'virtual:verify-ssr' ? '\0virtual:verify-ssr' : undefined),
      load: (id) => (id === '\0virtual:verify-ssr' ? entry : undefined),
    },
  ],
})

// What a component can't render without: [props, parent name, parent props].
const NEEDS = {
  Select: [{ items: [] }],
  CascadeSelect: [{ items: [] }],
  CommandPalette: [{ items: [] }],
  Tree: [{ items: [] }],
  TreeSelect: [{ items: [] }],
  Timeline: [{ items: [] }],
  DataTable: [{ data: [] }],
  Column: [{ field: 'name', label: 'Name' }, 'DataTable', { data: [] }],
  Radio: [{ value: 'a', label: 'A' }, 'RadioGroup'],
  AccordionItem: [{ value: 'a', title: 'A' }, 'Accordion'],
}

// States that run more on the server than the bare render: each is rendered too.
const OPEN = { open: true }
const STATES = {
  Editable: { editing: true },
  ...Object.fromEntries(
    'BottomSheet CascadeSelect Collapsible ColorPicker Combobox CommandPalette ContextMenu DatePicker Dialog Drawer Menu Message Popover Select SpeedDial SplitButton SwipeToReveal Tooltip Tour TreeSelect'
      .split(' ')
      .map((name) => [name, OPEN]),
  ),
}

// Roots that change with a prop: each branch must take its parent's scope id.
const ROOTS = {
  Button: [{ as: 'a' }, { badgePlacement: 'top-end' }],
  Card: [{ as: 'button' }],
  BreadcrumbItem: [{ as: 'span' }],
  MenuList: [{ as: 'div' }],
}

const problems = []
const rendered = {}
// Work a component queues for after the render (a nextTick) fails here, not in the render.
let current = ''
process.on('unhandledRejection', (error) =>
  problems.push(`${current}: ${String(error?.message ?? error).split('\n')[0]} after rendering`),
)
try {
  const { builds, motions, render, appear, scoped } = await vite.ssrLoadModule('virtual:verify-ssr')
  for (const [name, directive] of Object.entries(motions))
    if (!(await appear(directive)).includes('data-ui-appear'))
      problems.push(`${name} renders no first-paint appearance on the server`)
  for (const [label, lib] of Object.entries(builds)) {
    rendered[label] = new Set()
    const components = Object.keys(lib).filter(
      (name) => /^[A-Z]/.test(name) && typeof lib[name] === 'object' && 'setup' in lib[name],
    )
    for (const name of components) {
      const [props, parent, parentProps] = NEEDS[name] ?? []
      try {
        current = `${label} ${name}`
        await render(lib[name], props, parent && lib[parent], parentProps)
        if (STATES[name]) {
          current = `${label} ${name} ${JSON.stringify(STATES[name])}`
          await render(lib[name], { ...props, ...STATES[name] }, parent && lib[parent], parentProps)
        }
        await new Promise((resolve) => setTimeout(resolve))
        rendered[label].add(name)
      } catch (error) {
        const message = String(error?.message ?? error).split('\n')[0]
        problems.push(
          `${label} ${name}: ${message}${SSR_BUGS.test(message) ? '' : ' (add what it needs to NEEDS if it needs props or a parent)'}`,
        )
      }
    }
  }
  // Vue's server compiler drops a root's inherited attributes when it sits in a nested v-if, so the
  // Vapor files must put the scope id wherever the vdom build does.
  for (const name of rendered.vdom) {
    for (const state of [{}, ...(ROOTS[name] ?? [])]) {
      if (NEEDS[name]?.[1]) continue
      const props = { ...NEEDS[name]?.[0], ...state }
      const html = [builds.vdom, builds.vapor].map((lib) => scoped(lib[name], props))
      const [vdom, vapor] = (await Promise.all(html)).map((out) => out.includes('data-v-probe'))
      if (vdom && !vapor)
        problems.push(
          `vapor ${name} ${JSON.stringify(state)}: its root misses its parent's scoped styles`,
        )
    }
  }
  for (const [a, b] of [
    ['vdom', 'vapor'],
    ['vapor', 'vdom'],
  ]) {
    for (const name of rendered[a]) {
      if (!rendered[b].has(name)) problems.push(`${name} renders in ${a} but not in ${b}`)
    }
  }
} catch (error) {
  problems.push(
    `a build failed to load on the server: ${String(error?.message ?? error).split('\n')[0]}`,
  )
} finally {
  await vite.close()
}

// An SSR app with the `vapor` condition on its server imports 'vael-ui' and must get the Vapor
// server build, not the browser one (which throws "does not provide an export" on the server).
const vaporConditionEntry = `
import { createSSRApp, h, withDirectives } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { Button, Sortable } from 'vael-ui'
import { vAnimate, vAnimateVapor } from 'vael-ui/motion'
export const html = () => renderToString(createSSRApp({ render: () => h(Button, null, () => 'x') }))
const items = Array.from({ length: 500 }, (_, id) => ({ id, label: 'Row ' + id }))
export const rows = async () =>
  (
    await renderToString(
      createSSRApp({ render: () => h(Sortable, { items, itemKey: 'id', virtualize: true }) }),
    )
  ).split('data-sortable-item').length - 1
export const appears = () =>
  Promise.all(
    [vAnimate, vAnimateVapor].map((directive) =>
      renderToString(
        createSSRApp({
          render: () => withDirectives(h('p', 'x'), [[directive, { initial: { opacity: 0 } }]]),
        }),
      ),
    ),
  )
`
const vaporVite = await createServer({
  root: join(__dirname, '..'),
  configFile: false,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  ssr: {
    noExternal: ['vael-ui'],
    resolve: { conditions: ['vapor', 'module', 'node', 'development|production'] },
  },
  plugins: [
    {
      name: 'verify-ssr-vapor-condition',
      resolveId: (id) =>
        id === 'virtual:verify-ssr-vapor' ? '\0virtual:verify-ssr-vapor' : undefined,
      load: (id) => (id === '\0virtual:verify-ssr-vapor' ? vaporConditionEntry : undefined),
    },
  ],
})
try {
  const { html, rows, appears } = await vaporVite.ssrLoadModule('virtual:verify-ssr-vapor')
  if (!(await html()).includes('ui-button'))
    problems.push("'vael-ui' with the vapor condition rendered no Button")
  const count = await rows()
  if (count > 20) problems.push(`a virtualized Sortable server-renders ${count} of 500 rows`)
  if (!(await appears()).every((out) => out.includes('data-ui-appear')))
    problems.push("'vael-ui/motion' with the vapor condition renders no v-animate appearance")
} catch (error) {
  problems.push(
    `'vael-ui' with the vapor condition failed on the server: ${String(error?.message ?? error).split('\n')[0]}`,
  )
} finally {
  await vaporVite.close()
}

if (problems.length) {
  console.error(`SSR check failed:\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(
  `OK: ${rendered.vdom.size} components server-render in vael-ui and vael-ui/vapor alike, and with the vapor condition.`,
)
