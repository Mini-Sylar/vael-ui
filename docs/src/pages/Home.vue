<template>
  <div class="home">
    <section class="hero">
      <div class="hero-copy">
        <a class="news-pill" :href="CHANGELOG_URL" target="_blank" rel="noreferrer">
          <span class="news-pill-tag"
            ><PhConfetti :size="13" weight="fill" aria-hidden="true"
          /></span>
          <span class="news-pill-text">{{ t('home.newText', { version }) }}</span>
          <PhArrowRight :size="12" aria-hidden="true" />
        </a>
        <p class="eyebrow">{{ t('home.eyebrow') }}</p>
        <h1 class="headline">
          {{ headline.before
          }}<span v-if="headline.word" class="headline-nowrap"
            ><VaporWord :text="headline.word" />{{ headline.glued }}</span
          >{{ headline.after }}
        </h1>
        <p class="tagline">{{ t('home.tagline') }}</p>
        <div class="hero-actions">
          <Button size="lg" @click="copyPrompt">
            <template #leading>
              <PhCheck v-if="copied" aria-hidden="true" />
              <PhCopy v-else aria-hidden="true" />
            </template>
            <AnimatedText :value="copied ? t('home.copied') : t('home.copyPrompt')" />
          </Button>
          <SplitButton
            size="lg"
            variant="outline"
            :items="startMenuItems"
            @click="router.push(START)"
          >
            {{ t('nav.gettingStarted') }}
          </SplitButton>
        </div>
        <div class="hero-theme">
          <span class="hero-theme-label">{{ t('home.themeLabel') }}</span>
          <ThemeSwatches />
        </div>
      </div>

      <div class="hero-showcase" role="region" :aria-label="t('home.showcaseLabel')">
        <div class="showcase-backdrop" aria-hidden="true"><DitherBackground /></div>
        <ShowcaseStage />
      </div>
    </section>

    <HomeBento />
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AnimatedText, Button, SplitButton } from 'vael-ui'
import type { MenuItemData } from 'vael-ui'
import {
  PhArrowRight,
  PhCheck,
  PhConfetti,
  PhCopy,
  PhGithubLogo,
  PhRobot,
} from '@phosphor-icons/vue'
import ShowcaseStage from '../components/dashboard/ShowcaseStage.vue'
import DitherBackground from '../components/DitherBackground.vue'
import VaporWord from '../components/home/VaporWord.vue'
import HomeBento from '../components/home/bento/HomeBento.vue'
import { SETUP_PROMPT } from '../setupPrompt'

// Lazy: it pulls in motion, which the rest of the page doesn't need up front.
const ThemeSwatches = defineAsyncComponent(() => import('../components/ThemeSwatches.vue'))

const { t } = useI18n()
const version = __VAEL_UI_VERSION__

// The last "Vapor" in the headline gets the steam treatment; in every locale
// that's the one about compiling straight to it.
// Punctuation right after the word stays on its line.
const headline = computed(() => {
  const text = t('home.headline')
  const at = text.lastIndexOf('Vapor')
  if (at === -1) return { before: text, word: '', glued: '', after: '' }
  const rest = text.slice(at + 'Vapor'.length)
  const glued = rest.match(/^[^\s]*/)![0]
  return { before: text.slice(0, at), word: 'Vapor', glued, after: rest.slice(glued.length) }
})

const CHANGELOG_URL = 'https://github.com/Mini-Sylar/vael-ui/blob/main/packages/ui/CHANGELOG.md'

const router = useRouter()

const START = '/docs/getting-started/'

// Copies the agent prompt, shows it was copied, then opens Getting started to carry on there.
const copied = shallowRef(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(copyTimer))

