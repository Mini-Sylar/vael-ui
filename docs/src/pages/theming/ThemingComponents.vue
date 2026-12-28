<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('theming.components.title') }}</h1>
    <p>{{ t('theming.components.intro') }}</p>

    <h2 id="parts">{{ t('theming.components.partsTitle') }}</h2>
    <p v-html="t('theming.components.partsBody')" />
    <ThemeDemo name="parts" />
    <i18n-t keypath="theming.components.partsReference" tag="p" scope="global">
      <template #link>
        <RouterLink to="/theming/reference/">{{
          t('theming.components.partsReferenceLink')
        }}</RouterLink>
      </template>
    </i18n-t>
    <p v-html="t('theming.components.typed')" />
    <p v-html="t('theming.components.variables')" />
    <p v-html="t('theming.components.buttonFill')" />

    <h2 id="states">{{ t('theming.components.statesTitle') }}</h2>
    <p>{{ t('theming.components.statesBody') }}</p>
    <table class="theming-table">
      <thead>
        <tr>
          <th>{{ t('theming.components.state') }}</th>
          <th>{{ t('theming.components.when') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="state in STATES" :key="state">
          <td>
            <code>{{ state }}</code>
          </td>
          <td>{{ t(`theming.components.states.${state}`) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-html="t('theming.components.statesEnvironment')" />

    <h2 id="before-and-after">{{ t('theming.components.pseudoTitle') }}</h2>
    <p v-html="t('theming.components.pseudoBody')" />
    <p>{{ t('theming.components.pseudoDemo') }}</p>
    <ThemeDemo name="pseudo" />
    <p v-html="t('theming.components.pseudoAnimate')" />
    <CodeBlock
      lang="typescript"
      code="const theme = {
  keyframes: { shine: { from: { opacity: 0.4 }, to: { opacity: 1 } } },
  badge: {
    root: {
      position: 'relative',
      '::after': { position: 'absolute', inset: 0, animation: 'shine 1.6s ease-in-out infinite alternate' },
      reducedMotion: { '::after': { animation: 'none' } },
    },
  },
} satisfies UiTheme"
    />
    <p>{{ t('theming.components.pseudoTakenIntro') }}</p>
    <ul>
      <li v-for="n in 2" :key="n" v-html="t(`theming.components.pseudoTaken.p${n}`)" />
    </ul>

    <h2 id="variants-and-sizes">{{ t('theming.components.variantsTitle') }}</h2>
    <p v-html="t('theming.components.variantsBody')" />
    <ThemeDemo name="variants" />

    <h2 id="code-on-a-part">{{ t('theming.components.useTitle') }}</h2>
    <p v-html="t('theming.components.useBody')" />
    <ThemeDemo name="ripple" />

    <h2 id="limits">{{ t('theming.components.limitsTitle') }}</h2>
    <ul>
      <li v-for="n in 2" :key="n" v-html="t(`theming.components.limits.l${n}`)" />
    </ul>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import CodeBlock from '../../components/CodeBlock.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import '../../theming/tables.css'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import ThemeDemo from '../../theming/ThemeDemo.vue'

const { t } = useI18n()
useHead({ title: () => t('theming.components.title') })
usePageDescription(() => t('theming.components.intro'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.components.title'), url: 'https://vael-ui.dev/theming/components/' },
])

const STATES = [
  'hover',
  'active',
  'focus',
  'disabled',
  'checked',
  'indeterminate',
  'selected',
  'pressed',
  'current',
  'open',
  'invalid',
  'highlighted',
  'dragging',
] as const
const tocLinks = computed(() => [
  { id: 'parts', label: t('theming.components.partsTitle') },
  { id: 'states', label: t('theming.components.statesTitle') },
  { id: 'before-and-after', label: t('theming.components.pseudoTitle') },
  { id: 'variants-and-sizes', label: t('theming.components.variantsTitle') },
  { id: 'code-on-a-part', label: t('theming.components.useTitle') },
  { id: 'limits', label: t('theming.components.limitsTitle') },
])
</script>
