<template>
  <!-- Holds the card's height while it's away, so the chat doesn't jump under the Dialog. -->
  <div class="screen-slot" :style="{ minBlockSize: held ? `${held}px` : undefined }">
    <div v-if="!open" ref="card" v-animate="{ layoutId: flightId }" class="screen-card">
      <!-- Folded, nothing of the view is mounted. -->
      <Collapsible v-model:open="shown" :ui="{ trigger: 'screen-head-slot' }">
        <template #trigger="{ open: unfolded }">
          <Button variant="ghost" size="sm" :ui="{ root: 'screen-head' }">
            <template #leading>
              <PhCaretRight class="screen-caret" :data-open="unfolded" :size="14" />
            </template>
            <span class="screen-title">{{ title }}</span>
          </Button>
        </template>
        <div v-scroll-mask class="screen-scroll">
          <AgentScreen v-if="mounted" v-bind="screen" />
        </div>
      </Collapsible>
      <Button
        v-if="shown"
        class="screen-toggle"
        variant="ghost"
        size="sm"
        icon
        aria-label="Expand view"
        @click="expand"
      >
        <PhCornersOut :size="16" />
      </Button>
    </div>

    <Dialog
      v-model:open="open"
      @after-leave="refocus"
      maximized
      :show-close="false"
      :aria-label="title"
      :ui="chromeless"
    >
      <div v-if="open" v-animate="{ layoutId: flightId }" class="screen-card is-full">
        <div class="screen-scroll">
          <AgentScreen v-bind="screen" />
        </div>
        <Button
          class="screen-toggle"
          variant="secondary"
          size="sm"
          icon
          aria-label="Back to chat"
          @click="open = false"
        >
          <PhCornersIn :size="16" />
        </Button>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
// A screen in the chat. Earlier screens fold to their title and unmount, and opening one renders
// it again with fresh data. Expand animates the card into a full-screen Dialog.
import { computed, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { PhCaretRight, PhCornersIn, PhCornersOut } from '@phosphor-icons/vue'
import { Button, Collapsible, Dialog, vScrollMask } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import { AgentScreen } from 'vael-agent'
import { bookings, settings } from '../data'
import { catalog } from '../catalog'

const props = defineProps<{
  /** The render_a2ui call's arguments. In an app they stream in while the model writes them. */
  input: { components: { id: string; title?: string }[] }
  /** The conversation's latest screen starts open; the others fold. */
  latest: boolean
}>()

// The card and the full-screen view each render the screen while they're shown.
const screen = computed(() => ({ catalog, args: props.input, data: { bookings, settings } }))
const card = useTemplateRef<HTMLElement>('card')
const open = shallowRef(false)
const held = shallowRef(0)
const flightId = `screen-${useId()}`

const title = computed(
  () => props.input.components.find((c) => c.id === 'root')?.title ?? 'Assistant screen',
)

const shown = shallowRef(props.latest)
const mounted = shallowRef(false)
let unmount: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.latest,
  (latest) => void (shown.value = latest),
)
watch(
  shown,
  (now) => {
    clearTimeout(unmount)
    // Unmounts once the fold has finished.
    if (!now) return void (unmount = setTimeout(() => (mounted.value = false), 400))
    mounted.value = true
  },
  { immediate: true },
)

function expand() {
  held.value = card.value?.offsetHeight ?? 0
  open.value = true
}
// Back in the chat, the card sizes to its content again. The Dialog's opener unmounted while it
// was open, so focus moves to Expand here once the Dialog has closed.
watch(open, (now) => {
  if (!now) requestAnimationFrame(() => (held.value = 0))
})
function refocus() {
  card.value?.querySelector<HTMLElement>('.screen-toggle')?.focus({ preventScroll: true })
}

// The Dialog shows its backdrop only; the card is the visible surface.
const chromeless = {
  panel: { style: { background: 'transparent', boxShadow: 'none', border: '0' } },
}
</script>

<style scoped>
.screen-card {
  position: relative;
  max-block-size: 26rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.875rem;
  background: var(--ui-surface);
  overflow: hidden;
}
.screen-scroll {
  block-size: 100%;
  max-block-size: inherit;
  overflow: auto;
}
/* In the chat the row carries the title, and the page's padding comes down. */
.screen-card:not(.is-full) .screen-scroll {
  max-block-size: 23rem;
}
.screen-card:not(.is-full) .screen-scroll :deep(.a2-page) {
  gap: 12px;
  padding: 0 0.75rem 0.75rem;
}
.screen-card:not(.is-full) .screen-scroll :deep(.a2-page-title) {
  display: none;
}
:deep(.screen-head-slot) {
  display: block;
}
:deep(.screen-head) {
  display: flex;
  inline-size: 100%;
  justify-content: flex-start;
  padding-inline-end: 2.75rem;
  border-radius: 0;
  font-weight: 600;
}
.screen-title {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.screen-caret {
  transition: rotate 200ms cubic-bezier(0.23, 1, 0.32, 1);
}
.screen-caret[data-open='true'] {
  rotate: 90deg;
}
@media (prefers-reduced-motion: reduce) {
  .screen-caret {
    transition: none;
  }
}
.screen-toggle {
  position: absolute;
  inset-block-start: 0.25rem;
  inset-inline-end: 0.25rem;
  z-index: 1;
}
.screen-card.is-full {
  position: absolute;
  inset: 1rem;
  max-block-size: none;
  border-radius: 1.25rem;
  box-shadow: 0 24px 64px -24px rgb(0 0 0 / 0.35);
}
.screen-card.is-full .screen-scroll {
  padding: 1rem 1.5rem 2rem;
}
</style>
