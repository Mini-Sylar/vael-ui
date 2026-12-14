<template>
  <div class="glow">
    <span class="light" aria-hidden="true" />
    <slot />
  </div>
</template>

<script setup lang="ts">
// The AI button's light, as on Google's own: under a pointer or focus, a soft glow in the brand's
// colours blooms beneath the pill, in the pill's own shape.
</script>

<style scoped>
.glow {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  border-radius: 999px;
}
.light {
  position: absolute;
  inset: 3px 6px -2px;
  z-index: -1;
  border-radius: inherit;
  background: linear-gradient(90deg, #3a90fd, #0cbb5e 35%, #fec701 65%, #fc413f);
  filter: blur(7px);
  opacity: 0;
  translate: 0 0;
  pointer-events: none;
  transition:
    opacity 200ms ease,
    translate 200ms cubic-bezier(0.23, 1, 0.32, 1);
}
@media (hover: hover) and (pointer: fine) {
  .glow:hover > .light {
    opacity: 0.55;
    translate: 0 3px;
  }
}
.glow:has(:focus-visible) > .light {
  opacity: 0.55;
  translate: 0 3px;
}
@media (prefers-reduced-motion: reduce) {
  .light {
    translate: 0 3px;
    transition: opacity 200ms ease;
  }
}
</style>
