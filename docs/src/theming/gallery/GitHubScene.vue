<template>
  <div ref="frame" class="frame">
    <div class="app">
      <header class="top">
        <Button
          v-tooltip="'Open global navigation'"
          icon
          variant="outline"
          aria-label="Open global navigation"
          ><PhList
        /></Button>
        <PhGithubLogo :size="32" weight="fill" class="mark" aria-hidden="true" />
        <span class="context">Feed</span>
        <span class="grow" />
        <ButtonGroup class="search-join" aria-label="Search">
          <Button
            variant="outline"
            class="search"
            aria-label="Search or jump to"
            @click="searching = true"
          >
            <template #leading><PhMagnifyingGlass /></template>
            <span class="search-text">Type <Kbd class="slash">/</Kbd> to search</span>
          </Button>
          <Button
            v-tooltip="{ content: 'Command palette', keys: ['⌘', '⇧', 'K'] }"
            icon
            variant="outline"
            aria-label="Command palette"
            @click="searching = true"
            ><PhTerminal
          /></Button>
        </ButtonGroup>
        <!-- One control, two halves: SplitButton joins them and owns the menu. -->
        <SplitButton
          v-tooltip="'Chat with Copilot'"
          class="wide"
          variant="outline"
          :items="copilotItems"
          align="end"
          aria-label="Chat with Copilot"
          trigger-label="Open Copilot menu"
          :ui="{ main: 'copilot-main', trigger: 'caret' }"
        >
          <template #leading><PhRobot /></template>
          <template #chevron><PhCaretDown weight="fill" class="caret-icon" /></template>
        </SplitButton>
        <span class="divider wide" aria-hidden="true" />
        <Menu :items="createItems" align="end">
          <template #trigger>
            <Button
              v-tooltip="'Create new…'"
              variant="outline"
              class="create"
              aria-label="Create new"
              :ui="{ trailing: { style: { minInlineSize: 0, marginInlineStart: '0.375rem' } } }"
            >
              <template #leading><PhPlus /></template>
              <template #trailing><PhCaretDown weight="fill" class="caret-icon" /></template>
            </Button>
          </template>
        </Menu>
        <Button
          v-tooltip="'Your issues'"
          icon
          variant="outline"
          class="wide"
          aria-label="Your issues"
        >
          <PhRecord />
        </Button>
        <Button
          v-tooltip="'Your pull requests'"
          icon
          variant="outline"
          class="wide"
          aria-label="Your pull requests"
        >
          <PhGitPullRequest />
        </Button>
        <Button
          v-tooltip="'Your repositories'"
          icon
          variant="outline"
          class="wide"
          aria-label="Your repositories"
        >
          <PhBookBookmark />
        </Button>
        <Popover open-on-trigger-click align="end" :ui="{ body: 'inbox' }">
          <template #trigger>
            <Button
              v-tooltip="'You have unread notifications'"
              icon
              variant="outline"
              aria-label="You have unread notifications"
            >
              <template #badge><Badge v-if="unread" dot variant="primary" /></template>
              <PhTray />
            </Button>
          </template>
          <div class="inbox-head">
            <h2>Notifications</h2>
            <Button variant="ghost" size="sm" @click="unread = false">Mark all as read</Button>
          </div>
          <ul class="inbox-list">
            <li v-for="note in notes" :key="note.title" :class="unread && 'unread'">
              <component :is="note.icon" class="inbox-icon" :class="note.tone" />
              <div>
                <p class="when">{{ note.repo }}</p>
                <p>{{ note.title }}</p>
              </div>
              <span class="when">{{ note.when }}</span>
            </li>
          </ul>
        </Popover>
        <Menu :items="userItems" align="end">
          <template #trigger>
            <Button variant="ghost" :ui="{ root: 'me-trigger' }" aria-label="Open user navigation">
              <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="me" />
            </Button>
          </template>
          <template #header>
            <div class="user-head">
              <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" />
              <div>
                <p class="name">Mini-Sylar</p>
                <p class="when">Maintainer of vael-ui</p>
              </div>
            </div>
          </template>
        </Menu>
      </header>

      <CommandPalette
        v-model:open="searching"
        :items="searchItems"
        :container="frame"
        placeholder="Search or jump to…"
      />

      <div class="body">
        <nav class="side" aria-label="Dashboard">
          <div v-hover-indicator="'.nav-item'" class="group">
            <Button
              v-for="item in nav"
              :key="item.key"
              variant="ghost"
              block
              :ui="{ root: 'nav-item' }"
              :pressed="view === item.key"
              @update:pressed="(on) => on && (view = item.key)"
            >
              <template #leading><component :is="item.icon" /></template>
              {{ item.label }}
              <template #trailing>
                <PhPushPin
                  :weight="view === item.key ? 'fill' : 'regular'"
                  :class="['pin', view === item.key && 'pin-on']"
                />
              </template>
            </Button>
          </div>
          <Separator class="rule" />
          <div class="side-head">
            <h2>Top repositories</h2>
            <Button
              v-model:pressed="finding"
              v-tooltip="'Find a repository'"
              icon
              variant="ghost"
              size="sm"
              aria-label="Find a repository"
            >
              <PhMagnifyingGlass />
            </Button>
          </div>
          <Input
            v-if="finding"
            v-model="query"
            size="sm"
            class="find"
            placeholder="Find a repository…"
            aria-label="Find a repository"
            autofocus
          />
          <div v-hover-indicator="'.repo-link'" class="group">
            <a v-for="repo in shownRepos" :key="repo" href="#" class="repo-link" @click.prevent>
              <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="tiny" />
              <span class="repo-name">Mini-Sylar/{{ repo }}</span>
            </a>
          </div>
          <Button
            v-if="!query && repos.length > 6"
            variant="ghost"
            size="sm"
            :ui="{ root: 'show-more' }"
            @click="allRepos = !allRepos"
            >{{ allRepos ? 'Show less' : 'Show more' }}</Button
          >
          <p v-if="query && !shownRepos.length" class="show-more">No repositories match.</p>
        </nav>

        <div class="page">
          <ScrollArea class="scroll" aria-label="Feed">
            <div class="cols">
              <main class="feed">
                <div class="feed-head">
                  <h1>Feed</h1>
                  <Popover open-on-trigger-click align="end" :ui="{ body: 'filter-panel' }">
                    <template #trigger>
                      <Button variant="secondary" size="sm">
                        <template #leading><PhFunnelSimple /></template>
                        Filter
                        <template #badge
                          ><Badge
                            v-if="hidden"
                            variant="primary"
                            :count="hidden"
                            :aria-label="`${hidden} hidden`"
                        /></template>
                      </Button>
                    </template>
                    <template #default="{ close }">
                      <p class="filter-title">Show in your feed</p>
                      <div v-for="kind in kinds" :key="kind.key" class="filter-row">
                        <Checkbox v-model="kind.on" :label="kind.label" />
                        <p class="when">{{ kind.hint }}</p>
                      </div>
                      <div class="filter-foot">
                        <Button
                          variant="ghost"
                          size="sm"
                          @click="kinds.forEach((k) => (k.on = true))"
                        >
                          Reset
                        </Button>
                        <Button variant="primary" size="sm" @click="close()">Save</Button>
                      </div>
                    </template>
                  </Popover>
                </div>

                <!-- Starred -->
                <Card :ui="postUi">
                  <div class="event">
                    <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="actor">
                      <template #badge>
                        <span class="event-badge star"><PhStar weight="fill" /></span>
                      </template>
                    </Avatar>
                    <div class="event-text">
                      <p>
                        <Popover
                          open-on-trigger-hover
                          side="bottom"
                          align="start"
                          :ui="{ body: 'hovercard' }"
                        >
                          <template #trigger>
                            <a href="#" class="name" @click.prevent>Mini-Sylar</a>
                          </template>
                          <div class="hc-head">
                            <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="lg" />
                            <Button v-model:pressed="following" variant="secondary" size="sm">{{
                              following ? 'Unfollow' : 'Follow'
                            }}</Button>
                          </div>
                          <p class="name">Mini-Sylar</p>
                          <p class="desc">Building vael-ui, Vapor-first components for Vue.</p>
                          <p class="meta">
                            <span
                              ><PhUsers /> <AnimatedNumber :value="following ? 43 : 42" />
                              followers</span
                            >
                            <span><PhMapPin /> Accra, Ghana</span>
                          </p>
                        </Popover>
                        starred a repository
                      </p>
                      <p class="when">1 hour ago</p>
                    </div>
                    <Menu :items="postItems" align="end">
                      <template #trigger>
                        <Button icon variant="ghost" size="sm" aria-label="More options">
                          <PhDotsThree weight="bold" />
                        </Button>
                      </template>
                    </Menu>
                  </div>
                  <div class="well">
                    <div class="repo-head">
                      <Avatar :src="avatar('antfu')" name="antfu" size="sm" class="tiny" />
                      <a href="#" class="repo-title" @click.prevent>antfu/img-auto-parallax</a>
                      <SplitButton
                        variant="secondary"
                        size="sm"
                        :items="starItems"
                        trigger-label="Add this repository to a list"
                        align="end"
                        @click="toggle('parallax')"
                      >
                        <template #leading
                          ><PhStar
                            :weight="stars.parallax ? 'fill' : 'regular'"
                            :class="stars.parallax && 'star-on'"
                        /></template>
                        {{ stars.parallax ? 'Starred' : 'Star' }}
                      </SplitButton>
                    </div>
                    <p class="desc">
                      An &lt;img&gt; drop-in WebComponent that brings any photo to life with depth
                      and parallax effects, right on the device.
                    </p>
                    <p class="meta">
                      <span><i class="lang" style="background: #3178c6" />TypeScript</span>
                      <span><PhStar /> <AnimatedNumber :value="stars.parallax ? 747 : 746" /></span>
                    </p>
                  </div>
                </Card>

                <!-- Release -->
                <Card :ui="postUi">
                  <div class="event">
                    <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="actor">
                      <template #badge>
                        <span class="event-badge release"><PhTag weight="fill" /></span>
                      </template>
                    </Avatar>
                    <div class="event-text">
                      <p><a href="#" class="name" @click.prevent>Mini-Sylar/vael-ui</a> released</p>
                      <p class="when">6 days ago</p>
                    </div>
                    <Button variant="secondary" size="sm">
                      <template #leading><PhHeart class="heart" /></template>
                      Sponsor
                    </Button>
                    <Menu :items="postItems" align="end">
                      <template #trigger>
                        <Button icon variant="ghost" size="sm" aria-label="More options">
                          <PhDotsThree weight="bold" />
                        </Button>
                      </template>
                    </Menu>
                  </div>
                  <h3 class="release-title">vael-ui@0.5.8</h3>
                  <div class="well markdown">
                    <h4>Patch Changes</h4>
                    <h5>Features</h5>
                    <ul>
                      <li>
                        <strong>useColorScheme:</strong> design your own theme switch with
                        <code>motion</code>, written like a component’s <code>motion</code>.
                      </li>
                    </ul>
                    <div class="code">
                      <pre><code>const { setMode } = useColorScheme({
  motion: { duration: 800, exit: { old: { scale: 0, rotate: -180 } } },
})</code></pre>
                      <Button
                        v-tooltip="copied ? 'Copied!' : 'Copy'"
                        icon
                        variant="secondary"
                        size="sm"
                        aria-label="Copy"
                        class="copy"
                        @click="copy"
                      >
                        <PhCheck v-if="copied" class="ok" />
                        <PhCopy v-else />
                      </Button>
                    </div>
                    <ul>
                      <li>
                        <strong>Combobox:</strong> when your text matches nothing, the list says so:
                        <code>No results for "kiwi"</code>.
                      </li>
                    </ul>
                    <a href="#" class="read-more" @click.prevent>Read more</a>
                  </div>
                  <p class="label">Contributors</p>
                  <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="actor" />
                  <div class="reactions">
                    <Popover open-on-trigger-click side="top" align="start">
                      <template #trigger>
                        <Button
                          v-tooltip="'Add a reaction'"
                          icon
                          variant="secondary"
                          size="sm"
                          :ui="{ root: 'pill' }"
                          aria-label="Add a reaction"
                        >
                          <PhSmiley />
                        </Button>
                      </template>
                      <template #default="{ close }">
                        <div class="emoji-row">
                          <Button
                            v-for="r in reactions"
                            :key="r.emoji"
                            v-tooltip="r.name"
                            variant="ghost"
                            size="sm"
                            :pressed="r.mine"
                            :aria-label="r.name"
                            @update:pressed="(on) => ((r.mine = !!on), close())"
                            >{{ r.emoji }}</Button
                          >
                        </div>
                      </template>
                    </Popover>
                    <template v-for="r in reactions" :key="r.emoji">
                      <Button
                        v-if="r.count + (r.mine ? 1 : 0) > 0"
                        v-model:pressed="r.mine"
                        v-tooltip="r.name"
                        variant="secondary"
                        size="sm"
                        :ui="{ root: 'pill' }"
                        :aria-label="`${r.name}, ${r.count + (r.mine ? 1 : 0)}`"
                      >
                        {{ r.emoji }}
                        <AnimatedNumber class="count" :value="r.count + (r.mine ? 1 : 0)" />
                      </Button>
                    </template>
                  </div>
                </Card>

                <!-- Trending -->
                <Card :ui="postUi">
                  <p class="kicker">
                    <PhChartLineUp /> Trending repositories <span aria-hidden="true">·</span>
                    <a href="#" class="see-more" @click.prevent>See more</a>
                  </p>
                  <ul class="rows">
                    <li v-for="repo in trending" :key="repo.name">
                      <div class="repo-head">
                        <Avatar
                          :src="avatar(repo.name.split('/')[0]!)"
                          :name="repo.name"
                          size="sm"
                          class="tiny"
                        />
                        <a href="#" class="repo-title" @click.prevent>{{ repo.name }}</a>
                        <SplitButton
                          variant="secondary"
                          size="sm"
                          :items="starItems"
                          trigger-label="Add this repository to a list"
                          align="end"
                          @click="toggle(repo.name)"
                        >
                          <template #leading
                            ><PhStar
                              :weight="stars[repo.name] ? 'fill' : 'regular'"
                              :class="stars[repo.name] && 'star-on'"
                          /></template>
                          {{ stars[repo.name] ? 'Starred' : 'Star' }}
                        </SplitButton>
                      </div>
                      <p class="desc">{{ repo.desc }}</p>
                      <p class="meta">
                        <span v-if="repo.lang"
                          ><i class="lang" :style="{ background: repo.colour }" />{{
                            repo.lang
                          }}</span
                        >
                        <span><PhStar /> {{ repo.stars }}</span>
                      </p>
                    </li>
                  </ul>
                </Card>

                <!-- Recommended -->
                <Card :ui="postUi">
                  <p class="kicker"><PhStar /> Recommended for you</p>
                  <div class="repo-head">
                    <Avatar :src="avatar('nitrojs')" name="nitrojs" size="sm" class="tiny" />
                    <a href="#" class="repo-title" @click.prevent>nitrojs/nitro</a>
                    <SplitButton
                      variant="secondary"
                      size="sm"
                      :items="starItems"
                      trigger-label="Add this repository to a list"
                      align="end"
                      @click="toggle('nitro')"
                    >
                      <template #leading
                        ><PhStar
                          :weight="stars.nitro ? 'fill' : 'regular'"
                          :class="stars.nitro && 'star-on'"
                      /></template>
                      {{ stars.nitro ? 'Starred' : 'Star' }}
                    </SplitButton>
                  </div>
                  <p class="desc">
                    Next Generation Server Toolkit. Create web servers with everything you need and
                    deploy them wherever you prefer.
                  </p>
                  <p class="meta">
                    <span><i class="lang" style="background: #3178c6" />TypeScript</span>
                    <span><PhStar /> 11.5k</span>
                  </p>
                </Card>

                <!-- Second release -->
                <Card :ui="postUi">
                  <div class="event">
                    <Avatar :src="avatar('Mini-Sylar')" name="Mini-Sylar" size="sm" class="actor">
                      <template #badge>
                        <span class="event-badge release"><PhTag weight="fill" /></span>
                      </template>
                    </Avatar>
                    <div class="event-text">
                      <p>
                        <a href="#" class="name" @click.prevent>Mini-Sylar/vael-form</a> released
                      </p>
                      <p class="when">5 days ago</p>
                    </div>
                    <Menu :items="postItems" align="end">
                      <template #trigger>
                        <Button icon variant="ghost" size="sm" aria-label="More options">
                          <PhDotsThree weight="bold" />
                        </Button>
                      </template>
                    </Menu>
                  </div>
                  <h3 class="release-title">vael-form@0.0.6</h3>
                  <div class="well markdown">
                    <h4>Patch Changes</h4>
                    <h5>Fixes</h5>
                    <ul>
                      <li>
                        <strong><code>aria-required</code> on a nullable field:</strong> a field
                        that takes <code>null</code> accepts an empty answer, so it no longer gets
                        <code>aria-required</code>.
                      </li>
                      <li>
                        <strong
                          >No <code>min</code>/<code>max</code> from Zod’s
                          <code>.int()</code>:</strong
                        >
                        a bound that is only the safe-integer range is left off.
                      </li>
                    </ul>
                    <a href="#" class="read-more" @click.prevent>Read more</a>
                  </div>
                </Card>

                <Button variant="outline" block :ui="{ root: 'more' }">More</Button>
              </main>

              <aside class="rail" aria-label="Changelog">
                <Card class="changelog" :ui="changelogUi">
                  <h2>Latest from our changelog</h2>
                  <Timeline
                    :items="changelog"
                    :current="0"
                    :item-key="(item) => item.title"
                    continues
                    :ui="{ root: { style: { '--ui-timeline-marker-size': '1.125rem' } } }"
                  >
                    <template #item="{ item }">
                      <p class="when">{{ item.when }}</p>
                      <a href="#" @click.prevent>{{ item.title }}</a>
                      <a
                        v-if="item === changelog[changelog.length - 1]"
                        href="#"
                        class="view-all"
                        @click.prevent
                        >View changelog →</a
                      >
                    </template>
                  </Timeline>
                </Card>
              </aside>
            </div>

            <footer class="foot">
              <PhGithubLogo :size="24" weight="fill" aria-hidden="true" />
              <a v-for="link in footer" :key="link" href="#" @click.prevent>{{ link }}</a>
            </footer>
          </ScrollArea>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef, useTemplateRef } from 'vue'
