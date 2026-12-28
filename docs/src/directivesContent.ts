import type { MetaRow } from './types'

export interface DirectiveContent {
  /** Template usage, e.g. "v-tooltip" — the H1, not the JS export name. */
  label: string
  description: string
  /** Real named exports for the install snippet. */
  installNames: string[]
  /** The shape(s) the directive's value can take. */
  value: MetaRow[]
  /** Only shown when non-empty. */
  modifiers?: MetaRow[]
  /** Shown after the examples: what needs more than a row in a table. */
  sections?: { id: string; title: string; body: string; code?: string }[]
}

export const directivesContent: Record<string, DirectiveContent> = {
  vAnimate: {
    label: 'v-animate',
    description:
      "Animates any element: in as it mounts, out as it leaves, to a new look when its values change, and to its new place when layout moves it. It plays on the same motion system as the components, so a ConfigProvider's spring, `motion: false` and reduced motion apply to it too. The Motion section covers it in depth, with examples for each case. It comes from `vael-ui/motion`; in a Vapor component, import `vAnimateVapor` from there instead (as `vAnimate`, or write `v-animate-vapor`).",
    installNames: ['vAnimate'],
    sections: [
      {
        id: 'names',
        title: 'Names',
        body: "The word after the colon, as in `v-animate:rows`, is a name. An element on its own doesn't need one. Name elements when they belong together: elements under one name that come in at the same time are one group, so `stagger` plays them one after another. Inside a vael-ui component, such as a Dialog, its `motion.targets.rows` sets how the elements named `rows` move, and they come and go with the component. `after: 'rows'` lets another element wait for them, and pages under one name can wait for each other with `swap: 'wait'`.",
        code: `<!-- On its own: no name. -->
<p v-animate.rise>Saved</p>

<!-- One group: they come in one after another. -->
<li
  v-for="row in rows"
  :key="row.id"
  v-animate:rows.rise="{ stagger: true }"
>…</li>

<!-- In a component: they move with the dialog. -->
<Dialog :motion="{ targets: { rows: { initial: { y: 6 } } } }">
  <li v-for="row in rows" :key="row.id" v-animate:rows>…</li>
</Dialog>`,
      },
    ],
    value: [
      {
        name: 'string',
        type: 'string',
        description:
          'The name of a preset from the `presets` of a ConfigProvider `motion` style around it.',
      },
      {
        name: 'initial',
        type: 'MotionValues | ((where) => MotionValues)',
        description:
          'Where it comes in from as it mounts: `{ opacity: 0, y: 8 }`. It plays to its own style.',
      },
      {
        name: 'exit',
        type: 'MotionValues | ((where) => MotionValues | false) | false',
        description:
          'Where it leaves to, inside a `v-if` or `v-for`. Unset, it leaves back the way it came, quicker. `false` leaves at once, and a function can return `false` to leave at once that time. On a spring, it carries on at the speed the element was moving: a card thrown with `useDrag` keeps going.',
      },
      {
        name: 'animate',
        type: 'AnimateValues',
        description:
          'A look it holds while bound, moving to each new one from wherever it is on screen: `{ rotate: open ? 180 : 0 }`. A `width` or `height` eases to and from `auto`. Keyframe arrays play once per change, or loop with `repeat`. A getter or ref is followed every frame without re-rendering: `{ rotate: () => mapRange(drag.x.value, [-300, 300], [-20, 20]) }`. `{ value: getter, spring }` follows it on a spring instead, and `spring: true` uses the spring of the app.',
      },
      {
        name: 'spring / duration / easing',
        type: 'SpringName | Spring / number | string / string',
        description:
          "Its timing: a spring by name (`'snappy'`, `'smooth'`, `'bouncy'`, `'gentle'`) or `{ damping, response }`, or a duration in ms with any CSS easing or a token by name (`'out'`, `'pop'`). Unset, it uses the ConfigProvider's spring. A single value can carry its own: `{ y: { value: 8, duration: 200 } }`.",
      },
      {
        name: 'delay',
        type: 'number',
        description:
          'Seconds before it starts: its entrance, and a `layout` slide, which holds its old place meanwhile.',
      },
      {
        name: 'stagger',
        type: "boolean | 'end' | 'center' | 'edges' | 'random' | number | ((index, count) => number)",
        description:
          "Elements that share a name (`v-animate:rows`) come in one after another, in page order. `true` spaces them by the stagger token (40 ms); `'end'`, `'center'` or `'edges'` start the wave there, and `'random'` shuffles the order. A number is the seconds between them; a function gives each its own start.",
      },
      {
        name: 'after',
        type: 'string | string[]',
        description:
          "Starts after a moment in another named element's motion: `'summary'`, `'summary:start'`, `'summary:60%'` or `'summary:settle'`. Inside a component, or among elements that appear together.",
      },
      {
        name: 'steps',
        type: 'MotionStep[]',
        description: 'A series of stops, each with its own `to`, timing and `after` moment.',
      },
      {
        name: 'replay',
        type: 'unknown',
        description:
          'Plays `initial` again whenever this value changes, without remounting: a count going up, a failed copy.',
      },
      {
        name: 'appear',
        type: "boolean | 'later' | 'once'",
        description:
          "`false`: no entrance on mount; `replay` and its exit still play. `'later'`: no entrance for what's there at the first render, one for anything added after. `'once'`: a name's entrance plays once per page load, the first time the name has elements to show; rows that arrive in the next 600 ms join it, and later mounts under the name show without it. Default `true`.",
      },
      {
        name: 'layout',
        type: "boolean | 'position'",
        description:
          "Slides to wherever layout puts it, such as when a list reorders or a sibling grows. `'position'` moves it without resizing on the way.",
      },
      {
        name: 'layoutId',
        type: 'string',
        description:
          "Elements that share one are a single element moving between places: when one leaves and another arrives together, the newcomer slides from the old one's box.",
      },
      {
        name: 'states',
        type: '{ hover?, active?, focus? }',
        description:
          "Looks it holds while hovered (a mouse), pressed (pointer, Space or Enter) or focused, as a component's `states`: `{ hover: { scale: 1.03 }, active: { scale: 0.97 } }`.",
      },
      {
        name: 'when',
        type: "'mount' | 'visible'",
        description:
          "`'visible'` waits until it's scrolled into view, then plays once. Default `'mount'`.",
      },
      {
        name: 'progress',
        type: 'number | (() => number)',
        description:
          'With keyframe arrays in `animate`: holds them at this point, from 0 to 1, so a swipe or a scroll scrubs them.',
      },
    ],
    modifiers: [
      {
        name: '.fade / .rise / .drop / .pop / .blur',
        type: '—',
        description:
          'A built-in entrance: `v-animate.rise`. A value tunes it (`v-animate.rise="{ delay: 0.1 }"`), and your own presets work the same way once listed in `MotionPresets`.',
      },
      {
        name: '.snappy / .smooth / .bouncy / .gentle',
        type: '—',
        description: 'The spring it moves on: `v-animate.pop.bouncy`.',
      },
      {
        name: '.stagger',
        type: '—',
        description: 'With a name, `stagger: true`: `v-animate:rows.rise.stagger`.',
      },
      {
        name: ':name',
        type: '—',
        description:
          "Names the element, as `v-animate:rows`: elements that share a name stagger together, `after` can wait for it, inside a component it marks one of the targets its `motion` animates, and pages under one name can wait for each other with `swap: 'wait'`. An element on its own needs no name.",
      },
      {
        name: '.size',
        type: '—',
        description:
          "Eases the element to its content's new size instead of jumping. On its own (`v-animate.size`), it takes no value.",
      },
    ],
  },
  vTooltip: {
    label: 'v-tooltip',
    description:
      'Shows a tooltip on hover and keyboard focus. Every `v-tooltip` in the app shares one `<TooltipHost />`, which you mount near your app root (see the Global Setup guide). Style every tooltip through the `ui` prop of `TooltipHost`, or one through its `ui` option; `--ui-tooltip-bg` and `--ui-tooltip-color` set the colours. The Vapor build exports its own version under the same name from `vael-ui/vapor`.',
    installNames: ['vTooltip'],
    value: [
      {
        name: 'string',
        type: 'string',
        description: 'The tooltip text, shorthand for `{ content }`.',
      },
      {
        name: 'content',
        type: 'string | Component',
        description:
          'The tooltip text, or a component for markup such as a status dot or a progress bar. Required in both forms. A component is drawn in the same shared tooltip, so it still opens at once and glides between targets.',
      },
      {
        name: 'props',
        type: 'Record<string, unknown>',
        description:
          'The props for a `content` component: `{ content: ProjectTip, props: { project } }`.',
      },
      {
        name: 'follow',
        type: 'boolean',
        description:
          'While open, the tooltip follows a mouse or pen along the target, and stops at its ends: for a wide target, such as a timeline bar. Opened from the keyboard, it stays centred. Touch keeps its long press.',
      },
      {
        name: 'side',
        type: "'top' | 'bottom' | 'left' | 'right'",
        description: 'The side of the target to open on. You can also set it with a modifier.',
      },
      { name: 'align', type: 'Align', description: '' },
      {
        name: 'sideOffset',
        type: 'number | (() => number)',
        description:
          'The gap between the target and the tooltip, in px. Default `8`. A function is read each time the tooltip is positioned, for a target whose size is still changing, such as a magnifying Dock item.',
      },
      {
        name: 'openDelay / closeDelay',
        type: 'number',
        description: 'The wait before the tooltip opens or closes, in ms.',
      },
      {
        name: 'keys',
        type: 'string[]',
        description:
          "A shortcut's keys, shown after the text as `Kbd` elements: `{ content: 'Search', keys: ['⌘', 'K'] }`.",
      },
      {
        name: 'beforeClose',
        type: 'BeforeClose',
        description:
          "This target's own close guard, in place of TooltipHost's `beforeClose`. One host serves every target, so this is how you set a guard per target.",
      },
      {
        name: 'forceMount',
        type: 'boolean',
        description: "Overrides TooltipHost's `forceMount` prop for this target.",
      },
      {
        name: 'ui',
        type: 'Partial<{ positioner: UiPartValue; panel: UiPartValue }>',
        description:
          "Class and style for this target's tooltip, in place of TooltipHost's `ui` for each part you name. Set `--ui-tooltip-bg` and `--ui-tooltip-color` on `panel` to recolour it.",
      },
    ],
    modifiers: [
      {
        name: '.top / .bottom / .left / .right',
        type: '—',
        description: "Sets `side` when the value doesn't set it.",
      },
    ],
  },
  vScrollMask: {
    label: 'v-scroll-mask',
    description:
      'Fades the edges of a scroll container where content overflows, so you get a soft edge instead of a hard cutoff. The fade at an edge disappears when you scroll all the way to it. A `ResizeObserver` checks the overflow again when the content or container changes size.',
    installNames: ['vScrollMask'],
    value: [
      {
        name: 'boolean',
        type: 'boolean',
        description:
          'Turns the mask on or off: `false` removes it, and any other value turns it on.',
      },
      {
        name: "'x' | 'y' | 'both'",
        type: 'ScrollMaskAxis',
        description: "Which edges to fade. Default `'y'` when the value is empty or `true`.",
      },
    ],
    modifiers: [
      {
        name: '.x / .y / .both',
        type: '—',
        description:
          'Sets the axis, as the value does: `v-scroll-mask.x` fades the sides of a box that scrolls across.',
      },
      {
        name: '.fixed',
        type: '—',
        description:
          'Keeps every edge faded, wherever the scroll is: `v-scroll-mask.x.fixed`. For a box whose content you move yourself, such as a marquee or a carousel. Set `--fade-size` on the box for a longer or shorter fade.',
      },
    ],
  },
  vTruncate: {
    label: 'v-truncate',
    description:
      'Truncates one line of text. On its own it ends the text with an ellipsis. `.middle` cuts the middle so the end stays: `quarterly-report-…v2.pdf`. `.marquee` slides the cut part into view on hover or focus. `.tooltip` shows cut text whole in a tooltip. The text itself never changes, so screen readers and copying get all of it. On a Button it truncates the label and keeps the icons. The Vapor build exports it from `vael-ui/vapor`.',
    installNames: ['vTruncate'],
    value: [
      {
        name: 'number',
        type: 'number',
        description: 'Short for `tail`: `v-truncate.middle="12"` keeps the last 12 characters.',
      },
      {
        name: 'tail',
        type: 'number',
        description:
          "`.middle`: characters kept after the ellipsis. Default: a file's extension and the 4 characters before it (`l-v2.pdf`), or the last 8.",
      },
      {
        name: 'speed',
        type: 'number',
        description:
          '`.marquee`: pixels per second. Default `60`. Text that would take more than 4 seconds shows in the tooltip instead.',
      },
      {
        name: 'delay',
        type: 'number',
        description: '`.marquee`: seconds before it starts. Default `0.8`.',
      },
      {
        name: 'fade',
        type: 'string',
        description: "`.marquee`: width of the fade at a cut edge. Default `'1em'`.",
      },
      {
        name: 'false',
        type: 'boolean',
        description: 'Turns it off and removes everything it added.',
      },
    ],
    modifiers: [
      {
        name: '.middle',
        type: '—',
        description: 'Cuts the middle and keeps the end, for file names, paths and IDs.',
      },
      {
        name: '.marquee',
        type: '—',
        description:
          'Slides the cut part into view on hover or focus, and back when it ends. Add `.middle` to rest on a middle ellipsis.',
      },
      {
        name: '.tooltip',
        type: '—',
        description:
          'Shows cut text whole in a tooltip on hover or keyboard focus. Needs one `<TooltipHost />` at the root of your app.',
      },
    ],
    sections: [
      {
        id: 'tooltip',
        title: 'The tooltip',
        body: "Add `.tooltip` to show cut text whole on hover or keyboard focus: `v-truncate.tooltip`, `v-truncate.middle.tooltip`. A `.marquee` that can't slide (text that needs more than 4 seconds, reduced motion, `motion: false`) shows it without the modifier. In a palette or combobox, resting on a row with the arrow keys shows it too, and typing hides it. Text that fits and touch show nothing. Your own `v-tooltip` or `title` on the text or its control replaces it. Screen readers already read the whole text, so the tooltip isn't added to its description. It needs one `<TooltipHost />` at the root of your app; without one, development warns once.",
      },
      {
        id: 'which',
        title: 'Which one to use',
        body: 'End the text when its start says what it is: a title, a name. Cut the middle when the end does: `invoice-2026-03-final.pdf` and `invoice-2026-03-draft.pdf` look the same with their ends cut. Add the marquee to a label that must stay on one line, such as a tab. If a second line fits, wrap instead.',
      },
      {
        id: 'when',
        title: 'When the marquee plays',
        body: 'On hover or keyboard focus, after `delay`. It holds at the end until the pointer or focus leaves, then slides back. In a palette or combobox, the row the arrow keys are on counts as focused. On a phone, selecting the control (`aria-selected`, `aria-current`, `aria-pressed`) slides it once. It never hurries: text that needs more than 4 seconds at `speed` shows the tooltip instead, and so does any cut text with reduced motion or `motion: false`.',
      },
      {
        id: 'defaults',
        title: 'Defaults for an area',
        body: 'Every option but `tail` has a CSS variable. A value on the element wins.',
        code: `.sidebar {
  --ui-truncate-speed: 80;
  --ui-truncate-delay: 0.5;
  --ui-truncate-fade: 0.75em;
}`,
      },
      {
        id: 'no-room',
        title: "When it doesn't truncate",
        body: 'Text truncates only in a box narrower than it. Grid tracks and flex items grow to fit their content, so give the column `minmax(0, 1fr)` or the flex item `min-width: 0`.',
        code: `.files {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}`,
      },
    ],
  },
  vHoverIndicator: {
    label: 'v-hover-indicator',
    description:
      "Gives your own list the hover highlight vael-ui's lists have: one highlight that slides to the row under the pointer, or to the row with keyboard focus, instead of each row changing color on its own. It adds the highlight element and the positioning itself. Touch doesn't move it, as with hover styles. It follows a ConfigProvider's `indicator` and `motion`, so a spring or `motion: false` applies here too. The highlight is the list's first child, so a `:first-child` rule for your rows needs `:first-of-type` or a class instead. The Vapor build exports its own version under the same name from `vael-ui/vapor`.",
    installNames: ['vHoverIndicator'],
    value: [
      {
        name: 'string',
        type: 'string',
        description:
          "A CSS selector for the rows, such as `v-hover-indicator=\"'.row'\"`. Rows that are disabled don't get the highlight.",
      },
      {
        name: 'itemSelector',
        type: 'string',
        description: 'The same selector, in the object form.',
      },
      {
        name: 'over',
        type: 'boolean',
        description:
          'Draws the highlight as a see-through tint over the rows instead of behind them, for rows with a solid background. Set the tint with `--ui-indicator-over-bg`. Same as the `.over` modifier.',
      },
      {
        name: 'orientation',
        type: "'vertical' | 'horizontal'",
        description:
          "`'horizontal'` for items side by side, such as a row of tabs. Default `'vertical'`.",
      },
      {
        name: 'scope',
        type: 'string',
        description:
          'A row counts only when its nearest match for this selector is the list itself, so a list nested inside another keeps its own rows.',
      },
      {
        name: 'scroller',
        type: 'boolean',
        description:
          "The list scrolls, and the highlight scrolls with its rows. Unset, it checks the list's own overflow.",
      },
      {
        name: 'group',
        type: 'string',
        description:
          'Lists with the same group hand the highlight over: moving the pointer from one to the next, it slides across instead of fading out and in.',
      },
      {
        name: 'class',
        type: 'string',
        description:
          'A class of your own on the highlight element. In a component with scoped styles, style it with `:deep(.your-class)`, since the directive creates the element.',
      },
      {
        name: 'enabled',
        type: 'boolean',
        description:
          '`false` hides the highlight and stops it following the pointer, such as while a row is being dragged. A value of `false` removes it instead.',
      },
    ],
    modifiers: [
      {
        name: '.over',
        type: '—',
        description: 'Sets `over`.',
      },
    ],
  },
  vDraggable: {
    label: 'v-draggable',
    description:
      "Lets you reorder a container's children by dragging them: tabs, files or any plain array, without the full `<Sortable>` component. It runs the same engine as `<Sortable>` and `Tree`, so the motion and drag preview match. Rows are tracked by position, so there's no keyboard support and no screen reader announcements; use `<Sortable>` when you need those. It only reorders: to move one element freely and decide where it lands when you let go (a card, a toast, a dialog), use `useDrag`. While you drag, the grabbed element floats as a preview and the original hides in place, with no styling from you.",
    installNames: ['vDraggable'],
    value: [
      { name: 'T[]', type: 'T[]', description: 'The array itself, reordered in place on drop.' },
      { name: 'items', type: 'T[]', description: 'The array to reorder.' },
      {
        name: 'axis',
        type: "'x' | 'y'",
        description:
          "The axis items reorder along: `'y'` for a column, `'x'` for a row. Default `'y'`. When the items wrap onto more lines (a card grid), they reorder in reading order and make room slot by slot, on either axis.",
      },
      {
        name: 'handle',
        type: 'string',
        description:
          'A CSS selector for the grab area inside each child. Default: the whole child.',
      },
      {
        name: 'touchDragDelay',
        type: 'number',
        description:
          'How long a touch must hold a child still before a drag starts, in ms. Set it only when a child is also tappable for something else. Mouse and pen are unaffected. Default `0`.',
      },
      { name: 'disabled', type: 'boolean', description: 'Turns off dragging.' },
      {
        name: 'onReorder',
        type: '(from: number, to: number) => void',
        description:
          'Fires on a committed drop with the old and new index. Items have no stable key here, so the index is the only way to identify the moved item.',
      },
      {
        name: 'group / groupId',
        type: 'SortableGroupHandle / string | number',
        description:
          'Shares drag sessions with other lists (`v-draggable` or `useSortable()`) that get the same handle from `useSortableGroup()`. Items can then move between them. Without a `groupId`, it assigns one.',
      },
    ],
  },
}
