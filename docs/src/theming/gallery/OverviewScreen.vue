<template>
  <div class="screen">
    <header class="head">
      <div>
        <h3>Good morning, Alex</h3>
        <p class="muted">
          Four rooms are booked today. <Kbd>⌘</Kbd><Kbd>K</Kbd> searches everything.
        </p>
      </div>
      <div class="actions">
        <ButtonGroup v-model="range" aria-label="Range" :allow-empty="false">
          <Button variant="outline" size="sm" value="day">Day</Button>
          <Button variant="outline" size="sm" value="week">Week</Button>
          <Button variant="outline" size="sm" value="month">Month</Button>
        </ButtonGroup>
        <SplitButton
          :items="newItems"
          trigger-label="More booking options"
          align="end"
          @click="$emit('book')"
        >
          New booking
        </SplitButton>
      </div>
    </header>

    <Message
      v-if="notice"
      variant="warning"
      title="Two invoices are overdue"
      closable
      @close="notice = false"
    >
      Sam Taylor and The Quiet Hours owe $640 between them.
      <template #actions>
        <Button size="sm" variant="outline">Send reminders</Button>
      </template>
    </Message>

    <div class="stats">
      <Card class="stat hero">
        <p class="muted">Revenue this week</p>
        <AnimatedNumber
          :value="4820"
          :format="{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }"
          class="figure big"
        />
        <div class="note">
          <Tag variant="success">+12% on last week</Tag>
          <Rating :model-value="4.5" allow-half readonly aria-label="Average rating, 4.5 of 5" />
          <span class="muted">126 reviews</span>
        </div>
      </Card>
      <Card class="stat">
        <p class="muted">Bookings</p>
        <AnimatedNumber :value="38" class="figure" />
        <Tag variant="warning">6 pending</Tag>
      </Card>
      <Card class="stat">
        <p class="muted">Utilisation</p>
        <Knob v-model="utilisation" size="md" aria-label="Utilisation" />
      </Card>
    </div>

    <div class="grid">
      <Card title="Room usage" description="This week, 72 of 100 hours booked.">
        <Progress :value="usage" label="Hours" value-text="72 of 100" />
        <div class="chips">
          <Chip
            v-for="room in rooms"
            :key="room"
            :label="room"
            removable
            @remove="rooms = rooms.filter((r) => r !== room)"
          />
        </div>
        <Separator />
        <div class="people">
          <AvatarGroup :overflow-count="2">
            <Avatar name="Alex Morgan" />
            <Avatar name="Sam Taylor" />
            <Avatar name="Jordan Lee" />
            <Avatar name="Riley Chen" />
          </AvatarGroup>
          <span class="muted">On site now</span>
        </div>
      </Card>

      <Card title="Calendar">
        <!-- The calendar is as wide as its month: the card centres it. -->
        <div class="calendar">
          <Calendar v-model="day" locale="en-US" />
        </div>
      </Card>

      <Card title="Today">
        <Timeline :items="today" :current="1">
          <template #opposite="{ item }">{{ item.time }}</template>
          <template #item="{ item }">
            <p class="title">{{ item.label }}</p>
            <p class="muted">{{ item.note }}</p>
          </template>
        </Timeline>
      </Card>

      <Card title="To do" description="Drag to reorder.">
        <Sortable v-model:items="tasks" item-key="id" label-key="title">
          <template #item="{ item }">
            <div class="task">
              <span class="title">{{ item.title }}</span>
              <Tag :variant="item.variant" size="sm">{{ item.stage }}</Tag>
            </div>
          </template>
        </Sortable>
      </Card>

      <Card title="Set up your studio">
        <Stepper v-model="step" :items="steps" orientation="vertical" />
        <div class="foot">
          <Button size="sm" variant="ghost" :disabled="step === 0" @click="step--">Back</Button>
          <Button size="sm" :disabled="step === steps.length - 1" @click="step++">Next</Button>
        </div>
      </Card>

      <Card title="Activity">
        <ScrollArea class="feed" aria-label="Activity">
          <ul class="list">
            <li v-for="entry in activity" :key="entry">{{ entry }}</li>
          </ul>
        </ScrollArea>
        <p class="status"><Loader size="1rem" /> Syncing with your calendar…</p>
      </Card>

      <Card title="Files">
        <Tree v-model="file" :items="files" :filterable="false" aria-label="Files" />
        <div class="skeleton" aria-hidden="true">
          <Skeleton variant="circle" class="dot" />
          <div class="lines">
            <Skeleton variant="text" class="line" />
            <Skeleton variant="text" class="line short" />
          </div>
        </div>
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  AnimatedNumber,
  Avatar,
  AvatarGroup,
  Button,
  ButtonGroup,
  Calendar,
  Card,
  Chip,
  Kbd,
  Knob,
  Loader,
  Message,
  Progress,
  Rating,
  ScrollArea,
  Separator,
  Skeleton,
  SplitButton,
  Sortable,
  Stepper,
  Tag,
  Timeline,
  Tree,
} from 'vael-ui'
import type { MenuEntry } from 'vael-ui'
import { PhArrowsClockwise, PhClockCountdown, PhProhibit } from '@phosphor-icons/vue'

