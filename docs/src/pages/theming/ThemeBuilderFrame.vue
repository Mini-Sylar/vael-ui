<template>
  <PreviewCanvas
    v-if="state"
    v-model:inspecting="inspecting"
    :theme="state.theme"
    :scheme="state.scheme"
    :view="state.view"
    :category="state.category"
    :target="state.target"
    @picked="picked"
    @reveal="(box) => post({ type: 'builder:reveal', ...box })"
  />
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import { useHead } from '@unhead/vue'
import PreviewCanvas from '../../theming/builder/PreviewCanvas.vue'
import { isMessage } from '../../theming/builder/frame'
import type { FrameState, FromFrame, ToFrame } from '../../theming/builder/frame'
import type { Target } from '../../theming/builder/types'

// The theme builder's preview, in a window of its own: whatever opens in it stays in it.
useHead({ meta: [{ name: 'robots', content: 'noindex' }] })

const state = shallowRef<FrameState>()
const inspecting = shallowRef(false)

const post = (message: FromFrame) => parent.postMessage(message, location.origin)

let painted = false
function onMessage(event: MessageEvent) {
  if (event.source !== parent || event.origin !== location.origin || !isMessage(event.data)) return
  const message = event.data as ToFrame
  if (message.type !== 'builder:state') return
  state.value = message.state
  // A new group or view starts at its top.
  inspecting.value = message.state.inspecting
  document.documentElement.style.colorScheme = message.state.scheme
  if (painted) return
  painted = true
  void nextTick(() => requestAnimationFrame(() => post({ type: 'builder:painted' })))
}

// The component sheet's height, as it loads and as panels settle: the builder sizes the frame to it.
let sheet: ResizeObserver | undefined
let swaps: MutationObserver | undefined
let lastHeight = 0
function measureSheet() {
  const content = document.querySelector('.stage > .specimens')
  if (!content) return
  const height = Math.ceil(content.getBoundingClientRect().height)
  if (height === lastHeight) return
  lastHeight = height
  post({ type: 'builder:height', height })
}
let observed: Element | null = null
function watchSheet() {
  const content = document.querySelector('.stage > .specimens')
  if (content === observed) return
  sheet?.disconnect()
  observed = content
  lastHeight = 0
  if (content) sheet?.observe(content)
}

function picked(target: Target) {
  if (state.value) state.value = { ...state.value, target }
  post({ type: 'builder:picked', target })
}
watch(inspecting, (on) => {
  if (state.value && on !== state.value.inspecting) post({ type: 'builder:inspecting', on })
})

// A link in the preview goes nowhere: following it would load another page into this window.
function onClick(event: MouseEvent) {
  if ((event.target as Element | null)?.closest('a[href]')) event.preventDefault()
}

// The builder's shortcuts work with the preview focused too.
function onKey(event: KeyboardEvent) {
  if ((event.target as HTMLElement | null)?.closest('input, textarea, [contenteditable="true"]'))
    return
  const { key, metaKey, ctrlKey, shiftKey, altKey } = event
  if ((metaKey || ctrlKey) && /^[zy]$/i.test(key)) event.preventDefault()
  post({ type: 'builder:key', key, metaKey, ctrlKey, shiftKey, altKey })
}

onMounted(() => {
  addEventListener('message', onMessage)
  document.addEventListener('keydown', onKey)
  document.addEventListener('click', onClick, true)
  sheet = new ResizeObserver(measureSheet)
  // A new group or view swaps the stage's content.
  swaps = new MutationObserver(watchSheet)
  const app = document.querySelector('#app') ?? document.body
  swaps.observe(app, { childList: true, subtree: true })
  post({ type: 'builder:ready' })
})
onUnmounted(() => {
  removeEventListener('message', onMessage)
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('click', onClick, true)
  sheet?.disconnect()
  swaps?.disconnect()
})
</script>

<style scoped>
:global(html:has(.canvas)),
:global(html:has(.canvas) body) {
  background: none;
}
</style>
