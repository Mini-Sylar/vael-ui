<template>
  <div ref="dashShell" class="dash-shell">
    <DashboardSidebar v-model:active-page="activePage" v-model:variant="variant" />

    <div class="dash-main">
      <header class="dash-header">
        <div class="dash-header-titles">
          <Breadcrumb :items="breadcrumbItems" class="dash-crumb" />
          <h1 class="dash-title">{{ pageTitle }}</h1>
        </div>

        <div class="dash-header-actions">
          <Input
            id="dash-search-trigger"
            readonly
            placeholder="Search or jump to…"
            class="dash-search"
            @click="paletteOpen = true"
          >
            <template #start>
              <PhMagnifyingGlass :size="16" />
            </template>
          </Input>
          <!-- A few of the gallery's themes, tried on the dashboard itself; the link opens them all. -->
          <Popover
            v-model:open="themesOpen"
            open-on-trigger-click
            align="end"
            :container="dashShell"
            data-dash-overlay
          >
            <template #trigger>
              <Button
                id="dash-theme-trigger"
                variant="ghost"
                icon
                pill
                aria-label="Themes"
                v-tooltip="'Themes'"
              >
                <PhPalette :size="18" />
              </Button>
            </template>
            <div class="dash-themes">
              <ButtonGroup
                v-model="dashTheme"
                :attached="false"
                :allow-empty="false"
                aria-label="Dashboard theme"
                :ui="{ root: 'dash-themes-list' }"
              >
                <Button
                  v-for="id in DASH_THEMES"
                  :key="id"
                  :value="id"
                  variant="ghost"
                  size="sm"
                  :data-dash-theme="id"
                  :ui="{ root: 'dash-theme-option' }"
                  @click="pickTheme"
                >
                  <span class="dash-theme-chip" aria-hidden="true">
                    <span v-for="(c, i) in chipOf(id)" :key="i" :style="{ background: c }" />
                  </span>
                  {{ t(`theming.gallery.names.${id}`) }}
                </Button>
              </ButtonGroup>
              <Button
                :as="RouterLink"
                to="/theming/gallery/"
                variant="ghost"
                size="sm"
                block
                :ui="{ root: 'dash-themes-all' }"
              >
                All {{ THEME_IDS.length }} themes
                <template #trailing><PhArrowRight :size="14" /></template>
              </Button>
            </div>
          </Popover>
          <Button
            id="dash-tour-trigger"
            variant="ghost"
            icon
            pill
            aria-label="Take a tour"
            v-tooltip="'Take a tour'"
            @click="tourOpen = true"
          >
            <PhQuestion :size="18" />
          </Button>
          <Button
            id="dash-notifications-btn"
            variant="ghost"
            icon
            pill
            aria-label="Notifications"
            v-tooltip="'Notifications'"
          >
            <PhBell :size="18" />
          </Button>
          <!-- Teleported into the shell so the panel never leaves the frame. -->
          <Menu
            :items="accountMenuItems"
            align="end"
            :teleport-to="dashShell ?? undefined"
            data-dash-overlay
            @select="onAccountSelect"
          >
            <template #trigger>
              <!-- The name starts with the initials shown, so it matches what you see. -->
              <Button
                id="dash-account-trigger"
                variant="ghost"
                icon
                pill
                aria-label="MM, account menu"
              >
                <Avatar name="Mira Mitchell" size="sm" />
              </Button>
            </template>
          </Menu>
        </div>
      </header>

      <div class="dash-content">
        <Transition name="fade" mode="out-in">
          <component :is="pages[activePage]" ref="page" :key="activePage" />
        </Transition>
      </div>
    </div>

    <CommandPalette
      v-model:open="paletteOpen"
      placeholder="Search or jump to…"
      :items="paletteItems"
      :container="dashShell"
      @select="onPaletteSelect"
    />
    <Tour v-model:open="tourOpen" :steps="tourSteps" :container="dashShell" />
    <!-- The showcase's own toasts stay inside its frame, like its palette and tour. -->
    <Toaster
      v-if="dashShell"
      name="dashboard"
      aria-label="Showcase notifications"
      :container="dashShell"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, shallowRef, useTemplateRef, watch } from 'vue'
