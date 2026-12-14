<template>
  <!-- Both icons, stacked: the prerendered HTML can't know the saved scheme, so CSS picks one until
       the app runs, then each eases between shown and hidden. -->
  <span class="scheme-icon" aria-hidden="true">
    <PhSun class="sun" :size="size" v-animate="{ animate: look(dark, -4), duration: 150 }" />
    <PhMoon
      class="moon"
      :size="size"
      v-animate="{ animate: look(dark === undefined ? undefined : !dark, 4), duration: 150 }"
    />
  </span>
</template>

<script setup lang="ts">
import { PhMoon, PhSun } from '@phosphor-icons/vue'
import { vAnimate } from 'vael-ui/motion'

// The sun shows in dark (the way back to light), the moon in light. `dark` is left out until the
// saved scheme is read: the CSS below keeps picking, so the icon doesn't swap on a reload.
defineProps<{ dark?: boolean; size?: number }>()

// An icon swap: 150 ms both ways, 4 px of travel, 2 px of blur.
const look = (shown: boolean | undefined, away: number) =>
  shown === undefined
    ? undefined
    : shown
      ? { opacity: 1, y: 0, blur: 0 }
      : { opacity: 0, y: away, blur: 2 }
</script>

<style scoped>
.scheme-icon {
  display: inline-grid;
}
.scheme-icon > * {
  grid-area: 1 / 1;
}
/* Until the app runs: the same signals as the page's colours (index.html restores data-theme). */
.sun {
  opacity: 0;
}
:root[data-theme='dark'] .sun {
  opacity: 1;
}
:root[data-theme='dark'] .moon {
  opacity: 0;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .sun {
    opacity: 1;
  }
  :root:not([data-theme='light']) .moon {
    opacity: 0;
  }
}
</style>