import {
  AnimatedNumber,
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  Card,
  Checkbox,
  CommandPalette,
  Input,
  Kbd,
  Menu,
  Popover,
  ScrollArea,
  Separator,
  SplitButton,
  Timeline,
  vHoverIndicator,
  vTooltip,
} from 'vael-ui'
import type { CommandPaletteItem, MenuEntry } from 'vael-ui'
import {
  PhBookBookmark,
  PhCaretDown,
  PhChartLineUp,
  PhCheck,
  PhCode,
  PhCopy,
  PhDesktop,
  PhDotsThree,
  PhFunnelSimple,
  PhGithubLogo,
  PhGitPullRequest,
  PhGear,
  PhGitMerge,
  PhGlobe,
  PhHeart,
  PhHouse,
  PhKanban,
  PhList,
  PhMagnifyingGlass,
  PhMapPin,
  PhPlus,
  PhPushPin,
  PhRecord,
  PhRobot,
  PhSignOut,
  PhSmiley,
  PhStar,
  PhTag,
  PhTerminal,
  PhTray,
  PhUploadSimple,
  PhUser,
  PhUsers,
} from '@phosphor-icons/vue'

// A panel's content, stacked: the body's layout as a style, no selector into the Card.
const postUi = { body: { style: { display: 'grid', gap: '0.75rem' } } }
const changelogUi = { body: { style: { display: 'grid', gap: '1rem' } } }
// Saved copies of the public avatars (docs/public), so the page never calls GitHub.
const avatar = (login: string) => `/gallery/avatars/${login}.png`

