<template>
  <div ref="root" class="frame" :class="{ flat }" :data-state="state">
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
          <span>Hello, <span class="lit">Alex</span></span>
          <span class="sub">What should we make today?</span>
        </h3>
        <div class="chips">
          <Glow v-for="s in suggestions" :key="s.prompt">
            <Button variant="secondary" :disabled="state !== 'idle'" @click="send(s.prompt)">
              <template #leading>
                <component :is="s.icon" :size="18" weight="fill" :style="{ color: s.tint }" />
              </template>
              {{ s.prompt }}
            </Button>
          </Glow>
        </div>
      </section>

      <section
        v-else
        ref="thread"
        class="thread"
        :style="lensing ? { filter: `url(#${lensId})` } : undefined"
      >
        <p class="you">{{ asked.prompt }}</p>
        <div class="reply" aria-live="polite">
          <span
            ref="mark"
            class="mark small"
            :class="{ busy: state === 'thinking' }"
            aria-hidden="true"
          >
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
      <div ref="shell" class="shell">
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
      </div>
      <p class="note">Answers here are written ahead of time. Nothing leaves this page.</p>
    </form>

    <canvas ref="sparkCanvas" class="sparks" aria-hidden="true" />
    <!-- The shockwave when an answer lands: a ring of swell, each colour bent its own amount. -->
    <svg v-if="map" class="defs" aria-hidden="true" focusable="false">
      <filter
        :id="lensId"
        x="-10%"
        y="-10%"
        width="120%"
        height="120%"
        color-interpolation-filters="sRGB"
      >
        <feFlood flood-color="rgb(128, 128, 128)" result="flat" />
        <feImage ref="lensImage" :href="map" preserveAspectRatio="none" result="lens" />
        <feComposite in="lens" in2="flat" operator="over" result="map" />
        <feDisplacementMap
          v-for="c in ['r', 'g', 'b']"
          :key="c"
          ref="displace"
          in="SourceGraphic"
          in2="map"
          scale="0"
          xChannelSelector="R"
          yChannelSelector="G"
          :result="`shift-${c}`"
        />
        <feColorMatrix in="shift-r" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r" />
        <feColorMatrix in="shift-g" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g" />
        <feColorMatrix in="shift-b" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b" />
        <feBlend in="r" in2="g" mode="screen" result="rg" />
        <feBlend in="rg" in2="b" mode="screen" />
      </filter>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { useIntersectionObserver, usePreferredReducedMotion, useResizeObserver } from '@vueuse/core'
import { Avatar, Button, Input, Menu, ScrollArea, SelectButton } from 'vael-ui'
import type { MenuEntry } from 'vael-ui'
import { animate, vAnimate } from 'vael-ui/motion'
import { createEnergy } from './google/energy'
import { lensBox, lensMap } from './google/lens'
import { createSparks } from './google/sparks'
import Glow from './google/Glow.vue'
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
    else {
      land()
      stream()
    }
  })
}
function stream() {
  shown.value++
  voice = Math.max(voice, 0.2)
  if (shown.value < words.value.length) later(45, stream)
}

