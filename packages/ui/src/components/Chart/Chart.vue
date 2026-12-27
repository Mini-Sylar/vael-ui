<template>
  <div
    ref="root"
    :class="[
      uiParts.root.class,
      cfg.stacked && !$props.definition && 'is-stacked',
      polar && 'is-polar',
      dither && 'is-dither',
      overlap && 'is-overlap',
    ]"
    :style="uiParts.root.style"
    v-bind="rootAttrs"
    @pointermove="onPointer"
    @pointerleave="pointer = undefined"
    @keydown.capture="onAroundKey"
    @focusin="onAroundFocus"
  >
    <!-- Several series: their names and colours, so colour is never the only cue. -->
    <div v-if="showLegend" :class="uiParts.legend.class" :style="uiParts.legend.style">
      <span
        v-for="s in legendItems"
        :key="s.key"
        :class="uiParts.legendItem.class"
        :style="uiParts.legendItem.style"
      >
        <!-- A line series with its own look (a dashed target) shows that line, not a square. -->
        <svg
          v-if="lineSwatch(s.label)"
          class="ui-chart-tooltip-swatch ui-chart-tooltip-swatch--line"
          viewBox="0 0 16 8"
          aria-hidden="true"
        >
          <line
            x1="1"
            y1="4"
            x2="15"
            y2="4"
            :stroke="s.color"
            stroke-width="2"
            stroke-linecap="round"
            :class="lineSwatch(s.label)!.class"
            :style="lineSwatch(s.label)!.style"
          />
        </svg>
        <span v-else class="ui-chart-tooltip-swatch" :style="{ background: s.color }" />{{
          s.label
        }}
      </span>
    </div>
    <svg
      v-if="scene"
      :class="[uiParts.plot.class, waiting && 'is-waiting']"
      :style="[uiParts.plot.style, { height: `${height}px` }]"
      :viewBox="`0 0 ${scene.width} ${scene.height}`"
      role="img"
      :aria-roledescription="messages.chart.roleDescription"
      :aria-label="label"
      tabindex="0"
      @keydown.esc="hideTip"
    >
      <!-- Ordered dither: Bayer cells per level, banded from dense at the top to sparse below. -->
      <defs v-if="dither">
        <pattern
          v-for="pt in ditherPatterns"
          :id="pt.id"
          :key="pt.id"
          :width="DOT * 4"
          :height="DOT * 4"
          patternUnits="userSpaceOnUse"
        >
          <rect
            v-for="(c, ci) in pt.cells"
            :key="ci"
            :x="c[0]"
            :y="c[1]"
            :width="DOT"
            :height="DOT"
            fill="#fff"
          />
        </pattern>
        <mask
          v-for="m in ditherMasks"
          :id="m.id"
          :key="m.id"
          maskUnits="userSpaceOnUse"
          :x="-m.ox"
          :y="-m.oy"
          :width="scene.width"
          :height="scene.height"
        >
          <!-- A mark moved by a transform (a pie's slices) reads the mask in its own space. -->
          <g :transform="m.ox || m.oy ? `translate(${-m.ox} ${-m.oy})` : undefined">
            <rect
              v-for="(band, bi) in m.bands"
              :key="bi"
              x="0"
              :y="band.y"
              :width="scene.width"
              :height="band.h"
              :fill="`url(#${band.pattern})`"
            />
          </g>
        </mask>
      </defs>
      <template v-for="layer in layers" :key="layer.key">
        <!-- The hover band sits between the grid and the marks. -->
        <rect
          v-if="layer.role === 'marks' && bandOn"
          ref="band"
          rx="6"
          :class="[uiParts.band.class, focus.length && 'is-on', focusDots.length && 'is-rule']"
          :style="uiParts.band.style"
        />
        <g :class="`ui-chart-layer ui-chart-layer--${layer.role}`">
          <template v-for="n in layer.nodes" :key="n.key">
            <text
              v-if="n.kind === 'label'"
              :data-k="n.key"
              :class="[
                (layer.role === 'axes' ? uiParts.tick : uiParts.label).class,
                isReference(n) && 'ui-chart-reference-label',
              ]"
              :text-anchor="n.anchor"
              :dominant-baseline="n.baseline"
              :font-size="n.fontSize"
              :font-weight="n.fontWeight"
              :style="[
                (layer.role === 'axes' ? uiParts.tick : uiParts.label).style,
                isReference(n) ? referenceStyle(n) : paint(n),
                originOf(n),
              ]"
            >
              {{ n.text }}
            </text>
            <line
              v-else-if="n.kind === 'rule' && layer.role !== 'axes'"
              :data-k="n.key"
              :class="
                layer.role === 'grid'
                  ? uiParts.grid.class
                  : ['ui-chart-rule', isReference(n) && 'ui-chart-reference']
              "
              :style="[
                layer.role === 'grid'
                  ? uiParts.grid.style
                  : isReference(n)
                    ? referenceStyle(n)
                    : paint(n),
                originOf(n),
              ]"
            />
            <circle
              v-else-if="n.kind === 'dot'"
              :data-k="n.key"
              v-bind="markData(n)"
              :class="[uiParts.dot.class, ownPart(n)?.class]"
              :fill="fillOf(n)"
              :style="[uiParts.dot.style, unfilled(n), ownPart(n)?.style, originOf(n)]"
            />
            <path
              v-else-if="n.kind !== 'rule'"
              :data-k="n.key"
              v-bind="markData(n)"
              :class="[markPart(n).class, ownPart(n)?.class, focusClass(n)]"
              :fill="fillOf(n)"
              :style="[markPart(n).style, unfilled(n), ownPart(n)?.style, originOf(n)]"
              :mask="dither && n.kind !== 'polyline' ? ditherOf(n) : undefined"
            />
          </template>
        </g>
      </template>
      <g class="ui-chart-focus" aria-hidden="true">
        <circle
          v-for="p in focusDots"
          :key="p.key"
          :class="[uiParts.dot.class, seriesParts?.get(String(p.groupLabel))?.dot.class]"
          :cx="p.x"
          :cy="p.y"
          r="4"
          :style="[
            uiParts.dot.style,
            { fill: p.color },
            seriesParts?.get(String(p.groupLabel))?.dot.style,
          ]"
        />
      </g>
    </svg>
    <!-- Holds the plot's height until it's drawn (on the server, before the chart code loads). -->
    <div
      v-else
      :class="uiParts.plot.class"
      :style="[uiParts.plot.style, { height: `${height}px` }]"
      aria-hidden="true"
    />
    <div
      ref="tip"
      :class="[uiParts.tooltip.class, focus.length && 'is-on']"
      :style="uiParts.tooltip.style"
      role="status"
      aria-live="polite"
    >
      <slot v-if="tooltip" name="tooltip" v-bind="tooltip">
        <!-- One series: the label and its value on one line. Several: a row per series. -->
        <div
          v-if="tooltip.rows.length === 1 && !(fam && tooltip.rows[0]!.label)"
          class="ui-chart-tooltip-row"
        >
          <span class="ui-chart-tooltip-name">{{ tooltip.title }}</span>
          <span class="ui-chart-tooltip-value">{{ tooltip.rows[0]!.formatted }}</span>
        </div>
        <template v-else>
          <div class="ui-chart-tooltip-title">{{ tooltip.title }}</div>
          <div v-for="row in tooltip.rows" :key="row.label" class="ui-chart-tooltip-row">
            <span class="ui-chart-tooltip-swatch" :style="{ background: row.color }" />
            <span class="ui-chart-tooltip-name">{{ row.label }}</span>
            <span class="ui-chart-tooltip-value">{{ row.formatted }}</span>
          </div>
        </template>
      </slot>
    </div>
  </div>
</template>

<script lang="ts">
import type { ChartPoint } from '@tanstack/charts'
import type { ChartMotion, ChartPart } from '../../motion/types'
import type { ChartBase, ChartSeries, Key } from './types/family'
import type { FamilyConfig } from './types/index'

export type { ChartSeries, ChartMotion, ChartPart }

/** Bars, lines and areas: `x` is the key along the category axis, `y` the key or keys measured. */
interface ChartCartesian<T> extends ChartBase<T> {
  /** The key on the category axis: text, a number or a `Date`. */
  x: Key<T>
  /** The key to measure, or several, one series each: `'revenue'`, `['suites', 'doubles']`. */
  y: Key<T> | ChartSeries<T> | readonly (Key<T> | ChartSeries<T>)[]
  /** Writes each `x` value, on its axis and as the tooltip's title. */
  xFormat?: (value: any) => string
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
  /** Dashed lines at values that matter, each named at its end: an average, a target, today. */
  referenceLines?: readonly ChartReferenceLine[]
}

/** A dashed line at one value: `{ y: 12, label: 'Average' }`, or `{ x: today, label: 'Today' }`. */
export interface ChartReferenceLine {
  /** A value on the value axis: a line across the plot (down it, for bars across). */
  y?: number
  /** A value on the category axis (text, a number or a `Date`): a line at that category. */
  x?: string | number | Date
  /** Its name, drawn at its end. */
  label?: string
  /** `primary`, `success`, `warning`, `danger`, `info` or any CSS colour. @default the muted text colour */
  color?: string
}

/** One chart: `type` picks it, and the fields follow the type. */
export type ChartConfig<T> =
  | (ChartCartesian<T> & {
      type: 'bar'
      /** Series pile on each other instead of standing side by side. */
      stacked?: boolean
      /** Bars grow from the left, for a ranking with long names. */
      horizontal?: boolean
    })
  | (ChartCartesian<T> & { type: 'line' })
  | (ChartCartesian<T> & {
      type: 'area'
      /** Each area sits on the one before; the top edge is the total. */
      stacked?: boolean
    })
  | (ChartBase<T> & {
      /** Parts of a whole: a slice per row. `donut` leaves the middle open. */
      type: 'pie' | 'donut'
      /** The key that names each slice. */
      name: Key<T>
      /** The key that sizes each slice. */
      value: Key<T>
    })
  | FamilyConfig<T>

