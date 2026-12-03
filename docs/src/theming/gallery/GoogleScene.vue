<template>
  <div ref="root" class="frame" :data-state="state">
    <canvas ref="canvas" class="energy" aria-hidden="true" />

    <header class="top">
      <span class="mark" aria-hidden="true"><i class="sq" /><i class="ci" /></span>
      <strong class="name">Assistant</strong>
      <SelectButton
        v-model="mode"
        :items="modes"
        :allow-empty="false"
        size="sm"
        aria-label="How long to think"
      />
      <span class="grow" />
      <Button
        v-tooltip="'New chat'"
        icon
        variant="ghost"
        aria-label="New chat"
        :disabled="!asked && state === 'idle'"
        @click="reset"
      >
        <PhNotePencil :size="20" />
      </Button>
      <Avatar name="Alex Morgan" size="sm" />
    </header>

    <ScrollArea class="stage" aria-label="Conversation">
      <section v-if="!asked" class="hello">
        <h3 class="greet">
          <span class="lit">Hello, Alex</span>
          <span class="sub">What should we make today?</span>
        </h3>
        <div class="chips">
          <Button
            v-for="s in suggestions"
            :key="s.prompt"
            variant="secondary"
            :disabled="state !== 'idle'"
            @click="send(s.prompt)"
          >
            <template #leading>
              <component :is="s.icon" :size="18" weight="fill" :style="{ color: s.tint }" />
            </template>
            {{ s.prompt }}
          </Button>
        </div>
      </section>

      <section v-else class="thread">
        <p class="you">{{ asked.prompt }}</p>
        <div class="reply" aria-live="polite">
          <span class="mark small" :class="{ busy: state === 'thinking' }" aria-hidden="true">
            <i class="sq" /><i class="ci" />
          </span>
          <div class="body">
            <p v-if="state === 'thinking'" class="thinking">
              {{ mode === 'deep' ? 'Thinking it through…' : 'Thinking…' }}
            </p>
            <template v-else>
              <p class="answer">
                <template v-for="(word, i) in words.slice(0, shown)" :key="i">
                  <span v-animate="{ initial: { opacity: 0, blur: 4 } }">{{ word }}</span>{{ ' ' }}
                </template>
              </p>
              <div v-if="done" v-animate="{ initial: { opacity: 0, y: 6 } }" class="after">
                <div class="acts">
                  <Button
                    v-for="a in acts"
                    :key="a.label"
                    v-tooltip="a.label"
                    icon
                    size="sm"
                    variant="ghost"
                    :aria-label="a.label"
                  >
                    <component :is="a.icon" :size="18" />
                  </Button>
                </div>
                <div class="chips">
                  <Button
                    v-for="f in asked.next"
                    :key="f"
                    variant="outline"
                    size="sm"
                    @click="send(f)"
                  >
                    {{ f }}
                  </Button>
                </div>
              </div>
            </template>
          </div>
        </div>
      </section>
    </ScrollArea>

    <form class="ask" @submit.prevent="send(draft)">
      <span class="glow" aria-hidden="true" />
      <div class="bar">
        <Menu :items="attach" side="top">
          <template #trigger>
            <Button v-tooltip="'Add files'" icon variant="ghost" aria-label="Add files">
              <PhPlus :size="20" />
            </Button>
          </template>
        </Menu>
        <Input
          v-model="draft"
          variant="plain"
          class="field"
          :placeholder="state === 'listening' ? 'Listening…' : 'Ask anything'"
          aria-label="Ask anything"
          @keydown.esc="stopListening"
        />
        <Button
          v-tooltip="listening ? 'Stop' : 'Talk'"
          icon
          variant="ghost"
          :aria-label="listening ? 'Stop talking' : 'Talk'"
          :pressed="listening"
          :disabled="state === 'thinking'"
          @update:pressed="listening ? stopListening() : listen()"
        >
          <PhMicrophone :size="20" :weight="listening ? 'fill' : 'regular'" />
        </Button>
        <Button
          v-if="draft.trim() && !listening"
          v-animate="{ initial: { opacity: 0, scale: '0.9' } }"
          icon
          type="submit"
          aria-label="Send"
          :disabled="state === 'thinking'"
        >
          <PhArrowUp :size="20" weight="bold" />
        </Button>
      </div>
      <p class="note">Answers here are written ahead of time. Nothing leaves this page.</p>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { useIntersectionObserver, usePreferredReducedMotion, useResizeObserver } from '@vueuse/core'
