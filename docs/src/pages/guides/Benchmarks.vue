<template>
  <GuideLayout :links="tocLinks" wide>
    <header class="bench-hero">
      <DitherBackground class="bench-hero-dither" />
      <BenchGauge class="bench-hero-art" />
      <div class="bench-hero-text">
        <p class="eyebrow">{{ t('benchmarks.eyebrow') }}</p>
        <h1>{{ t('nav.benchmarksGuide') }}</h1>
        <p class="bench-lede">{{ t('benchmarks.intro') }}</p>
        <p class="bench-specs">{{ specs }}</p>
        <i18n-t keypath="benchmarks.creditLine" tag="p" scope="global" class="bench-credit">
          <template #link>
            <a :href="VASE_BENCH" target="_blank" rel="noopener">{{
              t('benchmarks.creditLink')
            }}</a>
          </template>
        </i18n-t>
      </div>
    </header>

    <p class="bench-practice">
      {{ t('benchmarks.inPractice', { throttle: run.throttle, gap: ms(openGap) }) }}
    </p>

    <Message
      variant="info"
      :title="t('benchmarks.shipsTitle')"
      class="bench-ships"
      :ui="{ root: 'bench-ships-info' }"
    >
      {{ t('benchmarks.shipsBody') }}
    </Message>

    <section class="bench-section">
      <h2 id="speed">{{ t('benchmarks.speedTitle') }}</h2>
      <p class="bench-intro">{{ t('benchmarks.speedIntro') }}</p>
      <BenchTable
        :caption="t('benchmarks.speedCaption')"
        :label-title="t('benchmarks.scenario')"
        :columns="libColumns"
        :groups="speedGroups"
        :format="ms"
        verdict="vael-ui"
      />
      <p class="bench-note">* {{ t('benchmarks.windowedNote') }}</p>
      <p class="bench-note">† {{ t('benchmarks.openNote') }}</p>
      <p class="bench-note">{{ t('benchmarks.speedNote') }}</p>
    </section>

    <section v-if="vaporGroups.length" class="bench-section">
      <h2 id="vapor">{{ t('benchmarks.vaporTitle') }}</h2>
      <p class="bench-intro">
        {{ t('benchmarks.vaporIntro', { vue: BENCH.vapor, ...vaporSummary }) }}
      </p>
      <BenchTable
        :caption="t('benchmarks.speedCaption')"
        :label-title="t('benchmarks.scenario')"
        :columns="vaporColumns"
        :groups="vaporGroups"
        :format="ms"
      />
      <template v-if="vaporMemory.length">
        <h3 class="bench-sub">{{ t('benchmarks.vaporMemoryTitle') }}</h3>
        <BenchTable
          :caption="t('benchmarks.vaporMemoryCaption')"
          :label-title="t('benchmarks.scenario')"
          :columns="vaporColumns"
          :groups="[{ rows: vaporMemory }]"
          :format="mb"
        />
      </template>
      <p v-if="BENCH.vael" class="bench-note">
        {{ t('benchmarks.vaporNote', { rounds: BENCH.vael.rounds, vue: BENCH.vue }) }}
      </p>
    </section>

    <section class="bench-section">
      <h2 id="size">{{ t('benchmarks.sizeTitle') }}</h2>
      <p class="bench-intro">{{ t('benchmarks.sizeIntro') }}</p>
      <BenchTable
        :caption="t('benchmarks.sizeCaption')"
        :label-title="t('benchmarks.app')"
        :columns="sizeColumns"
        :groups="[{ rows: sizeRows }]"
        :format="kb"
        verdict="vael-ui-up-front"
        verdict-words="size"
      />
      <p class="bench-note">{{ t('benchmarks.sizeNote') }}</p>
    </section>

    <section class="bench-section">
      <h2 id="accessibility">{{ t('benchmarks.a11yTitle') }}</h2>
      <p class="bench-intro">{{ t('benchmarks.a11yIntro') }}</p>
      <BenchTable
        :caption="t('benchmarks.a11yCaption')"
        :label-title="t('benchmarks.library')"
        :columns="a11yColumns"
        :groups="[{ rows: a11yRows }]"
        :format="(n) => String(n)"
        best-across="column"
      />
      <p class="bench-note">{{ t('benchmarks.a11yNote') }}</p>
    </section>

    <section v-if="behind.length" class="bench-section">
      <h2 id="behind">{{ t('benchmarks.behindTitle') }}</h2>
      <p class="bench-intro">{{ t('benchmarks.behindIntro') }}</p>
      <ul class="bench-behind">
        <li v-for="row in behind" :key="row.metric">
          <span>{{ label(row.metric) }}</span>
          <span class="bench-behind-detail">{{
            t('benchmarks.behindRow', {
              ours: ms(row.ours),
              best: ms(row.best),
              lib: BENCH.names[row.lib],
            })
          }}</span>
        </li>
      </ul>
    </section>

    <section class="bench-section">
      <h2 id="reproduce">{{ t('benchmarks.reproduceTitle') }}</h2>
      <p class="bench-intro">{{ t('benchmarks.reproduceBody') }}</p>
      <CodeBlock lang="bash" :code="RUN_CODE" />
    </section>

    <section class="bench-section">
      <h2 id="method">{{ t('benchmarks.methodTitle') }}</h2>
      <dl class="bench-method">
        <dt>{{ t('benchmarks.speedTitle') }}</dt>
        <dd>
          {{
            t('benchmarks.methodSpeed', {
              throttle: run.throttle,
              rounds: run.rounds,
              vaelRounds: BENCH.vael?.rounds,
            })
          }}
        </dd>
        <dt>{{ t('benchmarks.testPages') }}</dt>
        <dd>{{ t('benchmarks.methodFixtures') }}</dd>
        <dt>{{ t('benchmarks.sizeTitle') }}</dt>
        <dd>{{ t('benchmarks.methodSize') }}</dd>
        <dt>{{ t('benchmarks.a11yTitle') }}</dt>
        <dd>{{ t('benchmarks.methodA11y') }}</dd>
        <dt>{{ t('benchmarks.versions') }}</dt>
        <dd>{{ t('benchmarks.methodVersions', { versions: versionList, vue: BENCH.vue }) }}</dd>
        <dt>{{ t('benchmarks.creditTitle') }}</dt>
        <dd>{{ t('benchmarks.credit') }}</dd>
      </dl>
    </section>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { Message } from 'vael-ui'