const nav = [
  { key: 'home', label: 'Home', icon: PhHouse },
  { key: 'feed', label: 'Feed', icon: PhGlobe },
]
const view = shallowRef('feed')
const frame = useTemplateRef<HTMLElement>('frame')
const searching = shallowRef(false)
const unread = shallowRef(true)
const following = shallowRef(false)
const finding = shallowRef(false)
const query = shallowRef('')
const allRepos = shallowRef(false)

const copied = shallowRef(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
function copy() {
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 2000)
}

const reactions = reactive([
  { emoji: '👍', name: 'Thumbs up', count: 2, mine: false },
  { emoji: '🎉', name: 'Hooray', count: 1, mine: false },
  { emoji: '❤️', name: 'Heart', count: 0, mine: false },
  { emoji: '🚀', name: 'Rocket', count: 0, mine: false },
  { emoji: '👀', name: 'Eyes', count: 0, mine: false },
])
const kinds = reactive([
  { key: 'stars', label: 'Stars', hint: 'Repositories people you follow star', on: true },
  { key: 'releases', label: 'Releases', hint: 'New versions of what you watch', on: true },
  { key: 'trending', label: 'Trending', hint: 'Repositories gaining stars this week', on: true },
  { key: 'sponsors', label: 'Sponsors', hint: 'People you follow sponsoring others', on: false },
])
const hidden = computed(() => kinds.filter((k) => !k.on).length)

