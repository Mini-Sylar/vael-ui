<template>
  <div class="frame">
    <ScrollArea class="app" aria-label="Storefront">
      <header class="top">
        <p class="logo">STUFF<span>.</span>SHOP</p>
        <Toolbar aria-label="Store" class="tools">
          <Button variant="ghost" size="sm">Products</Button>
          <Button variant="ghost" size="sm">Sales</Button>
          <Button variant="ghost" size="sm">Payouts</Button>
        </Toolbar>
        <Button icon variant="secondary" aria-label="Cart, 2 items">
          <template #badge><Badge :count="2" variant="danger" /></template>
          <PhShoppingBag />
        </Button>
      </header>

      <section class="hero">
        <div>
          <h3>Sell what<br />you make.</h3>
          <p>
            Type kits, zines and presets, straight from your page. No middleman, no monthly fee.
          </p>
        </div>
        <div class="stats">
          <div class="stat">
            <span class="figure"><AnimatedNumber :value="1284" /></span>
            <span class="caption">sales this month</span>
          </div>
          <div class="stat">
            <span class="figure"><AnimatedNumber :value="9640" :format="usd" /></span>
            <span class="caption">earned</span>
          </div>
          <div class="goal">
            <span class="caption">Goal: $12,000</span>
            <Progress :value="80" label="Monthly goal" variant="warning" />
          </div>
        </div>
      </section>

      <div class="filters" role="group" aria-label="Filter products">
        <Chip
          v-for="tag in tags"
          :key="tag"
          :label="tag"
          removable
          size="sm"
          @remove="tags = tags.filter((t) => t !== tag)"
        />
        <Button
          v-if="tags.length < 3"
          size="sm"
          variant="ghost"
          @click="tags = ['Digital', 'Under $20', 'New']"
        >
          Reset filters
        </Button>
      </div>

      <section class="grid" aria-label="Products">
        <Card v-for="product in products" :key="product.name" :ui="{ body: 'product' }">
          <div class="art" :style="{ background: product.tint }">
            <component :is="product.icon" :size="44" weight="bold" />
            <Tag v-if="product.badge" class="flag" :variant="product.badgeTone">{{
              product.badge
            }}</Tag>
          </div>
          <p class="name">{{ product.name }}</p>
          <p class="meta">{{ product.meta }}</p>
          <div class="buy">
            <span class="price">${{ product.price }}</span>
            <Button size="sm" @click="added = product.name">Add to cart</Button>
          </div>
        </Card>
      </section>

      <footer class="foot">
        <Pagination v-model:page="pageNo" :total="48" :page-size="6" />
        <p v-if="added" class="added" role="status">Added: {{ added }}</p>
      </footer>
    </ScrollArea>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  AnimatedNumber,
  Badge,
  Button,
  Card,
  Chip,
  Pagination,
  Progress,
  ScrollArea,
  Tag,
  Toolbar,
} from 'vael-ui'
import {
  PhBookOpenText,
  PhCamera,
  PhFilmStrip,
  PhMusicNotes,
  PhPaintBrush,
  PhShoppingBag,
  PhTextAa,
} from '@phosphor-icons/vue'

// A maker's storefront: loud type, hard edges, prices you can't miss.
const usd = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const
const tags = shallowRef(['Digital', 'Under $20', 'New'])
const products = [
  {
    name: 'GROTESK TYPE KIT',
    meta: '12 weights · OTF + WOFF2',
    price: 29,
    icon: PhTextAa,
    tint: '#ffc400',
    badge: 'Bestseller',
    badgeTone: 'danger' as const,
  },
  {
    name: 'ZINE #07: CONCRETE',
    meta: '48 pages · PDF',
    price: 8,
    icon: PhBookOpenText,
    tint: '#7cc6ff',
  },
  {
    name: 'FILM PRESETS',
    meta: '20 looks · Lightroom',
    price: 15,
    icon: PhCamera,
    tint: '#ff9ecb',
    badge: 'New',
    badgeTone: 'success' as const,
  },
  {
    name: 'LOOP PACK VOL. 3',
    meta: '120 loops · WAV',
    price: 19,
    icon: PhMusicNotes,
    tint: '#a6f08a',
  },
  {
    name: 'BRUSH SET',
    meta: '36 brushes · Procreate',
    price: 12,
    icon: PhPaintBrush,
    tint: '#ff8a5c',
  },
  { name: 'LUT BUNDLE', meta: '8 LUTs · .cube', price: 24, icon: PhFilmStrip, tint: '#c9b3ff' },
]
const pageNo = shallowRef(1)
const added = shallowRef('')
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background: var(--ui-background);
}
.top {
  position: sticky;
  inset-block-start: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1.5rem;
  border-block-end: 3px solid var(--ui-text);
  background: var(--ui-surface);
}
.logo {
  margin: 0 auto 0 0;
  font-size: 1.5rem;
  font-weight: 900;
  letter-spacing: -0.04em;
}
.logo span {
  color: var(--ui-primary);
}
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 2rem;
  align-items: end;
  padding: 2rem 1.5rem 1.5rem;
}
.hero h3 {
  margin: 0;
  font-size: clamp(2.5rem, 7cqi, 4.5rem);
  font-weight: 900;
  line-height: 0.9;
  letter-spacing: -0.05em;
  text-transform: uppercase;
}
.hero p {
  max-inline-size: 28rem;
  margin: 1rem 0 0;
  font-size: 1.0625rem;
  font-weight: 500;
}
.stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
  border: 3px solid var(--ui-text);
  box-shadow: 5px 5px 0 var(--ui-text);
  background: var(--ui-surface);
}
.stat,
.goal {
  display: grid;
  gap: 0.25rem;
  padding: 1rem;
}
.stat + .stat {
  border-inline-start: 3px solid var(--ui-text);
}
.goal {
  grid-column: 1 / -1;
  border-block-start: 3px solid var(--ui-text);
}
.figure {
  font-size: 2rem;
  font-weight: 900;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.caption {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0 1.5rem 1rem;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
  padding: 0 1.5rem 1.5rem;
}
:deep(.product) {
  display: grid;
  gap: 0.25rem;
}
.art {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 10;
  margin-block-end: 0.5rem;
  border: 3px solid var(--ui-text);
  color: #111;
}
.flag {
  position: absolute;
  inset-block-start: 0.5rem;
  inset-inline-end: 0.5rem;
}
.name {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 900;
}
.meta {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  font-weight: 600;
}
.buy {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-start: 0.75rem;
}
.price {
  font-size: 1.5rem;
  font-weight: 900;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem 1.5rem 2rem;
}
.added {
  margin: 0;
  font-weight: 800;
  text-transform: uppercase;
}

@container (max-width: 52rem) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
  }
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tools {
    display: none;
  }
}
@container (max-width: 30rem) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
