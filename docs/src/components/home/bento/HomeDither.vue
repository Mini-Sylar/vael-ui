<template>
  <div class="home-dither" :data-shape="shape" aria-hidden="true">
    <DitherBackground />
  </div>
</template>

<script setup lang="ts">
import DitherBackground from '../../DitherBackground.vue'

// frame: a wide strip that feathers out on every side and stays clear behind centred text.
// cloud: an oval that fades out from its middle.
withDefaults(defineProps<{ shape?: 'frame' | 'cloud' }>(), { shape: 'frame' })
</script>

<style scoped>
.home-dither {
  --dither-color: var(--docs-accent, var(--ui-text));
  --dither-alpha: 0.22;
  --dither-cell: 5;
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

/* Dots only around the words, never under them: the text sits in a clear oval. */
.home-dither[data-shape='frame'] {
  mask-image:
    radial-gradient(ellipse 42% 46% at 50% 42%, transparent 55%, black 100%),
    radial-gradient(ellipse 62% 80% at 50% 42%, black 30%, transparent 78%);
  mask-composite: intersect;
}

.home-dither[data-shape='cloud'] {
  mask-image: radial-gradient(closest-side, black 35%, transparent 100%);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .home-dither {
    --dither-alpha: 0.15;
  }
}
:root[data-theme='dark'] .home-dither {
  --dither-alpha: 0.15;
}

@media (max-width: 640px) {
  .home-dither[data-shape='frame'] {
    mask-image: linear-gradient(to bottom, black, transparent 30%, transparent 75%, black);
  }
}
</style>
