<template>
  <span
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-motion="props.motion ? undefined : 'off'"
    v-bind="attrs"
  >
    <span class="ui-animated-number-text">{{ text }}</span>
    <TransitionGroup
      tag="span"
      class="ui-animated-number-chars"
      dir="ltr"
      aria-hidden="true"
      :name="props.motion ? 'ui-animated-number' : undefined"
      :css="!!props.motion"
    >
      <span
        v-for="part in parts"
        :key="part.key"
        :class="part.kind === 'digit' ? 'ui-animated-number-digit' : 'ui-animated-number-symbol'"
        :style="part.kind === 'digit' ? { '--ui-digit': seen ? part.digit : 0 } : undefined"
        :data-glyph="part.kind === 'digit' ? undefined : part.text"
      >
        <template v-if="part.kind === 'digit'">
          <span class="ui-animated-number-placeholder" :data-glyph="part.text" />
          <span class="ui-animated-number-reel" :data-glyph="reel" />
        </template>
      </span>
    </TransitionGroup>
  </span>
</template>

<!--
  Each digit is a reel of 0–9 that rolls to its value; screen readers get the formatted text.
  The glyphs you see are drawn by CSS from `data-glyph`, so the element's text, and a copy, is
  just the value.
  Right to left follows the nearest `dir` attribute.
-->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './AnimatedNumber.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  onMounted,
  onScopeDispose,
  shallowRef,
  TransitionGroup,
  useAttrs,
  useTemplateRef,
} from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { validLocale, withProviderDefaults } from '../../config'
import { cachedNumberFormat } from '../../composables/cachedNumberFormat'
import { digitGlyphs, numberParts, visualOrder } from '../../composables/numberParts'
import { useServerStamp } from '../../composables/useServerStamp'
import { useStateMotion } from '../../motion/useStateMotion'
import type { AnimatedNumberMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const ownAttrs = useAttrs()
const rawProps = withDefaults(
  defineProps<
    {
      /** The number to show. Changing it rolls each changed digit to its new value. */
      value: number
      /** `Intl.NumberFormat` options: currency, percent, compact, fraction digits and so on. */
      format?: Intl.NumberFormatOptions
      /** BCP 47 locale for the digits and separators. Unset, it follows the nearest `ConfigProvider`, then the browser. */
      locale?: string
      /**
       * How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`).
       * `{ when: 'visible' }` holds every digit at 0 until the number scrolls into view, then rolls
       * them to the value. `false` swaps digits without rolling. Unset, it follows the nearest
       * `ConfigProvider`.
       * @default true
       */
      motion?: AnimatedNumberMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{ root: UiPartValue }>
    } & /* @vue-ignore */ ElementAttrs<'value'>
  >(),
  { motion: undefined },
)
const props = withProviderDefaults(rawProps, { motion: true, locale: undefined })

const root = useTemplateRef<HTMLElement>('root')
const motionParts = useStateMotion({
  key: 'animatedNumber',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-animated-number' },
  states: () => ({}),
})
// `when: 'visible'`: the reels wait at 0 until it's scrolled into view (screen readers get the value).
const waits = typeof props.motion === 'object' && props.motion.when === 'visible'
const seen = shallowRef(!waits)
let viewer: IntersectionObserver | undefined
if (waits)
  onMounted(() => {
    if (!root.value || typeof IntersectionObserver === 'undefined') return void (seen.value = true)
    viewer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        seen.value = true
        viewer?.disconnect()
      },
      // Its own document's viewport, so it works inside an iframe too.
      { root: document, rootMargin: '0px 0px -10% 0px' },
    )
    viewer.observe(root.value)
  })
onScopeDispose(() => viewer?.disconnect())

const formatter = computed(() => cachedNumberFormat(validLocale(props.locale), props.format))
const glyphs = computed(() => digitGlyphs(formatter.value))
// A line each, drawn as one text by the reel.
const reel = computed(() => glyphs.value.join('\n'))
const text = computed(() => formatter.value.format(props.value))
// From `dir`, matched with `:dir()`: reading the computed `direction` forced a style recalc per update.
// The element is a plain variable: read as a ref, each number in the Vapor build rendered again
// as it mounted, and TransitionGroup measured its digits.
let el: HTMLElement | null = null
const firstDir = typeof document === 'undefined' ? 'ltr' : document.documentElement.dir || 'ltr'
const mountedDir = shallowRef(firstDir)
const parts = computed(() => {
  void mountedDir.value
  return visualOrder(numberParts(formatter.value, props.value, glyphs.value), direction())
})
// The digits are drawn by class, style and `data-glyph`. Before `mountedDir`, which can reorder them.
const served = useServerStamp(
  () => root.value,
  () => parts.value.map((part) => part.text).join(''),
  () => {
    const chars = root.value!.lastElementChild!.children as HTMLCollectionOf<HTMLElement>
    parts.value.forEach((part, i) => {
      const char = chars[i]
      if (!char) return
      const digit = part.kind === 'digit'
      char.className = digit ? 'ui-animated-number-digit' : 'ui-animated-number-symbol'
      char.removeAttribute('style')
      if (!digit) return void (char.dataset.glyph = part.text)
      delete char.dataset.glyph
      char.style.setProperty('--ui-digit', String(seen.value ? part.digit : 0))
      const [placeholder, column] = char.children as HTMLCollectionOf<HTMLElement>
      placeholder!.dataset.glyph = part.text
      column!.dataset.glyph = reel.value
    })
  },
)
const attrs = 'data-ui-served' in served ? { ...ownAttrs, ...served } : ownAttrs
onMounted(() => {
  el = root.value
  mountedDir.value = direction()
})
function direction(): string {
  if (!el) return firstDir
  try {
    return el.matches(':dir(rtl)') ? 'rtl' : 'ltr'
  } catch {
    return el.closest('[dir]')?.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr'
  }
}

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.animatedNumber,
  () => props.ui,
)
const rootPart = computed(() => resolveUiPart(cx, themedUi()?.root, 'ui-animated-number'))

defineExpose({
  /** Root element. */
  el: root,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return motionParts()
  },
})
</script>
