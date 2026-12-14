<template>
  <div class="frame">
    <ScrollArea class="app" aria-label="Quests">
      <header class="top">
        <p class="logo"><PhSparkle weight="fill" /> Sprout</p>
        <div class="pills">
          <span class="pill streak"><PhFire weight="fill" /> {{ streak }} day streak</span>
          <span class="pill gems"
            ><PhDiamond weight="fill" /> <AnimatedNumber :value="gems"
          /></span>
        </div>
        <Avatar name="Sam Taylor" size="sm" />
      </header>

      <div class="board">
        <Card class="level">
          <div class="level-row">
            <div>
              <p class="kicker">Level 7 · Sprout</p>
              <h3>{{ xp }} / 500 XP</h3>
            </div>
            <span class="badge-big" aria-hidden="true"><PhPlant weight="fill" /></span>
          </div>
          <Progress :value="xp" :max="500" label="Experience to level 8" variant="success" />
          <p class="hint">{{ 500 - xp }} XP to Level 8. Finish today’s quests!</p>
        </Card>

        <Card title="Reminders" class="reminders">
          <div class="switches">
            <Switch v-model="morning" label="Morning nudge at 8:00" />
            <Switch v-model="sounds" label="Happy sounds" />
          </div>
          <Message v-if="claimed" variant="success"
            >You got {{ claimed }}! Keep the streak going.</Message
          >
        </Card>

        <Card title="Today’s quests" class="quests">
          <ul class="quest-list">
            <li v-for="quest in quests" :key="quest.id" :class="{ done: done.includes(quest.id) }">
              <Checkbox v-model="done" :value="quest.id" :label="quest.label" />
              <span class="reward">+{{ quest.xp }} XP</span>
            </li>
          </ul>
        </Card>

        <Card title="Pick a reward" class="rewards">
          <RadioGroup v-model="reward" aria-label="Reward" class="reward-grid">
            <Radio
              v-for="item in rewards"
              :key="item.value"
              :value="item.value"
              :label="item.label"
            >
              <span class="reward-emoji" aria-hidden="true">{{ item.emoji }}</span>
              {{ item.label }} <span class="cost">{{ item.cost }} gems</span>
            </Radio>
          </RadioGroup>
          <Button block class="claim" :disabled="!reward" @click="claim">Claim reward</Button>
        </Card>

        <Card title="Friends this week" class="league">
          <DataTable :data="league" row-key="name" size="sm">
            <template #columns="{ Column }">
              <component :is="Column" field="rank" label="#" width="3rem" />
              <component :is="Column" field="name" label="Friend" fill>
                <template #cell="{ row }">
                  <span class="friend"><Avatar :name="row.name" size="sm" /> {{ row.name }}</span>
                </template>
              </component>
              <component :is="Column" field="xp" label="XP" />
            </template>
          </DataTable>
        </Card>
      </div>
    </ScrollArea>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import {
  AnimatedNumber,
  Avatar,
  Button,
  Card,
  Checkbox,
  DataTable,
  Message,
  Progress,
  Radio,
  RadioGroup,
  ScrollArea,
  Switch,
} from 'vael-ui'
import { PhDiamond, PhFire, PhPlant, PhSparkle } from '@phosphor-icons/vue'

// A habit game: chunky cards, bright rewards, and numbers that count up when you win.
const quests = [
  { id: 1, label: 'Drink 6 glasses of water', xp: 20 },
  { id: 2, label: 'Walk 5,000 steps', xp: 40 },
  { id: 3, label: 'Read for 15 minutes', xp: 30 },
  { id: 4, label: 'Tidy your desk', xp: 10 },
]
const done = shallowRef([1])
const base = 340
const xp = computed(() =>
  quests.filter((quest) => done.value.includes(quest.id)).reduce((sum, q) => sum + q.xp, base),
)
const streak = 12
const gems = shallowRef(860)

const rewards = [
  { value: 'freeze', label: 'Streak freeze', emoji: '🧊', cost: 200 },
  { value: 'outfit', label: 'Party hat', emoji: '🎉', cost: 350 },
  { value: 'double', label: 'Double XP hour', emoji: '⚡', cost: 500 },
]
const reward = shallowRef<string | null>('freeze')
const claimed = shallowRef('')
const claim = () => {
  const item = rewards.find((r) => r.value === reward.value)
  if (!item || gems.value < item.cost) return
  gems.value -= item.cost
  claimed.value = item.label.toLowerCase()
}

const league = [
  { rank: 1, name: 'Riley Chen', xp: 1240 },
  { rank: 2, name: 'Sam Taylor', xp: 1105 },
  { rank: 3, name: 'Jordan Lee', xp: 980 },
  { rank: 4, name: 'Alex Morgan', xp: 760 },
]
const morning = shallowRef(true)
const sounds = shallowRef(true)
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background:
    radial-gradient(circle at 12% 18%, var(--ui-muted) 0 6rem, transparent 6rem),
    radial-gradient(
      circle at 92% 70%,
      color-mix(in oklch, var(--ui-warning) 18%, transparent) 0 8rem,
      transparent 8rem
    ),
    var(--ui-background);
}
.top {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.5rem;
}
.logo {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin: 0 auto 0 0;
  color: var(--ui-primary);
  font-size: 1.5rem;
  font-weight: 800;
}
.pills {
  display: flex;
  gap: 0.5rem;
}
.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.75rem;
  border: 2.5px solid var(--ui-text);
  border-radius: 999px;
  background: var(--ui-surface);
  box-shadow: 0 3px 0 var(--ui-text);
  font-weight: 800;
}
.streak svg {
  color: #ff7a1a;
}
.gems svg {
  color: #2f9bff;
}
.board {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 1.25rem;
  padding: 0.5rem 1.5rem 2rem;
}
.level {
  grid-column: span 4;
}
.reminders {
  grid-column: span 2;
}
.quests {
  grid-column: span 3;
}
.rewards {
  grid-column: span 3;
}
.league {
  grid-column: span 6;
}
.level-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-end: 0.75rem;
}
.kicker {
  margin: 0;
  color: var(--ui-text-muted);
  font-weight: 700;
}
.level h3 {
  margin: 0.125rem 0 0;
  font-size: 1.75rem;
  font-weight: 800;
}
.badge-big {
  display: grid;
  place-items: center;
  inline-size: 3.5rem;
  aspect-ratio: 1;
  border: 2.5px solid var(--ui-text);
  border-radius: 1rem;
  background: #a6f08a;
  box-shadow: 0 4px 0 var(--ui-text);
  color: #1b5e20;
  font-size: 1.75rem;
  transform: rotate(-6deg);
}
.hint {
  margin: 0.5rem 0 0;
  color: var(--ui-text-muted);
  font-weight: 600;
}
.quest-list {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.quest-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.quest-list li.done :deep(label) {
  text-decoration: line-through;
  text-decoration-thickness: 2px;
  color: var(--ui-text-muted);
}
.reward {
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  background: var(--ui-muted);
  color: var(--ui-primary);
  font-size: 0.8125rem;
  font-weight: 800;
  white-space: nowrap;
}
.reward-grid {
  display: grid;
  gap: 0.5rem;
}
.reward-emoji {
  margin-inline-end: 0.25rem;
}
.cost {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
.claim {
  margin-block-start: 1rem;
}
.friend {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.switches {
  display: grid;
  gap: 0.75rem;
  margin-block-end: 0.75rem;
}

@container (max-width: 52rem) {
  .board > * {
    grid-column: 1 / -1;
  }
  .pills .gems {
    display: none;
  }
}
</style>
