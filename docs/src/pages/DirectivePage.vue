<template>
  <article v-if="content" class="directive-page">
    <p class="eyebrow">{{ t('nav.directives') }}</p>
    <h1>{{ content.label }}</h1>
    <p class="description"><RichText :text="content.description" /></p>

    <section id="install" class="section">
      <h2>{{ t('component.install') }}</h2>
      <CodeBlock lang="typescript" :code="installCode" />
    </section>

    <section id="usage" class="section">
      <h2>{{ t('component.examples') }}</h2>
      <div v-if="DemoComponent" class="directive-demo">
        <component :is="DemoComponent" />
      </div>
      <CodeBlock lang="vue" :code="exampleCode">
        <template v-if="files.length > 1" #toolbar>
          <div v-scroll-mask.x class="directive-files">
            <SelectButton
              v-model="file"
              size="sm"
              :items="files"
              :allow-empty="false"
              aria-label="File"
            />
          </div>
        </template>
      </CodeBlock>
    </section>

    <section v-for="extra in content.sections" :id="extra.id" :key="extra.id" class="section">
      <h2>{{ extra.title }}</h2>
      <p><RichText :text="extra.body" /></p>
      <VAnimateAnatomy v-if="name === 'vAnimate' && extra.id === 'names'" />
      <CodeBlock v-if="extra.code" lang="vue" :code="extra.code" />
    </section>

    <MetaTable id="value" :title="t('directive.value')" :rows="content.value" empty-text="" />
    <MetaTable
      v-if="content.modifiers?.length"
      id="modifiers"
      :title="t('directive.modifiers')"
      :rows="content.modifiers"
      :empty-text="t('directive.noModifiers')"
    />
    <DocsPager />
  </article>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, watchEffect, type Component } from 'vue'
import { importCode } from '../importCode'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../composables/usePageDescription'
import { SelectButton, vScrollMask } from 'vael-ui'
import { directivesContent } from '../directivesContent'
import { useBreadcrumbSchema } from '../composables/useBreadcrumbSchema'
import CodeBlock from '../components/CodeBlock.vue'
import VAnimateAnatomy from '../components/VAnimateAnatomy.vue'
import DocsPager from '../components/DocsPager.vue'
import MetaTable from '../components/MetaTable.vue'
import RichText from '../components/RichText.vue'

const demoModules = import.meta.glob<{ default: Component }>('../directive-demos/*.vue')
const demoSources = import.meta.glob('../directive-demos/**/*.vue', {
  query: '?raw',
  import: 'default',
})

const { t } = useI18n()
const route = useRoute()

const name = computed(() => route.params.name as string)
const content = computed(() => directivesContent[name.value])

// vTooltip -> VTooltipDemo.vue, same transform ComposablePage.vue uses.
const demoFileKey = computed(() => {
  const n = name.value
  return `../directive-demos/${n.charAt(0).toUpperCase()}${n.slice(1)}Demo.vue`
})

// Cached per demo file — defineAsyncComponent(loader) creates a NEW component
// definition every call, so re-deriving this on each computed re-evaluation
// would make Vue treat it as a different component on every render.
const demoComponentCache = new Map<string, Component>()
const DemoComponent = computed<Component | undefined>(() => {
  const key = demoFileKey.value
  const loader = demoModules[key]
  if (!loader) return undefined
  let cached = demoComponentCache.get(key)
  if (!cached) {
    cached = defineAsyncComponent(loader)
    demoComponentCache.set(key, cached)
  }
  return cached
})

// A demo made of several examples keeps each in a VTooltip/ folder: one tab per file. The demo
// itself only lays them out.
const files = computed(() => {
  const folder = demoFileKey.value.replace('Demo.vue', '/')
  const parts = Object.keys(demoSources).filter((key) => key.startsWith(folder))
  return (parts.length ? parts.sort() : [demoFileKey.value]).map((key) => ({
    label: key.replace(/^.*\/(\d+-)?/, ''),
    value: key,
  }))
})
const picked = shallowRef('')
const file = computed({
  // The first one until a tab on this page is picked.
  get: () =>
    files.value.find(({ value }) => value === picked.value)?.value ?? files.value[0]!.value,
  set: (key) => (picked.value = key),
})
const exampleCode = shallowRef('')
watchEffect(async () => {
  const key = file.value
  const code = (await demoSources[key]?.()) as string | undefined
  if (key === file.value) exampleCode.value = code ?? ''
})

const installCode = computed(() => {
  const names = content.value?.installNames ?? [name.value]
  return importCode(names)
})

useHead({ title: () => content.value?.label ?? name.value })
usePageDescription(() => content.value?.description)

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: content.value?.label ?? name.value, url: `https://vael-ui.dev/directives/${name.value}` },
])
</script>

<style scoped>
.directive-page {
  min-width: 0;
  max-width: 56rem;
  margin-inline: auto;
}

.eyebrow {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ui-text-muted);
  margin-bottom: 0.35rem;
}

.directive-page h1 {
  font-size: 2rem;
  letter-spacing: -0.02em;
  margin-bottom: 0.5rem;
}

.description {
  color: var(--ui-text-muted);
  line-height: 1.6;
  margin-bottom: 1.5rem;
}

.section {
  margin-top: 2.75rem;
}

.section h2 {
  font-size: 1.05rem;
  letter-spacing: -0.01em;
  margin-bottom: 0.85rem;
}

.directive-demo {
  display: flex;
  padding: 2rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  background: var(--ui-surface);
  margin-bottom: 1rem;
}

.directive-files {
  min-inline-size: 0;
  margin-inline: -0.75rem auto;
  overflow-x: auto;
  scrollbar-width: none;
}
</style>
