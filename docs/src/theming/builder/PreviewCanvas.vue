<template>
  <div class="canvas" :data-inspecting="inspecting ? '' : undefined">
    <ConfigProvider :theme="theme as UiTheme" :color-scheme="scheme">
      <div ref="stage" class="stage" :data-view="view">
        <StudioApp v-if="view === 'app'" fill />
        <ThemeSpecimens
          v-else-if="view === 'components'"
          :key="category"
          :category="category"
          :editable="editable"
          @pick="pickByName"
        />
        <div v-else-if="specimen" class="focus">
          <component :is="specimen" :key="target?.component" />
        </div>
        <p v-else class="empty">{{ t('theming.builder.preview.none') }}</p>
      </div>
    </ConfigProvider>

    <Teleport to="body">
      <div class="marks" aria-hidden="true">
        <div v-if="hovered" class="mark mark--hover" :style="boxStyle(hovered.rect)">
          <span class="mark-label">{{ hovered.component }} › {{ hovered.part }}</span>
        </div>
        <div
          v-for="(rect, at) in flashes"
          :key="`${flashId}-${at}`"
          class="mark mark--flash"
          :style="boxStyle(rect)"
        />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { ConfigProvider } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import { specimenOf } from '../../anatomyOf'
import ThemeSpecimens from '../ThemeSpecimens.vue'
import StudioApp from '../gallery/StudioApp.vue'
import { componentInfo, pickAt, selectorOf } from './components'
import type { PreviewView } from './frame'
import type { Scheme, Target, ThemeJson } from './types'

// The theme, live, in the preview's own window: an app, every component of a group, or one.
const props = defineProps<{
  theme: ThemeJson
  scheme: Scheme
  view: PreviewView
  category: string
  target: Target | null
}>()
const inspecting = defineModel<boolean>('inspecting', { default: false })
const emit = defineEmits<{
  picked: [target: Target]
  reveal: [box: { top: number; bottom: number }]
}>()

const { t } = useI18n()

const pascal = (name: string) => name[0]!.toUpperCase() + name.slice(1)
// A sub-component's specimen is its parent's: accordionItem shows in Accordion.
const specimen = computed<Component | undefined>(() => {
  const name = props.target?.component
  if (!name) return undefined
  return specimenOf(pascal(name)) ?? specimenOf(pascal(name.replace(/[A-Z][a-z]+$/, '')))
})

const stage = useTemplateRef<HTMLElement>('stage')

// A cell's name opens that component in the inspector, on its first part.
const keyOf = (name: string) => name[0]!.toLowerCase() + name.slice(1)
const editable = (name: string) => !!componentInfo(keyOf(name))
function pickByName(name: string) {
  const info = componentInfo(keyOf(name))
  if (!info) return
  const part = info.parts[0] ?? 'root'
  emit('picked', { component: info.name, part, scope: '', state: '', pseudo: '' })
}

// The preview's own elements, its panels teleported out included: they carry its provider's scope.
function inPreview(el: Element): boolean {
  if (stage.value?.contains(el)) return true
  const scope = stage.value
    ?.closest('[data-ui-theme]')
    ?.getAttribute('data-ui-theme')
    ?.split(' ')[0]
  return !!scope && !!el.closest(`[data-ui-theme~='${scope}']`)
}

interface Box {
  top: number
  left: number
  width: number
  height: number
}
const boxOf = (el: Element): Box => {
  const rect = el.getBoundingClientRect()
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
}
const boxStyle = (box: Box) => ({
  transform: `translate(${box.left}px, ${box.top}px)`,
  width: `${box.width}px`,
  height: `${box.height}px`,
})

// Inspect: point at anything in the preview to see its part, click to edit it.
const hovered = shallowRef<{ component: string; part: string; rect: Box } | undefined>()
// A click takes the whole component; with ⌘, Ctrl or Alt held, the exact part under the pointer.
const deep = (event: Event) =>
  (event as MouseEvent).metaKey || (event as MouseEvent).ctrlKey || (event as MouseEvent).altKey
