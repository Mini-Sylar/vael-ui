<template>
  <div class="frame">
    <div class="app">
      <nav class="rail" aria-label="Sections">
        <span class="mark" aria-hidden="true"><PhMoonStars weight="fill" /></span>
        <Button
          v-for="item in sections"
          :key="item.value"
          v-tooltip="{ content: item.label, side: 'right' }"
          icon
          variant="ghost"
          :ui="{ root: 'knob' }"
          :aria-label="item.label"
          :pressed="section === item.value"
          @update:pressed="section = item.value"
        >
          <component :is="item.icon" :size="20" />
        </Button>
      </nav>

      <ScrollArea class="scroll" aria-label="Wind down">
        <div class="page">
          <header class="top">
            <div>
              <p class="hello">Good evening, Riley</p>
              <h3>Time to wind down</h3>
            </div>
            <Switch v-model="quiet" label="Do not disturb" />
          </header>

          <div class="grid">
            <Card class="sleep">
              <div class="dial">
                <Progress
                  type="circle"
                  class="ring"
                  :value="slept"
                  :max="goal"
                  label="Sleep last night"
                >
                  <span class="dial-text">
                    <span class="dial-figure">{{ hours(slept) }}</span>
                    <span class="dial-caption">of {{ goal }}h goal</span>
                  </span>
                </Progress>
              </div>
              <div class="sleep-side">
                <div class="sleep-head">
                  <p class="title">Sleep</p>
                  <span class="score">Score <AnimatedNumber :value="84" /></span>
                </div>
                <p class="muted">In bed 23:10 · up 06:22</p>
                <ul class="bars" aria-label="Hours slept this week">
                  <li
                    v-for="night in week"
                    :key="night.day"
                    :class="{ today: night.today }"
                    :aria-label="`${night.day}: ${hours(night.hours)}`"
                  >
                    <span class="bar">
                      <span class="fill" :style="{ blockSize: `${(night.hours / 9) * 100}%` }" />
                    </span>
                    <span class="day" aria-hidden="true">{{ night.day[0] }}</span>
                  </li>
                </ul>
              </div>
            </Card>

            <Card class="breathe">
              <p class="title">Breathe</p>
              <p class="muted">Four counts in, hold, four out.</p>
              <div class="orb-well">
                <Button
                  class="orb"
                  :class="{ full: phase === 'In' || phase === 'Hold' }"
                  :aria-label="breathing ? 'Stop breathing' : 'Start breathing'"
                  @click="toggle"
                >
                  <span class="orb-text">
                    <AnimatedText :value="breathing ? phase : 'Begin'" />
                    <span v-if="breathing" class="orb-count">{{ rounds }} of 6</span>
                  </span>
                </Button>
              </div>
            </Card>

            <Card class="sound">
              <div class="sound-head">
                <p class="title">Sounds</p>
                <SelectButton
                  v-model="sound"
                  :items="sounds"
                  :allow-empty="false"
                  aria-label="Sound"
                  size="sm"
                />
              </div>
              <div class="player">
                <Button icon variant="ghost" :ui="{ root: 'knob' }" aria-label="Previous sound">
                  <PhSkipBack :size="18" weight="fill" />
                </Button>
                <Button
                  icon
                  :ui="{ root: 'play' }"
                  :aria-label="playing ? 'Pause' : 'Play'"
                  @click="playing = !playing"
                >
                  <PhPause v-if="playing" :size="24" weight="fill" />
                  <PhPlay v-else :size="24" weight="fill" />
                </Button>
                <Button icon variant="ghost" :ui="{ root: 'knob' }" aria-label="Next sound">
                  <PhSkipForward :size="18" weight="fill" />
                </Button>
                <div class="volume">
                  <PhSpeakerLow :size="18" aria-hidden="true" />
                  <Slider v-model="volume" class="vol" aria-label="Volume" :max="100" />
                  <PhSpeakerHigh :size="18" aria-hidden="true" />
                </div>
              </div>
              <p class="muted">Fades out after 45 minutes</p>
            </Card>

            <Card class="water">
              <p class="title">Water</p>
              <div class="counter">
                <Button
                  icon
                  :ui="{ root: 'step' }"
                  aria-label="One glass less"
                  :disabled="glasses === 0"
                  @click="glasses--"
                >
                  <PhMinus :size="18" weight="bold" />
                </Button>
                <span class="count-well">
                  <AnimatedNumber :value="glasses" class="count" />
                </span>
                <Button
                  icon
                  :ui="{ root: 'step' }"
                  aria-label="One glass more"
                  :disabled="glasses === 8"
                  @click="glasses++"
                >
                  <PhPlus :size="18" weight="bold" />
                </Button>
              </div>
              <p class="muted center">of 8 glasses today</p>
            </Card>
          </div>
        </div>
      </ScrollArea>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, shallowRef } from 'vue'
