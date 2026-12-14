<template>
  <section class="bento" :aria-label="t('home.bento.kicker')">
    <header ref="headEl" class="bento-head" :data-reveal="attr(head)">
      <HomeDither />
      <p class="bento-kicker">{{ t('home.bento.kicker') }}</p>
      <RevealWords as="h2" class="bento-title" :text="t('home.bento.title')" />
      <p class="bento-lede">{{ t('home.bento.lede') }}</p>
      <BentoStats class="bento-stats" />
    </header>

    <div
      ref="gridEl"
      class="bento-grid"
      :data-drawn="geo ? '' : undefined"
      :style="geo ? { '--bleed': `${Math.max(geo.left, geo.right)}px` } : undefined"
    >
      <BentoLines
        v-if="geo"
        :geo="geo"
        :tip="armed ? tip : Infinity"
        :armed="armed"
        :merge="MERGE"
      />

      <article
        v-for="cell in CELLS"
        :key="cell.id"
        class="bento-cell"
        :data-cell="cell.id"
        :data-reveal="armed ? (isOpen(cell.id) ? 'shown' : 'armed') : undefined"
        :data-brisk="brisk || undefined"
        :style="{ '--reveal-at': `${delays[cell.id] ?? 0}ms` }"
      >
        <BentoFacts v-if="cell.id === 'facts'" />
        <template v-else>
          <div class="bento-copy">
            <h3>
              <component :is="cell.icon" :size="17" class="bento-icon" aria-hidden="true" />
              <RevealWords :text="t(`home.bento.${cell.id}Title`)" />
            </h3>
            <p>{{ t(`home.bento.${cell.id}Body`, { n: OTHER_LIBS }) }}</p>
            <RouterLink :to="cell.to" class="bento-link">
              {{ t(`home.bento.${cell.id}Link`) }} <PhArrowRight :size="12" aria-hidden="true" />
            </RouterLink>
          </div>

          <div v-if="cell.id === 'motion'" class="bento-motion">
            <figure v-for="part in MOTION_PARTS" :key="part.key" class="bento-motion-part">
              <div class="bento-motion-stage"><component :is="part.demo" /></div>
              <figcaption>
                <code>{{ part.api }}</code>
                <span>{{ t(`home.bento.${part.key}`) }}</span>
              </figcaption>
            </figure>
          </div>
          <BentoMeasured v-else-if="cell.id === 'measured'" />
          <div v-else-if="cell.id === 'anatomy'" class="bento-demo bento-demo--vapor">
            <StillFigure :revealed="!armed || isOpen('anatomy')" />
          </div>
          <div v-else class="bento-demo"><component :is="cell.demo" /></div>
        </template>
      </article>
    </div>

    <div ref="tailEl" class="bento-tail" :data-reveal="attr(tail)">
      <div class="bento-prompt">
        <HomeDither shape="cloud" />
        <PromptCopy />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useScrollVelocity } from 'vael-ui/motion'
import {
  PhArrowRight,
  PhChartBar,
  PhChatCircleText,
  PhCode,
  PhCloud,
  PhCube,
  PhGauge,
  PhPaintBrush,
  PhSquaresFour,
  PhTerminalWindow,
  PhWaveSine,
} from '@phosphor-icons/vue'
import AgentChat from './AgentChat.vue'
import BentoFacts from './BentoFacts.vue'
import BentoMeasured from './BentoMeasured.vue'
import BentoStart from './BentoStart.vue'
import BentoLines from './BentoLines.vue'
import type { LinesGeometry } from './BentoLines.vue'
import BentoStats from './BentoStats.vue'
import ChartsDemo from './ChartsDemo.vue'
import ComponentsDemo from './ComponentsDemo.vue'
import ComposablesDemo from './ComposablesDemo.vue'
import HomeDither from './HomeDither.vue'
import MotionBoard from './MotionBoard.vue'
import MotionDeck from './MotionDeck.vue'
import MotionWheel from './MotionWheel.vue'
import PromptCopy from './PromptCopy.vue'
import RevealWords from './RevealWords.vue'
import ThemeDemo from './ThemeDemo.vue'
import StillFigure from './StillFigure.vue'
import { useReveal } from './useReveal'
import { BENCH } from '../../../benchmarks/results'

const { t } = useI18n()

