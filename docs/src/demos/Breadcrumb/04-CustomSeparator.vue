<template>
  <section class="demo">
    <h3>Custom separator</h3>
    <Breadcrumb aria-label="Breadcrumb with custom separator">
      <BreadcrumbItem href="/">Home</BreadcrumbItem>
      <BreadcrumbSeparator>/</BreadcrumbSeparator>
      <BreadcrumbItem href="/docs/getting-started/">Docs</BreadcrumbItem>
      <BreadcrumbSeparator>/</BreadcrumbSeparator>
      <BreadcrumbItem current>Breadcrumb</BreadcrumbItem>
    </Breadcrumb>
    <p class="note">
      With <code>items</code>, the <code>#separator</code> slot replaces every separator, and
      <code>trailing-separator</code> adds one after the last crumb, for a trail that leads into a
      title.
    </p>
    <div class="trail">
      <Breadcrumb :items="trail" trailing-separator aria-label="Breadcrumb before a title">
        <template #separator>/</template>
      </Breadcrumb>
      <span class="title">Breadcrumb</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Breadcrumb, BreadcrumbItem, BreadcrumbSeparator } from 'vael-ui'
import type { BreadcrumbItemData } from 'vael-ui'

const trail: BreadcrumbItemData[] = [
  { label: 'Home', attrs: { href: '/' } },
  { label: 'Docs', attrs: { href: '/docs/getting-started/' }, current: false },
]
</script>

<style scoped>
.trail {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.title {
  font-weight: 600;
}
</style>
