<template>
  <ol ref="el" class="board" :aria-label="t('home.bento.boardLabel')">
    <li v-for="(row, i) in ranked" :key="row.name" v-animate="{ layout: true }" class="board-row">
      <span class="board-rank">{{ i + 1 }}</span>
      <Avatar :name="row.name" size="sm" />
      <span class="board-name">{{ row.name }}</span>
      <AnimatedNumber class="board-score" :value="row.score" />
    </li>
  </ol>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { AnimatedNumber, Avatar } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import { useLiveCard, useTicker } from '../useLiveCard'

const { t } = useI18n()
const rows = shallowRef([
  { name: 'Alex Morgan', score: 1280 },
  { name: 'Sam Taylor', score: 1215 },
  { name: 'Jordan Lee', score: 1190 },
  { name: 'Riley Chen', score: 1140 },
])
const ranked = computed(() => [...rows.value].sort((a, b) => b.score - a.score))

// Every few seconds someone scores, and the rows slide to their new ranks.
const el = useTemplateRef<HTMLElement>('el')
const { active } = useLiveCard(el)
let turn = 3
useTicker(
  () => active.value,
  2200,
  () => {
    const name = ranked.value[turn % 4]!.name
    turn += 3
    rows.value = rows.value.map((r) =>
      r.name === name ? { ...r, score: r.score + 60 + ((turn * 37) % 90) } : r,
    )
  },
)
</script>

<style scoped>
.board {
  display: grid;
  gap: 0.35rem;
  inline-size: min(100%, 15rem);
  margin: 0;
  padding: 0;
  list-style: none;
}

.board-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.6rem;
  border-radius: calc(var(--ui-radius) + 2px);
  background: var(--ui-surface);
  box-shadow: 0 0 0 1px var(--ui-border);
  font-size: 0.8125rem;
}

.board-rank {
  inline-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-muted);
}

.board-name {
  flex: 1;
  min-inline-size: 0;
}

.board-score {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
