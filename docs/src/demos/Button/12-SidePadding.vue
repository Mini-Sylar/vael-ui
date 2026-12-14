<template>
  <section class="demo">
    <h3>Side padding: <code>--ui-button-px</code></h3>
    <p class="note">
      An icon's glyph has empty space of its own, so even padding looks loose on the icon's side.
      Button keeps that side 2px tighter. Set the padding with <code>--ui-button-px</code> and the
      offset stays; <code>padding-inline</code> sets both sides to one value and loses it. Alone,
      the icon is centred either way.
    </p>
    <div class="compare">
      <figure v-for="way in ways" :key="way.class">
        <div class="row">
          <Button variant="outline" size="sm" :class="['chip', way.class]">
            <template #leading><PhPlus /></template>
            Add tag
          </Button>
          <Button variant="outline" size="sm" :class="['chip', way.class]" aria-label="Add tag">
            <template #leading><PhPlus /></template>
          </Button>
        </div>
        <figcaption>
          <code>{{ way.code }}</code>
        </figcaption>
      </figure>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Button } from 'vael-ui'
import { PhPlus } from '@phosphor-icons/vue'

const ways = [
  { class: 'by-padding', code: 'padding-inline: 0.5rem' },
  { class: 'by-variable', code: '--ui-button-px: 0.5rem' },
]
</script>

<style scoped>
.compare {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem 2.5rem;
}
figure {
  display: grid;
  gap: 0.5rem;
  margin: 0;
}
figcaption {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
.chip {
  --ui-button-bg: transparent;
  color: var(--ui-text-muted);
}
.chip::before {
  border-style: dashed;
}
.by-padding {
  padding-inline: 0.5rem;
}
.by-variable {
  --ui-button-px: 0.5rem;
}
</style>
