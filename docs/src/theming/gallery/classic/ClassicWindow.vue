<template>
  <Dialog
    ref="dialog"
    v-model:open="open"
    v-model:maximized="maximized"
    :container="desktop() ?? null"
    :modal="false"
    :show-close="false"
    :close-on-esc="false"
    :close-on-outside-click="false"
    :aria-labelledby="titleId"
    :motion="motion"
    :style="frame"
    :ui="{ header: ['win-header', active ? '' : 'inactive'].join(' '), body: 'win-body' }"
    @pointerdown.capture="emit('raise')"
    @focusin="emit('raise')"
    @after-leave="closing && emit('closed')"
  >
    <template #header>
      <div class="bar">
        <component :is="icon" class="bar-icon" aria-hidden="true" />
        <h2 :id="titleId" class="bar-title">{{ title }}</h2>
        <Button size="sm" class="cap" aria-label="Minimize" @click="hide(true)">
          <PhMinus weight="bold" />
        </Button>
        <Button
          size="sm"
          class="cap"
          :aria-label="maximized ? 'Restore' : 'Maximize'"
          @click="maximized = !maximized"
        >
          <PhCopySimple v-if="maximized" weight="bold" />
          <PhSquare v-else weight="bold" />
        </Button>
        <Button size="sm" class="cap close" aria-label="Close" @click="hide(false)">
          <PhX weight="bold" />
        </Button>
      </div>
    </template>
    <slot />
    <template v-if="!maximized && resizable">
      <span
        v-for="handle in HANDLES"
        :key="handle"
        :class="['edge', `edge-${handle}`]"
        v-bind="
          handle === 'se'
            ? { role: 'button', tabindex: 0, 'aria-label': 'Resize window' }
            : { 'aria-hidden': true }
        "
        @pointerdown="resize.onHandlePointerdown($event, handle)"
        @keydown="resize.onHandleKeydown($event, handle)"
      />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, useId, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { Button, Dialog, useDrag, useResizable } from 'vael-ui'
import type { DialogMotion } from 'vael-ui'
import { genie } from './genie'
import { PhCopySimple, PhMinus, PhSquare, PhX } from '@phosphor-icons/vue'

const props = withDefaults(
  defineProps<{
    title: string
    icon: Component
    /** The desktop the window lives and moves in. */
    desktop: () => HTMLElement | undefined
    /** Its taskbar button: a minimized window goes into it and comes back out of it. */
    task: () => HTMLElement | undefined
    active?: boolean
    resizable?: boolean
    at?: { x: number; y: number; width: number; height: number }
    /** How minimizing looks: shrinking into the button, or macOS's genie pouring into it. */
    minimize?: 'morph' | 'genie'
  }>(),
  {
    active: false,
    resizable: true,
    at: () => ({ x: 40, y: 30, width: 420, height: 280 }),
    minimize: 'morph',
  },
)
const emit = defineEmits<{ closed: []; raise: [] }>()
const open = defineModel<boolean>('open', { default: true })

const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
const titleId = useId()
const dialog = useTemplateRef('dialog')
const panel = computed(() => dialog.value?.panelEl ?? null)
const maximized = shallowRef(false)
const x = shallowRef(props.at.x)
const y = shallowRef(props.at.y)
const width = shallowRef(props.at.width)
const height = shallowRef(props.at.height)

// Minimized, it shrinks into its taskbar button and grows back out of it.
const docked = shallowRef(false)
let closing = false
const motion = computed<DialogMotion>(() =>
  !docked.value
    ? { resize: false }
    : props.minimize === 'genie'
      ? genie(props.task)
      : { morph: { from: props.task, hide: false }, resize: false },
)
const frame = computed(() => ({
  position: 'absolute' as const,
  margin: 0,
  maxBlockSize: 'none',
  maxInlineSize: 'none',
  insetInlineStart: maximized.value ? '0' : `${x.value}px`,
  insetBlockStart: maximized.value ? '0' : `${y.value}px`,
  inlineSize: maximized.value ? '100%' : `${width.value}px`,
  blockSize: maximized.value ? '100%' : `${height.value}px`,
}))

const room = () => props.desktop()?.getBoundingClientRect() ?? { width: 800, height: 600 }
const within = (start: number, size: number, space: number) =>
  Math.min(Math.max(start, 0), Math.max(space - size, 0))

const resize = useResizable(
  { horizontal: width, vertical: height },
  {
    horizontal: { offset: x, flip: false, min: 220, bounds: () => [0, room().width] },
    vertical: { offset: y, flip: false, min: 120, bounds: () => [0, room().height] },
  },
)
const move = useDrag({
  el: panel,
  handle: '.win-header',
  disabled: maximized,
  // Lands where it was thrown, kept on the desktop.
  onRelease: ({ projected }) => ({
    x: within(x.value + projected.x, width.value, room().width) - x.value,
    y: within(y.value + projected.y, height.value, room().height) - y.value,
  }),
  onRest: (offset) => {
    if (!offset.x && !offset.y) return
    x.value += offset.x
    y.value += offset.y
    move.reset({ animate: false })
  },
})

async function hide(toTask: boolean) {
  docked.value = toTask
  closing = !toTask
  await nextTick()
  open.value = false
}
defineExpose({ focus: () => panel.value?.focus(), minimize: () => hide(true) })
</script>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  gap: 2px;
}
.bar-icon {
  inline-size: 16px;
  block-size: 16px;
  margin-inline-end: 4px;
}
.bar-title {
  flex: 1;
  margin: 0;
  font-size: inherit;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cap {
  inline-size: 18px;
  block-size: 16px;
  min-inline-size: 0;
  padding: 0;
  font-size: 9px;
}
.close {
  margin-inline-start: 2px;
}
.win-header {
  cursor: default;
  touch-action: none;
  user-select: none;
}
.edge {
  position: absolute;
  touch-action: none;
}
.edge-n,
.edge-s {
  inset-inline: 8px;
  block-size: 6px;
  cursor: ns-resize;
}
.edge-n {
  inset-block-start: -3px;
}
.edge-s {
  inset-block-end: -3px;
}
.edge-e,
.edge-w {
  inset-block: 8px;
  inline-size: 6px;
  cursor: ew-resize;
}
.edge-e {
  inset-inline-end: -3px;
}
.edge-w {
  inset-inline-start: -3px;
}
.edge-ne,
.edge-nw,
.edge-se,
.edge-sw {
  inline-size: 12px;
  block-size: 12px;
}
.edge-ne {
  inset-block-start: -3px;
  inset-inline-end: -3px;
  cursor: nesw-resize;
}
.edge-sw {
  inset-block-end: -3px;
  inset-inline-start: -3px;
  cursor: nesw-resize;
}
.edge-nw {
  inset-block-start: -3px;
  inset-inline-start: -3px;
  cursor: nwse-resize;
}
.edge-se {
  inset-block-end: -3px;
  inset-inline-end: -3px;
  cursor: nwse-resize;
}
</style>
