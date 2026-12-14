<!-- A list row as an app builds one: a ghost title Button and a Checkbox, in a scoped parent. -->
<template>
  <div class="rows" :data-opened="opened">
    <template v-if="native">
      <div v-for="task in tasks" :key="task.id" class="row">
        <button type="button" class="title" @click="open(task)">{{ task.title }}</button>
        <button
          type="button"
          role="checkbox"
          class="check"
          :aria-checked="task.done"
          @click.stop="task.done = !task.done"
        >
          <svg v-if="task.done" viewBox="0 0 16 16" width="12" height="12">
            <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" fill="none" />
          </svg>
        </button>
      </div>
    </template>
    <template v-else>
      <div v-for="task in tasks" :key="task.id" class="row">
        <Button
          variant="ghost"
          :motion="false"
          :ui="{
            inner: { style: { justifyContent: 'start', flex: 1 } },
            content: { style: { minWidth: 0 } },
            label: { style: { overflow: 'hidden', textOverflow: 'ellipsis' } },
          }"
          @click="open(task)"
          >{{ task.title }}</Button
        >
        <Checkbox
          :model-value="task.done"
          class="check"
          :ui="{ box: 'box' }"
          @click.stop
          @update:model-value="task.done = !!$event"
        >
          <template #indicator="{ checked }">
            <svg v-if="checked" viewBox="0 0 16 16" width="12" height="12">
              <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" fill="none" />
            </svg>
          </template>
        </Checkbox>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { reactive, shallowRef } from 'vue'
import Button from '../../src/components/Button/Button.vue'
import Checkbox from '../../src/components/Checkbox/Checkbox.vue'

const props = withDefaults(defineProps<{ native?: boolean; count?: number }>(), { count: 436 })
const tasks = reactive(
  Array.from({ length: props.count }, (_, i) => ({ id: i, title: `Task ${i}`, done: i % 3 === 0 })),
)
const opened = shallowRef(0)
const open = (_task: unknown) => opened.value++
</script>

<style scoped>
.row {
  display: flex;
  gap: 8px;
}
.title {
  flex: 1;
}
.check :deep(.box) {
  border-radius: 50%;
}
</style>
