// Motion stress: drives every demo in the built docs like a user and checks what must always hold.
//   repeat          a press that cycles (open/close, on/off) moves the same each time round;
//                   one seen under load is run again alone before it is reported
//   clean at rest   it settles, and leaves no motion marker behind
//   visible at rest nothing it shows is covered by another painted element once it's still
//   console         no "they fight" warning, no page error
// Usage: pnpm stress [--base http://localhost:4175] [--browser chromium|firefox|webkit]
//        [--only Dialog,motion/blocks] [--workers N]
//        [--controls 4] [--setup default|off|reduced|rtl|vapor|preset:<name>|all, comma-separated]
//        [--shard 1/3] [--fuzz <steps> [--seed <n>]]: random presses, Escapes, hovers and short
//        waits instead; every failure prints the seed and steps to replay it.
// Built for speed, not looks: every (setup, page) is a job in one pool, each worker has its own
// browser, rest is awaited inside the page in one call, and a press that did nothing isn't repeated.
// Exceptions live in allow.json, each with its reason (optionally for one setup).
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const playwright = createRequire(here('../../ui/package.json'))('playwright')
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .flatMap((a, i, all) => (a.startsWith('--') ? [[a.slice(2), all[i + 1]]] : [])),
)
const BASE = args.base ?? 'http://localhost:4175'
// chromium (default), firefox or webkit (Safari's engine).
const BROWSER = args.browser ?? 'chromium'
const browserType = playwright[BROWSER]
if (!browserType) throw new Error(`Unknown browser "${BROWSER}"`)
const WORKERS = Number(args.workers ?? Math.max(1, cpus().length - 1))
const CONTROLS = Number(args.controls ?? 4)
const FUZZ = Number(args.fuzz ?? 0)
const SEED = Number(args.seed ?? 1)
const SETTLE_MS = 2500
const LOOP_MS = 300
const pageScript = readFileSync(here('page.js'), 'utf8')
const allow = JSON.parse(readFileSync(here('allow.json'), 'utf8'))

// The ways a page can be set up, as a user could: the docs' own settings, or the browser's.
const SETUPS = {
  default: {},
  off: { storage: { 'vael-ui-docs-motion': 'false' } },
  reduced: { reducedMotion: 'reduce' },
  // Init scripts run before <html> exists: set it as soon as it does, and keep it if the app resets it.
  rtl: {
    script: `new MutationObserver((_, o) => {
      const html = document.documentElement
      if (html && html.getAttribute('dir') !== 'rtl') html.setAttribute('dir', 'rtl')
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['dir'] })`,
  },
  vapor: { storage: { 'vael-ui-docs-default-variant': 'vapor' } },
}
const setupOf = (name) =>
  name.startsWith('preset:')
    ? { storage: { 'vael-ui-docs-motion-preset': name.slice(7) } }
    : SETUPS[name]
const ALL = ['default', 'off', 'reduced', 'rtl', 'vapor', 'preset:bouncy', 'preset:snappy']
const setups = (args.setup === 'all' ? ALL : (args.setup ?? 'default').split(',')).filter((n) => {
  if (setupOf(n)) return true
  console.error(`Unknown setup "${n}"`)
  return false
})

// Every component page, then every Motion page.
const manifest = JSON.parse(
  readFileSync(here('../../../docs/src/generated/demo-manifest.json'), 'utf8'),
)
const MOTION = [
  'motion',
  'motion/start',
  'motion/elements',
  'motion/states',
  'motion/overlays',
  'motion/choreography',
  'motion/springs',
  'motion/styles',
  'motion/engines',
  'motion/blocks',
  'motion/side-by-side',
]
// The composable pages that have demos: a folder (UseWheel) or one file (UseSortableDemo).
const COMPOSABLES = readdirSync(here('../../../docs/src/composable-demos'), { withFileTypes: true })
  .map((d) => d.name.replace(/Demo\.vue$/, '').replace(/\.vue$/, ''))
  .filter((n) => /^Use[A-Z]/.test(n))
  .map((n) => `composables/${n[0].toLowerCase()}${n.slice(1)}`)