import { Avatar, Button, Input, Menu, ScrollArea, SelectButton } from 'vael-ui'
import type { MenuEntry } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import {
  PhArrowUp,
  PhCamera,
  PhCopy,
  PhImage,
  PhMapTrifold,
  PhMicrophone,
  PhNotePencil,
  PhNotepad,
  PhPaperclip,
  PhPencilLine,
  PhPlus,
  PhShareNetwork,
  PhThumbsDown,
  PhThumbsUp,
} from '@phosphor-icons/vue'

// An assistant in Google's AI-era identity: light that listens, thinks and settles.
type State = 'idle' | 'listening' | 'thinking' | 'answer'
type Ask = { prompt: string; answer: string; next: string[] }

// Sampled from design.google's own images: each colour and the lighter one it flows into.
const PAIRS = [
  ['#3a90fd', '#85b0fd'],
  ['#fc413f', '#ff639f'],
  ['#fec701', '#ffb5e8'],
  ['#0cbb5e', '#3fd0e5'],
] as const

const ANSWERS: Record<string, Omit<Ask, 'prompt'>> = {
  trip: {
    answer:
      'Start late with coffee and a pastry by the river, then walk the old town before it fills up. Keep lunch long and outdoors. Spend the afternoon at one museum, not three, and save the hilltop view for the last hour of light.',
    next: ['Find a quiet café', 'Make it rain-proof', 'Add a walking route'],
  },
  photo: {
    answer:
      'It looks like a market stall at dusk: crates of citrus under a striped awning, a hand-written price board, and warm bulbs strung along the frame. The light is low and orange, so it was likely taken just before closing.',
    next: ['Suggest a caption', 'What fruit is that?', 'Fix the colours'],
  },
  toast: {
    answer:
      'To Sam, who answers every message, remembers every birthday and somehow always has a spare charger. You make every team you join kinder and quicker. Here is to the next chapter, and to the rest of us learning to keep up.',
    next: ['Make it shorter', 'Add a joke', 'Say it more formally'],
  },
  notes: {
    answer:
      'Three things came up across your notes this week: the launch moves to the 14th, design wants one more review of the onboarding flow, and Riley is collecting feedback by Friday. Nothing is blocked, but the review needs a time.',
    next: ['Draft the invite', 'List open questions', 'Remind me Friday'],
  },
}
const suggestions = [
  { prompt: 'Plan a slow Saturday', key: 'trip', icon: PhMapTrifold, tint: PAIRS[0][0] },
  { prompt: 'Explain a photo', key: 'photo', icon: PhImage, tint: PAIRS[1][0] },
  { prompt: 'Write a toast for Sam', key: 'toast', icon: PhPencilLine, tint: PAIRS[2][0] },
  { prompt: 'Summarise my notes', key: 'notes', icon: PhNotepad, tint: PAIRS[3][0] },
]
const VOICE = 'Plan a slow Saturday in Lisbon'

const modes = [
  { label: 'Fast', value: 'fast' },
  { label: 'Deep', value: 'deep' },
]
const attach: MenuEntry[] = [
  { label: 'Upload a file', icon: PhPaperclip },
  { label: 'Add a photo', icon: PhImage },
  { label: 'Use the camera', icon: PhCamera },
]
const acts: { label: string; icon: Component }[] = [
  { label: 'Good answer', icon: PhThumbsUp },
  { label: 'Bad answer', icon: PhThumbsDown },
  { label: 'Copy', icon: PhCopy },
  { label: 'Share', icon: PhShareNetwork },
]

const state = shallowRef<State>('idle')
const mode = shallowRef('fast')
const draft = shallowRef('')
const asked = shallowRef<Ask | null>(null)
const shown = shallowRef(0)
const words = computed(() => asked.value?.answer.split(' ') ?? [])
const done = computed(() => state.value === 'answer' && shown.value >= words.value.length)
const listening = computed(() => state.value === 'listening')
const reduced = computed(() => motionPref.value === 'reduce')
const motionPref = usePreferredReducedMotion()

