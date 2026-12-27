<template>
  <div class="v-hover-indicator-demo">
    <figure>
      <Rows />
      <figcaption>A selector for the rows.</figcaption>
    </figure>

    <figure>
      <SolidRows />
      <figcaption><code>over</code>: a tint over solid rows.</figcaption>
    </figure>

    <figure>
      <SideBySide />
      <figcaption><code>orientation: 'horizontal'</code>: items side by side.</figcaption>
    </figure>

    <figure>
      <NestedLists />
      <figcaption><code>scope: 'ul'</code>: each list highlights only its own rows.</figcaption>
    </figure>

    <figure>
      <AcrossLists />
      <figcaption>
        <code>group</code>: pass from one list to the next and the highlight slides across.
      </figcaption>
    </figure>

    <figure>
      <YourOwnLook />
      <figcaption><code>class</code>: your own look for the highlight.</figcaption>
    </figure>
  </div>
</template>

<script setup lang="ts">
import Rows from './VHoverIndicator/01-Rows.vue'
import SolidRows from './VHoverIndicator/02-SolidRows.vue'
import SideBySide from './VHoverIndicator/03-SideBySide.vue'
import NestedLists from './VHoverIndicator/04-NestedLists.vue'
import AcrossLists from './VHoverIndicator/05-AcrossLists.vue'
import YourOwnLook from './VHoverIndicator/06-YourOwnLook.vue'
</script>

<style scoped>
.v-hover-indicator-demo {
  display: grid;
  /* Fills the preview, so the examples sit side by side. */
  flex: 1;
  min-inline-size: 0;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 1.25rem 1rem;
}
figure {
  display: grid;
  align-content: start;
  gap: 0.5rem;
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
</style>