/** What the `#tooltip` slot gets: the hovered x, a row per series, and TanStack's points. */
export interface ChartTooltipProps {
  title: string
  rows: { label: string; value: number; formatted: string; color: string }[]
  points: readonly ChartPoint[]
}
/** What `select` hands over: what the tooltip shows, and the row the mark was drawn from. */
export interface ChartSelectEvent<T = Record<string, any>> extends ChartTooltipProps {
  /** Your row; none for a mark that sums several rows, such as a histogram bin or a treemap group. */
  row: T | undefined
}
</script>

<script setup lang="ts" generic="T extends Record<string, any> = Record<string, any>">
import { useModelProp } from '../../composables/useModelProp'
import './Chart.css'
import '../shared/tokens.css'
import { withProviderDefaults } from '../../config'
import {
  computed,
  type CSSProperties,
  inject,
  useId,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  toRaw,
  useAttrs,
  useTemplateRef,
  watch,
} from 'vue'
import { mountChartRenderer } from '@tanstack/charts/renderer'
import {
  barPath,
  drawnValues,
  besidePosition,
  followPosition,
  sameChart,
  sameValues,
  snapshot,
  stripMarker,
  textOf,
  tipPosition,
  toMarks,
  toSlices,
  tilePath,
  shapePath,
  sectorOf,
  sectorPath,
} from './chartData'
import { FAMILIES, isFamily, loadFamily } from './types/index'
import { chartMessages, useMessages } from '../../messages'
import type { FamilyContext } from './types/family'
import { renderChartSvg } from '@tanstack/charts/svg'
import { defineChart } from '@tanstack/charts'
import { areaY } from '@tanstack/charts/area'
import { barX, barY } from '@tanstack/charts/bar'
import { group } from '@tanstack/charts/group'
import { lineY } from '@tanstack/charts/line'
import { ruleX, ruleY } from '@tanstack/charts/rule'
import { decorative } from '@tanstack/charts/mark/decorative'
import { pie as pieLayout, polar as polarMark, radialArc } from '@tanstack/charts/polar'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'
import { scaleUtc } from '@tanstack/charts/scales/time'
import type { ChartDefinition, ChartRenderer, ChartScene, ChartTheme } from '@tanstack/charts'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { omitAttrs } from '../../composables/forwardedListeners'
import { prefersReducedMotion } from '../../composables/dom'
import { animate } from '../../motion/animate'
import { loading, motionSettingsKey, useMotionStyle } from '../../motion/context'
import { holdUnseen } from '../../motion/ids'
import { loadAppearance } from '../../composables/lazyParts'
import type { AnimateOptions, MotionTiming } from '../../motion/types'
import { createSpring } from '../../motion/useSpringValue'
import { springOf } from '../../motion/springNames'
import type { SceneNode } from '@tanstack/charts'

defineOptions({ inheritAttrs: false })

// ---- TanStack's scene flattened into layers, and the paths the marks draw.
type Leaf = Exclude<SceneNode, { kind: 'group' }> & { tx: number; ty: number }
type LayerRole = 'grid' | 'marks' | 'axes'
interface Layer {
  key: string
  role: LayerRole
  nodes: Leaf[]
}

/** The scene's groups as three layers; TanStack's own focus layers are skipped (Chart draws its own). */
function sceneLayers(scene: ChartScene): Layer[] {
  const out: Layer[] = []
  for (const top of scene.nodes) {
    if (top.kind === 'group' && top.focus) continue
    const cls = top.className ?? ''
    const role: LayerRole = cls.includes('grid') ? 'grid' : cls.includes('axes') ? 'axes' : 'marks'
    const by: Record<LayerRole, Leaf[]> = { grid: [], marks: [], axes: [] }
    // A group's paint (the grid's stroke) carries to its children. A polar chart's rings and
    // spokes sit inside its marks: they join the grid, and their labels the axes.
    const walk = (n: SceneNode, tx: number, ty: number, style: object, r: LayerRole) => {
      if (n.kind !== 'group') {
        const own = r === 'grid' && n.kind === 'label' ? 'axes' : r
        return void by[own].push({ ...n, tx, ty, style: { ...style, ...n.style } })
      }
      if (n.focus) return
      const inner = r === 'marks' && (n.className ?? '').includes('grid') ? 'grid' : r
      for (const c of n.children)
        walk(c, tx + (n.translateX ?? 0), ty + (n.translateY ?? 0), { ...style, ...n.style }, inner)
    }
    walk(top, 0, 0, {}, role)
    for (const r of ['grid', 'marks', 'axes'] as const)
      if (by[r].length || r === role)
        out.push({ key: r === role ? top.key : `${top.key}:${r}`, role: r, nodes: by[r] })
  }
  return out
}

/** The numbers a mark moves by, each on its own spring. */
function geometry(n: Leaf): Record<string, number> {
  switch (n.kind) {
    case 'rect':
      return { x: n.x + n.tx, y: n.y + n.ty, w: n.width, h: n.height }
    case 'rule':
      return { x1: n.x1 + n.tx, y1: n.y1 + n.ty, x2: n.x2 + n.tx, y2: n.y2 + n.ty }
    case 'dot':
      return { cx: n.x + n.tx, cy: n.y + n.ty, r: n.radius }
    case 'label':
      return { x: n.x + n.tx, y: n.y + n.ty }
    case 'area': {
      // A slice turns and grows about its centre; its outline's points would cut across the circle.
      const s = sectorOf(n)
      return s ? { ...s, cx: n.tx, cy: n.ty } : {}
    }
    default:
      return {}
  }
}

/** Where a mark enters from: a bar from its baseline, a dot from no size, the rest in place. */
function enterFrom(n: Leaf, target: Record<string, number>): Record<string, number> {
  const from = { ...target }
  if (n.kind === 'rect' && tiles())
    return { ...from, x: target.x! + target.w! / 2, y: target.y! + target.h! / 2, w: 0, h: 0 }
  if (n.kind === 'rect') {
    // From zero: a bar below zero grows down, one left of zero grows left.
    const below = negative(n)
    if (horizontal(n)) Object.assign(from, below ? { x: target.x! + target.w!, w: 0 } : { w: 0 })
    else Object.assign(from, below ? { h: 0 } : { y: target.y! + target.h!, h: 0 })
  }
  if (n.kind === 'dot') from.r = 0
  return from
}

const num = (v: number) => Math.round(v * 100) / 100

/** A bar along x (a ranking) rather than up from the x axis. */
const horizontal = (n: Leaf) => n.kind === 'rect' && n.interaction?.affinity === 'y'

type Points = number[][]

const pointsOf = (n: Leaf): Points =>
  n.kind === 'polyline' || n.kind === 'area' ? n.points.map(([x, y]) => [x + n.tx, y + n.ty]) : []

