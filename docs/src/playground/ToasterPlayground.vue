<template>
  <section class="playground">
    <div class="playground-toolbar">
      <AnatomyToggle v-model:shown="anatomyOn" />
      <SelectButton
        v-model="defaultVariant"
        size="sm"
        :allow-empty="false"
        :items="[
          { label: 'Vue DOM', value: 'vdom' },
          { label: 'Vapor', value: 'vapor' },
        ]"
      />
    </div>

    <div class="playground-body">
      <div ref="previewEl" class="playground-preview">
        <component :is="specimen" v-if="anatomyOn && specimen" />
        <template v-else>
          <!-- After mount: the prerendered page has no <body> teleport to hydrate against. -->
          <component
            :is="toasterComponent"
            v-if="mounted"
            :position="position"
            :max-visible="maxVisible"
            :gap="gap"
            :expand="expand"
          />
          <div class="trigger-row">
            <Button size="sm" @click="toast('Saved changes')">Default</Button>
            <Button size="sm" variant="outline" @click="toast.success('Upload complete')"
              >Success</Button
            >
            <Button size="sm" variant="outline" @click="toast.error('Something went wrong')"
              >Error</Button
            >
            <Button size="sm" variant="outline" @click="toast.warning('Storage almost full')"
              >Warning</Button
            >
            <Button size="sm" variant="outline" @click="toast.info('New version available')"
              >Info</Button
            >
            <Button size="sm" variant="secondary" @click="burst">Burst of 3</Button>
            <Button size="sm" variant="secondary" @click="pin">Pinned</Button>
          </div>
        </template>
        <AnatomyOverlay
          v-if="previewEl"
          :root="previewEl"
          component="Toaster"
          :parts="parts"
          :slots="slots"
          :shown="anatomyOn"
        />
      </div>

      <div class="playground-controls">
        <div class="control-row">
          <label id="ctl-position-label" for="ctl-position">position</label>
          <Select
            id="ctl-position"
            aria-labelledby="ctl-position-label"
            size="sm"
            class="control-input"
            :items="positionItems"
            v-model="position"
          />
        </div>
        <div class="control-row">
          <label for="ctl-max-visible">maxVisible</label>
          <InputNumber
            id="ctl-max-visible"
            size="sm"
            class="control-input"
            :min="1"
            :max="8"
            v-model="maxVisible"
          />
        </div>
        <div class="control-row control-row--inline">
          <label for="ctl-expand">expand</label>
          <Switch id="ctl-expand" size="sm" v-model="expand" />
        </div>
        <div class="control-row">
          <label for="ctl-gap">gap</label>
          <InputNumber
            id="ctl-gap"
            size="sm"
            class="control-input"
            :min="0"
            :max="32"
            v-model="gap"
          />
        </div>
      </div>
    </div>

    <CodeBlock lang="vue" :code="code" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, type Component } from 'vue'
import * as VaelUi from 'vael-ui'
import { Button, InputNumber, Select, SelectButton, Switch, toast } from 'vael-ui'
import type { ToasterPosition } from 'vael-ui'
import CodeBlock from '../components/CodeBlock.vue'
import AnatomyOverlay from '../components/AnatomyOverlay.vue'
import AnatomyToggle from '../components/AnatomyToggle.vue'
import { partsOf, slotsOf, specimenOf } from '../anatomyOf'
import { defaultVariant } from '../preferences'
import { useVaporComponents } from '../composables/useVaporComponents'

const vaelUi = VaelUi as unknown as Record<string, Component>
const mounted = shallowRef(false)
onMounted(() => (mounted.value = true))

// Anatomy: its parts outlined over a specimen that has every one of them.
const previewEl = useTemplateRef<HTMLElement>('previewEl')
const anatomyOn = shallowRef(false)
const parts = partsOf('Toaster')
const slots = slotsOf('Toaster')
const specimen = specimenOf('Toaster')
const vaelUiVapor = useVaporComponents()
// The imperative toast() queue is a plain composable, not a compiled
// component — it isn't re-exported from 'vael-ui/vapor' (only PascalCase
// component names are), so it's always imported from the base package
// regardless of which Toaster host is currently rendered.
const toasterComponent = computed<Component>(
  () => (defaultVariant.value === 'vapor' && vaelUiVapor.value.Toaster) || vaelUi.Toaster,
)

const position = shallowRef<ToasterPosition>('bottom-right')
const maxVisible = shallowRef(4)
const gap = shallowRef(10)
const expand = shallowRef(false)

// Three requests settling together: the error ends up between two successes.
// Stays in its own section until dismissed, however many toasts arrive after it.
function pin() {
  toast.warning('Verify your email to unlock every feature.', {
    id: 'verify-email',
    pinned: true,
    duration: Infinity,
    action: { label: 'Resend', onClick: () => toast.success('Email sent') },
  })
}

function burst() {
  toast.success('Profile saved')
  toast.error('Avatar upload failed', { description: 'The file is over 5 MB.' })
  toast.success('Settings synced')
}

const positionItems = [
  { label: 'top-left', value: 'top-left' },
  { label: 'top-center', value: 'top-center' },
  { label: 'top-right', value: 'top-right' },
  { label: 'bottom-left', value: 'bottom-left' },
  { label: 'bottom-center', value: 'bottom-center' },
  { label: 'bottom-right', value: 'bottom-right' },
]

const code = computed(() => {
  const pkg = defaultVariant.value === 'vapor' ? 'vael-ui/vapor' : 'vael-ui'
  return `import { toast, Toaster } from '${pkg}'

<Toaster position="${position.value}" :max-visible="${maxVisible.value}" :gap="${gap.value}"${expand.value ? ' expand' : ''} />

// anywhere in your app
toast('Saved changes')
toast.success('Upload complete')

// pinned: its own section, never covered by newer toasts
// id: calling again updates this toast instead of adding a second one
toast.warning('Verify your email', { id: 'verify-email', pinned: true, duration: Infinity })
toast.dismiss('verify-email')`
})
</script>

<style scoped>
.playground {
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  overflow: hidden;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04);
}

.playground-toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-muted);
}

.playground-body {
  display: grid;
  grid-template-columns: 1fr 15rem;
}

.playground-preview {
  position: relative;
  padding: 3rem;
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  align-items: center;
  justify-content: center;
  min-height: 9rem;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.playground-preview::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background-image: radial-gradient(circle, var(--ui-border) 1px, transparent 1px);
  background-size: 20px 20px;
  mask-image: radial-gradient(ellipse at center, black 55%, transparent 100%);
}

.trigger-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

.playground-controls {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-left: 1px solid var(--ui-border);
  background: var(--ui-muted);
}

.control-row {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.control-row label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--ui-text-muted);
}

.control-row--inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.control-input {
  width: 100%;
}

.playground :deep(.code-block) {
  border: none;
  border-radius: 0;
  border-top: 1px solid var(--ui-border);
}

@media (max-width: 700px) {
  .playground-body {
    grid-template-columns: 1fr;
  }
}
</style>
