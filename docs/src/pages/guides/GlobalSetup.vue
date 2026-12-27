<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('globalSetup.title') }}</h1>
    <p>{{ t('globalSetup.intro') }}</p>

    <h2 id="tooltip-host">{{ t('globalSetup.tooltipHostTitle') }}</h2>
    <p v-html="t('globalSetup.tooltipHostIntro')" />
    <CodeBlock
      code="<template>
  <TooltipHost />
  <YourApp />
</template>"
    />
    <p>{{ t('globalSetup.tooltipHostOptions') }}</p>
    <MetaTable :rows="tooltipHostProps" title="Props" show-default empty-text="No props." />

    <h2 id="dialog-host">{{ t('globalSetup.dialogHostTitle') }}</h2>
    <p v-html="t('globalSetup.dialogHostIntro')" />
    <CodeBlock
      code="<template>
  <DialogHost />
  <YourApp />
</template>"
    />

    <h2 id="popover-host">{{ t('globalSetup.popoverHostTitle') }}</h2>
    <p v-html="t('globalSetup.popoverHostIntro')" />
    <CodeBlock
      code="<template>
  <PopoverHost />
  <YourApp />
</template>"
    />

    <h2 id="toaster">{{ t('globalSetup.toasterTitle') }}</h2>
    <i18n-t keypath="globalSetup.toasterIntro" tag="p" scope="global">
      <template #code><code>toast()</code></template>
      <template #link>
        <RouterLink to="/components/Toaster/">{{ t('globalSetup.toasterIntroLink') }}</RouterLink>
      </template>
    </i18n-t>
    <CodeBlock
      code="<template>
  <Toaster />
  <YourApp />
</template>"
    />

    <h2 id="all-together">{{ t('globalSetup.allTogetherTitle') }}</h2>
    <p v-html="t('globalSetup.allTogetherIntro')" />
    <CodeBlock
      code="&lt;script setup lang=&quot;ts&quot;>
import { DialogHost, PopoverHost, Toaster, TooltipHost } from 'vael-ui'
</script>

<template>
  <TooltipHost />
  <DialogHost />
  <PopoverHost />
  <Toaster />
  <YourApp />
</template>"
    />
    <p v-html="t('globalSetup.allTogetherProvider')" />
    <CodeBlock
      code="&lt;script setup lang=&quot;ts&quot;>
import { ConfigProvider, DialogHost, PopoverHost, Toaster, TooltipHost } from 'vael-ui'
</script>

<template>
  <ConfigProvider :motion=&quot;{ spring: 'snappy' }&quot;>
    <TooltipHost />
    <DialogHost />
    <PopoverHost />
    <Toaster />
    <YourApp />
  </ConfigProvider>
</template>"
    />
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import CodeBlock from '../../components/CodeBlock.vue'
import MetaTable from '../../components/MetaTable.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import GuideLayout from '../../components/GuideLayout.vue'
import componentMeta from '../../generated/component-meta.json'
import type { ComponentMetaEntry } from '../../types'

const { t } = useI18n()
useHead({ title: () => t('globalSetup.title') })
usePageDescription(() => t('globalSetup.intro'))

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('globalSetup.title'), url: 'https://vael-ui.dev/docs/guides/global-setup' },
])

const tooltipHostProps = (componentMeta as Record<string, ComponentMetaEntry>).TooltipHost.props

const tocLinks = computed(() => [
  { id: 'tooltip-host', label: t('globalSetup.tooltipHostTitle') },
  { id: 'dialog-host', label: t('globalSetup.dialogHostTitle') },
  { id: 'popover-host', label: t('globalSetup.popoverHostTitle') },
  { id: 'toaster', label: t('globalSetup.toasterTitle') },
  { id: 'all-together', label: t('globalSetup.allTogetherTitle') },
])
</script>
