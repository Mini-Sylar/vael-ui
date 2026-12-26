<template>
  <component :is="'style'" v-if="safeThemeCss" :data-ui-style="scopeId" :innerHTML="safeThemeCss" />
  <svg v-if="filters.length" width="0" height="0" aria-hidden="true" style="position: absolute">
    <!-- sRGB, like CSS `blur()`: SVG's own default is linear, which shifts dark colours. -->
    <filter
      v-for="f in filters"
      :id="f.id"
      :key="f.id"
      color-interpolation-filters="sRGB"
      x="-50%"
      y="-50%"
      width="200%"
      height="200%"
    >
      <feGaussianBlur in="SourceGraphic" :stdDeviation="f.blur" result="blur" />
      <feColorMatrix
        v-if="f.contrast"
        in="blur"
        mode="matrix"
        :values="`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${f.contrast[0]} ${f.contrast[1]}`"
      />
      <feComposite v-if="f.crisp" in="SourceGraphic" />
    </filter>
  </svg>
  <div
    :ref="holdStyle"
    :data-ui-theme="scoped ? ownScope : undefined"
    :data-ui-motion-style="motionStyle || motion === false || defaults.spring ? '' : undefined"
    :style="unthemed ? 'display: contents; visibility: hidden' : 'display: contents'"
    v-bind="$attrs"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import {
  computed,
  inject,
  onServerPrefetch,
  provide,
  shallowRef,
  toValue,
  useId,
  watch,
  watchEffect,
} from 'vue'
import { ssrDocument } from '../../ssr'

// Its class and attributes go on the wrapper around your content.
defineOptions({ inheritAttrs: false })
import { messagesKey, resolveMessagesFromI18n } from '../../messages'
import type { I18nInstance, PartialUiMessages } from '../../messages'
import { classMergerKey } from '../../classes'
import type { ClassMerger } from '../../classes'
import { generateThemeCss, needsExtras, themeKey, themeScopeKey } from '../../theme'
import { unsafeCss } from '../../cssSafety'
import { hintDefineTheme, loadedThemeExtras, loadThemeExtras } from '../../themeExtrasLazy'
import type { UiTheme } from '../../theme'
import { defaultsKey, validLocale } from '../../config'
import type { UiDefaults } from '../../config'
import type { LoaderSource } from '../../composables/loaderType'
import type { IndicatorMode } from '../../composables/useTabIndicator'
import { smoothSprings } from '../../motion/smooth'
import { springOf } from '../../motion/springEasing'
import { springTokens } from '../../motion/springTokens'
import type { MotionOptions } from '../../motion/springEasing'
import {
  isMotionStyle,
  motionSettingsKey,
  motionStyleKey,
  useMotionStyle,
} from '../../motion/context'
import { holdMotionStyle } from '../../motion/styleHolder'
import { useRootScope } from '../../composables/ownerScope'
import { holdColorFades, holdColorFadesOnSystemSwitch } from '../../composables/colorFades'
import { watchRendered } from '../../composables/watchRendered'
import type { MotionStyle } from '../../motion/types'
import type { HapticOptions } from '../../composables/useHaptic'
import { loadHaptics } from '../../composables/componentHaptic'

