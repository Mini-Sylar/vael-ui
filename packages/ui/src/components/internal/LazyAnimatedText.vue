<template>
  <component :is="loaded" v-if="loaded" :value="shown" :motion="motion" />
  <span v-else class="ui-animated-text" :data-motion="motion === false ? 'off' : undefined"
    ><span class="ui-animated-text-value">{{ shown }}</span></span
  >
</template>

<script lang="ts">
import { computed, getCurrentScope, markRaw, shallowRef, watchPostEffect } from 'vue'
import type { Component, ComputedRef, ShallowRef } from 'vue'
import { watchRendered } from '../../composables/watchRendered'

// One request for the whole page, however many fields use it; once it's in, later mounts use it at
// once, so text that mounts and changes in the same moment (a Combobox pick) still crossfades.
let request: Promise<Component> | undefined
let ready: Component | undefined
const load = () =>
  (request ??= import('../AnimatedText/AnimatedText.vue').then(
    (mod) => (ready = markRaw(mod.default)),
  ))
/** @internal Fetches AnimatedText ahead, for text that will first show and change at once. */
export const loadAnimatedText = load

/**
 * @internal Plain text until it first changes, then AnimatedText: the template renders `shown` in
 * the same markup while `loaded` is null, and `<component :is="loaded" :value="shown">` after. A
 * field that never changes never mounts it. The template must read `shown`.
 */
export function useLazyAnimatedText(
  text: () => string,
  motion: () => boolean | undefined,
): { shown: ComputedRef<string>; loaded: ShallowRef<Component | null> } {
  // The old text, kept for the one flush in which AnimatedText mounts on it.
  const held = shallowRef<string>()
  const loaded: ShallowRef<Component | null> = shallowRef(null)
  const shown = computed(() => held.value ?? text())
  // Fetched once for the page, so a later change can crossfade. The first field asks.
  if (!request && typeof window !== 'undefined' && motion() !== false) void load()
  const scope = getCurrentScope()
  watchRendered(text, (_next, was) => {
    if (loaded.value || !ready || motion() === false) return
    loaded.value = ready
    held.value = was
    // Runs once, after it has rendered: AnimatedText then crossfades to the new text.
    scope?.run(() => watchPostEffect(() => (held.value = undefined)))
  })
  return { shown, loaded }
}
</script>

<!-- AnimatedText, split out of the bundle: plain text with the same markup until the value first
     changes, so a field that never changes never mounts it. -->
<script setup lang="ts">
import '../AnimatedText/AnimatedText.css'

// Unset, not false: AnimatedText then follows the nearest ConfigProvider.
const props = withDefaults(defineProps<{ value: string; motion?: boolean }>(), {
  motion: undefined,
})

const { shown, loaded } = useLazyAnimatedText(
  () => props.value,
  () => props.motion,
)
</script>
