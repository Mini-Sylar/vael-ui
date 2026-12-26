<template>
  <div class="deck">
    <div class="deck-stack">
      <article
        v-for="(card, i) in cards"
        :key="card.id"
        :ref="(el) => cardRef(el as HTMLElement | null, card)"
        v-animate="{
          animate: {
            rotate: () => (i === 0 ? mapRange(drag.x.value, [-width(), width()], [-12, 12]) : 0),
            scale: { value: () => mapRange(slot(i), [0, 3], [1, 0.82]), spring: true },
            opacity: { value: () => mapRange(slot(i), [2, 3], [1, 0]), spring: true },
          },
          exit: () => ({
            x: { value: `${gone * width() * 1.6}px`, spring: 'smooth' },
            rotate: { value: gone * 25, spring: 'smooth' },
            opacity: { value: 0, duration: 450, easing: 'cubic-bezier(0.7, 0, 0.84, 0)' },
          }),
        }"
        class="deck-card"
        :style="{ zIndex: 1000 - card.id }"
        :data-top="i === 0 || undefined"
      >
        <span class="deck-tag">{{ countryName(card.country) }}</span>
        <strong>{{ card.city }}</strong>
        <span class="deck-meta">{{ t('home.bento.deckNights', { n: card.nights }) }}</span>
      </article>
    </div>
    <div class="deck-actions">
      <Button variant="outline" size="sm" @click="take(-1)">{{ t('home.bento.deckPass') }}</Button>
      <Button size="sm" @click="take(1)">{{ t('home.bento.deckKeep') }}</Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, useDrag } from 'vael-ui'
import { mapRange, vAnimate } from 'vael-ui/motion'

const { t, locale } = useI18n()
const countryName = (code: string) =>
  new Intl.DisplayNames([locale.value], { type: 'region' }).of(code) ?? code
const PLACES = [
  { city: 'Lisbon', country: 'PT', nights: 4 },
  { city: 'Kyoto', country: 'JP', nights: 6 },
  { city: 'Oaxaca', country: 'MX', nights: 5 },
  { city: 'Bergen', country: 'NO', nights: 3 },
  { city: 'Hoi An', country: 'VN', nights: 7 },
]
type Card = (typeof PLACES)[number] & { id: number }
let nextId = 0
let nextPlace = 4
// Older cards sit higher: one leaving stays in front of the card that takes its place.
const cards = shallowRef<Card[]>(PLACES.slice(0, 4).map((p) => ({ ...p, id: nextId++ })))

// The top card's element. A removed card's ref is called with null after the next one has
// claimed it, so only a card on top sets it.
const top = shallowRef<HTMLElement | null>(null)
function cardRef(el: HTMLElement | null, card: Card) {
  if (el && card === cards.value[0]) top.value = el
}
const width = () => top.value?.offsetWidth ?? 180

const drag = useDrag({
  el: top,
  // Where the throw would land, not where the finger let go: a flick counts.
  onRelease: ({ projected }) =>
    void (Math.abs(projected.x) >= width() * 0.4 && take(Math.sign(projected.x))),
})

// 0 on top, 3 hidden at the back; dragging the top card lifts the rest toward it.
const slot = (i: number) => (i === 0 ? 0 : i - Math.min(1, Math.abs(drag.x.value) / width()))

// Which way the leaving card goes, read by its exit.
let gone = 1
function take(direction: number) {
  gone = direction
  const place = PLACES[nextPlace++ % PLACES.length]!
  cards.value = [...cards.value.slice(1), { ...place, id: nextId++ }]
}
</script>

<style scoped>
.deck {
  display: grid;
  justify-items: center;
  gap: 1rem;
}

.deck-stack {
  display: grid;
  inline-size: 11rem;
  block-size: 8.5rem;
  margin-block-start: 1.25rem;
}

.deck-card {
  grid-area: 1 / 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.1rem;
  padding: 0.9rem 1rem;
  border-radius: calc(var(--ui-radius-surface) + 2px);
  background: var(--ui-surface);
  box-shadow:
    0 0 0 1px var(--ui-border),
    0 10px 24px -14px color-mix(in oklch, black 30%, transparent);
  /* Scaled about a point below it, a card further back peeks out under the one in front, and
     the drag keeps translate to itself. */
  transform-origin: 50% 160%;
  user-select: none;
}

.deck-card[data-top] {
  cursor: grab;
}

.deck-card strong {
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.deck-tag {
  align-self: flex-start;
  margin-block-end: auto;
  font-size: 0.6875rem;
  color: var(--ui-text-muted);
}

.deck-meta {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}

.deck-actions {
  display: flex;
  gap: 0.5rem;
}
</style>