const props = withDefaults(
  defineProps<
    {
      /**
       * I18n instance (e.g. `useI18n()` return value). Missing keys fall back to English defaults, and
       * its current `locale` formats dates and numbers.
       */
      i18n?: I18nInstance
      /** Static message overrides, applied on top of `i18n` resolution. */
      messages?: PartialUiMessages
      /** BCP-47 locale for dates, numbers and the week start inside, e.g. `'de-DE'`. Wins over
       * `i18n`'s locale. Set it when you render on a server, or they follow the server's language. */
      locale?: string
      /** Class merger function (e.g. `twMerge` from tailwind-merge), applied to every `ui.*` part class. */
      classMerge?: ClassMerger
      /** Auto-derives colors and applies radius and component font size. Injects a scoped `<style>` tag. */
      theme?: UiTheme
      /** Writes the theme on `:root` instead of around the content, so `html`, `body` and anything
       * outside it read the same tokens, in light and dark. For the one provider at the app's root. @default false */
      global?: boolean
      /** Shows everything inside in one scheme, whatever the page's: the library's colours, the
       * theme's `dark` values and its parts' dark styles, panels that open from inside included.
       * Wins over the theme's own `colorScheme`; `'system'` or unset follows that, else the page.
       * Switch it with `useColorScheme({ local: true })`: `:color-scheme="mode"`. */
      colorScheme?: 'light' | 'dark' | 'system'
      /** Default size for buttons, form controls and tables inside. A component's own `size` wins. */
      size?: 'sm' | 'md' | 'lg'
      /** Motion for everything inside. `false` makes every component change instantly, e.g. for
       * screenshot tests: panels still open and close and toasts still leave. `{ spring }` puts
       * drawers, sheets, toasts, sliding indicators and AnimatedNumber on one spring (below 1,
       * damping overshoots); crossfades such as AnimatedText keep their own timing. `{ valueSwap:
       * false }` shows a picked value in Select, Combobox, TreeSelect, CascadeSelect and DatePicker
       * without its crossfade. A full style
       * (`{ version: 1, … }`) sets how every role and component moves, defined once. A component's own `motion` wins. */
      motion?: boolean | MotionOptions | MotionStyle
      /** Animation for every loader inside: Loader, Button's loading state, list loading rows,
       * loading toasts and PullToRefresh. A built-in name, or your own component (or render
       * function), drawn in the same 1em box. A component's own `type` or `loaderType` wins.
       * @default 'ring' */
      loaderType?: LoaderSource
      /** How every sliding indicator inside moves: the hover highlight in lists and menus, and the
       * selection in Tabs, SelectButton, Pagination and MenuList. `'glide'`, `'instant'`, or a spring
       * such as `{ damping: 0.55, response: 0.3 }` (below 1, damping overshoots). `motion: false`
       * still makes them instant. @default 'glide' */
      indicator?: IndicatorMode
      /** Haptics on phones that offer them. `true`, or `{ intensity }` to scale them, turns on
       * vael-ui's own: a Switch flipping, a swiped row snapping, a Sortable row landing, a pull
       * passing the refresh point, a held Button completing. `false` silences every `useHaptic`
       * call inside too, yours included. @default undefined (yours play, vael-ui's stay silent) */
      haptics?: boolean | HapticOptions
    } & /* @vue-ignore */ ElementAttrs<'size'>
  >(),
  { motion: undefined, haptics: undefined },
)

defineSlots<{
  /** App content that receives these settings. */
  default(): unknown
}>()

// Each component looks its strings up in these: yours, then i18n's, then its English default.
provide(
  messagesKey,
  computed(() => ({ messages: props.messages, i18n: props.i18n })),
)
// Development only: one warning per locale that translates some uiKit keys but not all.
if (process.env.NODE_ENV !== 'production')
  watchEffect(() => props.i18n && resolveMessagesFromI18n(props.i18n))
provide(classMergerKey, (classes: string) =>
  props.classMerge ? props.classMerge(classes) : classes,
)

const spring = computed(() =>
  springOf(typeof props.motion === 'object' ? props.motion.spring : undefined),
)

// A full style reaches every component inside; nested providers inherit their parent's.
const parentStyle = useMotionStyle()
const motionStyle = computed<MotionStyle | undefined>(() =>
  isMotionStyle(props.motion)
    ? { ...props.motion, spring: spring.value }
    : props.motion === false
      ? undefined
      : parentStyle?.value,
)
provide(motionStyleKey, motionStyle)
// Your scoped class on the wrapper, which is one of several roots.
const wrapper = shallowRef<Element | null>(null)
useRootScope(() => wrapper.value)
// v-animate on its own finds the style (its presets) and `motion: false` through this element. A
// function ref is set before the directives inside run their mounted hooks; onMounted comes after.
const holdStyle = (el: unknown) => {
  wrapper.value = el instanceof Element ? el : null
  if (el instanceof Element)
    holdMotionStyle(el, {
      style: () => motionStyle.value,
      off: () => defaults.value.motion === false,
      spring: () => springOf(motionStyle.value?.spring ?? defaults.value.spring),
    })
}
// Filters are data, rendered as SVG by the template: numbers only, ids limited to a safe alphabet.
const filters = computed(() =>
  Object.entries((isMotionStyle(props.motion) && props.motion.filters) || {}).map(([name, f]) => ({
    id: name.replace(/[^\w-]/g, ''),
    blur: Number(f.blur ?? 0),
    contrast: f.contrast?.map(Number) as [number, number] | undefined,
    crisp: f.crisp === true,
  })),
)

