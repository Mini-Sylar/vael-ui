<template>
  <!-- A read-only vael-ui Input, so its radius, border and size follow the ConfigProvider like
       every other field in the header. Pressing anywhere on it, the icon and the shortcut hint
       too, opens the palette. -->
  <span class="site-search-hit" @click="siteSearchOpen = true">
    <Input
      readonly
      class="site-search-trigger"
      :placeholder="t('nav.search')"
      aria-haspopup="dialog"
      v-bind="$attrs"
      @keydown="onTriggerKeydown"
    >
      <template #start>
        <PhMagnifyingGlass :size="16" aria-hidden="true" />
      </template>
      <template #end>
        <Kbd>{{ shortcutLabel }}</Kbd>
      </template>
    </Input>
  </span>
  <SiteSearchPalette v-if="paletteWanted" />
</template>

<script setup lang="ts">
import { defineAsyncComponent, onMounted, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useEventListener } from '@vueuse/core'
import { PhMagnifyingGlass } from '@phosphor-icons/vue'
import { Input, Kbd } from 'vael-ui'
import { loadWords } from '../i18n'
import { siteSearchOpen } from '../siteSearch'
import { valueFor } from '../docsNav'
import { remember } from '../search/recent'

// The palette and its search index load the first time search opens, so the header paints
// without them; an idle prefetch keeps that first open instant.
const loadPalette = () =>
  Promise.all([import('./SiteSearchPalette.vue'), loadWords()]).then(([palette]) => palette)
const SiteSearchPalette = defineAsyncComponent(loadPalette)

// Two roots (the button and the palette): the header's class belongs on the button.
defineOptions({ inheritAttrs: false })

const { t } = useI18n()
const route = useRoute()

const paletteWanted = shallowRef(false)
watch(siteSearchOpen, (open) => {
  if (open) paletteWanted.value = true
})

// Once loaded, the palette's own shortcut toggles it; until then this opens it.
useEventListener(
  () => (typeof window === 'undefined' ? undefined : window),
  'keydown',
  (event: KeyboardEvent) => {
    if (event.isComposing) return
    const mod = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
    if (mod && !paletteWanted.value) {
      event.preventDefault()
      siteSearchOpen.value = true
      return
    }
    // "/" opens the search from anywhere you're not typing, as on most docs sites.
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
    if (siteSearchOpen.value) return
    const target = event.target as HTMLElement | null
    if (
      target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
    ) {
      return
    }
    event.preventDefault()
    siteSearchOpen.value = true
  },
)

// Pages you open count as recent, wherever you opened them from.
watch(
  () => valueFor(route),
  (value) => {
    if (value && typeof window !== 'undefined') remember(value)
  },
  { immediate: true },
)

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowDown') return
  event.preventDefault()
  siteSearchOpen.value = true
}

// The badge names the key this keyboard has; ⌘ until mounted so the server render matches a Mac.
const shortcutLabel = shallowRef('⌘K')
onMounted(() => {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform
  if (!/mac|iphone|ipad/i.test(platform)) shortcutLabel.value = 'Ctrl K'
  // `?q=` opens the palette on that search (the palette reads and clears it).
  const q = route.query.q
  if (typeof q === 'string' && q.trim()) siteSearchOpen.value = true
  else if ('requestIdleCallback' in window) requestIdleCallback(() => void loadPalette())
  else setTimeout(() => void loadPalette(), 2000)
})
</script>

<style scoped>
/* Reads as a field, acts as a button: no text caret, a pointer instead. */
.site-search-hit {
  display: contents;
}

.site-search-trigger,
.site-search-trigger :deep(input) {
  cursor: pointer;
  caret-color: transparent;
}

.site-search-trigger :deep(input) {
  text-overflow: ellipsis;
}
</style>
