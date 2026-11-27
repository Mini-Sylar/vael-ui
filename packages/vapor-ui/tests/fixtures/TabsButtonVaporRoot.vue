<template>
  <Tabs v-model:active="active" :items="items" aria-label="Steps">
    <template #default="{ items: list, itemProps, indicatorProps }">
      <div v-bind="indicatorProps()" />
      <Button
        v-for="item in list"
        :key="item"
        variant="ghost"
        v-bind="itemProps(item)"
        @pointerdown="pressed++"
        >{{ item }}</Button
      >
    </template>
  </Tabs>
  <output data-testid="active">{{ active }}</output>
  <output data-testid="pressed">{{ pressed }}</output>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Button, Tabs } from 'vael-ui/vapor'

type Step = 'one' | 'two' | 'three'
const items: Step[] = ['one', 'two', 'three']
const active = shallowRef<Step>('one')
const pressed = shallowRef(0)
</script>