// A nested provider inherits its parent's defaults and overrides only what it sets.
const parentDefaults = inject(defaultsKey, undefined)
const defaults = computed<UiDefaults>(() => {
  const own: UiDefaults = {}
  if (props.size) own.size = props.size
  if (props.motion !== undefined) own.motion = props.motion !== false
  if (props.loaderType) own.loaderType = props.loaderType
  if (spring.value) {
    own.spring = spring.value
    own.indicator = spring.value
  }
  if (props.indicator) own.indicator = props.indicator
  if (props.haptics !== undefined) own.haptics = props.haptics
  // `{ valueSwap: false }` alone (no style) reaches the fields inside too.
  if (typeof props.motion === 'object' && typeof props.motion.valueSwap === 'boolean')
    own.valueSwap = props.motion.valueSwap
  const locale = validLocale(props.locale ?? toValue(props.i18n?.locale))
  if (locale) own.locale = locale
  return { ...parentDefaults?.value, ...own }
})
provide(defaultsKey, defaults)
// Haptics turned on here: the player loads now, so a component's first tick isn't late.
watch(
  () => props.haptics,
  (haptics) => haptics && typeof window !== 'undefined' && void loadHaptics(),
  { immediate: true },
)
// Motion reads its own key, so it depends on nothing outside motion/.
provide(motionSettingsKey, defaults)

// The <style> renders in place, not teleported to <head>: a head teleport can't hydrate
// cleanly and in production overwrote the app's own head tags. A <style> in <body> still
// applies document-wide, so overlays teleported to body (which carry this scope) match too.
// The `:is` sidesteps the compiler's "no <style> in templates" error. The wrapper is always
// rendered, since swapping it in when a theme is first set would remount the whole subtree.
const scopeId = useId()
// One word of a list: an overlay teleported out carries every provider's scope around it.
const scopeSelector = `[data-ui-theme~='${scopeId}']`
// Where the rules go: around the content, or the whole page with `global`.
const ruleScope = () => (props.global ? ':root' : scopeSelector)
// Motion off zeroes the duration tokens. Teleported overlays carry this scope too.
const DURATION_TOKENS = [
  'drawer',
  'press',
  'press-release',
  'enter',
  'exit',
  'tooltip',
  'tooltip-exit',
  'toast',
  'toast-exit',
  'indicator',
  'indicator-wide',
  'number',
  'text',
  'drawer-exit',
  'stagger',
  'spring',
]
// The spring's tokens land after the theme and before motion-off, which zeroes durations last.
// Safari: the drawers and toasts on it, too.
watchEffect(() => spring.value && void smoothSprings()?.catch(() => {}))
const springCss = computed(() => {
  if (!spring.value) return ''
  const tokens = Object.entries(springTokens(spring.value))
  return `${ruleScope()} { ${tokens.map(([name, value]) => `${name}: ${value};`).join(' ')} }`
})
// Colours, dark mode and component parts are their own chunk, fetched when a theme first asks.
const needsParts = computed(() => needsExtras(props.theme))
const parts = shallowRef(loadedThemeExtras())
const loadParts = () => loadThemeExtras().then((module) => (parts.value = module))
watchEffect(() => {
  if (needsParts.value && !parts.value) void loadParts()
})
// On the server it is waited for, so the first paint already has it.
onServerPrefetch(async () => {
  if (needsParts.value) await loadParts()
})
// A token value that could end its rule, start another or load something is left out.
const clean = <R extends object>(record: R) =>
  Object.fromEntries(Object.entries(record).filter(([, v]) => !unsafeCss(v))) as R
