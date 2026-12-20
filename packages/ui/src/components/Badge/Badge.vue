<template>
  <span ref="root" :class="rootPart.class" :style="rootPart.style" v-bind="attrs">
    <span
      v-if="!dot"
      :key="content.roll ? count : undefined"
      :class="content.class"
      :data-direction="content.direction"
    >
      <slot :display="display">{{ display }}</slot>
    </span>
  </span>
</template>

<!-- No positioning props: composition via consumer's wrapper (Avatar's #badge slot), not component props -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './Badge.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, useAttrs, useTemplateRef } from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { BadgeMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const rawProps = withDefaults(
  defineProps<
    {
      /** Color variant. @default 'primary' */
      variant?: 'primary' | 'muted' | 'success' | 'warning' | 'danger' | 'info'
      /** Number to display; capped by `max`. */
      count?: number
      /** Counts above this render as `"${max}+"`. @default 99 */
      max?: number
      /** Minimal size with no content: a plain presence dot. @default false */
      dot?: boolean
      /**
       * `false` drops the built-in count-change animation so you can drive your own.
       * @default true
       */
      animated?: boolean
      /** How it moves: its appearance (`{ initial: { root: { opacity: 0, scale: 0.6 } } }`). `false` turns all of its motion off, the count change included. */
      motion?: BadgeMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{ root: UiPartValue }>
    } & /* @vue-ignore */ ElementAttrs<'max'>
  >(),
  {
    variant: 'primary',
    max: 99,
    dot: false,
    animated: true,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const props = withProviderDefaults(rawProps, { motion: true })

const slots = defineSlots<{
  /** Overrides `count` entirely; anything you render here wins. `display` is the count as shown, capped at `max` (`99+`). */
  default(props: { display: string }): unknown
}>()

const display = computed(() => {
  if (props.count == null) return ''
  return props.count > props.max ? `${props.max}+` : String(props.count)
})

const root = useTemplateRef<HTMLElement>('root')
const parts = useStateMotion({
  key: 'badge',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-badge' },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.badge,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-badge',
    `ui-badge--${props.variant}`,
    props.dot && 'ui-badge--dot',
  ),
)
// The pop plays on a change of count, never on the first render: the class arrives with the change.
// The count is compared as it renders, so no watcher follows it.
let seen = props.count
let changed = false
let direction: 'up' | 'down' = 'up'
const content = computed(() => {
  const next = props.count
  if (!Object.is(next, seen)) {
    changed = true
    if (next != null && seen != null) direction = next < seen ? 'down' : 'up'
    seen = next
  }
  // Only the built-in count rolls: your slot keeps its own elements (an AnimatedNumber rolls itself).
  const roll = props.animated && props.motion !== false && !slots.default
  return {
    class: cx('ui-badge-content', roll && changed && 'ui-badge-content--animated'),
    direction,
    roll,
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