let pages = [
  ...Object.keys(manifest).map((name) => `components/${name}`),
  ...COMPOSABLES,
  ...MOTION,
]
if (args.only)
  pages = pages.filter((p) => args.only.split(',').some((o) => p === o || p.endsWith(`/${o}`)))

// One job per (setup, page); a shard takes every nth.
let jobs = setups.flatMap((setup) => pages.map((page) => ({ setup, page })))
if (args.shard) {
  const [i, n] = args.shard.split('/').map(Number)
  jobs = jobs.filter((_, k) => k % n === i - 1)
}
const total = jobs.length

const violations = []
// Where reports go: the run's list, or a re-check's own.
let sink = violations
const report = (v) => {
  const allowed = allow.find(
    (a) =>
      v.page.includes(a.page) &&
      (!a.demo || v.demo.includes(a.demo)) &&
      v.check === a.check &&
      (!a.setup || a.setup === v.setup),
  )
  sink.push({ ...v, allowed: allowed?.reason })
}

// A seeded random: the same seed replays the same steps.
function random(seed) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

// What moved in the third press that should have moved as in the first.
function compare(first, third) {
  const lost = []
  const moved = (m) => (m ? Math.max(m.travel, m.fade * 100) : 0)
  for (const [key, a] of Object.entries(first)) {
    // A hover indicator follows the pointer, which stays on the control after the first press.
    // Nor what runs on the pointer or a timer: a hover indicator, a tooltip, a toast that times out.
    if (/-hover\b|ui-tooltip|ui-toast/.test(a.label)) continue
    const b = third[key]
    // Carried by a parent that moved again (a sheet's body in its panel): sampled only when touched.
    if (!b && Object.keys(third).some((k) => key.startsWith(k + '>') && moved(third[k]) >= 24))
      continue
    // How far it went, and in how many steps: a slide that turned into a pop goes as far in a few.
    const shrank = moved(a) >= 24 && moved(b) < moved(a) * 0.3
    const popped = moved(a) >= 24 && a.frames >= 6 && (b?.frames ?? 0) < a.frames * 0.4
    if (shrank || popped)
      lost.push(
        `${a.label}: moved ${a.travel}px / faded ${a.fade} over ${a.frames} frames the second time, ${b ? `${b.travel}px / ${b.fade} over ${b.frames} frames` : 'not at all'} the fourth`,
      )
  }
  return lost
}

// How a hand moves a draggable: [name, steps, ms, hold ms before letting go]. A slow nudge, a
// flick, a quick drag that stops and holds (not a throw), and a hard throw to the other side.
const GESTURES = [
  ['slow nudge', 12, 480, 200],
  ['flick', 6, 70, 0],
  ['quick drag then hold', 6, 70, 350],
  ['throw left', 5, 45, 0],
]

// What a user presses in a demo; never the demo's own Code toggle.
const CONTROL = ['button', '[role="tab"]', '[role="switch"]', '[role="checkbox"]']
  .map((s) => `${s}:not(.demo-code-trigger, [data-stress-skip]):visible`)
  .join(', ')

