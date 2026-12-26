<template>
  <section class="demo">
    <h3>Your own data</h3>
    <p class="note">
      <code>data</code> carries anything of yours to the default slot, as <code>entry.data</code>.
      Here it's who wrote and what they said, so the toast can draw them.
    </p>
    <div ref="frame" class="frame">
      <Button @click="receive">Receive a message</Button>
      <Toaster name="messages" aria-label="Messages" :container="frame">
        <template #default="{ entry, dismiss }">
          <Avatar :name="messageOf(entry).from" size="sm" />
          <div class="message">
            <strong>{{ entry.title }}</strong>
            <span>{{ messageOf(entry).text }}</span>
          </div>
          <Button size="sm" variant="ghost" @click="dismiss">Close</Button>
        </template>
      </Toaster>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Avatar, Button, Toaster, toast } from 'vael-ui'
import type { ToastEntry } from 'vael-ui'

interface Message {
  from: string
  text: string
}

const frame = useTemplateRef<HTMLElement>('frame')
const inbox: Message[] = [
  { from: 'Sam Taylor', text: 'Lunch at one?' },
  { from: 'Jordan Lee', text: 'The photos are in the shared folder.' },
  { from: 'Riley Chen', text: 'Running ten minutes late.' },
]
let next = 0

function receive() {
  const message = inbox[next++ % inbox.length]!
  toast(message.from, { toaster: 'messages', data: message })
}
const messageOf = (entry: ToastEntry) => entry.data as Message
</script>

<style scoped>
.frame {
  position: relative;
  min-block-size: 16rem;
  padding: 1rem;
  border: 1px dashed var(--ui-border);
  border-radius: var(--ui-radius);
  overflow: hidden;
}

.message {
  display: grid;
  flex: 1;
  min-inline-size: 0;
  font-size: var(--ui-font-size);
  line-height: 1.4;
}

.message span {
  color: var(--ui-text-muted);
}
</style>
