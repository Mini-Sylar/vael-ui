<template>
  <section class="playground">
    <div class="playground-toolbar">
      <SelectButton
        v-model="defaultVariant"
        size="sm"
        :allow-empty="false"
        :items="[
          { label: 'Vue DOM', value: 'vdom' },
          { label: 'Vapor', value: 'vapor' },
        ]"
      />
    </div>

    <div class="playground-body">
      <div class="playground-preview">
        <component
          :is="chartComponent"
          :key="defaultVariant"
          :chart="chart"
          :height="height"
          :motion="motion && { replay }"
          aria-label="Nights booked by weekday"
        />
      </div>

      <div class="playground-controls">
        <div class="control-row">
          <label id="ctl-type-label" for="ctl-type">type</label>
          <Select
            id="ctl-type"
            aria-labelledby="ctl-type-label"
            size="sm"
            class="control-input"
            :items="types"
            v-model="type"
          />
          <!-- Only five types fit the controls here; the other 23 live in the guide. -->
          <Button
            :as="RouterLink"
            :to="{ name: 'charts-overview' }"
            variant="link"
            size="sm"
            class="control-more"
          >
            {{ t('chartDocs.moreTypes') }}
            <template #trailing><PhArrowRight :size="12" aria-hidden="true" /></template>
          </Button>
        </div>
        <div class="control-row">
          <label id="ctl-series-label" for="ctl-series">series</label>
          <InputNumber
            id="ctl-series"
            aria-labelledby="ctl-series-label"
            size="sm"
            class="control-input"
            v-model="count"
            :min="1"
            :max="3"
            :disabled="round"
          />
        </div>
        <div class="control-row control-row--inline">
          <label for="ctl-stacked">stacked</label>
          <Switch id="ctl-stacked" v-model="stackedOn" :disabled="!canStack" />
        </div>
        <div class="control-row control-row--inline">
          <label for="ctl-across">horizontal</label>
          <Switch id="ctl-across" v-model="across" :disabled="type !== 'bar'" />
        </div>
        <div class="control-row control-row--inline">
          <label for="ctl-dither">dither</label>
          <Switch id="ctl-dither" v-model="dither" :disabled="type === 'line'" />
        </div>
        <div class="control-row">
          <label id="ctl-height-label" for="ctl-height">height</label>
          <InputNumber
            id="ctl-height"
            aria-labelledby="ctl-height-label"
            size="sm"
            class="control-input"
            v-model="height"
            :min="160"
            :max="400"
            :step="20"
          />
        </div>
        <div class="control-row control-row--inline">
          <label for="ctl-motion">motion</label>
          <Switch id="ctl-motion" v-model="motion" />
        </div>
        <Button size="sm" variant="outline" :disabled="!motion" @click="replay++">Replay</Button>
      </div>
    </div>

    <CodeBlock lang="vue" :code="code" />
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { PhArrowRight } from '@phosphor-icons/vue'
import { Button, InputNumber, Select, SelectButton, Switch } from 'vael-ui'
import { Chart } from 'vael-ui/chart'
import { useVaporComponents } from '../composables/useVaporComponents'
import CodeBlock from '../components/CodeBlock.vue'
import { defaultVariant } from '../preferences'

const { t } = useI18n()

const vapor = useVaporComponents()
const chartComponent = computed<Component>(() =>
  defaultVariant.value === 'vapor' && vapor.value.Chart ? vapor.value.Chart : (Chart as Component),
)

const week = [
  { day: 'Mon', suites: 4, doubles: 7, singles: 3 },
  { day: 'Tue', suites: 3, doubles: 6, singles: 2 },
  { day: 'Wed', suites: 5, doubles: 8, singles: 3 },
  { day: 'Thu', suites: 6, doubles: 9, singles: 4 },
  { day: 'Fri', suites: 9, doubles: 12, singles: 6 },
  { day: 'Sat', suites: 11, doubles: 14, singles: 6 },
  { day: 'Sun', suites: 7, doubles: 10, singles: 5 },
]
const KEYS = ['suites', 'doubles', 'singles'] as const