const createItems: MenuEntry[] = [
  { label: 'New repository', icon: PhBookBookmark },
  { label: 'Import repository', icon: PhUploadSimple },
  { label: 'New codespace', icon: PhDesktop },
  { label: 'New gist', icon: PhCode },
  { type: 'separator' },
  { label: 'New organization', icon: PhUsers },
  { label: 'New project', icon: PhKanban },
]
const copilotItems: MenuEntry[] = [
  { label: 'New conversation', icon: PhRobot, shortcut: '⌘I' },
  { label: 'Open in immersive', icon: PhDesktop },
  { type: 'separator' },
  { label: 'Copilot settings', icon: PhGear },
]
const userItems: MenuEntry[] = [
  { label: 'Your profile', icon: PhUser },
  { label: 'Your repositories', icon: PhBookBookmark },
  { label: 'Your stars', icon: PhStar },
  { type: 'separator' },
  { label: 'Settings', icon: PhGear },
  { label: 'Sign out', icon: PhSignOut },
]
const postItems: MenuEntry[] = [
  { label: 'Show less activity like this' },
  { label: 'Unfollow Mini-Sylar' },
  { type: 'separator' },
  { label: 'Report', danger: true },
]
const notes = [
  {
    icon: PhGitPullRequest,
    tone: 'open',
    repo: 'Mini-Sylar/vael-ui',
    title: 'Theme engine and a typed part registry',
    when: '2h',
  },
  {
    icon: PhGitMerge,
    tone: 'merged',
    repo: 'Mini-Sylar/vael-form',
    title: 'aria-required on nullable fields',
    when: '5d',
  },
  { icon: PhRecord, tone: 'open', repo: 'Mini-Sylar/vael-ui', title: 'Theme creator', when: '1w' },
]
const stars = reactive<Record<string, boolean>>({ 'GoogleChrome/modern-web-guidance': true })
const toggle = (key: string) => (stars[key] = !stars[key])
const starItems = [{ label: 'Add to list' }, { label: 'Create list' }]

