<template>
  <footer class="site-footer">
    <div class="site-footer-top">
      <div class="site-footer-brand">
        <RouterLink to="/" class="site-footer-mark">vael<span>-ui</span></RouterLink>
        <p>{{ t('footer.tagline') }}</p>
      </div>
      <nav v-for="column in columns" :key="column.title" :aria-label="column.title">
        <h2>{{ column.title }}</h2>
        <ul>
          <li v-for="link in column.links" :key="link.label">
            <RouterLink v-if="link.to" :to="link.to">{{ link.label }}</RouterLink>
            <a v-else :href="link.href" target="_blank" rel="noreferrer">
              {{ link.label }}
              <PhArrowUpRight :size="11" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </nav>
    </div>
    <div class="site-footer-bottom">
      <span>{{ t('footer.licence', { version }) }}</span>
      <span>{{ t('footer.builtWith') }}</span>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { PhArrowUpRight } from '@phosphor-icons/vue'

const { t } = useI18n()
const version = __VAEL_UI_VERSION__
const REPO = 'https://github.com/Mini-Sylar/vael-ui'

type FooterLink = { label: string; to?: string; href?: string }
const columns = computed<{ title: string; links: FooterLink[] }[]>(() => [
  {
    title: t('footer.docs'),
    links: [
      { label: t('nav.gettingStarted'), to: '/docs/getting-started/' },
      { label: t('nav.components'), to: '/components/Button/' },
      { label: t('nav.composables'), to: '/composables/useToast/' },
      { label: t('motionDocs.nav.motion'), to: '/motion/' },
    ],
  },
  {
    title: t('footer.more'),
    links: [
      { label: t('chartDocs.nav.charts'), to: '/charts/' },
      { label: t('theming.nav.theming'), to: '/theming/' },
      { label: t('formsDocs.nav.forms'), to: '/forms/' },
      { label: t('agentDocs.nav.agent'), to: '/agent/' },
    ],
  },
  {
    title: t('footer.project'),
    links: [
      { label: t('nav.benchmarksGuide'), to: '/docs/guides/benchmarks/' },
      { label: t('footer.changelog'), href: `${REPO}/blob/main/packages/ui/CHANGELOG.md` },
      { label: 'GitHub', href: REPO },
      { label: 'npm', href: 'https://www.npmjs.com/package/vael-ui' },
      { label: t('footer.bug'), href: `${REPO}/issues/new` },
    ],
  },
])
</script>

<style scoped>
.site-footer {
  margin-block-start: 5rem;
  padding-block: 2.5rem 1.5rem;
  border-block-start: 1px solid var(--ui-border);
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.site-footer-top {
  display: grid;
  grid-template-columns: minmax(12rem, 1.4fr) repeat(3, minmax(8rem, 1fr));
  gap: 2rem;
}

.site-footer-mark {
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.04em;
  color: var(--ui-text);
  text-decoration: none;
}

.site-footer-mark span {
  color: var(--docs-accent-ink, var(--ui-primary));
}

.site-footer-brand p {
  margin: 0.5rem 0 0;
  max-inline-size: 18rem;
  line-height: 1.5;
}

.site-footer h2 {
  margin: 0 0 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ui-text);
}

.site-footer ul {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.site-footer a:not(.site-footer-mark) {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  color: inherit;
  text-decoration: none;
  /* Hover: a plain colour change, quick in and out. */
  transition: color 150ms ease;
}

.site-footer a:not(.site-footer-mark):hover,
.site-footer a:focus-visible {
  color: var(--ui-text);
}

.site-footer-bottom {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem 1.5rem;
  margin-block-start: 2.5rem;
  padding-block-start: 1.25rem;
  border-block-start: 1px solid color-mix(in oklch, var(--ui-border) 60%, transparent);
  font-size: 0.75rem;
}

@media (max-width: 760px) {
  .site-footer-top {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .site-footer-brand {
    grid-column: 1 / -1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .site-footer a {
    transition: none;
  }
}
</style>