// The first visit after each release pops a little pixel confetti out of the news pill's tag.
const newsTag = useTemplateRef<HTMLElement>('newsTag')
const SEEN_KEY = 'vael-docs:seen-version'
onMounted(() => {
  const tag = newsTag.value
  if (!tag || localStorage.getItem(SEEN_KEY) === version) return
  localStorage.setItem(SEEN_KEY, version)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const shades = ['--pill-a', '--pill-b', '--pill-c']
  for (let i = 0; i < 18; i++) {
    const bit = document.createElement('span')
    bit.className = 'news-confetti'
    bit.style.background = `var(${shades[i % 3]})`
    tag.append(bit)
    // A fan thrown up and out, then falling under its own weight.
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
    const speed = 28 + Math.random() * 30
    const x = Math.cos(angle) * speed
    const y = Math.sin(angle) * speed
    bit
      .animate(
        [
          { translate: '0 0', rotate: '0deg', opacity: 1 },
          { translate: `${x}px ${y}px`, rotate: `${x * 4}deg`, opacity: 1, offset: 0.45 },
          { translate: `${x * 1.3}px ${y + 34}px`, rotate: `${x * 7}deg`, opacity: 0 },
        ],
        {
          duration: 900 + Math.random() * 400,
          delay: 500 + i * 6,
          easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)',
          fill: 'backwards',
        },
      )
      .finished.then(
        () => bit.remove(),
        () => bit.remove(),
      )
  }
})
async function copyPrompt() {
  await navigator.clipboard.writeText(SETUP_PROMPT)
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => router.push(START), 900)
}

const startMenuItems = computed<MenuItemData[]>(() => [
  {
    label: t('nav.github'),
    icon: PhGithubLogo,
    onSelect: () => window.open('https://github.com/Mini-Sylar/vael-ui', '_blank', 'noreferrer'),
  },
  {
    label: t('nav.skillGuide'),
    icon: PhRobot,
    onSelect: () => router.push('/docs/guides/skill/'),
  },
])
</script>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 5rem;
  inline-size: 100%;
  max-inline-size: var(--docs-page-max);
  margin-inline: auto;
  padding-block-end: 3rem;
}
/* The glow behind the dashboard spills past the column; on a phone that
   would pan the page sideways. */
@media (max-width: 48rem) {
  .home {
    overflow-x: clip;
  }
}

.hero {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
  gap: 2rem;
  align-items: center;
  min-block-size: 34rem;
  padding-block-start: 1rem;
}

.hero-copy {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.eyebrow {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--docs-accent-ink);
}

.headline-nowrap {
  white-space: nowrap;
}
.headline {
  margin: 0;
  font-size: clamp(2.25rem, 4vw, 3rem);
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.02em;
  text-wrap: balance;
}

.tagline {
  margin: 0;
  font-size: 1.0625rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
  max-inline-size: 30rem;
}

.hero-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-block-start: 0.5rem;
}

.hero-theme {
  /* Holds the lazily loaded swatch row's height so nothing shifts when it lands. */
  min-block-size: 2rem;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-block-start: 0.75rem;
}

.hero-theme-label {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .showcase-backdrop {
    --dither-alpha: 0.13;
  }
}

:root[data-theme='dark'] .showcase-backdrop {
  --dither-alpha: 0.13;
}

.hero-showcase {
  position: relative;
  block-size: 34rem;
  min-inline-size: 0;
}

/* A dithered glow cloud behind the dashboard in the chosen theme color
   (neutral until one is picked), fading out toward the edges. */
.showcase-backdrop {
  --dither-color: var(--docs-accent, var(--ui-text));
  --dither-alpha: 0.2;
  --dither-cell: 5;
  position: absolute;
  /* Less on the left, so the cloud never sits behind the headline. */
  inset: -3rem -2.5rem -3rem -1rem;
  z-index: -1;
  pointer-events: none;
  /* Solid out to just past the dashboard's edges (the center is covered
     anyway), then fading, so the cloud frames the dashboard. */
  mask-image: radial-gradient(ellipse 72% 70% at 50% 50%, black 58%, transparent 100%);
}

/* The dashboard rises in once on first load; later visits and reduced
   motion show it in place. */
@media (prefers-reduced-motion: no-preference) {
  .hero-showcase {
    /* backwards, not both: a kept end frame leaves an identity transform that
       re-anchors every position: fixed inside the dashboard. */
    animation: showcase-in 700ms var(--ui-ease-out) backwards;
    /* The app replaces the prerendered page mid-rise: its copy carries on from there (main.ts). */
    animation-delay: 120ms;
  }
}

