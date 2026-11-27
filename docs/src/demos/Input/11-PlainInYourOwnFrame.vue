<template>
  <section class="demo">
    <h3>Inside your own frame</h3>
    <p class="note">
      <code>variant="plain"</code> drops Input's whole frame: border, background, padding, hover
      fill and focus ring. Draw the frame yourself around it and anything beside it; keyboard focus
      still rings the input itself.
    </p>
    <form class="frame" @submit.prevent="send">
      <Input v-model="message" variant="plain" placeholder="Add a comment" aria-label="Comment" />
      <Button type="submit" size="sm" :disabled="!message">Send</Button>
    </form>
    <p v-if="sent" class="demo-status">Sent: {{ sent }}</p>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, Input } from 'vael-ui'

const message = shallowRef('')
const sent = shallowRef('')
function send() {
  sent.value = message.value
  message.value = ''
}
</script>

<style scoped>
.frame {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-inline-size: 26rem;
  padding: 0.25rem 0.25rem 0.25rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-surface);
}
.frame:focus-within {
  border-color: var(--ui-primary);
}
.frame > :first-child {
  flex: 1;
}
</style>