import GuideLayout from '../../components/GuideLayout.vue'
import CodeBlock from '../../components/CodeBlock.vue'
import BenchTable from '../../components/benchmarks/BenchTable.vue'
import BenchGauge from '../../components/benchmarks/BenchGauge.vue'
import DitherBackground from '../../components/DitherBackground.vue'
import type { BenchColumn, BenchRow } from '../../components/benchmarks/BenchTable.vue'
import { BENCH } from '../../benchmarks/results'
import type { BenchLib } from '../../benchmarks/results'

const { t, locale } = useI18n()

useHead({ title: () => t('nav.benchmarksGuide') })
usePageDescription(() => t('benchmarks.intro'))

const LIBS = Object.keys(BENCH.names) as BenchLib[]
const run = BENCH.vdom
const vapor = BENCH.vaporRun
// Its own repository, not created yet: the command works once it exists.
const VASE_BENCH = 'https://github.com/vase-ui/vase-ui/tree/main/benchmarks'
const BENCH_REPO = 'https://github.com/Mini-Sylar/vael-ui-benchmarks'
const RUN_CODE = `git clone ${BENCH_REPO}
cd vael-ui-benchmarks
pnpm install
pnpm bench`

const GROUPS = [
  {
    key: 'long',
    metrics: [
      'Combobox.openLong',
      'Combobox.filter',
      'Combobox.highlight',
      'Select.openLong',
      'Select.highlight',
    ],
  },
  {
    key: 'mount',
    metrics: [
      'Tabs',
      'Select',
      'Combobox',
      'Menu',
      'Dialog',
      'Popover',
      'Tooltip',
      'Accordion',
      'Slider',
      'Checkbox',
    ].map((name) => `${name}.mount`),
  },
  {
    key: 'open',
    metrics: ['Dialog', 'Popover', 'Menu', 'Select', 'Combobox'].map((name) => `${name}.open`),
  },
  { key: 'hydrate', metrics: ['AllComponents.hydrate'] },
]
// Select's long list renders only the visible rows by default: footnoted.
const WINDOWED = new Set(['Select.openLong', 'Select.highlight'])