import {
  Avatar,
  Breadcrumb,
  Button,
  ButtonGroup,
  CommandPalette,
  Input,
  Menu,
  Popover,
  Toaster,
  Tour,
  toast,
  vTooltip,
} from 'vael-ui'
import type {
  BreadcrumbItemData,
  CommandPaletteItem,
  MenuItemData,
  TourStep,
  UiTheme,
} from 'vael-ui'
import {
  PhArrowRight,
  PhBell,
  PhPalette,
  PhCompass,
  PhFolder,
  PhGitPullRequest,
  PhMagnifyingGlass,
  PhPackage,
  PhQuestion,
  PhSignOut,
  PhSquaresFour,
  PhUserCircle,
  PhUsers,
} from '@phosphor-icons/vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Logo from '../Logo.vue'
import { THEME_IDS, THEMES } from '../../theming/themes'
import type { ThemeId } from '../../theming/themes'
import { DASH_THEMES, dashTheme } from './dashTheme'
import DashboardSidebar from './DashboardSidebar.vue'
import OverviewPage from './pages/OverviewPage.vue'
import OrdersPage from './pages/OrdersPage.vue'
import CustomersPage from './pages/CustomersPage.vue'
import RepoOverviewPage from './pages/RepoOverviewPage.vue'
import PullRequestsPage from './pages/PullRequestsPage.vue'
import FilesPage from './pages/FilesPage.vue'
import { customers } from './data'
import { repo } from './repoData'
import { dashboardNavigateKey, dashboardShellKey } from './dashboardNavigate'
import type { DashPage, DashVariant } from './dashboardNavigate'

const variant = defineModel<DashVariant>('variant', { default: 'store' })
const activePage = defineModel<DashPage>('activePage', { default: 'overview' })
watch(variant, () => (activePage.value = 'overview'))

const pages = computed<Partial<Record<DashPage, unknown>>>(() =>
  variant.value === 'repo'
    ? { overview: RepoOverviewPage, pulls: PullRequestsPage, files: FilesPage }
    : { overview: OverviewPage, orders: OrdersPage, customers: CustomersPage },
)
const pageTitles: Record<DashPage, string> = {
  overview: 'Overview',
  orders: 'Orders',
  customers: 'Customers',
  pulls: 'Pull requests',
  files: 'Files',
}
const pageTitle = computed(() => pageTitles[activePage.value])

provide(dashboardNavigateKey, (page: DashPage) => (activePage.value = page))

const dashShell = useTemplateRef<HTMLElement>('dashShell')
provide(dashboardShellKey, dashShell)

const breadcrumbItems = computed<BreadcrumbItemData[]>(() => [
  {
    label: 'Home',
    icon: Logo,
    as: 'button',
    attrs: { type: 'button', onClick: () => (activePage.value = 'overview') },
  },
  { label: pageTitle.value, current: true },
])

const accountMenuItems: MenuItemData[] = [
  { label: 'Profile', value: 'profile' },
  { label: 'Billing', value: 'billing' },
  { label: 'Sign out', value: 'signout', danger: true },
]
function onAccountSelect(item: MenuItemData) {
  toast(`"${item.label}" isn't wired to a real action in this showcase.`, { toaster: 'dashboard' })
}

const paletteOpen = shallowRef(false)

const { t } = useI18n()
const themesOpen = shallowRef(false)
// Each option's swatch: the theme's primary beside its surface.
const chipOf = (id: ThemeId) => {
  const theme = THEMES[id] as UiTheme
  return [theme.primary ?? 'var(--ui-primary)', theme.surface ?? 'var(--ui-surface)']
}
// A pick shows on the dashboard behind the panel, then the panel gets out of the way.
let themesTimer: ReturnType<typeof setTimeout> | undefined
function pickTheme() {
  clearTimeout(themesTimer)
  themesTimer = setTimeout(() => (themesOpen.value = false), 700)
}

interface DashboardCommand extends CommandPaletteItem {
  kind: 'nav' | 'action' | 'customer'
  page?: DashPage
}

