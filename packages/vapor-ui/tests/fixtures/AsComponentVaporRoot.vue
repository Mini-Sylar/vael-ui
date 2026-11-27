<template>
  <Button ref="button" data-testid="button" :as="Link" to="/docs" @navigate="go" @click="clicks++"
    >Docs</Button
  >
  <Button data-testid="disabled" :as="Link" to="/off" disabled @navigate="go">Off</Button>
  <Button data-testid="vdom" :as="VdomLink" to="/vdom">Vdom</Button>
  <Card ref="card" data-testid="card" :as="Link" to="/post" title="Post" @navigate="go">Body</Card>
  <Breadcrumb :items="crumbs" />
  <MenuList :items="rows" active="b" />
  <output data-testid="els"
    >{{ button?.el?.getAttribute('href') }} {{ card?.el?.getAttribute('href') }}</output
  >
  <output data-testid="state">{{ clicks }} {{ visited.join(',') }}</output>
</template>

<script setup lang="ts" vapor>
import { defineComponent, h, markRaw, shallowRef, useTemplateRef } from 'vue'
import { Breadcrumb, Button, Card, MenuList } from 'vael-ui/vapor'
import RouterLinkFake from './RouterLinkFake.vue'

const Link = markRaw(RouterLinkFake)
// A vdom link through interop.
const VdomLink = markRaw(
  defineComponent({
    props: { to: { type: String, required: true } },
    setup:
      (props, { slots }) =>
      () =>
        h('a', { href: props.to }, slots.default?.()),
  }),
)
const clicks = shallowRef(0)
const visited = shallowRef<string[]>([])
const go = (to: string) => (visited.value = [...visited.value, to])
const crumbs = [
  { label: 'Docs', as: Link, attrs: { to: '/docs' } },
  { label: 'Here', as: Link, attrs: { to: '/docs/here' } },
]
const rows = [
  { label: 'A', value: 'a', as: Link, attrs: { to: '/a' } },
  { label: 'B', value: 'b', as: Link, attrs: { to: '/b' } },
]
const button = useTemplateRef<{ el: HTMLElement | null }>('button')
// A Vapor component's ref exposes no element: Button and Card still find their own.
const card = useTemplateRef<{ el: HTMLElement | null }>('card')
</script>
