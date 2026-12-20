<template>
  <section class="demo">
    <h3>Hover card</h3>
    <p class="note">
      <code>open-on-trigger-hover</code> opens it once the pointer rests on the
      <code>#trigger</code> (<code>open-delay</code>, 500 ms) or keyboard focus reaches it, and
      keeps it while the pointer moves onto the panel, so the button inside can be clicked. It
      closes <code>close-delay</code> (300 ms) after the pointer leaves both. Hover cards act as one
      group, as tooltips do: while one shows, the next opens without the wait and the first closes.
      The names use <code>HoverCard.vue</code>, a Popover to copy into your app that glides the card
      from one name to the next. For text alone, a <code>v-tooltip</code> is lighter.
    </p>
    <p class="line">
      Reviewed by
      <span v-for="(person, i) in people" :key="person.name" class="person">
        <HoverCard panel-width="16rem">
          <template #trigger>
            <Button variant="link" :motion="false" class="name">{{ person.name }}</Button>
          </template>
          <div class="card">
            <div class="card-head">
              <Avatar :name="person.name" size="md" />
              <div>
                <p class="card-name">{{ person.name }}</p>
                <p class="card-role">{{ person.role }}</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" block>View profile</Button>
          </div>
        </HoverCard>
        <template v-if="i < people.length - 1">,</template>
      </span>
      yesterday.
    </p>
  </section>
</template>

<script setup lang="ts">
import { Avatar, Button } from 'vael-ui'
import HoverCard from './HoverCard.vue'

const people = [
  { name: 'Alex Morgan', role: 'Product designer · Lisbon' },
  { name: 'Sam Taylor', role: 'Engineer · Toronto' },
  { name: 'Jordan Lee', role: 'Research lead · London' },
]
</script>

<style scoped>
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
}

.person {
  display: inline-flex;
  align-items: baseline;
}

.name {
  padding-inline: 0;
}

.card {
  display: grid;
  gap: 0.75rem;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.card-name {
  margin: 0;
  font-weight: 600;
}

.card-role {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
</style>