function label(metric: string) {
  const [name, kind] = metric.split('.') as [string, string]
  return kind === 'update'
    ? t(`benchmarks.updates.${name}`)
    : t(`benchmarks.metrics.${kind}`, { name })
}

const number = (digits: number) =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: digits })
const ms = (value: number) => `${number(value >= 100 ? 0 : 1).format(value)} ms`
const kb = (bytes: number) => `${number(1).format(bytes / 1024)} KB`
const mb = (bytes: number) => `${number(1).format(bytes / 1024 / 1024)} MB`

const specs = computed(() =>
  [
    new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(new Date(BENCH.date)),
    `vael-ui ${BENCH.versions['vael-ui']}`,
    run.browser,
    run.machine,
    t('benchmarks.chipThrottle', { n: run.throttle }),
    t('benchmarks.chipRounds', { n: run.rounds }),
  ].join(' · '),
)
const versionList = computed(() =>
  LIBS.map((lib) => `${BENCH.names[lib]} ${BENCH.versions[lib]}`.trim()).join(', '),
)

const libColumns = computed<BenchColumn[]>(() =>
  LIBS.filter((lib) => Object.values(run.metrics).some((row) => row[lib] != null)).map((lib) => ({
    id: lib,
    label: BENCH.names[lib],
    ours: lib === 'vael-ui',
  })),
)
const speedGroups = computed(() =>
  GROUPS.map((group) => ({
    label: t(`benchmarks.groups.${group.key}`),
    rows: group.metrics
      .filter((metric) => run.metrics[metric])
      .map((metric) => ({
        label: label(metric),
        values: run.metrics[metric]!,
        mark: WINDOWED.has(metric) || (metric.endsWith('.open') && '†'),
      })),
  })).filter((group) => group.rows.length),
)

const fastestOther = (row: Partial<Record<BenchLib, number>>) =>
  LIBS.filter((lib) => lib !== 'vael-ui' && row[lib] != null).sort((a, b) => row[a]! - row[b]!)[0]

// The most a popup takes to open over the fastest library, for the summary.
const openGap = Math.max(
  0,
  ...Object.entries(run.metrics)
    .filter(([metric]) => metric.endsWith('.open'))
    .map(([, row]) => {
      const next = fastestOther(row)
      return next && row['vael-ui'] != null ? row['vael-ui'] - row[next]! : 0
    }),
)