const CELLS: { id: string; icon: Component; to: string; demo?: Component }[] = [
  { id: 'components', icon: PhSquaresFour, to: '/components/Button/', demo: ComponentsDemo },
  { id: 'charts', icon: PhChartBar, to: '/charts/', demo: ChartsDemo },
  { id: 'motion', icon: PhWaveSine, to: '/motion/' },
  { id: 'composables', icon: PhCode, to: '/composables/useToast/', demo: ComposablesDemo },
  { id: 'theme', icon: PhPaintBrush, to: '/theming/gallery/', demo: ThemeDemo },
  { id: 'agent', icon: PhChatCircleText, to: '/agent/', demo: AgentChat },
  { id: 'anatomy', icon: PhCloud, to: '/docs/getting-started/' },
  { id: 'facts', icon: PhCube, to: '' },
  { id: 'measured', icon: PhGauge, to: '/docs/guides/benchmarks/' },
  { id: 'start', icon: PhTerminalWindow, to: '/docs/getting-started/', demo: BentoStart },
]
// How many libraries the benchmark runs vael-ui against.
const OTHER_LIBS = Object.keys(BENCH.names).length - 1
const MOTION_PARTS = [
  { key: 'deckLabel', api: 'useDrag', demo: MotionDeck },
  { key: 'wheelLabel', api: 'useWheel', demo: MotionWheel },
  { key: 'boardLabel', api: 'v-animate layout', demo: MotionBoard },
]

const head = useReveal(useTemplateRef<HTMLElement>('headEl'))
const tail = useReveal(useTemplateRef<HTMLElement>('tailEl'))
const attr = (state: string) => (state === 'none' ? undefined : state)

// The grid's frame draws itself row by row: once a row scrolls into view, both rails run down to
// its bottom on their own, and the line above it runs in from them. Where its halves meet, the
// row opens. The reader's scroll only says which row is due, so no cell waits on a slow scroll.
const MERGE = 220
const gridEl = useTemplateRef<HTMLElement>('gridEl')
const geo = shallowRef<LinesGeometry | null>(null)
const tops = shallowRef<Record<string, number>>({})
const delays = shallowRef<Record<string, number>>({})
// Only when the grid starts below the fold: server HTML and a grid already on screen show it all.
const armed = shallowRef(false)
const tip = shallowRef(0)
let target = 0
// The reader's scroll speed, so the frame keeps pace with a fast scroll instead of trailing it.
const scrollSpeed = useScrollVelocity()
// Skimming: cells skip their stagger and arrive quickly.
const brisk = shallowRef(false)

// How far the frame should draw for what's on screen. Never less than before: it doesn't undraw.
function due() {
  const el = gridEl.value
  const g = geo.value
  if (!el || !g) return
  if (Math.abs(scrollSpeed.value) > 2000) brisk.value = true
  const top = el.getBoundingClientRect().top
  // A row is due a little before it scrolls in, so it's already forming when it appears.
  const seen = window.innerHeight + 80 - top
  const ys = g.ys
  let next = 0
  for (let i = 0; i < ys.length - 1; i++) {
    if (ys[i]! > seen) break
    next = i === ys.length - 2 ? g.h + MERGE + 120 : Math.max(ys[i]! + MERGE, ys[i + 1]!)
  }
  if (next > target) {
    target = next
    run()
  }
}

// Eases toward the target at an unhurried pace, never stalling on the last few pixels.
let frame = 0
let last = 0
function run() {
  if (frame) return
  last = performance.now()
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const gap = target - tip.value
    const pace = Math.max(450, Math.abs(scrollSpeed.value) * 1.5)
    const move = Math.max(gap * (1 - Math.exp(-dt / 0.6)), pace * dt)
    tip.value = Math.min(target, tip.value + move)
    frame = tip.value < target ? requestAnimationFrame(step) : 0
    if (!frame) brisk.value = false
  }
  frame = requestAnimationFrame(step)
}
// A row's content rises in as soon as its line sets off, so the line never frames an empty box.
const isOpen = (id: string) => tip.value >= (tops.value[id] ?? 0) + 24

