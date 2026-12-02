<template>
  <!-- A real button, switch and checkbox under real themes: one object changes all three. -->
  <div class="hero-art" aria-hidden="true" inert @pointerenter="next">
    <ConfigProvider :theme="theme">
      <div class="hero-art-card">
        <div class="hero-art-row">
          <Switch :model-value="true" />
          <Checkbox :model-value="true" />
          <Tag variant="primary" size="sm">Aa</Tag>
        </div>
        <Button size="sm" block>Save</Button>
      </div>
    </ConfigProvider>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { Button, Checkbox, ConfigProvider, Switch, Tag } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import { THEMES } from './themes'

// Starts as the docs look (what the prerendered page shows), runs through four themes once, and rests.
const LOOKS = ['standard', 'material', 'candy', 'brutalist', 'terminal'] as const
const at = shallowRef(0)
const theme = computed(() => THEMES[LOOKS[at.value]!] as UiTheme)
const next = () => (at.value = (at.value + 1) % LOOKS.length)

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    next()
    if (at.value === 0) clearInterval(timer)
  }, 900)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.hero-art {
  flex: none;
  inline-size: 8.75rem;
}
.hero-art-card {
  display: grid;
  gap: 0.75rem;
  padding: 0.875rem;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) + 4px);
  background: var(--ui-surface);
  box-shadow: var(--ui-panel-shadow, 0 6px 20px rgb(0 0 0 / 0.06));
  font-family: var(--ui-font-family, inherit);
}
.hero-art-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
</style>