async function runJob(browser, { setup, page: path }) {
  const { storage = {}, reducedMotion, script } = setupOf(setup)
  const context = await browser.newContext({
    viewport: { width: 1300, height: 900 },
    reducedMotion,
    // Chromium names the clipboard permissions; the others refuse names they don't know.
    ...(BROWSER === 'chromium' && { permissions: ['clipboard-read', 'clipboard-write'] }),
  })
  await context.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
  }, storage)
  if (script) await context.addInitScript(script)
  await context.addInitScript(pageScript)
  const p = await context.newPage()
  const warnings = []
  p.on(
    'console',
    (m) => m.type() === 'warning' && m.text().includes('they fight') && warnings.push(m.text()),
  )
  // WebKit reports a ResizeObserver that skipped a round as a page error; it's a notice, not a crash.
  p.on(
    'pageerror',
    (e) => !/ResizeObserver loop/.test(e.message) && warnings.push(`page error: ${e.message}`),
  )
  const base = { setup, page: path }
  try {
    await p.goto(`${BASE}/${path}`, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await p.waitForSelector('section.demo', { timeout: 25000 }).catch(() => {})
    await p.waitForTimeout(300)
  } catch {
    report({ ...base, demo: '', control: '', check: 'console', detail: 'page did not load' })
    return context.close()
  }

  // After a press: rest, then what's hidden; a loop that never rests, or one thing covered, is said
  // once per demo.
  let loops = false
  const said = new Set()
  const afterPress = async (d, where, after = '') => {
    const r = await p.evaluate(
      ([i, cap]) => window.__stress.rest(i, cap),
      [d, loops ? LOOP_MS : SETTLE_MS],
    )
    if (r.stuck && !loops) {
      loops = true
      report({
        ...where,
        check: 'clean at rest',
        detail: `still moving ${SETTLE_MS}ms ${after || 'after the press'}: ${JSON.stringify(r.stuck)}`,
      })
    }
    for (const h of r.hidden) {
      if (said.has(`${where.demo} ${h}`)) continue
      said.add(`${where.demo} ${h}`)
      report({ ...where, check: 'visible at rest', detail: after ? `${h} (${after})` : h })
    }
    return r
  }
  const back = async (url) => {
    if (p.url() === url) return false
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.waitForSelector('section.demo', { timeout: 25000 }).catch(() => {})
    return true
  }

  const count = await p.locator('section.demo').count()
  // A page that never came up has nothing to press: that's no pass.
  if (!count)
    report({ ...base, demo: '', control: '', check: 'loaded', detail: 'no demo on the page' })
  for (let d = 0; d < count; d++) {
    loops = false
    const demo = p.locator('section.demo').nth(d)
    const title =
      (
        (await demo
          .locator('h3')
          .first()
          .textContent({ timeout: 500 })
          .catch(() => '')) ?? ''
      ).trim() || `#${d}`
    await demo.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
    await p.waitForTimeout(80)
    const controls = demo.locator(CONTROL)

    if (FUZZ) {
      const where = { ...base, demo: title, control: 'random steps' }
      const rand = random(SEED * 1000 + d)
      const steps = []
      await p.evaluate((i) => window.__stress.begin(i), d)
      for (let i = 0; i < FUZZ; i++) {
        const n = await controls.count()
        const pick = rand()
        const url = p.url()
        if (pick < 0.55 && n) {
          const c = Math.floor(rand() * n)
          steps.push(`press ${c}`)
          await controls
            .nth(c)
            .click({ force: true, timeout: 600 })
            .catch(() => steps.push('(missed)'))
        } else if (pick < 0.7) {
          steps.push('Escape')
          await p.keyboard.press('Escape')
        } else if (pick < 0.85 && n) {
          const c = Math.floor(rand() * n)
          steps.push(`hover ${c}`)
          await controls
            .nth(c)
            .hover({ force: true, timeout: 600 })
            .catch(() => steps.push('(missed)'))
        }
        const wait = Math.floor(rand() * 300)
        steps.push(`wait ${wait}`)
        await p.waitForTimeout(wait)
        if (await back(url)) break
        if (i % 8 === 7 || i === FUZZ - 1)
          await afterPress(d, where, `seed ${SEED}, steps: ${steps.join(', ')}`)
      }
      await p.evaluate(() => window.__stress.end())
      continue
    }

    const n = Math.min(await controls.count(), CONTROLS)
    for (let c = 0; c < n; c++) {
      const label =
        (
          (await controls
            .nth(c)
            .textContent({ timeout: 500 })
            .catch(() => '')) ?? ''
        )
          .trim()
          .slice(0, 24) || `control ${c}`
      const where = { ...base, demo: title, control: label }
      // The pointer is on it before the first press, so its hover isn't counted as the press. A
      // hover can open something (a SpeedDial on hover): it settles before the first press is recorded.
      await controls
        .nth(c)
        .hover({ force: true, timeout: 1000 })
        .catch(() => {})
      await p.evaluate(([i, cap]) => window.__stress.rest(i, cap), [d, loops ? LOOP_MS : SETTLE_MS])
      const runs = []
      // Four presses: the first brings the demo into the cycle (pressing it may have closed
      // another part left open earlier), then the second and fourth start alike and are compared.
      for (let run = 0; run < 4; run++) {
        if (process.env.STRESS_TRACE)
          console.log(
            `\n${where.page} › ${where.demo} › ${where.control} › press ${run + 1} at ${new Date().toISOString().slice(11, 19)}`,
          )
        const url = p.url()
        await p.evaluate((i) => window.__stress.begin(i), d)
        const pressed = await controls
          .nth(c)
          .click({ force: true, timeout: 1000 })
          .then(
            () => true,
            () => false,
          )
        if (!pressed) {
          await p.evaluate(() => window.__stress.end())
          break
        }
        const step = (what) =>
          process.env.STRESS_TRACE &&
          console.log(`  ${where.page} ${what} at ${new Date().toISOString().slice(11, 19)}`)
        step('clicked')
        const r = await afterPress(d, where)
        step('rested')
        let stuckOpen = false
        if (r.overlay) {
          await p.keyboard.press('Escape')
          let after = await afterPress(d, where, 'after Escape')
          // One that Escape doesn't close (it wants a choice): its own Cancel or Close button.
          if (after.overlay) {
            const close = p
              .locator('[role="dialog"]:visible, [role="alertdialog"]:visible')
              .last()
              .getByRole('button', { name: /^(cancel|close|done|ok|got it|dismiss|not now|×)$/i })
            await close
              .first()
              .click({ force: true, timeout: 600 })
              .catch(() => {})
            after = await afterPress(d, where, 'after its close button')
          }
          stuckOpen = after.overlay
        }
        step('overlay handled')
        const moved = await p.evaluate(() => window.__stress.end())
        // Skipped with motion off or reduced: instant jumps are what those setups ask for.
        if (setup !== 'off' && setup !== 'reduced')
          for (const m of Object.values(moved))
            for (const detail of m.flags ?? []) {
              if (said.has(`mid ${where.demo} ${detail}`)) continue
              said.add(`mid ${where.demo} ${detail}`)
              report({ ...where, check: 'mid-motion', detail })
            }
        step('recorded')
        // Where the press left it: an overlay that opened, and the control's own state.
        const state = await controls
          .nth(c)
          .evaluate((el) =>
            ['aria-expanded', 'aria-pressed', 'aria-checked', 'aria-selected', 'data-state']
              .map((a) => el.getAttribute(a))
              .join('|'),
          )
          .catch(() => '?')
        step('state read')
        runs.push({ moved, overlay: r.overlay, state, stuckOpen })
        if (await back(url)) break
        // Nothing moved and nothing opened: pressing it again tells us nothing.
        if (run === 0 && !r.overlay && !Object.keys(moved).length) break
      }
      // Only a press that comes back to where it started: an overlay opened and closed again, or a
      // toggle (on, off, on). Next month, another toast, "Open" when open: the third rightly differs.
      const cycles =
        runs.length === 4 &&
        !runs.some((x) => x.stuckOpen) &&
        ((runs[1].overlay && runs[3].overlay) ||
          (runs[1].state === runs[3].state && runs[1].state !== runs[2].state))
      if (cycles) {
        for (const lost of compare(runs[1].moved, runs[3].moved))
          report({ ...where, check: 'repeat', detail: lost })
        // Worn down since the very first time, and still moving: what a stale leftover does (a
        // slide that only goes one way now). Something that stopped moving altogether is left to
        // the comparison above, since the first press may have closed a part left open earlier.
        // Only when the first press did what the fourth did: a SpeedDial opened by hover keeps
        // open on its first click, and the fourth closes it.
        const sameKind = runs[0].state === runs[3].state && runs[0].overlay === runs[3].overlay
        for (const [key, a] of sameKind ? Object.entries(runs[0].moved) : []) {
          const b = runs[3].moved[key]
          if (
            b &&
            a.frames >= 10 &&
            b.frames < a.frames * 0.6 &&
            !/-hover\b|ui-tooltip|ui-toast/.test(a.label)
          )
            report({
              ...where,
              check: 'repeat',
              detail: `${a.label}: moved over ${a.frames} frames the first time, ${b.frames} by the fourth`,
            })
        }
      }
    }
  }
  // Gestures: what a hand does to what a demo lets you drag, as a real pointer would, at the speeds users have: a slow nudge, a flick, a quick drag that stops and
  // holds, and a hard throw. Each is recorded like a press, and left to rest.
  if (!FUZZ)
    for (let d = 0; d < count; d++) {
      const demo = p.locator('section.demo').nth(d)
      // What useDrag and useWheel drive says so itself: they set `touch-action` on it, which also
      // names the axis (`pan-y` moves sideways, `pan-x` up and down, `none` any way).
      const targets = demo.locator(
        '[style*="touch-action: pan-y"]:visible, [style*="touch-action: pan-x"]:visible, [style*="touch-action: none"]:visible',
      )
      const n = await targets.count()
      if (!n) continue
      const title =
        (
          (await demo
            .locator('h3')
            .first()
            .textContent({ timeout: 500 })
            .catch(() => '')) ?? ''
        ).trim() || `#${d}`
      for (let t = 0; t < n; t++) {
        const target = targets.nth(t)
        const touch = (await target.getAttribute('style')) ?? ''
        const axis = touch.includes('pan-x') ? 'y' : touch.includes('pan-y') ? 'x' : 'both'
        for (const [name, steps, ms, hold] of GESTURES) {
          await demo.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
          const box = await target.boundingBox({ timeout: 1500 }).catch(() => null)
          if (!box) break
          const x = box.x + box.width / 2
          const y = box.y + box.height / 2
          const where = { ...base, demo: title, control: `drag ${t}: ${name}` }
          await p.evaluate((i) => window.__stress.begin(i), d)
          await p.mouse.move(x, y)
          await p.mouse.down()
          // Along the axis it moves (horizontal unless it only moves vertically), the way it's thrown.
          const dir = name === 'throw left' ? -1 : 1
          for (let i = 1; i <= steps; i++) {
            const along = (i / steps) * 90 * dir
            await p.mouse.move(x + (axis === 'y' ? 0 : along), y + (axis === 'y' ? along : 0))
            await p.waitForTimeout(ms / steps)
          }
          await p.waitForTimeout(hold)
          await p.mouse.up()
          const r = await afterPress(d, where, `after the ${name}`)
          const moved = await p.evaluate(() => window.__stress.end())
          if (setup !== 'off' && setup !== 'reduced')
            for (const m of Object.values(moved))
              for (const detail of m.flags ?? []) {
                if (said.has(`mid ${title} ${detail}`)) continue
                said.add(`mid ${title} ${detail}`)
                report({ ...where, check: 'mid-motion', detail })
              }
          void r
          if (await back(p.url())) break
        }
      }
    }
  for (const w of new Set(warnings))
    report({ ...base, demo: '', control: '', check: 'console', detail: w })
  if (process.env.STRESS_TRACE) {
    // Is the page still busy as it closes: answering, animating, rewriting itself?
    const probe = p.evaluate(
      () =>
        new Promise((resolve) => {
          let mutations = 0
          const observer = new MutationObserver((records) => (mutations += records.length))
          observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          })
          setTimeout(() => {
            observer.disconnect()
            const running = document
              .getAnimations()
              .filter((a) => a.playState === 'running')
              .map((a) => `${a.constructor.name}:${a.effect?.target?.className?.slice?.(0, 30)}`)
            resolve({
              mutations,
              running: running.slice(0, 8),
              active: document.activeElement?.className?.slice(0, 40),
            })
          }, 1000)
        }),
    )
    const answer = await Promise.race([
      probe,
      new Promise((r) => setTimeout(() => r('no answer in 5s'), 5000)),
    ])
    console.log(`  ${path} before close: ${JSON.stringify(answer)}`)
    console.log(`  ${path} closing`)
  }
  // WebKit under heavy load can stall closing a finished page (Playwright teardown, nothing a
  // user meets): the worker starts a fresh browser instead of waiting on it.
  const closed = await Promise.race([
    context.close().then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 15_000)),
  ])
  if (!closed) throw Object.assign(new Error('page did not close'), { closeStalled: true })
  if (process.env.STRESS_TRACE) console.log(`  ${path} closed`)
}