function measure() {
  const el = gridEl.value
  if (!el) return
  const outer = el.getBoundingClientRect()
  const page = (el.closest('main') ?? document.body).getBoundingClientRect()
  const w = outer.width
  const h = outer.height
  const ys = new Set<number>([-0.5, h + 0.5])
  const cellTops: Record<string, number> = {}
  const cellDelays: Record<string, number> = {}
  const cells: { left: number; top: number; right: number; bottom: number }[] = []
  for (const cell of el.querySelectorAll<HTMLElement>(':scope > .bento-cell')) {
    const r = cell.getBoundingClientRect()
    const box = {
      left: r.left - outer.left,
      top: r.top - outer.top,
      right: r.right - outer.left,
      bottom: r.bottom - outer.top,
    }
    cells.push(box)
    if (box.bottom < h - 2) ys.add(box.bottom + 0.5)
    const id = cell.dataset.cell!
    cellTops[id] = box.top < 2 ? -0.5 : box.top - 0.5
    // A row opens from its edges inward, behind the line running in from the rails.
    cellDelays[id] = Math.round((1 - Math.abs((box.left + box.right) / 2 - w / 2) / (w / 2)) * 280)
  }
  const sorted = [...ys].sort((a, b) => a - b)
  const dividers = cells
    .filter((c) => c.right < w - 2)
    .map((c) => {
      const y1 = c.top < 2 ? -0.5 : c.top - 0.5
      return {
        x: c.right + 0.5,
        y1,
        y2: c.bottom + 0.5,
        row: sorted.findIndex((y) => Math.abs(y - y1) < 1),
      }
    })
  tops.value = cellTops
  delays.value = cellDelays
  geo.value = {
    w,
    h,
    left: Math.max(0, outer.left - page.left),
    right: Math.max(0, page.right - outer.right),
    ys: sorted,
    dividers,
  }
}

let sizes: ResizeObserver | undefined
onMounted(() => {
  const el = gridEl.value
  if (!el) return
  armed.value =
    el.getBoundingClientRect().top >= window.innerHeight &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  measure()
  // Only the reader's own scrolls count: while the page is still laying out, the grid sits higher
  // than it ends up.
  if (armed.value) window.addEventListener('scroll', due, { passive: true })
  sizes = new ResizeObserver(() => measure())
  sizes.observe(el)
  window.addEventListener('resize', measure, { passive: true })
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', measure)
  window.removeEventListener('scroll', due)
})
</script>

<style scoped>
.bento {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  /* CJK lines break between phrases, not mid-word. */
  word-break: auto-phrase;
}

.bento-head {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding-block: 4.5rem 3rem;
}

.bento-kicker {
  margin: 0 0 0.85rem;
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--docs-accent-ink, var(--ui-text-muted));
}

.bento-title {
  margin: 0;
  max-inline-size: 16ch;
  font-size: clamp(2.25rem, 4.6vw, 3.5rem);
  font-weight: 650;
  line-height: 1.02;
  letter-spacing: -0.04em;
  text-wrap: balance;
}

.bento-lede {
  margin: 1.1rem 0 0;
  max-inline-size: 37rem;
  font-size: 1.0625rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}

.bento-stats {
  inline-size: min(100%, 44rem);
  margin-block-start: 2.75rem;
  text-align: start;
}

/* Thin lines between cells: the grid's 1px gaps show the border colour behind. Once measured,
   the drawn lines take over and run on to the page's edges. */
.bento-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 1px;
  background: var(--ui-border);
  box-shadow: 0 0 0 1px var(--ui-border);
}

.bento-grid[data-drawn] {
  background: transparent;
  box-shadow: none;
}

.bento-cell {
  position: relative;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 1.5rem;
  grid-column: span 3;
  min-inline-size: 0;
  padding: 1.75rem;
  background: var(--ui-surface);
}

.bento-cell:is([data-cell='composables'], [data-cell='theme'], [data-cell='agent']) {
  grid-column: span 2;
  padding: 1.5rem;
}

.bento-cell:is(
  [data-cell='motion'],
  [data-cell='anatomy'],
  [data-cell='facts'],
  [data-cell='measured'],
  [data-cell='start']
) {
  grid-column: span 6;
}

.bento-cell[data-cell='facts'] {
  display: block;
  padding: 0;
}

.bento-cell[data-cell='anatomy'] {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  grid-template-rows: auto;
  align-items: center;
  gap: 2rem;
}

/* Start: the copy beside the code, as the Vapor row puts it beside its figure. */
.bento-cell[data-cell='start'] {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
  grid-template-rows: auto;
  align-items: start;
  gap: 2rem;
}

.bento-cell[data-cell='start'] .bento-demo {
  min-block-size: 0;
}

.bento-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
}

.bento-copy h3 {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--ui-text);
}

.bento-icon {
  flex: none;
  color: var(--docs-accent, var(--ui-text));
}

