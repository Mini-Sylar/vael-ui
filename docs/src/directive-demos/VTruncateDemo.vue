<template>
  <div class="v-truncate-demo">
    <Field :label="`Width: ${width}px`" class="width">
      <Slider v-model="width" :min="120" :max="320" :step="10" aria-label="Width" />
    </Field>

    <div class="figures" :style="{ '--demo-width': `${width}px` }">
      <figure>
        <ul class="files" aria-label="Files">
          <li v-for="file in files" :key="file">
            <span v-truncate.middle class="name">{{ file }}</span>
          </li>
        </ul>
        <figcaption><code>.middle</code>: the version and the extension stay.</figcaption>
      </figure>

      <figure>
        <ul class="files" aria-label="Files">
          <li v-for="file in files" :key="file">
            <span v-truncate class="name">{{ file }}</span>
          </li>
        </ul>
        <figcaption>On its own: the end goes, and the files look alike.</figcaption>
      </figure>

      <figure>
        <nav class="tasks" aria-label="Tasks">
          <Button
            v-for="task in tasks"
            :key="task"
            v-truncate.tooltip
            block
            variant="ghost"
            :motion="false"
            class="task"
          >
            {{ task }}
          </Button>
        </nav>
        <figcaption>
          <code>.tooltip</code>: point at a task, or Tab to it, to read it whole.
        </figcaption>
      </figure>

      <figure>
        <!-- Tabs scroll rather than squeeze; a cap on each tab is what makes a label truncate. -->
        <Tabs
          v-model:active="scope"
          :items="scopes"
          :ui="{ item: { style: { maxInlineSize: '8.5rem' } } }"
          aria-label="Scope"
          class="tabs"
        >
          <template #tab="{ item }">
            <span v-truncate.marquee class="tab">{{ item }}</span>
          </template>
        </Tabs>
        <figcaption>
          <code>.marquee</code> on tabs capped at 8.5rem: point at one, focus it or pick it to see
          its end.
        </figcaption>
      </figure>

      <figure>
        <Button v-truncate.middle.marquee variant="outline" class="download">
          <template #leading><PhDownloadSimple /></template>
          {{ files[0] }}
        </Button>
        <figcaption>On a Button the label truncates; the icon stays put.</figcaption>
      </figure>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { PhDownloadSimple } from '@phosphor-icons/vue'
import { Button, Field, Slider, Tabs, vTruncate } from 'vael-ui'

const width = shallowRef(170)
const files = [
  'quarterly-report-final-v2.pdf',
  'quarterly-report-final-v3.pdf',
  'brand-guidelines-2026-draft.fig',
  'customer-interviews-march.mp4',
]
const tasks = [
  'Review the onboarding emails with Sam Taylor before Friday',
  'Fix login',
  'Move the billing settings into their own page and update every link to them',
]
const scopes = ['Assigned and following', 'Created by me', 'Everything in the workspace']
const scope = shallowRef(scopes[0]!)
</script>

<style scoped>
.v-truncate-demo {
  display: grid;
  gap: 1.25rem;
}
.width {
  max-inline-size: 20rem;
}
.figures {
  display: flex;
  flex-wrap: wrap;
  align-items: start;
  gap: 1.25rem 1.5rem;
}
figure {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
  inline-size: var(--demo-width);
  max-inline-size: 100%;
  margin: 0;
}
figcaption {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  line-height: 1.4;
}
figcaption code {
  font-size: 0.75rem;
}
.files {
  display: grid;
  /* A grid track grows to its content unless told otherwise, and then nothing overflows. */
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.files li {
  padding: 0.375rem 0.5rem;
  font-size: 0.875rem;
}
.name {
  display: block;
}
.tabs {
  max-inline-size: 100%;
}
.tasks {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  padding: 0.25rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.task {
  justify-content: start;
}
.download {
  max-inline-size: 100%;
}
</style>
