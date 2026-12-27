<template>
  <GuideLayout wide :links="[]">
    <header class="head">
      <h1>{{ t('theming.reference.title') }}</h1>
      <p class="lede" v-html="t('theming.reference.intro')" />
      <Input
        v-model="query"
        type="search"
        :placeholder="t('theming.reference.filter')"
        :aria-label="t('theming.reference.filter')"
        class="filter"
      />
    </header>

    <p v-if="!shown.length" class="empty">{{ t('theming.reference.empty', { query }) }}</p>
    <ul class="entries">
      <li v-for="entry in shown" :key="entry.name" :id="entry.name" class="entry">
        <h2>
          <code>{{ entry.name }}</code>
          <RouterLink v-if="entry.page" :to="{ name: 'component', params: { name: entry.page } }">
            {{ entry.page }}
          </RouterLink>
        </h2>
        <dl>
          <template v-for="row in ROWS" :key="row">
            <template v-if="entry[row].length">
              <dt>{{ t(`theming.reference.${row}`) }}</dt>
              <dd>
                <code v-for="value in entry[row]" :key="value">{{ value }}</code>
              </dd>
            </template>
          </template>
        </dl>
      </li>
    </ul>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { Input } from 'vael-ui'
import GuideLayout from '../../components/GuideLayout.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import { allComponents } from '../../taxonomy'
// Written by packages/scripts/generate-theme-registry.mjs, from the components themselves.
import reference from '../../../../packages/ui/src/theme/generated/reference.json'

const { t } = useI18n()
useHead({ title: () => t('theming.reference.title') })
usePageDescription(() => t('theming.reference.intro'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.reference.title'), url: 'https://vael-ui.dev/theming/reference/' },
])

const ROWS = ['parts', 'states', 'variants', 'sizes'] as const
// A piece (accordionItem) is documented on the page of the component it belongs to.
const pageOf = (name: string) => {
  const pascal = name[0]!.toUpperCase() + name.slice(1)
  return (
    allComponents.find((page) => page === pascal) ??
    allComponents.filter((page) => pascal.startsWith(page)).sort((a, b) => b.length - a.length)[0]
  )
}
const entries = reference.map((entry) => ({ ...entry, page: pageOf(entry.name) }))

const query = shallowRef('')
const shown = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return entries
  return entries.filter(
    (entry) =>
      entry.name.toLowerCase().includes(needle) ||
      entry.parts.some((part) => part.toLowerCase().includes(needle)),
  )
})
</script>

<style scoped>
.head {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
  margin-block-end: 1.5rem;
}
.head h1 {
  margin: 0;
}
.lede {
  margin: 0;
  max-inline-size: 42rem;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}
.filter {
  inline-size: min(20rem, 100%);
}
.empty {
  color: var(--ui-text-muted);
}
.entries {
  columns: 22rem;
  column-gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.entry {
  display: grid;
  align-content: start;
  gap: 0.75rem;
  margin-block-end: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  break-inside: avoid;
  scroll-margin-block-start: 5rem;
}
.entry h2 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 1rem;
}
.entry h2 a {
  font-size: 0.8125rem;
  font-weight: 400;
}
.entry dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.5rem 0.875rem;
  margin: 0;
}
.entry dt {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  line-height: 1.6;
}
.entry dd {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0;
}
.entry dd code {
  font-size: 0.75rem;
}
</style>