const linePath = (pts: Points, close = false) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${num(x!)},${num(y!)}`).join('') + (close ? 'Z' : '')

/** A list of points stretched to `count`, so a line of 30 days can become one of 7. */
function resample(pts: Points, count: number): Points {
  if (pts.length === count || !pts.length) return pts.map((p) => [...p])
  const out: Points = []
  for (let i = 0; i < count; i++) {
    const at = (i / Math.max(1, count - 1)) * (pts.length - 1)
    const a = pts[Math.floor(at)]!
    const b = pts[Math.ceil(at)]!
    const f = at - Math.floor(at)
    out.push([a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f])
  }
  return out
}

/** Each point `t` of the way from `a` to `b`, plus `k` of the speed it came in with. */
const mix = (a: Points, b: Points, t: number, speed?: Points, k = 0): Points =>
  a.map((p, i) =>
    p.map((from, axis) => from + (b[i]![axis]! - from) * t + (speed ? speed[i]![axis]! * k : 0)),
  )
/** How fast `mix` is moving each point, in px a second. */
const speedOf = (a: Points, b: Points, t: number, speed?: Points, k = 0): Points =>
  a.map((p, i) =>
    p.map((from, axis) => (b[i]![axis]! - from) * t + (speed ? speed[i]![axis]! * k : 0)),
  )

defineSlots<{
  /** The tooltip's content: `title`, `rows` (`label`, `value`, `formatted`, `color`) and `points`. */
  tooltip?: (props: ChartTooltipProps) => any
}>()
const emit = defineEmits<{
  /** A mark was clicked, or Enter or Space pressed on it: what its tooltip shows, and its `row`. */
  select: [event: ChartSelectEvent<T>]
  /** Fires when `active` changes (`v-model:active`). */
  'update:active': [value: T | undefined]
}>()

const rawProps = withDefaults(
  defineProps<
    {
      /**
       * The chart: its `type`, the rows and which keys to draw, such as
       * `{ type: 'bar', data: week, x: 'day', y: 'nights' }`. The keys autocomplete from `data`.
       */
      chart?: ChartConfig<T>
      /**
       * A TanStack Charts definition from `defineChart`, for anything `chart` can't say: other marks,
       * scales or layouts. It replaces `chart`. Needs `@tanstack/charts` installed for `defineChart`.
       */
      definition?: ChartDefinition<any, any, any>
      /** Height in pixels; the width follows the container. @default 260 */
      height?: number
      /**
       * How it moves: the frame first, then bars rising one after another and lines drawing in, once
       * it scrolls into view; on new data, every mark springs from where it is to where it goes.
       * Retime it with `{ stagger: 0.06, spring: 'bouncy' }`; give a part its own appearance with
       * `initial`, such as `{ initial: { bar: { opacity: 0, y: 8 } } }`. `false` draws it still.
       * @default true
       */
      motion?: ChartMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        plot: UiPartValue
        grid: UiPartValue
        bar: UiPartValue
        line: UiPartValue
        area: UiPartValue
        dot: UiPartValue
        tick: UiPartValue
        label: UiPartValue
        band: UiPartValue
        tooltip: UiPartValue
        legend: UiPartValue
        /** One series' name and colour in the legend. */
        legendItem: UiPartValue
      }>
    } & {
      /**
       * The row whose marks are focused, by hover or the arrow keys. Set it to light up a row's marks
       * from outside, such as the table row under the pointer; `undefined` clears it.
       */
      active?: T | undefined
      /** Read to tell a `v-model:active` from a starting value. */
      'onUpdate:active'?: (value: T | undefined) => void
    }
  >(),
  {
    height: 260,
    motion: undefined,
  },
)
const active = useModelProp<T | undefined>(rawProps, 'active', (value) =>
  emit('update:active', value),
)
const props = withProviderDefaults(rawProps, { motion: true })
// The chart object in one shape for the drawing code below.
const cfg = computed(() => {
  const c = (props.chart ?? {}) as Partial<ChartConfig<T>> & Record<string, any>
  const round = c.type === 'pie' || c.type === 'donut'
  // A family reads its own fields; these are for bars, lines, areas and pies.
  const own = isFamily(c.type)
  const ys = own ? [] : round ? [c.value] : c.y == null ? [] : Array.isArray(c.y) ? c.y : [c.y]
  return {
    type: (c.type ?? 'bar') as NonNullable<ChartConfig<T>['type']>,
    data: (c.data ?? []) as readonly T[],
    index: (own ? '' : round ? c.name : c.x) as string,
    categories: ys as readonly (Key<T> | ChartSeries<T>)[],
    stacked: !!c.stacked,
    orientation: c.horizontal ? 'horizontal' : 'vertical',
    valueFormat: c.format as ((v: number) => string) | undefined,
    indexFormat: c.xFormat as ((v: any) => string) | undefined,
    legend: c.legend as boolean | undefined,
    dither: c.fill === 'dither',
    grid: c.grid ?? true,
    referenceLines: (c.referenceLines ?? []) as readonly ChartReferenceLine[],
  }
})
// A type beyond bars, lines, areas and pies: its family builds it (types/).
const familyType = computed(() => {
  const t = (props.chart as { type?: string } | undefined)?.type
  return !props.definition && isFamily(t) ? t : undefined
})
const fam = computed(() => (familyType.value ? FAMILIES[familyType.value] : undefined))
// Its group loads on first use; until then the chart stays empty, with no frame.
watch(familyType, (t) => t && loadFamily(t), { immediate: true })
// Rects that are tiles, not bars: every corner rounded, grown from the centre.
const tiles = () => !!fam.value && (fam.value.rects ?? 'tiles') === 'tiles'
const bandOn = computed(() => !polar.value && (fam.value ? !!fam.value.band : true))
const follows = () => polar.value || !!fam.value?.follow
const motionOptions = computed<Exclude<ChartMotion, boolean>>(() =>
  props.motion && typeof props.motion === 'object' ? props.motion : {},
)

const attrs = useAttrs()
// `aria-label` names the plot ("Nights booked by day"), not the wrapper.
const rootAttrs = computed(() => omitAttrs(attrs, ['aria-label']))
const label = computed(() => (attrs['aria-label'] as string | undefined) ?? '')

const root = useTemplateRef<HTMLElement>('root')
const tip = useTemplateRef<HTMLElement>('tip')
const band = useTemplateRef<SVGRectElement[]>('band')
const scene = shallowRef<ChartScene | null>(null)
// Each mark's value by key, for bars below zero.
const valueOf = computed(() => new Map((scene.value?.points ?? []).map((q) => [q.key, q] as const)))
const negative = (n: Leaf) => {
  const q = valueOf.value.get(n.key)
  return Number(horizontal(n) ? q?.xValue : q?.yValue) < 0
}
const focus = shallowRef<readonly ChartPoint[]>([])
// What the tooltip reads: the last points it showed, so it fades out with them still in it.
const tipPoints = shallowRef<readonly ChartPoint[]>([])

// ---- Parts.
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.chart,
  () => props.ui,
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-chart'),
    plot: resolveUiPart(cx, ui?.plot, 'ui-chart-plot'),
    grid: resolveUiPart(cx, ui?.grid, 'ui-chart-grid'),
    bar: resolveUiPart(cx, ui?.bar, 'ui-chart-bar'),
    line: resolveUiPart(cx, ui?.line, 'ui-chart-line'),
    area: resolveUiPart(cx, ui?.area, 'ui-chart-area'),
    dot: resolveUiPart(cx, ui?.dot, 'ui-chart-dot'),
    tick: resolveUiPart(cx, ui?.tick, 'ui-chart-tick'),
    label: resolveUiPart(cx, ui?.label, 'ui-chart-label'),
    band: resolveUiPart(cx, ui?.band, 'ui-chart-band'),
    legend: resolveUiPart(cx, ui?.legend, 'ui-chart-legend'),
    legendItem: resolveUiPart(cx, ui?.legendItem, 'ui-chart-legend-item'),
    tooltip: resolveUiPart(cx, ui?.tooltip, 'ui-chart-tooltip'),
  }
})
const markPart = (n: Leaf) =>
  n.kind === 'rect'
    ? uiParts.value.bar
    : n.kind === 'area'
      ? uiParts.value.area
      : uiParts.value.line

// Colour the definition gave a mark; size and stroke come from the CSS.
// A colour from the series' function, for the value this mark draws.
const colorFor = (key: string): string | undefined => {
  const d = valueOf.value.get(key)?.datum as { y?: number; row?: T; si?: number } | undefined
  const sr = d?.si == null ? undefined : series.value[d.si]
  if (!sr?.by || !d?.row) return undefined
  return colorOf(sr.by(Number(d.y), d.row), sr.i)
}
const paint = (n: Leaf) => {
  const s = (n.style ?? {}) as Record<string, any>
  const own = (n.kind === 'rect' || n.kind === 'dot') && colorFor(n.key)
  if (own) return { fill: own, opacity: s.opacity }
  // A family's marks keep their own opacity and width; built-in ones take the CSS. Dashes are
  // always the chart's own.
  const extra = fam.value
    ? {
        fillOpacity: s.fillOpacity,
        strokeWidth: s.strokeWidth,
        strokeOpacity: s.strokeOpacity,
        strokeDasharray: s.strokeDasharray,
      }
    : s.strokeDasharray
      ? { strokeDasharray: s.strokeDasharray }
      : {}
  if (n.kind === 'polyline') return { stroke: s.stroke, ...extra, fillOpacity: undefined }
  if (n.kind === 'label') {
    const fill = s.fill && !String(s.fill).includes('--ui-text') ? { fill: s.fill } : {}
    // A family's label stroke is a halo behind the text (sankey names over the links).
    return fam.value && s.stroke && s.stroke !== 'none'
      ? { ...fill, stroke: s.stroke, strokeWidth: s.strokeWidth ?? 3, paintOrder: 'stroke' }
      : fill
  }
  const stroke = s.stroke === 'none' ? (fam.value ? 'none' : undefined) : s.stroke
  // A chart that doesn't fade (a map) outlines its focused shape instead.
  if (fam.value?.dim === false && polar.value && dims(n) && focused(n))
    return {
      fill: s.fill,
      opacity: s.opacity,
      ...extra,
      stroke: 'var(--ui-text)',
      strokeWidth: 1.5,
    }
  return { fill: s.fill, stroke, opacity: s.opacity, ...extra }
}

// A mark's colour is its `fill` attribute, so any CSS fill (yours, `ui`, a pattern) wins over it.
const fillOf = (n: Leaf) => paint(n).fill as string | undefined
const unfilled = (n: Leaf) => ({ ...paint(n), fill: undefined })

// Where `initial`'s scale and rotate pivot: a bar on its baseline, a slice on the pie's centre.
const originOf = (n: Leaf): CSSProperties | undefined => {
  if (!Object.keys(initials.value).length || (n.kind === 'label' && n.rotate)) return undefined
  if (polar.value && (n.tx || n.ty))
    return { transformBox: 'view-box', transformOrigin: `${n.tx}px ${n.ty}px` }
  if (n.kind !== 'rect' || tiles()) return { transformBox: 'fill-box', transformOrigin: 'center' }
  const below = negative(n)
  const origin = horizontal(n) ? (below ? '100% 50%' : '0 50%') : below ? '50% 0' : '50% 100%'
  return { transformBox: 'fill-box', transformOrigin: origin }
}

// ---- Layers: the scene's, plus marks the newest scene dropped while they leave.
const leaving = shallowRef(new Map<string, { role: Layer['role']; node: Leaf }>())
// Labels in order, each left out where it would cover a dot or a label already kept.
type Box = { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
function thinned(nodes: Leaf[]): Leaf[] {
  const taken: Box[] = []
  for (const n of nodes)
    if (n.kind === 'dot') {
      const { cx, cy, r } = { cx: n.x + n.tx, cy: n.y + n.ty, r: n.radius }
      taken.push({ x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r })
    }
  return nodes.filter((n) => {
    if (n.kind !== 'label') return true
    const size = n.fontSize ?? 11
    const w = String(n.text).length * size * 0.58 + 4
    const x = n.x + n.tx
    const y = n.y + n.ty
    const x0 = n.anchor === 'middle' ? x - w / 2 : n.anchor === 'end' ? x - w : x
    const box = { x0, y0: y - size * 0.6, x1: x0 + w, y1: y + size * 0.6 }
    if (taken.some((t) => overlaps(t, box))) return false
    taken.push(box)
    return true
  })
}
const layers = computed<Layer[]>(() => {
  const s = scene.value
  if (!s) return []
  const out = sceneLayers(s)
  if (fam.value?.thin) for (const l of out) if (l.role === 'marks') l.nodes = thinned(l.nodes)
  if (cfg.value.referenceLines.length && !fam.value && !props.definition)
    for (const l of out) if (l.role === 'marks') l.nodes = references(l.nodes)
  for (const { role, node } of leaving.value.values())
    out.find((l) => l.role === role)?.nodes.push(node)
  return out
})

const isReference = (n: Leaf) => n.key.startsWith('ref-')
// Each reference line: centred on its category's bars, with its label as a leaf that springs too.
function references(nodes: Leaf[]): Leaf[] {
  const out: Leaf[] = []
  const across = cfg.value.orientation === 'horizontal'
  // Past the plot's middle a down line's label sits on its left, so it never runs off the edge.
  const box = scene.value!.chart
  const mid = box.x + box.width / 2
  for (const n of nodes) {
    if (n.kind !== 'rule' || !isReference(n)) {
      out.push(n)
      continue
    }
    const ref = cfg.value.referenceLines[Number(/^ref-(\d+)/.exec(n.key)![1])]
    const down = n.x1 === n.x2
    let line = n
    // A category line on bars sits mid-band, across all the bars at that category.
    if (cfg.value.type === 'bar' && down !== across) {
      const at = seriesOfPath(n.key)
      const bars = nodes.filter(
        (m): m is Leaf & { kind: 'rect' } =>
          m.kind === 'rect' &&
          textOf(
            across ? valueOf.value.get(ownKey(m))?.yValue : valueOf.value.get(ownKey(m))?.xValue,
          ) === at,
      )
      if (bars.length) {
        const lo = Math.min(...bars.map((b) => (down ? b.x : b.y) + (down ? b.tx : b.ty)))
        const hi = Math.max(
          ...bars.map((b) => (down ? b.x + b.width : b.y + b.height) + (down ? b.tx : b.ty)),
        )
        const c = (lo + hi) / 2
        line = down ? { ...n, x1: c - n.tx, x2: c - n.tx } : { ...n, y1: c - n.ty, y2: c - n.ty }
      }
    }
    out.push(line)
    if (!ref?.label) continue
    const top = Math.min(line.y1, line.y2)
    const end = Math.max(line.x1, line.x2)
    out.push({
      kind: 'label',
      key: `${n.key}:label`,
      text: ref.label,
      ...(down
        ? line.x1 + line.tx > mid
          ? { x: line.x1 - 4, y: top, anchor: 'end', baseline: 'hanging' }
          : { x: line.x1 + 4, y: top, anchor: 'start', baseline: 'hanging' }
        : { x: end, y: line.y1 - 4, anchor: 'end', baseline: 'auto' }),
      tx: n.tx,
      ty: n.ty,
      style: {},
    } as Leaf)
  }
  return out
}
const referenceStyle = (n: Leaf) => {
  const c = cfg.value.referenceLines[Number(/^ref-(\d+)/.exec(n.key)?.[1])]?.color
  return c ? { '--ui-chart-reference': NAMED.includes(c) ? `var(--ui-${c})` : c } : undefined
}

// ---- Motion: every mark on vael-ui springs, retargeted from where it is on screen.
// Yours, then the theme's: it moves the bars' rise and every move to new data.
const spring = () =>
  springOf(
    (motionOptions.value.spring ?? themed()?.spring ?? 'smooth') as Parameters<typeof springOf>[0],
  )
type Spring = ReturnType<typeof createSpring>
interface Live {
  el: Element
  springs: Record<string, Spring>
  write: () => void
  points?: Points
  /** A morphing path's speed at each point; nothing at rest. */
  speed?: () => Points | undefined
  /** The staggered entrance, until it starts. */
  timer?: ReturnType<typeof setTimeout>
  /** Below zero, as last drawn: where it grows from and shrinks to. */
  below?: boolean
  /** Fading out: its row left the data. */
  gone?: boolean
}
const live = new Map<string, Live>()
const drop = (l: Live) => {
  clearTimeout(l.timer)
  for (const s of Object.values(l.springs)) s.destroy()
}
let firstPaint = true
// A replay: parts with their own `initial` play it again, though they've been brought in.
let replaying = false
const motionStyle = useMotionStyle()
const settings = inject(motionSettingsKey, undefined)
const still = () => !props.motion || settings?.value.motion === false || prefersReducedMotion()
// A theme's `motion.chart`, under yours.
const themed = () => motionStyle?.value?.chart
const stagger = () => motionOptions.value.stagger ?? themed()?.stagger
// Seconds between bars coming in; lines draw in a few steps apart.
const step = () => {
  const s = stagger()
  return typeof s === 'number' ? s : s === false ? 0 : 0.028
}
// Each part's own appearance, yours over the theme's: it plays instead of the built-in one.
const initials = computed(() => ({ ...themed()?.initial, ...motionOptions.value.initial }))
const partOf = (n: Leaf, role: string): ChartPart | undefined =>
  n.kind === 'rect'
    ? 'bar'
    : n.kind === 'area'
      ? 'area'
      : n.kind === 'polyline'
        ? 'line'
        : n.kind === 'dot'
          ? 'dot'
          : n.kind === 'label'
            ? role === 'axes'
              ? 'tick'
              : 'label'
            : role === 'grid'
              ? 'grid'
              : undefined
let appearance: typeof import('../../motion/appearance') | undefined
// Plays each part's `initial` on its marks, through the motion system's appearance queue.
function playInitials(els: Partial<Record<ChartPart, Element[]>>, each: number, done?: () => void) {
  const o = motionOptions.value
  const own = { initial: initials.value, stagger: stagger() ?? each }
  const timing = { spring: o.spring, duration: o.duration, easing: o.easing } as MotionTiming
  const again = replaying
  const play = (m: typeof import('../../motion/appearance')) =>
    m.appearParts(
      'chart',
      undefined,
      own,
      (part) => els[part as ChartPart] ?? [],
      timing,
      again,
      done,
    )
  if (appearance) return play(appearance)
  // Unseen until the queue has loaded, so no mark shows where it ends first.
  const held = Object.values(els).flatMap((list) => list.map((el) => holdUnseen(el as HTMLElement)))
  void loading(loadAppearance()).then((m) => {
    appearance = m
    for (const h of held) h.cancel()
    play(m)
  })
}
// `onAfterEnter`: once every spring, timer and animation of the entrance has settled.
function afterEntrance(svg: SVGSVGElement, played: Promise<void>) {
  const call = motionOptions.value.onAfterEnter
  if (!call) return
  const busy = () =>
    [...live.values()].some(
      (l) => l.timer || Object.values(l.springs).some((sp) => sp.isAnimating),
    ) || svg.getAnimations({ subtree: true }).some((a) => a.playState === 'running')
  const check = () => (busy() ? requestAnimationFrame(check) : call())
  void played.then(() => requestAnimationFrame(check))
}
// Off screen, the chart waits hidden and plays its entrance once it's seen.
const waiting = shallowRef(false)
const radius = () =>
  parseFloat(getComputedStyle(root.value!).getPropertyValue('--ui-chart-bar-radius')) || 0

function writer(n: Leaf, l: Live, r: number): () => void {
  const el = l.el
  const g = (k: string) => l.springs[k]!.value
  const set = (k: string, v: number) => el.setAttribute(k, String(Math.round(v * 100) / 100))
  switch (n.kind) {
    case 'rect': {
      if (tiles()) return () => el.setAttribute('d', tilePath(g('x'), g('y'), g('w'), g('h'), r))
      const across = horizontal(n)
      l.below = negative(n)
      return () =>
        el.setAttribute('d', barPath(g('x'), g('y'), g('w'), g('h'), across, r, !!l.below))
    }
    case 'rule':
      return () => ['x1', 'y1', 'x2', 'y2'].forEach((k) => set(k, g(k)))
    case 'dot':
      return () => (set('cx', g('cx')), set('cy', g('cy')), set('r', Math.max(0, g('r'))))
    case 'label':
      return () => {
        set('x', g('x'))
        set('y', g('y'))
        if (n.rotate) el.setAttribute('transform', `rotate(${n.rotate} ${g('x')} ${g('y')})`)
      }
    default: {
      // A map's outline or a contour's rings come whole; they don't morph.
      const whole = shapePath(n as { path?: string })
      if (whole && l.springs.a0) {
        const to = geometry(n)
        return () => {
          const there = Object.entries(to).every(([k, v]) => Math.abs(g(k) - v) < 0.01)
          const at = { a0: g('a0'), a1: g('a1'), r0: g('r0'), r1: g('r1'), rc: g('rc') }
          el.setAttribute('d', there ? whole : sectorPath(at))
          el.setAttribute('transform', `translate(${num(g('cx'))} ${num(g('cy'))})`)
        }
      }
      if (whole)
        return () => {
          el.setAttribute('d', whole)
          el.setAttribute('transform', `translate(${n.tx} ${n.ty})`)
        }
      return () => el.setAttribute('d', linePath(l.points ?? [], n.kind === 'area'))
    }
  }
}

// `pathLength`: a line that was drawn in before, whose dash is only how that ended.
const isDashed = (el: Element) =>
  !el.hasAttribute('pathLength') && getComputedStyle(el).strokeDasharray !== 'none'

/** Fades a mark in, then lets go of its opacity, so CSS (a dimmed mark) has it back. */
function fadeIn(l: Live, options: AnimateOptions, from?: number) {
  const el = l.el as SVGElement
  void animate(el, { opacity: from === undefined ? 1 : [from, 1] }, options).then(() => {
    if (!l.gone) el.style.removeProperty('opacity')
  })
}

function paintScene() {
  const svg = root.value?.querySelector('svg')
  if (!svg || waiting.value) return
  // Nothing drawn yet, such as a type still loading: the entrance waits for it.
  if (firstPaint && !layers.value.some((l) => l.nodes.length)) return
  const r = radius()
  const calm = still()
  const seen = new Set<string>()
  let bars = 0
  let lines = 0
  // Many marks (a waffle's hundred squares, a sunburst's files) share ~0.6 s of stagger.
  const shared = (kind: Leaf['kind'], gap: number) => {
    const marks = layers.value.filter((l) => l.role === 'marks').flatMap((l) => l.nodes)
    return Math.min(gap, 0.6 / Math.max(1, marks.filter((m) => m.kind === kind).length))
  }
  const each = shared('rect', step())
  const slice = shared('area', step() * 3)
  const entrance = firstPaint
  const appearing: Partial<Record<ChartPart, Element[]>> = {}
  for (const layer of layers.value)
    for (const n of layer.nodes) {
      const el = svg.querySelector(`[data-k="${CSS.escape(n.key)}"]`)
      if (!el) continue
      seen.add(n.key)
      let l = live.get(n.key)
      if (leaving.value.has(n.key)) {
        // Leaving: a bar shrinks to its baseline from where it is; the rest fades.
        if (n.kind === 'rect' && !tiles() && l && !calm) {
          const sp = l.springs
          clearTimeout(l.timer)
          // Toward zero: the end at the baseline stays put.
          if (horizontal(n)) {
            if (l.below) sp.x!.set(sp.x!.value + sp.w!.value)
            sp.w!.set(0)
          } else {
            if (!l.below) sp.y!.set(sp.y!.value + sp.h!.value)
            sp.h!.set(0)
          }
        }
        if (l) l.gone = true
        animate(el, { opacity: 0 }, { duration: n.kind === 'rect' ? 240 : 160 })
        continue
      }
      const target = geometry(n)
      const points = pointsOf(n)
      if (!l || l.el !== el) {
        const part = partOf(n, layer.role)
        const look = part && initials.value[part]
        // Drawing a line you dashed would stretch its dashes over the whole path: it fades in.
        const drawn = !!look && 'pathLength' in look && isDashed(el)
        const own = !calm && look && !drawn ? part : undefined
        const from = calm || own ? target : enterFrom(n, target)
        const fresh: Live = { el, springs: {}, write: () => {}, points }
        for (const [k, v] of Object.entries(from))
          fresh.springs[k] = createSpring(v, spring(), () => fresh.write())
        fresh.write = writer(n, fresh, r)
        fresh.write()
        live.set(n.key, fresh)
        if (calm) continue
        if (own) {
          ;(appearing[own] ??= []).push(el)
          continue
        }
        // The frame first, then bars one after another, then lines drawing in.
        const frame = layer.role !== 'marks'
        if (n.kind === 'label' || n.kind === 'rule' || (frame && n.kind !== 'rect')) {
          // A new tick on a data change waits for the moving ones to clear its place.
          fadeIn(fresh, { duration: 240, delay: firstPaint ? 0 : 0.14 }, 0)
          continue
        }
        if (n.kind === 'polyline') {
          if (firstPaint && !isDashed(el))
            void animate(
              el,
              { pathLength: [0, 1] },
              { duration: 700, delay: 0.16 + lines++ * step() * 4, easing: 'out' },
            ).then(() => {
              el.removeAttribute('pathLength')
              ;(el as SVGElement).style.removeProperty('stroke-dasharray')
            })
          else fadeIn(fresh, { duration: firstPaint ? 500 : 200, delay: firstPaint ? 0.36 : 0 }, 0)
          continue
        }
        if (n.kind === 'area') {
          // Slices one after another round the circle; a series' area under its line.
          const delay = !firstPaint ? 0 : polar.value ? 0.08 + lines++ * slice : 0.36
          fadeIn(fresh, { duration: polar.value ? 360 : 500, delay }, 0)
          continue
        }
        const delay = firstPaint ? (n.kind === 'rect' ? 120 + bars++ * each * 1000 : 560) : 0
        fresh.timer = setTimeout(() => {
          fresh.timer = undefined
          for (const [k, v] of Object.entries(target)) fresh.springs[k]!.set(v)
        }, delay)
        continue
      }
      // New data before its entrance started: it goes straight to the new place.
      clearTimeout(l.timer)
      l.timer = undefined
      l.write = writer(n, l, r)
      // Its row came back while it was fading out.
      if (l.gone) {
        l.gone = false
        fadeIn(l, { duration: 160 })
      }
      const sector = 'a0' in target && !!l.springs.a0
      if (
        !sector &&
        (n.kind === 'polyline' || n.kind === 'area') &&
        shapePath(n as { path?: string })
      ) {
        l.write()
        continue
      }
      if (!sector && (n.kind === 'polyline' || n.kind === 'area')) {
        // A path morphs from what's on screen to the new points on one spring.
        const count = Math.max(points.length, l.points?.length ?? 0)
        const a = resample(l.points ?? points, count)
        const b = resample(points, count)
        const ll = l
        // Data that changes again on the way (a drag) keeps each point's speed, or it never keeps up.
        const moving = calm ? undefined : ll.speed?.()
        const speed = moving && resample(moving, count)
        ll.springs.kick?.destroy()
        ll.springs.t?.destroy()
        if (calm) {
          ll.speed = undefined
          ll.points = points
          ll.write()
          continue
        }
        const fine = { ...spring(), epsilon: 0.001 }
        const kick = createSpring(0, fine)
        const t = createSpring(0, fine, (at) => {
          ll.points = t.isAnimating ? mix(a, b, at, speed, kick.value) : points
          ll.write()
        })
        ll.springs.kick = kick
        ll.springs.t = t
        ll.speed = () =>
          t.isAnimating ? speedOf(a, b, t.velocity, speed, kick.velocity) : undefined
        // Before `t`, so each frame reads this frame's kick.
        if (speed) kick.set(0, { velocity: 1 })
        t.set(1)
        continue
      }
      for (const [k, v] of Object.entries(target))
        if (calm) l.springs[k]?.jump(v)
        else l.springs[k]?.set(v)
      if (calm) l.write()
    }
  for (const [k, l] of live)
    if (!seen.has(k)) {
      drop(l)
      live.delete(k)
    }
  firstPaint = false
  let played = Promise.resolve()
  if (Object.keys(appearing).length)
    played = new Promise((done) => playInitials(appearing, each, done))
  replaying = false
  if (entrance && calm) motionOptions.value.onAfterEnter?.()
  else if (entrance) afterEntrance(svg, played)
}

// ---- Hover: a band that glides between columns, and a tooltip that follows it.
const HOVER = { damping: 1, response: 0.22 }
const hover = {
  x: createSpring(0, HOVER, () => paintHover()),
  w: createSpring(0, HOVER, () => paintHover()),
  y: createSpring(0, HOVER, () => paintHover()),
  h: createSpring(0, HOVER, () => paintHover()),
  tx: createSpring(0, HOVER, () => paintHover()),
  ty: createSpring(0, HOVER, () => paintHover()),
  shown: false,
}
// Lines get a dot on each series at the hovered x; bars are their own target.
const focusDots = computed(() =>
  polar.value
    ? focus.value.filter((p) => markOf(p)?.kind === 'dot')
    : focus.value.some((p) => markOf(p)?.kind === 'rect')
      ? []
      : focus.value,
)
// ---- Dither: bands down the plot, each a Bayer level, so shapes thin out toward the baseline.
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]
const DOT = 2
const uid = useId()
const dither = computed(() => !props.definition && cfg.value.dither)
// Areas side by side on one floor: each stays see-through so none hides another.
const overlap = computed(
  () =>
    !props.definition && cfg.value.type === 'area' && !cfg.value.stacked && series.value.length > 1,
)
// Overlapping series each own a share of the cells, so their dots interleave instead of mixing.
const shares = computed(() => (overlap.value ? Math.min(series.value.length, 4) : 1))
// A cell's share: a checkerboard for two, diagonals for more; density follows the Bayer order.
const shareCell = (x: number, y: number, n: number) => (n === 2 ? (x + y) % 2 : (x + 2 * y) % n)
const ditherPatterns = computed(() => {
  const n = shares.value
  const max = Math.floor(16 / n)
  return Array.from({ length: n }, (_, share) => {
    const own = BAYER.flatMap((row, y) =>
      row.flatMap((t, x) => (shareCell(x, y, n) === share ? [{ t, x, y }] : [])),
    ).sort((a, b) => a.t - b.t)
    return Array.from({ length: max }, (_, l) => ({
      id: `${uid}-p${share}-${l + 1}`,
      cells: own.slice(0, l + 1).map((c) => [c.x * DOT, c.y * DOT] as const),
    }))
  }).flat()
})
const ditherMasks = computed(() => {
  const s = scene.value
  if (!s) return []
  const n = shares.value
  const max = Math.floor(16 / n)
  const { y, height } = s.chart
  const count = 14
  const h = height / count
  // Above the plot stays solid; each band below is one step sparser.
  const bands = [
    { y: 0, h: y + 0.5, f: 1 },
    ...Array.from({ length: count }, (_, i) => ({ y: y + i * h, h: h + 0.5, f: 1 - i / count })),
    { y: y + height, h: Math.max(0, s.height - y - height), f: 1 / max },
  ]
  return Array.from({ length: n }, (_, share) =>
    ditherOffsets.value.map(([ox, oy], o) => ({
      id: ditherId(share, o),
      ox,
      oy,
      bands: bands.map((b) => ({
        y: b.y,
        h: b.h,
        pattern: `${uid}-p${share}-${Math.max(1, Math.round(b.f * max))}`,
      })),
    })),
  ).flat()
})
// The offsets of marks drawn whole and moved into place (a pie's slices), the plot's own first.
const ditherOffsets = computed(() => {
  const seen = new Map<string, readonly [number, number]>([['0 0', [0, 0]]])
  for (const l of layers.value)
    for (const n of l.nodes)
      if (l.role === 'marks' && shapePath(n as { path?: string }) && (n.tx || n.ty))
        seen.set(`${n.tx} ${n.ty}`, [n.tx, n.ty])
  return [...seen.values()]
})
const ditherId = (share: number, o: number) => `${uid}-dither-${share}-${o}`
// A mark's mask: its share, at the offset it's drawn at.
const ditherOf = (n: Leaf) => {
  const whole = !!shapePath(n as { path?: string })
  const o = whole ? ditherOffsets.value.findIndex(([x, y]) => x === n.tx && y === n.ty) : 0
  return `url(#${ditherId(shareOf(n), Math.max(0, o))})`
}
// Which share a mark draws with: its series, read from the point it belongs to.
const shareOf = (n: Leaf) => {
  if (shares.value === 1) return 0
  const p = valueOf.value.get(n.key)
  const si =
    (p?.datum as { si?: number } | undefined)?.si ??
    series.value.findIndex((sr) => sr.color === n.style?.fill)
  return Math.max(0, si) % shares.value
}
// The point a mark belongs to: a waffle's squares all belong to one part.
const ownKey = (n: Leaf) =>
  (n as { interaction?: { point?: ChartPoint } }).interaction?.point?.key ?? n.key
