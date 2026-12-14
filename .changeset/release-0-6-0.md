---
'vael-ui': minor
---

![vael-ui 0.6.0](https://raw.githubusercontent.com/Mini-Sylar/vael-ui/main/.github/assets/release-0.6.0.png)

0.6.0 brings one typed theme for the whole app, a Chart component, and a library that mounts and opens faster across the board. It also adds `v-truncate`, Menu groups, ghost and plain fields, and attributes and `v-model` types that pass `strictTemplates`, plus more than a hundred fixes.

**On this page:** [Highlights](#highlights) · [Upgrading from 0.5](#upgrading-from-05) · [New](#new) · [Faster](#faster) · [Fixes](#fixes)

## Highlights

- **Themes:** a `theme` on ConfigProvider styles the whole app from one typed object: brand and neutral colours, dark mode, fonts, and any component by its parts, states, variants and sizes. A section can show its own light or dark scheme. [Theming guide](https://vael-ui.dev/theming)
- **Chart:** bars, lines, areas, pies and 23 more types from one `chart` object whose keys autocomplete from your rows. It's in `vael-ui/chart`, with `@tanstack/charts` as an optional peer. [Charts guide](https://vael-ui.dev/charts)
- **Faster:** closed overlays, menus and tooltips set up only their trigger until first used, and most components keep far fewer watchers. 100 closed Dialogs mount about 14% faster, and 100 Comboboxes in half the time.
- **`v-truncate`:** an ellipsis, a middle cut that keeps a file's extension (`report-…v2.pdf`), or a marquee that slides to the end on hover or focus.
- **Type-checked templates:** `id`, `aria-*`, listeners and element attributes (`href`, `to`, `autocomplete`, `form`) pass `strictTemplates`, and `v-model` writes back the type you bind.
- **Motion:** springs follow the exact curve, presses rise back on a spring, and `states`, `v-animate` and `animate()` can move `::before` and `::after`.

## Upgrading from 0.5

Most apps need no changes. Check this table if you do any of the following:

| If you…                                                                       | Do this                                                                                                                                   |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Use `vael-ui/vapor`                                                           | Install Vue `3.6.0-rc.19` exactly (`--save-exact`). The regular build works with any Vue `^3.5.0`.                                        |
| Animate a `forceMount` panel yourself, outside `motion`                       | Pass `:motion="false"`. A force-mounted overlay now plays its built-in motion.                                                            |
| Set `radius: '0px'` but want pill-shaped Badges, Switches or Slider tracks    | Badge, Switch, Slider, Progress's track, chips, ScrollArea's thumb and OtpInput's dash now follow `--ui-radius`. Theme their radius back. |
| Use Popover for a hint that only describes its trigger                        | Pass `:role="undefined"`. Popover's panel is now a non-modal `role="dialog"`.                                                             |
| Want white text on a light `primary` or `danger`                              | Set `--ui-primary-contrast`. The text colour now follows WCAG contrast, so `#818cf8` gets dark text.                                      |
| Style `.ui-select-option-check`                                               | Target `.ui-select-option[data-selected]::after`. The tick is now drawn by CSS.                                                           |
| Style `.ui-button-content` on a label-only Button                             | Use `ui.content` or `.ui-button-label`. A label-only Button no longer renders that box.                                                   |
| Need a SelectButton to fill its row                                           | Set `width: 100%` on `ui.root` and `flex: 1` on `ui.option`. It now hugs its options.                                                     |
| Place SpeedDial `quarter-circle` actions with `x`, `y` or `translate`         | These now offset from each action's spot. For the trigger's centre, use `translate: 'var(--ui-speed-dial-home)'`.                         |
| Bind a `clearable` Select, or a Checkbox to an array, under `strictTemplates` | A clearable Select can write `null`, so its model must allow it. A Checkbox's `value` must be one of its array's item type.               |
| Want a non-Gregorian calendar                                                 | Set `calendar` in `formatOptions`. Calendar and DatePicker now show Gregorian years in every locale.                                      |
| Want a different press depth                                                  | Set `--ui-button-press-scale`. Buttons press to `0.97` (`0.985` when `block`).                                                            |

Things that look or behave differently, with nothing to change:

- **Press feedback:** a pressed control rises back on a spring instead of snapping. With `motion: false` it doesn't move. Checkbox, Radio, ColorPicker, Dial, Knob, Slider and Sortable's handle press like Button.
- **Button loading:** the button eases to its new width in one move, and the spinner keeps spinning as it fades out.
- **DataTable `loading`:** with no rows yet, it draws placeholder rows. During a refresh it dims the rows already shown instead of emptying the table.
- **DataTable sorting:** empty cells stay last in both directions.
- **MenuList, Tree:** when the current row is scrolled out of view, the list scrolls it in as the highlight glides there.
- **Checkbox, Radio:** the fill shows at once and the tick or dot draws in over it.
- **Springs:** they follow the exact damped-spring curve, which is up to 8% different on very fast springs. The named springs settle within about 20 ms of before.
- **Keyframes in `states`:** an array holds its last frame while the state is on, as Motion's `whilePress` does, then eases back.
- **Reduced motion in `states`:** only opacity and colours change.
- **Select, Combobox:** an arrow key from a disabled option moves to the next one, as the APG says.
- **Tree checkboxes:** a folder's state counts only the leaves a click on it would change.
- **Resizable:** screen readers hear the split as a percent. `v-model:size` stays in pixels.
- **SpeedDial:** near a screen or container edge, it opens toward the side with room.
- **OtpInput:** it keeps the size of its cells in a taller grid row.
- **useWheel:** a wheel reaching an end at speed bounces no further than one from rest.

## New

### Chart

`import { Chart } from 'vael-ui/chart'` (or `'vael-ui/vapor/chart'`), then install `@tanstack/charts`.

```vue
<Chart
  :chart="{ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], stacked: true }"
  aria-label="Nights booked"
/>
```

- **28 types:** bar, line, area, pie and donut, plus scatter, heatmap, hexbin, histogram, box, violin, ridgeline, density, waterfall, candlestick, range, difference, radar, radialBar, rose, gauge, treemap, sunburst, waffle, funnel, sankey, network and map. A type's code loads the first time a chart uses it.
- **Series:** each takes a `label` and a `color` (a function can colour by value). `format`, `fill: 'dither'`, `referenceLines` and `axes: false` cover sparklines and figures.
- **Colours:** `--ui-chart-1` to `--ui-chart-8`, in light and dark. `--ui-chart-1` follows your brand. Your own CSS `fill` or `mask` wins.
- **Motion:** marks enter once the chart is in view, and spring to new data. `motion.initial` sets an entrance by part.
- **Interaction:** a tooltip that follows hover and the arrow keys, a `select` event, `v-model:active`, and `data-series` and `data-x` on every mark for styling.

### Theming

- **ConfigProvider `theme`:** one typed object, checked with `satisfies UiTheme`.
  - **Seeds:** `primary`, `danger`, `success`, `warning`, `info`, `radius` and `fontSize`.
  - **Colours:** the neutrals (`background`, `surface`, `muted`, `text`, `textMuted`, `border`, `panelShadow`) and `fontFamily`.
  - **Dark mode:** the neutrals flip by themselves. `dark: { … }` overrides any value, and `colorScheme: 'dark'` pins a one-scheme theme.
  - **Components:** styled by part, with states by their HTML and ARIA names, plus `variant`, `size`, `dark`, `'::before'` and `'::after'`.
  - **`vars` and `keyframes`:** your own variables and animation steps, scoped to the provider.
  - **Size:** a theme of seeds alone loads nothing extra. Other keys fetch about 12 KB on first use, and `defineTheme()` bundles it for apps rendered only in the browser.
- **Section schemes:** `<ConfigProvider :color-scheme="mode">` with `useColorScheme({ local: true })` gives one section its own light or dark scheme. Menus and popovers opened inside follow it.
- **useColorScheme:** `motion.enter` runs your own code for a switch (a shader, a canvas, GSAP), and `themeColor` keeps a phone's toolbar colour in step, darkening it under a modal's backdrop.
- **Scoped styles reach overlays:** a `<style scoped>` class matches every part of a teleported overlay that has a `ui` key, so `:deep()` is only needed for the rest.
- **`ui` types:** every component's `ui` prop has an exported type (`SelectUi`, `ButtonUi`, …) for `satisfies`.

### Components

- **Button:** alignment and truncation reach the label (`<Button block class="justify-start truncate">`), and `ui.inner` and `ui.content` style the boxes inside. An icon button's larger hit area moved to its inner layer, so `::after` is free for your own styles. `--ui-button-px` sets its side padding and keeps an icon's side 2px tighter, so both sides look even; `padding-inline` flattens that.
- **`as` takes a component** on Button, Card, BreadcrumbItem, Breadcrumb `items` and Menu and MenuList items, such as `:as="RouterLink" to="/docs"`.
- **ButtonGroup:** `:attached="false"` spaces the buttons apart and lets them wrap, still as one group.
- **BottomSheet:** a snap point of `height: 'fit'` rests at its content's height.
- **Breadcrumb:** a `#separator` slot and `trailingSeparator` when you pass `items`.
- **Checkbox:** `ui.check`, and an `#indicator` slot for your own mark.
- **DataTable:** `<Column expander>` puts the expand toggle in that column.
- **DatePicker:** `clearable`, plus `#start`, `#end` and `#display` slots, as on Input and Select.
- **Dialog, Drawer:** a `#title` slot that still names the dialog.
- **Ghost and plain fields:** `variant="ghost"` drops the border and background on Select, TreeSelect, CascadeSelect, Input, Textarea, InputNumber, Combobox, DatePicker, PasswordInput and Editable. `variant="plain"` drops the whole frame on the text fields, for a field inside your own frame.
- **Menu:** `{ type: 'group', label, items }` puts rows under a heading, in Menu, ContextMenu, SplitButton and MenuList. `ui.item` styles every row.
- **MenuList, Tree:** `indicatorGroup` lets several lists share one highlight. MenuList also takes `ui.indicator`, `--ui-menu-list-current-*` and `as`.
- **OtpInput:** `ui.cells`.
- **Popover:** `open-on-trigger-hover` makes a hover card, and `ui.body` styles the padded content box.
- **`close-on-history-back`** on Popover, Menu, Select, Combobox, DatePicker and TreeSelect: a back gesture closes the panel instead of leaving the page.
- **Radio:** `ui.frame`, `ui.dot` and `ui.text`, for colour swatches and tiles.
- **Resizable:** `--ui-resizable-handle-color`, and the panel eases onto where a drag settles.
- **SelectButton:** press the selected option and slide to another, as on an iOS segmented control.
- **Sortable:** `ui.content`, a `handle` motion part, and `virtualize` for long lists.
- **SpeedDial:** four corner directions (`'up-left'` and the rest), and `motion` states for `root`, `trigger` and `icon`.
- **SplitButton:** `#leading`, `#trailing` and `#chevron`.
- **Tabs:** with no default slot, it renders its own tabs from `items`, with a `#tab` slot and `indicator="underline"`.
- **Timeline:** `continues` runs the line past the last item.
- **Tree, TreeSelect:** a `#label` slot, `ui.branch`, `ui.group` and `--ui-tree-selected-bg`.
- **`v-truncate`:** `.middle` keeps a name's end and `.marquee` slides to it. `speed`, `delay` and `fade` tune the slide, and it never changes the text screen readers get.

### Motion and composables

- **`'::before'` and `'::after'`** animate in `animate()` (`pseudoElement`), `v-animate` and a component's `states`.
- **Motion style keys** for BottomSheet, ContextMenu and SplitButton, and `crisp: true` on the goo filter keeps icons and text sharp.
- **useScrollVelocity:** how fast the page or a container scrolls, in px per second.
- **useTabIndicator:** `follow({ from, size })` holds the indicator where a drag puts it.
- **useHistoryEntry:** the back-gesture close for a panel of your own.
- **useOverlayState:** `isOpen`, `isModalOpen` and `count` for the open overlays.
- **useFileDrop:** `browse()` opens the file picker, with no hidden input.
- **usePanZoom:** `zoomToElement()` and `wheelPan`.
- **useVirtualizer:** `scrollMargin` and `listEl` for lists that share a scroll container, and the focused row stays rendered.
- **One component by path:** `import('vael-ui/components/DataTable')` loads it alone, for components picked at runtime.
- **Unknown props warn** in development, once per component and attribute.

## Faster

Compared with 0.5.8:

| What                                                 | Faster by                           |
| ---------------------------------------------------- | ----------------------------------- |
| 100 Comboboxes mounting                              | about half the time                 |
| 300 Messages mounting                                | about a third                       |
| Opening 100 Accordion panels at once                 | over 40% (twice as fast with Vapor) |
| A page with many Tabs or SelectButtons switching     | 3 to 4 times                        |
| A light/dark switch on a page of 160 controls        | about half the work                 |
| 100 closed Menus with a Button each                  | about 16%, with half the memory     |
| 100 closed Dialogs with a Button each                | about 14%                           |
| 100 closed Tooltips with a Button each               | about 12%, with 30% less memory     |
| A few hundred rows with a Button and a Checkbox each | about 20%                           |
| A Popover opening                                    | 12% to 17%                          |
| A Select in a Field mounting                         | about 12%                           |

How:

- **Closed overlays wait.** Dialog, Popover, Tooltip, Menu, Select, Combobox, DatePicker and TreeSelect set up only their trigger until the pointer, focus or an idle moment reaches them. The first open is as fast as before.
- **Fewer watchers.** Each `v-model` is a prop and an event, motion keeps no watcher until it's customised, and opening and closing follow the render. A Button, Checkbox or Switch keeps one effect, its render. A Tabs instance keeps 7 instead of 16.
- **Fewer layout reads.** Sliding indicators, Accordion panels, floating panels, `v-scroll-mask` and field overlays measure once per frame, after layout.
- **Less code up front.** Placement code, the virtualizer, the loading animation, hover opening and the back-gesture close load only when used. An app without ButtonGroup skips its CSS.

## Fixes

**Security:** item data from a server can no longer run code.

- Menu, MenuList, ContextMenu, SplitButton and Breadcrumb leave out an item's `attrs` that could run script (`innerHTML`, `srcdoc`, a `javascript:` link, an event handler written as a string) and an `as` that names `script`, `iframe` or a similar tag. Development builds warn when they do.
- A theme value, in `ConfigProvider` or `generateThemeCss`, can't load a URL (`url()`, `image-set()`) or leave a bracket open. Before, a shared theme could make the page fetch from another site.

<details>
<summary>More than a hundred fixes, by area</summary>

**Overlays and floating panels**

- A panel stays beside a trigger in a sticky or fixed header while the page scrolls.
- A panel whose trigger hides as it closes fades out where it was, instead of flying to the corner.
- A panel whose trigger scrolls out of its list fades out until the trigger is back.
- Panels fit a phone screen: never wider than it, clear of the keyboard, the notch and the home indicator.
- A panel whose trigger is below the fold keeps the side its box has room for.
- A panel's scroll fade stays while it closes.
- On iOS, a list scrolled to its end inside a Dialog, Drawer, BottomSheet or Tour scrolls back at once.
- With `closeOnHistoryBack`, a link tapped inside a Dialog, Drawer or BottomSheet always opens its page.
- BottomSheet: a list scrolling inside it scrolls back up before the sheet drags, and the sheet holds its snap point when the keyboard opens.
- BottomSheet: reopened while closing, it turns back from where it is.
- Dialog, BottomSheet: a `background` on `ui.overlay` replaces the backdrop colour.
- Combobox in a Dialog: focus on open no longer opens its list, so the first Escape closes the dialog.
- Tooltip: a click inside an interactive tooltip closes it, and its fade-out reads as a fade, not a blink.
- `v-tooltip`: gliding to a shorter or longer label keeps the edge facing its trigger.
- Tour: the callout no longer slides back and forth when the page shifts after a step.
- Collapsible, Accordion: an open panel no longer traps popups inside its own layer.

**Menus, lists and highlights**

- Menu, CascadeSelect: hovering a row in a parent menu keeps the submenus it leads to open.
- Menu, CascadeSelect, Menubar: a submenu opened on hover leaves focus on its row, as a native menu does.
- Menu: a menu whose items are all disabled has no Tab stop.
- ContextMenu: Shift+F10 and the ContextMenu key open it below the focused element on every system.
- The hover highlight stays on the row under a still pointer when rows move, leave or get covered.
- A highlight moving between grouped lists passes under the heading between them, without a flash.
- MenuList: returning to a current row lands the highlight there, without sliding over every row above.
- A list hidden with `v-show` keeps its highlight where it was.
- The highlight goes at once when the rows under it go, such as a filter leaving a table empty.
- `v-hover-indicator`: glides in 200 ms in a list of rows, as MenuList, Tree and DataTable do, and follows rows that `v-animate` `layout` moves.
- Tabs: a long label stays on one line and the row scrolls, including when tabs grow after first showing.
- Tabs: a style in `ui.indicator` reaches the indicator.
- CommandPalette: the list uses `div`s, so a group heading no longer has a role HTML disallows.

**Select, Combobox and pickers**

- An empty list, or a search with no match, shows its message again (lost in 0.5.4).
- Select: a search with no match says `No results for "…"`, translatable as `select.emptyFor`.
- Search and typeahead fold more letters: "lodz" finds Łódź, "strasse" finds Straße, and typeahead folds accents.
- TreeSelect: with the filter on, reopening shows the selected item inside its folders.
- `useListbox`: `activeId` is `undefined` once the list shrinks past it.
- Select, Combobox: a page that used one is freed from memory when you leave it.
- Combobox with `multiple`: the chevron stays on the chips' line when they fit, instead of dropping to a second one.
- DatePicker: typing reads back the shown text in more locales (sv, he, ca, ja, el, fr-CA, zu, lv, bo).
- DatePicker: with `show-time` on a 12-hour clock, the time fields line up with the AM/PM switch.

**Forms and fields**

- Form controls with `form="id"` post, reset and validate with the form they name.
- Checkbox, Switch, RadioGroup: a declined change leaves the native input matching the model.
- Checkbox, Radio, Switch: a `@click` fires once per click.
- InputNumber, `useNumberFormat`: text that isn't a number (`"12a"`, `"0x1A"`) parses as `null`, and "1.1%" gives exactly `0.011`.
- Slider, Knob, Dial, InputNumber: steps land on the grid starting at `min`.
- A field opening inside a Dialog or Popover centres its placeholder, and its overlay text follows a font change.
- Editable: opening `#edit` focuses its text field.
- Editable: one rendered on the server already editing no longer crashes the render.
- OtpInput: typing with the caret moved back replaces the next character.

**Buttons, tags and text**

- Button: an icon or Avatar in the label is centred at any size, and a hidden icon stays hidden.
- Button: one with only a leading icon is centred, with even padding.
- Button: a button that never loaded keeps no hidden box, which halved hover frame work in long lists.
- Button: `as="a"` isn't underlined.
- Button, Tag: a truncated label keeps its descenders.
- AnimatedText: `text-overflow: ellipsis` works on it.
- AnimatedNumber: digits share one baseline (Safari symbols too), copying gives the number alone, and it no longer adds scroll height.
- Text for screen readers only stays inside its box, so it can't widen a phone's page.
- Right to left: icon hit areas, OtpInput's caret, Knob's indicator and DataTable's resize line are centred.

**Tree, DataTable and Sortable**

- Sortable with a group: a card can land at the very top of another list.
- Sortable, Tree, DataTable, `v-draggable`: the dragged copy floats above a Dialog or Drawer its list is in.
- Sortable: during an async `beforeDrop`, the dragged card sits under the sheet that asks.
- Tree, Sortable: a row dragged above the first row goes first.
- Tree: a drop in a filtered tree lands where the drag showed, and the lower edge of an open folder drops after its children.
- Tree, Calendar: a Select, switch or other control in a row keeps its click.
- Tree with `virtualize`: rows are measured at once, and scrolling to a deep row keeps it in view.
- `moveTreeNode`: moves write back through `setChildren` when `getChildren` returns a copy.
- DataTable: expand and selection controls show whole with `scroll-height`, a pinned header matches the rest, and stacked cards fit a narrow screen.
- DataTable: `NaN` cells don't break a sort, and a duplicated `columnOrder` field draws once.
- `useVirtualizer`: rows are placed with `top`, so a row's entrance rises from its own place, and a late scroll container or rows arriving above keep the right rows and focus.

**Motion**

- `v-animate`: an `initial` entrance plays before an `animate` look holds, and a scrolled element exits from where it was.
- `v-animate`: `x` and `y` with their own timing land where they say beside `scale` or `rotate`.
- `v-animate` live values: CSS variables and values with units work, and `x` mirrors when direction changes.
- `v-animate` `layoutId`: a move clips to scrollers and cards it passes through, and the copy keeps the element's content.
- `v-animate` `states`: removing states restores the look, and a disabled control takes no `hover`.
- `v-animate` and `animate()`: numbers on `flexBasis`, `zoom`, `lineHeight` and `zIndex` get their unit, and `after` with a negative `delay` overlaps.
- Inside overlays, `v-animate`, `animate()` and the gesture composables ride the ConfigProvider's spring.
- Every component's `motion`, and Accordion, Dock, SwipeToReveal, Toaster, Sortable, Drawer and BottomSheet, follow the ConfigProvider's and motion style's springs.
- `animate()`: `stop()` and the rest after it ends leave the element at its end.
- `settled()` waits for motion code still loading and for vael-ui's CSS animations.
- `useTween`, `useSpringValue`, `mapRange`: the provider's spring, no `NaN` lock-up, and downward ranges map correctly.
- `parseMotionStyle` lists every value it drops.
- Drawer: the default slot's `target` and `phase` type-check.
- Server rendering: `v-animate`'s CSS first paint follows the provider's spring and `motion: false`.

**Gestures**

- `useWheel`: a wheel notch moves one tall item, a tap mid-flight rests on the nearest item, and `user-select` is restored.
- `useWheel`, `usePanZoom`: a fast fling back from past an end keeps its speed.
- `usePanZoom`: swapped content zooms around the right point, also while it's still flying in.
- `useDrag`: a tap that catches a thrown element reports `onRest`.
- `useDragSelect`: a click while the band settles ends it.
- The gesture composables don't throw during server rendering.
- PullToRefresh: ignores touches on elements that own their drag, and stays inside its box.
- SwipeToReveal: a closed row shows no hairline of its actions, and a row at rest lets a highlight show through.

**Theme, colour scheme and scroll fades**

- ConfigProvider: an instance's `ui` merges with the theme's part by part instead of replacing it.
- ConfigProvider: seeds in `hsl()` or `oklch()` with `turn`, `rad`, `grad` or negative hues read as CSS reads them.
- `useColorScheme`: the reveal covers the far corners with the rest of the page, a switch mid-reveal turns the circle back, and a click as one ends starts after it.
- `v-scroll-mask`: borders stay solid, small boxes fade at least 2rem, clipped-only boxes get no fade, and the end fade covers the last 40px.
- `v-scroll-mask` in Vapor: `.x` and other modifiers work.
- Breadcrumb: a focused link in a scrolling trail shows its whole ring.
- Pagination: fewer pages show when the row is too wide, and a `ui.button` size keeps high-contrast labels aligned.
- Progress: a patterned fill keeps its size.
- Timeline: the line runs behind the dots.

**Vapor and types**

- `vael-ui/vapor`: a directive inside a `v-if` reads its value after the update, as the regular build does.
- `strictTemplates`: `id`, `aria-*`, listeners and the attributes of the element a component stands for type-check.
- Select, RadioGroup, Checkbox: `v-model` writes back the type you bind.
- `vael-ui/vapor/motion`: its types resolve under `moduleResolution: node16`.

**Translation**

- The last built-in English words can be translated: the search box of Select, CascadeSelect, Tree and TreeSelect (`*.search`), Tree's empty text (`tree.empty`, `treeSelect.empty`), Editable's placeholder (`editable.placeholder`), ColorPicker's label (`colorPicker.label`), and the role descriptions screen readers read on Sortable rows, Tree rows, reorderable DataTable columns and Chart (`*.roleDescription`). A prop you set still wins.

</details>