@keyframes showcase-in {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.985);
  }
}

/* An animated gradient border in the theme's hues (three derived from the
   accent, info blue until one is picked), with a very small glow behind. */
@property --border-angle {
  syntax: '<angle>';
  inherits: true;
  initial-value: 0deg;
}

.news-pill {
  --pill-a: var(--docs-accent, var(--ui-info));
  --pill-b: oklch(from var(--pill-a) l c calc(h + 70));
  --pill-c: oklch(from var(--pill-a) calc(l + 0.1) c calc(h - 60));
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  align-self: flex-start;
  padding: 0.25rem 0.65rem 0.25rem 0.3rem;
  border-radius: 999px;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
  text-decoration: none;
  transition:
    color var(--ui-duration-press) var(--ui-ease-out),
    --border-angle 2.5s var(--ui-ease-out);
}

/* The border turns once on load and again under the pointer, then rests. */
@starting-style {
  .news-pill {
    --border-angle: -360deg;
  }
}
@media (hover: hover) {
  .news-pill:hover {
    --border-angle: 360deg;
  }
}

/* One line, always: a narrow screen trims the end instead of wrapping. */
.news-pill {
  max-inline-size: 100%;
}
.news-pill-text {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.news-pill::before,
.news-pill::after {
  content: '';
  position: absolute;
  border-radius: inherit;
  pointer-events: none;
}

.news-pill::before {
  inset: 0;
  z-index: 0;
  background: conic-gradient(
    from calc(var(--border-angle) * -0.5),
    var(--pill-a),
    transparent,
    var(--pill-b),
    var(--pill-a)
  );
  filter: blur(4px);
  opacity: 0.35;
}

.news-pill::after {
  inset: -1px;
  z-index: 1;
  border: 1.5px solid transparent;
  background:
    linear-gradient(var(--ui-surface), var(--ui-surface)) padding-box,
    conic-gradient(
        from var(--border-angle),
        var(--pill-c),
        transparent,
        var(--pill-a),
        var(--pill-b),
        var(--pill-c)
      )
      border-box;
}

.news-pill > * {
  position: relative;
  z-index: 2;
}

.news-pill:hover {
  color: var(--ui-text);
}

.news-pill:focus-visible {
  outline: 2px solid var(--ui-text);
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .news-pill {
    transition: none;
  }
}

.news-pill-tag {
  position: relative;
  display: inline-grid;
  place-items: center;
  padding: 0.15rem 0.4rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--ui-primary-contrast);
  background: var(--ui-primary);
}

/* Unscoped by hand: the bits are made in script, so they carry no scope attribute. */
.news-pill-tag :global(.news-confetti) {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: 4px;
  block-size: 4px;
  margin: -2px;
  pointer-events: none;
}

/* Big screens: the copy grows with the dashboard instead of staying a
   narrow strip beside it. */
@media (min-width: 1800px) {
  .hero {
    grid-template-columns: minmax(0, 32rem) minmax(0, 1fr);
    gap: 3.5rem;
  }
  .headline {
    font-size: 3.75rem;
  }
  .tagline {
    font-size: 1.1875rem;
    max-inline-size: 34rem;
  }
  .hero-showcase {
    block-size: 38rem;
  }
}

@media (max-width: 900px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    min-block-size: 0;
  }

  .hero-showcase {
    block-size: 28rem;
  }

  /* Stacked, the dashboard fills the width, so the cloud shows above and
     below it. A vertical fade on top of the ellipse: it blooms up from the
     frame's edge toward the swatches, never a cut-off strip, and is gone by
     the time it reaches them. */
  .showcase-backdrop {
    inset: -2.5rem -1rem -3rem;
    mask-image:
      radial-gradient(ellipse 80% 72% at 50% 50%, black 45%, transparent 100%),
      linear-gradient(to bottom, transparent, black 2.5rem, black calc(100% - 3rem), transparent);
    mask-composite: intersect;
  }
}
</style>