// One clock for every pending step, so a reset or unmount cancels them all.
let timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const clear = () => {
  timers.forEach(clearTimeout)
  timers = []
}

function send(text: string) {
  const prompt = text.trim()
  if (!prompt || state.value === 'thinking') return
  clear()
  const s = suggestions.find((x) => prompt.startsWith(x.prompt.split(' ').slice(0, 2).join(' ')))
  const key = s?.key ?? (/photo|picture/i.test(prompt) ? 'photo' : 'trip')
  asked.value = { prompt, ...ANSWERS[key]! }
  draft.value = ''
  shown.value = 0
  state.value = 'thinking'
  later(mode.value === 'deep' ? 2600 : 1400, () => {
    state.value = 'answer'
    if (reduced.value) shown.value = words.value.length
    else stream()
  })
}
function stream() {
  shown.value++
  voice = 0.35
  if (shown.value < words.value.length) later(45, stream)
}

// Talking is acted out: the words arrive one by one and the light answers each.
function listen() {
  clear()
  asked.value = null
  draft.value = ''
  state.value = 'listening'
  const parts = VOICE.split(' ')
  parts.forEach((w, i) =>
    later(500 + i * 300, () => {
      draft.value = parts.slice(0, i + 1).join(' ')
      voice = 0.7 + Math.random() * 0.3
    }),
  )
  later(500 + parts.length * 300 + 700, () => send(draft.value))
}
function stopListening() {
  if (state.value !== 'listening') return
  clear()
  state.value = 'idle'
}
function reset() {
  clear()
  asked.value = null
  draft.value = ''
  state.value = 'idle'
}

// The energy field. Each state is a look; the field eases toward it, so any change mid-way is smooth.
type Look = {
  x: number
  y: number
  spread: number
  size: number
  swirl: number
  alpha: number
  ground: number
}
const LOOKS: Record<State, Look> = {
  idle: { x: 0.5, y: 0.58, spread: 0.36, size: 0.28, swirl: 0.12, alpha: 1, ground: 0 },
  listening: { x: 0.5, y: 0.9, spread: 0.5, size: 0.2, swirl: 0.3, alpha: 1, ground: 1 },
  thinking: { x: 0.5, y: 0.5, spread: 0.26, size: 0.16, swirl: 1.4, alpha: 0.6, ground: 0 },
  answer: { x: 0.5, y: 1.04, spread: 0.55, size: 0.24, swirl: 0.08, alpha: 0.55, ground: 0.6 },
}
const blobs = Array.from({ length: 8 }, (_, i) => ({
  pair: PAIRS[i % 4]!.map(hex),
  phase: (i / 8) * Math.PI * 2 + (i % 2) * 0.6,
  orbit: 0.6 + ((i * 37) % 10) / 25,
  speed: 0.75 + ((i * 53) % 10) / 20,
  size: 0.8 + ((i * 29) % 10) / 25,
}))
function hex(h: string) {
  const n = parseInt(h.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255] as const
}

const root = useTemplateRef('root')
const canvas = useTemplateRef('canvas')
const look: Look = { ...LOOKS.idle }
const lean = { x: 0, y: 0, tx: 0, ty: 0 }
let voice = 0
let t = 0
let hue = 0
let dark = false
let frame = 0
let raf = 0
let visible = false
let w = 0
let h = 0

function readScheme() {
  const m = root.value && getComputedStyle(root.value).backgroundColor.match(/\d+(\.\d+)?/g)
  if (m) dark = (+m[0]! * 0.299 + +m[1]! * 0.587 + +m[2]! * 0.114) / 255 < 0.5
}

