<template>
  <section class="demo">
    <h3>Inside your own frame</h3>
    <p class="note">
      <code>#start</code> and <code>#end</code> add to the field's own line. When the frame holds
      more than that, like this comment box with its actions on a row below,
      <code>variant="plain"</code> drops Input's whole frame: border, background, padding, hover
      fill and focus ring. Draw one frame around everything; keyboard focus still rings the input.
    </p>
    <form class="frame" @submit.prevent="send">
      <Input v-model="message" variant="plain" placeholder="Add a comment" aria-label="Comment" />
      <div class="actions">
        <Button type="button" variant="ghost" size="sm" icon aria-label="Attach a file">
          <PhPaperclip weight="bold" />
        </Button>
        <Button type="button" variant="ghost" size="sm" icon aria-label="Mention someone">
          <PhAt weight="bold" />
        </Button>
        <Button type="submit" size="sm" class="send" :disabled="!message">Send</Button>
      </div>
    </form>
    <p v-if="sent" class="demo-status">Sent: {{ sent }}</p>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { PhAt, PhPaperclip } from '@phosphor-icons/vue'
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
  display: grid;
  gap: 0.25rem;
  max-inline-size: 26rem;
  padding: 0.5rem 0.5rem 0.5rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) + 0.25rem);
  background: var(--ui-surface);
}
.frame:focus-within {
  border-color: var(--ui-primary);
}
.actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-inline-start: -0.25rem;
}
.send {
  margin-inline-start: auto;
}
</style>
