<template>
  <div class="v-truncate-demo">
    <Field :label="`Width: ${width}px`" class="width">
      <Slider v-model="width" :min="120" :max="320" :step="10" aria-label="Width" />
    </Field>

    <div class="figures" :style="{ '--demo-width': `${width}px` }">
      <figure>
        <Middle />
        <figcaption><code>.middle</code>: the version and the extension stay.</figcaption>
      </figure>

      <figure>
        <End />
        <figcaption>On its own: the end goes, and the files look alike.</figcaption>
      </figure>

      <figure>
        <Tooltip />
        <figcaption>
          <code>.tooltip</code>: point at a task, or Tab to it, to read it whole.
        </figcaption>
      </figure>

      <figure>
        <Marquee />
        <figcaption>
          <code>.marquee</code> on tabs capped at 8.5rem: point at one, focus it or pick it to see
          its end.
        </figcaption>
      </figure>

      <figure>
        <OnAButton />
        <figcaption>On a Button the label truncates; the icon stays put.</figcaption>
      </figure>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Field, Slider } from 'vael-ui'
import Middle from './VTruncate/01-Middle.vue'
import End from './VTruncate/02-End.vue'
import Tooltip from './VTruncate/03-Tooltip.vue'
import Marquee from './VTruncate/04-Marquee.vue'
import OnAButton from './VTruncate/05-OnAButton.vue'

const width = shallowRef(170)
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
</style>