const safeTheme = computed(() => {
  const theme = props.theme
  if (!theme) return theme
  const dark = theme.dark && clean(theme.dark)
  if (dark?.vars) dark.vars = clean(dark.vars)
  return {
    ...clean(theme),
    ...(theme.vars && { vars: clean(theme.vars) }),
    ...(dark && { dark }),
  } as typeof theme
})
const themeCss = computed(() => {
  const theme = [
    safeTheme.value ? generateThemeCss(safeTheme.value, ruleScope()) : '',
    safeTheme.value && parts.value ? parts.value.extrasCss(safeTheme.value, ruleScope()) : '',
    springCss.value,
  ]
    .filter(Boolean)
    .join('\n')
  if (defaults.value.motion !== false) return theme
  const zero = DURATION_TOKENS.map((name) => `--ui-duration-${name}: 0s;`).join(' ')
  // A server first paint with a timing of its own stays still too.
  const scope = ruleScope()
  const still = `${scope} [data-ui-appear], [data-ui-appear]${scope} { animation: none !important; }`
  return `${theme}\n${scope} { ${zero} }\n${still}`
})
// A theme with only a part hook writes no CSS, and still needs its scope to find the elements.
// Yours, else the theme's own (one drawn for one scheme), else the page's.
const ONE_SCHEME = ['light', 'dark'] as const
const pick = (value: unknown) =>
  ONE_SCHEME.find((scheme) => scheme === value) as 'light' | 'dark' | undefined
const scheme = computed(() => pick(props.colorScheme) ?? pick(props.theme?.colorScheme))
const scoped = computed(() => !!themeCss.value || needsParts.value || !!scheme.value)
// The scheme rides in the scope as one word, so panels teleported out carry it too.
const ownScope = computed(() => (scheme.value ? `${scopeId} ${scheme.value}` : scopeId))
// A part's `use` runs on its element for as long as the theme holds.
watchEffect(
  (onCleanup) => {
    if (props.theme && parts.value)
      onCleanup(parts.value.watchParts(props.theme as Record<string, unknown>, ruleScope()))
  },
  { flush: 'post' },
)
// Hydrating before the chunk has loaded: the server's text stays, so the first paint keeps its parts.
const serverCss = shallowRef(
  needsParts.value && !parts.value
    ? ssrDocument()?.querySelector(`style[data-ui-style="${CSS.escape(scopeId)}"]`)?.textContent
    : undefined,
)
watch(
  () => props.theme,
  () => (serverCss.value = undefined),
)
// The theme needs its extras and they're still on the way, with no server CSS standing in.
const waiting = computed(() => needsParts.value && !parts.value && !serverCss.value)
// `<` is the only character that can end a <style> early, and a theme value can be user input.
// While waiting, the last whole theme stays, so a switch shows the old theme, not a partial one.
const safeThemeCss = computed((previous?: string) =>
  serverCss.value && !parts.value
    ? serverCss.value
    : waiting.value
      ? (previous ?? '')
      : themeCss.value.replace(/</g, '\\3c '),
)
// With nothing whole to show yet, the content waits rather than paint the default look first.
const unthemed = computed(() => waiting.value && !safeThemeCss.value)
// Development only: a client render that waits for the extras is told how not to, once.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined')
  watchEffect(() => waiting.value && hintDefineTheme())
// The theme on screen: while a new one waits for its extras, children keep the last whole one,
// and they hear of the new one (a chart measuring the brand) once its CSS is written.
provide(
  themeKey,
  computed<UiTheme | undefined>((previous) => (waiting.value ? previous : props.theme)),
)
// A new theme or scheme lands at once: controls take its colours with the page, without fading.
watchRendered(
  () => `${scoped.value ? ownScope.value : ''}|${safeThemeCss.value}`,
  () => holdColorFades(wrapper.value),
)
holdColorFadesOnSystemSwitch()
// Inherit scope from parent if no active theme.
const inheritedScope = inject(themeScopeKey, undefined)
// Outermost first, so a nested provider's rules (its <style> is later) win over its parent's.
provide(
  themeScopeKey,
  computed(() =>
    scoped.value
      ? inheritedScope?.value
        ? // A scheme of its own replaces the parent's.
          `${scheme.value ? inheritedScope.value.replace(/ (light|dark)\b/g, '') : inheritedScope.value} ${ownScope.value}`
        : ownScope.value
      : inheritedScope?.value,
  ),
)
</script>
