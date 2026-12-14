<template>
  <!-- The theme once more, unseen, in this window: the controls read what each key resolves to here. -->
  <div ref="root" class="probe-host" aria-hidden="true" inert>
    <ConfigProvider :theme="editor.theme.value as UiTheme" :color-scheme="editor.scheme.value">
      <div ref="stage" class="probe-stage">
        <span
          v-for="css in PROBES"
          :key="css"
          :data-probe="css"
          :style="{
            background:
              css === 'background' ? 'var(--ui-background, var(--ui-surface))' : `var(--ui-${css})`,
          }"
        />
      </div>
    </ConfigProvider>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import { ConfigProvider } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import { useEditor } from './editor'
import { COLOUR_GROUPS } from './keys'

const editor = useEditor()

const PROBES = [
  ...COLOUR_GROUPS.flatMap((group) => group.keys.map((key) => key.css)),
  'primary-contrast',
  'danger-contrast',
]
const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
function measure() {
  const box = stage.value
  if (!box) return
  editor.resolved.value = Object.fromEntries(
    PROBES.map((css) => {
      const probe = box.querySelector(`[data-probe="${css}"]`)
      return [css, probe ? getComputedStyle(probe).backgroundColor : '']
    }),
  )
}
// The theme's style lands a frame after the change.
const settle = () => requestAnimationFrame(() => requestAnimationFrame(measure))
watch(
  () => editor.scheme.value,
  () => nextTick(settle),
)
// The theme lands in a <style> beside the provider, partly from a later chunk: measure when it changes.
let styles: MutationObserver | undefined
onMounted(() => {
  editor.stage.value = stage.value
  settle()
  if (!root.value) return
  const isStyle = (node: Node | null) => node?.nodeName === 'STYLE'
  styles = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          isStyle(record.target) ||
          isStyle(record.target.parentNode) ||
          [...record.addedNodes, ...record.removedNodes].some(isStyle),
      )
    )
      settle()
  })
  styles.observe(root.value, { childList: true, subtree: true, characterData: true })
})
onUnmounted(() => {
  styles?.disconnect()
  editor.stage.value = null
})
</script>

<style scoped>
.probe-host {
  position: absolute;
  inline-size: 0;
  block-size: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}
</style>