const started = Date.now()
let done = 0
// A page that never settles is a failure of its own, by name, not a run that never ends.
const PAGE_LIMIT_MS = 5 * 60_000
const running = new Set()
await Promise.all(
  Array.from({ length: Math.min(WORKERS, jobs.length) }, async () => {
    // A browser per worker: no queueing behind one shared browser process.
    let browser = await browserType.launch()
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const name = `${job.page} [${job.setup}]`
      running.add(name)
      let timer
      const limit = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`still running after ${PAGE_LIMIT_MS / 60_000} minutes`)),
          PAGE_LIMIT_MS,
        )
      })
      await Promise.race([runJob(browser, job), limit])
        .catch(async (e) => {
          if (e.closeStalled) {
            console.log(
              `\n${name}: tested, but the browser stalled closing it; continuing on a fresh one`,
            )
            await browser.close().catch(() => {})
            browser = await browserType.launch()
            return
          }
          report({
            ...job,
            demo: '',
            control: '',
            check: 'console',
            detail: `runner: ${e.message.split('\n')[0]}`,
          })
          // A hung page keeps its browser busy: start the next page on a fresh one.
          if (e.message.startsWith('still running')) {
            await browser.close().catch(() => {})
            browser = await browserType.launch()
          }
        })
        .finally(() => clearTimeout(timer))
      running.delete(name)
      done++
      const left = running.size && total - done <= 3 ? ` (running: ${[...running].join(', ')})` : ''
      process.stdout.write(`\r${done}/${total} pages${left}`)
    }
    await browser.close()
  }),
)

