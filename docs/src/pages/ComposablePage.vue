<template>
  <article v-if="content" class="composable-page">
    <p v-if="category" class="eyebrow">
      {{ category }}
      <template v-if="component">
        ·
        <RouterLink :to="{ name: 'component', params: { name: component } }">{{
          component
        }}</RouterLink>
      </template>
    </p>
    <h1>{{ name }}</h1>
    <p v-if="description" class="description"><RichText :text="description" /></p>
    <p v-if="details" class="details"><RichText :text="details" /></p>
    <Message v-if="content.hint" class="hint" variant="info" :title="t('composable.which')">
      <ul class="hint-list">
        <li v-for="line in content.hint" :key="line"><RichText :text="line" /></li>
      </ul>
    </Message>

    <section id="install" class="section">
      <h2>{{ t('component.install') }}</h2>
      <CodeBlock lang="typescript" :code="installCode" />
    </section>

    <section id="usage" class="section">
      <h2>{{ t('component.examples') }}</h2>
      <DemoFrame v-if="content.hasLiveDemo" :name="name" :examples="mainExamples" />
      <template v-else>
        <CodeBlock :lang="exampleLang" :code="exampleCode" />
        <CodeBlock v-if="content.headCode" lang="html" :code="content.headCode" class="head-code" />
      </template>
    </section>

    <section v-for="topic in content.sections" :id="topic.id" :key="topic.id" class="section">
      <h2>{{ topic.title }}</h2>
      <p class="details"><RichText :text="topic.text" /></p>
      <DemoFrame
        v-if="topic.examples?.length"
        :name="name"
        :examples="examples.filter((example) => topic.examples?.includes(example.id))"
      />
      <CodeBlock
        v-else-if="topic.code"
        :lang="topic.code.trimStart().startsWith('<') ? 'vue' : 'typescript'"
        :code="topic.code"
      />
    </section>

    <MetaTable
      id="parameters"
      :title="t('composable.parameters')"
      :rows="content.params"
      :empty-text="t('composable.noParameters')"
    />
    <MetaTable
      id="returns"
      :title="t('composable.returns')"
      :rows="content.returns"
      :empty-text="t('composable.noReturns')"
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
import { composableCategoryOf, pairedComponentOf } from '../composablesTaxonomy'
import { composablesContent } from '../composablesContent'
import type { ComposableContent } from '../composablesContent'
import { pairedComposables } from '../pairedComposables'
import { useBreadcrumbSchema } from '../composables/useBreadcrumbSchema'
import { Message } from 'vael-ui'
import CodeBlock from '../components/CodeBlock.vue'
import DocsPager from '../components/DocsPager.vue'
import MetaTable from '../components/MetaTable.vue'
import RichText from '../components/RichText.vue'
import DemoFrame from '../components/DemoFrame.vue'
import type { DemoExample } from '../components/DemoFrame.vue'

// `**` matches both a legacy flat `UseFooDemo.vue` and a migrated
// `UseFoo/SomeExample.vue` the same way ComponentPage.vue's globs do.
const demoModules = import.meta.glob<{ default: Component }>('../composable-demos/**/*.vue')
const demoSources = import.meta.glob('../composable-demos/**/*.vue', {
  query: '?raw',
  import: 'default',
})

const { t, te } = useI18n()
const route = useRoute()

const name = computed(() => route.params.name as string)
const component = computed(() => pairedComponentOf(name.value))
// A paired composable is written up once, in pairedComposables.ts, and shown here and on its component's page.
const content = computed<ComposableContent | undefined>(() => {
  const own = composablesContent[name.value]
  if (own) return own
  const paired = component.value
    ? pairedComposables[component.value]?.find((entry) => entry.name === name.value)
    : undefined
  return paired && { ...paired }
})
const category = computed(() => {
  const key = composableCategoryOf(name.value)
  return key ? t(`composablesTaxonomy.${key}`) : undefined
})
const description = computed(() => {
  const key = `composableDescriptions.${name.value}`
  return te(key) ? t(key) : content.value?.description
})
// The one-line summary leads; the full description follows it, unless it was the summary.
const details = computed(() =>
  content.value && content.value.description !== description.value
    ? content.value.description
    : undefined,
)

// UseConfirmAction -> UseConfirmAction
const demoBaseName = computed(() => {
  const n = name.value
  return `${n.charAt(0).toUpperCase()}${n.slice(1)}`
})

// A composable's own <h3> is its example title, same convention component
// demos already use.
function extractTitle(source: string, fallback: string): string {
  const match = source.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)
  if (!match) return fallback
  return match[1]
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim()
}
function stripDemoProse(source: string): string {
  return source
    .replace(/[ \t]*<p class="note">[\s\S]*?<\/p>\n?/g, '')
    .replace(/[ \t]*<h[23]>[\s\S]*?<\/h[23]>\n?/g, '')
    .replace(/\n{3,}/g, '\n\n')
}