const type = shallowRef<'bar' | 'line' | 'area' | 'pie' | 'donut'>('bar')
const types = ['bar', 'line', 'area', 'pie', 'donut'].map((t) => ({ label: t, value: t }))
const dither = shallowRef(false)
const count = shallowRef(2)
const stackedOn = shallowRef(false)
const across = shallowRef(false)
const height = shallowRef(260)
const motion = shallowRef(true)
const replay = shallowRef(0)

const categories = computed(() => KEYS.slice(0, count.value))
const round = computed(() => type.value === 'pie' || type.value === 'donut')
const canStack = computed(() => type.value === 'bar' || type.value === 'area')
const stacked = computed(() => stackedOn.value && canStack.value)
const fill = computed(() => (dither.value && type.value !== 'line' ? 'dither' : undefined))

// A pie sizes each day's slice by suites; the rest draw one series per key.
const totals = week.map((d) => ({ day: d.day, suites: d.suites }))
const chart = computed(() => {
  if (round.value)
    return {
      type: type.value as 'pie',
      data: totals,
      name: 'day' as const,
      value: 'suites' as const,
      fill: fill.value,
    }
  return {
    type: type.value as 'bar',
    data: week,
    x: 'day' as const,
    y: categories.value,
    stacked: stacked.value,
    horizontal: across.value && type.value === 'bar',
    fill: fill.value,
  }
})

const code = computed(() => {
  const pkg = defaultVariant.value === 'vapor' ? 'vael-ui/vapor' : 'vael-ui'
  const keys = categories.value.map((k) => `'${k}'`).join(', ')
  const fields = round.value
    ? [`type: '${type.value}'`, 'data: week', `name: 'day'`, `value: 'suites'`]
    : [
        `type: '${type.value}'`,
        'data: week',
        `x: 'day'`,
        `y: ${count.value === 1 ? keys : `[${keys}]`}`,
        ...(stacked.value ? ['stacked: true'] : []),
        ...(across.value && type.value === 'bar' ? ['horizontal: true'] : []),
      ]
  if (fill.value) fields.push(`fill: 'dither'`)
  const props = [
    height.value === 260 ? '' : `\n    :height="${height.value}"`,
    motion.value ? '' : '\n    :motion="false"',
  ].join('')
  return `<script setup lang="ts">
import { Chart } from '${pkg}/chart'

const week = [
  { day: 'Mon', suites: 4, doubles: 7, singles: 3 },
  { day: 'Tue', suites: 3, doubles: 6, singles: 2 },
  // …
]
</${'script'}>

<template>
  <Chart
    :chart="{ ${fields.join(', ')} }"${props}
    aria-label="Nights booked by weekday"
  />
</template>`
})
</script>

<style scoped>
.playground {
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  overflow: hidden;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04);
}

.playground-toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-muted);
}

.playground-body {
  display: grid;
  grid-template-columns: 1fr 15rem;
}

.playground-preview {
  position: relative;
  padding: 2rem 2.25rem;
  min-width: 0;
}

.playground-controls {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-left: 1px solid var(--ui-border);
  background: var(--ui-muted);
}

.control-row {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

/* Reads as a link: accent colour, always underlined, flush with the field above. */
.control-more {
  align-self: flex-start;
  padding-inline: 0;
  color: var(--docs-accent, var(--ui-info));
  text-decoration: underline;
  text-decoration-color: color-mix(in oklch, currentColor 40%, transparent);
  text-underline-offset: 3px;
}
.control-more:hover {
  text-decoration-color: currentColor;
}
.control-row--inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.control-row label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--ui-text-muted);
}

.control-input {
  width: 100%;
}

.playground :deep(.code-block) {
  border: none;
  border-radius: 0;
  border-top: 1px solid var(--ui-border);
}

@media (max-width: 700px) {
  .playground-body {
    grid-template-columns: 1fr;
  }
}
</style>