const repoPaletteItems = computed<DashboardCommand[]>(() => [
  {
    id: 'nav-overview',
    label: 'Overview',
    group: 'Navigate',
    icon: PhSquaresFour,
    kind: 'nav',
    page: 'overview',
  },
  {
    id: 'nav-pulls',
    label: 'Pull requests',
    group: 'Navigate',
    icon: PhGitPullRequest,
    kind: 'nav',
    page: 'pulls',
  },
  {
    id: 'nav-files',
    label: 'Files',
    group: 'Navigate',
    icon: PhFolder,
    kind: 'nav',
    page: 'files',
  },
  { id: 'action-tour', label: 'Take a tour', group: 'Actions', icon: PhCompass, kind: 'action' },
  ...repo.pulls
    .filter((p) => p.state === 'open')
    .map((p): DashboardCommand => ({
      id: `pull-${p.id}`,
      label: p.title,
      description: `#${p.id}`,
      group: 'Pull requests',
      icon: PhGitPullRequest,
      kind: 'nav',
      page: 'pulls',
    })),
])

const paletteItems = computed<DashboardCommand[]>(() =>
  variant.value === 'repo' ? repoPaletteItems.value : storePaletteItems.value,
)

const storePaletteItems = computed<DashboardCommand[]>(() => [
  {
    id: 'nav-overview',
    label: 'Overview',
    group: 'Navigate',
    icon: PhSquaresFour,
    kind: 'nav',
    page: 'overview',
  },
  {
    id: 'nav-orders',
    label: 'Orders',
    group: 'Navigate',
    icon: PhPackage,
    kind: 'nav',
    page: 'orders',
  },
  {
    id: 'nav-customers',
    label: 'Customers',
    group: 'Navigate',
    icon: PhUsers,
    kind: 'nav',
    page: 'customers',
  },
  { id: 'action-tour', label: 'Take a tour', group: 'Actions', icon: PhCompass, kind: 'action' },
  { id: 'action-signout', label: 'Sign out', group: 'Actions', icon: PhSignOut, kind: 'action' },
  ...customers.slice(0, 6).map((c): DashboardCommand => ({
    id: `customer-${c.id}`,
    label: c.name,
    description: c.email,
    group: 'Customers',
    icon: PhUserCircle,
    kind: 'customer',
  })),
])

function onPaletteSelect(item: DashboardCommand) {
  if (item.kind === 'nav' && item.page) {
    activePage.value = item.page
    return
  }
  if (item.kind === 'customer') {
    activePage.value = 'customers'
    toast(`Opening ${item.label}'s profile isn't wired in this showcase.`, { toaster: 'dashboard' })
    return
  }
  if (item.id === 'action-tour') {
    tourOpen.value = true
    return
  }
  if (item.id === 'action-signout') {
    toast('Signed out (nothing actually happens in this demo).', { toaster: 'dashboard' })
  }
}

const tourOpen = shallowRef(false)

async function waitForElement(selector: string, timeoutMs = 1000): Promise<void> {
  const start = Date.now()
  while (!document.querySelector(selector)) {
    if (Date.now() - start > timeoutMs) return
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}

const tourSteps = computed<TourStep[]>(() => [
  {
    target: '#dash-nav',
    title: 'Your workspace',
    description:
      variant.value === 'repo'
        ? 'Jump between Overview, Pull requests and Files from here.'
        : 'Jump between Overview, Orders and Customers from here.',
    side: 'right',
  },
  {
    target: '#dash-search-trigger',
    title: 'Search or jump to anything',
    description: 'Search pages, orders and customers, or jump straight to one.',
    side: 'bottom',
  },
  {
    target: '#dash-notifications-btn',
    title: 'Notifications',
    description: 'Anything that needs your attention shows up here.',
    side: 'bottom',
  },
  {
    target: '#dash-account-trigger',
    title: 'Your account',
    description: 'Profile, billing and sign out are in this menu.',
    side: 'bottom',
    align: 'end',
  },
  variant.value === 'repo'
    ? {
        target: '#dash-activity',
        title: 'Recent activity',
        description: 'Merges, reviews and deploys show up here as they happen.',
        side: 'left',
        onBeforeEnter: async () => {
          if (activePage.value !== 'overview') activePage.value = 'overview'
          await waitForElement('#dash-activity')
        },
      }
    : {
        target: '#dash-view-all-link',
        title: 'Recent activity',
        description: 'Every new order shows up in this list. Click through for the full history.',
        side: 'bottom',
        onBeforeEnter: async () => {
          if (activePage.value !== 'overview') activePage.value = 'overview'
          await waitForElement('#dash-view-all-link')
        },
      },
])

const page = useTemplateRef<{ reset?: () => void }>('page')
defineExpose({
  /** Resets the current page's own state (a pinned chart day, an open file). */
  resetPage: () => page.value?.reset?.(),
})
</script>

<style scoped>
.dash-shell {
  position: relative;
  display: flex;
  align-items: stretch;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-surface);
  overflow: hidden;
  background: var(--ui-surface);
  box-shadow: var(--ui-panel-shadow);
  block-size: 100%;
}

