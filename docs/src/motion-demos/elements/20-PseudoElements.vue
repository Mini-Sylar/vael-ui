<template>
  <section class="demo">
    <h3>Pseudo-elements</h3>
    <div class="row">
      <!-- Your CSS draws the button's ::after; its motion plays a ping on it on each press. -->
      <Button class="ping" :motion="ping">Save</Button>

      <!-- Your CSS draws the card's ::before; live values move it, on a spring. -->
      <Card
        class="spot"
        title="Spotlight"
        v-animate="{
          states: {
            active: { '::before': { scale: ['1', '1.4', '1'] } },
          },
          animate: {
            '::before': {
              x: { value: () => x, spring: true },
              y: { value: () => y, spring: true },
            },
          },
        }"
        @pointermove="follow"
      >
        Move the pointer over the card.
      </Card>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, Card } from 'vael-ui'
import type { ButtonMotion } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'

const ping = {
  states: {
    active: {
      root: { '::after': { opacity: [0.25, 0], scale: ['0.6', '1.3'] } },
    },
  },
} satisfies ButtonMotion

// Where the pointer is on the card, in px.
const x = shallowRef(0)
const y = shallowRef(0)
function follow(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  x.value = event.clientX - box.left
  y.value = event.clientY - box.top
}
</script>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2rem;
}
.ping::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: currentColor;
  opacity: 0;
  pointer-events: none;
}
.spot {
  position: relative;
  overflow: hidden;
  inline-size: 16rem;
}
.spot::before {
  content: '';
  position: absolute;
  inset-block-start: -6rem;
  inset-inline-start: -6rem;
  inline-size: 12rem;
  block-size: 12rem;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    color-mix(in oklab, var(--ui-primary) 18%, transparent),
    transparent
  );
  opacity: 0;
  transition: opacity 200ms ease-out;
  pointer-events: none;
}
.spot:hover::before {
  opacity: 1;
}
</style>