// The focused points, and the marks a family keeps lit with them (a sankey node's links).
const lit = computed(() => {
  const keys = new Set(focus.value.map((p) => p.key))
  const related = fam.value?.related
  if (related)
    for (const p of focus.value) {
      const stays = related(p, props.chart)
      for (const o of scene.value?.points ?? []) if (stays(o)) keys.add(o.key)
    }
  return keys
})
const focused = (n: Leaf) => lit.value.has(ownKey(n))
// Hooks for CSS: a mark's series and category, so one bar can be styled, and whether it's active.
// A line's or an area's series, from its key (`line-1:string:9:Remaining:segment:0`).
const seriesOfPath = (key: string) => {
  const m = /:string:(\d+):/.exec(key)
  return m ? key.slice(m.index + m[0].length, m.index + m[0].length + Number(m[1])) : undefined
}
// A series' own key, stable across languages; a family's series has only its label.
const seriesKey = (label: string | undefined) =>
  (!fam.value && series.value.find((s) => s.label === label)?.key) || label || undefined
const markData = (n: Leaf) => {
  const p = valueOf.value.get(ownKey(n))
  if (!p)
    return n.kind === 'polyline' || n.kind === 'area'
      ? { 'data-series': seriesKey(seriesOfPath(n.key)) }
      : undefined
  const d = p.datum as { $name?: unknown }
  const x = fam.value
    ? flatText(p.xValue)
    : polar.value
      ? flatText(d.$name ?? p.groupLabel)
      : flatText(cfg.value.orientation === 'horizontal' ? p.yValue : p.xValue)
  return {
    'data-series': polar.value ? p.groupLabel || undefined : seriesKey(p.groupLabel),
    'data-x': x,
    'data-active': focused(n) && focus.value.length ? '' : undefined,
  }
}
const flatText = (v: unknown) => stripMarker(textOf(v))
// Slices, tiles and frameless shapes that own a point: the focused one stands out, the rest fade.
const dims = (n: Leaf) =>
  !!focus.value.length &&
  (polar.value || (n.kind === 'rect' && tiles())) &&
  valueOf.value.has(ownKey(n))