const vaporColumns = computed<BenchColumn[]>(() => [
  { id: 'vdom', label: 'vael-ui' },
  { id: 'vapor', label: 'vael-ui/vapor', ours: true },
])
// vael-ui against itself: its own run when there is one (updates and memory), else
// the vael-ui cells of the main run.
const UPDATES = ['Checkbox', 'Tabs', 'Accordion', 'Slider'].map((name) => `${name}.update`)
const vaporTime = computed(() =>
  BENCH.vael
    ? { vdom: BENCH.vael.vdom.time, vapor: BENCH.vael.vapor.time }
    : {
        vdom: Object.fromEntries(Object.entries(run.metrics).map(([m, r]) => [m, r['vael-ui']])),
        vapor: Object.fromEntries(
          Object.entries(vapor?.metrics ?? {}).map(([m, r]) => [m, r['vael-ui']]),
        ),
      },
)
// The Vapor intro's figures: how much longer a first mount takes (median and most), and how many
// components take less memory.
const vaporSummary = computed(() => {
  const { vdom: before, vapor: after } = vaporTime.value
  const ratios = Object.keys(before)
    .filter((metric) => metric.endsWith('.mount') && before[metric] && after[metric])
    .map((metric) => after[metric]! / before[metric]! - 1)
    .sort((a, b) => a - b)
  const heaps = Object.entries(BENCH.vael?.vdom.heap ?? {}).filter(
    ([name]) => BENCH.vael?.vapor.heap[name] != null,
  )
  const percent = new Intl.NumberFormat(locale.value, { style: 'percent' })
  return {
    mount: percent.format(ratios[ratios.length >> 1] ?? 0),
    mountMax: percent.format(ratios.at(-1) ?? 0),
    memoryLess: heaps.filter(([name, heap]) => BENCH.vael!.vapor.heap[name]! < heap).length,
    memoryTotal: heaps.length,
  }
})
const vaporRow = (metric: string, name: string): BenchRow[] => {
  const before = vaporTime.value.vdom[metric]
  const after = vaporTime.value.vapor[metric]
  return before != null && after != null
    ? [{ label: name, values: { vdom: before, vapor: after } }]
    : []
}
const vaporGroups = computed(() =>
  [
    {
      label: t('benchmarks.groups.update'),
      rows: UPDATES.flatMap((metric) =>
        vaporRow(metric, t(`benchmarks.updates.${metric.split('.')[0]}`)),
      ),
    },
    ...GROUPS.map((group) => ({
      label: t(`benchmarks.groups.${group.key}`),
      rows: group.metrics.flatMap((metric) => vaporRow(metric, label(metric))),
    })),
  ].filter((group) => group.rows.length),
)
const vaporMemory = computed<BenchRow[]>(() =>
  Object.entries(BENCH.vael?.vdom.heap ?? {}).flatMap(([name, before]) => {
    const after = BENCH.vael?.vapor.heap[name]
    return after == null
      ? []
      : [{ label: t('benchmarks.metrics.mount', { name }), values: { vdom: before, vapor: after } }]
  }),
)
// Ours twice: what an app loads first, then every file, the measure the others get.
const sizeColumns = computed<BenchColumn[]>(() => [
  { id: 'vael-ui-up-front', label: t('benchmarks.upFront'), ours: true },
  { id: 'vael-ui', label: t('benchmarks.allFiles'), ours: true },
  ...LIBS.filter(
    (lib) => lib !== 'vael-ui' && Object.values(BENCH.sizes).some((row) => row[lib] != null),
  ).map((lib) => ({ id: lib, label: BENCH.names[lib] })),
])
const sizeRows = computed<BenchRow[]>(() =>
  Object.entries(BENCH.sizes).map(([app, row]) => ({
    label: app === 'AllComponents' ? t('benchmarks.everyComponent') : app,
    values: { ...row, 'vael-ui-up-front': BENCH.upFront[app] },
  })),
)

// One row per library: rules axe-core flags (fewer is better), behaviour checks passed (more is).
const a11yColumns = computed<BenchColumn[]>(() => [
  { id: 'axe', label: t('benchmarks.axe') },
  { id: 'behaviour', label: t('benchmarks.behaviour'), higherWins: true, format: (n) => `${n}%` },
])
const a11yRows = computed<BenchRow[]>(() =>
  LIBS.filter((lib) => BENCH.axe[lib] || BENCH.behavior[lib]?.total).map((lib) => {
    const behaviour = BENCH.behavior[lib]
    return {
      label: BENCH.names[lib],
      ours: lib === 'vael-ui',
      values: {
        axe: BENCH.axe[lib] ? Object.keys(BENCH.axe[lib]!.rules).length : undefined,
        behaviour: behaviour?.total
          ? Math.round((behaviour.passed / behaviour.total) * 100)
          : undefined,
      },
    }
  }),
)

// Every speed scenario where another library is faster by more than 5%.
const behind = computed(() =>
  Object.entries(run.metrics).flatMap(([metric, row]) => {
    const ours = row['vael-ui']
    const lib = fastestOther(row)
    if (ours == null || !lib) return []
    const best = row[lib]!
    return ours > best * 1.05 ? [{ metric, ours, best, lib }] : []
  }),
)