const repos = [
  'vael-ui',
  'vael-form',
  'vael-ui-skills',
  'express-typed-router',
  'shopify-app-vue-template',
  'Anime-Info-Platform',
  'core',
  'vue-router',
]
const shownRepos = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (q) return repos.filter((r) => r.toLowerCase().includes(q))
  return allRepos.value ? repos : repos.slice(0, 6)
})
const searchItems: CommandPaletteItem[] = [
  ...repos.map((r, i) => ({
    id: `repo-${i}`,
    label: `Mini-Sylar/${r}`,
    icon: PhBookBookmark,
    group: 'Repositories',
  })),
  { id: 'dash', label: 'Dashboard', icon: PhHouse, group: 'Pages' },
  { id: 'notes', label: 'Notifications', icon: PhTray, group: 'Pages' },
  { id: 'issues', label: 'Your issues', icon: PhRecord, group: 'Pages' },
  { id: 'pulls', label: 'Your pull requests', icon: PhGitPullRequest, group: 'Pages' },
  { id: 'new', label: 'New repository', icon: PhPlus, group: 'Commands', shortcut: ['N'] },
  { id: 'theme', label: 'Switch theme', icon: PhGear, group: 'Commands' },
]
const trending = [
  {
    name: 'vitejs/vite',
    desc: 'Next generation frontend tooling. It’s fast!',
    lang: 'TypeScript',
    colour: '#3178c6',
    stars: '84.3k',
  },
  {
    name: 'GoogleChrome/modern-web-guidance',
    desc: 'Keep your coding agent up to date with the latest web best practices',
    lang: '',
    colour: '',
    stars: '28.7k',
  },
]
const changelog = [
  { when: '3 hours ago', title: 'Per-model token breakdown in the AI usage REST API' },
  { when: '5 hours ago', title: 'Billing usage report API limited to the past 24 months' },
  { when: '5 hours ago', title: 'Usage reports now include a user ID column' },
  { when: '7 hours ago', title: 'pull_request_target enforcement begins December 2' },
]
const footer = ['Terms', 'Privacy', 'Security', 'Status', 'Community', 'Docs', 'Contact']
</script>

