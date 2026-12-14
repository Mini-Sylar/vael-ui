<template>
  <div class="frame">
    <div class="app">
      <aside class="shelf" aria-label="Notes">
        <div class="shelf-head">
          <h3>Notes</h3>
          <Button size="sm" aria-label="New note" @click="add">
            <PhPlus weight="bold" />
          </Button>
        </div>
        <Input
          v-model="query"
          type="search"
          size="sm"
          placeholder="Search"
          aria-label="Search notes"
        >
          <template #start><PhMagnifyingGlass /></template>
        </Input>
        <ul class="list">
          <li v-for="note in found" :key="note.id">
            <Button
              variant="ghost"
              block
              :ui="{ root: 'note-row' }"
              :pressed="note.id === openId"
              @update:pressed="(on) => on && (openId = note.id)"
            >
              <span class="row">
                <span class="row-title">{{ note.title }}</span>
                <span class="row-when">{{ note.when }}</span>
              </span>
            </Button>
          </li>
        </ul>
      </aside>

      <main class="desk">
        <article class="paper" :aria-label="current.title">
          <header class="paper-head">
            <time>{{ current.when }}</time>
            <Button size="sm" variant="secondary" @click="shared = !shared">
              {{ shared ? 'Shared' : 'Share' }}
            </Button>
          </header>
          <Textarea
            v-model="current.body"
            variant="plain"
            :aria-label="current.title"
            spellcheck="false"
            :ui="{ root: 'sheet', textarea: 'lines' }"
          />
        </article>

        <section class="player" aria-label="Now playing">
          <div class="cover" aria-hidden="true"><PhVinylRecord :size="56" /></div>
          <div class="track">
            <p class="song">{{ track.title }}</p>
            <p class="artist">{{ track.artist }}</p>
            <div class="scrub">
              <span>{{ clock(position) }}</span>
              <Slider
                v-model="position"
                :max="track.length"
                :value-text="clock"
                aria-label="Position"
              />
              <span>-{{ clock(track.length - position) }}</span>
            </div>
          </div>
          <div class="transport">
            <Button icon variant="secondary" aria-label="Previous"
              ><PhSkipBack weight="fill"
            /></Button>
            <Button icon :aria-label="playing ? 'Pause' : 'Play'" @click="playing = !playing">
              <PhPause v-if="playing" weight="fill" />
              <PhPlay v-else weight="fill" />
            </Button>
            <Button icon variant="secondary" aria-label="Next"
              ><PhSkipForward weight="fill"
            /></Button>
          </div>
          <div class="volume">
            <Knob v-model="volume" size="sm" aria-label="Volume" :value-text="(v) => `${v}%`" />
            <span>Volume</span>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef } from 'vue'
import { Button, Input, Knob, Slider, Textarea } from 'vael-ui'
import {
  PhMagnifyingGlass,
  PhPause,
  PhPlay,
  PhPlus,
  PhSkipBack,
  PhSkipForward,
  PhVinylRecord,
} from '@phosphor-icons/vue'

// A notebook and a record player: things that look like the objects they stand in for.
const notes = reactive([
  {
    id: 1,
    title: 'Groceries',
    when: '9:12',
    body: 'Groceries\n\nOat milk\nLemons\nSourdough\nBasil\nCoffee beans — the dark roast',
  },
  {
    id: 2,
    title: 'Trip to the coast',
    when: 'Yesterday',
    body: 'Trip to the coast\n\nLeave Friday after work.\nPack the camera and the blue jacket.\nBook the place by the lighthouse.',
  },
  {
    id: 3,
    title: 'Gift ideas',
    when: 'Tuesday',
    body: 'Gift ideas\n\nSam — a field notebook\nRiley — the jazz record\nJordan — pottery class',
  },
  {
    id: 4,
    title: 'Books to read',
    when: '28 Nov',
    body: 'Books to read\n\nThe Overstory\nPiranesi\nA Psalm for the Wild-Built',
  },
])
const openId = shallowRef(1)
const current = computed(() => notes.find((note) => note.id === openId.value) ?? notes[0]!)
const query = shallowRef('')
const found = computed(() =>
  notes.filter((note) => note.body.toLowerCase().includes(query.value.toLowerCase())),
)
const add = () => {
  const id = Math.max(...notes.map((note) => note.id)) + 1
  notes.unshift({ id, title: 'New note', when: 'Now', body: 'New note\n\n' })
  openId.value = id
}
const shared = shallowRef(false)

