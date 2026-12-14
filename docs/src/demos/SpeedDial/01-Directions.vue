<template>
  <section class="demo speed-dial-demo">
    <h3>Directions: <code>up</code>, <code>left</code> and the four corners</h3>
    <p class="note">
      The actions fan out one after another, 40 ms apart, each coming out of the trigger. A corner
      such as <code>down-right</code> opens a quarter circle, here toward the middle of the box.
      Near an edge of the screen, a dial turns to the side with room.
    </p>
    <div class="speed-dial-row">
      <div class="speed-dial-anchor">
        <SpeedDial
          aria-label="Quick actions, up"
          direction="up"
          :items="items"
          @select="onSelect"
        />
      </div>
      <div class="speed-dial-anchor">
        <SpeedDial
          aria-label="Quick actions, left"
          direction="left"
          :items="items"
          @select="onSelect"
        />
      </div>
    </div>
    <div class="speed-dial-corners">
      <SpeedDial
        v-for="corner in CORNERS"
        :key="corner"
        :class="`speed-dial-corner speed-dial-corner--${corner}`"
        :aria-label="`Quick actions, ${corner}`"
        :direction="corner"
        :items="items"
        @select="onSelect"
      />
    </div>
    <p class="demo-status">Last action: <strong>{{ lastSelected ?? 'none yet' }}</strong></p>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SpeedDial } from 'vael-ui'
import type { SpeedDialCorner, SpeedDialItem } from 'vael-ui'
import { PhChatCircleDots, PhFilePlus, PhImage, PhLink } from '@phosphor-icons/vue'

const CORNERS: SpeedDialCorner[] = ['down-right', 'down-left', 'up-right', 'up-left']

const lastSelected = shallowRef<string | null>(null)
function onSelect(item: SpeedDialItem) {
  lastSelected.value = item.label
}

const items: SpeedDialItem[] = [
  { label: 'New document', value: 'doc', icon: PhFilePlus },
  { label: 'Upload image', value: 'image', icon: PhImage },
  { label: 'Copy link', value: 'link', icon: PhLink },
  { label: 'Start chat', value: 'chat', icon: PhChatCircleDots },
]
</script>

<style scoped>
.speed-dial-row {
  display: flex;
  align-items: center;
  gap: 12rem;
  justify-content: center;
  padding: 12rem 1rem 2rem;
}
/* Too narrow for two dials side by side: stack them at the inline end so
   the leftward fans still have room. */
.speed-dial-demo {
  container-type: inline-size;
}
@container (max-width: 37rem) {
  .speed-dial-row {
    flex-direction: column;
    align-items: flex-end;
    gap: 8rem;
    padding-block-start: 12rem;
  }
}
/* SpeedDial's own actions are position:absolute against its root, each
   instance needs a positioned, appropriately-sized box of its own so
   neighboring dials (and the rest of the page) don't get walked over. */
.speed-dial-anchor {
  position: relative;
  flex-shrink: 0;
  inline-size: 3.5rem;
  block-size: 3.5rem;
}
/* One dial in each corner of the box, each opening toward the middle. */
.speed-dial-corners {
  position: relative;
  inline-size: min(100%, 19rem);
  block-size: 19rem;
  margin: 2rem auto;
  border: 1px dashed var(--ui-border);
  border-radius: var(--ui-radius);
}
.speed-dial-corner {
  position: absolute;
}
.speed-dial-corner--down-right {
  inset-block-start: 1rem;
  inset-inline-start: 1rem;
}
.speed-dial-corner--down-left {
  inset-block-start: 1rem;
  inset-inline-end: 1rem;
}
.speed-dial-corner--up-right {
  inset-block-end: 1rem;
  inset-inline-start: 1rem;
}
.speed-dial-corner--up-left {
  inset-block-end: 1rem;
  inset-inline-end: 1rem;
}
</style>
