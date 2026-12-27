<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('theming.dark.title') }}</h1>
    <p v-html="t('theming.dark.intro')" />

    <h2 id="brand">{{ t('theming.dark.brandTitle') }}</h2>
    <p v-html="t('theming.dark.brandBody')" />
    <ThemeDemo name="dark" />
    <p>{{ t('theming.dark.tryIt') }}</p>

    <h2 id="switch">{{ t('theming.dark.switchTitle') }}</h2>
    <p v-html="t('theming.dark.switchBody')" />

    <h2 id="one-scheme">{{ t('theming.dark.fixedTitle') }}</h2>
    <p v-html="t('theming.dark.fixedBody')" />
    <ThemeDemo name="fixed" />
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import GuideLayout from '../../components/GuideLayout.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import ThemeDemo from '../../theming/ThemeDemo.vue'

const { t } = useI18n()
useHead({ title: () => t('theming.dark.title') })
usePageDescription(() => t('theming.dark.intro'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.dark.title'), url: 'https://vael-ui.dev/theming/dark-mode/' },
])
const tocLinks = computed(() => [
  { id: 'brand', label: t('theming.dark.brandTitle') },
  { id: 'switch', label: t('theming.dark.switchTitle') },
  { id: 'one-scheme', label: t('theming.dark.fixedTitle') },
])
</script>