.bento-copy p {
  margin: 0;
  max-inline-size: 34rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}

.bento-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-block-start: 0.35rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text);
  text-decoration: none;
}

.bento-link svg {
  transition: translate var(--ui-duration-press) var(--ui-ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .bento-link:hover svg {
    translate: 2px 0;
  }
}

.bento-link:focus-visible {
  outline: 2px solid var(--ui-text);
  outline-offset: 3px;
  border-radius: 4px;
}

.bento-demo {
  display: grid;
  place-items: center;
  min-block-size: 15rem;
  min-inline-size: 0;
}

.bento-demo > :deep(*) {
  inline-size: 100%;
}

.bento-cell[data-cell='composables'] .bento-demo {
  place-items: start stretch;
  align-content: start;
  min-block-size: 0;
}

.bento-demo--vapor {
  min-block-size: 0;
}

.bento-motion {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  margin-inline: -1.75rem;
  margin-block-end: -1.75rem;
  border-block-start: 1px solid var(--ui-border);
  background: var(--ui-border);
}

.bento-motion-part {
  display: grid;
  grid-template-rows: 1fr auto;
  margin: 0;
  background: var(--ui-surface);
}

.bento-motion-stage {
  display: grid;
  /* A thrown card leaves through the stage's edge, not over its neighbours. Positioned, so the
     clip also holds a leaving card, which the motion system lifts out as position: absolute. */
  position: relative;
  overflow: clip;
  place-items: center;
  min-block-size: 15.5rem;
  padding: 1.25rem;
  background: radial-gradient(
      color-mix(in oklch, var(--ui-text) 8%, transparent) 1px,
      transparent 1px
    )
    0 0 / 14px 14px;
}

.bento-motion-part figcaption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 1.25rem;
  border-block-start: 1px solid var(--ui-border);
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.bento-motion-part code {
  font-size: 0.75rem;
  color: var(--ui-text);
}

.bento-tail {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.bento-prompt :deep(.home-dither) {
  inset: 1.5rem 0 -1.5rem 46%;
}

.bento-prompt {
  position: relative;
  isolation: isolate;
  padding: 3.5rem 0 1rem;
}

/* ---- Reveal ---- */

/* Header: the title's words lead, the rest follows. */
.bento-head[data-reveal] > :is(.bento-kicker, .bento-lede, .bento-stats) {
  transition:
    opacity 600ms var(--ui-ease-out),
    translate 600ms var(--ui-ease-out);
  transition-delay: var(--d, 0ms);
}
.bento-head[data-reveal='armed'] > :is(.bento-kicker, .bento-lede, .bento-stats) {
  opacity: 0;
  translate: 0 10px;
}
.bento-title {
  --reveal-at: 60ms;
}
.bento-lede {
  --d: 260ms;
}
.bento-stats {
  --d: 340ms;
}

/* Grid: each cell's contents wait for the line above it to close. */
.bento-cell[data-reveal] > * {
  transition:
    opacity 560ms var(--ui-ease-out),
    translate 560ms var(--ui-ease-out);
  transition-delay: var(--reveal-at);
}
.bento-cell[data-reveal='armed'] > * {
  opacity: 0;
  translate: 0 8px;
}

/* Skimming: no stagger, a short fade, so a fast scroll never lands on empty cells. */
.bento-cell[data-brisk] > *,
.bento-cell[data-brisk] :deep(.reveal-word) {
  transition-duration: 240ms;
  transition-delay: 0ms;
}

/* Tail. */
.bento-tail[data-reveal] > * {
  transition:
    opacity 600ms var(--ui-ease-out),
    translate 600ms var(--ui-ease-out);
}
.bento-tail[data-reveal] > :nth-child(2) {
  transition-delay: 90ms;
}
.bento-tail[data-reveal='armed'] > * {
  opacity: 0;
  translate: 0 8px;
}

@media (max-width: 1100px) {
  .bento-cell:is([data-cell='composables'], [data-cell='theme'], [data-cell='agent']) {
    grid-column: span 3;
  }
  .bento-cell[data-cell='agent'] {
    grid-column: span 6;
  }
}

@media (max-width: 900px) {
  .bento-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .bento-cell,
  .bento-cell[data-cell] {
    grid-column: auto;
  }
  .bento-cell:is([data-cell='anatomy'], [data-cell='start']) {
    grid-template-columns: minmax(0, 1fr);
  }
  .bento-motion {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
