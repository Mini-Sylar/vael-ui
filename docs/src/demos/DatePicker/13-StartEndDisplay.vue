<template>
  <section class="demo">
    <h3>An icon, a styled date and a countdown</h3>
    <p class="note">
      <code>#start</code> and <code>#end</code> put content inside the field's frame, and the
      calendar button stays last. <code>#display</code> draws the field's text yourself, with the
      picked date as <code>selected</code>, so an overdue date turns red. Typing still works: the
      field underneath keeps the caret and the text. Pick a day before today to see it.
    </p>
    <DatePicker
      v-model="due"
      :locale="currentLocale"
      aria-label="Due date"
      placeholder="Set a due date"
      class="due"
    >
      <template #start>
        <PhFlag :size="16" aria-hidden="true" />
      </template>
      <template #display="{ value, placeholder, selected }">
        <span v-if="!value" class="ghost">{{ placeholder }}</span>
        <span v-else :class="{ overdue: isOverdue(selected) }">{{ value }}</span>
      </template>
      <template #end>
        <span v-if="countdown" class="countdown">{{ countdown }}</span>
      </template>
    </DatePicker>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhFlag } from '@phosphor-icons/vue'
import { DatePicker } from 'vael-ui'
import type { CalendarRange } from 'vael-ui'

const { locale } = useI18n()
const currentLocale = computed(() => locale.value)

const DAY = 86_400_000
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const today = startOfDay(new Date())
const due = shallowRef<Date | null>(new Date(today.getTime() + 3 * DAY))

const daysFromToday = (date: Date) =>
  Math.round((startOfDay(date).getTime() - today.getTime()) / DAY)
const isOverdue = (selected: Date | CalendarRange | null) =>
  selected instanceof Date && daysFromToday(selected) < 0

// "in 3 days", "yesterday", in the page's language.
const countdown = computed(() => {
  if (!due.value) return ''
  const format = new Intl.RelativeTimeFormat(currentLocale.value, { numeric: 'auto' })
  return format.format(daysFromToday(due.value), 'day')
})
</script>

<style scoped>
.due {
  max-inline-size: 20rem;
}
.ghost {
  color: var(--ui-text-muted);
}
.overdue {
  color: var(--ui-danger);
}
.countdown {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
  white-space: nowrap;
}
</style>
