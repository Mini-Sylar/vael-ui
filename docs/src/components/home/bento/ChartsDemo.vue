<template>
  <div ref="root" class="chd">
    <SelectButton
      v-model="type"
      size="sm"
      :items="types"
      :allow-empty="false"
      :aria-label="t('home.bento.chartsTitle')"
    />
    <div class="chd-plot">
      <Chart :chart="chart" :height="height" :aria-label="t('home.bento.chartsTitle')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'
import type { ChartConfig } from 'vael-ui/chart'
import { useLiveCard, useTicker } from '../useLiveCard'

withDefaults(defineProps<{ height?: number }>(), { height: 190 })
const { t } = useI18n()
const types = [
  { label: 'bar', value: 'bar' },
  { label: 'area', value: 'area' },
  { label: 'line', value: 'line' },
  { label: 'donut', value: 'donut' },
] as const
type Kind = (typeof types)[number]['value']
const type = shallowRef<Kind>('bar')

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKS = [
  [14, 11, 16, 19, 27, 31, 22],
  [18, 15, 13, 22, 24, 28, 26],
  [12, 17, 21, 18, 30, 25, 19],
]
const week = shallowRef(0)
const rows = computed(() => DAYS.map((day, i) => ({ day, signups: WEEKS[week.value]![i]! })))

// New data every few seconds while it's on screen: each mark springs to its place.
const root = useTemplateRef<HTMLElement>('root')
const { active } = useLiveCard(root)
useTicker(
  () => active.value,
  2600,
  () => (week.value = (week.value + 1) % WEEKS.length),
)

type Row = { day: string; signups: number }
const chart = computed<ChartConfig<Row>>(() => {
  const data = rows.value
  const fill = 'dither' as const
  if (type.value === 'donut')
    return { type: 'donut', data: data.slice(0, 4), name: 'day', value: 'signups', fill }
  if (type.value === 'area') return { type: 'area', data, x: 'day', y: 'signups', fill }
  if (type.value === 'line') return { type: 'line', data, x: 'day', y: 'signups' }
  return { type: 'bar', data, x: 'day', y: 'signups', fill }
})
</script>

<style scoped>
.chd {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  /* The type switch keeps its own width. */
  align-items: flex-start;
  block-size: 100%;
  min-inline-size: 0;
}

.chd-plot {
  align-self: stretch;
  min-inline-size: 0;
}
</style>
