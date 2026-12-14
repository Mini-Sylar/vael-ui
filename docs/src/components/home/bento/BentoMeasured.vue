<template>
  <!-- Same build as the motion row: a strip of parts, each with a mono caption. -->
  <dl class="measured">
    <div v-for="tile in tiles" :key="tile.key" class="measured-part">
      <dt class="measured-label">{{ tile.label }}</dt>
      <dd class="measured-value">{{ tile.value }}</dd>
      <dd class="measured-caption" aria-hidden="true"><code>{{ tile.code }}</code></dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BENCH } from '../../../benchmarks/results'

const { t, locale } = useI18n()
const metrics = BENCH.vdom.metrics

const ms = (value: number) =>
  `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: value >= 100 ? 0 : 1 }).format(value)} ms`

function speedTile(metric: string) {
  const [name, kind] = metric.split('.') as [string, string]
  const value = metrics[metric]?.['vael-ui']
  return {
    key: metric,
    code: name,
    label: t(`benchmarks.metrics.${kind}`, { name }),
    value: value != null ? ms(value) : '–',
  }
}

const tiles = computed(() => [
  speedTile('Combobox.openLong'),
  speedTile('Combobox.filter'),
  speedTile('Select.openLong'),
  speedTile('AllComponents.hydrate'),
])
</script>

<style scoped>
.measured {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin: 0 -1.75rem -1.75rem;
  border-block-start: 1px solid var(--ui-border);
  background: var(--ui-border);
}

/* One wrapper per dt/dd group, as a <dl> allows: the dotted stage is the part's own background. */
.measured-part {
  display: grid;
  grid-template-rows: auto 1fr auto;
  row-gap: 0.4rem;
  padding-block-start: 1.125rem;
  background:
    radial-gradient(color-mix(in oklch, var(--ui-text) 8%, transparent) 1px, transparent 1px) 0 0 /
      14px 14px,
    var(--ui-surface);
}

.measured :is(dt, dd) {
  margin: 0;
}

.measured-label {
  grid-row: 2;
  padding: 0 1.25rem 1rem;
  font-size: 0.875rem;
  color: var(--ui-text);
}

.measured .measured-value {
  grid-row: 1;
  padding-inline: 1.25rem;
  font-size: clamp(2rem, 3.4vw, 2.75rem);
  font-weight: 650;
  letter-spacing: -0.04em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.measured .measured-caption {
  grid-row: 3;
  display: flex;
  background: var(--ui-surface);
  align-items: baseline;
  padding: 0.75rem 1.25rem;
  border-block-start: 1px solid var(--ui-border);
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.measured-caption code {
  flex: none;
  font-size: 0.75rem;
  color: var(--ui-text);
}

@media (max-width: 900px) {
  .measured {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