function onMove(event: Event) {
  const found = pickAt(event.target as Element, inPreview, deep(event))
  hovered.value = found && { component: found.component, part: found.part, rect: boxOf(found.el) }
}
function onPick(event: Event) {
  const found = pickAt(event.target as Element, inPreview, deep(event))
  if (!found) return
  event.preventDefault()
  event.stopPropagation()
  if (event.type !== 'click') return
  emit('picked', { component: found.component, part: found.part, scope: '', state: '', pseudo: '' })
  inspecting.value = false
}
// The box would be left behind by a scroll; the next move draws it again.
const unhover = () => (hovered.value = undefined)
watch(inspecting, (on) => {
  const method = on ? 'addEventListener' : 'removeEventListener'
  document[method]('pointermove', onMove, true)
  // Pressing a part must not open, focus or drag it.
  for (const type of ['pointerdown', 'mousedown', 'click'] as const)
    document[method](type, onPick, true)
  window[method]('scroll', unhover, true)
  if (!on) hovered.value = undefined
})
onUnmounted(() => (inspecting.value = false))

// The part just chosen lights up wherever it is drawn, then fades.
const flashes = shallowRef<Box[]>([])
const flashId = shallowRef(0)
let fading: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.target && `${props.target.component}.${props.target.part}`,
  async (key) => {
    clearTimeout(fading)
    flashes.value = []
    if (!key) return
    await nextTick()
    // A switch of view loads its specimen first.
    requestAnimationFrame(() => {
      const [component, part] = key.split('.') as [string, string]
      const selector = selectorOf(component, part)
      if (!selector) return
      const found = [...document.querySelectorAll(selector)].filter(inPreview)
      const first = found[0]?.getBoundingClientRect()
      if (first) emit('reveal', { top: first.top, bottom: first.bottom })
      flashes.value = found
        .slice(0, 24)
        .map(boxOf)
        .filter((box) => box.width && box.height)
      flashId.value++
      fading = setTimeout(() => (flashes.value = []), 1200)
    })
  },
)
</script>

<style scoped>
.canvas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
/* The window is the canvas: the theme's page fills it. */
.stage {
  position: relative;
  min-block-size: 100dvh;
  display: flow-root;
  overflow: clip;
  background: var(--ui-background, var(--ui-surface));
  color: var(--ui-text);
}
.canvas[data-inspecting] .stage,
.canvas[data-inspecting] .stage :deep(*) {
  cursor: crosshair;
}
.focus {
  display: grid;
  place-items: center;
  min-block-size: 100dvh;
  padding: 3rem 2rem;
}
.empty {
  display: grid;
  place-items: center;
  min-block-size: 100dvh;
  margin: 0;
  padding: 2rem;
  color: var(--ui-text-muted);
  text-align: center;
  text-wrap: pretty;
}
</style>

<style>
/* Unscoped: the marks are teleported to the body, over the preview. */
.marks {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
}
.mark {
  position: absolute;
  inset: 0 auto auto 0;
  border-radius: 4px;
  outline: 1.5px solid #ff2d95;
  outline-offset: 1px;
}
.mark--hover {
  background: rgb(255 45 149 / 0.08);
}
.mark-label {
  position: absolute;
  inset-block-end: calc(100% + 4px);
  inset-inline-start: -1.5px;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  background: #ff2d95;
  color: #fff;
  font:
    500 0.6875rem/1.4 'Geist Mono Variable',
    ui-monospace,
    monospace;
  white-space: nowrap;
}
/* Shows where the part is, then gets out of the way. */
.mark--flash {
  animation: builder-flash 1.2s var(--ui-ease-out, ease-out) forwards;
}
@keyframes builder-flash {
  0%,
  40% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mark--flash {
    animation: none;
  }
}
</style>
