<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('nav.tailwindGuide') }}</h1>
    <i18n-t keypath="tailwind.layerNote" tag="p" scope="global">
      <template #layer><code>@layer ui-components</code></template>
      <template #important><code>!important</code></template>
      <template #link>
        <RouterLink to="/docs/guides/styling-and-layers/">{{
          t('tailwind.layerNoteLink')
        }}</RouterLink>
      </template>
    </i18n-t>
    <CodeBlock
      lang="typescript"
      code="import 'vael-ui/layers.css'
import './style.css' // your Tailwind entry"
    />
    <Message
      variant="info"
      :title="t('tailwind.orderWarningTitle')"
      class="callout"
      :ui="{ root: 'callout-info' }"
    >
      <span v-html="t('tailwind.orderWarning')" />
    </Message>

    <h2 id="merging">{{ t('tailwind.mergingTitle') }}</h2>
    <p v-html="t('tailwind.mergingIntro')" />
    <CodeBlock
      lang="typescript"
      code="import { twMerge } from 'tailwind-merge'
import { ConfigProvider } from 'vael-ui'"
    />
    <CodeBlock
      code='<template>
  <ConfigProvider :class-merge="twMerge">
    <YourApp />
  </ConfigProvider>
</template>'
    />
    <p v-html="t('tailwind.mergingNote')" />
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Message } from 'vael-ui'
import CodeBlock from '../../components/CodeBlock.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'

const { t } = useI18n()
useHead({ title: () => t('nav.tailwindGuide') })
usePageDescription(() =>
  t('tailwind.layerNote', {
    layer: '@layer ui-components',
    important: '!important',
    link: t('tailwind.layerNoteLink'),
  }),
)

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('nav.tailwindGuide'), url: 'https://vael-ui.dev/docs/guides/tailwind' },
])

const tocLinks = computed(() => [{ id: 'merging', label: t('tailwind.mergingTitle') }])
</script>

<style scoped>
.callout {
  margin-bottom: 1.25rem;
}

:deep(.callout-info) {
  background: color-mix(in oklch, var(--ui-info) 10%, var(--ui-surface));
  border-color: color-mix(in oklch, var(--ui-info) 35%, var(--ui-border-strong));
}
</style>
