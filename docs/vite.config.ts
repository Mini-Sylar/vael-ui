/// <reference types="vite-ssg" />

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { allComponents, categories } from './src/taxonomy.ts'
import { allComposables, composableCategories } from './src/composablesTaxonomy.ts'
import { composablesContent } from './src/composablesContent.ts'
import { pairedComposables } from './src/pairedComposables.ts'
import { DIRECTIVES } from './src/directivesTaxonomy.ts'
import { directivesContent } from './src/directivesContent.ts'
import messages from './src/locales/en.json' with { type: 'json' }
import { a11yContent } from './src/a11yContent.ts'
import { componentDataModules, componentFiles } from './scripts/component-data.ts'
import { splitMessages } from './scripts/split-messages.ts'
import { writeLlms } from './scripts/llms.mjs'
import { highlightPrerenderedCode } from './scripts/highlight-prerendered.ts'

// Filled by includedRoutes, read when the build finishes to write the sitemap.
let sitemapPaths: string[] = []
// The old Blocks address redirects; side-by-side is an internal comparison page.
const SITEMAP_SKIP = new Set([
  '/motion/blocks/',
  '/motion/side-by-side/',
  '/theming/builder/frame',
  '/theming/builder/frame/',
])

// The composables that drive a component have a page of their own, written up in pairedComposables.ts.
const pairedContent = Object.fromEntries(
  Object.values(pairedComposables)
    .flat()
    .map((paired) => [paired.name, paired]),
)

const uiPackageJson = JSON.parse(
  readFileSync(fileURLToPath(new URL('../packages/ui/package.json', import.meta.url)), 'utf-8'),
)

// A library rebuild rewrites every file in packages/ui/dist, and Vite would log and reload once
// per file. This waits for the rebuild to settle, then reloads the page once.
function batchLibraryReloads(): Plugin {
  const dist = fileURLToPath(new URL('../packages/ui/dist/', import.meta.url))
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    name: 'docs:batch-library-reloads',
    apply: 'serve',
    hotUpdate({ file, server }) {
      if (!file.startsWith(dist)) return
      if (this.environment.name === 'client') {
        clearTimeout(timer)
        timer = setTimeout(() => {
          server.config.logger.info('vael-ui rebuilt, reloading the page', { timestamp: true })
          this.environment.hot.send({ type: 'full-reload' })
        }, 300)
      }
      return []
    },
  }
}

// vite-ssg links a page's stylesheets from the modules its render registers, and only .vue files
// register themselves: vael-ui's built components pre-rendered without their CSS, so a page showed
// them unstyled until their chunk loaded. Each one registers as its setup runs on the server.
function registerLibraryModules(): Plugin {
  const dist = fileURLToPath(new URL('../packages/ui/dist/', import.meta.url))
  let root = ''
  return {
    name: 'docs:register-library-modules',
    apply: 'build',
    configResolved(config) {
      root = config.root
    },
    transform(code, id) {
      if (this.environment.config.consumer !== 'server') return
      if (!id.startsWith(dist) || !id.endsWith('.js')) return
      const component = /export\s*\{[^}]*?\b([\w$]+)\s+as\s+default\b/.exec(code)?.[1]
      if (!component) return
      const key = JSON.stringify(relative(root, id).split(sep).join('/'))
      // Appended after the module, so its lines keep their places: `map: null` keeps its sourcemap.
      const registered = `${code}
import { useSSRContext as __docsSsr } from 'vue'
{
  const own = ${component}, setup = own && own.setup
  if (own && typeof own === 'object' && (own.render || setup))
    own.setup = (props, ctx) => {
      const ssr = __docsSsr()
      if (ssr) (ssr.modules ||= new Set()).add(${key})
      return setup ? setup(props, ctx) : undefined
    }
}`
      return { code: registered, map: null }
    },
  }
}

// Every page is prerendered and the app hydrates it, so its scripts start after the first paint
// instead of sharing the network with the CSS and fonts that paint it.
// A component page's own data is asked for too, so it doesn't wait for the app to ask.
function bootAfterFirstPaint(html: string, route: string): string {
  const own = componentFiles.get(/^\/components\/(\w+)\/$/.exec(route)?.[1] ?? '')
  const preloads: string[] = own ? [own] : []
  let entry = ''
  const out = html
    .replace(/<link rel="modulepreload" crossorigin href="([^"]+)">/g, (_tag, href: string) => {
      preloads.push(href)
      return ''
    })
    .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_tag, src: string) => {
      entry = src
      return ''
    })
  if (!entry) return html
  const boot = `<script type="module">let started=!1;const go=()=>{if(started)return;started=!0;for(const href of ${JSON.stringify(preloads)}){const link=document.createElement('link');link.rel='modulepreload';link.href=href;document.head.append(link)}import(${JSON.stringify(entry)})};try{new PerformanceObserver((list,observer)=>{if(list.getEntriesByName('first-contentful-paint').length){observer.disconnect();setTimeout(go)}}).observe({type:'paint',buffered:!0})}catch{}setTimeout(go,1000)</script>`
  return out.replace('</body>', `${boot}</body>`)
}