<style scoped>
/* Measured from GitHub's feed: header, 6px panels, padding and type. */
.frame {
  container-type: inline-size;
}
.app {
  display: grid;
  grid-template-rows: 3.75rem minmax(0, 1fr);
  block-size: min(48rem, 88vh);
  color: var(--ui-text);
  font-size: 0.875rem;
  line-height: 1.5;
}
a {
  color: inherit;
  text-decoration: none;
}
p,
h1,
h2,
h3,
h4,
h5,
ul {
  margin: 0;
}

/* Header: the page's inset colour, outlined 2rem controls. */
.top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-inline: 1rem;
  border-block-end: 1px solid var(--ui-border);
  background: var(--ui-background);
}
.top :deep(.ui-button) {
  block-size: 2rem;
  min-inline-size: 2rem;
  color: var(--ui-text-muted);
}
/* Primer icons are 1rem beside 0.875rem text. */
.top :deep(.ui-button svg),
.event :deep(.ui-button svg) {
  inline-size: 1rem;
  block-size: 1rem;
}
/* GitHub's caret is a small triangle, about 60% of the plus beside it. */
.top .ui-button .caret-icon {
  inline-size: 0.625rem;
  block-size: 0.625rem;
}
.top :deep(.ui-button--icon) {
  inline-size: 2rem;
  padding: 0;
}
.mark {
  flex: none;
  margin-inline-start: 0.5rem;
}
.context {
  padding-inline: 0.5rem;
  font-weight: 600;
}
.grow {
  flex: 1;
}
.top .search {
  justify-content: start;
  inline-size: 12rem;
  font-weight: 400;
}
.search-text {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
/* GitHub's key hint is an outline, not a raised key. */
.slash {
  border-color: var(--ui-text-muted);
  background: transparent;
  box-shadow: none;
}
.top :deep(.copilot-main) {
  inline-size: 2rem;
  padding: 0;
}
.top :deep(.caret) {
  inline-size: 1.4375rem;
  min-inline-size: 1.4375rem;
}
.top .create {
  padding-inline: 0.5rem 0.4375rem;
}
.divider {
  inline-size: 1px;
  block-size: 1.25rem;
  margin-inline: 0.25rem;
  background: var(--ui-border);
}
.me {
  inline-size: 2rem;
  block-size: 2rem;
  margin-inline-start: 0.25rem;
}

.body {
  display: grid;
  grid-template-columns: 20rem minmax(0, 1fr);
  min-block-size: 0;
}

/* Sidebar: the surface colour, a muted line on its edge. */
.side {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 1rem;
  overflow: hidden;
  border-inline-end: 1px solid var(--gh-border-muted);
  background: var(--ui-surface);
}
.side .nav-item {
  justify-content: space-between;
  block-size: 2rem;
  padding-inline: 0.5rem;
  font-size: 0.875rem;
}
/* One highlight slides behind the rows; a row paints no hover of its own. */
.group {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}
.side .nav-item:not([aria-pressed='true']),
.side .nav-item:not([aria-pressed='true']):hover {
  --ui-button-bg: transparent;
}
.side .nav-item[aria-pressed='true'] {
  font-weight: 600;
}
.pin {
  color: var(--ui-text-muted);
}
.pin-on {
  color: var(--ui-primary);
}
.rule {
  margin-block: 1rem;
}
.side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline-start: 0.5rem;
  margin-block-end: 0.25rem;
}
.side-head .ui-button {
  color: var(--ui-text-muted);
}
.side-head h2 {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
}
.repo-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--ui-radius);
}
.tiny {
  flex: none;
  inline-size: 1rem;
  block-size: 1rem;
  font-size: 0.5rem;
}
.repo-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.show-more {
  padding: 0.5rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

/* The page behind the feed is the inset colour; panels sit on it. */
.page {
  position: relative;
  min-inline-size: 0;
  background: var(--ui-background);
}
.scroll {
  position: absolute;
  inset: 0;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 43.25rem) 18.25rem;
  justify-content: center;
  gap: 2.375rem;
  padding: 2.5rem 2.375rem 0;
}
.feed {
  display: grid;
  gap: 1rem;
  align-content: start;
}
.feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h1 {
  font-size: 1.5rem;
  font-weight: 600;
}
.event {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.actor {
  flex: none;
  inline-size: 2rem;
  block-size: 2rem;
}
.event-text {
  flex: 1;
  min-inline-size: 0;
  margin-inline-start: 0.25rem;
}
.name {
  font-weight: 600;
}
.event-text p:first-child {
  color: var(--ui-text-muted);
}
.event-text .name {
  color: var(--ui-text);
}
.when {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.event-badge {
  display: grid;
  place-items: center;
  inline-size: 1rem;
  block-size: 1rem;
  border-radius: 50%;
  font-size: 0.625rem;
  box-shadow: 0 0 0 2px var(--ui-surface);
}
.event-badge.star {
  background: var(--ui-surface);
  color: var(--gh-star);
}
.event-badge.release {
  background: var(--gh-emphasis);
  color: #ffffff;
}
.heart {
  color: var(--gh-sponsor);
}
.well {
  display: grid;
  gap: 0.5rem;
  padding: 1rem;
  border-radius: var(--ui-radius);
  background: var(--gh-well);
}
.repo-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.repo-title {
  flex: 1;
  min-inline-size: 0;
  font-weight: 600;
}
.star-on {
  color: var(--gh-star);
}
.desc {
  color: var(--ui-text);
  text-wrap: pretty;
}
.meta {
  display: flex;
  gap: 1rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.meta span {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-variant-numeric: tabular-nums;
}
.lang {
  inline-size: 0.75rem;
  block-size: 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 50%;
}
.release-title {
  font-size: 1.25rem;
  font-weight: 600;
}
/* Rendered release notes, the way markdown sets them. */
.markdown {
  gap: 1rem;
}
.markdown h4 {
  padding-block-end: 0.3em;
  border-block-end: 1px solid var(--gh-border-muted);
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.25;
}
.markdown h5 {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.25;
}
.markdown ul {
  display: grid;
  gap: 0.25rem;
  padding-inline-start: 2em;
}
.markdown code {
  padding: 0.2em 0.4em;
  border-radius: var(--ui-radius);
  background: var(--gh-neutral-muted);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 85%;
}
.code {
  position: relative;
}
.code pre {
  margin: 0;
  padding: 1rem;
  overflow: auto;
  border-radius: var(--ui-radius);
  background: var(--ui-surface);
  font-size: 85%;
  line-height: 1.45;
}
.code pre code {
  padding: 0;
  background: none;
  font-size: 100%;
}
.copy {
  position: absolute;
  inset-block-start: 0.5rem;
  inset-inline-end: 0.5rem;
}
.read-more {
  font-weight: 600;
  text-decoration: underline;
}
.label {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.reactions {
  display: flex;
  gap: 0.5rem;
}
.pill {
  border-radius: 2em;
}
.count {
  margin-inline-start: 0.25rem;
  font-variant-numeric: tabular-nums;
}
.kicker {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--ui-text-muted);
}
.see-more {
  color: var(--ui-primary);
  text-decoration: underline;
}
.rows {
  display: grid;
  padding: 0;
  list-style: none;
}
/* Rows run edge to edge of the panel, split by its own border colour. */
.rows li {
  display: grid;
  gap: 0.5rem;
  margin-inline: -1rem;
  padding: 1rem;
  border-block-start: 1px solid var(--ui-border);
}
.rows li:first-child {
  padding-block-start: 0.25rem;
  border-block-start: 0;
}
.rows li:last-child {
  padding-block-end: 0;
}
.more {
  color: var(--ui-primary);
}

/* Right rail: a rounder panel with a muted edge and a plain dotted list. */
.rail {
  min-inline-size: 0;
}
.changelog {
  border-color: var(--gh-border-muted);
  border-radius: 12px;
}
.changelog h2 {
  font-size: 0.875rem;
  font-weight: 600;
}
.changelog a {
  display: block;
  text-wrap: pretty;
}
.view-all {
  display: block;
  margin-block-start: 0.75rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 1rem;
  padding: 2.5rem 1rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

/* User menu trigger: the avatar alone, round. */
.top .me-trigger {
  inline-size: auto;
  min-inline-size: 0;
  padding: 0;
  border-radius: 50%;
}
.user-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
}

/* Inbox */
.inbox {
  inline-size: 22rem;
  padding: 0;
}
.inbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0.5rem 0.5rem 1rem;
  border-block-end: 1px solid var(--ui-border);
}
.inbox-head h2 {
  font-size: 0.875rem;
  font-weight: 600;
}
.inbox-list {
  display: grid;
  padding: 0;
  list-style: none;
}
.inbox-list li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-block-start: 1px solid var(--gh-border-muted);
  font-size: 0.875rem;
}
.inbox-list li:first-child {
  border-block-start: 0;
}
.inbox-list li.unread::after {
  content: '';
  align-self: center;
  inline-size: 0.5rem;
  block-size: 0.5rem;
  border-radius: 50%;
  background: var(--ui-primary);
}
.inbox-list li.unread {
  grid-template-columns: auto minmax(0, 1fr) auto auto;
}
.inbox-icon {
  margin-block-start: 0.125rem;
}
.inbox-icon.open {
  color: var(--gh-open);
}
.inbox-icon.merged {
  color: var(--gh-done);
}

/* Sidebar find and show more */
.find {
  margin-block: 0.25rem 0.5rem;
}
.side .show-more {
  justify-content: start;
  justify-self: start;
  padding-inline: 0.5rem;
  color: var(--ui-text-muted);
  font-weight: 400;
}

/* Feed filter */
.filter-panel {
  display: grid;
  gap: 0.75rem;
  inline-size: 18rem;
  padding: 1rem;
}
.filter-row {
  display: grid;
  gap: 0.125rem;
}
.filter-row .when {
  padding-inline-start: 1.75rem;
}
.filter-title {
  font-weight: 600;
}
.filter-foot {
  display: flex;
  justify-content: end;
  gap: 0.5rem;
  padding-block-start: 0.75rem;
  border-block-start: 1px solid var(--gh-border-muted);
}

/* Profile hover card */
.hovercard {
  display: grid;
  gap: 0.5rem;
  inline-size: 18rem;
  padding: 1rem;
  font-size: 0.875rem;
}
.hc-head {
  display: flex;
  align-items: start;
  justify-content: space-between;
}

/* Reaction picker */
.emoji-row {
  display: flex;
  gap: 0.125rem;
}
.ok {
  color: var(--gh-open);
}

@media (hover: hover) and (pointer: fine) {
  .name:hover,
  .repo-title:hover,
  .changelog a:hover,
  .view-all:hover,
  .show-more:hover,
  .foot a:hover {
    color: var(--ui-primary);
    text-decoration: underline;
  }
}

/* GitHub's breakpoints, scaled to the window: the rail goes first, then the sidebar. */
@container (max-width: 80rem) {
  .body {
    grid-template-columns: 16rem minmax(0, 1fr);
  }
  .cols {
    grid-template-columns: minmax(0, 43.25rem) 16rem;
    gap: 1.5rem;
    padding-inline: 1.5rem;
  }
}
@container (max-width: 62rem) {
  .cols {
    grid-template-columns: minmax(0, 43.25rem);
  }
  .rail,
  .wide {
    display: none;
  }
}
@container (max-width: 46rem) {
  .body {
    grid-template-columns: minmax(0, 1fr);
  }
  .side,
  .search-join,
  .context {
    display: none;
  }
  .cols {
    padding-inline: 1rem;
  }
}
</style>
