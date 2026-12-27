<template>
  <!-- `.fixed` keeps both sides faded, for a row that moves without scrolling. -->
  <div v-scroll-mask.x.fixed class="marquee">
    <div
      v-animate="{
        animate: {
          x: { value: ['0%', '-50%'], duration: 24000, easing: 'linear', repeat: Infinity },
        },
      }"
      class="belt"
    >
      <span
        v-for="(tag, i) in [...tags, ...tags]"
        :key="i"
        class="tag"
        :aria-hidden="i >= tags.length"
      >
        {{ tag }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { vScrollMask } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'

const tags = ['Design', 'Engineering', 'Product', 'Support', 'Finance', 'Legal', 'People', 'Sales']
</script>

<style scoped>
.marquee {
  --fade-size: 15%;
  max-inline-size: 22rem;
  overflow: hidden;
}
.belt {
  display: flex;
  inline-size: max-content;
}
.tag {
  margin-inline-end: 0.5rem;
  flex: none;
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  font-size: 0.8125rem;
}
</style>