const track = { title: 'Harbour Lights', artist: 'The Evening Arcade', length: 214 }
const position = shallowRef(73)
const playing = shallowRef(false)
const volume = shallowRef(60)
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
}
/* Stitched leather down the side, lit from above. */
.shelf {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 0.75rem;
  padding: 1rem 0.75rem;
  background:
    radial-gradient(circle at 30% 20%, rgb(255 255 255 / 0.08), transparent 60%),
    linear-gradient(#7a5236, #5b3a24);
  box-shadow:
    inset -1px 0 0 rgb(0 0 0 / 0.4),
    inset -6px 0 0 -4px rgb(255 230 200 / 0.25);
  color: #f6ead8;
}
.shelf-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.shelf h3 {
  margin: 0;
  font-size: 1.25rem;
  text-shadow: 0 -1px 0 rgb(0 0 0 / 0.5);
}
.list {
  display: grid;
  align-content: start;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: auto;
}
.shelf :deep(.note-row) {
  justify-content: space-between;
  color: inherit;
  --ui-button-bg: transparent;
}
.shelf :deep(.note-row[aria-pressed='true']) {
  --ui-button-bg: rgb(0 0 0 / 0.25);
  box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.4);
}
.row {
  display: flex;
  flex: 1;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}
.row-when {
  opacity: 0.7;
  font-size: 0.75rem;
}
.desk {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 1rem;
  min-inline-size: 0;
  padding: 1.25rem;
  background: var(--ui-background);
}
/* Yellow legal paper: blue rules, a red margin, a soft shadow off the desk. */
.paper {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-block-size: 0;
  border-radius: 3px;
  background: #fdf6c8;
  box-shadow:
    0 1px 1px rgb(0 0 0 / 0.15),
    0 8px 20px -6px rgb(0 0 0 / 0.35);
  color: #2b2b2b;
}
.paper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 1rem 0.5rem 3.5rem;
  border-block-end: 1px solid #e3c86f;
  font-size: 0.8125rem;
  color: #7a6a3a;
}
.sheet {
  min-block-size: 0;
}
/* The rules are the page's, not the text's: they run to the bottom and scroll with it. */
.paper :deep(.sheet) {
  display: block;
  block-size: 100%;
  padding: 0;
  overflow: auto;
  background:
    linear-gradient(
      90deg,
      transparent 2.75rem,
      #e8a3a3 2.75rem,
      #e8a3a3 calc(2.75rem + 1px),
      transparent calc(2.75rem + 1px)
    ),
    repeating-linear-gradient(
      transparent 0 calc(1.75rem - 1px),
      #b9cfe8 calc(1.75rem - 1px) 1.75rem
    );
  background-attachment: local;
}
.paper :deep(.lines) {
  inline-size: 100%;
  min-block-size: 100%;
  padding: 0 1rem 0 3.5rem;
  border: 0;
  outline: none;
  resize: none;
  overflow: hidden;
  background: transparent;
  color: inherit;
  font:
    1.125rem / 1.75rem 'Marker Felt',
    'Noteworthy',
    'Comic Neue',
    cursive;
}
/* Paper shows no focus ring: the caret is the cue. */
.paper :deep(.lines),
.paper :deep(.lines:focus-visible) {
  outline: none;
  box-shadow: none;
}
/* The player: brushed metal with an engraved screen. */
.player {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 1.25rem;
  padding: 1rem 1.25rem;
  border-radius: 12px;
  background:
    repeating-linear-gradient(90deg, rgb(255 255 255 / 0.05) 0 1px, transparent 1px 3px),
    linear-gradient(#e9e9e9, #bdbdbd);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.9),
    0 2px 4px rgb(0 0 0 / 0.35);
  color: #2b2b2b;
}
.cover {
  display: grid;
  place-items: center;
  inline-size: 4.5rem;
  aspect-ratio: 1;
  border-radius: 6px;
  background: linear-gradient(135deg, #2c3e50, #111);
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.5);
  color: #d4af37;
}
.track {
  display: grid;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  background: linear-gradient(#d7e3c8, #b9c9a6);
  color: #1f2a14;
  box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.45);
  text-shadow: 0 1px 0 rgb(255 255 255 / 0.5);
}
.song,
.artist {
  margin: 0;
}
.song {
  font-weight: 700;
}
.artist {
  font-size: 0.8125rem;
}
.scrub {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.transport {
  display: flex;
  gap: 0.5rem;
}
.volume {
  display: grid;
  justify-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  text-shadow: 0 1px 0 rgb(255 255 255 / 0.7);
}

@container (max-width: 52rem) {
  .app {
    grid-template-columns: minmax(0, 1fr);
  }
  .shelf {
    display: none;
  }
  .player {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .cover,
  .volume {
    display: none;
  }
}
</style>
