# vael-ui

## 0.6.1

### Patch Changes

- [#133](https://github.com/Mini-Sylar/vael-ui/pull/133) [`35656a0`](https://github.com/Mini-Sylar/vael-ui/commit/35656a0e5c2e7a8a09132848c61c8ff80cd9a1ec) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - 0.6.1 is mostly fixes, many of them for Safari, phones and right-to-left pages. It also adds `@`-mention lists to Menu, spreadsheet-style keys to DataTable, guide lines to Tree, and components that hold less memory.

  **On this page:** [Highlights](#highlights) · [Upgrading from 0.6.0](#upgrading-from-060) · [New](#new) · [Faster](#faster) · [Fixes](#fixes)

  ## Highlights
  - **Mentions and commands:** point a Menu at a text field with `trigger="@"` and it becomes the field's suggestion list.
  - **Safari:** springs run at your screen's full rate, fast scrolling leaves less blank space, and menus and dialogs open much faster in themed apps.
  - **DataTable `cellNavigation`:** move through a table cell by cell with the arrow keys.
  - **Tree `show-lines`:** lines from each folder to its children, at any depth.
  - **`triggerEl` in more places:** one Select, DatePicker, TreeSelect, CascadeSelect or ColorPicker can open from any button.
  - **More to style:** over 80 new `ui` parts, so you need fewer CSS selectors.
  - **Lighter:** a closed Dialog holds about 80% less memory and a closed Popover about 70% less.

  ## Upgrading from 0.6.0

  Most apps need no changes. Check this table if you do any of the following:

  | If you…                                                                            | Do this                                                                                                                     |
  | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
  | Use `vael-ui/vapor`                                                                | Install Vue `3.6.0-rc.21` exactly: `pnpm add vue@3.6.0-rc.21 --save-exact`. The regular build still runs on Vue 3.5 and up. |
  | Import helpers that only vael-ui used                                              | See [Exports removed](#exports-removed).                                                                                    |
  | Import more than the component and its prop types from `vael-ui/components/<Name>` | Those paths no longer give the inject keys and constants.                                                                   |
  | Type a template ref with `DialogExposed` or `PopoverExposed`                       | Use `useTemplateRef('name')`, which gets its type from the template.                                                        |

  Things that look or behave differently, with nothing to change:

  - **Tooltip:** one opened by hover closes when the page or a box around its trigger scrolls. One opened by keyboard focus stays.
  - **Popover with `openOnTriggerHover`:** hover cards act as a group. While one shows, or right after it closes, the next opens without its delay.
  - **Checkbox, Switch:** drag across several with the same `name` to set them all, as in a mail list. Going back over them undoes. This works with a mouse or pen, and in DataTable's selection column.
  - **Toast:** a plain one, with no icon, starts its text at the card's edge.
  - **Menu:** with an empty `items`, it says "No results" instead of showing an empty panel.
  - **Calendar:** one you give a width fills it with bigger days.
  - **PullToRefresh:** it takes a more deliberate pull. With a `maxPull` over 80 it waits at 80px, or at `threshold` if that's further.
  - **CommandPalette:** its highlight glides over 200 ms instead of 120 ms, as in other lists.
  - **CommandPalette `shortcut`:** modifiers you didn't name no longer match, so `mod+k` ignores mod+shift+k.
  - **Collapsible:** the open state's `onAfterEnter` and `onAfterLeave` run once the height has finished moving, not at once.
  - **`useSpringValue`:** it respects reduced motion and `motion: false`. `createSpring` still leaves that to you.
  - **SpeedDial, Breadcrumb, AvatarGroup, Sortable:** they no longer run a per-item `onAfterEnter` as they mount.
  - **Input, Textarea with `readonly`:** no hover fill on the ghost variant, and no primary border on a click. The keyboard ring stays.
  - **Ghost Button, ghost Select:** they keep their hover fill while their menu or popover is open.
  - **Ghost and text Buttons under `v-hover-indicator`:** they no longer paint their own hover over the sliding highlight.

  ### Exports removed

  These were only used inside vael-ui:

  - **With a replacement:**
    - `useTooltipCore`: use `useTooltip`.
    - `mergeMessages`, `resolveMessagesFromI18n`: pass `messages` or `i18n` to ConfigProvider.
    - `ssrWindow`, `ssrDocument`: use VueUse's `defaultWindow` and `defaultDocument`.
  - **Types:** `DialogExposed`, `PopoverExposed`, and the chart family registries in `vael-ui/chart`.
  - **`ui` and theme:** `useClassMerge`, `resolveUiPart`, `splitUiPart`, `useThemedUi`, `generateThemeCss`, `withProviderDefaults`.
  - **Injection keys:** `themeKey`, `themeScopeKey`, `messagesKey`, `classMergerKey`, `fieldKey`, `dialogRefKey`, `popoverRefKey`, `defaultsKey`.
  - **Overlays and focus:** `useDialogQueue`, `usePopoverQueue`, `askGuard`, `closeContext`, `useCloseGuard`, `useLayer`, `useInert`, `tooltipTargets`, `TOOLTIP_ATTR`, and the focus-visible handlers.
  - **DOM and text:** `useDOMTarget`, `resolveDOMTarget`, `resolvePastDisplayContents`, `nativeTag`, `omitAttrs`, `useForwardedListener`, `normalizeText`, `validLocale`, `truncateTail`.
  - **Component internals:** `provideDataTableContext`, `dockItemSizes`, `dockFalloff`, `dockItemSize`, `resolveSwipeCommit`, `stepSpring`, `quarterCirclePoint`, and the Knob and Dial angle constants.
  - **Sortable:** `excludeSubtree`, `resolveDropPosition`, `resolveInsertionIndex`, `resolveRowShifts`, `resolveHoveredGroup`, `resolveAdjacentGroup`.

  ## New

  ### Menus for mentions and commands

  Give a Menu a text field as its `triggerEl`, and a `trigger`:

  ```vue
  <Menu
    :items="matching"
    :trigger-el="field"
    trigger="@"
    @update:query="(word) => (query = word)"
  />
  ```

  - **Field:** an input, a textarea, an editor's editable element, or an Input or Textarea ref.
  - **Opening:** typing `@` at the start or after a space opens the list at that word. `update:query` gives you what follows, so you pass the `items` that match.
  - **Picking:** ArrowUp, ArrowDown, Enter and Tab pick a row while focus stays in the field. The pick replaces the word with `@` and the label, or with what `insertText(item)` returns. Undo takes it back.
  - **Closing:** Escape, or a pick, keeps it closed until the next word.
  - **Other rules:** `trigger` also takes a RegExp, such as `/\[\[([^\]]*)$/` for wiki links, or a function that gets the text before the caret and returns the trigger that applies there.
  - **From a shortcut:** set `open` yourself, such as on Ctrl+Space, and it opens at the word the caret is in.
  - **Editors that find their own words**, such as Tiptap: leave out `trigger`, and drive `v-model:open` and `items`.
  - **Screen readers:** the list is a listbox, and the field names the active option with `aria-activedescendant`.

  ### Overlays
  - **`triggerEl`:** Select, TreeSelect, CascadeSelect, DatePicker and ColorPicker take it, as Menu and Popover do.
  - **`triggerEl` as a rect:** Popover, `openPopover` and Tooltip open at anything with `getBoundingClientRect()`, such as a `Range` on a word. A `Range` follows scrolling, for Menu too.
  - **Popover:** one with `openOnTriggerHover` opens on hovering its `triggerEl`. When `triggerEl` changes while it's open, the panel glides there, so one panel can serve a whole nav bar.
  - **`closeAllDialogs()`, `closeAllPopovers()`:** close everything that `openDialog`, `openPopover` and `confirmAction` opened, such as on sign-out. A `beforeClose` guard still runs.
  - **`initialFocus`:** it receives the panel on Dialog and Drawer, and BottomSheet takes it too.
  - **Menu `onSelect` and `@select`:** they receive `{ trigger }`, so a confirm can open beside it: `confirmAction({ surface: 'popover', triggerEl: trigger })`.
  - **Menu `#empty`:** a slot for when nothing matches. The text is `messages.menu.empty`.
  - **ContextMenu:** `openAt(x, y, target)` returns focus to `target` on close. The row you right-clicked keeps its highlight and carries `data-context-open`.
  - **`useFloatingPosition`:** takes a virtual reference, `{ getBoundingClientRect, contextElement }`, exported as `VirtualElement`.

  ### Lists and tables
  - **DataTable `cellNavigation`:** one Tab stop, then arrow keys between cells.
    - Home and End go to the row's ends. With Ctrl, to the first and last cell.
    - Enter or F2 goes into a cell's controls, and Escape comes back.
    - `row-header` on a Column names its row. `@cell-keydown` gets the keys the grid doesn't use, with the row and `field`.
  - **DataTable:** `scrollToRow(key, align?)` on its template ref turns to the row's page first.
  - **Column `ui`:** `{ th, td }`, where `td` may be a function of the row.
  - **Tree, TreeSelect `show-lines`:** `"connectors"` (the default), `"guides"` for verticals only, or `"elbows"` for each row's own corner. Style them with the `line` part, `--ui-tree-line-color`, `-width` and `-radius`. For rows you lay out yourself, set `--ui-tree-line-start` and `--ui-tree-line-reach`.
  - **Tree, TreeSelect `indent="row"`:** hover and selection start at the node.
  - **Tree:**
    - `v-model:expanded` holds the open folders.
    - `selection-mode="none"` is for a list you only read.
    - With `selectionMode="multiple"`, Shift-click, Shift with the arrow keys, Shift+Space, and Ctrl or Cmd+A select a range.
    - Branches carry `--ui-tree-depth`, and the indent step is `--ui-tree-indent`. A group carries `data-folding` while it opens or closes.
  - **Sortable:** `@activate(value, event)` fires for a click on a row or Enter, but not for a drag or a control inside. `handle="custom"` lets you bind `#item`'s `handleAttrs` on a button of your own.
  - **`useDragToggle`:** drag across chips, hours or days of your own to toggle them: `useDragToggle({ el, items: '.ui-button', getKey: (el) => Number(el.dataset.hour), selected: free })`.
  - **`useDragSelect`:** `getKey` selects by id, which a virtual list needs, and `selected` takes a ref of your own.
  - **`useVirtualizer`:** finds the scrolling box when you don't pass `containerEl`.

  ### Forms
  - **Checkbox, Switch, Select `readonly`:** the value shows at full strength, can't change, and is announced as read-only.
  - **Select, Combobox:** a `#label` slot replaces an option's text and keeps the tick.
  - **CascadeSelect:** `#value` gets `pathItems`, the items from the root to the selected one.
  - **ColorPicker:** `presets` take `{ value, label }`, so a swatch is read out by name. `#preset` gets the `label`.
  - **InputNumber:** `#increment` and `#decrement` slots for its stepper icons.
  - **`autofocus`:** Input, Textarea, OtpInput and the fields built on Input take focus each time they appear, not only on the first page load.

  ### Text, toasts and other components
  - **`v-truncate.tooltip`:** shows cut text whole on hover or keyboard focus, through `<TooltipHost />`. It combines with `.middle`. A `.marquee` too long to slide in 4 seconds shows the tooltip by itself, as it does when motion is off.
  - **`v-scroll-mask.fixed`:** keeps both edges faded, for content you move yourself. `--fade-size` sets how far the fade reaches.
  - **`toast()`:** takes `icon`, any component, and `data`, which the Toaster's default slot reads as `entry.data`. Toaster's `#icon="{ entry }"` slot draws all icons.
  - **Chart:** a series takes `ui` for its own marks: `{ key: 'ideal', ui: { line: { style: { strokeDasharray: '4 4' } } } }`.
  - **Collapsible:** `triggerEl` wires a toggle outside it.
  - **Tour:** `target`, `container` and `scrollTarget` take a component's ref.
  - **PullToRefresh:** return `false` from `onRefresh` when there was nothing to update.
  - **Badge:** its slot receives `display`, the count capped at `max`.
  - **Tag:** `--ui-tag-color` tints its fill, border and text. `--ui-tag-base` is what the tint mixes onto.
  - **ConfigProvider `global`:** writes the theme on `:root`, so popups and pages outside the provider follow it.

  ### Motion and gestures
  - **`width` and `height` to `auto`:** `v-animate`, `states` and `animate()` ease to and from it.
  - **`viewport.root`:** the scrolling box that `v-animate` measures in.
  - **`pathLength`:** `motion.initial` draws strokes on in any component's parts.
  - **`prefersReducedMotion(el?)`** from `vael-ui/motion`: for motion you run yourself.
  - **`useDrag`:** `bounds` limits how far it goes, `bounds: () => ({ x: [0, width.value] })`, with resistance past an end. Its release gives `point` and `target`, the element under the pointer.
  - **`useWheel`, `useResizable`:** `attrs` and `handleAttrs(edge)` give the role and `aria-value*` attributes, with an optional `valueText`.

  ### New `ui` parts

  A `ui` part also takes a class array now, as `:class` does: `:ui="{ th: ['sticky', { muted: off }] }"`.

  | Component                                                         | Parts                                                                                              |
  | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
  | AccordionItem                                                     | `title`                                                                                            |
  | Calendar, DatePicker                                              | `weekNumber`, `monthCell`, `yearCell`                                                              |
  | CascadeSelect                                                     | `control`, `placeholder`, `chips`, `path`, `option`, `optionLabel`, `empty`                        |
  | Chart                                                             | `legendItem`                                                                                       |
  | Checkbox, Radio, Switch                                           | `input`                                                                                            |
  | ColorPicker                                                       | `area`, `areaThumb`, `hue`, `row`, `eyedropper`                                                    |
  | Combobox                                                          | `optionLabel`, `chips`                                                                             |
  | CommandPalette                                                    | `body`, `itemLabel`, `itemDescription`, `itemShortcut`                                             |
  | `confirmAction` in a popover                                      | `title`, `description`, `footer`                                                                   |
  | ContextMenu, SplitButton                                          | the parts of their rows, named as on Menu; a theme's `contextMenu` and `splitButton` take them too |
  | DataTable                                                         | `headScroll`, `thInner`, `thLabel`                                                                 |
  | DatePicker                                                        | `timeField`, `ampm`                                                                                |
  | Dial                                                              | `value`                                                                                            |
  | Dialog, Drawer, BottomSheet                                       | `root`                                                                                             |
  | Dock                                                              | `badge`                                                                                            |
  | Field                                                             | `required`                                                                                         |
  | FileUpload                                                        | `text`, `itemName`, `itemSize`                                                                     |
  | Input, Textarea, InputNumber, Combobox, DatePicker, PasswordInput | `display`                                                                                          |
  | InputNumber                                                       | `steppers`                                                                                         |
  | Knob                                                              | `face`                                                                                             |
  | Menu                                                              | `separator`, `check`, `itemLabel`, `body`, `shortcut`, `empty`                                     |
  | MenuList                                                          | `itemLabel`, `shortcut`                                                                            |
  | OtpInput                                                          | `ring`                                                                                             |
  | Progress                                                          | `center`, `swatch`, `legendLabel`, `legendValue`                                                   |
  | PullToRefresh                                                     | `track`                                                                                            |
  | Rating                                                            | `icon`                                                                                             |
  | Select                                                            | `control`, `placeholder`, `chips`, `optionLabel`                                                   |
  | Timeline                                                          | `dot`                                                                                              |
  | Toolbar                                                           | `indicator`                                                                                        |
  | Tour                                                              | `header`, `title`, `description`, `progress`, `actions`, `back`, `skip`, `next`                    |
  | Tree, TreeSelect                                                  | `line`                                                                                             |
  | TreeSelect                                                        | `control`                                                                                          |

  ## Faster

  | What                                                                           | Before  | Now        |
  | ------------------------------------------------------------------------------ | ------- | ---------- |
  | Starting a staggered grid of 400 cells                                         | 255 ms  | 30 ms      |
  | Mounting 2,000 rows that rise in                                               | 88 ms   | 25 ms      |
  | Rendering those rows again                                                     | 75 ms   | 11 ms      |
  | Clearing 2,000 rows with an `exit`                                             | 240 ms  | 40 ms      |
  | Clearing 2,000 rows with a `layoutId`                                          | 390 ms  | 20 ms      |
  | Mounting 300 Selects                                                           | 12.4 ms | 9 ms       |
  | Mounting 300 Inputs in the Vapor build                                         | 7.4 ms  | 6.3 ms     |
  | Checking 1,000 items in `useDragSelect`                                        | 1.1 ms  | 0.4 ms     |
  | Safari restyling a large page with five themes, on each menu open or Tab press | 100 ms  | under 1 ms |

  Memory, compared with 0.6.0:

  | Component                          | Holds less by about          |
  | ---------------------------------- | ---------------------------- |
  | Dialog, closed                     | 80%                          |
  | Popover, closed                    | 70%                          |
  | Input, and every field built on it | 30%                          |
  | Combobox, closed                   | 30%                          |
  | Switch, Textarea                   | 28%                          |
  | Button                             | 25% (12% in the Vapor build) |
  | Checkbox, Radio, Select            | 14 to 19%                    |
  - **Vapor build:** with Vue rc.21, components mount 4 to 20% faster and hold up to 17% less script memory. Textarea and CascadeSelect also mount faster.
  - **AnimatedNumber:** mounts in less than half the time and takes about half the browser memory. InputNumber and OtpInput take about a quarter less.
  - **Combobox:** a closed one mounts about a quarter faster.
  - **DatePicker:** its calendar loads once for the page, so a second picker opens with it ready.
  - **Select, Combobox:** a page with one loads about 3 KB less code up front, gzipped.
  - **Themes:** in a theme that styles most components, adding rows takes about a third less time.
  - **Live values:** 200 elements following one drag cost about a fifth as much per move.
  - **Hover highlights and closing animations:** they no longer force the browser to lay out the page every frame.
  - **Boards:** starting a drag does one search instead of about 190 on a long column. Dropping in a long virtualized column no longer plays an exit on every row, which held the page for about 300 ms.
  - **`v-truncate.middle`:** a long list of them resizes about twice as fast.
  - **`v-scroll-mask`:** it skips its per-frame checks while a Sortable inside is dragged.
  - **`v-animate` exits:** an element with a lot inside no longer stalls the page as it leaves.
  - **Development:** the check for misspelled props no longer searches the page once per instance.

  ## Fixes

  ### Forms and fields
  - Input, Textarea: `#display` follows a later font size change, and pressing it puts the caret there.
  - Input: `type="search"` with `clearable` shows one cross, not two.
  - Input, Textarea, Combobox: with `animated`, a placeholder or a value, they no longer render on every frame.
  - Textarea: one with a set height fills it.
  - Field: only the control takes its label and id, not a panel's search box, ColorPicker's slider or a Switch among a RadioGroup's options.
  - Combobox: with `multiple` and `allow-custom`, typed text that isn't in `items` shows a chip.
  - Combobox: with `multiple` in a grid, its text stays inside once the chips wrap.
  - Select, Combobox: the highlight slides to the option under the pointer, however far that is in view.
  - Select: it opens with its highlight on the selected option.
  - InputNumber, DatePicker: the stepper buttons answer a screen reader's or voice control's press.
  - Slider: two range thumbs that meet can be pulled apart again.
  - Slider, Knob, Dial, Rating, ColorPicker: a mouse press no longer shows the keyboard focus ring.
  - ButtonGroup, `v-model:pressed`: a value that starts `undefined` toggles.
  - Editable: the field shrinks to fit a narrow place.

  ### Buttons, tags and text
  - Button: a Tag or Badge in its label is centred.
  - Button: a scrolling list that ends in one no longer has a scrollbar for 3px of nothing.
  - Button: an icon's hit area lies under the icon, so a `v-tooltip` on the icon works.
  - Badge: slot content is no longer remounted on every count change.
  - Message: the close icon is centred.
  - AnimatedNumber: it keeps the space before a unit, as in `172 cm`.
  - AnimatedText: truncated text keeps the tails of "g", "p" and "y", and a swap to a longer value isn't cut while the box grows.
  - AnimatedText: new text stays on one line inside something scaled, such as a stacked toast.
  - Separator: a vertical one shows in a Toolbar.
  - Long links and other unbroken text wrap inside toasts, Message, Card, overlays, Timeline, and the text of AccordionItem, Field, Checkbox, Radio and Switch.

  ### Truncated text
  - `v-truncate.marquee`: in a CommandPalette or Combobox, it follows the highlighted row from the keyboard.
  - `v-truncate.marquee`: its ellipsis fades cleanly into the text, with no ghost letters.
  - `v-truncate.marquee`, `.middle`: their dots and tail sit right in text with `tabular-nums` or `font-variation-settings`, and in a span of another size.
  - `v-truncate.middle`: the ellipsis stays whole on text that scales in.
  - `v-truncate.middle`: it keeps to its width without a `box-sizing` reset.
  - `v-truncate.middle`: a name that reads the other way from the page is cut at its own end.
  - `v-truncate`: it measures an AnimatedText where it's cut, and keeps working after a swap.
  - `v-truncate`: letters keep their tails in a line trimmed with `text-box-trim`.

  ### Dialogs, popovers and menus
  - An `[autofocus]` control in a Popover, and in a Collapsible each time it opens, takes focus.
  - Focus stays in a Dialog, Drawer, BottomSheet or Popover whose content swaps (`motion.swap`).
  - Dialog: Tab stops on the chosen radio when it begins or ends with a radio group, so focus stays inside.
  - Escape already handled inside a layer (`preventDefault()`) no longer closes the layer too.
  - Popover: one with `openOnTriggerHover` stays closed after Escape or a keyboard pick, and stays open when you press plain text inside.
  - Popover: its trigger gets `aria-haspopup="dialog"`, unless you set another `role`.
  - Popover: with `motion: { swap: 'sync' }`, the leaving view shows whole when the next is smaller.
  - `closeOnHistoryBack`: a popup your app closes takes its history entry back.
  - An open popup keeps the side it opened on while its content changes.
  - A Popover, Menu or Tooltip stays on screen when its trigger is larger than the window.
  - A popup opened on a Range stays put when the text under it is rewritten, as when a toolbar makes it bold.
  - Menu: it eases to its new height as `items` change, and rows follow their item, so icons don't reload.
  - Menu: a `#header` field with `autofocus` takes focus, and ArrowDown moves into the rows.
  - Menu: pressing a row whose submenu is open no longer moves the submenu.
  - Menu: one shared by many buttons no longer leaves the same `id` on each.
  - ContextMenu: closing it with the mouse leaves no focus ring. Opened again for another row, `details.trigger` is the new row.
  - CommandPalette: rows are full width at once after no results, and the highlight no longer flies in from the corner.
  - CommandPalette: `:close-on-select="false"` keeps focus in the input after a mouse pick.
  - CommandPalette `shortcut`: Alt shortcuts match the physical key on a Mac, and `mod++` binds `+`.
  - BottomSheet: one opened from another pushes it back, eases that in when it mounts open, and follows the finger closely.
  - Collapsible: closing with focus inside returns it to the trigger. Other buttons in the trigger row no longer toggle it.
  - Collapsible: an icon trigger's label is no longer used as the panel's name.

  ### Tooltips
  - Tooltip: it opens when `triggerEl` changes to the element already under the pointer.
  - `v-tooltip`: an empty text shows no tooltip.
  - `v-tooltip`: on an icon inside a button or link, it shows on keyboard focus too.
  - `v-tooltip`: it shows for a row highlighted from the keyboard, and Left and Right show the tooltip of the option they reach.

  ### Hover highlights and lists
  - The highlight stays on its row over a disabled row or a label, then glides on. It goes when its row leaves from under the pointer.
  - The highlight glides while a menu is still opening.
  - MenuList, Tree: with an `indicatorGroup`, the current page's highlight waits, then glides to the other list.
  - MenuList: laid out in a row, its current-page fill is on the current item.
  - Tabs, SelectButton, MenuList: the highlight follows the selected item when items change order.
  - Tabs: the selected pill keeps to the list's padding at the top and bottom.
  - Tabs: a mouse wheel scrolls a row that's too long.
  - SelectButton, Tabs, Pagination, Calendar: the highlight has the corners of the item under it.
  - Toolbar: a hovered button is no longer moved into the overflow menu when there's room.
  - ButtonGroup, AvatarGroup, Accordion: `v-hover-indicator` no longer counts as the first item, so corners and borders stay.
  - AvatarGroup, ButtonGroup, Accordion, Stepper: an item on its way out no longer counts as first or last.
  - `v-hover-indicator`, `v-scroll-mask`: they survive a changing `:class` on their element.
  - `useHoverIndicator`, `useTabIndicator`: they bring their own styles.
  - ScrollArea: with nothing to scroll, it passes the wheel to the scroller around it. Your own `overscroll-behavior` still wins.
  - Scroll fades reach the edge of their box, and stay while a list eases to a new height.
  - `useVirtualizer`, DataTable: rows show when you come back to a page kept by `<KeepAlive>` or hidden with `v-show`.
  - Pressing a row or card no longer brings up a horizontal scrollbar on Windows.

  ### Tree and DataTable
  - Tree: a row lifted with Space stays visible as the arrow keys move it, and so does one carried with `preview-mode="element"`.
  - Tree: no scrollbar flashes as a folder opens in a list that fits.
  - Tree, Calendar: a control with `aria-haspopup` in a row or day keeps its own press.
  - DataTable: the stacked layout ignores column widths and `fill`, which squeezed cards on a phone.
  - DataTable: a click on a control in a row no longer selects the row or fires `row-click`.
  - DataTable: `striped-rows` keep their stripe as rows scroll, expand or leave.
  - DataTable: `aria-label` and `aria-labelledby` name the table, and with `virtualize` screen readers hear the row count.
  - DataTable: PageUp and PageDown move by the rows in view.
  - DataTable: at `size="sm"` and `"lg"`, headers, first rows and expanded rows line up.

  ### Sortable and dragging
  - Dragging a slider, dial, switch or field no longer moves what's around it, and one `useDrag` inside another moves alone. This covers `useDrag`, `useWheel`, `usePanZoom`, `v-draggable`, SwipeToReveal and Sortable with `handle="item"`.
  - The row you hold looks like the one you picked up: same font, colours, size and scroll position.
  - Dragging no longer selects text on the way.
  - `useSortableGroup`: `canDrop` runs while you drag, and a list it refuses gets `data-invalid-drop`.
  - Sortable: focus stays on a row after a keyboard drop, and moves to the next row when the focused one leaves.
  - Sortable: `drag-end` fires when the list goes away with the drop.
  - Sortable: a virtualized one shows every row it renders, works with `v-hover-indicator`, and animates only rows you add or remove.
  - Sortable: with list motion, rows added outside a drag animate, and the list stays still during one.
  - Sortable, `useSortable`: a board keeps scrolling while you hold a card past its edge.
  - `useSortable`: a row dropped in another list shows once while it lands.
  - `v-draggable`: in a group, the row you dropped is the one that glides to its place.
  - `v-draggable`: a drop that hands back a new array lands in full, and the click that ends a drag doesn't count.
  - `v-draggable`, `useSortable`: a row no longer keeps `data-sortable-settling`, which stopped its later slides.
  - `v-draggable`, Sortable: scaled rows make room by the space they're laid out in.
  - `v-draggable`, `useWheel`, `useDragSelect`: an item on its way out no longer counts.
  - Dock with `v-draggable`: icons keep their size as you reorder them.
  - Tabs with `v-draggable`: the highlight fades while a tab is held.

  ### Other gestures
  - `useDragSelect`: a column that scrolls inside the box keeps its selection and scrolls near its edge.
  - `useDragSelect`: a drag can start on an item in a multi-select list, or on a checkbox. A press on a button, link or field stays that control's.
  - `useDragSelect`: the band is placed right in a scaled box, and ends when the window loses focus.
  - `useDragToggle`: without `getKey`, disabled items count in the keys.
  - `useWheel`: a flick moves at least one item, and a mouse wheel click glides.
  - `useWheel`: with `v-hover-indicator`, each row gets its own offset.
  - `useResizable`: `onCommit` runs once per release with a pair of sizes.
  - `usePanZoom`: zooming leaves no thin lines, and two presses on a button inside no longer zoom.
  - `usePanZoom`: dragging a card on a canvas no longer moves the canvas.
  - SwipeToReveal: the row keeps its look on a glass or tinted card, and Escape puts focus back in the row.

  ### Charts
  - `v-model:active` and `@select` work on every chart type.
  - Round charts turn and grow to new data, and marks that arrive later dim with the rest.
  - Sankey nodes light their flows, and sunburst rings light their groups.
  - `treemap`, `sunburst`: they take rows of uneven depth.
  - `sunburst`, `ridgeline`: empty data no longer throws.
  - Lines and areas keep up with data that changes every frame.
  - A `definition`'s dashed marks keep their `strokeDasharray`, and a legend shows a series' own dash.
  - The tooltip glides across wide columns.
  - A chart in view before its type has loaded plays its whole entrance. One with many slices is in within about 0.6s.
  - `--ui-chart-2` to `--ui-chart-8` can be read and set anywhere on the page.

  ### Other components
  - PullToRefresh: a sideways swipe at the top stays a scroll, and a slow pull on iPhone is caught.
  - PullToRefresh: it no longer says "Updated" when `onRefresh` rejects. The tick stays until it has slid shut, and so does the `#indicator` slot's `done` state.
  - Tour: it skips a step whose target isn't on the page, and waits about a second for one still being drawn.
  - Tour: the callout stays on screen for a large target, and clear of a wide `spotlightPadding`.
  - Tour: one that starts open shows its first step and fires `step-change`.
  - Calendar, Tree, TreeSelect: a theme's selected look no longer covers the days or rows inside a range.
  - Timeline: a large `#marker` sits above the line.
  - Accordion: with `v-hover-indicator`, it keeps the line above its first item.
  - Progress rings, Knob and Dial: they show their value in Firefox, where they always drew a full circle.
  - Progress: a ring takes its track colour from `ui.track`.
  - `useColorScheme`: the spreading circle covers the whole screen on Android, and keeps its first frames on a slower machine.
  - Themes: a state on a part no longer reaches the rows inside, and a theme's `ui` entry no longer logs a CSS warning.
  - ConfigProvider: one inside another is freed when its page goes away.

  ### Motion
  - `v-animate`: an `exit` starts from where the element is, even when it's turned, scaled or thrown, and keeps the throw's speed.
  - `v-animate`: an `exit` with only an `easing`, or `duration: 0`, uses it. A value's own timing in a swap's `exit` counts too.
  - `v-animate`, `animate()`: `x` and `y` with their own timing or keyframes both play, on pseudo-elements too.
  - `v-animate`: a held or followed value stays while the panel around it closes, in Vapor too, and a loop leaves from where it had got to.
  - `v-animate`: an `x` held by a state stays while a `y` loop plays.
  - `v-animate`: with reduced motion, `animate` puts an element in its place at once.
  - `v-animate`: one-shot keyframes rest on their last frame.
  - `v-animate`: with `progress`, keyframes stay with the scroll, on the browser's own timeline where it has one.
  - `v-animate`: an element with an `exit` or `layoutId` is freed once removed.
  - `v-animate`: a false warning about hooks is gone.
  - `v-animate.size`: it plays your `initial`, starts at the right size, and keeps easing when the width changes.
  - `layout`: an item that grows as text arrives pushes the others smoothly.
  - `layoutId`: an element that gives its id away shows again, a disabled one keeps its look, and a flight picks up no border on the way.
  - `stagger: true`: more than 8 elements share the wave evenly.
  - When many elements leave together and one can't play its `exit`, the others still leave.
  - `animate()`: `reverse()` works after the end, `speed` keeps the direction, and `stop()` holds pseudo-elements. A value the browser can't read warns instead of failing.
  - `settled()`: it no longer waits on keyframes held at a `progress`.
  - `onRepeat`, `onStart`: the last repeat is reported on a busy page, and a replaced entrance no longer fires `onStart`.
  - `useScrollProgress`, `useScrollLength`: they start at 0 until the page can be measured, and progress is right in right-to-left pages and bordered scrollers.
  - Motion filters: `filters` no longer tint dark colours.
  - When motion code can't be fetched, elements show in their final look and `useTween` jumps to its value.
  - `useTween`: it ends on the exact number, where 0.9 could end as 0.9000000000000001.

  ### Panels that grow from their button (`morph`)
  - The panel no longer jitters on a busy phone, and its shadow fades in as it lands.
  - Reopening while it closes turns it back from where it is, with no trace of the close.
  - An edge shared with the trigger stays put, and content around a shared `layoutId` no longer blanks.
  - On the way out, rows stay in place, shared pictures scale to their match, and no scrollbars show.
  - The spot where the hidden trigger was no longer shows a hand cursor.

  ### Safari
  - Springs run at the screen's full rate, up to 120 a second, and keep moving while the page is busy. So do rows making room for a drag.
  - A fast scroll through rows with buttons or checkboxes shows much less blank space, and long lists scroll more evenly.
  - `v-truncate.middle` works, and a marquee's ellipsis stays on its line.
  - `v-animate`'s `progress` works on `'::before'` and `'::after'`.
  - `animate()` keeps its end value.
  - `morph: 'trigger'` grows and closes smoothly.
  - A Menu, Popover or SpeedDial closes when you press its trigger again.
  - Option+Tab steps from a Popover's trigger into its panel, and focus that vael-ui moves shows its ring.
  - Sliding rows start from where they were, and a replayed entrance leaves no edges behind.
  - Hover highlights glide smoothly at 60fps, start where they should, and no longer move Tree labels or the scroll position.
  - A server-rendered entrance moves while the page hydrates.
  - A button's release is smooth: `--ui-ease-press-release` is now a `cubic-bezier()`.
  - Development no longer warns about `autocapitalize` and other touch keyboard attributes.

  ### Phones and touch
  - Lists you can reorder scroll with their usual glide until the hold that picks a row up.
  - Toaster: a tap on a stack opens it until you tap elsewhere, and holding a toast doesn't select its text.
  - Larger touch targets and 16px field text apply in Samsung Internet too.

  ### Right to left
  - Styles hold in production builds. Vite 8 rewrote `:dir(rtl)`, which put Slider thumbs, Switches and Progress bars on the wrong side.
  - Toaster is centred, badges sit on their corner, and Drawer paints no strip over the page and clears the notch.
  - A `morph` panel goes back to its button.

  ### Server rendering and Vapor
  - `useColorScheme`: a dark mode toggle no longer keeps the server's icon.
  - AnimatedNumber, Calendar: they follow the visitor's language, day and time zone.
  - Sortable: a virtualized one renders its first screenful on the server and keeps those rows.
  - Vapor: a server-rendered Button takes the `<style scoped>` rules around it.
  - Vapor: Input and Textarea with `#display` draw their text at the caret while loading.
  - Vapor: `v-animate.size` plays `animate`, `states`, `layout` and `layoutId`.

## 0.6.0

### Minor Changes

- [#124](https://github.com/Mini-Sylar/vael-ui/pull/124) [`c0862a8`](https://github.com/Mini-Sylar/vael-ui/commit/c0862a8e98a976322682259eea3d8000c6b84618) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ![vael-ui 0.6.0](https://raw.githubusercontent.com/Mini-Sylar/vael-ui/main/.github/assets/release-0.6.0.png)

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

## 0.5.8

### Patch Changes

- [#119](https://github.com/Mini-Sylar/vael-ui/pull/119) [`0206a59`](https://github.com/Mini-Sylar/vael-ui/commit/0206a59cedada33890a4f676f969ff5cd07d31f3) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **useColorScheme:** design your own theme switch with `motion`, written like a component's `motion`. The page as it was leaves to `exit.old` and the new scheme comes in from `initial.new`, both turning and scaling about where the switch starts:

    ```ts
    const { setMode } = useColorScheme({
      motion: { duration: 800, exit: { old: { scale: 0, rotate: -180 } } },
    })
    ```

    Every switch from that call plays it. Values take their own timing, arrays play as keyframes, and a snapshot that sets its own `transformOrigin` keeps it, so a 3D cube turn or a starburst from the click is a few lines. `setMode(mode, { motion })` overrides it for one switch, and `motion: false` switches at once. You write no CSS, and the code loads only when a switch uses it. `from` is now optional: without it, the switch starts from the centre of the screen, as for a keyboard shortcut. The type is `ColorSchemeMotion`.

  - **useDragSelect:** `items` takes a CSS selector for items at any depth in the box, such as the cards in a board's columns: `useDragSelect({ el: board, items: '.card' })`. A band crosses columns, a press on a card leaves the card to its own drag, and a card scrolled out of view in its column isn't selected. `selected` lists the matches in document order. Without `items`, the box's children are the items, as before.
  - **Menu, ContextMenu:** submenus have a safe triangle. Heading diagonally from a row to its open submenu across the rows below it no longer opens the submenu of a row you pass over: while the pointer moves inside the triangle between where it left the row and the submenu's near edge, the submenu stays open, however slowly you move. Moving back toward the list, leaving the triangle, or resting for 300 ms hands over to the row under the pointer at once. Hovering a row opens its submenu after 100 ms instead of 150 ms. Its code loads with the first submenu you open.
  - **Combobox:** when your text matches nothing, the list says so: `No results for "kiwi"`. The new `combobox.emptyFor` message carries it, with `{query}` replaced by your text. With nothing typed, it still says `No results`.

  ## Behavior changes
  - **Popover, Dialog, Drawer, BottomSheet, CommandPalette, Tooltip, Menu, Select, Combobox, DatePicker, TreeSelect, ColorPicker, Tour:** a closed overlay no longer renders its panel. The panel mounts the first time it opens, and the first open animates as before. If your code reads a closed panel's DOM, pass `forceMount` to keep it mounted from the start.

  ## Performance

  Measured against 0.5.7 in Chromium at 4× CPU slowdown, 100 instances per mount and 1,000 options per list:

  - **Select, Combobox:** long lists open and respond far faster. With 1,000 options and `virtualize` off, opening the list went from 284 ms to 14 ms, an arrow key from 46 ms to 1.3 ms, and filtering a Combobox from 36 ms to 10 ms. Each option renders once on open instead of about seven times. Options out of view, in blocks of 50, skip style, layout and paint until they scroll near, and stay findable with find in page and readable by screen readers. Options from a custom `#item` slot always render in full and still get a live `active`. The panel is capped at its max height from its first layout, so opening lays the list out once.
  - **Popover, Select, Combobox, Menu, Tooltip, DatePicker and every other floating panel:** each loads what only an open panel needs on its own, starting as the component mounts: the positioning code, the Select and Combobox list, Select's filter field, and the hover highlight of menus, lists and trees. An app ships far less up front, gzipped: Select 39.7 KB → 25.9 KB, Combobox 39.8 KB → 27.9 KB, Menu 31.9 KB → 24.3 KB, Popover 24.3 KB → 18.0 KB, Tooltip 23.1 KB → 17.0 KB, DatePicker 34.0 KB → 27.8 KB. The parts normally arrive long before the first click, even on a slow connection. A panel opened before they have waits for them and comes in whole, in place, with its entrance.
  - **Mounting:** components mount 8% to 49% faster. 100 Tabs mount in 105 ms instead of 206 ms, Select in 75 ms instead of 106 ms, and Dialog, Popover, Menu and Tooltip about 25% faster. A page of every component hydrates 17% faster.
  - **Closed overlays:** a closed Popover, Dialog, Drawer, BottomSheet, Menu, Tooltip, DatePicker, TreeSelect, ColorPicker, CommandPalette or Tour costs almost nothing. It mounts no Teleport, Transition, observers or drag listeners until it first opens, and its motion resolves nothing until then. A closed Tooltip sets up about half the watchers it did, and a closed Menu no longer waits for web fonts.
  - **Every component with built-in motion:** when you don't customise its motion, it sets up less and ships less. The code for its timing, states and `replay` loads only once you customise it, so an app using Button, Switch, Checkbox or Input ships 330 B to 800 B less gzipped.
  - **Checkbox:** mounts about 9% faster. The indeterminate dash is now drawn by the box itself, with the same look and fade.
  - **Tabs, SelectButton, menus and other sliding highlights:** a page with many of them no longer slows down as it grows, since each highlight no longer looks through every animation on the page.
  - **Button, Switch, Radio, Field, Tabs, SelectButton, Pagination, Chip, ContextMenu, Select, Combobox, Input:** each renders once on mount instead of twice. A Button that is a real `<button>` without `hold` listens for clicks only.
  - **Field:** typing and focus no longer re-render it. `data-filled`, `data-focused` and `data-frame-size` are written straight on its element.
  - **Accordion, AccordionItem, Collapsible:** closed items render once on mount, and each item sets up less. Panels stay findable with find in page.
  - **Floating panels:** an open panel re-renders only when it moves. DatePicker, TreeSelect and ColorPicker draw their content once on open, not again as the panel is placed or the page scrolls. Popovers add their document listeners when they open and remove them when they close.
  - **Input, Textarea, InputNumber, Progress, Slider:** each sets up only what you use. Input's clear button, start slot and `#display` overlay wait until needed, Textarea observes its size only with `autoGrow`, fields with the same locale and options share one number formatter, and Slider listens on the window only while you drag.
  - **v-scroll-mask, `scrollFade`:** a box with a scroll fade no longer restyles everything inside it when it mounts or resizes, or measures its content again as a highlight moves inside it. The clear buttons' transition rules no longer run against every element on the page.

  ## Fixes
  - **animate():** a new call on an element stops only the values it names. Before, `animate(el, { opacity: 0 })` right after a move cancelled the move. `x` and `y` are separate values: `animate(el, { y: 50 })` keeps `x` where it is instead of resetting it to 0. In a sequence, overlapping steps on one element both play, so a hop on `y` with a slide on `x` lands at both ends.
  - **v-animate:** a live value, a getter or a ref in `animate`, shows where it says while the element's entrance plays. Before, the entrance eased each new value in over 250 ms, so a selection band fading in trailed far behind the pointer.
  - **v-animate `layout`:** content that follows its layout no longer slides when something around it enters, so grouped Select options with their own entrance no longer jitter on open. Content that follows its size inside a panel scaling open no longer nudges the rows below it.
  - **v-hover-indicator, useHoverIndicator, and the highlight in Select, Combobox, Tabs and menus:** the highlight goes where the row rests, whatever moves it: an entrance, a slide after a delete above it, or a GSAP tween. It's in place from the first frame and doesn't move once the row stops.
  - **ConfigProvider:** overlays inside a nested provider keep the outer provider's theme. Before, a Dialog, Popover, Select panel or Tooltip inside a nested ConfigProvider with its own `motion: false`, `spring` or `theme` lost the outer colours, so a primary Button in it turned black. The nearest provider still wins where both set a value.
  - **useColorScheme:** your own CSS animation on `::view-transition-old(root)` or `::view-transition-new(root)` plays instead of the circle. A ConfigProvider with `motion: false` switches at once, like reduced motion. `duration` and `easing` default to the `--ui-duration-drawer` and `--ui-ease-drawer` tokens (500 ms, `cubic-bezier(0.32, 0.72, 0, 1)`), so a theme or a ConfigProvider `spring` retimes the reveal.
  - **BottomSheet:** a sheet in a `container` slides up as it opens. Before, it appeared at its snap point at once. On a touchscreen, dragging down from the sheet's content now moves the sheet from where your finger touched down. Before, the drag stopped about 10 px in. `useSheetDrag` rests a panel that mounts as it opens on its snap point.
  - **useDragSelect:** a band starts where you press and stays anchored there, as in a desktop file manager. Before, a press near the edge of a scrolling box scrolled it at once, so the band slid away from the pointer, and a new band showed briefly where the last one ended. An edge now scrolls only once the drag heads toward it.
  - **useDrag:** a press anywhere on a thrown element catches it, not only a press on its `handle`. A drag on an element already moved by an earlier drag, a throw or `throwTo` follows the pointer 1:1 again instead of running away on one axis.
  - **Sortable:** `virtualize` in a column that scrolls on its own draws every row as you scroll. Before, rows past the first screen collapsed and the column stopped scrolling.
  - **Tour:** a step that opens a Drawer, Dialog, BottomSheet or CommandPalette keeps focus in the callout, so Tab reaches its buttons and Enter on Next advances. A tour skipped on its first step focuses its callout when restarted, and a tour that ends with a step's overlay open puts focus on the last step's target.
  - **Tooltip:** with your own `motion`, a tooltip hovered again while it fades out turns back from where it is instead of jumping to full opacity.
  - **Select, Combobox:** the listbox carries the field's name, from its Field label, `aria-labelledby` or `aria-label`, so a screen reader names the list as focus moves into it. With `motion: false`, the chevron turns at once.
  - **v-scroll-mask, `scrollFade`:** a child moved by a transform, such as a dragged tab settling back, no longer turns the sideways fade on, so the tab no longer disappears past the box's edge.
  - **Resizable:** each handle has `aria-controls` pointing at the box it resizes, as the APG window splitter pattern asks. The box uses your `id` if you set one.

## 0.5.7

### Patch Changes

- [#116](https://github.com/Mini-Sylar/vael-ui/pull/116) [`e16e3ee`](https://github.com/Mini-Sylar/vael-ui/commit/e16e3eef4818ef753cdf0fa54605631287f1bd99) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **useDrag:** a release that moves only one axis, or keeps one where it is, no longer reports `onRest` before the other axis has landed. Before, a window clamped back onto the screen could fly off it. An axis `onRelease` keeps where it was let go stays put instead of coasting past and coming back.
  - **Dock:** removing an item no longer leaves its slot behind. The item that took its place was pushed sideways when hovered, and `itemEls()` listed it twice.
  - **Card:** a card with `as="button"` now uses the page's font and starts its text at the start edge. Before, it took the browser's button font, padding and centered text.

## 0.5.6

### Patch Changes

- [#114](https://github.com/Mini-Sylar/vael-ui/pull/114) [`a95432b`](https://github.com/Mini-Sylar/vael-ui/commit/a95432bc54ea686bef91c51897bbf935a3b73de2) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## More new features

  - **useResizable:** takes a pair of sizes for one handle that drags both axes, such as a window's corner: `useResizable({ horizontal: width, vertical: height }, { horizontal: { min: 240 }, vertical: { min: 140 } })`. Each axis takes the options one size does, and `disabled`, `step` and `onCommit` at the top level apply to both. Name a handle by where it sits, `'n'`, `'se'` and so on, in `onHandlePointerdown` and `onHandleKeydown`: a side pulls one axis, a corner pulls both, and `'e'` and `'w'` stay the sides you see right to left. `onCommit` fires once per release. One size works as before.
  - **Dialog:** a dialog with `modal` off comes to the front of the other open ones when you press or focus it, so several can sit side by side as windows. Escape closes the one in front.

  ## Fixes
  - **Dialog:** the panel eases its size only while it maximizes or restores. A size you set from state, such as a window dragged to fit, follows the pointer at once instead of lagging behind it. A `v-model:maximized` flipped from your own button eases like the built-in one, and a panel placed with its own insets eases its place too.
  - **Dialog, Accordion, Collapsible:** a maximize or a collapse now settles when its transition ends in Chrome, not on the fallback timer. Chrome reports the logical `inline-size` and `block-size` as `width` and `height`, which the checks missed.

## 0.5.5

### Patch Changes

- [#111](https://github.com/Mini-Sylar/vael-ui/pull/111) [`0ae06ba`](https://github.com/Mini-Sylar/vael-ui/commit/0ae06ba396825db7138747daa5dae5c4d3ccf8b7) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Highlights

  - **Vue:** `vael-ui/vapor` is built against Vue `3.6.0-rc.16`: pin that exact version with `--save-exact`. The regular build works with any Vue `^3.5.0`.

  - **v-tooltip:** `follow: true` keeps the tooltip over the pointer along a wide target, such as a timeline bar, and stops at its ends. Opened from the keyboard, it stays centred; touch keeps its long press. `Tooltip` takes the same prop.
  - **v-tooltip:** `content` can be a component with `props`, for markup such as a status dot or a progress bar: `v-tooltip="{ content: ProjectTip, props: { project } }"`. It draws in the shared tooltip, so it still opens at once and glides between targets, in both builds.
  - **useResizable:** it can drive a span, such as a timeline bar. `offset` is a second model for the start: a handle for the `'start'` edge moves the start and size together, and `onMovePointerdown` / `onMoveKeydown` move the whole span. One instance covers both ends: each handle names its edge, `onHandlePointerdown(event, 'start')`, and `edge` stays the default. `bounds` keeps it in range, and `flip: false` stops a handle at `min` instead of flipping the span over its other end. A handle pulled past `min` flips the span over its other end. The click a drag's release makes, or a release after Escape, doesn't reach the span.

  - **useWheel:** a position you drag, throw, scroll with a mouse wheel or step with the keys along a line of items, and it comes to rest on one. It draws nothing: each item near the resting spot gets `--ui-wheel-offset` and `--ui-wheel-distance`, and your CSS or `v-animate` (with `progressOf`) turns them into a picker drum, a carousel or a pager. It loops, takes items of different widths, moves several at a time and stops flush at the end, and `onTick` fires once per item for a haptic click. Both settle on the `spring` you name, else your ConfigProvider's, else the default every component uses, with a little give for a throw and none under reduced motion.
  - **usePanZoom:** pans, pinches and zooms content inside a box: an image, a map, a diagram. One finger or the mouse pans with a flick that keeps coasting, two fingers pinch around their centre, a double tap zooms in and back out, and ctrl with the wheel zooms around the cursor, and so does a trackpad pinch in Safari. It stays inside the box, gives a little at the edges, and the keys (`+`, `-`, `0`, arrows) and `zoomTo`, `zoomBy`, `panBy` and `reset` work too.
  - **useDragSelect:** drag across empty space in a box and everything the band touches is selected, with the box's children as the items. Shift adds, ctrl or cmd toggles, a click on empty space clears, and Escape puts it back. Near an edge it scrolls and the band grows. `spring: true` lets the band's corner trail the pointer on a spring, and what's selected follows the band you see. A mouse or a pen draws the band at once. A touch has to press and hold first, then drag, so a swipe still scrolls.
  - **useDrag:** a drag that decides on release, correct inside a scaled parent. The element follows the pointer by its own `translate`, and `onRelease` gets where the throw would land and returns where it goes, on a spring that keeps the throw's speed: a card deck, a swipe to dismiss. `handle` limits the grab to part of the element, such as a dialog's header.
  - **v-animate:** a value in `animate` can be live, a getter or a ref, followed every frame without re-rendering: `rotate: () => mapRange(drag.x.value, [-300, 300], [-20, 20])`. `{ value: getter, spring }` follows it on a spring, so a stack settles after the card above it. An exit on a spring carries on at the speed the element was moving, so a card thrown with `useDrag` and removed keeps going.
  - **mapRange:** turns one number into another by lining up two ranges, for linking a drag, a scroll or a slider to a look.

  ## More new features
  - **useSpringValue, createSpring:** `set()` takes `damping` and `response` for that one move, so a throw can bounce while a button press settles with none.

  - **Resizable:** `edge="both"` puts a handle on each end, and pulling one moves only that side while the far end stays put, and a pulled panel stops at its minimum and at the edge of its container. `centered` resizes from the middle instead: the handle you pull follows the pointer and the opposite edge mirrors it, so the centre stays put (also in `useResizable`). `v-model:offset` makes it a span such as a timeline bar: it positions itself from its start, a start handle moves the start and size together, the bar itself moves when dragged, and `bounds`, `scrollEl` and `@commit` work as in `useResizable`. Each handle has its own name (`messages.resizable.start` and `end`), and the `#handle` slot gets its `edge`.
  - **useResizable, Resizable:** `step` snaps to a multiple on release while the drag itself stays smooth, and an arrow key moves one step.
  - **useResizable:** Escape during a drag puts it back where it started.
  - **useResizable:** `scrollEl` scrolls a container when the pointer nears its edge during a drag, and the drag follows. Its `scroll-padding` marks what covers it, such as a sticky column.
  - **Tooltip, TooltipHost:** `--ui-tooltip-bg` and `--ui-tooltip-color` recolour the panel from its `ui` style or your CSS and keep its rounded box and motion. `v-tooltip` takes a `ui` option to style one target's tooltip.
  - **Progress:** a segment takes `tooltip` for hover text (it follows the pointer on a ring), and `class` and `style` for its own fill, such as a thinner bar or a `min-inline-size` that keeps a tiny segment visible. The others give up the room.
  - **useMenu:** `roving: false` keeps every item its own Tab stop while the arrow keys still move between them, for a list of links. MenuList uses it.

  ## Changed defaults

  No API changes, but these defaults behave differently:

  - **Toasts:** a toast with an `action` stays until it's dismissed, so a keyboard or screen-reader user has time to reach Undo. Set `duration` to keep a timeout.
  - **Dialog, Drawer, BottomSheet:** they open on an `[autofocus]` element, else the first control in their content, instead of the maximize or × button. A dialog with `modal: false` now takes focus when it opens and gives it back when it closes.
  - **confirmAction:** both surfaces are alert dialogs. The popover one is named by its title and opens with focus on Cancel.
  - **Field:** an error is no longer `role="alert"`, so a failed submit with several errors doesn't read them over each other. It's still read with its control, and vael-form focuses the first invalid field.
  - **MenuList:** every row is a Tab stop again, like any list of links.
  - **Stagger:** `stagger: true` and the words (`'end'`, `'center'`, `'edges'`, `'random'`) stop after 7 steps, about 0.3 s, so a long list's later rows come in with the last one. A number you give goes as far as you say.

  ## Fixes
  - **Toaster, BottomSheet, SwipeToReveal, PullToRefresh, Sortable, Tree:** a swipe or a drop is judged by how fast it was moving when you let go, not by its average. A slow drag that ends in a flick now counts as a flick, and a fast drag that stops before you let go no longer does.
  - **Toaster:** a toast swiped away no longer shows again, fully opaque, where your finger let go as it leaves.
  - **v-animate:** keyframe lists of different lengths each spread over the whole animation, so `rotate: [-25, 0, 25]` next to five opacity keyframes turns through 0 halfway instead of holding 25° from there.
  - **v-animate:** an element switching between a `progress` look and a held one keeps only the look it has now, and a new element with a `progress` getter shows its scrubbed look on its first frame.
  - **v-animate:** an `exit` function can return `false` to leave at once that time, instead of leaving back through its `initial`.

  - **Tooltip, Popover, Menu, PullToRefresh:** a component of your own given to `setTriggerEl`, `triggerEl` or `scrollEl` now attaches in regular Vue. In Vapor, a component's ref holds only what it exposes (Vue 3.6 rc.15 made this strict): give it `defineExpose({ el })`, or pass a ref to an element. In development, vael-ui warns when a ref has no element. Select, TreeSelect, Calendar, Tabs, Tree, Pagination and AccordionItem expose `el` like the other components.
  - **Forms:** `required` on Select, Combobox, TreeSelect, CascadeSelect, DatePicker, Rating and OtpInput now stops a plain form submit while empty and focuses the control, and sets `aria-required`. A Field's own `required` stays a hint for assistive tech and never shows the browser's bubbles.
  - **FileUpload:** `name` now submits every file in the list with a plain form, picked, dropped or pasted.
  - **DatePicker:** its hidden input submits what the picker shows: `YYYY-MM-DDTHH:mm` with `showTime`, `HH:mm` with `timeOnly`, `YYYY-MM` for a month view and `YYYY` for a year view. It takes your `autocomplete`, such as `bday`, and so does Combobox.
  - **Combobox, Select, CascadeSelect, CommandPalette:** Enter, the arrow keys and Escape no longer pick, run or close while an input method (Chinese, Japanese and others) is composing.
  - **InputNumber:** screen readers read the formatted value, such as "25%", not 0.25.
  - **OtpInput:** autocorrect is off.
  - **Slider, Rating:** a vertical swipe that starts on them scrolls the page again; only the slider thumb keeps every gesture.
  - **Tooltip:** after Escape, moving onto the trigger's own icon no longer brings it back. A tooltip that repeats its trigger's name isn't read twice, and `v-tooltip` text names an icon-only button. A long-press tooltip stays up for 1.5 s after the finger lifts.
  - **Tooltip:** the `interactive` docs now say what it does: the text can be selected and hovered. Put links and buttons in a Popover, where the keyboard can reach them.
  - **Menu:** the row under the mouse takes focus, so Enter picks the row you see highlighted. Space on a checkbox row toggles it and keeps the menu open. Closing from the trigger runs `beforeClose` and `@open-change`, as Popover's now does too.
  - **Menu, Select, Combobox:** typing several letters searches from the current item, so "sa" finds "Save" before "Save as".
  - **ContextMenu:** a long press on Android opens it once instead of flickering, and iOS no longer shows its own callout.
  - **Popover, Menu, Select:** on a touch screen, scrolling the page no longer closes them; a tap outside still does.
  - **openDialog, openPopover:** after `beforeClose` or `@open-change` refuses a `close()`, a later `close()` works, and Escape no longer reports the refused result.
  - **Tour:** keyboard users can Tab from the callout to the highlighted element, which screen readers no longer hide. It opens on Next, so Enter moves on instead of skipping the tour. A step is named by its title and described by its text.
  - **BottomSheet, TreeSelect:** their sizing no longer depends on which stylesheet loads first. With code-split CSS, Dialog's styles could arrive last and cap the sheet, so `fullScreen` and `width="full"` stopped at 28rem wide and 85% high; TreeSelect's panel could lose its minimum width the same way.
  - **vael-ui/vapor:** its types now resolve in TypeScript projects that use `node16` or `nodenext` module resolution.
  - **Progress:** stacked segments shrink to fit a `gap` between them, so the last one is no longer clipped.
  - **BottomSheet:** its title is a real heading, and a drag from its content that ends over the backdrop no longer leaves the sheet stuck.
  - **Tabs:** with manual activation, tabbing back into the list lands on the selected tab, and only the selected panel is a Tab stop.
  - **Accordion:** with `collapsible: false`, the open item's header is announced as unavailable.
  - **DataTable:** text sorts naturally ("Unit 2" before "Unit 10") and ignores case. A sort is announced ("Sorted by Name, ascending"), and only the sorted column carries `aria-sort`.
  - **Toolbar:** a custom focusable item, such as `role="button" tabindex="0"`, stays in arrow-key navigation.
  - **Sortable, Tree:** Escape during a grab or drag cancels the move without closing a Dialog around it. The handle shows its grabbed state, and the announcements are polite.
  - **SwipeToReveal:** it works right to left, an open row follows its actions when they resize, and Escape on an open row inside a Dialog closes only the row.
  - **High contrast:** the selected tab, the current page in Pagination and every Loader type stay visible in Windows forced-colours mode.
  - **ScrollArea:** its focus ring is no longer faded by its own scroll fade. **v-scroll-mask:** the horizontal fade runs the right way right to left.
  - **v-animate:** a `layoutId` flight is no longer cut off by an ancestor with `overflow`, such as a card, a scroller or a dialog's panel. Where that would happen, a copy flies above the page and lands on the real element, even one that is still moving. A turned card keeps its size and turns as it goes, and a flight to a page behind an open modal stays in place.
  - **v-animate:** an element leaving with live `width` or `height` keeps that size as it fades, instead of collapsing.
  - **v-animate:** `layout` animates the first reorder of a list that was on screen while its page was still entering. It used to skip that one.
  - **v-animate:** a scrubbed animation (`progress`) respects reduced motion and `motion: false`: it still fades and changes colour, but doesn't move.
  - **Resizable:** `motion: false` turns its size transition off, and edge autoscroll runs at the same speed on 120 Hz screens.
  - **Virtual lists:** rows of different heights no longer make the list jump when rows above the view are measured.
  - **useScrollProgress, useScrollLength:** they follow rows added to a box that keeps its size, such as a fixed-height list that loads more.
  - **Drawer, Dialog on a side or edge, ConfigProvider styles:** a shared style's `overlay` look (written for a centred overlay, such as a jelly one that scales and fades from `scale: '0.6 1.35'`) no longer replaces the slide of a panel that comes in from an edge. The panel keeps sliding from its edge on the style's spring. A `drawer` or `dialog` key in the style, and the component's own `motion`, still apply.
  - **Drawer, Dialog on a side or edge:** a spring that overshoots (`:motion="{ initial: { panel: { x: { value: '100%', spring: 'bouncy' } } } }"`) no longer shows the page between the panel and its screen edge: the panel backs itself toward that edge in its own colour.
  - **BottomSheet:** a flick that overshoots the top no longer lifts the sheet's bottom edge off the screen.
  - **MenuList:** anything after the text in a `#label` slot, such as a badge or a count, sits at the row's far end.

  ## Performance
  - **useResizable:** a drag writes the model once a frame, however many pointer events arrive, and right-clicks no longer start one.
  - **PullToRefresh:** the pull moves the content with a transform instead of resizing it on every touch move, so a long list isn't laid out again each frame.
  - **layout and size motion:** something animating inside a row no longer makes the list measure itself every frame.
  - **Pressed states, BottomSheet:** window and viewport listeners are added only while pressed or open, so idle ones cost nothing.
  - **Calendar:** it makes its date formatters once per locale, not once per day cell on every render.
  - **Size:** what an app ships for one component grows by up to 3% (Tooltip about 0.7 KB gzipped for `follow` and component content, Menu 0.5 KB, Select 0.4 KB, Button 0.04 KB).

## 0.5.4

### Patch Changes

- [#106](https://github.com/Mini-Sylar/vael-ui/pull/106) [`f99e81d`](https://github.com/Mini-Sylar/vael-ui/commit/f99e81dfd52b2442ef02d27de6888c98dfed5177) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - This release makes Sortable ready for task boards and long lists, lets pickers offer an empty choice, and fixes the gaps found while building a full app on 0.5.3. Nothing changes for code you already have.

  **Contents:** [Highlights](#highlights) · [More new features](#more-new-features) · [Fixes](#fixes) · [Performance](#performance)

  ## Highlights
  - **Drag cards from anywhere.** `handle="item"` makes the whole row the handle, as on a board. A press that moves drags the row; a press that doesn't clicks what's inside. Space picks a row up, Enter opens it, and on touch a short hold starts the drag so the list still scrolls.
  - **Long sortable lists.** `virtualize` on Sortable renders only the rows near the screen. Dragging, autoscroll and moving rows between lists work as before.
  - **Rows without a box.** `variant="plain"` draws Sortable rows as your content alone. A held row lifts onto a surface of its own.
  - **An empty choice in pickers.** A Select or Combobox item's `value` can be `null`, for a choice such as “Unassigned”.
  - **A month planner.** `planner` on Calendar fills its container and lets each day grow with its content. Put a Sortable in each day to drag tasks between days.
  - **A column that takes the rest.** `fill` on a DataTable `Column` takes the width the other columns leave. Long values end in an ellipsis instead of widening the table.
  - **Entrances that play once.** `appear: 'once'` on `v-animate` plays a list's entrance on the first load only, not each time you come back to it.

  ## More new features
  - **Sortable:** `@drag-start` and `@drag-end` fire with the row's value.
  - **Menu, MenuList, ContextMenu, SplitButton:** the `#label` slot replaces a row's text and keeps its icon, shortcut and chevron.
  - **Input:** `loading` shows a spinner at the end of the field.
  - **CommandPalette:** `loading` shows a spinner instead of “No results” while results load. The `#loading` slot replaces it.
  - **OtpInput:** `focus()` is exposed. Called while the field is disabled, it focuses the field once it's enabled again.
  - **ColorPicker:** `presets-placement="inline"` shows the presets as swatches beside the trigger.
  - **v-tooltip:** `keys` shows a shortcut after the text: `v-tooltip="{ content: 'Search', keys: ['⌘', 'K'] }"`.
  - **v-scroll-mask:** `.x`, `.y` and `.both` modifiers set the axis.

  ## Fixes

  ### Sizing and layout
  - Fields and buttons of the same size now line up at any root font size, and a CSS reset that removes button borders no longer makes a button 2px taller than the field beside it.
  - Editable's text no longer shifts when the edit opens.
  - Collapsible without a `#trigger` slot no longer leaves an empty line above the panel.
  - Sortable with `axis="x"` aligns cards to the top instead of stretching them.

  ### Sortable
  - A card dragged across lists with `preview-mode="element"` stays above them, even when a list has its own `z-index` or `transform`.
  - With `preview-mode="clone"`, the floating copy keeps the row's look, and the empty slot no longer takes the held style.
  - A dropped card no longer shifts after it settles.
  - Escape or moving focus away while an async `beforeDrop` runs cancels the drop, and a drop between lists shows as pending meanwhile.
  - Clicks on content inside a handle reach that content again.
  - Cards move between `v-draggable` lists again.
  - A quick flick along `axis="x"` drops at the right speed.

  ### Editing and forms
  - Editable focuses its control when opened through `v-model:editing`, lets Escape cancel before a surrounding Dialog closes, and no longer submits twice when your control handles Enter.
  - ColorPicker, Editable and Rating take their label, description and disabled state from a surrounding `Field`.
  - An `aria-required` you pass, such as one a form library reads from your schema, reaches the control inside a `Field` that isn't marked `required`.
  - Pickers, CommandPalette and Input announce “Loading…” to screen readers while they load.
  - Buttons, links and fields inside a Tree row or an interactive Card work again instead of selecting the row or card.

  ### Motion
  - A long spring move, such as a `layoutId` move across the page, ends exactly on its target.
  - `after: 'name'` waits for a `layoutId` move under that name.
  - Rows that appear right after a list's entrance, such as folders a tree opens once its saved state loads, join the entrance.
  - Scrolling one box no longer stops entrances elsewhere on the page.
  - Reopening an overlay while it closes no longer leaves it invisible.
  - Server-rendered entrances don't replay after hydration and mirror in right-to-left pages.
  - `layout: 'position'` no longer moves rows back after a parent's entrance ends.
  - A failed or throwing animation hook no longer stalls others, and a delayed `onStart` no longer runs after its element has left.
  - Leaving list items are taken out from where they were painted.
  - A motion style with a `select` the browser can't parse no longer hangs the component.
  - PullToRefresh and AvatarGroup respect `motion: false`, and Badge no longer pops on first render in Vapor.

  ### Other
  - MenuList no longer stacks the hover highlight on the current page's row.
  - v-scroll-mask fades in the moment content overflows, and v-hover-indicator hides while a Sortable inside it moves a row.
  - Theme colors get the same contrast text on the server and in the browser, so pages no longer flash the wrong text color. `oklch()`, `oklab()` and `hsl()` colors are covered.
  - `ConfigProvider` passes `class` and other attributes to its wrapper.
  - In Vapor, `v-tooltip`, `v-hover-indicator` and `v-draggable` read their modifiers.
  - Placeholders such as `{count}` survive vue-i18n, so Select's `display="count"` shows the number again. English no longer warns about missing translations.
  - `useVirtualizer`'s `getKey` keeps each measured height with its row when you prepend items.

  ## Performance
  - Dragging long lists and dragging between lists no longer measure every row on every pointer move.
  - Components with many animated rows open faster, and named elements that leave the page are released from memory.
  - Calendar builds each day once per render.
  - SwipeToReveal and floating panels do less work per frame.

## 0.5.3

### Patch Changes

- [#104](https://github.com/Mini-Sylar/vael-ui/pull/104) [`c8fa103`](https://github.com/Mini-Sylar/vael-ui/commit/c8fa103066af5ee4e3ff096de75c4cc5a397cec6) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Motion:** a `v-animate` entrance plays when its element is placed in the page after it was created, as a route coming in through `<Transition mode="out-in">` is in Vapor. Before, it was measured while still detached, counted as off-screen and shown without its entrance, and with `after` it could stay hidden. It now stays unseen until it is placed, then plays with the rest of its page.

## 0.5.2

### Patch Changes

- [#102](https://github.com/Mini-Sylar/vael-ui/pull/102) [`8084053`](https://github.com/Mini-Sylar/vael-ui/commit/8084053563da5e5376e7b8d19c14989377cb2054) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Toaster:** the close button's icon is centred in its button in an app that doesn't reset button padding or SVG widths. Before, the browser's default button padding left 9px for a 16px icon, so the icon sat off to the right and overflowed the button. The icon is now 0.625rem (about 9px at the default font size), so it scales with the toast, and the button zeroes its own padding.

## 0.5.1

### Patch Changes

- [#98](https://github.com/Mini-Sylar/vael-ui/pull/98) [`8d4a82a`](https://github.com/Mini-Sylar/vael-ui/commit/8d4a82a239c8310f2bb5466a9c75d6e4704720ae) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **Motion:** `animate()` takes a list of steps and plays them as one sequence: `animate([['.card', { opacity: [0, 1] }], ['.title', { y: [6, 0] }, { at: '-0.15' }]])`. Each step starts when the one before it ends. `at` moves a step: `'+0.2'` or `'-0.15'` seconds from that point, `'50%'` of the way through the previous step, a number of seconds from the start, or a named step such as `'card'` or `'card:60%'`. TypeScript suggests the names your steps declare and flags one that doesn't exist. The returned controls pause, seek, reverse and finish the whole sequence together. The types are `SequenceStep`, `SequenceStepOptions` and `SequenceAt`.
  - **Motion:** `useScrollLength(container?, { axis })` gives how far a page or container can scroll, in pixels, and stays current as content and size change. Pair it with `useScrollProgress` to turn progress into pixels.
  - **Motion:** `scaleZ` scales depth only, beside `scaleX` and `scaleY`; it shows under `perspective`.
  - **Motion:** `stagger: 'random'` spaces the elements out in a shuffled order, a new shuffle each time the group plays.

  ## Fixes
  - **Motion:** `pathLength: 0` hides the stroke. A round or square line cap no longer leaves a dot before a stroke draws in or after it draws out.
  - **Form controls:** `@focus` and `@blur` now fire on `Checkbox`, `Switch`, `Radio`, `RadioGroup`, `Select`, `TreeSelect`, `OtpInput`, `Slider` and `SelectButton`, when focus enters or leaves the whole control. Moving between a `RadioGroup`'s radios or a range `Slider`'s thumbs is neither. Before, the listener sat on a wrapping element, which never receives a `blur`.
  - **Form controls:** inside a `Field`, the Field's `id` wins over an `id` passed to the control, so its label still names the control.
  - **Form controls:** a passed `aria-describedby` is merged with the Field's description and error on every control, instead of replacing them. A form library that spreads its own `id`, `aria-*` and `onBlur` on a control now works.

## 0.5.0

### Minor Changes

- [#95](https://github.com/Mini-Sylar/vael-ui/pull/95) [`8d1b8e9`](https://github.com/Mini-Sylar/vael-ui/commit/8d1b8e9ec8b953377ef9f50ab509ddb034e622eb) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ![vael-ui 0.5.0](https://raw.githubusercontent.com/Mini-Sylar/vael-ui/main/.github/assets/release-0.5.0.png)

  **Contents:** [Breaking changes](#breaking-changes) · [The motion system](#the-motion-system) · [New components](#new-components) · [New features](#new-features) · [Changes to built-in animations](#changes-to-built-in-animations) · [Accessibility](#accessibility) · [Bug fixes](#bug-fixes) · [Other changes to check when upgrading](#other-changes-to-check-when-upgrading)

  ## Breaking changes

  | What                          | Before                                        | After                                         |
  | ----------------------------- | --------------------------------------------- | --------------------------------------------- |
  | Vue                           | any 3.6 release candidate                     | `3.6.0-rc.13`, installed with `--save-exact`  |
  | `motionCss` is renamed        | `:motion-css="false"`                         | `:motion="false"`                             |
  | `beforeClose` is only a guard | `(done) => …`, `cancelClose()`                | return `true`, `false` or a promise of either |
  | Exit animations               | run in `beforeClose`                          | a `motion: { leave }` hook                    |
  | List events are removed       | `@card-leave`, `@row-enter`, `@chip-leave`, … | `motion: { enter, leave }`                    |
  | Button colors                 | `background`, `border-color`                  | `--ui-button-bg`, `--ui-button-border`        |
  | List hover colors             | `.ui-menu-item:hover { background: … }`       | `--ui-indicator-bg`                           |
  | Spring helpers move           | `useSpringValue` from `'vael-ui'`             | from `'vael-ui/motion'`                       |

  The `motionCss` rename also covers `ConfigProvider`, `useCollapse`, `useSortable` and `useSortableGroup`. Chip hooks go under `motion.chips` and CommandPalette's rows under `motion.items`. `createSpring`, `stepSpring` and their types move with `useSpringValue`.

  ```ts
  {
    // A guard that asks before closing
    beforeClose: () => !dirty.value || confirmAction({ title: 'Discard changes?' }).result,
    // A close animated by a hook
    motion: { leave: ({ panel }) => gsap.to(panel, { opacity: 0 }) },
  }
  ```

  ## The motion system

  0.5.0 rebuilds animation around one `motion` prop and one engine, adds four components, gives every list a sliding hover highlight, and documents each component's keyboard and screen reader support. The [motion guide](https://vael-ui.dev/motion) covers the system in depth. The engine animates `transform` and `opacity` with CSS transitions and Web Animations, and a page loads only the parts it uses.

  What you animate your own elements with imports from `vael-ui/motion`, in both builds: `v-animate`, `animate`, `useAnimate`, `useMotion`, `useScrollProgress`, `settled`, the spring helpers and the motion types. A Vapor component uses `vAnimateVapor`, as with `vTooltipVapor`; with the `vapor` export condition, `vAnimate` is already the Vapor form. Each component's own type, such as `DialogMotion`, imports from `vael-ui` with the component.

  ```vue
  <Dialog :motion="{ spring: 'bouncy', initial: { panel: { opacity: 0, y: 8 } } }" />
  <Dialog :motion="{ leave: ({ panel }) => gsap.to(panel, { opacity: 0 }) }" />
  ```

  | Feature                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
  | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `motion`                 | `false` turns motion off. An object sets part values (`initial`, `exit`), timing and `enter`/`leave` hooks. Each component exports its type: `DialogMotion`, `SelectMotion`, …                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
  | Timing                   | A spring by name (`snappy`, `smooth`, `bouncy`, `gentle`) or `{ damping, response }`, or a `duration` and `easing`. Both take token names, such as `'enter'`, `'out'` or `'bounce'`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
  | Hooks                    | Return what GSAP, motion or `element.animate()` returns, or a promise. vael-ui waits for it, and cancels it if you reverse partway                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
  | Lists                    | Toaster, Timeline, FileUpload, SpeedDial, DataTable rows, CommandPalette items and chips take `stagger` and `leaving: 'pop' \| 'hold'`, and the other items slide to their new places                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
  | Overlays                 | `morph: 'trigger'` grows an overlay out of what opened it. `linked` moves other elements with it, `surface` draws a gooey Popover, and `exitOrder` and `resize` tune the close. `stagger` brings a dialog's header, body and footer in one after another                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | States                   | Looks for `hover`, `active`, `focus`, `checked`, `invalid` and more, per part, with keyframes (`null` first starts from where it is), `repeat`, `repeatDelay`, `repeatType: 'mirror'` and springs. Indicators take a `spring`, `stretch`, `squash` and a `move` hook. A state's `replay` plays its keyframes again while it's on (a second wrong code shakes again)                                                                                                                                                                                                                                                                                                                                                                                                  |
  | Callbacks                | `onAfterEnter` and `onAfterLeave` run once something has come in or left: an overlay, each list item, a state, your own elements. `onStart` runs as your element starts moving, `onAfterSwap` after a swap, `onAfterMove` after a `layout` slide or an `animate` change, and `onRepeat` as each repeat starts. With nothing to play, as with motion off, they run at once. `v-animate`'s states take `onAfterEnter` and `onAfterLeave` too                                                                                                                                                                                                                                                                                                                           |
  | `ConfigProvider`         | `motion` styles the whole app by role or by component, sets one spring for everything (a `drawer` key styles Drawer apart from Dialog), names `presets` for `v-animate`, and can run it all through your own `engine`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
  | `v-animate`              | Animates your own elements: entrances (`.rise`, `.pop`), exits (on `v-show` too), `stagger`, `states` (with `inView`), `layout` (place and size), `layoutId`, `.size`, `animate`, `progress`, `when: 'visible'` with a `viewport`, 3D turns (`rotateX`, `rotateY`, `perspective`), one-axis `scaleX` and `scaleY`, `pathLength` drawing, and your own `enter` and `leave` hooks. `replay` plays `animate`'s keyframes again from the start, `inView` can take its own `viewport`, and `after` can wait on an element already on the page. Pages: on a routed component, `v-animate:page` crosses the old and new page, and `swap: 'wait'` brings the new one in once the old has gone. `stagger: 'center'` and `'edges'` go by where each element sits across a grid |
  | Scroll                   | `useScrollProgress()` gives the page's scroll, or an element's way through the screen, as a ref from 0 to 1; pass it to `progress` as a getter and the scroll never re-renders your component. `useTween(source)` is a number that eases to each new value, for totals and percentages                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
  | From code                | `animate(el, values, options)` plays the same values and timing from your code (await it, or `pause`, `reverse`, seek and change its `speed`), following the app's spring and reduced motion; `useAnimate()` scopes selectors to a component and stops its runs on unmount. `useAnimate(useTemplateRef('row'))` scopes it to a template ref                                                                                                                                                                                                                                                                                                                                                                                                                          |
  | Server rendering         | `v-animate` entrances are written as CSS on the server and never replay on hydration. The Nuxt module registers `v-animate`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
  | `useMotion`, `settled()` | The same `motion` prop for your own components, `false` included. `await settled()` waits for every animation, in tests; `await settled(el)` waits for one element's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
  | Development              | `data-motion` names where an element's motion came from, opens and closes show in the Performance panel, and a CSS transition that fights the motion warns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

  vael-ui skips animations in a hidden tab, in a view restored by `KeepAlive`, past the 24th element appearing at once without a `stagger`, and on recycled virtual rows. Under reduced motion, hooks don't run unless you set `reducedMotion: 'run'`.

  ## New components

  | Component      | What it's for                                                                                                   |
  | -------------- | --------------------------------------------------------------------------------------------------------------- |
  | Editable       | Text that turns into an input, for renaming in place. `#edit` swaps in any control, and `#actions` adds buttons |
  | AnimatedNumber | A number whose changed digits roll to the new value, with any `Intl.NumberFormat` options                       |
  | AnimatedText   | Swaps a label or status without the layout around it jumping, whole or word by word (`split`)                   |
  | ColorPicker    | A saturation plane, hue slider, hex field, presets and an eyedropper                                            |

  ## New features

  | Where                                                                                        | Added                                                                                                                                                                                                                                                 |
  | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Lists                                                                                        | A hover and keyboard highlight slides between rows in Select, Combobox, CommandPalette, Menu, Tree, TreeSelect, MenuList, DataTable, Pagination, Tabs, SelectButton, Toolbar and Calendar, exposed as `highlightEl`                                   |
  | [`v-hover-indicator`](https://vael-ui.dev/directives/vHoverIndicator)                        | The same highlight for your own lists in one attribute: `<ul v-hover-indicator="'.row'">`. `.over` tints rows that have a solid background. `useHoverIndicator` is the composable behind it                                                           |
  | `ui` keys                                                                                    | Chevrons, clear buttons and icons can be styled like any part: `chevron`, `clear`, `icon`, `filterIcon` and a few more, across 18 components                                                                                                          |
  | `ConfigProvider`                                                                             | `indicator` (`'glide'`, `'instant'` or a spring), `haptics`, `loader-type`, and `motion.spring` for one spring across the app                                                                                                                         |
  | Select, TreeSelect, CascadeSelect                                                            | `#start` and `#end` slots, and a label that crossfades between values                                                                                                                                                                                 |
  | Select, TreeSelect, CascadeSelect, Combobox, DatePicker                                      | A picked value crossfades in, as AnimatedText; `motion: { valueSwap: false }` shows it plainly, on one field or on ConfigProvider for every one inside                                                                                                |
  | Select, Combobox, TreeSelect, CascadeSelect, DatePicker, Menu, Popover, PasswordInput's hint | `panel-width`: `'trigger'` to follow the field, or a width in px or any CSS length                                                                                                                                                                    |
  | Skeleton                                                                                     | `loading` wraps your content and draws it as bones of itself (text lines, avatars, buttons in their own shapes), then brings it in                                                                                                                    |
  | Input                                                                                        | `clearable`, `animated`, and a `#display` slot to draw the text yourself (also on Textarea, PasswordInput, Combobox and InputNumber)                                                                                                                  |
  | InputNumber                                                                                  | `animated`, and `scrub` to drag sideways to change the value                                                                                                                                                                                          |
  | DatePicker                                                                                   | Type a date in the locale's order, as ISO, with month names, ranges or times                                                                                                                                                                          |
  | Calendar, DatePicker                                                                         | `show-week-numbers`                                                                                                                                                                                                                                   |
  | Button                                                                                       | `hold` asks for a press and hold before a destructive action; `loader-type`                                                                                                                                                                           |
  | Switch                                                                                       | A draggable thumb                                                                                                                                                                                                                                     |
  | Progress                                                                                     | Segments with a legend, `type="circle"`, `sweep` gauges and `value-text`                                                                                                                                                                              |
  | Loader                                                                                       | `type`: `ring`, `dots`, `bars`, `comet`, `dither` or your own component                                                                                                                                                                               |
  | Dialog                                                                                       | `origin="trigger"` zooms out of the element that opened it                                                                                                                                                                                            |
  | Collapsible, Accordion                                                                       | Closed content is found by the browser's find, which opens it (`hidden="until-found"`). Collapsible takes `enter` and `leave` hooks                                                                                                                   |
  | Toaster                                                                                      | `container` keeps the stack inside an element                                                                                                                                                                                                         |
  | OtpInput                                                                                     | `variant="field"`, `placeholder`, and a `ringEl` that glides between cells                                                                                                                                                                            |
  | FileUpload                                                                                   | Paste files and drop folders; `useFileDrop` takes `paste`                                                                                                                                                                                             |
  | Tree, TreeSelect                                                                             | Past 500 visible rows, only the rows in view render. Also `scroll-fade` and `focusNode(value)`                                                                                                                                                        |
  | CommandPalette                                                                               | A `#footer` slot and an exposed `activeItem`                                                                                                                                                                                                          |
  | SplitButton                                                                                  | `unified` joins its two buttons into one surface                                                                                                                                                                                                      |
  | Slider, Knob, Dial                                                                           | A `change` event on release                                                                                                                                                                                                                           |
  | BottomSheet                                                                                  | A settable `activeSnap`                                                                                                                                                                                                                               |
  | Sortable                                                                                     | `restrict-to-list`, and a reworked `preview-mode="clone"`                                                                                                                                                                                             |
  | Forms                                                                                        | Resetting a `<form>` resets every vael-ui control in it                                                                                                                                                                                               |
  | Composables                                                                                  | `useHaptic`; `useColorScheme`'s `setMode(mode, { from })`; `useNumberFormat`'s `formatOptions`; `useListbox`'s `point(index)`; `useTabIndicator`'s `scroller`, `matchCross`, `maxGlide`, `position` and `update()`                                    |
  | Animation hooks                                                                              | Editable, ColorPicker, Progress and AccordionItem expose their elements: `previewEl`, `swatchEl`, `fillEl`, `chevronEl` and more                                                                                                                      |
  | Tokens                                                                                       | `--ui-duration-drawer-exit`, `--ui-duration-stagger`, `--ui-duration-indicator` (and `-wide`), `--ui-ease-indicator`, `--ui-indicator-bg`, `--ui-duration-number`, `--ui-ease-number`, `--ui-duration-text`, `--ui-ease-text` and the `bounce` easing |

  ## Changes to built-in animations

  Every built-in animation stays under 300 ms, eases out, closes faster than it opens, and keeps only its fade under reduced motion. Drawers, a dialog grown from its trigger and AnimatedNumber's roll take longer, because they travel further.

  | Component                                            | Change                                                                                      |
  | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
  | Popover, Menu, Tooltip                               | Panels grow from the exact center of their trigger                                          |
  | Tooltip                                              | No jitter or blur. It glides between triggers and follows a moving one                      |
  | Button                                               | The box and its contents scale together on press, and sizes snap to whole pixels            |
  | Tree, TreeSelect                                     | Folders fold on a spring, and reverse if you click again partway                            |
  | Sortable                                             | Rows spring into place in every case                                                        |
  | Dock                                                 | Touch magnifies, magnification follows the motion spring, and the bar widens with its items |
  | Tour                                                 | The callout travels with the spotlight                                                      |
  | Slider                                               | A value set from your code glides the thumb there                                           |
  | Drawers, BottomSheet                                 | Close in 350 ms instead of 500 ms                                                           |
  | Chevrons, clear buttons                              | Turn and fade in step with their panel                                                      |
  | Calendar, Collapsible, Accordion, Message, DataTable | No clipping or jumps while content grows or months switch                                   |
  | Switch, Checkbox, Radio                              | Give feedback when pressed                                                                  |

  ## Accessibility

  Every component page now has an Accessibility section with its keys, the WAI-ARIA pattern it follows, its roles and the labels you provide. The main changes:

  - A modal Dialog, Drawer, BottomSheet or CommandPalette makes the rest of the page inert. Menu, ContextMenu and Tour name themselves and return focus.
  - Keyboard and naming fixes in Tree, CascadeSelect, Select with `filter`, DataTable with row selection, CommandPalette and Calendar's month and year views. Long virtual lists announce each option's position.
  - Fields keep your `aria-describedby` and add the Field's description and error to it. PasswordInput, FileUpload, Slider, Knob, Dial and Rating report invalid and changed states.
  - In right-to-left layouts, the arrow keys follow the screen in Tabs, Toolbar, Menu, Tree, Rating, Dock, Slider and Resizable.
  - The new announcements are translatable through `ConfigProvider` messages.

  ## Bug fixes

  | Area                             | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
  | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Pressing                         | A control that shrinks on press keeps its full hit area                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
  | Springs                          | Stay smooth when the page drops to 30 fps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | Right to left                    | Indicators, Switch, Dock, Slider, Rating, SpeedDial and Resizable lay out and move the right way                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
  | BottomSheet                      | Drags smoothly on phones, stays on its snap point when toolbars or the keyboard appear, and fades its scrolling edges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
  | Scroll fades                     | An overlay scrollbar fades with the content instead of leaving an unfaded strip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
  | Overlays                         | No sideways jump on close with a classic scrollbar, taps pass through one that's closing, and Dialog doesn't scroll the page behind it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
  | Floating panels                  | Popovers, tooltips, menus and Tour's callout and spotlight go where their target will rest, so one inside an overlay still springing in lands in place instead of following late                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
  | Select, Combobox, CommandPalette | Pointing at a half-visible row no longer scrolls the list, and Android filters as you type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
  | DataTable                        | Changing page no longer flashes the table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | Sortable                         | Lists make room for a row from another list, autoscroll stops at the last row, and a drop stays in view                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
  | Phones                           | Hover no longer sticks after a tap, double taps don't zoom, search fields don't autocorrect, and safe areas are respected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | Forms                            | PasswordInput's `autocomplete` defaults suit sign-up and sign-in, InputNumber opens the right keypad, and Edge's extra reveal button is gone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
  | Toaster                          | A card behind the front one recedes as it leaves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
  | OtpInput                         | Clearing the code from your own code moves the active cell back to the first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
  | SelectButton                     | Glides to a new choice, and never cuts off its last option                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
  | `vael-ui/style.css`              | Includes every component's styles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
  | Bundle size                      | Fields load AnimatedText and AnimatedNumber after mount                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
  | Resizable                        | A panel that reaches its container's edge keeps its handle inside, so the page doesn't scroll sideways on a phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
  | `layoutId`                       | Two copies of a component using the same id (your own tab row, twice) each travel within their own: a newcomer comes from the nearest one that left. An element arriving in a grid or flex row at another size keeps its slot on the way, so the row doesn't widen and shift. With `layout: true` as well, it starts its trip at the size it left at, not its own size for a frame                                                                                                                                                                                                                                                                                                                   |
  | Safari                           | Buttons get the same padding in every browser, so icons in steppers and close buttons sit centred                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
  | `v-draggable`                    | A row wrapped in an element with no box of its own (a ContextMenu or Tooltip around a card) drags the card inside it, instead of a copy that showed off screen. A row let go in its own slot (or a floating copy in Sortable) glides back from where you let go, and a `layoutId` row dragged into another list travels from where it was dropped. A list whose items wrap (a card grid) reorders in reading order: cards make room slot by slot and stay in the grid, and a card leaving it no longer takes a column away. Rows that also carry `v-animate` `layout` move once on a drop, not twice                                                                                                 |
  | Others                           | Field hover cost, a button's edge growing a pixel at the end of a press, DatePicker's first open playing its entrance on an empty panel, a BottomSheet's width growing from nothing the first time it opened, a springy Tabs indicator clipped and faded at the end of the row, DataTable rows clipped while a group of rows folded away, Accordion's sub-pixel jump, Pagination's current page, checkboxes at fractional pixel ratios, `useColorScheme` on the server, `useTabs` object items, `moveTreeNode`, `useFileDrop`, `v-draggable`, Calendar's disabled days, ColorPicker on Windows, the forced-colors highlight, a widened DatePicker panel's calendar, and PullToRefresh as a grid item |

  ## Other changes to check when upgrading
  - A Drawer with `side="top"` or `"bottom"` spans that edge and slides in from it, as left and right do; before, it was a card that rose a few pixels. A Dialog's `position="top"` / `"bottom"` is unchanged.
  - Closed Collapsible and Accordion content is `hidden="until-found"` instead of `visibility: hidden` and `inert`.
  - `toast.promise` updates its loading toast in place, so it keeps one id and Toaster's `success` and `error` states animate it, instead of replacing it with a new toast.
  - `force-mount` only keeps content mounted. Animate content kept this way with `motion` hooks.
  - `motion="false"` on Select, Combobox, CascadeSelect, DatePicker, TreeSelect and CommandPalette also opens and closes the panel at once.
  - CascadeSelect's menu is at least as wide as its field, up to 16rem, so on a long field the next level still opens close by. The levels opening beside it keep their own width.
  - InputNumber stepped from empty starts at 0, as a native number input, then keeps within `min` and `max`: with `min: 5` and `step: 5`, the first press gives 5, not 10.
  - `--ui-indicator-bg` is no longer set on `:root`. Read it as `var(--ui-indicator-bg, var(--ui-muted))`.
  - Timeline's hooks receive the step's `marker`, `connector` and `content`, replacing the removed `TimelineItemParts` type.
  - `messagesKey` carries what a `ConfigProvider` hands down, `{ messages, i18n }`, instead of the merged catalog, so each component ships only its own strings. `useUiMessages()` still returns the whole catalog.

  These components render different DOM, which your selectors or tests may rely on. Their props, slots and events are unchanged.

  | Component                         | Change                                                                                                                                       |
  | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
  | Button                            | Contents sit in `.ui-button-inner`, and `.ui-button::before` draws the box (style it for a dashed border)                                    |
  | Select, TreeSelect, CascadeSelect | The trigger is a frame. The `role` element is `.ui-select-control` (`.ui-cascade-select-control`) and takes your `id`, `aria-*` and `data-*` |
  | CascadeSelect                     | The trigger is `role="button"`, so tests query `getByRole('button')`                                                                         |
  | DatePicker                        | The input takes typing, Space types a space, and the icon is a "Choose date" button                                                          |
  | Sortable                          | The root is `div.ui-sortable`, around `ul.ui-sortable-list`                                                                                  |
  | Tooltip                           | The label is in `.ui-tooltip-content`; `data-traveling` and `data-morphing` replace `data-sizing-locked`                                     |
  | Stepper                           | A step you can't reach yet is a disabled button                                                                                              |
  | Pagination                        | The first, previous, next and last buttons use `aria-disabled`, so they stay focusable                                                       |
  | Progress                          | The ARIA attributes moved from the root to the track                                                                                         |
  | Card                              | The header and footer are `div`s, not page landmarks                                                                                         |
  | Tabs                              | A horizontal tab row scrolls inside its container                                                                                            |
  | Message                           | Stays still while `beforeClose` decides, and leaves once it allows                                                                           |

## 0.4.8

### Patch Changes

- [#93](https://github.com/Mini-Sylar/vael-ui/pull/93) [`b8c35ba`](https://github.com/Mini-Sylar/vael-ui/commit/b8c35baea256b3b1d2f4fffe05d72416a84dd27f) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  This release adds option groups, year jumps in the calendar, CascadeSelect search and toggle buttons, and smoother motion across the pickers.

  - **Calendar, DatePicker**: `show-year-buttons` adds « and » beside the month arrows to jump a year at a time. It's off by default.
  - **Select, Combobox**: put `{ label, items }` entries in `items` to group options under a label, like `<optgroup>`. Keyboard, search and screen readers follow the groups. Style them with `ui.group` and `ui.groupLabel`, or replace the label with the `#group-label` slot. `#item` also gets the option's `group`.
  - **CommandPalette**: a `#group-label` slot for each heading, and `group` on `#item`.
  - **CascadeSelect**: `filter` adds a search box that turns the levels into one list of matches, each with its path (`Africa / Ghana`). Also `filter-placeholder`, `v-model:query`, `ui.filter` and `path` on `#item`.
  - **Menu, CascadeSelect**: each level's panel has `data-level`, so `[data-level='2']` styles the second menu.
  - **Combobox**: set `revert-on-blur` to `false` to keep typed text when focus leaves, for search boxes.
  - **ButtonGroup, Button**: give a ButtonGroup a `v-model` and each Button a `value` to make toggle buttons, with `aria-pressed` set for you. Use `multiple` for several at once, or `:allow-empty="false"` to keep one on.
  - **Button**: `v-model:pressed` makes a single Button a toggle. `value` is also the native attribute, so it posts with a form.
  - **Toolbar**: toggles in the overflow menu show their state as check rows.
  - **Lists**: Select, Combobox, Tree, TreeSelect and CascadeSelect ease to their new height as you search, like CommandPalette.
  - **Ticks**: the tick on a row you pick draws itself in, like Checkbox's. Select and Combobox now use the same SVG tick as Menu and Tree.
  - **Messages**: `calendar.previousMonth`, `nextMonth`, `previousYear`, `nextYear`, `previousYears` and `nextYears` name the calendar's arrows. Add them if you translate vael-ui.

  `motion-css="false"` turns off all the new motion, and reduced motion keeps only fades.

  ## Behaviour changes
  - **Calendar, DatePicker**: with two months, a month you pick from the second month's header now shows second. It used to move to the first.

  ## Fixes
  - **Tree, TreeSelect**: opening or closing a folder no longer draws rows over each other. The motion starts at once, reverses mid-way on a second click, and skips animation for arrow keys and search.
  - **TreeSelect**: the panel grows and shrinks with the tree instead of jumping first.
  - **Tree, TreeSelect**: search and `motion-css="false"` swap folders at once in the Vapor build too.
  - **Select, Combobox, CascadeSelect**: a removed chip collapses in place, and chips removed together no longer overlap.
  - **Select, Combobox, TreeSelect, CascadeSelect**: the clear button leaves without a jump. CascadeSelect's clear button now animates at all.
  - **Select, Combobox, Tree, TreeSelect, CascadeSelect**: the selected row's tint is translucent, so it works on custom panel backgrounds.
  - **Select, Combobox, Menu, CascadeSelect**: option lists no longer scroll sideways.
  - **Menu, CascadeSelect**: `ui` styles every level, not only the first.
  - **CommandPalette**: arrow keys follow the on-screen order when a group's items are spread through `items`.
  - **Button**: a pressed toggle no longer looks the same as hover.
  - **All components**: sizes match on pages without a box-sizing reset. Before, an Input with a width came out 26px wider and options 20px too wide.
  - **Server rendering**: with the `vapor` condition, `import … from 'vael-ui'` loads the Vapor server build instead of failing.
  - **Calendar, DatePicker**: the calendar stays inside narrow panels, the month name no longer wraps mid-change, arrows point outward right to left, and long two-month labels end in an ellipsis.
  - **Package**: `npm fund` lists vael-ui's GitHub Sponsors page.

## 0.4.7

### Patch Changes

- [#90](https://github.com/Mini-Sylar/vael-ui/pull/90) [`d26ffcc`](https://github.com/Mini-Sylar/vael-ui/commit/d26ffcce265c2251a6338c3cc858cec5042bb6a9) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **openDialog:** the backdrop is exposed as `overlayEl`, on the returned handle and on `useDialogRef()`, like `<Dialog>`'s own `overlayEl`.
  - **openDialog, openPopover:** new `onOpenChange` option, the same as `@open-change` on `<Dialog>` and `<Popover>`.
  - **Stepper:** new `labelEls`, so a custom animation can change each label's color along with its step.
  - **New `vael-ui/layers.css`:** for Tailwind v4. Import it before Tailwind to set the layer order without loading CSS for every component, as `vael-ui/style.css` did.
  - **Button:** a ghost, outline or secondary button with `aria-pressed="true"` now looks pressed, so toggles in a Toolbar or ButtonGroup show when they're on. In a ButtonGroup the pressed button's border sits above its neighbours. No new prop.
  - **CascadeSelect:** new `multiple` prop. Pick several leaves across branches; the menu stays open on the same path. The field shows them like Select, with `display` (`chip`, `text` or `count`), `maxLabels` and removable chips, and `clearable` empties them all.
  - **Menu:** an item with `checked: true` or `false` becomes a checkbox row (`role="menuitemcheckbox"`) with a check mark, for toggles like "Show grid". Pair it with `keepOpen`.
  - **Accordion:** new `headingLevel` prop (default 3) sets the header level; an AccordionItem can override it.
  - **ConfigProvider:** new `locale` prop sets the language for dates, numbers and the week start of every component inside, without vue-i18n. It wins over `i18n`'s locale. Set it when you render on a server.
  - **New messages:** `pagination.pageSize` ("Rows per page"), `dataTable.loading` ("Loading…"), `slider.minimum` ("Minimum"), `slider.maximum` ("Maximum") and `cascadeSelect.selectedCount` ("{count} selected") and `commandPalette.label` ("Command palette"). If you translate vael-ui's messages, add these.

  ## Smaller and faster
  - **DataTable, Tree:** the drag-to-reorder code loads only when `reorderableColumns` or `reorderable` is on. A DataTable now ships about 16.8 KB gzipped instead of 22 KB, and tables and trees that don't reorder no longer listen to every pointer move on the page. A drag or keyboard grab that starts while the code is still loading is held and runs as soon as it arrives.
  - **Vapor:** the Vapor build uses the regular build's composables and CSS instead of its own copies. Each Vapor build is about half the size, and an app that mixes both builds loads each file once.
  - **Dependencies:** `@vueuse/core` 12 to 15 are all accepted, so an app already on VueUse 12, 13 or 14 doesn't get a second copy.
  - **DataTable:** sorting 1,000 rows takes about 26ms instead of 500ms: row animation turns off above 150 rows. Select-all on 3,000 rows takes 240ms instead of 3.4s, and resizing a column no longer re-renders every cell on each move. Virtualized tables no longer re-render while you scroll within the same rows.
  - **Tree:** selecting, checking or collapsing a node re-renders only the rows that changed. In a 2,000-row tree, selecting takes about 10ms instead of 280ms and collapsing a folder about 7ms instead of 700ms.
  - **Menu, CascadeSelect:** menus with more than 100 items render only the visible rows; 1,000 items open in about 18ms instead of 200ms. Submenus mount the first time they open.
  - **Fewer page-wide listeners:** Slider, Knob, Dial, Resizable, SwipeToReveal, DataTable and the drag engine listen to window pointer events only during a drag, and the drag engine no longer slows touch scrolling. Tabs no longer listens to every transition on the page.
  - **Vapor build:** Chip's stylesheet is shared with the classic build instead of shipped twice.
  - **Button:** the hidden loading spinner every Button keeps for its crossfade only turns while the button is loading. Before, each Button on the page ran an endless animation nobody could see.

  ## Fixes
  - **Vapor:** importing from `vael-ui/vapor` works without the `vapor` resolve condition. Before, `toast()`, `openDialog()`, `openPopover()` and `confirmAction()` showed nothing, and a custom control couldn't read `<Field>`'s context.
  - **Server rendering:** `toast()`, `openDialog()`, `openPopover()` and `confirmAction()` called while a page renders on a server no longer show up in other visitors' pages, and no longer pile up on the server. They run in the browser instead.
  - **Server rendering:** rendering Select, Combobox, CascadeSelect, SplitButton, Breadcrumb, PullToRefresh or Tour on a server no longer keeps each render in memory for good. This works around a Vue 3.6 issue.
  - **Server rendering:** a SpeedDial, Tour, Dialog, Popover or Tooltip that starts open no longer throws "document is not defined".
  - **Calendar, DatePicker:** weeks start on the right day for the locale again in Chrome, which dropped the API vael-ui read. US English showed Monday first; it shows Sunday first again.
  - **Calendar, DatePicker:** after server rendering, today's date is highlighted from the visitor's clock, not the server's.
  - **Vapor:** Toaster, FileUpload and Timeline find their own element again. Focus returns to the right place after you dismiss toasts or remove a file with the keyboard, a wide Timeline can be scrolled with the keyboard, and their exposed elements are no longer `null`.
  - **Vapor, v-scroll-mask:** the edge fade appears and goes away when the content inside grows or shrinks, as it did in classic components. Classic components also catch changes made inside a child component now.
  - **DataTable:** `#cell` and `#header` slots written in a Vapor component render in apps that use `vaporInteropPlugin`, instead of "[object Text]".
  - **DataTable:** a `<Column>` removed after the columns were reordered leaves the table.
  - **Vapor:** the event that closes a Dialog, Menu, Popover, Tooltip, Select, Combobox, DatePicker, TreeSelect or Message (Escape, an option click, the close button) reaches your own `@keydown` or `@click` on it, as in classic components. Drawer, BottomSheet, ContextMenu, Tour and CommandPalette get this through them. This works around a Vue 3.6 issue.
  - **Slots added or removed later:** Button's leading and trailing spacing, a Column's `#cell` and `#header`, Field's `#prepend` and `#append`, OtpInput's `#cell`, PasswordInput's `#hint`, Timeline's `#opposite`, DataTable's `#expansion` and a Menu's default slot update right away. Before, classic components kept the first answer until they re-rendered for another reason.
  - **Collapsible:** a trigger slot that swaps in a different element gets `aria-expanded` and `aria-controls` too.
  - **Select, Combobox, CascadeSelect:** the "+N" overflow chip keeps its muted color whatever order the stylesheets load in.
  - **Timeline, Stepper, Pagination:** a `style` in a `ui` part (for example `:ui="{ opposite: { style: 'display: none' } }"`) now applies to that part. Only `root` used to take it; the others kept only the class.
  - **Nuxt:** the dev server no longer reloads the page on the first visit.
  - **ConfigProvider:** a `theme` no longer breaks server rendering. Its `<style>` used to replace the page's viewport `<meta>` or stylesheet `<link>` while the page hydrated, in Nuxt too.
  - **confirmAction:** while an async `onConfirm` runs, Escape, outside clicks and Cancel no longer close it. Before, it reported a cancel while the action still ran.
  - **Dialog, Drawer, Popover, Tooltip:** they now animate in when they're already open on their first render, such as `:open="true"` or inside a `v-if`. This also fixes dialogs opened with `openDialog()` and `confirmAction()`, where only the exit animated.
  - **Select, Combobox, DatePicker, TreeSelect, Menu, SpeedDial:** they animate in when they're already open on their first render too.
  - **Toaster:** a toast sent before its Toaster mounts, such as one fired while the app starts, now animates in.
  - **Toaster:** a toast that arrives while you hover the stack, or while the tab is hidden, waits like the others instead of timing out.
  - **Select, Combobox, DatePicker, TreeSelect:** `id`, `aria-*` and `data-*` go on the field you focus, not the popup, so an `aria-label` names the control.
  - **Tooltip, v-tooltip:** they add their id to the trigger's `aria-describedby` instead of replacing it, so a field's error text is still read out after a hover.
  - **v-tooltip:** new text, such as "Copy" changing to "Copied!", shows while the tooltip is open.
  - **Tooltip, v-tooltip:** inside a Dialog, Escape closes the tooltip first and the Dialog on the next press.
  - **Popover, Menu, Select, Tooltip:** changing `side`, `align` or an offset while open moves the panel.
  - **Dialog:** closing a nested dialog that uses `closeOnHistoryBack` no longer closes the one behind it.
  - **Dialog, Popover:** Escape that ends an IME composition, for example while typing Japanese, no longer closes them.
  - **openDialog, openPopover:** closing one in the same tick you opened it no longer leaves it on screen with its `result` never settling.
  - **Tour:** Skip and Done now run `beforeClose`, so your custom exit plays however the tour closes.
  - **Tour:** arrow keys typed in a highlighted input move the caret instead of the tour, and Escape closes a Dialog you opened during a tour before it skips the tour.
  - **Collapsible, Accordion:** they animate to the end when `--ui-duration-enter` is longer than 240ms, instead of snapping open.
  - **Sortable, Tree, DataTable, v-draggable, SwipeToReveal:** releasing a drag or swipe away from where it started no longer swallows your next click or Enter.
  - **DataTable, Tree:** removing one in the middle of a drag no longer leaves the drag preview on the page.
  - **Stepper:** step labels fade to their new color with the circle, instead of switching instantly.
  - **openDialog, openPopover, confirmAction:** one opened from a component that unmounts before it closes, such as during a route change, now closes and settles normally. Before, it stayed in the queue for good.
  - **Toaster:** a toast queue for a `name` no Toaster uses anymore is freed once it's empty.
  - **Toaster, Message:** dismissing one by keyboard moves focus to the next toast or the next control, instead of the page body.
  - **Pagination:** the page-size select has an accessible name.
  - **DataTable:** `loading` marks the table busy and is announced to screen readers.
  - **Tree:** typing a letter moves to the next row that starts with it.
  - **Dark mode colors:** success badges use dark text, info badges a deeper blue, and info text in Tag, Message and toasts is a touch lighter, so all of them meet WCAG AA contrast. Light mode is unchanged.
  - **Touch targets:** Rating, the Chip remove button, the Select and Combobox clear buttons, the Combobox chevron, the PasswordInput toggle, InputNumber steppers and Tree's chevron and checkbox are easier to hit, with the same look.
  - **Stepper, Timeline, Toaster, Sortable:** list markup is valid for screen readers.
  - **Rating:** a Field's label points at it.
  - **Slider, Knob, Dial, OtpInput:** an `aria-label` or `aria-labelledby` you pass names the control you focus, not its wrapper. A range Slider names its thumbs "Minimum" and "Maximum" after your label.
  - **Combobox:** with `multiple` and no `maxLabels`, the chips wrap onto new lines inside the field instead of running past its edge.
  - **Select:** pressing Enter or Space on a chip's remove button removes the chip instead of opening the list.
  - **Switch, Checkbox, Radio:** an `id` or `aria-*` you pass now goes to the input, so `<label for>` and `aria-label` name the control. Class, style and `data-*` stay on the wrapper.
  - **MenuList:** rows are plain links and buttons instead of `role="menuitem"`, since a navigation list isn't a menu. Arrow keys still move between them.
  - **CascadeSelect:** the field, not a chip's remove button, carries the open state for screen readers.
  - **DataTable:** the select and expand column headers have names, and with `scrollHeight` the header and body read as one table.
  - **ScrollArea, PullToRefresh, Stepper, Timeline, DataTable:** a scrolling area with nothing focusable inside can be reached with Tab and scrolled with the keyboard.
  - **FileUpload:** the file input has a name. **CommandPalette:** the dialog has a name. **Toaster:** an `aria-label` names its region, so two Toasters stay distinct.
  - **Calendar:** content from the `#day` slot, such as a price, is read out with the date.
  - **Dock:** a badge is read as "Mail, 3".
  - **Chip, Select, Combobox, CascadeSelect, ButtonGroup:** remove and clear buttons and small group segments are at least 24px to click, with the same look.

## 0.4.6

### Patch Changes

- [#88](https://github.com/Mini-Sylar/vael-ui/pull/88) [`2bb13bf`](https://github.com/Mini-Sylar/vael-ui/commit/2bb13bfe9f5ffbc6c48cbb677d3cb621f064adbe) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **ConfigProvider:** new `size` prop sets the default size for every button, field and table inside, e.g. `size="sm"` for a dense app. A component's own `size` still wins.
  - **ConfigProvider:** new `motionCss` prop. `:motion-css="false"` turns off every built-in animation inside, including dialogs, popovers and menus, which is handy for screenshot and end-to-end tests. Panels still open and close, and toasts still leave, just instantly.
  - **ConfigProvider:** dates and numbers follow your `i18n` locale. Calendar, DatePicker and InputNumber switch format along with your app's language.
  - **ConfigProvider:** `theme.fontSize` sets the text size for the components inside it.
  - **Typography:** all component text, form fields included, now follows your `html` font size.
  - **New `preventFocusZoom()`:** call it once in `main.ts` so iPhones don't zoom into fields when your text is under 16px. Pinch-to-zoom keeps working.
  - **Toaster:** new `name` prop and `toaster` toast option send a toast to one Toaster, e.g. `<Toaster name="editor" />` with `toast('Copied', { toaster: 'editor' })`. Each Toaster keeps its own stack, `maxVisible` and timers.
  - **Dialog, Drawer, BottomSheet:** the backdrop is exposed as `overlayEl`. With `forceMount`, set its opacity yourself to fade it along with your own animation.
  - **BottomSheet:** new `container` and `teleportTo` props, like Drawer's. A contained sheet fills that element, and its snap points follow its height.
  - **BottomSheet:** new `releaseVelocity`, the speed of the flick that closed the sheet, so a custom exit in `beforeClose` can carry it on.
  - **Stepper:** new `circleEls` and `connectorEls`, and the connector fill follows `--ui-stepper-fill`, to animate the steps yourself.
  - **SpeedDial:** new `iconEl` for the trigger icon.
  - **Tour:** new `motionCss` prop turns off the spotlight's glide, and new `spotlightEl` and `positionerEl` let you animate it yourself.

  ## Behavior change
  - **Form fields on touch screens** no longer jump to 16px, so they match the rest of your text. If your text is under 16px, call `preventFocusZoom()`, or set `--ui-touch-font-size: 16px` for the old behavior.
  - **Vapor:** `vael-ui/vapor` is now built against Vue `3.6.0-rc.12`. Pin that exact version.

  ## Fixes
  - **i18n:** passing your vue-i18n instance no longer fills the console with "Not found 'uiKit…'" warnings. If you've translated some uiKit keys but not all, you get one warning per language in development, listing the missing ones.
  - **Switch, Stepper, SpeedDial:** `:motion-css="false"` now turns off every built-in transition, like the Switch track's color, Stepper's line fill and SpeedDial's icon turn.
  - **SpeedDial:** follows a ConfigProvider's `motionCss`.
  - **BottomSheet:** when `beforeClose` slides the sheet away itself, it now closes as soon as you call `done()`, instead of staying in the way for half a second.
  - **Stepper:** the check mark stays centered while it swaps in, instead of sitting in the corner and then snapping to the middle.
  - **Stepper:** in a vertical Stepper, the line now starts right under the circle, even when the step has a description.
  - **Stepper:** a horizontal Stepper no longer clips a circle that grows, such as a pop animation.
  - **Toaster:** hovering a stack of toasts that arrived together no longer shows the top one far away before it settles.
  - **DataTable:** with `scrollHeight` and columns wider than the table, rows reach the last column, the header stays lined up while you scroll sideways, and frozen columns stay put.
  - **DataTable:** with `scrollHeight`, a column without a `width` keeps at least 8rem instead of shrinking to nothing.
  - **DataTable:** with `scrollHeight`, the scrollbars no longer fade out with the edges, and the strip above the vertical scrollbar matches the header.
  - **DataTable:** a column's `width` now includes its padding even without a `box-sizing: border-box` reset, so `width="8rem"` is 8rem.
  - **ScrollArea:** with `orientation="both"`, the edges fade on both axes at once.
  - **Drawer:** `flush` and `maximizable` now work.
  - **InputNumber:** changing `locale`, `currency` or `mode` updates the shown number straight away.

## 0.4.5

### Patch Changes

- [#86](https://github.com/Mini-Sylar/vael-ui/pull/86) [`5692d33`](https://github.com/Mini-Sylar/vael-ui/commit/5692d3396481a38875c379c5886f663aa3928adf) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **Vapor:** `vael-ui/vapor` now works with server rendering (Nuxt, Vite SSR, static sites). Same import, nothing to configure.
  - **Nuxt:** `vaelUi: { variant: 'vapor' }` switches your app to the Vapor build (Nuxt 4.6+).
  - **Slider:** new `#thumb` and `#track` slots, for things like a value bubble or tick marks.
  - **OtpInput:** `groups` splits the cells with a separator, e.g. `:groups="3"` for `123-456`.
  - **DataTable:** edges fade while there's more to scroll to. Turn it off with `:scroll-fade="false"`.
  - **Timeline:** `@item-enter` and `@item-leave` now hand you the step's marker, line and content elements to animate.
  - **DatePicker:** new `#day` slot, the same as Calendar's.
  - **Calendar, DatePicker:** `:months="2"` shows months side by side, so a range across two months stays in view. On a phone they stack.
  - **Calendar, DatePicker:** switching between days, months and years now zooms in and out.
  - **DatePicker:** `:close-on-select="false"` keeps the panel open after picking, for an Apply button or trying a few dates.
  - **Calendar, DatePicker:** new `#label` slot for the month and year heading, e.g. to add an icon, a tooltip or a price.
  - **Calendar, DatePicker:** the month name now slides with the days when you change month, and a day gives a small press when clicked.
  - **CommandPalette:** the results list now grows and shrinks smoothly to fit as you type. Use `@item-enter` and `@item-leave` to animate rows yourself.
  - **Accordion:** `@change` now gives you the type you bound with `v-model:value` (for example `'shipping' | 'returns'`) instead of a plain `string`.
  - **Radio, Pagination, PullToRefresh:** new `motionCss` prop. Set it to `false` to turn off the built-in transition and animate the exposed elements yourself (Radio `controlEl`/`dotEl`, Pagination `indicatorEl`/`labelsEl`/`listEl`, PullToRefresh `zoneEl`).
  - **Dock:** new `itemEls()` returns the item buttons, to animate yourself with `:magnify="false"`.
  - **Tokens:** new `--ui-touch-font-size` sets the smallest text size on touch screens (default `16px`).

  ## Fixes
  - **Button, Card, Menu, MenuList, Stepper, BreadcrumbItem:** no longer break when you register components globally under their own names.
  - **Form controls:** iOS no longer zooms the page when you tap into a field.
  - **Tour:** no longer errors during server rendering.
  - **DatePicker, SelectButton, Tabs:** the selection indicator no longer slides in from the first option when it first appears.
  - **Pagination:** the active page number changes color together with the sliding indicator.
  - **Switch:** the thumb sits evenly in both positions, and the off track is now a solid fill.
  - **InputNumber:** easier-to-tap steppers on touch screens.
  - **Calendar, DatePicker:** clicking between two days always selects one; there's no dead space between rows.

## 0.4.4

### Patch Changes

- [#82](https://github.com/Mini-Sylar/vael-ui/pull/82) [`a7d79e6`](https://github.com/Mini-Sylar/vael-ui/commit/a7d79e616ee04e484bf647a726bc3c3b209d3c4c) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **Toaster:** New `expand` prop keeps the stack open as a list, so an error that arrives between two successes stays readable. Timers keep running, and hover or focus still pauses them.
  - **Toaster:** New `pinned` toast option shows a toast in its own section beside the stack, where newer toasts can't cover it: `toast.warning('Verify your email', { pinned: true })`. Pinned toasts don't count toward `maxVisible`, and the rest of the stack still collapses.

  - **Toaster:** New `id` toast option. Showing a toast with an id that's already on screen updates that toast and restarts its timer instead of adding a second one, and `toast.dismiss('verify-email')` closes it by id. `toast.promise` with an `id` updates one toast from loading to its result.

  ## Behavior change
  - **Toaster:** `ToastEntry.id` is now `number | string` (exported as `ToastId`), since it holds your own `id` when you pass one. `toast()` still returns a `number` when you don't. If your custom card slot treats `entry.id` as a number, widen that type.

  ## Fixes
  - **Toaster:** Toasts queued past `maxVisible` no longer time out before they show: their timers start once the toast is on screen.
  - **Toaster:** Switching back to the tab no longer resumes the timers while the pointer is still over the stack.

## 0.4.3

### Patch Changes

- [#78](https://github.com/Mini-Sylar/vael-ui/pull/78) [`6d8f5b5`](https://github.com/Mini-Sylar/vael-ui/commit/6d8f5b5269ef47bb76d72571c33e9e69815a1ef7) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **Field:** `labelPlacement` takes `start` and `end` for labels beside the control. `label-width` lines up a column of fields and `label-align` aligns the text.
  - **Field:** `attached` joins a side label to the control as one bordered box.
  - **Field:** new `#prepend` and `#append` slots join cells to any control (Input, Select, Combobox, Textarea and the rest). A cell can hold several things: text and icons flow together, and each control (a Select, a Button) gets its own segment, so `$` plus a currency Select reads `[ $ | USD ]`. Clicking a text cell focuses the control.
  - **Field:** controls in a cell get their own id and follow the Field's `disabled`, and focusing one highlights the whole row.
  - **Field:** controls with no bordered frame (Switch, Slider, RadioGroup and the like) still work: cells render as plain inline text and an attached label falls back to a plain side label.
  - **Field:** joined cells follow the control's size, and theme through `--ui-field-cell-bg`, `--ui-field-cell-color` and the new `group`, `prepend` and `append` `ui` parts.

  ## Fixes
  - **Dialog:** with a footer, the end of the body is no longer cut off. Focus rings, hover-grown controls (like a Slider thumb) and shadows at the bottom of the body were clipped because the scrolling body had no bottom padding. The body now keeps a little padding and the footer gives up the same amount, so the visible spacing is unchanged.
  - **Field:** an icon in `#label` stays on the same line as the text, even when a CSS reset (like Tailwind's) makes SVGs `display: block`.

## 0.4.2

### Patch Changes

- [#75](https://github.com/Mini-Sylar/vael-ui/pull/75) [`ad3a2f9`](https://github.com/Mini-Sylar/vael-ui/commit/ad3a2f94f1a5d6d9f3f151721bf709f5158dd483) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Popover / Menu / Select and other anchored panels:** a panel that mounts with `open` already `true` (for example one rendered lazily next to its trigger) now positions itself. It used to stay hidden at the top-left corner because nothing changed after mount to start positioning.

## 0.4.1

### Patch Changes

- [#73](https://github.com/Mini-Sylar/vael-ui/pull/73) [`31bb50b`](https://github.com/Mini-Sylar/vael-ui/commit/31bb50bec4e76a6bec80c2e26a50b42665e4a960) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Menu / Popover:** a trigger that was hidden when the menu mounted (for example inside a closed BottomSheet) no longer makes the open panel jitter. The panel anchored to the Button's hidden loading spinner instead of the Button, and repositioned on every frame as the spinner rotated. It now anchors to the trigger itself and stays put.

## 0.4.0

### Minor Changes

- [#69](https://github.com/Mini-Sylar/vael-ui/pull/69) [`09d983e`](https://github.com/Mini-Sylar/vael-ui/commit/09d983e41d14e207ad117715cc956d284cc263af) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Behaviour changes

  Worth a look before upgrading from 0.3.x:

  - **Select / Combobox / TreeSelect:** `maxPanelHeight` now defaults to 320, so long lists scroll inside a shorter panel. Pass `Infinity` for the old full-height panel.
  - **DatePicker:** opens on click, ArrowDown, Enter or Space, no longer on focus.
  - **Menu / SplitButton / Popover / Tour / TreeSelect / CascadeSelect / DatePicker / Select:** closing now returns focus to what opened it. Tab from an open Menu or Popover closes it and moves on from the trigger.
  - **PasswordInput:** attributes you pass are no longer dropped. `class` and `style` go on the wrapper; everything else (`id`, `name`, `data-*`, `aria-*`) goes on the input.
  - **Collapsible / Accordion:** with `motionCss: false`, no inline `block-size` or `visibility` is written, so your own animation owns the panel's height. Closed panels are now `inert`.
  - **ConfigProvider:** always renders its `display: contents` wrapper, whether or not a theme is set.

  ## Types and editor support
  - **All components:** every prop, `v-model`, event, slot and exposed member now has a short description, shown in your editor's hover.
  - **All components:** props and models with a default now carry an `@default` tag, so the hover shows the default value.
  - **Accordion / ButtonGroup / ConfigProvider / Kbd / RadioGroup / Skeleton / Toolbar / TooltipHost:** slots are now typed, so `#default` and friends autocomplete and type-check.

  ## New
  - **Dock:** `grow` makes magnified items change real size, so the dock grows with them. The default is still the transform-based magnification. Items now shrink to fit a narrow container instead of overflowing it.
  - **DataTable:** `selectionMode="row"` works from the keyboard. Rows are one Tab stop; Arrow keys, Home and End move between them, Space or Enter toggles, and Shift+Arrow extends a multiple selection. Rows get `aria-selected`, and the expand button gets `aria-expanded` and `aria-controls`.
  - **Stepper:** new `#indicator` slot for custom content inside each step's circle.
  - **Tabs:** `idBase` wires tabs to your panels with `aria-controls`. The slot and exposed `panelProps(value)` give each panel its `id`, `role="tabpanel"` and `aria-labelledby`.
  - **Menu:** `openPath` opens the submenus along a path and focuses its last item. CascadeSelect uses it to reopen on the selected value.
  - **Tokens:** `--ui-danger-solid` (and `-hover`) for solid danger fills such as buttons and badges, and `--ui-ease-pop` for a slight overshoot on things arriving.

  ## Fixes
  - **ContextMenu:** opens at the pointer inside a transformed or filtered ancestor (a leftover `transform` from a page-transition animation counts). It used to open offset by that ancestor's position, sometimes off the edge of the screen.
  - **Rating / Slider / Knob / Dial:** clicking no longer shows the keyboard focus ring. It still shows for keyboard focus, and once you use the arrow keys after a click.
  - **FileUpload:** the first file you add now fades in like the rest, and a removed file now collapses smoothly while it fades, instead of fading first and then snapping the rows below into place. With `motionCss: false`, `@item-enter` and `@item-leave` now also fire for the first and last file.
  - **Knob / Dial:** the value arc now draws as one stroke up to the pointer. It was split into pieces that didn't match the value.
  - **OtpInput:** pasting a formatted code like `123-456` keeps every digit. Clicking a filled cell selects it, so typing replaces that digit and Backspace clears it.
  - **InputNumber:** Enter now clamps to `min`/`max`, like leaving the field does.
  - **FileUpload:** the hidden file input is no longer its own invisible Tab stop. Removing a row with the keyboard moves focus to the next row instead of losing it. A custom `#item` slot now fills the row's width.
  - **Menu / SplitButton / Popover / Tour / TreeSelect / CascadeSelect / DatePicker / Select:** closing with Escape, picking an item or finishing a tour now returns focus to what opened it, instead of dropping it on the page. Submenus return focus to their parent item.
  - **Menu / Popover:** Tab from the trigger moves into an open popover's content. Tab past either end closes it and carries on from the trigger, instead of losing focus at the end of the page. Popover's trigger now gets `aria-expanded` and `aria-controls`.
  - **Stacked overlays:** one Escape now closes only the top layer. A Drawer opened from a Menu no longer takes the Menu with it.
  - **Dialog / Drawer / BottomSheet:** the close and maximize buttons show the library's focus ring instead of the browser default.
  - **Popover:** no longer runs off the edge of narrow screens.
  - **DatePicker:** opens on click, ArrowDown, Enter or Space, no longer on focus, so tabbing through a form doesn't pop it open.
  - **Calendar:** the year grid always includes the current year, and focus stays on the header when you drill up to it.
  - **Combobox:** clicking the input reopens the list after a pick or Escape.
  - **Select / TreeSelect / CascadeSelect:** inside a Field, the trigger is now named by the Field's label.
  - **Collapsible / Accordion:** with `motionCss: false`, no inline height or visibility is written, so your own close animation plays instead of snapping shut. Closed panels are also `inert`, so their content can't be tabbed to.
  - **TreeSelect:** child rows are indented again.
  - **SelectButton:** the keyboard focus ring is no longer clipped.
  - **Sortable:** drag handles show a focus ring.
  - **Breadcrumb:** separators no longer shrink away when space is tight.
  - **Timeline:** tags and buttons inside an item keep their own width.
  - **SwipeToReveal:** tabbing to a hidden action now reveals its edge, so the focused button is visible. Tabbing out of the row closes it again.
  - **PasswordInput:** `class`, `style` and other attributes were dropped. `class` and `style` now go on the wrapper, and everything else (`id`, `name`, `data-*`, `aria-*`) goes on the input.
  - **Toaster / Tour / TooltipHost:** attributes were dropped. They now go on the toast region, the tour panel and the tooltip panel.
  - **Select / Combobox:** `ui.empty` now styles the "No results" row. It had no effect before.
  - **ConfigProvider:** setting a theme for the first time, or clearing it, no longer remounts everything inside. Focus and component state survive a theme switch.
  - **Badge:** a changed count now slides in from the direction it moved, with a light blur and overshoot, instead of the whole badge twitching.
  - **Tooltip / TooltipHost:** moving quickly between triggers no longer clips the tooltip. It sizes to each new label at once, and only shrinking animates.
  - **Popover / Menu / Select / Combobox / Tooltip:** open and close scales are tuned. Panels open from 0.97, close to 0.99 so closing gets out of the way, and tooltips open from 0.98.
  - **Calendar:** the month slide travels less and uses the library's ease-out.
  - **AvatarGroup:** the hover lift settles back with a soft spring instead of snapping.
  - **Button / Badge (dark):** danger fills are darker, so white text on them is readable. Enabled danger buttons reach 4.5:1.
  - **Chip:** Delete and Backspace remove a focused removable chip. Focus moves to the next chip, or the previous one, instead of dropping to the page. The × focus ring fits inside the chip.
  - **Rating:** `aria-valuenow` always reports the committed value, not the hover preview. Arrow keys show their change at once even with the pointer resting on the stars. Empty stars are more visible in dark mode.
  - **Field:** the required asterisk is no longer part of the label's text.
  - **Slider:** the unfilled track is visible in dark mode.
  - **Message:** the status icon is centred on the title line.
  - **SpeedDial:** arrow keys follow `direction`. After a hover-open, the first click on the trigger no longer closes it.
  - **Toaster:** the collapsed stack always peeks out behind the front toast, whatever the toasts' heights. Keyboard focus inside the stack expands it.
  - **Select / Combobox / TreeSelect:** `maxPanelHeight` now defaults to 320, so a long list no longer fills the screen (`Infinity` restores the old behaviour). The `#footer` slot uses the panel's type size.
  - **CascadeSelect:** reopening shows the selected path, expanded and focused.
  - **Calendar / DatePicker:** Prev and Next are disabled when the next page is entirely outside `min`/`max`. Switching between day, month and year views no longer changes the calendar's size.
  - **DatePicker:** the time field moves to minutes once the hour is complete, so typing `1830` gives 18:30. Enter in a time field commits and closes.
  - **Menu:** ArrowDown or ArrowUp on the trigger opens the menu on the first or last item.
  - **Dialog:** clicking the backdrop of a dialog that can't be dismissed keeps focus inside it.
  - **Pagination:** the list holds only `<li>` elements.
  - **Stepper:** in linear mode you can click back to any step you've reached. Disabled steps are dimmed and use `aria-disabled`.
  - **Accordion:** ArrowUp/ArrowDown, Home and End move between triggers. The trigger text lines up with the panel text. With `motionCss: false`, the panel no longer fights your own height tween.
  - **ScrollArea:** `autoHide` now hides the scrollbar in Chrome and Firefox too.
  - **Rating:** no longer stretches to full width inside a Field, so its focus ring hugs the stars.

  ## Dependencies
  - Bumped `vue` (and all `@vue/*` packages) to `3.6.0-rc.10` across the workspace. The Vapor build is compiled against it, so pin `vue@3.6.0-rc.10` when you use `vael-ui/vapor`.
  - **Combobox (Vapor interop):** with `vue@3.6.0-rc.10`, the input no longer goes blank after a pick when Combobox sits inside a regular Vue component under `vaporInteropPlugin` (upstream fix, [vuejs/core#15670](https://github.com/vuejs/core/issues/15670)).

## 0.3.11

### Patch Changes

- [#65](https://github.com/Mini-Sylar/vael-ui/pull/65) [`0ef09cf`](https://github.com/Mini-Sylar/vael-ui/commit/0ef09cfcaafcc917b0f468b7ec08fffe9c34a9a5) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Features

  - **Combobox:** `allowCustom` now shows a `Create "…"` row whenever the typed text isn't an existing label, including when it partially matches one. Customize it with the new `#create` slot, or turn it off with `:create-option="false"`.
  - **Combobox:** `@create` now receives `{ reason, cancel }`. Call `cancel()` to reject a value.
  - **Combobox:** `#item` slot now receives `query` for highlighting matches.
  - **Combobox:** new `tab-behavior` prop: `'select'` picks the highlighted option on Tab, `'create'` commits the typed text. Unset, Tab just moves focus.

  ## Fixes
  - **Combobox:** a custom value no longer disappears from the input after it's committed.
  - **Combobox:** text that exactly matches an option now highlights that option first.
  - **Combobox:** a disabled first result no longer blocks Enter.
  - **Combobox:** Escape now discards uncommitted typing.
  - **Combobox:** tabbing away now closes the panel.
  - **Select / Combobox:** Tab no longer moves focus into a long, scrollable option list.

  ## Behavior change
  - **Combobox:** clicking away with `allowCustom` no longer commits the typed text. Set `commit-on-blur` to keep the old behavior.

## 0.3.10

### Patch Changes

- [#60](https://github.com/Mini-Sylar/vael-ui/pull/60) [`0108fd7`](https://github.com/Mini-Sylar/vael-ui/commit/0108fd70286cae4efe1c05429d1a20140cf629b3) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - - Combobox now filters the list as you type in the Vapor build.
  - Input and Textarea no longer lose your `@input`, `@change`, `@focus` and `@blur` handlers while typing in the Vapor build.
  - CascadeSelect no longer loses your `@click`, `@keydown`, `@focus` and `@blur` handlers on its trigger in the Vapor build.
  - Rating no longer loses your pointer and keyboard handlers while you hover or change it in the Vapor build.
  - The Tabs indicator now lines up with the active tab when Tabs opens inside an animating Dialog, Drawer or Popover.
  - FileUpload no longer opens the camera on mobile unless you set `capture`.
  - `v-scroll-mask` now fades both edges as you scroll in browsers without scroll-driven animations.
  - Sortable now scrolls the list, its scrollable parents or the page when you drag near an edge (turn it off with `autoScroll: false`).
  - Sortable drop targets now stay accurate if the list scrolls during a drag.

## 0.3.9

### Patch Changes

- [#58](https://github.com/Mini-Sylar/vael-ui/pull/58) [`1d3884f`](https://github.com/Mini-Sylar/vael-ui/commit/1d3884fadeca92788ef3e3f15f2928e932f03676) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Popover / Menu / Select / Combobox / TreeSelect / DatePicker:** correct stacking order when opened from within another overlay, based on open order instead of family.
  - **Tour:** panel no longer becomes unclickable when a step opens another overlay to reveal its target.
  - **Tag:** no longer stretches to fill a flex row.
  - **Tabs:** sliding indicator no longer lands in the wrong spot when mounted inside an animating Dialog/Drawer/Popover.
  - **Menu / CascadeSelect (vapor build):** fixed a custom `#item` slot rendering as `[object Object]` in a nested submenu under `vaporInteropPlugin`.

## 0.3.8

### Patch Changes

- [#56](https://github.com/Mini-Sylar/vael-ui/pull/56) [`92df0e6`](https://github.com/Mini-Sylar/vael-ui/commit/92df0e6d1aa92e5c206723ada46649fe73c87513) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Menu / Popover:** no longer anchor to the viewport corner when the trigger wrapper hasn't been laid out yet.
  - **BottomSheet:** closing then quickly reopening no longer leaves the sheet in a stale state.
  - **Avatar:** fallback color and initials no longer show through transparent images.
  - **Select / CascadeSelect:** placeholder no longer overlaps the floating label.
  - **Dialog / Drawer / BottomSheet:** stacked dialogs now layer by open order, not template order.
  - **useVirtualizer:** `measureRow(index)` now returns a stable ref callback, so rows aren't re-measured on every render. DataTable's virtualized body uses it too.
  - **Calendar:** new `#day` scoped slot (`{ date, isCurrentMonth, isToday, isSelected, isDisabled }`) for custom day content such as badges.
  - **Tree:** collapse now shrinks with the fade instead of snapping shut, and uses the shorter exit duration. New `forceMount` prop lets a consumer drive the collapse animation themselves instead.
  - **Field:** the floating label now also reacts to browser autofill, not just typed input.

  ## Known issues
  - **CascadeSelect (Vapor):** nested submenu rows render as `[object Object]`. The VDOM build is not affected.

## 0.3.7

### Patch Changes

- [#54](https://github.com/Mini-Sylar/vael-ui/pull/54) [`8f95cb1`](https://github.com/Mini-Sylar/vael-ui/commit/8f95cb11a9eecca5b82be09f2646720e0ef50a08) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **Button / Toolbar / Tag / Badge:** reverted `text-box-trim`'s under-edge back to `cap alphabetic` — 0.3.6's `cap text` traded away optical centering (labels sit visibly high without it) to avoid descender clipping in truncated labels, which is the rarer case and already has a documented per-instance override (`:ui="{ label: { style: 'text-box: initial' } }"`).
  - **ScrollArea:** its scroll viewport now sets `overscroll-behavior: contain`, so scrolling inside a `ScrollArea` nested in another scrollable ancestor can no longer chain out to that ancestor once it hits either end — fixes upward scroll inside a nested `ScrollArea` instead scrolling the outer page.
  - **PullToRefresh:** `usePullToRefresh` no longer arms a pull the instant `scrollTop` reads `0` — it now also checks that the scroll box has actually settled (via `useScroll`'s `isScrolling`), not mid a native momentum/rubber-band bounce-back through `0` on the way back from an overshoot. A touchstart landing in that window used to arm a pull-to-refresh gesture even though the user was still scrolling, not at rest at the top.
  - **Popover:** new opt-in `openOnTriggerClick` prop gives `Popover` the same fully-managed `#trigger` contract `Menu` already has — click-to-toggle and auto-resolved trigger positioning, no manual `setTriggerEl`/`open` wiring needed. Default stays `false`, so existing manually-driven usage is unaffected.

  ## Also fixed
  - `ScrollArea`, `Menu`, `Popover`: replaced hand-rolled `ResizeObserver`/`MutationObserver` wiring with VueUse's `useResizeObserver`/`useMutationObserver` (already a dependency) — same behavior, less bespoke lifecycle code to maintain. `ScrollArea` also now derives its `atTop`/`atBottom`/`atStart`/`atEnd`/`scrollTop`/`scrollLeft` state from `useScroll` instead of a manual `@scroll` handler, and newly exposes `isScrolling` and `directions`.
  - `useVirtualizer`: its scroll listener now tracks `containerEl` reactively via `useEventListener` instead of a plain `addEventListener` bound once at mount — a container ref swapped after mount used to leave the old element's listener attached while `onScopeDispose` tried (and failed) to remove it from the new one. Dormant with today's built-in callers (Select/Combobox/DataTable panels all bind a static container), but a real hazard for any external consumer of this exported composable with a swappable container ref.
  - `Textarea`: `autoGrow`'s fallback resize handling (the JS path used only where CSS `field-sizing: content` isn't supported) is now wired via `useEventListener`/`useResizeObserver` reacting to the live `autoGrow` prop, instead of being set up once from a snapshot read at mount — `autoGrow` flipping `false → true` after mount now actually takes effect.

## 0.3.6

### Patch Changes

- [#51](https://github.com/Mini-Sylar/vael-ui/pull/51) [`1daec4d`](https://github.com/Mini-Sylar/vael-ui/commit/1daec4dbdaee0f3bb1270d554fc5ac39b0cb91c5) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **BottomSheet:** closing no longer skips the slide-out animation when you pass your own `beforeClose` (e.g. a "discard changes?" confirm).
  - **BottomSheet:** panel height now tracks the live viewport instead of a stale snapshot — fixes a gap opening up on mobile when the browser's address bar hides/shows mid-interaction.
  - **BottomSheet:** added a `modal` prop (default `true`) and `ui.overlay`, so you can disable the scrim for an always-open, non-dismissible panel.
  - **Dialog / Drawer / BottomSheet:** added an opt-in `closeOnHistoryBack` prop (default `false`) — the mobile hardware/gesture back action closes the panel instead of navigating the page away. Safe with nested dialogs and won't interfere with your app's own router history.
  - **Combobox:** the input text now syncs correctly when `modelValue` is set from outside (e.g. loading a saved record) — it used to render blank until the user touched the field. Also fixed: opening with a preselected value no longer filters the list down to a single row.
  - **SwipeToReveal:** a drag right after mount could be forced closed regardless of distance, on fast interactions or slower devices. Fixed.
  - **Tooltip:** added long-press as a real touch trigger (500ms, matching Android/iOS convention). Tapping a button no longer accidentally opens its tooltip on touch, and a tooltip now closes properly instead of jumping to the top-left corner if its trigger is removed from the page (e.g. on a route change).
  - **Menu:** fixed a rare first-open mispositioning bug where the trigger element could be resolved incorrectly and never recover.
  - **PullToRefresh:** fixed a bug where reversing a pull gesture mid-touch (to scroll normally instead) could get stuck and stop scrolling from working for the rest of that touch.
  - **FileUpload:** added a native `capture` prop (`boolean | 'user' | 'environment'`) to open the device camera directly on mobile.
  - **Field / Textarea:** fixed the floating label drifting out of place as a resizable/auto-growing textarea changes height.
  - **Textarea:** fixed auto-grow mode sometimes not filling the full width of its container.
  - **Button / Toolbar / Tag / Badge:** fixed descenders (on letters like p, g, y, j, q) getting clipped in truncated labels.
  - **Tree:** `theme.tree`'s `ui` type was missing `chevron` and `label`, so you couldn't theme them via `ConfigProvider` even though they worked when set directly on the component.

  ## Also fixed
  - `useSwipeReveal` / `useSheetDrag`: guarded `setPointerCapture` against a rare exception that could cut a drag gesture short.
  - Clarified `Popover`'s `#trigger` slot docs — unlike `Menu`, it doesn't wire click-to-open for you.

## 0.3.5

### Patch Changes

- [#49](https://github.com/Mini-Sylar/vael-ui/pull/49) [`736ef40`](https://github.com/Mini-Sylar/vael-ui/commit/736ef409108fbcd43bb33717e934a0b14da01631) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **`SelectButton`:** with `allowEmpty` (the default), clicking the active option to clear it and
    then clicking that SAME option again to re-select it silently did nothing — the radio stayed
    visually cleared until you picked a _different_ option first. Root cause was a real click on an
    already-checked native radio: canceling that click (`event.preventDefault()`, needed to stop the
    browser re-affirming the option we're about to clear) also triggers the browser's own "canceled
    activation steps" for radio buttons, which unconditionally restore the input's checkedness to
    whatever it was _before_ the click — after Vue's own reactive patch already set it to unchecked,
    silently reverting it back to checked outside of any JS-observable property write. The next
    click then saw an already-checked native radio and never fired a `change` event at all.
    `preventDefault()` turns out to be unnecessary here anyway — a click on an already-checked radio
    is already a no-op by default (no native `change` fires either way) — so it's simply removed.

  - **`Toaster`:** now takes a `ui` prop (`root`/`toast`/`icon`/`content`/`title`/`description`/
    `action`/`close`) and a `theme.toaster` slice, the same convention every other component
    follows — it was the one component still hardcoding its part classes with no way to theme it
    through `ConfigProvider`.

  - **`DataTable`:** column header AND body cells were keyed by their raw array index
    (`:key="colIndex"`), not by column identity. Harmless for the header today (its drag/reorder
    animation is driven imperatively, by direct DOM measurement — never through Vue's own keyed
    diffing), but for the body it's a real bug waiting to happen: any `#cell` slot with its own local
    state (a focused input, an open popover) would silently keep that state in the same grid
    position after a column reorder, now showing a _different_ column's data behind it. Both now key
    on the column's `field`. Separately, worth understanding: only the header row visibly animates
    during/after a column drag — the body's cells re-render in the new order instantly, with no
    transition of their own, the moment the drop commits. That's not a bug so much as a boundary:
    `Sortable`/`Tree`'s draggable unit is a whole row, so animating "the sortable thing" already
    covers everything on screen; DataTable's draggable unit is only the header, and animating every
    visible row's cells on every column drag — worse under virtualization, where most rows aren't
    even mounted — is a different, much heavier feature than what this patch covers. Flagging it
    rather than quietly deciding it doesn't matter.

  - **`DataTable`:** now takes a `ui` prop (`root`/`toolbar`/`table`/`thead`/`th`/`sortButton`/
    `grip`/`resizeHandle`/`tbody`/`tr`/`td`/`expansionRow`/`expansionContent`/`footer`) and a
    `theme.dataTable` slice — the last component in the library with visible parts but no way to
    theme them through `ConfigProvider`. `DataTableHead`/`DataTableBody` take their own slice of
    the same resolved overrides as a plain `ui` prop, the same split `Select`/`SelectListBody`
    already use, so only `DataTable` itself talks to the theme.

  - **`SwipeToReveal`:** dragging over the row's own text no longer highlights it. The content pane
    now gets `user-select: none` for the span of a committed drag (`[data-dragging]`, the same gate
    already used for suppressing its release transition) — a horizontal mouse/touch drag over text
    is indistinguishable from a text-selection drag to the browser until this component's own
    8px-threshold hysteresis resolves it as a swipe, so without this the selection can start before
    that resolution and then keep growing for as long as the pointer keeps moving.

  - **`Button`:** a custom `background`/`border`/`border-radius`/`box-shadow`/`backdrop-filter` on
    a badge-carrying `Button` (via a fallthrough `class` or `ui.root`) no longer paints a square box
    behind the actually-rounded button. That class rides onto the badge wrapper as well as the real
    button (so grid/`nth-child` placement still resolves against it, the actual outer element), but
    the wrapper now forces its own paint properties off — it's always an invisible shell, whatever
    the class contains. The button still receives the same class and paints everything normally.

  - **`Menu`:** `.ui-menu-trigger` (the span wrapping the `#trigger` slot) is now `display:
    contents`. It only ever existed for a click handler and a ref, but giving it a box meant a
    trigger styled `position: absolute; inset: 0` to cover its own parent lost its sizing — the
    wrapper, containing only an out-of-flow child, collapsed to near-zero and stopped
    participating in the real parent's layout the way the trigger used to directly. A
    `display: contents` element also has a zero rect, and Menu used to anchor the panel off the
    wrapper itself — fixed by resolving past it to the real trigger element (a new
    `resolvePastDisplayContents` export) before handing it to floating-ui, so the panel anchors to
    the trigger again instead of collapsing to the viewport's top-left corner.

  - **`ScrollArea`:** a `max-height` passed to the component's own `class` now actually caps it.
    The viewport used `block-size: 100%`, which only resolves against an ancestor with an
    explicitly specified height — `max-height` alone never counts, so the viewport grew to fit all
    content regardless. The root is now a flex column with the viewport as `flex: 1 1 auto; min-block-size: 0`, which works against any root height, specified or capped.

  - **`Field`:** a `float`-placement label no longer sits on top of a control's leading icon/slot.
    The label's resting position was a fixed `0.75rem` offset that assumed no leading content;
    `useFieldControl` now takes a `startInset` option so a control can report how far its real
    content starts from its own edge, and the label clears it. `Input` measures this off its own
    `#start` slot; `Combobox` and `InputNumber` inherit it for free since both wrap `Input`
    internally.

  - **`Tooltip`:** the panel now animates its own width/height when its content resizes while it
    stays open (e.g. async content swapping in, a state change) instead of snapping instantly.
    Separate from the existing position "travel" glide, which never touched the panel's own box.
    Respects `prefers-reduced-motion`.

  - **`Tooltip`:** warm-hovering between two different `v-tooltip` triggers (e.g. adjacent toolbar
    buttons) now actually glides instead of snapping straight to the next trigger, in both
    directions. Two compounding causes: (1) floating-ui's `autoUpdate` fires its position callback
    more than once per reference swap (its own observers settling independently, sometimes across
    the whole transition, not just at the start) — those extra fires used to be misread as sudden,
    large repositions, snapping straight to the target or cutting a transition short partway
    through; now ignored for the travel's full lifetime, since they carry no information the travel
    didn't already capture. (2) A safety valve that skips the glide when the two tooltips' sizes
    differ too much (avoiding a visible "stretch") used a size _ratio_ alone, which over-triggers
    for small tooltips — two adjacent toolbar tooltips at 40px and 72px are a 1.8x ratio but only a
    32px gap, nowhere near an actual stretch. The ratio now only bails once the absolute gap is
    large enough to actually look like one. Verified live (real interpolated position values
    through every adjacent hop, both directions) since this specific timing race couldn't be
    reliably reproduced in an automated test.

  - **`Tooltip`:** fixed a flash of wrapped/doubled text during the warm-glide above. Content swaps
    to the new trigger's label the instant it's hovered, but the box is briefly pinned to the old
    (or a mid-tween) size — a label that only needs one line at its real target width can wrap to
    two at that narrower size, and for one frame (before the panel's own clip engaged) that extra
    wrapped line was fully visible, then abruptly cut off for the rest of the transition. The
    panel now also gets `white-space: nowrap` for the travel's whole span (not just once the CSS
    transition itself is running), so it reveals the label horizontally as the box grows instead of
    ever wrapping.

  - **`Tooltip`:** the warm-glide's own transition now uses the same duration/easing tokens
    (`--ui-duration-tooltip` + `--ui-ease-out`) as the panel's same-trigger resize animation, instead
    of the generic press duration and a symmetric in-out curve — both are "the tooltip box
    resizing/repositioning," so they read as one consistent motion instead of two slightly different
    speeds, and the glide is a touch quicker as a result.

  - **`Tooltip`:** fixed a subtle bottom/right-edge "expand" at the very end of the warm-glide
    between two triggers. The glide's target width/height came from `offsetWidth`/`offsetHeight`,
    which round to the nearest integer pixel, while the panel's real (unlocked) size is a
    fractional layout value — e.g. a panel truly `26.42px` tall got locked to `26px` for the whole
    CSS transition, then snapped back up to `26.42px` the instant the lock was released at the end.
    The lock now reads the same fractional `getBoundingClientRect()` size used everywhere else in
    the travel math, so the locked size and the real resting size always match and nothing snaps on
    release.

  - **`Stepper`:** the check-mark that swaps in for a step's number on completion no longer reads as
    laggy — two separate fixes, both confirmed by tracing the actual computed styles frame-by-frame:
    (1) it used `--ui-ease-in-out` (a steep, symmetric S-curve) instead of `--ui-ease-out`, which
    sits at near-zero velocity for roughly the first third of the transition — the number disappears,
    then there's a beat of almost no visible motion before the check-mark actually animates in.
    Every other fade/scale-in "appear" transition in the library (`Popover`, `Menu`, `Avatar`,
    `AccordionItem`, ...) already uses `--ui-ease-out` for exactly this reason; `Stepper`'s was the
    one outlier. (2) The check-mark swap ran on `--ui-duration-enter` (200ms) while the circle's own
    background/border/color fill — the _same_ "this step just completed" event — ran on
    `--ui-duration-press` (160ms), so the circle finished filling in solid roughly 40-50ms before the
    check-mark caught up on top of it. Two pieces of the same motion landing at different times reads
    as a stutter/catch-up glitch even though neither piece is individually slow. Both now animate on
    `--ui-duration-press`, landing together.

  - **`Button`:** the `:active` press-scale no longer visibly pops on its first frame. A prior fix
    dropped the always-on `will-change: transform` (it forced a permanent compositor layer per
    button, leaking edges past clipping ancestors) but left the browser to promote the layer
    just-in-time once the transform actually started, which could show as a one-frame jump before
    settling. `will-change: transform` is back, scoped to `:active` itself, so the layer exists only
    for the duration of the press — no permanent layer, no JIT-promotion pop.

  ## Internal hardening
  - **`useTooltip`:** the travel animation's pending `requestAnimationFrame`/`setTimeout` calls are
    now actually cancelled — on scope dispose and whenever a newer travel/reposition supersedes an
    in-flight one — instead of just being token-invalidated to no-op whenever they eventually fire.
    A `<Tooltip>` unmounted mid-transition (e.g. its host list item removed while animating) no
    longer leaves that work scheduled, holding its closure alive until it fires on its own.
  - **`useFloatingPosition`:** `update()`'s async `computePosition()` result is now discarded if a
    newer call has since started (or the scope was disposed) — previously whichever call happened
    to resolve LAST won, even if an EARLIER call for a newer reference/config resolved first, so a
    reference swap under `autoUpdate`'s own redundant re-fires could leave the position briefly
    wrong, and a disposed instance could still write into refs nothing will read again.

  ## `Button` reminder

  The badge wrapper is still conditional on `#badge`/`badgePlacement` (unchanged from 0.3.4) — set
  `badgePlacement` up front on any badge-carrying `Button` that's grid- or `nth-child`-placed, so
  its DOM shape doesn't change the moment a `v-if`'d badge first appears.

  ## Internal
  - Bumped `vue` (and all `@vue/*` packages) to `3.6.0-rc.8` across the workspace.

## 0.3.4

### Patch Changes

- [#46](https://github.com/Mini-Sylar/vael-ui/pull/46) [`08c88c8`](https://github.com/Mini-Sylar/vael-ui/commit/08c88c82bdd968c2051009c73ca088924fc3abea) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **`Button`:** a `v-if`'d `#badge` slot no longer knocks a grid- or `nth-child`-placed button
    out of position when the first badge appears. Setting `badgePlacement` reserves the wrapper up
    front so the DOM position is stable, and the button's own `ui.root` / `class` / `style` ride
    onto that wrapper so class-based targeting keeps hitting the real outer element. A genuinely
    badge-less button is still a plain element with no wrapper.

  - **`Button`:** dropped the always-on `will-change: transform`. It forced every button onto its
    own compositor layer for the lifetime of the page; the press-scale still animates without it,
    and a permanently composited button leaked its edges past clipping ancestors (see
    `SwipeToReveal`).

  - **`BottomSheet`:** a horizontal drag that starts inside the scrollable content — a
    `SwipeToReveal` row, say — is no longer hijacked into a pull-to-dismiss on a few pixels of
    vertical drift. `useSheetDrag` now runs the same axis-dominance check `SwipeToReveal` already
    does before promoting a content drag to a dismiss.

  - **`SwipeToReveal`:** fixes a ~1px coloured fringe of the action buttons showing around the
    closed row (visibly over a host list's border). A composited descendant in the action slot
    isn't clipped reliably by `overflow: hidden`, so the row now uses `contain: paint`, a hard
    clip the compositor honours. Separately, the row no longer hard-codes `border-radius` (which
    carved an arc out of every corner, mid-list rows included, that the panel showed through); it
    inherits the host's rounding — square in a list that clips its own ends, rounded under a
    rounded container, override with `class` / `ui.root`. The settled open offset also snaps to a
    whole pixel so the panel edge lands crisp.

  ## `SwipeToReveal` — edge is the slot you provide

  Actions now go in `#leading-actions` / `#trailing-actions`. Provide one for a single-edge row or
  both for a two-edge row — the drag's own direction picks which panel opens. `@change` reports the
  edge (`(open, side)`), `reveal(side?)` targets one, and `openSide` is exposed.

  The generic `#actions` slot and the `side` prop are gone — `side` only routed `#actions` to an
  edge with no behavioural effect. Migrate `#actions` → `#trailing-actions`, and `side="leading"` +
  `#actions` → `#leading-actions`.

  ## `SwipeToReveal` — reveal progress + grow-in

  The 0 → 1 reveal progress for each edge is surfaced: as the `progress` slot prop on the actions
  slots, as `leadingProgress` / `trailingProgress` on the exposed instance, and as the
  `--ui-swipe-reveal-progress` custom property on each actions element — build your own
  gesture-driven effects off it.

  Built on that: the actions panel grows out of its own edge as the swipe reveals it, settling to
  full size (`--ui-ease-out`, `transform-origin` at the revealed edge). On by default; the new
  `revealScale` prop takes `false` to opt out (e.g. when driving the panel with your own timeline)
  or a number (0–1) for the closed-state scale, also tunable via `--ui-swipe-reveal-scale-from`.
  Respects `prefers-reduced-motion` and `motionCss={false}`.

## 0.3.3

### Patch Changes

- [#44](https://github.com/Mini-Sylar/vael-ui/pull/44) [`73e2d46`](https://github.com/Mini-Sylar/vael-ui/commit/73e2d463fe77aa3882b3122e42c47c45c7c7bcd5) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **`PullToRefresh`:** the pull gesture is driven by touch events again, not Pointer Events.
    0.3.2 moved it to `pointermove` + a `touch-action` that got toggled from a `scroll` listener,
    and neither reliably holds back the native scroll: `preventDefault()` on a `pointermove` does
    nothing to scrolling, and re-arming `touch-action` always lagged the moment you settled back
    at the top by an event or two. It now uses a non-passive `touchmove` + `preventDefault()` —
    the one thing browsers actually honour — for exactly the span of a downward drag while the
    scroll box is at `scrollTop === 0`, and mutates no styles on the consumer's element. Pointer
    events stay wired up for a real mouse only. The gesture engages strictly at the top of the
    container; anywhere else it's an ordinary scroll.

  - **`Menu`:** nested submenus render correctly in the Vapor build. The recursive `<Menu>` was
    resolved by name (`resolveComponent('Menu', true)`), which returns the bare string — not the
    component — inside a Vapor render, so every submenu came out as a stray `<menu>` element with
    its props dropped and never opened. It's now an explicit self-import. A custom `#item` slot
    also keeps applying at every submenu depth instead of reverting to the default row past level
    one (and, under the Vapor compiler, instead of a `<slot>` forward that re-resolved against the
    submenu and recursed).

  ## Also
  - The whole Vue toolchain is pinned to one RC (`3.6.0-rc.7`) via `pnpm.overrides`, not just
    `vue` itself — a second copy of `@vue/runtime-vapor` in the tree breaks recursive Vapor
    components, since self-reference resolves against the wrong instance registry.

## 0.3.2

### Patch Changes

- [#42](https://github.com/Mini-Sylar/vael-ui/pull/42) [`386d3ce`](https://github.com/Mini-Sylar/vael-ui/commit/386d3ce6604370d65f5236604f8fd97d523c3379) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Fixes

  - **`PullToRefresh`:** dropping it into an existing scrollable layout no longer forces that
    layout to restructure around it — `overflow-y: auto` only applies to the root when it's the
    one actually owning the scroll (i.e. no `scrollEl` was passed). Touch handling is also more
    reliable now: `touch-action` is set from scroll position ahead of time instead of reactively
    mid-gesture, so the browser can't claim a pull-down drag before our own handler gets a chance
    to.
  - **`Dialog`:** a custom `ui.panel.style` width no longer silently and permanently disables
    `maximizable` — maximizing now always wins over a consumer's own size, regardless of whether
    that size used logical or physical CSS properties.
  - **`Textarea`:** providing only the `#bottom-end` slot (no `#bottom-start`) no longer renders
    it at the start position instead of the end.
  - **`Tour`:** the spotlight no longer collapses to a dim rectangle in the top-left corner for
    the length of a step change before snapping onto the next target. The cutout's step-to-step
    glide is now driven frame-by-frame in JS instead of a CSS `clip-path` transition, which on a
    viewport-filling fixed layer triggered a Chromium compositor bug that mis-rasterised the whole
    overlay while the transition was running. The glide is also quicker now and its duration
    scales with travel distance, so a jump to a far target no longer drags.
  - **`Menu`:** a custom `#item` slot now keeps applying inside nested submenus instead of
    silently reverting to the default row past the first level.
  - **`MenuList`:** the `#item` slot now tells you whether a row is a group label via a new
    `isGroup` prop, instead of leaving you to reverse-engineer it from `item.items`.
  - **`Tag`, `Pagination`:** the `icon` (`Tag`) and `button`/`ellipsis`/`sizeSelect` (`Pagination`)
    `ui` parts were declared in the props type but never actually wired to anything — passing them
    did nothing. Both now work.
  - **Every component with a plain `class`/`:class` passthrough** (around 40 in total — `Card`,
    `Badge`, `Chip`, `Switch`, `Sortable`, `DataTable`, and more): a consumer's own class now
    correctly wins over the component's internal default class, matching how the `ui` prop already
    worked. Previously the internal default always came last in the merged class string, which
    silently defeated a consumer's own conflicting utility class whenever a class merger like
    `tailwind-merge` was configured.
  - **Design tokens** (`--ui-primary`, `--ui-surface`, etc.) are now genuinely inside
    `@layer ui-components`, matching what the styling guide has always said — an app's own
    unlayered CSS reliably overrides a token now, regardless of import/bundle order. Previously the
    tokens were shipped unlayered too, so overriding one was really an unlayered-vs-unlayered fight
    decided by load order, not the documented "unlayered always wins" behavior.
  - **Type-checking against Vue 3.6:** several composables (`useTabIndicator`, `useVirtualizer`,
    `useCollapse`, `usePopover`, `useTooltip`, and others) typed their DOM-element options as a
    plain `Ref<T>`, which no longer structurally accepts what `useTemplateRef()` actually returns
    under Vue 3.6's stricter reactivity types — even though it always worked fine at runtime. These
    now accept both.
  - **The `ui` prop's `class`/`style` overrides** now accept anything a plain Vue `:class`/`:style`
    binding would — arrays, objects, and combinations of those — instead of only a plain string.

  ## New `ui` parts

  Previously reachable only via `:deep()` and an undocumented internal class name:

  - **`Button`:** `leading`, `trailing` (the icon wrappers — zero the default gap to the label
    here instead of margin-hacking the slot content), `content`, `label` (the default-slot
    wrapper and the label itself).
  - **`Tag`:** `label`.
  - **`Dialog`:** `maximize`, `close` (the built-in header buttons).
  - **`Message`:** `actions` (the trailing action row's wrapper).
  - **`Collapsible`:** `body` (the content wrapper inside the panel).

  ## Also
  - Vue bumped to `3.6.0-rc.7`.

## 0.3.1

### Patch Changes

- [#40](https://github.com/Mini-Sylar/vael-ui/pull/40) [`ec69e75`](https://github.com/Mini-Sylar/vael-ui/commit/ec69e758d47ae3d9190d4d0d41fc919ba85e0bf7) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Mobile drag-to-reorder

  **Fixed: touch was unusable for `Tree` and `DataTable`'s column reorder** — any touch on a row/header
  committed a drag immediately, so tapping to select/expand/sort competed with dragging, and once a
  drag did start, it fought the browser's own scroll instead of taking over cleanly.

  - **New: `touchDragDelay`** (`useSortable`, `Sortable`, `DataTable`, `v-draggable`) — ms a touch
    pointer must hold still before a drag starts; mouse/pen are unaffected and stay instant. Off (`0`)
    by default everywhere, since most drag handles have no competing tap action. `Tree` and
    `DataTable` default it to `150`, since a row/header there is also a tap target.
  - Touch scrolling on a reorderable `Tree`/`DataTable` no longer fights the drag gesture: scrolling
    works normally until a hold commits, at which point the browser's native scroll hands off cleanly
    to the drag.

  ## Fixes
  - **`Tree`:** `reorderSiblings: false` incorrectly blocked dragging a nested item back out to the top
    level when dropped past the last row — re-parenting out of a folder now works; reordering among
    already-top-level siblings still correctly stays locked.
  - **`Sortable`:** holding a row past `beforeDrop`'s confirm-gate without moving it (a touch hold, or
    a very deliberate hover) no longer shows a confirm dialog for a drop that didn't actually change
    anything.
  - **`Tree`:** removed the press-scale effect on rows — read as an unintentional wobble rather than
    feedback.
  - **`v-draggable`**: the "plain list with a handle" pattern's grip icon is now a properly sized touch
    target (was ~8×19px).

  ## Docs
  - `Sortable` now correctly shows the sidebar's "new" indicator.

## 0.3.0

### Minor Changes

- [#38](https://github.com/Mini-Sylar/vael-ui/pull/38) [`5b66c72`](https://github.com/Mini-Sylar/vael-ui/commit/5b66c729a574732b1bc33bae1b91f4eecb6989ee) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - ## Draggable & sortable

  **New: `Sortable`**, a spring-driven drag-to-reorder primitive — pointer and keyboard drive the
  same grabbed state, with `canDrop`/`beforeDrop` gates (the latter composes with `confirmAction()`
  for a confirm-before-move dialog) and a `drop-error` event for a rejected/thrown `beforeDrop`.

  **New: `Tree` is reorderable.** `reorderable` drags rows VS Code style — drop on a row's middle to
  move it into that folder, on an edge to place it alongside — with a `reorderSiblings` option to
  lock sibling order while still allowing re-parenting.

  **New: `DataTable` column reorder**, driven by the same engine, and now with `canDrop`, `beforeDrop`,
  and `previewMode` (see below) — previously the only reorder feature in the library with no
  drop-gating hooks at all.

  **New: `v-draggable`**, a container-level directive for "make this list draggable" without reaching
  for the full `Sortable` component — sorts a plain array by position, same engine underneath.

  **New: `useSortableGroup`**, the cross-container drag primitive a Kanban-style board is built from —
  lets an item cross from one `Sortable`/`useSortable()`/`v-draggable` list into another. Exposes
  `isForeignDropTarget` (and a `[data-drop-target]` attribute on `Sortable`'s root) so a destination
  list can show a "drop here" hint while a sibling's drag hovers it.

  **New: single-instance drag previews.** `useSortable`/`Sortable` gain a `previewMode` option
  (`'element' | 'clone'`). `'element'` moves the real dragged item itself, so there's only ever one
  instance of it on screen — dragging across containers no longer shows both the original item and a
  separate floating copy at once. `'clone'` keeps the floating-copy behavior for elements that can't
  leave their normal layout (a `<tr>`, a `<th>`), and stays the default for `Tree` and `DataTable`.

  **New: dragging a folder or group carries its children with it.** `previewCarriesSubtree` (on by
  default) makes a dragged row with visible descendants — an expanded `Tree` folder, a grouped tab —
  carry real copies of them along at the exact offset they already sat at, instead of leaving its
  children stranded in place while only the row itself moves.

  **New: `nestEdgeFraction`.** Configurable width for the "drop beside vs. drop inside" hit zone on a
  nested drop target (previously a fixed 25%) — shrink it for a small or reflowing target that's hard
  to land on precisely.

  **Fixed:** the shared reorder engine's drop hand-off and identity tracking, and `reorderSiblings:
  false` being ignored when dropping past a list's last row.

  **Fixed:** a cross-container drag stayed locked to its origin list's sort axis until it actually
  crossed into a sibling list, reading as stuck; it now tracks the pointer freely from the moment it
  lifts. The box shadow on a grabbed/dragging `Sortable` item was also toned down.

  ## New components
  - **`Rating`** — star (or custom icon) rating input, with per-icon elements exposed for external
    animation.
  - **`Timeline`** — vertical event timeline.

  ## New customization APIs
  - **`Select`/`Combobox`/`Menu`/`TreeSelect`** gain `filter` (Select/Combobox), `header`, and
    `footer` slots for custom panel chrome.
  - **`Tabs`** exposes its tab/indicator wiring (`itemProps`, `indicatorProps`) as bindable slot
    props, for a fully custom tab/indicator markup.
  - **`DatePicker`** gains `showTime`/`timeOnly` (a time picker alongside or instead of the calendar,
    vael-ui's own implementation, not PrimeVue's) and a built-in Today/Clear button bar
    (`showButtonBar`, or override entirely with `#footer`).
  - **`Select`/`Combobox`/`Menu`/`TreeSelect`** gain `maxPanelHeight`, capping the panel's height even
    when the viewport has room for more.
  - **`Pagination`**'s active page now gets a sliding indicator instead of a hard swap, matching
    `MenuList`'s own active-item indicator.

  ## Fixes
  - **Keyboard/focus:** `Knob`, `Dial`, and `Slider` no longer lose keyboard focus after a pointer
    drag.
  - **Motion:** reduced-motion no longer drops opacity fades, only movement; the active-row highlight
    no longer animates on keyboard navigation; a re-grabbed, still-settling `BottomSheet`/`Drawer` no
    longer snaps to a stale target; `Timeline`'s reduced-motion active-dot reset now actually matches;
    `Calendar`'s month crossfade is masked with a subtle blur and now animates its body height, with
    press feedback on its nav buttons; layout-property transitions (floating label, DatePicker's
    panel) are now contained to their own box instead of leaking to an ancestor.
    Press-feedback consistency pass: two over-aggressive presses toned down, eight missing ones added.
  - **`DataTable`:** the page number no longer goes stale when a search/sort shrinks the total; rows
    returning from a search no longer pop in at full opacity, overlapping their neighbors.
    `scrollToIndex` now accounts for the scroll container's own padding.
  - **`Select`:** no longer shows a no-op filter box by default.
  - **`Combobox`:** a row's `mousedown` no longer races its blur-revert into closing the panel
    unexpectedly.
  - **`Switch`:** the thumb no longer sits asymmetrically off-center with an undefined top edge.
  - **`Popover`:** an internal list can no longer be scrolled past its own bound into scrolling the
    page behind it.
  - **`Textarea`:** the resize handle no longer sits flush against the field's corner.
  - **`Card`:** no longer renders nothing when used with only a description, no title.
  - **`TimeField`/`DatePicker`:** steppers and the AM/PM toggle are larger on coarse (touch) pointers.
  - **`DatePicker`:** `timeOnly` combined with a range selection no longer leaves the panel empty; the
    Today button moved to the footer's far left.
  - **`v-draggable`:** survives unrelated re-renders and correctly suppresses the trailing click a
    drag also triggers.

  Also includes inline documentation (JSDoc) fixes across many components' props, events, and slots
  that were previously undocumented or inaccurate.

## 0.2.9

### Patch Changes

- [#35](https://github.com/Mini-Sylar/vael-ui/pull/35) [`0ff97a6`](https://github.com/Mini-Sylar/vael-ui/commit/0ff97a69be40d975bfd5bebf8ecd07801532c422) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - `Select` and `Combobox` gain a `motionCss` prop for their `multiple` chip list, matching the
  animation-agnostic contract already used elsewhere (`DataTable`, `SpeedDial`, `FileUpload`, ...):
  `false` skips the built-in chip enter/exit/reorder transition entirely, in favor of
  `@chip-enter`/`@chip-leave` for a consumer-owned animation (GSAP, motion-v).

  Fixes:

  - `DataTable`: rows no longer jumble/clump near the top before dropping into their correct
    positions right after mount. Layout measurements DataTable takes right after mount (header
    height, frozen-column offsets) trigger a re-render that Vue's `TransitionGroup` couldn't tell
    apart from a real row reorder, so it played the row-move animation on rows that never actually
    moved — this only disables that one settling render, real sort/paging/expand reorders still
    animate as before.
  - `Field`: the error message now visibly arrives (a small translate alongside the existing fade)
    instead of only fading in place, where an instant, unanimated layout shift (the flex gap/height
    snapping in) drowned out the fade and made it look like there was no animation at all.
  - `DataTable`, `SpeedDial`: `motionCss="false"` now actually disables reorder/reposition animation
    on a real sort/page change or action list change, not just enter/exit. Vue's `TransitionGroup`
    never gates its move (FLIP) animation on the `css` prop — only enter/leave are — so the built-in
    CSS transition kept firing regardless of `motionCss`, contradicting its own documented contract
    for anyone handing that animation off to GSAP/motion-v. Same root cause as the new `Select`/
    `Combobox` prop above.

## 0.2.8

### Patch Changes

- [#33](https://github.com/Mini-Sylar/vael-ui/pull/33) [`4728e89`](https://github.com/Mini-Sylar/vael-ui/commit/4728e8973228e7d67696d331bf83653fa317298c) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - **Breaking: `Button`'s `loading` prop now defaults to `false`, not `'auto'`.** A promise-returning
  `@click` handler no longer triggers loading automatically — opt in with `loading="auto"`. The old
  default fired for any thenable regardless of user-facing meaning (e.g. router `navigate()`),
  which showed an unwanted spinner and cursor on ordinary link clicks. Migration: add
  `loading="auto"` anywhere you relied on the implicit default.

  Also drops `cursor: progress` from the loading state — purely visual, no accessibility role, and
  not what other component libraries do.

  ***

  `DataTable`, `FileUpload`, `SpeedDial`, `SwipeToReveal`, and `Stepper` now follow the same
  animation-agnostic contract as `Dialog`/`Popover`/`Toaster`: a `motionCss` prop gates the built-in
  CSS transition, and `false` hands a `(el, done)` hook to a matching event instead
  (`@row-enter`/`@row-leave`, `@item-enter`/`@item-leave`, `@action-enter`/`@action-leave`) so GSAP,
  motion-v, or anything else can own the animation instead.

  `DataTable` specifically:

  - Row expansion now animates open/close (fade + a measured real height, not a fixed one), and
    sort/paging reorder animates via the same mechanism. The expand chevron points right when
    collapsed and rotates down when expanded, matching `Tree`'s own convention.
  - Pagination itself doesn't animate — rows snap on page change rather than fading, matching how
    every other table library handles it. (Different pages can have different row counts, which
    made a per-row fade look like a broken partial crossfade; only single-row expand/collapse
    animates now.)
  - `selectionMode="row"` clickable rows get a subtle `scale(0.99)` press, matching the button-press
    feedback used elsewhere in the library.

  ***

  Fixes:

  - `DataTable`: sorting a `Date`-valued column now compares chronologically instead of falling
    through to string coercion, which sorted by weekday name (`Date.toString()` puts the weekday
    first) rather than by date.
  - `Calendar`: when `Intl.Locale.weekInfo` isn't supported by the engine, the first-day-of-week
    fallback is now Monday (ISO 8601) instead of Sunday — a better blind guess for the majority of
    locales when the real per-locale answer isn't available. Explicit `firstDayOfWeek`/`locale`
    props are unaffected.
  - `Toaster`, `Pagination`, `DatePicker`, `DataTable`: several `aria-label`s that were hardcoded
    English strings now flow through the `messages` i18n system like every other label in the
    library (`messages.toaster.label`, `messages.pagination.*`, `messages.datePicker.chooseDate`,
    `messages.dataTable.*`).
  - `Combobox`: documented the existing 100-item auto-virtualize threshold on the `virtualize` prop
    (already true, wasn't written down — `Select`'s own doc already had it).

  ***

  Adds `PasswordInput` — a password field with a reveal toggle and a requirements hint, composing
  `Input` the same way `InputNumber` does.

  - Reveal toggle (`revealable`, default `true`) sits in `Input`'s `#end` slot, stays in the normal
    tab order, and flips `type="password"`/`"text"` plus its own `aria-label`. Reveal state is a
    real `v-model:visible`.
  - The requirements hint's _placement_ is the component's job (`hintPlacement: 'inline' | 'popover'
    | 'none'`, default `'popover'`); its _content_ is entirely the consumer's (`rules` prop —
    `{ label, test(value) }` pairs — or a `#hint` slot for full override). No built-in default rule
    set: pass `rules` and/or `#hint`, or the hint doesn't mount.
  - `autocomplete` has no default on purpose: `current-password` for login, `new-password` for
    signup/reset.
  - Exposes `{ el, inputEl, visible, hintPanelEl, closeHint, cancelCloseHint }`; themeable via a
    `passwordInput` entry; i18n via `messages.passwordInput.{show,hide}`.

## 0.2.7

### Patch Changes

- [#31](https://github.com/Mini-Sylar/vael-ui/pull/31) [`67b17be`](https://github.com/Mini-Sylar/vael-ui/commit/67b17bed04b1d5d3c598b9e3379a0423ab1d431c) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fixes a tree-shaking bug where importing a single composable (e.g. `useColorScheme`) could
  silently pull unrelated components' CSS — Dialog, Popover, Dock, and others — into a consumer's
  production bundle, despite the composable never referencing them.

  Root cause: `tsdown.config.ts`'s build entries only covered components, discovered by walking
  `components/<Name>/<Name>.vue` directories. Anything else exported from the library's barrel
  (`useColorScheme` and ~20 other composables, plus `classes`/`theme`/`messages`/`ssr`/the
  directives) was only ever reachable _through_ that barrel, so tsdown/rolldown bundled it straight
  into the compiled `index.js` instead of splitting it into its own chunk. A downstream bundler can
  tree-shake an unused _export_, but not an unused chunk of code still sitting inside a file it
  otherwise needs — so importing that one composable kept the whole inlined region, and whatever
  unrelated component code rolldown had grouped alongside it during the library's own build.

  The directory walk also missed any component that doesn't fit the `<Name>/<Name>.vue` convention —
  `Column.vue`, which sits flat in `components/`, had the exact same problem.

  Fix: build entries are now derived directly from the barrel's own export specifiers (a new
  `collectBarrelEntries` helper, shared by `packages/ui/tsdown.config.ts` and
  `packages/vapor-ui/tsdown.config.ts`), so every component _and_ composable gets its own chunk
  automatically — accurate to whatever the barrel actually exports, present or future, without
  needing to be kept in sync by hand. `pnpm build` now also runs a `verify-chunk-splitting.mjs`
  check that fails loudly if any barrel export ever loses its own chunk again.

  No public API changes — every export, prop, and type stays the same. Only the compiled output's
  internal chunking changed, which is what fixes the leak.

## 0.2.6

### Patch Changes

- [`35f5030`](https://github.com/Mini-Sylar/vael-ui/commit/35f50308f7d44827ae984adccf445a57ae542a26) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Adds `expandOnRowClick`, `selectableFolders`, and `stickyScroll` to `Tree`/`TreeSelect`, plus a
  small set of exposed methods for controlling expansion programmatically and three standalone tree
  utilities.

  - `expandOnRowClick`: clicking anywhere on a folder row also toggles its expansion, not just the
    chevron — it still selects too. Off by default, since it changes what a plain row click does.
  - `selectableFolders`: `false` keeps a node with children out of the selection entirely — click,
    keyboard Enter/Space, and `expandOnRowClick`'s own select-on-expand all skip it, only a leaf can
    become the value. Useful for a file-explorer-style tree where browsing through folders shouldn't
    replace whichever file is currently open. Has no effect in `selectionMode="checkbox"`, which
    already only ever puts leaves in the model. Default: `true` (a folder can be selected like any
    other node — today's existing behavior).
  - `stickyScroll`: pins each expanded ancestor's row to the top of the list as its own children
    scroll past, VS Code-style, using native `position: sticky` — each row is a real, nested DOM
    level, not a JS-measured overlay, so multi-level stacking and unstick timing come from the
    browser instead of scroll math.
  - Exposes `expandAll()`, `collapseAll()`, `expandNode(value)`, and `collapseNode(value)` on both
    `Tree` and `TreeSelect`, so a consumer can drive expansion state directly (e.g. auto-expanding
    the folder a newly created file just landed in).
  - New standalone exports `findTreeNode`, `findTreeParent`, and `removeTreeNode` — the same
    depth-first lookup/removal `Tree` already needed internally, generic over any `T extends
    TreeNode`, so a consumer doesn't have to hand-roll the same recursion for their own `items` array
    (e.g. resolving a selected value back to its node, or deleting a node after a context-menu
    action). Also bound per-instance as `findNode`/`findParent`/`removeNode` — pre-scoped to that
    `Tree`/`TreeSelect`'s own `items` — on both the `#node` slot's scope and `defineExpose()`, so
    they're reachable from inside a custom row template or from outside via a template ref.
  - New `v-model:node` — mirrors `modelValue`'s selected value(s) as the actual node object(s) (`T`
    or `T[]` depending on `selectionMode`, matching `modelValue`'s own shape), resolved via
    `findNode` internally. Without it, reading anything beyond the bare `value` off a selection (an
    app-specific field, the node's `label`, its `children`) meant a manual `findTreeNode` lookup on
    every change — a mismatch with how much of that data `items` typically carries. Read-mostly:
    it's derived from `modelValue`/`items`, not an independent selection channel, so writing to it
    directly has no lasting effect.

  Internally, `Tree`'s row rendering moved from a single flat list to a recursive per-node component
  (`TreeNodeRow`) — required for `stickyScroll`'s native nesting. Each folder's own children still
  fade in/out locally; a small hand-rolled FLIP pass (measuring every row's position before/after any
  expand/collapse) now handles a row shifting because a _different_, nested folder elsewhere changed
  height, which a per-folder transition alone can't see. No public API changes beyond the additions
  above — existing `Tree`/`TreeSelect` usage is unaffected.

  Also fixes:

  - `Tree`/`TreeSelect` rows not shrinking below their content's natural width — a row (or, most
    visibly, an in-place rename `<input>`) could push the whole tree wider than a narrow or resized
    container instead of truncating/shrinking to fit.
  - `v-tooltip` rendering an empty bubble in an app that mixes the VDOM and Vapor builds (e.g. this
    docs site's own Vapor demo toggle): the directive's shared target map was a plain module-scope
    `WeakMap`, so the VDOM and Vapor bundles each got their own separate copy instead of one shared
    store, and the single `<TooltipHost/>` could only ever see whichever copy it was built from.
    Backed by `globalThis` instead, so every bundled copy of the directive shares the same map.
  - `Stepper`'s connector line drifting off the step number for any step whose title or description
    wraps to multiple lines — it was vertically centered against the whole trigger instead of
    anchored to the trigger's own top edge. That anchor fix left single-line labels sitting slightly
    above the circle's own center (top-aligning a short label against a taller circle no longer
    centers it), so the label now gets a `line-height` matching the circle's own size instead,
    centering its text regardless of whether a description follows.
  - The Vapor build's barrel silently dropping a component's own extra named exports (only its
    default export survived) — caught while adding `findTreeNode`/`findTreeParent`/`removeTreeNode`
    above: the compiled `dist/vapor` barrel had them missing from both the runtime bundle and its
    `.d.ts`, even though the VDOM build and the underlying generated Vapor source both had them, and
    even though `quarterCirclePoint` (a preexisting `SpeedDial` export) turned out to have the exact
    same problem already. Both build scripts (`generate-vapor.mjs`, `emit-vapor-types.mjs`) now list
    a component's extra exports explicitly instead of relying solely on a wildcard re-export.

  Bumps the `vue` dev dependency to `3.6.0-rc.4` across every package and playground (no change to
  the `peerDependencies` range, which already accepted `3.6.0-0` and up). Notably, vuejs/core#15275,
  fixed in rc.4, resolves the upstream bug directly at its source: a Vapor component whose root
  wraps its content in `<Transition>` would have an externally-passed `class` _replace_ its own
  internal classes instead of merging with them (e.g. passing `external-class` to `<Message
  class="external-class">` left the element with only `external-class`, dropping `ui-message
  ui-message--warning` entirely). The `inheritAttrs: false` + `v-bind="attrs"` workaround already
  shipped in this library stays correct either way and needs no change, but the regression test now
  exercises the real upstream fix too, not just the workaround.

  The docs site also gained an "AI Agent Skill" guide page (documenting the companion
  `vael-ui-skills` package) and a fix for the props playground's `Tour` demo rendering its
  spotlight/overlay against the whole page instead of its own preview pane. The "A Small VS Code"
  `Tree` demo was reworked to use the new `findTreeNode`/`findTreeParent`/`removeTreeNode` exports
  instead of its own hand-rolled copies (`v-model:node` for the one case — the open file's own
  data — that lookup existed for in the first place), and switched from a `<ContextMenu>` per row
  to a single shared instance retargeted on right-click — the per-row version meant a full popover
  instance (positioning, focus trap, portal) for every file/folder in the tree, whether or not it
  was ever opened.

## 0.2.5

### Patch Changes

- [#28](https://github.com/Mini-Sylar/vael-ui/pull/28) [`0f41be0`](https://github.com/Mini-Sylar/vael-ui/commit/0f41be0d8e524c7d88c93fd20f533022cfc60e95) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fixes an external `class` passed to a component (e.g. `<Message class="my-class">`) silently replacing the component's own internal styling classes instead of merging with them, under `vael-ui/vapor`. 36 components (Accordion, Card, Checkbox, DataTable, Tag, Toolbar, and others) now explicitly merge fallthrough attrs instead of relying on Vapor's implicit fallthrough, which doesn't reliably merge `class` on a component that already binds its own.

  Components whose root wraps content in `<Transition>` (Dialog, Popover, Message, Tooltip, and others) are not covered by this fix — that's a separate, upstream Vue 3.6 Vapor limitation in how `<Transition>` itself handles fallthrough attrs, tracked separately.

  Also bumps the `vue` dependency to `3.6.0-rc.3`, which fixes `AnimatePresence`/`<Transition>` deferring exit removal through a `<Teleport>` nested inside a component (e.g. a force-mounted `Dialog`) — the imperative `beforeClose` fallback is no longer required for that case, though it remains supported.

## 0.2.4

### Patch Changes

- [#26](https://github.com/Mini-Sylar/vael-ui/pull/26) [`32a8b7b`](https://github.com/Mini-Sylar/vael-ui/commit/32a8b7ba35dc66cf1aa04bf362c27045746b7db3) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fixes inconsistent internal spacing in Dialog, Card, Tour, and confirmAction's popover surface, where the gap on one side of a header/body/footer-style transition was silently double-counted against the other, making the two sides unequal (e.g. Dialog's body→footer gap was exactly double its header→body gap). Also fixes Tour rendering with doubled outer padding — its own header/actions padding was stacking on top of Popover's shared body padding.

## 0.2.3

### Patch Changes

- [#24](https://github.com/Mini-Sylar/vael-ui/pull/24) [`0a7d018`](https://github.com/Mini-Sylar/vael-ui/commit/0a7d0180369752ebc739ddda362b74f12a3d603e) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fixes `vael-ui/vapor` shipping with no CSS at all — the vapor build's generator was stripping every component's CSS import under the (incorrect) assumption a consumer would already have styles loaded some other way. It now copies each component's CSS alongside its generated source and keeps the import, the same way the main build already does.

  `packages/vapor-ui`'s build also moved from Vite library mode to `tsdown`, matching the main package's build exactly, so vapor gets the same real per-component CSS code-splitting — importing a single component only downloads that component's CSS, whether via `vael-ui/vapor` or the `vapor` export condition added in 0.2.1.

## 0.2.2

### Patch Changes

- [`c33d874`](https://github.com/Mini-Sylar/vael-ui/commit/c33d87486aafaa1a85b7ac2bb9b81d069ddebada) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fixes a build failure (`CIRCULAR_REEXPORT`, `MISSING_EXPORT`) in `vael-ui/vapor` for any consumer using the `vapor` export condition added in 0.2.1 — several composable/utility re-exports were pure passthroughs that resolved back to themselves once `vael-ui`'s root pointed at the same file. They now import from their real source files directly instead of through the package specifier.

  Also fixes `confirmAction`, which was excluded from the Vapor build in 0.2.1 (it rendered the real VDOM `Button` component internally) — it now composes real Vapor-compiled components, so it's available from `vael-ui/vapor` like every other composable.

## 0.2.1

### Patch Changes

- [#21](https://github.com/Mini-Sylar/vael-ui/pull/21) [`a78a3a9`](https://github.com/Mini-Sylar/vael-ui/commit/a78a3a9370a4a9fcc4d72b43400faafbab118cf4) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - `vael-ui/vapor` now also re-exports composables and utilities, not just components. This also enables a `vapor` export condition on the package root — set it in your bundler and `tsconfig.json` to use `vael-ui` everywhere with no `/vapor` subpath needed. See the [Auto Import guide](https://vael-ui.dev/docs/guides/auto-import#one-import) for setup; see the [0.2.0 release notes](https://github.com/Mini-Sylar/vael-ui/releases/tag/vael-ui%400.2.0) for the original Vapor/resolver docs.

## 0.2.0

### Minor Changes

- [#17](https://github.com/Mini-Sylar/vael-ui/pull/17) [`35d6fe3`](https://github.com/Mini-Sylar/vael-ui/commit/35d6fe3f09fee0ba8895456dfaf487766c1ea908) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Per-component CSS code-splitting, six new components (including `Tour`), large-data support for `DataTable`, a `vael-ui/resolver` for auto-importing components plus a `vael-ui/nuxt` module, container-scoped overlays, real link rows for `MenuList`/`Menu`, and broader generics across the item-based components.

  ## Per-component CSS code-splitting

  Every component now ships and imports its own CSS file instead of one bundled `style.css`.

  - Importing a component only pulls in the styles it actually uses — bundlers that tree-shake unused component imports drop their CSS along with them.
  - `import 'vael-ui/style.css'` still works unchanged (now resolving to a multi-entry build's combined output), for anyone who wants everything loaded up front or is on a pre-0.2.0 workflow. No import changes required either way.
  - Shared design tokens live in their own `components/shared/tokens.css`, pulled in once regardless of which components you use.

  ## New components
  - **`ScrollArea`** — custom scrollbar styling and edge fade over real native scrolling (`orientation: 'vertical' | 'horizontal' | 'both'`)
  - **`AvatarGroup`** — overlapping avatar stack with a "+N" overflow indicator and optional hover-lift
  - **`Breadcrumb`** / `BreadcrumbItem` / `BreadcrumbSeparator` — data-driven `items`, or compose the parts yourself. Each item's `as`/`attrs` renders it as a plain link, a `RouterLink`, or anything else your router provides
  - **`Stepper`** — linear or free-jump numbered step flow, horizontal or vertical
  - **`CommandPalette`** — ⌘K-style fuzzy-filtered command list, built on `Dialog`
  - **`Tour`** + **`useTour()`** — step-by-step spotlight walkthrough with grouped steps, a headless composable for a fully custom UI, and the same `container`-scoping and animation-agnostic contract as the rest of the overlay components

  ## `DataTable`: built for large data

  Server-driven sort/pagination, virtualization, and infinite-scroll wiring — designed to compose with `useInfiniteQuery`-style patterns rather than replicate them.

  - **`manualSort`** — `data` is already sorted server-side; `DataTable` stops sorting it locally and just reflects `v-model:sort`, so a header click tells you what to refetch instead of re-sorting what you gave it.
  - **`lazy` + `total`** — `data` is already just the current page; `DataTable` stops slicing it locally and uses `total` (the real across-all-pages count) for `#footer`/pagination math.
  - **`virtualize`** — windows rendering to only the visible rows + overscan, for tables with tens of thousands of rows. Row height is measured per-row by default (rows can wrap, or vary under `stackedBreakpoint`), not assumed uniform.
  - **`reach-end`/`reach-start`** events fire as the virtualized window nears either edge — wire them straight to `useInfiniteQuery`'s `fetchNextPage`/`fetchPreviousPage`.
  - **`v-model:sort`** — sort state (`{ field, dir }`) is now a real two-way binding instead of purely internal.
  - `scrollHeight` tables now split the header into its own non-scrolling row above a separately scrollable body, so the browser's scrollbar starts at the body instead of overlapping the header.
  - `selectionMode="row"` now shows a pointer cursor on every row, matching the click-to-select affordance.

  ## `vael-ui/resolver`: auto-import components

  A resolver for [`unplugin-vue-components`](https://github.com/unplugin/unplugin-vue-components) — register it once and every vael-ui component becomes usable in a template with no manual import at all:

  ```ts
  // vite.config.ts
  import Components from 'unplugin-vue-components/vite'
  import { VaelUiResolver } from 'vael-ui/resolver'

  export default {
    plugins: [Components({ resolvers: [VaelUiResolver()] })],
  }
  ```

  Pass `{ variant: 'vapor' }` to resolve from `vael-ui/vapor` instead of the default VDOM build. No CSS side-effect wiring needed — every component already imports its own CSS internally, so resolving the component pulls its styles in for free. Zero dependency on `unplugin-vue-components` itself; the resolver is a plain, hand-typed function that structurally matches its contract.

  ## `vael-ui/nuxt`: a Nuxt module

  Same idea as the resolver, for Nuxt apps — register the module once and every component is usable with no manual import, using Nuxt's own built-in component registration instead of `unplugin-vue-components`:

  ```ts
  // nuxt.config.ts
  export default defineNuxtConfig({
    modules: ['vael-ui/nuxt'],
  })
  ```

  `exclude: ['Button']` skips specific component names, e.g. to register your own `<Button>` under that tag instead. VDOM only, no `variant` option — Vue 3.6 supports Vapor SSR hydration, but the stable Nuxt release has no Vapor configuration yet (it's landing behind specific upstream PRs). Verified against a real Nuxt app: SSR markup, client hydration, and CSS all confirmed working in both `nuxt dev` and a production `nuxt build`.

  ## Container-scoped overlays

  `Dialog`, `Drawer`, `CommandPalette`, `Popover`, and `Tour` all gained a `container` prop that scopes the overlay to one element instead of the whole viewport — the scrim only dims that element, the panel teleports there instead of `body`, and scroll-lock/inert apply only inside it, leaving the rest of the page interactive. Useful for embedding a live overlay demo (a dashboard preview, a docs example) without it taking over the whole screen.

  `BottomSheet` doesn't support `container` yet — its drag mechanics still assume the full viewport.

  New composables back this:

  - **`useScrollLock`** — ref-counted, per-element locks so nested overlays compose correctly
  - **`useInert`** — scopes inertness to a container instead of the whole document
  - **`useLayerStack`** additions — scope Escape-key/layer ownership to an element

  Original contained/scoped `Dialog` implementation from [@arkida39](https://github.com/arkida39) ([#16](https://github.com/Mini-Sylar/vael-ui/pull/16)), extended here to `Drawer`, `CommandPalette`, `Popover`, and `Tour`.

  ## `MenuList`/`Menu` rows can now be real links

  A row's `as`/`attrs` (default `'button'`, so nothing existing changes) renders it as `<a>` or `RouterLink` instead — native cmd/ctrl/middle-click and "open in new tab" work, which a `<button>`-only row never could. A row with nested `items` (a submenu trigger) always stays a button.

  ## Broader generics

  `SelectButton`, `SpeedDial`, `Tour` (and `useTour`), `Tree`, `TreeSelect`, and `CascadeSelect` join `Select`, `Combobox`, `DataTable`, `Menu`, `MenuList`, `CommandPalette`, `Breadcrumb`, and `Stepper` in being generic over their item type (`T extends XItem = XItem`) — extend an item with your own fields and get them back fully typed through slots and events instead of casting.

  Deeply nested items (a `Tree` node's `children`, a `Menu` row's nested `items`) stay base-typed — same documented limitation as before.

  ## Fixes
  - Page-wide scroll locks now consistently target `document.body` (`Tour` was still locking `documentElement` directly)
  - `BottomSheet` content is scrollable at any drag/snap position instead of only once mostly open, and a nested sheet's parent now un-recedes in sync with the child's own close animation instead of waiting for it to fully finish
  - `Dialog`'s `teleportTo` now correctly wins over `container` when both are set
  - `v-scroll-mask` accepts `orientation: 'x' | 'y' | 'both'` (previously vertical-only, so binding it on a horizontally-scrolling row was a silent no-op), and its edge fade is more visible
  - `Message`'s dismiss button hit target is larger

## 0.1.6

### Patch Changes

- [`6f27012`](https://github.com/Mini-Sylar/vael-ui/commit/6f270128548985db7d892321408ef0aebbd4cca6) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - **Breaking:** replace `confirmDialog()` and `useConfirmAction()` (added in the previous release) with a single `confirmAction()`. The old pair required either hand-rolling your own overlay wiring (`useConfirmAction`) or being locked into a centered `Dialog` (`confirmDialog`); `confirmAction()` picks its presentation with a discriminated union on `surface`, `'dialog'` (default, centered) or `'popover'` (anchored to a `triggerEl`, required in that branch). Both branches pass every other prop straight through to the underlying `Dialog`/`Popover` (`position`, `size`, `side`, `align`, `closeOnOutside`, `ui`, etc.), so per-call customization (a taller dialog, a wider popover) needs no new API surface. `onConfirm` is awaited before closing: the confirm button stays in its loading state until it settles, closing only on success; a rejection leaves the surface open and fires `onError` instead of closing out from under a failed action. `useConfirmAction` and `confirmDialog` are removed with no compatibility shim, since the API was flagged unstable in the release that introduced it.

  Add `usePopoverService` (`openPopover`, `usePopoverRef`, `usePopoverQueue`) and `PopoverHost`, the anchored-surface counterpart to the existing `useDialogService`/`DialogHost`. `openPopover(Component, options)` mounts any component inside a `Popover` anchored to `options.triggerEl`, returning `{ result, close, panelEl }` the same shape `openDialog` returns — `result` settles with whatever the opened component's `usePopoverRef().close(result)` passes. `confirmAction({ surface: 'popover' })` is built on this primitive; reach for `openPopover` directly for anything beyond a plain confirm (a custom form in a popover, for example). Requires mounting `<PopoverHost/>` once at the app root, alongside `<DialogHost/>`.

  Fix confirm-flow popovers being permanently stuck invisible (`visibility: hidden`, positioning never computed). The shared `useFloatingPosition` composable only recomputes on a false-to-true transition of its `active` flag, not on an initial truthy value; an imperatively-opened popover's `open` state starts `true` before the surface even mounts, so the transition never happened and positioning silently never ran.

## 0.1.5

### Patch Changes

- [`6e9f93b`](https://github.com/Mini-Sylar/vael-ui/commit/6e9f93b2bd3e8e1c30e63c1fd7637902eb4500d5) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Add `confirmDialog()` and `useConfirmAction()` for building async-aware confirm flows (delete confirmations, destructive-action gates) without a dedicated `AlertDialog` component. `useConfirmAction()` is presentation-agnostic — bind its `open` ref to any overlay's own `v-model:open` (`Popover`, `Dialog`, or a fully custom surface), anchored however that overlay already supports (`Popover`'s existing `#trigger` slot or `triggerEl` prop, unchanged). `confirmDialog()` is a thin convenience wrapper over the existing `openDialog()` service for the common "title + description + Cancel/Confirm" shape, still accepting a custom `body`/`footer` component for full control. Both share the same core behavior: `confirm(action)` keeps the surface open and `pending` true until `action` settles, closing only on success — a rejected action clears `pending`, sets `error`, and leaves the surface open instead of closing out from under a failed action.

  Fix `Dock`'s pointer-proximity magnification visibly juddering in Safari. The live per-item `transform` was written every `pointermove` frame while a CSS `transition` was still active on that property, so Safari was continuously retargeting an in-flight transition — Chromium mostly masked it, Safari didn't. Replaced with a small `requestAnimationFrame` spring loop (exponential decay toward each item's target scale/offset) that owns the live tracking entirely; the CSS transition now only ever governs the discrete press-shrink feedback.

  Fix `Accordion`'s `motionCss={false}` being unable to close. `useCollapse`'s settle logic was forcing the resting style to `{}` (visually open) whenever motion was disabled, regardless of the target open/closed state — so disabling the built-in transition also silently disabled closing. `motionCss={false}` now still snaps instantly to the correct open/closed resting style, just without the animated transition.

  Fix `Calendar`'s month-change slide briefly bleeding into the weekday header row — the leaving month's grid was `position: absolute` against the wrong containing block (the whole calendar body, which the weekday row also shares), landing it on top of the header text for one frame instead of at the grid's own top edge.

  Fix `SelectButton`'s sliding indicator popping in instantly with no transition on the very first selection (starting from nothing selected). The indicator's first-measurement guard was only tracking whether the component had ever measured at all, not whether it had ever shown a real selection — so the first real pick was mistaken for the initial-mount case and had its transition suppressed.

  Fix `OtpInput`'s blinking caret drawing through an already-typed digit instead of only appearing in the next empty cell, and fix a one-frame focus flash on the wrong cell when clicking back into a completed code — the browser's own default caret placement (based on the invisible input's unstyled text metrics) was landing and painting before the click handler's correction ran; both are now resolved before any paint by handling pointerdown with `preventDefault()` instead of click.

  Fix `Toolbar`'s vertical orientation not being vertically centered when only one of its three internal slot groups (start/center/end) had content — the two empty groups were still full flex participants contributing gap spacing. Toolbar now only renders a slot group when it actually has content.

  Fix `Toast` alignment (action button text centering, close-icon sizing) and `Radio`'s icon being misaligned with its label text.

  Fix `BottomSheet`'s swipe-to-dismiss being inconsistent on mobile — dragging down past the lowest snap point wasn't always registering as a dismiss gesture.

  Fix `Badge`'s count text rendering visibly offset from center.

## 0.1.4

### Patch Changes

- [`2871350`](https://github.com/Mini-Sylar/vael-ui/commit/287135049ea1e11bad2ce882815862043961a8c7) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fix `Combobox`, `Select`, `TreeSelect`, and `DatePicker` silently dropping a plain `class`/`style` passed by a consumer. Each sets `inheritAttrs: false` but never forwarded those attrs onto its own visible trigger element (only onto the teleported dropdown panel, where one existed), so `<Combobox class="my-class">` (and the same on the other three) never reached the rendered DOM — any consumer relying on ordinary class-based styling (width, layout, `display: none` in a media query, etc.) had no effect. Audited every other component using `inheritAttrs: false`; the remaining ones (Popover, Tooltip, Menu, Dialog, Drawer, BottomSheet, ContextMenu) take a consumer-provided trigger via slot and have no component-owned trigger element, so they were unaffected by design, not by accident.

## 0.1.3

### Patch Changes

- [`d752420`](https://github.com/Mini-Sylar/vael-ui/commit/d7524201114b65ded8d650eccf25302c585da212) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fix `Field`'s context (`disabled`, `required`, `invalid`, label `for` wiring, focus/filled tracking) not reaching wrapped controls under Vapor. `fieldKey` was defined as a fresh `Symbol()` inside `Field.vue` itself, so the Vapor build's copy of that file created a second, different Symbol instance than the one `useFieldControl` (shared, not duplicated) always injected with — the two never matched, so every control wrapped in `<Field>` silently ignored the wrapper's state under Vapor. `fieldKey` now lives in its own module that the Vapor build correctly imports instead of redefining.

## 0.1.2

### Patch Changes

- [`ddf58e9`](https://github.com/Mini-Sylar/vael-ui/commit/ddf58e961ff1c96e0a036789a93879896790aae4) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - `useTabIndicator`'s `sizing` option now defaults to `'bounds'` instead of `'transform'`. The old default scaled a 1px CSS baseline via `transform: scale()`, which flattened border-radius on the scaled axis and could round unevenly on fractional-device-pixel-ratio displays (common on Windows), producing a visibly misaligned indicator. `'bounds'` sets the indicator's real `insetInlineStart`/`inlineSize` in px instead, avoiding both issues; `'transform'` remains available as an explicit opt-in for indicators with no rounded corners on the scaled axis. `.ui-tabs-indicator`'s CSS now also transitions `inset-inline-start`/`inline-size`/`inset-block-start`/`block-size` so `'bounds'` mode animates smoothly instead of jumping.

## 0.1.1

### Patch Changes

- [`8ab032f`](https://github.com/Mini-Sylar/vael-ui/commit/8ab032f0eb90b98fb86522112f3021044204213a) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fix Chip padding inconsistency, Tabs/SelectButton sliding indicator missing a re-measure after webfonts finish loading (fixes indicator sizing drift on first paint), and vertically off-center label text in Tag, Button, Badge, and Toolbar's overflow trigger (adds `text-box-trim` optical centering in supporting browsers, with the previous approximation kept as the fallback).

## 0.1.0

### Minor Changes

- [`5f9da6f`](https://github.com/Mini-Sylar/vael-ui/commit/5f9da6f9b3d75fda3e11e1df6b5d10cc3a96e8b4) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Design consistency pass across sized components, plus a new `ButtonGroup` component and `clearable` support for `CascadeSelect`/`TreeSelect`.

  **New**

  - `ButtonGroup`: a purely visual wrapper that joins adjacent `Button`s into one segmented unit — shared borders, only the outer corners rounded. Supports `horizontal`/`vertical` orientation. Unlike `Toolbar`, it does not manage roving tabindex — each button keeps its own place in the native Tab order, since a row of independent actions isn't a command bar.
  - `clearable` prop added to `CascadeSelect` and `TreeSelect`, matching the existing `Select`/`Combobox` behavior. Required rebuilding both triggers from a native `<button>` to `role="combobox"` div (a native button can't legally contain the nested clear button).
  - `SpeedDial` is now included in the `vael-ui/vapor` build. It was simply missing from the Vapor export list, not excluded for a technical reason.

  **Fixed**

  - `SelectButton`'s sliding indicator was landing 1px off from the selected option whenever the track had a border, since `useTabIndicator`'s `bounds` sizing mode computed insets from `getBoundingClientRect()` (border-box) but CSS resolves an absolutely-positioned child's `inset-inline-start` against the padding box. Fixed generically in the composable — benefits every consumer (`SelectButton`, `MenuList`).
  - Vertical `Toolbar` icon buttons were left-aligned instead of centered: `align-items: stretch` doesn't apply to children with an explicit `inline-size` (icon buttons), and per flexbox falls back to start-alignment instead of centering.
  - `Combobox`'s `clearable` button never appeared for typed-but-unselected query text — it only checked the committed selection, not the query itself.
  - Clear buttons (`Select`/`Combobox`/`CascadeSelect`/`TreeSelect`) and the `Menu`/`CascadeSelect` submenu chevron now mount with a proper enter/leave transition (grows in from zero width, not just opacity) instead of popping the layout.
  - `PullToRefresh`: a fast, short flick now commits even when it doesn't reach the full pull threshold (previously distance-only, unlike every other gesture-driven component in the library). Text selection during an active pull/drag is now suppressed on `PullToRefresh` and `BottomSheet`'s content-drag path.
  - `BottomSheet`'s drag handle hit area was ~24px tall, under the library's own 40px minimum; now 40px.
  - `InputNumber`'s stepper buttons were 18×12px with no border-radius at all. Column mode now stretches to fill the input's real height; split mode is circular and scales with `size`, matching `Select`'s own end-of-input icon-button convention.

  **Consistency**

  Border-radius now scales with `size` (`sm`/`md`/`lg`) the way `Button` already did, closing the gap on: `Input`, `Select`, `Combobox`, `CascadeSelect`, `TreeSelect`, `Avatar` (`square` shape), `OtpInput`, `Textarea`, `Tag`, `Checkbox`. Icon/chevron sizing was similarly unified — the `Menu`/`Select`/`Combobox`/`CascadeSelect` chevrons and clear buttons, and `SplitButton`'s trigger chevron, now scale with their trigger's own font-size instead of staying a fixed pixel size regardless of `size`.

## 0.0.7

### Patch Changes

- [`59bf949`](https://github.com/Mini-Sylar/vael-ui/commit/59bf949c8645a7e0c5cd6328ed62a0bce23b53a6) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - - **Button text centering**: Added `line-height: 1` to `.ui-button` for proper optical centering of text content
  - **Removed tap highlight**: Added `-webkit-tap-highlight-color: transparent` globally to remove the blue tap flash on mobile devices
  - **Standardized press scale**: Changed button, menu item, and datatable sort button `:active` scale from 0.97 to 0.96 per design standards
  - **Accessibility**: Added `@media (prefers-reduced-motion: reduce)` support to disable press scale feedback for motion-sensitive users
  - **Docs**: Added font size slider to theme toolbar (12-18px range) with localStorage persistence

## 0.0.6

### Patch Changes

- [`6026e0d`](https://github.com/Mini-Sylar/vael-ui/commit/6026e0da1b407c49a61acd682a2aace77d91230e) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Cap large surfaces (Card, Dialog, Popover, Menu, Select panel, DataTable, FileUpload dropzone, Dock) to a new `--ui-radius-surface` token (`min(var(--ui-radius), 1rem)`) instead of the raw `--ui-radius`, so an aggressive radius preset like Pill (`999px`) no longer turns large rectangular surfaces into stadium shapes. Small controls keep using the uncapped `--ui-radius`.

  `--ui-radius-surface` is now redeclared on every element (via a universal selector) instead of once at `:root`, so it recomputes correctly under a scoped `ConfigProvider` theme or a Teleported root that re-applies `--ui-radius` — previously it froze at `:root`'s value and ignored those overrides.

## 0.0.5

### Patch Changes

- [`1519048`](https://github.com/Mini-Sylar/vael-ui/commit/151904876e70eb80c554ee94135c3f5f04b3bf92) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Add `Drawer`, an edge-only companion to `Dialog` for side/top/bottom panels (navigation drawers, filter panels, and similar). It's a thin wrapper around the same `Dialog` engine (layer stack, focus trap, scroll lock, `forceMount`/`beforeClose` for custom motion) with a `side` prop restricted to `'left' | 'right' | 'top' | 'bottom'` — reach for `Dialog` directly for a centered panel, and `BottomSheet` when the bottom edge also needs to be drag-dismissible.

  Also:

  - Fix `SelectButton`'s sliding indicator staying parked on the last-selected option after `allowEmpty` deselects, instead of hiding.
  - Fix `Select`'s dropdown panel truncating option labels at small trigger sizes (it was pinned to the trigger's exact width instead of using it as a floor).
  - Add an `InputNumber` `stepperPosition="split"` variant (one button in `#start`, one in `#end`, alongside the existing `#end`-only default).
  - Fix `Toolbar` items that collapsed into the overflow menu before ever being measured while visible permanently failing to re-expand even once there was room.
  - Minify the built JS and CSS output (previously only the JS side was covered) and stop bundling `vue-component-type-helpers` as a runtime dependency, shrinking the published package.
  - Fix several server-side rendering crashes (`window`/`document is not defined`) for apps using SSR or static site generation: `OtpInput` disposed a `document` listener unconditionally on unmount, and `Dial`/`Knob`/`Slider`/`Resizable`/`SwipeToReveal`/`DataTable`'s column resize/`TooltipHost`/`Dock` all attached `window`/`document` listeners eagerly at setup instead of deferring to the client. Export the new `ssrWindow`/`ssrDocument` helpers (`undefined` on the server) for consumers writing their own SSR-safe listeners the same way.

## 0.0.4

### Patch Changes

- [`4383385`](https://github.com/Mini-Sylar/vael-ui/commit/438338579b0a61f089a7ebc125dff10513c50f28) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - `vael-ui/vapor` now ships all 57 public components (was 38) — `DialogHost`,
  `BottomSheet`, `CascadeSelect`, `Combobox`, `ContextMenu`, `DatePicker`,
  `FileUpload`, `InputNumber`, `MenuList`, `Message`, `Pagination`, `Radio`,
  `Select`, `SplitButton`, `Toaster`, `Toolbar`, `Tree`, `TreeSelect`, and
  `AccordionItem` were previously missing from the Vapor build entirely.

  Two real bugs surfaced and fixed along the way:

  - `useDialogQueue`/`DynamicDialogEntry` (needed by `DialogHost`) and
    `useNumberFormat` (needed by `InputNumber`) weren't exported from the
    main package, so the Vapor generator couldn't resolve them — both are
    now public.
  - The Vapor generator's import-rewriting only matched single-level `../`
    relative imports, silently leaving `internal/*.vue` components' (one
    directory deeper) `../../composables/...` imports unrewritten, which
    broke the build the moment one was included (`SelectListBody.vue`, used
    by `Select`/`Combobox`).

## 0.0.3

### Patch Changes

- [`0826c21`](https://github.com/Mini-Sylar/vael-ui/commit/0826c2146423a6d091821eaa8cef0f487d58c5aa) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fix: `vTooltipVapor`/`vScrollMaskVapor` crashed with `TypeError: value is
  not a function` on bare usage with no bound value (`<div v-scroll-mask>`,
  the primary documented pattern for that directive) — Vapor's compiler
  passes no `value` argument at all for a directive with no value
  expression, not a no-op getter. Both now guard with `value?.()`.

  Also: `app.directive('tooltip', vTooltip)` now type-checks cleanly on a
  Vapor app with no cast needed on the consumer's side — added a second,
  VDOM-shaped overload signature (never actually invoked at runtime, Vapor
  always calls the real one) purely so TypeScript accepts it. `vue` is now
  pinned to `3.6.0-rc.1` across the whole workspace (was mixed 3.5.x/3.6.x),
  which the overload fix also depended on.

## 0.0.2

### Patch Changes

- [`888efc8`](https://github.com/Mini-Sylar/vael-ui/commit/888efc8646c4df57b5f28ad6c6b008af05c0f29b) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Add `useColorScheme()` composable for dark/light/system mode (persistence,
  DOM attribute application, live OS-preference updates — no forced UI).

  Register `v-tooltip`/`v-scroll-mask` on Vue's `GlobalDirectives` interface
  so Volar/vue-tsc resolves them when registered globally
  (`app.directive('tooltip', vTooltip)`), not just via a local `<script
  setup>` import.

  Document directive setup (including the global-registration requirement)
  and Vue Vapor support in the README.

- [`7287f70`](https://github.com/Mini-Sylar/vael-ui/commit/7287f70a265a119a37db100d3c0edbf463e67d09) Thanks [@Mini-Sylar](https://github.com/Mini-Sylar)! - Fix: `vTooltip`/`vScrollMask` weren't exported from `vael-ui/vapor` at all —
  a Vapor-only app had no way to register them. Now exported under their
  plain names (`vTooltip`, `vScrollMask`, the Vapor-compiled functions),
  usable the same way as the main `vael-ui` entry: locally imported in
  `<script setup>`, or globally via `app.directive('tooltip', vTooltip)` on a
  `createVaporApp()` instance — verified global registration genuinely works
  for Vapor apps too (falls back to the same runtime directive resolution
  VDOM uses).