// With `dim: false` (a map) nothing fades; paint() outlines the focused shape instead.
const focusClass = (n: Leaf) =>
  !dims(n) ? undefined : focused(n) ? 'is-focus' : fam.value?.dim === false ? undefined : 'is-dim'
const markOf = (p: ChartPoint) =>
  layers.value.flatMap((l) => l.nodes).find((n) => n.key === p.key) as Leaf | undefined
// Bars along x: the band spans a row, and the category is on y.
const across = computed(() => {
  const m = tipPoints.value[0] && markOf(tipPoints.value[0])
  return !!m && horizontal(m)
})

function paintHover() {
  const s = scene.value
  const b = band.value?.[0]
  if (!s) return
  // A pie has no band; its tooltip still moves.
  if (b) {
    b.setAttribute('x', String(hover.x.value))
    b.setAttribute('width', String(Math.max(0, hover.w.value)))
    b.setAttribute('y', String(hover.y.value))
    b.setAttribute('height', String(Math.max(0, hover.h.value)))
  }
  if (tip.value) tip.value.style.translate = `${hover.tx.value}px ${hover.ty.value}px`
}

// A slice's tooltip rides with the pointer; the keyboard keeps it above the slice.
let pointer: { x: number; y: number } | undefined
function onPointer(e: PointerEvent) {
  if (!follows() || e.pointerType === 'touch') return
  const r = root.value!.getBoundingClientRect()
  pointer = { x: e.clientX - r.left, y: e.clientY - r.top }
  if (focus.value.length && hover.shown) place(focus.value)
}