const tocLinks = computed(() => [
  { id: 'speed', label: t('benchmarks.speedTitle') },
  ...(vaporGroups.value.length ? [{ id: 'vapor', label: t('benchmarks.vaporTitle') }] : []),
  { id: 'size', label: t('benchmarks.sizeTitle') },
  { id: 'accessibility', label: t('benchmarks.a11yTitle') },
  ...(behind.value.length ? [{ id: 'behind', label: t('benchmarks.behindTitle') }] : []),
  { id: 'reproduce', label: t('benchmarks.reproduceTitle') },
  { id: 'method', label: t('benchmarks.methodTitle') },
])
</script>

<style scoped>
/* As on the section overviews: the dither feathers out, the art sits beside the title. */
.bench-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2.5rem;
  margin: -1rem -1.5rem 0;
  padding: 2.5rem 1.5rem;
  isolation: isolate;
}

.bench-hero-dither {
  --dither-alpha: 0.07;
  mask-image: radial-gradient(ellipse 80% 90% at 30% 40%, #000 30%, transparent 75%);
}

.bench-hero-art,
.bench-hero-text {
  position: relative;
  z-index: 1;
}

.bench-hero-art {
  flex: none;
}

.bench-hero h1 {
  margin: 0.15rem 0 0.6rem;
}

.bench-lede {
  max-inline-size: 44rem;
  margin: 0;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}

.bench-specs {
  margin: 0.75rem 0 0;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
  font-variant-numeric: tabular-nums;
}

.bench-credit {
  margin: 0.35rem 0 0;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.bench-credit a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.bench-practice {
  max-inline-size: 48rem;
  margin: 2rem 0 0;
  font-size: 1rem;
  line-height: 1.65;
}

.bench-ships {
  max-inline-size: 48rem;
  margin-block-start: 1.5rem;
}

:deep(.bench-ships-info) {
  background: color-mix(in oklch, var(--ui-info) 10%, var(--ui-surface));
  border-color: color-mix(in oklch, var(--ui-info) 35%, var(--ui-border-strong));
}

/* Reads as page text, not a small aside. */
:deep(.bench-ships-info .ui-message-title) {
  font-size: 0.9375rem;
}

:deep(.bench-ships-info .ui-message-description) {
  margin-block-start: 0.3rem;
  font-size: 0.9375rem;
  line-height: 1.6;
}

.bench-section {
  margin-block-start: 4.5rem;
}

.bench-section h2 {
  margin-block: 0 0.4rem;
}

.bench-sub {
  margin-block: 2.5rem 0.75rem;
  font-size: 1.0625rem;
}

.bench-intro {
  max-inline-size: 44rem;
  margin-block: 0 1.5rem;
  color: var(--ui-text-muted);
}

.bench-note {
  max-inline-size: 48rem;
  margin-block: 0.75rem 0;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.bench-behind {
  margin: 0;
  padding: 0;
  list-style: none;
  border-block-start: 1px solid var(--ui-border);
}

.bench-behind li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  margin: 0;
  padding-block: 0.7rem;
  border-block-end: 1px solid color-mix(in oklch, var(--ui-border) 55%, transparent);
  font-size: 0.875rem;
}

.bench-behind-detail {
  color: var(--ui-text-muted);
  font-variant-numeric: tabular-nums;
}

.bench-method {
  display: grid;
  grid-template-columns: 10rem minmax(0, 1fr);
  margin: 0;
  border-block-start: 1px solid var(--ui-border);
}

.bench-method :is(dt, dd) {
  margin: 0;
  padding-block: 1rem;
  border-block-end: 1px solid color-mix(in oklch, var(--ui-border) 55%, transparent);
}

.bench-method dt {
  font-size: 0.875rem;
  font-weight: 600;
}

.bench-method dd {
  max-inline-size: 46rem;
  color: var(--ui-text-muted);
  line-height: 1.6;
}

@media (max-width: 640px) {
  .bench-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }
  .bench-method {
    grid-template-columns: minmax(0, 1fr);
  }
  .bench-method dt {
    padding-block-end: 0;
    border-block-end: 0;
  }
}
</style>
