<template>
  <section class="demo">
    <h3>Hover card</h3>
    <p class="note">
      <code>open-on-trigger-hover</code> opens it once the pointer rests on the
      <code>#trigger</code> (<code>open-delay</code>, 500 ms) or keyboard focus reaches it, and
      keeps it while the pointer moves onto the panel, so the button inside can be clicked. It
      closes <code>close-delay</code> (300 ms) after the pointer leaves both. For text alone, a
      <code>v-tooltip</code> is lighter.
    </p>
    <p class="line">
      Reviewed by
      <Popover open-on-trigger-hover side="top" align="start" panel-width="16rem">
        <template #trigger>
          <Button variant="link" :motion="false">Ama Mensah</Button>
        </template>
        <div class="card">
          <div class="card-head">
            <Avatar name="Ama Mensah" size="md" />
            <div>
              <p class="card-name">Ama Mensah</p>
              <p class="card-role">Product designer · Accra</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" block>View profile</Button>
        </div>
      </Popover>
      yesterday.
    </p>
  </section>
</template>

<script setup lang="ts">
import { Avatar, Button, Popover } from 'vael-ui'
</script>

<style scoped>
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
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
