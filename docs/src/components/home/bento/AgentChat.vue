<template>
  <div ref="root" class="ag" :data-stage="stage">
    <p class="ag-ask" :data-on="stage >= 1 || undefined">
      <span>{{ ask.slice(0, typed) }}</span><span class="ag-ghost">{{ ask.slice(typed) }}</span>
    </p>
    <div class="ag-answer">
      <span
        class="ag-avatar"
        :data-on="stage >= 2 || undefined"
        :data-thinking="stage === 2 || undefined"
        aria-hidden="true"
      >
        <PhSparkle weight="fill" />
      </span>
      <div class="ag-body">
        <p class="ag-text">
          <template v-for="(word, i) in answerWords" :key="i"
            ><span class="ag-word" :data-on="i < said || undefined">{{ word }}</span
            >{{ spaced && i < answerWords.length - 1 ? ' ' : '' }}</template
          >
        </p>
        <div class="ag-card-slot" :data-on="stage >= 4 || undefined">
          <Skeleton :loading="stage === 4">
            <Card class="ag-card">
              <div class="ag-card-head">
                <span>{{ t('home.bento.agentCard') }}</span>
                <Tag size="sm" variant="success">+18%</Tag>
              </div>
              <AnimatedNumber class="ag-number" :value="stage >= 5 ? 1284 : 0" />
              <div class="ag-spark" data-skeleton-block>
                <Chart
                  v-if="stage >= 5"
                  :chart="{
                    type: 'area',
                    data: week,
                    x: 'day',
                    y: 'signups',
                    fill: 'dither',
                    grid: false,
                  }"
                  :height="96"
                  :aria-label="t('home.bento.agentCard')"
                />
              </div>
            </Card>
          </Skeleton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AnimatedNumber, Card, Skeleton, Tag } from 'vael-ui'
import { Chart } from 'vael-ui/chart'
import { PhSparkle } from '@phosphor-icons/vue'
import { useLiveCard } from '../useLiveCard'

const { t } = useI18n()
const week = [
  { day: 'Mon', signups: 140 },
  { day: 'Tue', signups: 152 },
  { day: 'Wed', signups: 148 },
  { day: 'Thu', signups: 171 },
  { day: 'Fri', signups: 236 },
  { day: 'Sat', signups: 214 },
  { day: 'Sun', signups: 223 },
]
const ask = computed(() => t('home.bento.agentAsk'))
// CJK answers have no spaces: they stream a few characters at a time instead.
const spaced = computed(() => t('home.bento.agentAnswer').includes(' '))
const answerWords = computed(() => {
  const text = t('home.bento.agentAnswer')
  return spaced.value ? text.split(' ') : (text.match(/.{1,3}/gu) ?? [text])
})

// The page HTML holds the finished exchange; it replays from the start while on screen.
// 0 nothing, 1 the question types in, 2 thinking, 3 the answer streams, 4 the card loads, 5 done.
const stage = shallowRef(5)
const typed = shallowRef(Number.POSITIVE_INFINITY)
const said = shallowRef(Number.POSITIVE_INFINITY)

const root = useTemplateRef<HTMLElement>('root')
const { active, reduced } = useLiveCard(root)
let timer: ReturnType<typeof setTimeout> | undefined
const wait = (ms: number) => new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
let run = 0

async function play(id: number) {
  const live = () => id === run
  stage.value = 0
  typed.value = 0
  said.value = 0
  await wait(500)
  stage.value = 1
  while (live() && typed.value < ask.value.length) {
    typed.value++
    await wait(28)
  }
  if (!live()) return
  await wait(250)
  stage.value = 2
  await wait(900)
  if (!live()) return
  stage.value = 3
  while (live() && said.value < answerWords.value.length) {
    said.value++
    await wait(55)
  }
  if (!live()) return
  await wait(200)
  stage.value = 4
  await wait(900)
  if (!live()) return
  stage.value = 5
  await wait(6000)
  if (live()) play(id)
}

watch(active, (on) => {
  clearTimeout(timer)
  run++
  if (on && !reduced.value) play(run)
  else if (!on) {
    stage.value = 5
    typed.value = Number.POSITIVE_INFINITY
    said.value = Number.POSITIVE_INFINITY
  }
})
onScopeDispose(() => {
  clearTimeout(timer)
  run++
})
</script>

<style scoped>
.ag {
  display: grid;
  gap: 0.9rem;
  inline-size: min(100%, 22rem);
  font-size: 0.8125rem;
}

.ag p {
  margin: 0;
}

.ag-ask {
  justify-self: end;
  padding: 0.45rem 0.8rem;
  border-radius: 1rem 1rem 0.3rem 1rem;
  background: var(--ui-primary);
  color: var(--ui-primary-contrast);
}

.ag-answer {
  display: flex;
  gap: 0.6rem;
}

.ag-avatar {
  display: grid;
  place-items: center;
  flex: none;
  inline-size: 1.6rem;
  block-size: 1.6rem;
  border-radius: 50%;
  background: var(--ui-muted);
  color: var(--docs-accent, var(--ui-text));
}

.ag-body {
  display: grid;
  gap: 0.6rem;
  flex: 1;
  min-inline-size: 0;
}

.ag-card {
  padding: 0.8rem 0.9rem 0.5rem;
}

.ag-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--ui-text-muted);
}

.ag-number {
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.ag-spark {
  block-size: 96px;
}

/* Every part holds its place from the start, so nothing below it moves as it plays. */
.ag-ghost {
  opacity: 0;
}

.ag-ask,
.ag-avatar,
.ag-card-slot {
  transition:
    opacity 260ms var(--ui-ease-out),
    translate 260ms var(--ui-ease-out);
}

.ag-ask:not([data-on]),
.ag-avatar:not([data-on]),
.ag-card-slot:not([data-on]) {
  opacity: 0;
  translate: 0 6px;
}

.ag-word {
  transition:
    opacity 220ms var(--ui-ease-out),
    filter 220ms var(--ui-ease-out);
}

.ag-word:not([data-on]) {
  opacity: 0;
  filter: blur(3px);
}

.ag-avatar[data-thinking] :deep(svg) {
  animation: ag-think 900ms ease-in-out infinite;
}

@keyframes ag-think {
  50% {
    opacity: 0.35;
    scale: 0.8;
  }
}
</style>
