<template>
  <Popover
    ref="popover"
    v-bind="entry.popoverProps"
    v-model:open="localOpen"
    @after-leave="entry.left?.()"
  >
    <component :is="entry.component" v-bind="entry.componentProps" />
  </Popover>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  provide,
  reactive,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import Popover from '../Popover/Popover.vue'
import { popoverRefKey } from '../../composables/usePopoverService'
import { forgetIfRefused } from '../../composables/useDialogService'
import type { DynamicPopoverEntry } from '../../composables/usePopoverService'
import { provideOwnerScope } from '../../composables/ownerScope'

const props = defineProps<{ entry: DynamicPopoverEntry }>()
// Only this opener's scoped CSS reaches the panel: the host is shared.
provideOwnerScope(() => props.entry.scopeIds)

// useFloatingPosition's own positioning watch only fires on a false->true
// TRANSITION (no `immediate: true` — by design, so a Popover mounted
// already-closed doesn't eagerly position itself). entry.open starts true
// from the moment openPopover() is called, before this component even
// mounts, so binding it straight to v-model:open would never produce that
// transition and the popover would stay permanently unpositioned
// (visibility: hidden forever). Starting false and flipping true one tick
// after mount gives it the same real transition normal declarative usage
// (v-model:open starting false, flipped by a click) already relies on.
const localOpen = shallowRef(false)
onMounted(() => {
  void nextTick(() => {
    // Closed before it got this far: settle without ever showing it.
    if (props.entry.closeRequested) props.entry.open = false
    else localOpen.value = true
  })
})
// Propagate any way the popover itself closes (Escape, outside-click, or
// close() from the closeRequested watch below) back to the queue entry —
// openPopover()'s own watch(() => entry.open, ...) is what actually settles
// the result promise and cleans the entry out of the queue.
watch(localOpen, (isOpen) => {
  if (!isOpen) props.entry.open = false
})

const popoverInstance = useTemplateRef('popover')
const panelEl = computed(() => popoverInstance.value?.panelEl ?? null)
watch(panelEl, (el) => {
  props.entry.panelEl = el
})

provide(
  popoverRefKey,
  reactive({
    data: props.entry.data,
    panelEl,
    close: props.entry.close,
  }),
)

// Route through Popover instance to allow custom exit animation before close.
watch(
  () => props.entry.closeRequested,
  (requested) => {
    if (!requested) return
    popoverInstance.value?.close()
    forgetIfRefused(
      props.entry,
      () => popoverInstance.value?.isClosing ?? false,
      () => localOpen.value,
    )
  },
)

// The entry goes once it has left: on `after-leave`, or at once when nothing is leaving (no
// transition ran, as under a test renderer's stubs, or motion is off).
watch(
  () => props.entry.open,
  async (open) => {
    if (open) return
    await nextTick()
    if (popoverInstance.value?.phase !== 'leaving') props.entry.left?.()
  },
)
</script>