// Round charts (pie, donut, rose, radar): the arrow keys go clockwise from 12 o'clock, one
// angle at a time, and Enter or Space selects what's focused.
const around = () => (fam.value ? !!fam.value.around : polar.value && !props.definition)
const TURN = Math.PI * 2
function onAroundKey(e: KeyboardEvent) {
  const s = scene.value
  if (!around() || !s || !(e.target instanceof SVGSVGElement)) return
  if (e.key === 'Enter' || e.key === ' ') {
    if (!focus.value.length) return
    e.preventDefault()
    e.stopPropagation()
    return onSelect(focus.value[0]!)
  }
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const order = aroundOrder(s)
  if (!order.length) return
  const keys = new Set(focus.value.map((p) => p.key))
  const now = order.findIndex((g) => g.some((p) => keys.has(p.key)))
  const last = order.length - 1
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? last
        : e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? Math.min(last, now + 1)
          : Math.max(0, now < 0 ? 0 : now - 1)
  e.preventDefault()
  e.stopPropagation()
  onFocus(order[next]!)
}
// Focused from the keyboard: the first mark at 12 o'clock, once TanStack has picked its own.
function onAroundFocus(e: FocusEvent) {
  const s = scene.value
  if (!around() || !s || !(e.target instanceof SVGSVGElement) || pointer) return
  queueMicrotask(() => {
    const first = aroundOrder(s)[0]
    if (first && document.activeElement === e.target) onFocus(first)
  })
}
// The points by angle round the plot's centre, clockwise from 12 o'clock.
function aroundOrder(s: ChartScene): ChartPoint[][] {
  const cx = s.chart.x + s.chart.width / 2
  const cy = s.chart.y + s.chart.height / 2
  const groups = new Map<number, ChartPoint[]>()
  for (const p of s.points) {
    const a = Math.atan2(p.x - cx, cy - p.y)
    const at = Math.round((((a % TURN) + TURN) % TURN) * 1000)
    groups.set(at, [...(groups.get(at) ?? []), p])
  }
  return [...groups.keys()].sort((a, b) => a - b).map((k) => groups.get(k)!)
}

// Escape hides an open tooltip, and only then stops there, so a dialog around still closes.
function hideTip(e: KeyboardEvent) {
  if (!focus.value.length) return
  e.stopPropagation()
  onFocus([])
}

function onFocus(points: readonly ChartPoint[]) {
  focus.value = points
  const row = points[0] && rowOf(points[0])
  if (row !== toRaw(active.value)) active.value = row
  if (points.length) tipPoints.value = points
  if (!points.length) return void (hover.shown = false)
  // Placed once the tooltip holds the new rows, so its width is the real one.
  void nextTick(() => place(points))
}

// The user's row behind a point, by its place in the data they hold now: a chart whose values
// didn't change keeps its layout, and the rows it was drawn from may be gone.
function rowOf(p: ChartPoint): T | undefined {
  if (props.definition) return undefined
  const at = fam.value?.rowAt
    ? fam.value.rowAt(p, props.chart)
    : (p.datum as { $i?: number } | null)?.$i
  return at === undefined ? undefined : toRaw(toRaw(cfg.value.data)[at])
}
function onSelect(point: ChartPoint | null) {
  if (!point) return
  // The whole group the tooltip shows, as a column of grouped bars.
  const points = focus.value.some((p) => p.key === point.key) ? focus.value : [point]
  const tip = tooltipOf(points)
  if (tip) emit('select', { ...tip, row: rowOf(point) })
}
// Set from outside: that row's marks light up, with their tooltip.
// A row kept in a ref arrives as its reactive proxy: compared as the row itself.
watch(active, (value) => {
  const row = toRaw(value)
  if (row === (focus.value[0] && rowOf(focus.value[0]))) return
  onFocus(row === undefined ? [] : (scene.value?.points ?? []).filter((p) => rowOf(p) === row))
})

// How much of the other marks a tooltip there would cover: a grid of samples, each counted when it
// falls inside a mark's real shape (not its box) or on a name.
function coverOf(points: readonly ChartPoint[], from: DOMRect) {
  const keys = new Set(points.map((p) => p.key))
  // On a round chart its filled shapes span the plot, so only its dots and names count.
  const marks = polar.value
    ? '.ui-chart-layer--marks circle[data-k]'
    : '.ui-chart-layer--marks [data-k]'
  const els = [
    ...(root.value?.querySelectorAll<SVGGraphicsElement>(
      `${marks}, .ui-chart-layer text[data-k]`,
    ) ?? []),
  ]
    .filter((el) => !keys.has(el.dataset.k!))
    .map((el) => ({ el, box: el.getBoundingClientRect(), inverse: el.getScreenCTM()?.inverse() }))
  return (r: { x: number; y: number; w: number; h: number }) => {
    let hits = 0
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 5; j++) {
        const x = from.left + r.x + ((i + 0.5) / 8) * r.w
        const y = from.top + r.y + ((j + 0.5) / 5) * r.h
        const on = els.some(({ el, box, inverse }) => {
          if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false
          if (!(el instanceof SVGGeometryElement) || !inverse) return true
          const at = new DOMPoint(x, y).matrixTransform(inverse)
          return el.isPointInFill(at) || el.isPointInStroke(at)
        })
        if (on) hits++
      }
    return hits
  }
}