/* Named container — the space actually left AFTER the sidebar (not the shell's
   total width, which the sidebar eats into) drives the @container queries
   below, and OverviewPage.vue's own. */
.dash-main {
  container-type: inline-size;
  container-name: dash-main;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
}

.dash-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1.25rem;
  border-block-end: 1px solid var(--ui-border);
}

.dash-header-titles {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-inline-size: 0;
  overflow: hidden;
}

.dash-crumb {
  min-inline-size: 0;
  overflow: hidden;
}
.dash-crumb :deep(.ui-breadcrumb-list) {
  font-size: 0.75rem;
  gap: 0.375rem;
  flex-wrap: nowrap;
  overflow: hidden;
}

.dash-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dash-header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.dash-themes {
  display: grid;
  gap: 0.25rem;
  inline-size: 13rem;
  padding: 0.35rem;
}

.dash-themes :deep(.dash-themes-list) {
  display: grid;
  gap: 0.125rem;
}

.dash-themes :deep(.dash-theme-option) {
  justify-content: start;
  gap: 0.6rem;
}

.dash-themes :deep(.dash-themes-all) {
  justify-content: space-between;
  border-block-start: 1px solid var(--ui-border);
  border-radius: 0;
  margin-block-start: 0.25rem;
  color: var(--ui-text-muted);
}

.dash-theme-chip {
  display: inline-flex;
  flex-shrink: 0;
  vertical-align: -0.2em;
  margin-inline-end: 0.15rem;
  overflow: hidden;
  inline-size: 1rem;
  block-size: 1rem;
  border-radius: 999px;
  box-shadow: 0 0 0 1px var(--ui-border);
}

.dash-theme-chip > span {
  flex: 1;
}

.dash-search {
  inline-size: 15rem;
  cursor: pointer;
  transition: transform var(--ui-duration-press) var(--ui-ease-out);
}
.dash-search:active {
  transform: scale(0.99);
}
.dash-content {
  flex: 1 1 auto;
  padding: 0.875rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  min-inline-size: 0;
  overflow: auto;
}

/* Windows draws every scrollbar solid and always on. Inside the demo's
   widgets (palette, tree, tables, code) they'd be noise the fades already
   cover; the main area keeps a thin, quiet one so it still reads as scrollable. */
.dash-shell :deep(*) {
  scrollbar-width: none;
}
.dash-shell .dash-content {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in oklch, var(--ui-text) 18%, transparent) transparent;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Shrinks to icon-only rather than `display: none` — a hidden target has no
   layout box, and Tour's own step 2 points right at this element. */
@container dash-main (max-width: 36rem) {
  .dash-search {
    inline-size: 2.25rem;
    padding-inline: 0;
    position: relative;
  }
  .dash-search :deep(.ui-input-start) {
    position: absolute;
    inset: 0;
    justify-content: center;
    pointer-events: none;
  }
  .dash-search :deep(.ui-input-end) {
    display: none;
  }
  .dash-search :deep(.ui-input-el)::placeholder {
    color: transparent;
  }
}
</style>