import {
  AnimatedNumber,
  AnimatedText,
  Button,
  Card,
  Progress,
  ScrollArea,
  SelectButton,
  Slider,
  Switch,
  vTooltip,
} from 'vael-ui'
import {
  PhGear,
  PhHouse,
  PhMinus,
  PhMoonStars,
  PhMusicNotes,
  PhPause,
  PhPlay,
  PhPlus,
  PhSkipBack,
  PhSkipForward,
  PhSpeakerHigh,
  PhSpeakerLow,
  PhWind,
} from '@phosphor-icons/vue'

// A calm evening app: everything is pressed into or raised out of one surface.
const sections = [
  { label: 'Home', value: 'home', icon: PhHouse },
  { label: 'Sleep', value: 'sleep', icon: PhMoonStars },
  { label: 'Breathe', value: 'breathe', icon: PhWind },
  { label: 'Sounds', value: 'sounds', icon: PhMusicNotes },
  { label: 'Settings', value: 'settings', icon: PhGear },
]
const section = shallowRef('sleep')
const quiet = shallowRef(true)

const goal = 8
const slept = 7.2
const hours = (h: number) =>
  `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`
const week = [
  { day: 'Mon', hours: 6.4 },
  { day: 'Tue', hours: 7.1 },
  { day: 'Wed', hours: 5.8 },
  { day: 'Thu', hours: 7.6 },
  { day: 'Fri', hours: 8.2 },
  { day: 'Sat', hours: 8.6 },
  { day: 'Sun', hours: 7.2, today: true },
]

// Box breathing: four seconds a phase, six rounds.
const phases = ['In', 'Hold', 'Out'] as const
const phase = shallowRef<(typeof phases)[number]>('In')
const rounds = shallowRef(1)
const breathing = shallowRef(false)
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => {
  clearInterval(timer)
  breathing.value = false
  phase.value = 'In'
  rounds.value = 1
}
const toggle = () => {
  if (breathing.value) return stop()
  breathing.value = true
  timer = setInterval(() => {
    const next = (phases.indexOf(phase.value) + 1) % phases.length
    if (next === 0 && ++rounds.value > 6) return stop()
    phase.value = phases[next]!
  }, 4000)
}
onUnmounted(() => clearInterval(timer))

const sounds = [
  { label: 'Rain', value: 'rain' },
  { label: 'Forest', value: 'forest' },
  { label: 'Waves', value: 'waves' },
]
const sound = shallowRef('rain')
const playing = shallowRef(false)
const volume = shallowRef(40)
const glasses = shallowRef(5)
</script>

