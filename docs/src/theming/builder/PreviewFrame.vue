<template>
  <div
    ref="box"
    class="frame-box"
    :data-ready="painted ? '' : undefined"
    :data-sheet="sheetHeight ? '' : undefined"
  >
    <iframe
      ref="frame"
      class="frame"
      :src="src"
      :title="t('theming.builder.preview.label')"
      :style="sheetHeight ? { blockSize: `${sheetHeight}px` } : undefined"
    />
    <Loader v-if="!painted" class="frame-loading" :label="t('theming.builder.preview.loading')" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Loader } from 'vael-ui'
import { useEditor } from './editor'
import { isMessage } from './frame'
import type { FromFrame, PreviewView, ToFrame } from './frame'

// The preview lives in its own window, so its open menus, pickers and dialogs stay inside it.
const props = defineProps<{ view: PreviewView; category: string }>()
const inspecting = defineModel<boolean>('inspecting', { default: false })
const emit = defineEmits<{
  picked: []
  key: [event: Extract<FromFrame, { type: 'builder:key' }>]
}>()

const { t } = useI18n()
const editor = useEditor()
const src = useRouter().resolve({ name: 'theming-builder-frame' }).href
const frame = useTemplateRef<HTMLIFrameElement>('frame')
const box = useTemplateRef<HTMLElement>('box')

// The component sheet: the frame grows to its height and this box scrolls it, so a panel open in
// it has its room below and never flips over its neighbours.
const height = shallowRef(0)
const sheetHeight = computed(() => (props.view === 'components' ? height.value : 0))

// A new group starts at its top. Specimens open their panels on mount and focus inside them (a date
// picker its day), which would scroll this box: while it settles, it stays put. Scrolling ends it.
let holding: ReturnType<typeof setTimeout> | undefined
const toTop = () => box.value?.scrollTo({ top: 0, behavior: 'instant' })
function release() {
  clearTimeout(holding)
  box.value?.removeEventListener('scroll', toTop)
}
function holdTop() {
  release()
  toTop()
  box.value?.addEventListener('scroll', toTop)
  holding = setTimeout(release, 1500)
}
watch(
  () => [props.view, props.category],
  () => {
    height.value = 0
    holdTop()
  },
)
// A chosen part out of sight scrolls into view.
function reveal(top: number, bottom: number) {
  const el = box.value
  if (!el || !sheetHeight.value) return
  if (top < el.scrollTop || bottom > el.scrollTop + el.clientHeight)
    el.scrollTo({ top: top - 64, behavior: 'smooth' })
}

const ready = shallowRef(false)
const painted = shallowRef(false)

function send() {
  if (!ready.value) return
  const message: ToFrame = {
    type: 'builder:state',
    // Plain data across the window edge.
    state: JSON.parse(
      JSON.stringify({
        theme: editor.theme.value,
        scheme: editor.scheme.value,
        view: props.view,
        category: props.category,
        target: editor.target.value,
        inspecting: inspecting.value,
      }),
    ),
  }
  frame.value?.contentWindow?.postMessage(message, location.origin)
}
watch(
  [
    editor.theme,
    editor.scheme,
    editor.target,
    inspecting,
    () => props.view,
    () => props.category,
    ready,
  ],
  send,
)

function onMessage(event: MessageEvent) {
  if (event.source !== frame.value?.contentWindow || !isMessage(event.data)) return
  const message = event.data as FromFrame
  if (message.type === 'builder:ready') ready.value = true
  else if (message.type === 'builder:painted') {
    painted.value = true
    holdTop()
  } else if (message.type === 'builder:height') height.value = message.height
  else if (message.type === 'builder:reveal') reveal(message.top, message.bottom)
  else if (message.type === 'builder:picked') {
    emit('picked')
    editor.target.value = message.target
  } else if (message.type === 'builder:inspecting') inspecting.value = message.on
  else if (message.type === 'builder:key') emit('key', message)
}
onMounted(() => {
  addEventListener('message', onMessage)
  for (const type of ['wheel', 'touchstart', 'keydown'] as const)
    box.value?.addEventListener(type, release, { passive: true })
})
onUnmounted(() => {
  removeEventListener('message', onMessage)
  release()
})
</script>

<style scoped>
.frame-box {
  position: relative;
  display: grid;
  min-block-size: 0;
  border-radius: 0.875rem;
  box-shadow:
    0 0 0 1px color-mix(in oklch, currentColor 10%, transparent),
    0 16px 40px -16px color-mix(in oklch, black 25%, transparent);
  overflow: clip;
  background: var(--ui-surface);
}
.frame-box[data-sheet] {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.frame {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  min-block-size: 100%;
  border: 0;
  opacity: 0;
  transition: opacity var(--ui-duration-enter, 200ms) var(--ui-ease-out, ease-out);
}
.frame-box[data-ready] .frame {
  opacity: 1;
}
.frame-loading {
  position: absolute;
  inset: 0;
  margin: auto;
}
</style>