// A repeat counts frames, and nine browsers at once can starve one press of them. Each page with
// one runs again alone; only a repeat that happens again is kept.
const same = (a, b) => a.page === b.page && a.demo === b.demo && a.control === b.control
const flagged = violations.filter((v) => v.check === 'repeat' && !v.allowed)
const dropped = []
if (flagged.length) {
  const browser = await browserType.launch()
  for (const job of new Map(flagged.map((v) => [`${v.setup} ${v.page}`, v])).values()) {
    process.stdout.write(`\rre-checking ${job.page} [${job.setup}] alone`)
    sink = []
    await runJob(browser, job).catch(() => {})
    const again = sink.filter((v) => v.check === 'repeat')
    for (const v of flagged)
      if (v.setup === job.setup && v.page === job.page && !again.some((w) => same(v, w)))
        dropped.push(violations.splice(violations.indexOf(v), 1)[0])
  }
  await browser.close()
  sink = violations
}

const open = violations.filter((v) => !v.allowed)
const out = args.shard ? `report-${args.shard.replace('/', '-of-')}.json` : 'report.json'
writeFileSync(here(out), JSON.stringify(violations, null, 2))
console.log(
  `\n${total} page runs in ${BROWSER} (${setups.length} setup(s), ${WORKERS} workers) in ${Math.round((Date.now() - started) / 1000)}s: ${open.length} problems, ${violations.length - open.length} allowed`,
)
for (const [check, list] of Object.entries(Object.groupBy(open, (v) => v.check))) {
  console.log(`\n${check} (${list.length})`)
  for (const v of list.slice(0, 40))
    console.log(
      `  [${v.setup}] ${v.page} › ${v.demo}${v.control ? ` › ${v.control}` : ''}\n    ${v.detail}`,
    )
}
if (dropped.length) {
  console.log(`\nrepeat under load only, gone when run alone (${dropped.length})`)
  for (const v of dropped)
    console.log(`  [${v.setup}] ${v.page} › ${v.demo} › ${v.control}\n    ${v.detail}`)
}
console.log(`\nFull report: packages/scripts/motion-stress/${out}`)
process.exitCode = open.length ? 1 : 0
