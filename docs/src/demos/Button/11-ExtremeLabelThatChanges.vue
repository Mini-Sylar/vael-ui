<template>
  <section class="demo">
    <h3>Extreme: a label that changes with each state</h3>
    <p class="note">
      A button that says what it's doing: Publish, then Publishing…, then Published. The first grows
      and shrinks to each label: the button eases to its new width, the label slides aside for the
      spinner, and <code>AnimatedText</code> crossfades each word. The second keeps the width of its
      longest label: every label, with its icon, is stacked in one grid cell with plain CSS, so
      nothing around it moves. Keep the width in a toolbar or a row of buttons; let it grow where
      the button stands on its own.
    </p>
    <div class="row">
      <Button
        :loading="stage === 'publishing'"
        loader="inline"
        :variant="stage === 'published' ? 'secondary' : 'primary'"
        :class="{ done: stage === 'published' }"
        @click="publish"
      >
        <template v-if="stage === 'published'" #leading>
          <PhCheck :size="14" weight="bold" aria-hidden="true" />
        </template>
        <AnimatedText :value="labels[stage]" />
      </Button>
      <Button variant="secondary" :aria-busy="stage === 'publishing' || undefined" @click="publish">
        <span class="stack">
          <span
            v-for="(label, key) in labels"
            :key="key"
            :class="{ shown: key === stage }"
            :aria-hidden="key !== stage || undefined"
          >
            <template v-if="key === 'publishing'">
              <!-- Spins only while it shows; otherwise its 1em is held so the width stays. -->
              <Loader v-if="stage === 'publishing'" />
              <span v-else class="icon-room" />
            </template>
            <PhCheck v-else-if="key === 'published'" :size="14" weight="bold" />
            {{ label }}
          </span>
        </span>
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { PhCheck } from '@phosphor-icons/vue'
import { AnimatedText, Button, Loader } from 'vael-ui'

type Stage = 'idle' | 'publishing' | 'published'
const labels: Record<Stage, string> = {
  idle: 'Publish',
  publishing: 'Publishing…',
  published: 'Published',
}
const stage = shallowRef<Stage>('idle')
let timer: ReturnType<typeof setTimeout> | undefined

async function publish() {
  if (stage.value !== 'idle') return
  stage.value = 'publishing'
  await new Promise((resolve) => setTimeout(resolve, 1400))
  stage.value = 'published'
  clearTimeout(timer)
  timer = setTimeout(() => (stage.value = 'idle'), 2000)
}
</script>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.done {
  color: var(--ui-success, #15803d);
}

/* Every label in one cell: the cell is as wide as the longest, only the current one shows. */
.stack {
  display: inline-grid;
}

.stack > span {
  display: inline-flex;
  grid-area: 1 / 1;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  visibility: hidden;
}

.icon-room {
  inline-size: 1em;
}

.stack > .shown {
  visibility: visible;
}
</style>