function draw() {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx || !w) return
  ctx.clearRect(0, 0, w, h)
  // Overlaps add light in the dark and mix like inks on white: one plus one makes a third.
  ctx.globalCompositeOperation = dark ? 'screen' : 'source-over'
  const base = (dark ? 0.75 : 0.5) * look.alpha
  const cx = (look.x + lean.x) * w
  const cy = (look.y + lean.y) * h
  for (const [i, b] of blobs.entries()) {
    const a = b.phase + t * look.swirl * b.speed
    const x = cx + Math.cos(a) * look.spread * w * 0.5 * b.orbit
    const y = cy + Math.sin(a * 1.3) * look.spread * h * 0.5 * b.orbit * (1 - look.ground * 0.8)
    // Each blob takes its own share of the voice, so the band moves like a level meter.
    const say = voice * (0.6 + 0.4 * Math.sin(t * 9 + i * 1.7))
    const breathe = 1 + 0.06 * Math.sin(t * 1.4 + b.phase) * (1 - look.ground)
    const r = look.size * Math.max(w, h) * 0.5 * b.size * (breathe + say * 0.9)
    const k = (Math.sin(hue * b.speed + b.phase) + 1) / 2
    const [c1, c2] = b.pair
    const rgb = [0, 1, 2].map((j) => Math.round(c1![j]! + (c2![j]! - c1![j]!) * k)).join(' ')
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgb(${rgb} / ${base})`)
    g.addColorStop(0.45, `rgb(${rgb} / ${base * 0.45})`)
    g.addColorStop(1, `rgb(${rgb} / 0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

function tick(now: number) {
  const dt = Math.min(0.05, (now - (tick.last || now)) / 1000)
  tick.last = now
  const target = LOOKS[state.value]
  const ease = 1 - Math.exp(-dt * 3.5)
  for (const k of Object.keys(target) as (keyof Look)[]) look[k] += (target[k] - look[k]) * ease
  lean.x += (lean.tx - lean.x) * ease
  lean.y += (lean.ty - lean.y) * ease
  voice = Math.max(0, voice - dt * 2.2)
  t += dt
  // Colours drift slowly at rest and shift quickly while it thinks.
  hue += dt * (0.5 + look.swirl * 2.5)
  if (frame++ % 30 === 0) readScheme()
  draw()
  raf = visible ? requestAnimationFrame(tick) : 0
}
tick.last = 0

function run() {
  if (raf || reduced.value || !visible) return
  tick.last = 0
  raf = requestAnimationFrame(tick)
}
// Without motion the field holds still, and redraws only when its look or scheme changes.
let still: ReturnType<typeof setInterval> | undefined
function hold() {
  Object.assign(look, LOOKS[state.value])
  readScheme()
  draw()
}

function size() {
  const el = canvas.value
  if (!el) return
  // Half resolution: the field is all soft gradients, so it costs a quarter and looks the same.
  w = el.width = Math.max(1, Math.round(el.clientWidth / 2))
  h = el.height = Math.max(1, Math.round(el.clientHeight / 2))
  if (!raf) hold()
}
useResizeObserver(canvas, size)
useIntersectionObserver(root, ([entry]) => {
  visible = !!entry?.isIntersecting
  run()
})

function onMove(e: PointerEvent) {
  const r = root.value!.getBoundingClientRect()
  lean.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.12
  lean.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.08
}
function onLeave() {
  lean.tx = lean.ty = 0
}

onMounted(() => {
  root.value!.addEventListener('pointermove', onMove)
  root.value!.addEventListener('pointerleave', onLeave)
  still = setInterval(() => reduced.value && hold(), 400)
  size()
})
onBeforeUnmount(() => {
  clear()
  cancelAnimationFrame(raf)
  clearInterval(still)
})
</script>

<style scoped>
.frame {
  container-type: inline-size;
  position: relative;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  block-size: min(46rem, 85vh);
  overflow: hidden;
  color: var(--ui-text);
  background: var(--ui-background);
  -webkit-font-smoothing: antialiased;
}
.energy {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
}
.top,
.stage,
.ask {
  position: relative;
}

.top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
}
.name {
  font-size: 1.125rem;
  font-weight: 500;
}
.grow {
  flex: 1;
}

/* One plus one makes three: a square and a circle, a third hue where they meet. */
.mark {
  position: relative;
  display: inline-block;
  inline-size: 1.75rem;
  aspect-ratio: 1;
  flex: none;
}
.mark .sq {
  position: absolute;
  inset: 0 30% 30% 0;
  border-radius: 28%;
  background: #afe2fe;
}
.mark .ci {
  position: absolute;
  inset: 20% 0 0 20%;
  border-radius: 50%;
  background: radial-gradient(circle at 18% 18%, #9ba5fd 0 34%, transparent 58%), #0088fd;
}
.mark.small {
  inline-size: 1.5rem;
  margin-block-start: 0.125rem;
}
.mark.busy {
  animation: turn 1.6s linear infinite;
}
@keyframes turn {
  to {
    rotate: 1turn;
  }
}

.stage {
  min-block-size: 0;
}
.hello,
.thread {
  inline-size: min(100% - 2rem, 44rem);
  margin-inline: auto;
}
.hello {
  display: grid;
  gap: 2rem;
  padding-block: clamp(2rem, 12cqi, 7rem) 2rem;
}
.greet {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  font-size: clamp(2rem, 6cqi, 3.25rem);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
/* The greeting carries the brand's light: deep tones on white, bright ones in the dark. */
.lit {
  inline-size: fit-content;
  background: linear-gradient(
    90deg,
    light-dark(#1266cb, #85b0fd),
    light-dark(#3c69ee, #ff639f) 55%,
    light-dark(#fc413f, #ffb5e8)
  );
  background-clip: text;
  color: transparent;
}
.sub {
  color: var(--ui-text-muted);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.thread {
  display: grid;
  gap: 1.5rem;
  padding-block: 1.5rem 2rem;
}
.you {
  justify-self: end;
  max-inline-size: 80%;
  margin: 0;
  padding: 0.75rem 1.125rem;
  border-radius: 24px 4px 24px 24px;
  background: var(--ui-surface);
}
.reply {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 1rem;
}
.body {
  display: grid;
  gap: 1rem;
}
.answer,
.thinking {
  margin: 0;
  font-size: 1.0625rem;
  line-height: 1.6;
  text-wrap: pretty;
}
/* While it thinks, light runs through the words. */
.thinking {
  inline-size: fit-content;
  background: linear-gradient(
      90deg,
      var(--ui-text-muted) 0 35%,
      #3a90fd 45%,
      #ff639f 55%,
      var(--ui-text-muted) 65% 100%
    )
    0 0 / 300% 100%;
  background-clip: text;
  color: transparent;
  animation: sweep 1.8s linear infinite;
}
@keyframes sweep {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: 0 0;
  }
}
.answer span {
  display: inline-block;
}
.after {
  display: grid;
  gap: 0.75rem;
}
.acts {
  display: flex;
  gap: 0.125rem;
  margin-inline-start: -0.5rem;
  color: var(--ui-text-muted);
}

.ask {
  display: grid;
  gap: 0.5rem;
  inline-size: min(100% - 2rem, 44rem);
  margin: 0 auto 0.75rem;
}
.bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-block-size: 3.5rem;
  padding: 0.375rem;
  border-radius: 999px;
  /* Raised like the theme's fields: a rim, a shadow below; lit from above in the dark. */
  background: light-dark(var(--ui-background), var(--ui-surface));
  box-shadow:
    inset 0 1px 0 light-dark(transparent, rgb(255 255 255 / 0.08)),
    0 0 0 1px light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.06)),
    0 1px 2px light-dark(rgb(0 0 0 / 0.08), transparent),
    0 4px 12px -2px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.5));
}
.field {
  flex: 1;
  font-size: 1rem;
}

/* The light along the bar's edge: a trail at rest, brighter and turning while it listens or thinks. */
@property --spin {
  syntax: '<angle>';
  inherits: false;
  initial-value: 200deg;
}
.glow {
  position: absolute;
  inset: 0 0 auto;
  block-size: 3.5rem;
  border-radius: 999px;
  background: conic-gradient(
    from var(--spin),
    #0cbb5e,
    #3a90fd 18%,
    transparent 40% 62%,
    #fc413f 75%,
    #b18cff 88%,
    #0cbb5e
  );
  filter: blur(14px);
  opacity: 0.45;
  transition: opacity 400ms cubic-bezier(0.23, 1, 0.32, 1);
}
.ask:focus-within .glow {
  opacity: 0.7;
}
.frame[data-state='listening'] .glow,
.frame[data-state='thinking'] .glow {
  opacity: 1;
  animation: spin 2.4s linear infinite;
}
@keyframes spin {
  to {
    --spin: 560deg;
  }
}
.note {
  margin: 0;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .mark.busy,
  .glow,
  .thinking {
    animation: none !important;
  }
}
</style>