defineEmits<{ book: [] }>()

const range = shallowRef('week')
const notice = shallowRef(true)
const newItems: MenuEntry[] = [
  { label: 'Recurring', icon: PhArrowsClockwise },
  { label: 'Hold for 24 hours', icon: PhClockCountdown },
  { label: 'Block time off', icon: PhProhibit },
]
const utilisation = shallowRef(72)
const usage = [
  { value: 38, label: 'Live room' },
  { value: 22, label: 'Control room' },
  { value: 12, label: 'Vocal booth' },
]
const rooms = shallowRef(['Live room', 'Control room', 'Vocal booth'])
const day = shallowRef<Date | null>(new Date(2026, 9, 14))
const today = [
  { label: 'Soundcheck', note: 'Live room · Sam Taylor', time: '10:00' },
  { label: 'Vocal tracking', note: 'Vocal booth · Jordan Lee', time: '13:30' },
  { label: 'Mix review', note: 'Control room · Riley Chen', time: '16:00' },
]
const tasks = shallowRef([
  { id: 't1', title: 'Confirm Friday’s load-in', stage: 'Today', variant: 'warning' as const },
  { id: 't2', title: 'Send the Quiet Hours invoice', stage: 'Done', variant: 'success' as const },
  { id: 't3', title: 'Restring the house guitars', stage: 'Next', variant: 'primary' as const },
  { id: 't4', title: 'Renew the PRS licence', stage: 'Backlog', variant: 'muted' as const },
])
const step = shallowRef(1)
const steps = [
  { label: 'Add your rooms', description: 'Three rooms' },
  { label: 'Set your rates', description: 'Per hour' },
  { label: 'Take a payment', description: 'Card or invoice' },
]
const activity = [
  'Sam Taylor booked the Vocal booth',
  'Invoice #1042 was paid',
  'Jordan Lee moved Tuesday’s session',
  'Riley Chen cancelled Thursday',
  'Two hours added to the Live room',
  'The Quiet Hours left a 5-star review',
]
const file = shallowRef('rider')
const files = [
  {
    label: 'Riders',
    value: 'riders',
    children: [
      { label: 'Quiet Hours rider.pdf', value: 'rider' },
      { label: 'Stage plot.png', value: 'plot' },
    ],
  },
  { label: 'Rate card.pdf', value: 'rates' },
]
</script>

<style scoped>
.screen {
  display: grid;
  gap: 1.25rem;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
h3 {
  margin: 0;
  font-size: 1.5rem;
  text-wrap: balance;
}
p {
  margin: 0;
}
.muted {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  text-wrap: pretty;
}
.title {
  font-size: 0.875rem;
  font-weight: 500;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
}
.hero {
  grid-column: span 2;
}
.big {
  font-size: 2.75rem;
  line-height: 1;
}
.note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
@container (max-width: 44rem) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hero {
    grid-column: 1 / -1;
  }
}
.stat :deep(.ui-card-body) {
  display: grid;
  gap: 0.5rem;
  justify-items: start;
  align-content: start;
}
.figure {
  font-size: 1.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 1rem;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin-block-start: 0.875rem;
}
.people {
  display: flex;
  margin-block-start: 0.875rem;
  align-items: center;
  gap: 0.75rem;
}
.task {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  inline-size: 100%;
}
.foot {
  display: flex;
  justify-content: space-between;
  margin-block-start: 0.75rem;
}
.feed {
  block-size: 9rem;
}
.list {
  display: grid;
  gap: 0.625rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.8125rem;
}
.status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-block-start: 0.75rem;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
.skeleton {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-block-start: 1rem;
}
.dot {
  flex: none;
  inline-size: 2rem;
  block-size: 2rem;
}
.lines {
  display: grid;
  flex: 1;
  gap: 0.5rem;
}
.line {
  block-size: 0.625rem;
}
.short {
  inline-size: 60%;
}
.calendar {
  display: grid;
  justify-items: center;
}
</style>