export default defineConfig({
  plugins: [
    vue(),
    batchLibraryReloads(),
    registerLibraryModules(),
    splitMessages(),
    componentDataModules(),
  ],
  // vael-agent is linked from its own repo: it must use the docs' vael-ui, not a copy of its own.
  resolve: { dedupe: ['vue', 'vael-ui'] },
  // A linked package isn't pre-bundled, but web_core under it has a CommonJS dependency that must be.
  // Only the site is scanned: motion-api/playground pages need that folder's own config.
  optimizeDeps: {
    entries: ['index.html'],
    exclude: ['motion-v'],
    include: ['vael-agent > @a2ui/web_core/v1_0'],
  },
  // Public maps: the code is open source, and they let Lighthouse and visitors debug it.
  build: { sourcemap: true },
  define: {
    __VAEL_UI_VERSION__: JSON.stringify(uiPackageJson.version),
    // Nothing here (docs or dependencies) uses the Options API or prod devtools.
    __VUE_OPTIONS_API__: false,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  ssgOptions: {
    dirStyle: 'nested',
    formatting: 'none',
    // beasties drops the layer-order.css link (see index.html) since it has no matched selector.
    beastiesOptions: false,
    // `/components/:name`, `/composables/:name` and `/directives/:name` are dynamic and get
    // filtered out by vite-ssg's own default handler — expand each into one
    // concrete path per real entry instead, plus a `/404` render used only
    // to produce a static 404.html.
    includedRoutes(paths) {
      const staticPaths = paths.filter((p) => !p.includes(':'))
      const componentPaths = allComponents.map((name) => `/components/${name}/`)
      const composablePaths = allComposables.map((name) => `/composables/${name}/`)
      const directivePaths = DIRECTIVES.map((name) => `/directives/${name}/`)
      sitemapPaths = [...staticPaths, ...componentPaths, ...composablePaths, ...directivePaths]
      return [...sitemapPaths, '/404']
    },
    // `dirStyle: 'nested'` would otherwise write `404/index.html` — static
    // hosts (Netlify, Vercel, GitHub Pages) look for `404.html` at the root.
    // Prose code the app would highlight after it loads is highlighted in the HTML already.
    onPageRendered: async (route, html) =>
      bootAfterFirstPaint(await highlightPrerenderedCode(html), route),
    htmlFileName(filename) {
      if (filename === '404/index.html') return '404.html'
      return undefined
    },
    onFinished() {
      // Each page at its folder address (/forms/), the one the server answers without a redirect.
      const dist = (file: string) => fileURLToPath(new URL(`./dist/${file}`, import.meta.url))
      const urls = sitemapPaths
        .filter((path) => !SITEMAP_SKIP.has(path))
        .map((path) => `<url><loc>https://vael-ui.dev${path.replace(/\/?$/, '/')}</loc></url>`)
      writeFileSync(
        dist('sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
      )
      writeFileSync(
        dist('robots.txt'),
        'User-agent: *\nAllow: /\n\nSitemap: https://vael-ui.dev/sitemap.xml\n',
      )
      // Folders without a page of their own forward to one, instead of the server's 403.
      const forwards: Record<string, string> = {
        docs: '/docs/getting-started/',
        'docs/guides': '/docs/getting-started/',
        components: '/components/Button/',
        composables: `/composables/${allComposables[0]}/`,
        directives: `/directives/${DIRECTIVES[0]}/`,
      }
      for (const [folder, to] of Object.entries(forwards)) {
        const file = dist(`${folder}/index.html`)
        if (existsSync(file)) continue
        writeFileSync(
          file,
          `<!doctype html><meta charset="utf-8"><title>vael-ui</title><meta name="robots" content="noindex"><link rel="canonical" href="https://vael-ui.dev${to}"><meta http-equiv="refresh" content="0; url=${to}"><a href="${to}">${to}</a>`,
        )
      }
      // llms.txt, llms-full.txt and a Markdown copy of every page, for language models.
      writeLlms({
        dist: fileURLToPath(new URL('./dist', import.meta.url)),
        origin: 'https://vael-ui.dev',
        categories,
        composableCategories,
        composablesContent: { ...pairedContent, ...composablesContent },
        pairedComposables,
        directives: DIRECTIVES,
        directivesContent,
        messages,
        a11yContent,
      })
    },
  },
})
