<template>
  <span ref="root" :class="rootPart.class" :style="rootPart.style" v-bind="attrs">
    <span class="ui-avatar-frame">
      <span
        :class="uiParts.fallback.class"
        :style="[{ display: showImage ? 'none' : undefined }, uiParts.fallback.style]"
      >
        <slot>{{ initials }}</slot>
      </span>
      <img
        v-if="src"
        ref="imgEl"
        :src="src"
        :alt="alt ?? name ?? ''"
        :aria-hidden="showImage ? undefined : 'true'"
        :class="uiParts.image.class"
        :style="[{ opacity: showImage ? 1 : 0 }, uiParts.image.style]"
        @load="onLoad"
        @error="onError"
      />
    </span>
    <span
      v-if="$slots.badge"
      :class="uiParts.badge.class"
      :style="uiParts.badge.style"
      :data-placement="badgePlacement"
    >
      <slot name="badge" />
    </span>
  </span>
</template>

<!-- Two-layer crossfade (fallback + img overlay); frame wrapper (overflow hidden) separate from root for badge edge overlap. The fallback is display:none once showImage is true, not just covered by the img's own opacity - an img with transparent regions (a PNG logo) would otherwise composite against the fallback still sitting fully visible underneath it, permanently bleeding its background color/initials through every transparent pixel, not just during the load flash. -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './Avatar.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, onMounted, shallowRef, useAttrs, useTemplateRef } from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { AvatarMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = withDefaults(
  defineProps<
    {
      /** Image URL. Falls back to the default slot or initials until it loads, or if it fails. */
      src?: string
      /** Image alt text; defaults to `name`. */
      alt?: string
      /** Person's name, used for the fallback initials and as the default `alt`. */
      name?: string
      /** Avatar size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** Round or rounded-square frame. @default 'circle' */
      shape?: 'circle' | 'square'
      /** Which corner the `#badge` slot sits on. @default 'bottom-end' */
      badgePlacement?: 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end'
      /** How it moves: its parts' appearance, like the image fading in over the fallback (`{ initial: { image: { opacity: 0 } } }`). `false` turns its own animation off. */
      motion?: AvatarMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        image: UiPartValue
        fallback: UiPartValue
        badge: UiPartValue
      }>
    } & /* @vue-ignore */ ElementAttrs<'alt' | 'name' | 'onError' | 'onLoad' | 'size' | 'src'>
  >(),
  {
    size: 'md',
    shape: 'circle',
    badgePlacement: 'bottom-end',
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)

const emit = defineEmits<{
  /** Fires when the image loads. */
  load: [event: Event]
  /** Fires when the image fails to load. */
  error: [event: Event]
}>()

defineSlots<{
  /** Fallback content shown while there's no loaded image; defaults to the initials of `name`. */
  default(): unknown
  /** Overlay on the avatar's edge, e.g. a `Badge`; position it with `badgePlacement`. */
  badge(): unknown
}>()

const initials = computed(() => {
  if (!props.name) return ''
  const parts = props.name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]!.charAt(0).toUpperCase()
  return (parts[0]!.charAt(0) + parts[parts.length - 1]!.charAt(0)).toUpperCase()
})

// The last image's outcome, by its src: a new src shows the fallback until it loads, no watcher.
const result = shallowRef<{ src: string; ok: boolean } | null>(null)
const showImage = computed(() => !!props.src && result.value?.src === props.src && result.value.ok)

function onLoad(event: Event) {
  result.value = { src: (event.target as HTMLImageElement).getAttribute('src') ?? '', ok: true }
  emit('load', event)
}
function onError(event: Event) {
  result.value = { src: (event.target as HTMLImageElement).getAttribute('src') ?? '', ok: false }
  emit('error', event)
}

const imgEl = useTemplateRef<HTMLImageElement>('imgEl')
// Cached images fire load synchronously; check .complete + naturalWidth on mount
onMounted(() => {
  const img = imgEl.value
  if (img?.complete && img.naturalWidth > 0)
    result.value = { src: img.getAttribute('src')!, ok: true }
})

const root = useTemplateRef<HTMLElement>('root')
const motionParts = useStateMotion({
  key: 'avatar',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-avatar',
    image: '.ui-avatar-image',
    fallback: '.ui-avatar-fallback',
    badge: '.ui-avatar-badge',
  },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.avatar,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-avatar',
    `ui-avatar--${props.size}`,
    `ui-avatar--${props.shape}`,
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    image: resolveUiPart(cx, ui?.image, 'ui-avatar-image'),
    fallback: resolveUiPart(cx, ui?.fallback, 'ui-avatar-fallback'),
    badge: resolveUiPart(cx, ui?.badge, 'ui-avatar-badge'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Image element (null without `src`). */
  imgEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return motionParts()
  },
})
</script>
