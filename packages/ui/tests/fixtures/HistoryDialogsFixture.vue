<template>
  <button data-testid="open-a" @click="openA = true">Open A</button>
  <button data-testid="reopen-a" @click="reopenA">Reopen A</button>
  <button data-testid="leave-a" @click="leaveA">Leave A</button>
  <output data-testid="state-a">{{ openA ? 'open' : 'closed' }}</output>
  <output data-testid="state-b">{{ openB ? 'open' : 'closed' }}</output>

  <Dialog v-model:open="openA" aria-label="Outer" close-on-history-back>
    <button data-testid="open-b" @click="openB = true">Open B</button>
    <button data-testid="go-later" @click="goLater">Go</button>
    <button data-testid="done-a" @click="openA = false">Done</button>
    <Dialog v-model:open="openB" aria-label="Inner" close-on-history-back>
      <p>Inner</p>
    </Dialog>
  </Dialog>
</template>

<script setup lang="ts">
import { nextTick, shallowRef } from 'vue'
import Dialog from '../../src/components/Dialog/Dialog.vue'

const openA = shallowRef(false)
const openB = shallowRef(false)

// Closes A and changes page in the same go, as a router does once its guards resolve.
async function leaveA() {
  openA.value = false
  await nextTick()
  history.pushState({ page: 'elsewhere' }, '')
}

// A link in A whose page still has to load, as a router handles it: A closes now, the page is
// pushed later, and a popstate in between (a back() landing) cancels it, as vue-router's does.
function goLater() {
  let cancelled = false
  const cancel = () => (cancelled = true)
  window.addEventListener('popstate', cancel)
  openA.value = false
  setTimeout(() => {
    window.removeEventListener('popstate', cancel)
    if (!cancelled) history.pushState({ page: 'loaded later' }, '')
  }, 300)
}

// Closes A, then reopens it before the async history.back() from the close has landed.
async function reopenA() {
  openA.value = false
  await nextTick()
  setTimeout(() => (openA.value = true))
}
</script>