// Cached per example id — defineAsyncComponent(loader) creates a NEW
// component definition every call, so re-deriving this on each computed
// re-evaluation would make Vue treat it as a different component on every
// render (same reasoning as ComponentPage.vue's vdom/vapor component cache).
const demoComponentCache = new Map<string, Component>()
const examples = shallowRef<DemoExample[]>([])
// The examples a section of its own doesn't show.
const mainExamples = computed(() => {
  const shown = new Set(content.value?.sections?.flatMap((topic) => topic.examples ?? []))
  return examples.value.filter((example) => !shown.has(example.id))
})
watchEffect(async () => {
  if (!content.value?.hasLiveDemo) {
    examples.value = []
    return
  }
  const base = demoBaseName.value
  const folderPrefix = `../composable-demos/${base}/`
  const folderIds = Object.keys(demoModules)
    .filter((k) => k.startsWith(folderPrefix))
    .map((k) => k.slice('../composable-demos/'.length, -'.vue'.length))
    .sort()

  if (folderIds.length > 0) {
    examples.value = await Promise.all(
      folderIds.map(async (id) => {
        const loader = demoModules[`../composable-demos/${id}.vue`]
        let vdomComponent = demoComponentCache.get(id) ?? null
        if (!vdomComponent && loader) {
          vdomComponent = defineAsyncComponent(loader)
          demoComponentCache.set(id, vdomComponent)
        }
        const sourceLoader = demoSources[`../composable-demos/${id}.vue`]
        const rawSource = sourceLoader ? ((await sourceLoader()) as string) : ''
        return {
          id,
          title: extractTitle(rawSource, id.split('/').at(-1) ?? id),
          vdomComponent,
          vaporComponent: null,
          vdomCode: stripDemoProse(rawSource),
          vaporCode: '',
        }
      }),
    )
    return
  }

  // Not yet migrated: one legacy `${base}Demo.vue`, optionally combined with
  // extraSourceFiles (a dialog body, etc.) into a single example's code view.
  const id = `${base}Demo`
  const loader = demoModules[`../composable-demos/${id}.vue`]
  let vdomComponent = demoComponentCache.get(id) ?? null
  if (!vdomComponent && loader) {
    vdomComponent = defineAsyncComponent(loader)
    demoComponentCache.set(id, vdomComponent)
  }
  const mainLoader = demoSources[`../composable-demos/${id}.vue`]
  const mainSource = mainLoader ? ((await mainLoader()) as string) : ''
  const extraFiles = content.value.extraSourceFiles ?? []
  const extraSources = await Promise.all(
    extraFiles.map(async (file) => {
      const loader = demoSources[`../composable-demos/${file}`]
      const source = loader ? ((await loader()) as string) : ''
      return `<!-- ${file} -->\n${source}`
    }),
  )
  examples.value = [
    {
      id,
      title: extractTitle(mainSource, name.value),
      vdomComponent,
      vaporComponent: null,
      vdomCode: [stripDemoProse(mainSource), ...extraSources].filter(Boolean).join('\n\n'),
      vaporCode: '',
    },
  ]
})

// Only reached when hasLiveDemo is false — a plain TS snippet instead of a
// live .vue example, so Shiki needs the typescript grammar, not vue's.
const exampleCode = computed(() => content.value?.exampleCode ?? '')
const exampleLang = computed(() =>
  exampleCode.value.trimStart().startsWith('<') ? ('vue' as const) : ('typescript' as const),
)

const installCode = computed(() => {
  const names = content.value?.installNames ?? [name.value]
  return importCode(names)
})

useHead({ title: () => name.value })
usePageDescription(() => description.value)

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: name.value, url: `https://vael-ui.dev/composables/${name.value}` },
])
</script>

<style scoped>
.composable-page {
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

.composable-page h1 {
  font-size: 2rem;
  letter-spacing: -0.02em;
  margin-bottom: 0.5rem;
}

.description {
  color: var(--ui-text-muted);
  line-height: 1.6;
  margin-bottom: 1.5rem;
}

.hint {
  max-inline-size: 72ch;
  margin-block-end: 1.75rem;
}
.hint-list {
  display: grid;
  gap: 0.375rem;
  margin: 0;
  padding-inline-start: 1.1rem;
}
.details {
  max-inline-size: 72ch;
  line-height: 1.65;
  margin-block: -0.5rem 1.75rem;
}

.section {
  margin-top: 2.75rem;
}

.section h2 {
  font-size: 1.05rem;
  letter-spacing: -0.01em;
  margin-bottom: 0.85rem;
}

.head-code {
  margin-top: 1rem;
}
</style>