// The focused marks' outline on screen, from the root's corner; none when nothing is drawn.
function shapeBox(points: readonly ChartPoint[], from: DOMRect) {
  const keys = new Set(points.map((p) => p.key))
  const els = [
    ...(root.value?.querySelectorAll<SVGElement>('.ui-chart-layer--marks [data-k]') ?? []),
  ]
  const boxes = els.filter((el) => keys.has(el.dataset.k!)).map((el) => el.getBoundingClientRect())
  if (!boxes.length) return undefined
  const x = Math.min(...boxes.map((b) => b.left)) - from.left
  const y = Math.min(...boxes.map((b) => b.top)) - from.top
  return {
    x,
    y,
    right: Math.max(...boxes.map((b) => b.right)) - from.left,
    bottom: Math.max(...boxes.map((b) => b.bottom)) - from.top,
  }
}
function place(points: readonly ChartPoint[]) {
  const s = scene.value
  const p = points[0]
  const svg = root.value?.querySelector('svg')
  if (!s || !p || !svg || focus.value !== points) return
  // Every bar at this x (a group or a stack) as one box; tiles only when a band wraps them.
  const rects =
    tiles() && !fam.value?.band
      ? []
      : points.map(markOf).filter((m): m is Leaf & { kind: 'rect' } => m?.kind === 'rect')
  const bar = rects[0] && {
    x: Math.min(...rects.map((r) => r.x + r.tx)),
    y: Math.min(...rects.map((r) => r.y + r.ty)),
    right: Math.max(...rects.map((r) => r.x + r.tx + r.width)),
    bottom: Math.max(...rects.map((r) => r.y + r.ty + r.height)),
  }
  const row = !!bar && horizontal(rects[0]!)
  const column = !!bar && !row
  const { x: cx0, y: cy0, width: cw, height: ch } = s.chart
  const x = row ? cx0 : column ? bar.x - 6 : p.x - 0.5
  const w = row ? cw : column ? bar.right - bar.x + 12 : 1
  const y = row ? bar.y - 6 : cy0
  const h = row ? bar.bottom - bar.y + 12 : ch
  const box = svg.getBoundingClientRect()
  const k = box.width / s.width
  const tipBox = { w: tip.value?.offsetWidth ?? 120, h: tip.value?.offsetHeight ?? 32 }
  // Worked out in the plot's own units, then scaled to the screen.
  const at = tipPosition(
    bar
      ? { bar, row, below: rects.every((r) => negative(r)) }
      : { point: { x: p.x, top: Math.min(...points.map((q) => q.y)) } },
    { w: box.width / k, h: box.height / k },
    { w: tipBox.w / k, h: tipBox.h / k },
  )
  // Measured from the root, which the legend may push the plot down in.
  const rootBox = root.value!.getBoundingClientRect()
  let tx = at.x * k
  let ty = at.y * k + box.top - rootBox.top
  const follow = follows() && pointer
  // A family's shape (a box, a violin, a span) has no bar end: the tooltip goes beside it.
  const shape = fam.value && (!bar || tiles()) && !follow ? shapeBox(points, rootBox) : undefined
  if (shape) {
    const m = markOf(p)
    const b = besidePosition(
      shape,
      { w: rootBox.width, h: rootBox.height },
      tipBox,
      (!!m && horizontal(m)) || !!(props.chart as { horizontal?: boolean } | undefined)?.horizontal,
      coverOf(points, rootBox),
    )
    tx = b.x
    ty = b.y
  }
  if (follow) {
    const f = followPosition(
      pointer!.x,
      pointer!.y,
      { w: rootBox.width, h: rootBox.height },
      tipBox,
    )
    tx = f.x
    ty = f.y
  }
  // Still fading out from the mark before it: it glides on from there.
  const seen = hover.shown || (!!tip.value && Number(getComputedStyle(tip.value).opacity) > 0)
  const go = (sp: Spring, v: number) => (seen && !still() && !follow ? sp.set(v) : sp.jump(v))
  go(hover.x, x)
  go(hover.w, w)
  go(hover.y, y)
  go(hover.h, h)
  go(hover.tx, tx)
  go(hover.ty, ty)
  hover.shown = true
  paintHover()
}

// A series' place in the legend; points from a definition keep their own order.
const order = (p: ChartPoint) => {
  const i = series.value.findIndex((s) => s.label === p.groupLabel)
  return i < 0 ? 0 : i
}
// What the tooltip shows: its own words, or the `#tooltip` slot's props.
const tooltip = computed(() => tooltipOf(tipPoints.value))
function tooltipOf(points: readonly ChartPoint[]): ChartTooltipProps | null {
  if (!points.length) return null
  if (fam.value?.tooltip) {
    const own = fam.value.tooltip(points, props.chart, ctx)
    return own && { ...own, points }
  }
  const flip = across.value
  // A slice's value is its size; x and y are only where it sits on the circle.
  const value = (p: ChartPoint) =>
    polar.value
      ? Number((p.datum as { value?: unknown }).value)
      : Number(flip ? p.xValue : p.yValue)
  return {
    title: polar.value
      ? sliceName(points[0]!)
      : formatIndex(flip ? points[0]!.yValue : points[0]!.xValue),
    rows: [...points]
      .sort((a, b) => order(a) - order(b))
      .map((p) => ({
        label: String(p.groupLabel ?? ''),
        value: value(p),
        formatted: cfg.value.valueFormat ? cfg.value.valueFormat(value(p)) : format(value(p)),
        color: colorFor(p.key) ?? p.color ?? 'currentColor',
      })),
    points,
  }
}

// A category holds its x as text; the format gets the row's own value back, a Date or a number.
const byText = computed(
  () =>
    new Map(
      (cfg.value.data ?? []).map((r) => [
        textOf(r[cfg.value.index as string]),
        r[cfg.value.index as string],
      ]),
    ),
)
const formatIndex = (v: unknown) => {
  if (props.definition) return format(v)
  // A repeated category's marker off, so it finds its row's own value.
  if (typeof v === 'string') v = stripMarker(v)
  const own = typeof v === 'string' && byText.value.has(v) ? byText.value.get(v) : v
  return cfg.value.indexFormat ? cfg.value.indexFormat(own) : format(own)
}
// A slice's name: the row's `name` key, or for a definition its own label.
const sliceName = (p: ChartPoint) => {
  const d = p.datum as Record<string, unknown>
  return !props.definition && '$name' in d
    ? formatIndex(String(d.$name))
    : String(p.groupLabel ?? '')
}
const numbers = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
const format = (v: unknown) =>
  v instanceof Date
    ? v.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : typeof v === 'number'
      ? numbers.format(v)
      : String(v ?? '')

// ---- The definition in the app's look: its colours and font unless it sets its own.
const THEME: ChartTheme = {
  foreground: 'var(--ui-text)',
  muted: 'var(--ui-text-muted)',
  grid: 'var(--ui-border)',
  background: 'transparent',
  palette: Array.from({ length: 8 }, (_, i) => `var(--ui-chart-${i + 1})`),
  focusRing: false,
}
// ---- The data props as a TanStack definition: the simple way in.
const NAMED = ['primary', 'success', 'warning', 'danger', 'info']
const colorOf = (c: string | undefined, i: number) =>
  !c ? `var(--ui-chart-${(i % 8) + 1})` : NAMED.includes(c) ? `var(--ui-${c})` : c
const series = computed(() =>
  (cfg.value.categories ?? []).map((c, i) => {
    const o = typeof c === 'string' ? { key: c } : (c as ChartSeries<T>)
    const by = typeof o.color === 'function' ? o.color : undefined
    return {
      key: o.key as string,
      label: o.label ?? (o.key as string),
      color: colorOf(by ? undefined : (o.color as string | undefined), i),
      by,
      i,
      ui: o.ui,
    }
  }),
)
// Each series' own parts by its label, resolved once. Most charts set none, so marks skip the lookup.
const seriesParts = computed(() => {
  if (fam.value || polar.value) return undefined
  let parts:
    | Map<string, Record<'bar' | 'line' | 'area' | 'dot', ReturnType<typeof resolveUiPart>>>
    | undefined
  for (const s of series.value)
    if (s.ui)
      (parts ??= new Map()).set(s.label, {
        bar: resolveUiPart(cx, s.ui.bar),
        line: resolveUiPart(cx, s.ui.line),
        area: resolveUiPart(cx, s.ui.area),
        dot: resolveUiPart(cx, s.ui.dot),
      })
  return parts
})
const ownPart = (n: Leaf) => {
  const parts = seriesParts.value
  if (!parts) return undefined
  const own = parts.get(String(valueOf.value.get(ownKey(n))?.groupLabel ?? seriesOfPath(n.key)))
  if (!own) return undefined
  return n.kind === 'rect'
    ? own.bar
    : n.kind === 'area'
      ? own.area
      : n.kind === 'dot'
        ? own.dot
        : own.line
}
const round = () => cfg.value.type === 'pie' || cfg.value.type === 'donut'
// A pie's legend names its slices: one per row.
const slices = computed(() => {
  if (!round()) return []
  const key = series.value[0]?.key
  if (!key) return []
  return toSlices(cfg.value.data ?? [], cfg.value.index as string, key).map((sl, i) => ({
    ...sl,
    label: formatIndex(sl.name),
    color: colorOf(undefined, i),
  }))
})
// What a family gets from Chart.
const messages = useMessages({ chart: chartMessages })
const ctx: FamilyContext = {
  color: colorOf,
  formatValue: (v) => (cfg.value.valueFormat ? cfg.value.valueFormat(v) : format(v)),
  formatText: format,
  get t() {
    return messages.value.chart
  },
}
const lineSwatch = (label: string) => {
  const type = cfg.value.type
  const line = type === 'line' || type === 'area' ? seriesParts.value?.get(label)?.line : undefined
  return line && (line.class || line.style) ? line : undefined
}
const legendItems = computed(() =>
  fam.value ? (fam.value.legend?.(props.chart, ctx) ?? []) : round() ? slices.value : series.value,
)
const showLegend = computed(
  () =>
    !props.definition &&
    (cfg.value.legend ?? legendItems.value.length > 1) &&
    legendItems.value.length > 0,
)