<style scoped>
.frame {
  container-type: inline-size;
  /* The theme's light and shade, for the scene's own wells and knobs. */
  --lit: oklch(from var(--ui-surface) calc(l + 0.06) c h);
  --shade: oklch(from var(--ui-surface) calc(l - 0.09) c h);
  --raised: 6px 6px 12px var(--shade), -6px -6px 12px var(--lit);
  --raised-lg: 12px 12px 24px var(--shade), -12px -12px 24px var(--lit);
  --pressed: inset 4px 4px 8px var(--shade), inset -4px -4px 8px var(--lit);
  --pressed-sm: inset 2px 2px 4px var(--shade), inset -2px -2px 4px var(--lit);
}
.app {
  display: grid;
  grid-template-columns: 5rem minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background: var(--ui-surface);
}
.rail {
  display: grid;
  align-content: start;
  justify-items: center;
  gap: 1.25rem;
  padding-block: 1.5rem;
}
.mark {
  display: grid;
  place-items: center;
  inline-size: 2.75rem;
  aspect-ratio: 1;
  margin-block-end: 1rem;
  border-radius: 50%;
  box-shadow: var(--raised);
  color: var(--ui-primary);
  font-size: 1.25rem;
}
/* Round knobs: raised at rest, sunk when chosen (the theme's ghost press). */
.knob {
  inline-size: 2.75rem;
  block-size: 2.75rem;
  border-radius: 50%;
  color: var(--ui-text-muted);
}
.rail .knob:not([aria-pressed='true']) {
  box-shadow: var(--raised);
}
.page {
  display: grid;
  gap: 1.75rem;
  padding: 1.75rem 2rem 2.5rem 1rem;
}
.top {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 1rem;
}
.hello {
  margin: 0;
  color: var(--ui-text-muted);
}
.top h3 {
  margin: 0.125rem 0 0;
  font-size: 1.75rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 17rem;
  gap: 1.75rem;
}
.title {
  margin: 0;
  font-weight: 700;
}
.muted {
  margin: 0.25rem 0 0;
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
.center {
  text-align: center;
}

/* Sleep: a dial sunk into the card, the week as pressed tubes beside it. */
.sleep {
  grid-column: span 2;
}
.sleep :deep(.ui-card-body) {
  display: flex;
  align-items: center;
  gap: 2.25rem;
  padding: 1.75rem;
}
.dial {
  display: grid;
  place-items: center;
  flex: none;
  inline-size: 12rem;
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: var(--pressed);
}
.ring {
  --ui-progress-ring-size: 9.5rem;
}
.dial-text {
  display: grid;
  justify-items: center;
}
.dial-figure {
  font-size: 1.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.dial-caption {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.sleep-side {
  flex: 1;
  min-inline-size: 0;
}
.sleep-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.score {
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  box-shadow: var(--pressed-sm);
  color: var(--ui-success);
  font-size: 0.8125rem;
  font-weight: 700;
}
.bars {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
}
.bars li {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
}
.bar {
  display: flex;
  align-items: end;
  inline-size: 1.25rem;
  block-size: 7rem;
  padding: 3px;
  border-radius: 999px;
  box-shadow: var(--pressed-sm);
}
.fill {
  inline-size: 100%;
  border-radius: 999px;
  background: color-mix(in oklch, var(--ui-primary) 45%, var(--ui-surface));
}
.today .fill {
  background: var(--ui-primary);
}
.day {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 700;
}
.today .day {
  color: var(--ui-primary);
}

/* Breathe: one big raised button in a pressed well; it swells while you breathe in. */
.breathe {
  grid-row: span 2;
}
.breathe :deep(.ui-card-body) {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  block-size: 100%;
  padding: 1.75rem;
}
.orb-well {
  display: grid;
  place-items: center;
  justify-self: center;
  align-self: center;
  inline-size: 12rem;
  aspect-ratio: 1;
  margin-block-start: 1.5rem;
  border-radius: 50%;
  box-shadow: var(--pressed);
}
.orb {
  inline-size: 8.5rem;
  block-size: 8.5rem;
  border-radius: 50%;
  box-shadow: var(--raised-lg);
  color: var(--ui-primary);
  font-size: 1.125rem;
  font-weight: 700;
  scale: 0.86;
  transition:
    scale 4s cubic-bezier(0.45, 0, 0.55, 1),
    box-shadow 0.2s ease-out;
}
.orb.full {
  scale: 1;
}
.orb-text {
  display: grid;
  justify-items: center;
}
.orb-count {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
}
@media (prefers-reduced-motion: reduce) {
  .orb {
    transition: box-shadow 0.2s ease-out;
  }
}

/* Sounds: a raised play key between two small knobs. */
.sound-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.player {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1.25rem;
  margin-block: 1.5rem 0.5rem;
}
.player .knob {
  box-shadow: var(--raised);
}
.play {
  inline-size: 3.75rem;
  block-size: 3.75rem;
  border-radius: 50%;
  color: var(--ui-primary);
}
.volume {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.75rem;
  flex-basis: 100%;
  margin-block-start: 0.5rem;
  color: var(--ui-text-muted);
}
.vol {
  flex: 1;
}

/* Water: a number sunk in a well between two raised keys. */
.water :deep(.ui-card-body) {
  display: grid;
  gap: 0.75rem;
  padding: 1.75rem;
}
.counter {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.25rem;
  margin-block-start: 0.5rem;
}
.step {
  inline-size: 2.75rem;
  block-size: 2.75rem;
  border-radius: 50%;
}
.count-well {
  display: grid;
  place-items: center;
  inline-size: 5rem;
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: var(--pressed);
}
.count {
  font-size: 2rem;
  font-weight: 700;
}

@container (max-width: 60rem) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .breathe {
    grid-row: auto;
  }
}
@container (max-width: 42rem) {
  .app {
    grid-template-columns: minmax(0, 1fr);
  }
  .rail {
    display: none;
  }
  .page {
    padding-inline: 1.25rem;
  }
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .sleep,
  .breathe {
    grid-column: auto;
  }
  .sleep :deep(.ui-card-body) {
    flex-direction: column;
  }
  .sleep-side {
    align-self: stretch;
  }
}
</style>