// Talking is acted out: light gathers into the mic, then each word lifts the horizon.
function listen() {
  clear()
  asked.value = null
  draft.value = ''
  state.value = 'listening'
  const at = micPoint()
  if (at && !reduced.value) {
    sparks?.gather(at.x, at.y, clock(), COLORS)
    animate(shell.value!, { scale: [1, 0.97, 1] }, { duration: 520 })
  }
  const parts = VOICE.split(' ')
  parts.forEach((w, i) =>
    later(500 + i * 300, () => {
      draft.value = parts.slice(0, i + 1).join(' ')
      voice = 0.7 + Math.random() * 0.3
      const box = shell.value?.getBoundingClientRect()
      const frame = root.value?.getBoundingClientRect()
      if (box && frame && !reduced.value) {
        const x = box.left - frame.left + Math.random() * box.width
        sparks?.burst(x, box.top - frame.top, clock(), COLORS, 5, 36)
      }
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

// The field. Each state is a look; the field eases toward it, so a change mid-way stays smooth.
type Look = { level: number; wave: number; think: number; flow: number; alpha: number; rim: number }
const LOOKS: Record<State, Look> = {
  // A low calm horizon, blue and pink.
  idle: { level: 0.2, wave: 0.035, think: 0, flow: 0.25, alpha: 1, rim: 0.3 },
  // It rises, takes the four colours and ripples with the voice; the bar lights.
  listening: { level: 0.3, wave: 0.03, think: 0, flow: 1, alpha: 1, rim: 1 },
  // A highlight glides along the edge.
  thinking: { level: 0.24, wave: 0.03, think: 1, flow: 0.6, alpha: 1, rim: 0.8 },
  // It settles low and quiet under the answer.
  answer: { level: 0.1, wave: 0.02, think: 0, flow: 0.15, alpha: 0.75, rim: 0.2 },
}
const COLORS = PAIRS.flat()

const root = useTemplateRef('root')
const canvas = useTemplateRef('canvas')
const sparkCanvas = useTemplateRef('sparkCanvas')
const shell = useTemplateRef('shell')
const thread = useTemplateRef('thread')
const mark = useTemplateRef('mark')
const lensImage = useTemplateRef('lensImage')
const displace = useTemplateRef<SVGFEDisplacementMapElement[]>('displace')
const lensId = `lens-${useId().replace(/[^\w-]/g, '')}`
const map = shallowRef<string | null>(null)
const lensing = shallowRef(false)
const flat = shallowRef(false)

let energy: ReturnType<typeof createEnergy> = null
let sparks: ReturnType<typeof createSparks> | null = null
const look: Look = { ...LOOKS.idle }
const lean = { x: 0, tx: 0 }
let voice = 0
let deep = 0
let t = 0
let dark = false
let bg: [number, number, number] = [1, 1, 1]
let bar: [number, number, number, number] = [0, 0, 0, 0]
let focused = false
let frame = 0
let raf = 0
let last = 0
let visible = false
let lensAt = -1
const clock = () => performance.now() / 1000

function readScheme() {
  const m = root.value && getComputedStyle(root.value).backgroundColor.match(/\d+(\.\d+)?/g)
  if (!m) return
  bg = [+m[0]! / 255, +m[1]! / 255, +m[2]! / 255]
  dark = bg[0] * 0.299 + bg[1] * 0.587 + bg[2] * 0.114 < 0.5
}
function micPoint() {
  const box = shell.value?.getBoundingClientRect()
  const frame = root.value?.getBoundingClientRect()
  return box && frame
    ? { x: box.right - frame.left - 28, y: box.top - frame.top + box.height / 2 }
    : null
}

// The answer lands: sparks off the mark, and a ring of swell runs out across the reply.
function land() {
  const m = mark.value?.getBoundingClientRect()
  const frame = root.value?.getBoundingClientRect()
  if (m && frame)
    sparks?.burst(
      m.left - frame.left + m.width / 2,
      m.top - frame.top + m.height / 2,
      clock(),
      COLORS,
      26,
    )
  lensAt = clock()
  lensing.value = !!map.value
}
function lens(now: number) {
  if (lensAt < 0) return
  const k = (now - lensAt) / 0.85
  const el = thread.value
  const m = mark.value
  if (k >= 1 || !el || !m) {
    lensAt = -1
    lensing.value = false
    return
  }
  const box = el.getBoundingClientRect()
  const at = m.getBoundingClientRect()
  const ox = at.left - box.left + at.width / 2
  const oy = at.top - box.top + at.height / 2
  const radius = Math.max(1, (1 - (1 - k) ** 3) * Math.hypot(box.width, box.height))
  const size = lensBox(radius)
  const image = lensImage.value
  image?.setAttribute('x', String(ox - size / 2))
  image?.setAttribute('y', String(oy - size / 2))
  image?.setAttribute('width', String(size))
  image?.setAttribute('height', String(size))
  const strength = (1 - k) ** 1.5 * 34
  displace.value?.forEach((node, i) =>
    node.setAttribute('scale', String(strength * (0.72 + i * 0.28))),
  )
}

function measureBar() {
  const box = shell.value?.querySelector('.bar')?.getBoundingClientRect()
  const frame = root.value?.getBoundingClientRect()
  if (box && frame) bar = [box.left - frame.left, box.top - frame.top, box.width, box.height]
}
function paint() {
  const el = canvas.value
  energy?.draw({
    time: t,
    level: look.level,
    wave: look.wave,
    voice,
    think: look.think,
    flow: look.flow,
    alpha: look.alpha,
    peak: 0.5 + lean.x,
    bar,
    rim: Math.max(look.rim, focused ? 0.6 : 0),
    deep,
    dark,
    bg,
    scale: el ? el.clientWidth / Math.max(1, el.width) : 2,
  })
}

function tick(now: number) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
  last = now
  const target = LOOKS[state.value]
  const ease = 1 - Math.exp(-dt * 3)
  for (const k of Object.keys(target) as (keyof Look)[]) look[k] += (target[k] - look[k]) * ease
  lean.x += (lean.tx - lean.x) * ease
  voice = Math.max(0, voice - dt * 2.2)
  // Deep comes in slowly, and the whole field slows with it.
  deep += ((mode.value === 'deep' ? 1 : 0) - deep) * (1 - Math.exp(-dt * 1.6))
  t += dt * (1 - 0.45 * deep)
  if (frame++ % 30 === 0) {
    readScheme()
    measureBar()
  }
  paint()
  sparks?.draw(now / 1000, dark)
  lens(now / 1000)
  raf = visible ? requestAnimationFrame(tick) : 0
}
function run() {
  if (raf || reduced.value || !visible) return
  last = 0
  raf = requestAnimationFrame(tick)
}
// Without motion the field holds still, and redraws only when its look or scheme changes.
let still: ReturnType<typeof setInterval> | undefined
function hold() {
  Object.assign(look, LOOKS[state.value])
  deep = mode.value === 'deep' ? 1 : 0
  readScheme()
  paint()
}

function size() {
  const el = canvas.value
  const box = root.value
  if (!el || !box) return
  // Half resolution: the field is all soft light, so it costs a quarter and looks the same.
  el.width = Math.max(1, Math.round(el.clientWidth / 2))
  el.height = Math.max(1, Math.round(el.clientHeight / 2))
  sparks?.size(box.clientWidth, box.clientHeight)
  measureBar()
  if (!raf) hold()
}
useResizeObserver(root, size)
useIntersectionObserver(root, ([entry]) => {
  visible = !!entry?.isIntersecting
  run()
})

// The horizon's crown leans a little toward the pointer.
function onMove(e: PointerEvent) {
  const r = root.value!.getBoundingClientRect()
  lean.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.25
}
function onLeave() {
  lean.tx = 0
}

onMounted(() => {
  energy = createEnergy(canvas.value!)
  flat.value = !energy
  sparks = createSparks(sparkCanvas.value!)
  map.value = lensMap()
  root.value!.addEventListener('pointermove', onMove)
  root.value!.addEventListener('pointerleave', onLeave)
  shell.value!.addEventListener('focusin', () => (focused = true))
  shell.value!.addEventListener('focusout', () => (focused = false))
  still = setInterval(() => reduced.value && hold(), 400)
  size()
})
onBeforeUnmount(() => {
  clear()
  cancelAnimationFrame(raf)
  clearInterval(still)
  energy?.dispose()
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
.sparks {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
  z-index: 2;
}
.defs {
  position: absolute;
  inline-size: 0;
  block-size: 0;
}
/* Without WebGL, the light holds still in plain gradients. */
.flat {
  background:
    radial-gradient(40% 30% at 40% 62%, rgb(58 144 253 / 0.22), transparent),
    radial-gradient(35% 28% at 60% 66%, rgb(255 99 159 / 0.18), transparent), var(--ui-background);
}
.flat .energy {
  display: none;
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
/* The name carries the brand's light, swept in once as the greeting appears. */
.lit {
  background: linear-gradient(
      90deg,
      light-dark(#1266cb, #85b0fd),
      light-dark(#3c69ee, #a78bfa) 16%,
      light-dark(#d6336c, #ff639f) 30%,
      light-dark(#fc413f, #ffb5e8) 40%,
      var(--ui-text) 58%
    )
    0 0 / 250% 100%;
  background-clip: text;
  color: transparent;
  animation: arrive 1.4s cubic-bezier(0.23, 1, 0.32, 1) both;
}
@keyframes arrive {
  from {
    background-position: 100% 0;
  }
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

/* The bar's light is the field's: the shader draws it round the pill, so no border here. */
.note {
  margin: 0;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .mark.busy,
  .lit,
  .thinking {
    animation: none !important;
  }
}
</style>