function fromData(): ChartDefinition<any, any, any> {
  const rows = cfg.value.data ?? []
  const index = cfg.value.index as string
  if (round()) return fromSlices()
  const sample = rows.find((r) => r[index] != null)?.[index]
  const bars = cfg.value.type === 'bar'
  // Bars stand on categories, dates included; lines and areas run along time or numbers.
  const kind = bars
    ? 'text'
    : sample instanceof Date
      ? 'time'
      : typeof sample === 'number'
        ? 'number'
        : 'text'
  const many = series.value.length > 1
  const long = toMarks(rows, index, series.value, {
    text: kind === 'text',
    stacked: !!cfg.value.stacked,
  })
  const across = bars && cfg.value.orientation === 'horizontal'
  const color = { color: 'series' as const }
  const layout = many && bars && !cfg.value.stacked ? { layout: group() } : {}
  const marks = bars
    ? [
        across
          ? barX(long, { x: 'y', y: 'x', key: 'key', ...color, ...layout })
          : barY(long, { x: 'x', y: 'y', key: 'key', ...color, ...layout }),
      ]
    : cfg.value.type === 'area'
      ? [
          // Unstacked areas need their own floor, or TanStack stacks them like bars.
          areaY(long, {
            x: 'x',
            key: 'key',
            ...color,
            ...(cfg.value.stacked ? { y: 'y' } : { y1: 0, y2: 'y' }),
          } as never),
          ...(cfg.value.stacked ? [] : [lineY(long, { x: 'x', y: 'y', key: 'key', ...color })]),
        ]
      : [lineY(long, { x: 'x', y: 'y', key: 'key', ...color })]
  const category = {
    scale:
      kind === 'time'
        ? scaleUtc
        : kind === 'number'
          ? scaleLinear
          : bars
            ? () => scaleBand<string>().padding(many && !cfg.value.stacked ? 0.24 : 0.36)
            : () => scalePoint<string>(),
    // Labels that would collide drop out, so 28 days of bars still read.
    axis: { ticks: { format: (v: unknown) => formatIndex(v) }, tickLabels: { thin: true } },
  }
  const value = {
    scale: scaleLinear,
    nice: true,
    grid: cfg.value.grid,
    axis: cfg.value.valueFormat ? { ticks: { format: cfg.value.valueFormat } } : undefined,
  }
  // Reference lines: a rule per value, kept out of hover and the arrow keys.
  const refs = cfg.value.referenceLines
    .map((r, i) => {
      const at = (v: unknown) => (kind === 'text' ? textOf(v) : v) as never
      const id = `ref-${i}`
      if (r.y != null)
        return across ? ruleX([r.y], { id, x: (v) => v }) : ruleY([r.y], { id, y: (v) => v })
      if (r.x != null)
        return across
          ? ruleY([at(r.x)], { id, y: (v) => v })
          : ruleX([at(r.x)], { id, x: (v) => v })
      return undefined
    })
    .filter((m) => m !== undefined)
    .map((m) => decorative(m as never))
  return defineChart({
    marks: [...marks, ...refs] as never,
    scales: (across ? { x: value, y: category } : { x: category, y: value }) as never,
    color: {
      domain: series.value.map((s) => s.label),
      range: series.value.map((s) => s.color),
    },
  }) as ChartDefinition<any, any, any>
}
// Pie and donut: TanStack lays out the angles, a slice per row with a value above zero.
function fromSlices(): ChartDefinition<any, any, any> {
  // Own field names, so a row's keys never meet the layout's (`value`, `index`, `angle`…).
  const rows = slices.value.map((sl) => ({
    $key: sl.key,
    $name: sl.name,
    $value: sl.value,
    $i: sl.$i,
  }))
  const name = (r: { $key: string }) => r.$key
  const arcs = pieLayout(rows, { value: (r) => r.$value })
  return defineChart({
    marks: [
      polarMark({
        inset: 4,
        marks: [
          radialArc(arcs, {
            innerRadius: cfg.value.type === 'donut' ? ({ radius }) => radius * 0.62 : 0,
            color: name,
            key: name,
          }),
        ],
        scales: { angle: null, radius: null },
      }),
    ],
    scales: { x: null, y: null },
    color: {
      domain: slices.value.map((s) => s.key),
      range: slices.value.map((s) => s.color),
    },
  } as never) as unknown as ChartDefinition<any, any, any>
}
// An inline `:chart="{ … }"` is a new object each render; the same fields keep the last layout.
const drawn = () => {
  const c = props.chart as Record<string, unknown> | undefined
  if (fam.value && c) {
    if (fam.value.drawn) return fam.value.drawn(c)
    // Every key the object names, such as `x`, `y` and `size`.
    const keys = Object.entries(c)
      .filter(([k, v]) => k !== 'type' && typeof v === 'string')
      .map(([, v]) => v as string)
    return drawnValues(cfg.value.data ?? [], keys)
  }
  return drawnValues(cfg.value.data ?? [], [
    cfg.value.index as string,
    ...series.value.map((sr) => sr.key),
  ])
}
let lastChart: unknown
let lastDrawn: unknown[] = []
let lastFam: unknown
const built = computed<ChartDefinition<any, any, any>>((old) => {
  if (props.definition) return props.definition
  const chart = props.chart
  const values = drawn()
  const unchanged =
    old && lastFam === fam.value && sameChart(lastChart, chart) && sameValues(values, lastDrawn)
  lastFam = fam.value
  lastChart = snapshot(toRaw(chart))
  lastDrawn = values
  if (unchanged) return old
  if (familyType.value && !fam.value)
    return defineChart({ marks: [], scales: { x: null, y: null } })
  return fam.value ? fam.value.build(chart, ctx) : fromData()
})
// Polar: no x or y axis, as in a pie, a donut or a radar.
const polar = computed(() => {
  const scales = (built.value as { scales?: { x?: unknown } }).scales
  return !!scales && scales.x === null
})

// `axes`: a scale it leaves out keeps measuring, with no axis drawn.
function withAxes(d: ChartDefinition<any, any, any>) {
  const axes = (props.chart as { axes?: boolean | 'x' | 'y' } | undefined)?.axes
  const scales = (d as { scales?: Record<'x' | 'y', unknown> }).scales
  if (props.definition || axes === undefined || axes === true || !scales) return d
  const hide = (key: 'x' | 'y') =>
    axes !== key && scales[key] && typeof scales[key] === 'object'
      ? { ...(scales[key] as object), axis: false }
      : scales[key]
  return { ...d, scales: { ...scales, x: hide('x'), y: hide('y') } } as typeof d
}

const styled = (raw: ChartDefinition<any, any, any>, d = withAxes(raw)) => {
  const focus =
    (d as { focus?: unknown }).focus ??
    (fam.value
      ? (fam.value.focus ?? 'nearest')
      : polar.value
        ? 'nearest'
        : // Bars across are read row by row, so the arrow keys step through the categories.
          !props.definition && cfg.value.orientation === 'horizontal'
          ? 'group-y'
          : 'group-x')
  return {
    // Read by column or row, the nearest one always answers: no dead gap between wide columns.
    ...(typeof focus === 'string' && focus !== 'nearest' ? { maxFocusDistance: Infinity } : {}),
    ...d,
    focus,
    theme: { ...THEME, ...(d as { theme?: Partial<ChartTheme> }).theme },
  } as ChartDefinition<any, any, any>
}

// ---- The renderer TanStack mounts: it hands over each scene; Vue draws it, the springs move it.
const renderer: ChartRenderer = {
  id: 'vael-ui',
  prerender: (s, o) => renderChartSvg(s, o),
  mount() {
    return {
      renderer,
      get element() {
        return root.value?.querySelector('svg') ?? root.value!
      },
      render(next) {
        const before = new Map<string, { role: Layer['role']; node: Leaf }>()
        for (const l of layers.value)
          for (const n of l.nodes) before.set(n.key, { role: l.role, node: n })
        leaving.value = new Map()
        scene.value = next
        const now = new Set(layers.value.flatMap((l) => l.nodes.map((n) => n.key)))
        const gone = new Map(
          [...before].filter(
            ([k, v]) => !now.has(k) && (v.node.kind === 'rect' || v.node.kind === 'label'),
          ),
        )
        if (!still()) leaving.value = gone
        void nextTick(paintScene)
        // Same point, new layout (a resize, new data): the band and tooltip follow it.
        if (focus.value.length) {
          const keys = new Set(focus.value.map((p) => p.key))
          const moved = next.points.filter((p) => keys.has(p.key))
          if (moved.length) {
            focus.value = moved
            tipPoints.value = moved
            void nextTick(() => place(moved))
          } else onFocus([])
        }
        if (gone.size && !still())
          setTimeout(() => {
            if (leaving.value === gone) leaving.value = new Map()
          }, 420)
      },
      clientToScene(s, x, y) {
        const box = root.value?.querySelector('svg')?.getBoundingClientRect()
        if (!box?.width) return null
        return {
          x: ((x - box.left) * s.width) / box.width,
          y: ((y - box.top) * s.height) / box.height,
        }
      },
      paintFocus() {},
      destroy() {},
    }
  },
}

let host: ReturnType<typeof mountChartRenderer> | undefined
const options = () => ({
  definition: styled(built.value),
  renderer,
  height: props.height,
  ariaLabel: label.value,
  onFocusGroupChange: onFocus,
  onSelect,
})
let stopWaiting = () => {}

/** Plays the entrance again, from the marks' starting places. */
function playEntrance() {
  for (const l of live.values()) drop(l)
  live.clear()
  firstPaint = true
  replaying = true
  void nextTick(paintScene)
}
watch(
  () => motionOptions.value.replay,
  (now, before) => now !== before && playEntrance(),
)

onMounted(() => {
  const o = motionOptions.value
  if (o.appear === false) firstPaint = false
  else if (o.when !== 'mount' && !still() && 'IntersectionObserver' in window) {
    waiting.value = true
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      stopWaiting()
      waiting.value = false
      void nextTick(paintScene)
    })
    seen.observe(root.value!)
    stopWaiting = () => seen.disconnect()
  }
  host = mountChartRenderer(root.value!, options() as never)
})
watch(
  () => [built.value, props.height, label.value],
  () => host?.update(options() as never),
)
onBeforeUnmount(() => {
  stopWaiting()
  // TanStack empties its container; Vue's nodes stay, so a leave transition still shows them.
  const el = root.value
  const kids = el ? [...el.childNodes] : []
  host?.destroy()
  el?.append(...kids)
  for (const l of live.values()) drop(l)
  for (const s of [hover.x, hover.w, hover.y, hover.h, hover.tx, hover.ty]) s.destroy()
})

defineExpose({
  /** Root element. */
  el: root,
})
</script>
