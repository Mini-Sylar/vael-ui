#!/usr/bin/env node
// Run after `pnpm build`. The CSS engine ships with the components that open and close; the runtime
// (hooks, steps), the morph kit and the states player load only when used. Fails if Dialog or Button
// starts loading any of those up front, if Button picks up the CSS engine, or if anything outgrows
// its budget.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const dist = join(dirname(fileURLToPath(import.meta.url)), '../ui/dist')
// Measured sizes plus a little headroom: a budget catches regressions, it is not a target. Raise
// one only for a deliberate, measured change, and say why here.
// up front 2.5 → 7 KB (2026-10-22): the CSS engine is bundled; lazily, the first open waited ~1s on
// slow 3G. Runtime and morph stay lazy.
// button / states (2026-10-22): `states` on Button, Input, Accordion. Button carries only the check
// for whether states are customised; the player and its listeners load when they are.
// Re-baselined 2026-10-22 when sizes moved to compressed-together (they had been per file).
// up front 6 → 6.5 KB (2026-10-22): `presence` is counted now (Dialog always loaded it, from a chunk
// this check didn't recognise), plus late appearances (`appear`, `joined`): +0.3 KB on all of Dialog.
// linked (2026-10-22): `linked` loads with its own chunk, 1.5 KB, plus values and timing (shared with
// the runtime and the states player).
// button 1 → 1.25 KB (2026-10-22): every component's appearance (`initial`), `parts` on its ref
// and its own timing as tokens (RFC 3.4, 3.7) live in useStateMotion; their work loads lazily
// (appearance with its batch, the tokens with the states player). Measured: 1219 B.
// runtime 5 → 5.05 KB (2026-10-22): dev warnings are guarded with `process.env.NODE_ENV` so an
// app's bundler drops them and their messages; the guards themselves stay in these files.
// Trim (2026-10-22): up front 7 → 6.85 KB and button 1.25 → 1.05 KB. The morph's orchestration
// (hiding the source, opening, closing) moved from the CSS engine into the morph chunk, so only a
// component that morphs pays for it: morph 1.25 → 1.45 KB. useStateMotion's states merge and its
// appearance work moved into their lazy chunks. In a Vite app (Vue external, gzipped), up front:
// Switch 4.5 KB, Button 6.6 KB, Dialog 16.6 KB, each component and everything it needs.
// up front 6.5 → 6.75 KB (2026-10-22): swap, resize, swap direction, select targets, the morph
// mirror and ready, and late arrivals the runtime plays, against `after` chains and reverse exits
// moved to the runtime (−0.3 KB). A byte pass follows the showcase.
// up front 6.75 → 7 KB (2026-10-22): hidden tabs finish at once, a morph cross-fades with its
// source (open and close), `background-color` in the CSS engine, the swap's synchronous step-out,
// the dev trace hook (the inspection itself is a dev-only chunk). The stress pass's byte shedding
// aims to win this back under 6.75 KB.
// morph 1 → 1.25 KB (2026-10-22): the panel takes the trigger's colour, cross-fades when the trigger
// stays, and carries `layoutId` pairs (a label) between the two. Loaded only by morphing components.
// runtime 5.05 → 5.15 KB, states 3.8 → 3.9 KB (2026-10-23): a plain number in motion values means
// px, or degrees for `rotate` (`width: 100`, `strokeDashoffset: 1`); before, it went in unitless and
// silently didn't animate. Measured +93 B and +94 B; the code is inlined in each lazy chunk.
// up front 6.85 → 7.3 KB, runtime 5.15 → 5.5 KB, morph 1.45 → 1.5 KB, states 3.9 → 4.1 KB
// (2026-10-23): the showpiece parity pass. A replay starts over; reopening mid-close turns around
// from where a replaced panel was; clip wipes to and from none; `color`; a fade keeps your
// duration; each element's own delay and look under one name; `exit: false`; appearances you time
// aren't capped; a `layoutId` starts where it was painted; an icon's <svg> leaves; keyframe arrays,
// exits from `auto` and custom properties in the runtime; per-value timing and springs in states.
// Measured 7411, 5556, 1501 and 4143 B.
// runtime 5.5 → 5.8 KB, states 4.1 → 4.9 KB, button 1.05 → 1.2 KB, linked 2.6 → 2.7 KB
// (2026-10-23): the motion basics. Keyframes take `times`, an easing per step and `repeat` (loops
// that stop with their state); each element of a repeated part plays its own states (Stepper,
// Dock, OtpInput cells) with its own pointer; `animate` holds a look and `progress` scrubs it;
// a component's `replay` and `appear: false` (the watch is on every state component, so Button
// pays ~100 B). Measured 5871, 4925, 1177 and 2705 B.
// states 4.9 → 5.2 KB (2026-10-23): a hover that moves its element off a still cursor holds until
// the cursor leaves the element's resting box, instead of flickering on and off. Measured 5228 B.
// runtime 5.8 → 6.2 KB (2026-10-23): an engine (GSAP, motion) reversed mid-way carries on from
// what's on screen, on the same element or on a part Vue replaced as it reopened. Measured 6262 B.
// up front 7.3 → 7.65 KB, runtime 6.2 → 6.35 KB, states 5.2 → 5.8 KB, morph 1.5 → 1.55 KB, linked
// 2.7 → 2.75 KB (2026-10-24): springs by name wherever a spring goes (a keyframe step included),
// tokens by name, built-in entrances and modifiers on v-animate, stagger words, `states` on
// v-animate, `appear: 'later'`, `after` and `steps` among elements that appear together, a delay
// before layout slides, and loops that change speed in place. The names live apart from the spring
// compiler, so a Button pays ~90 B. Measured 7798, 6458, 5906, 1563 and 2795 B.
// up front 7.65 → 7.7 KB (2026-10-25): a replay that cuts another short keeps what Vue's :style set
// meanwhile, and puts back only once. Measured 7868 B.
// up front 7.7 → 7.85 KB (2026-10-25): no edge-hover jitter (a growing box keeps what already
// showed past it), an element's own transitions keep running while the engine plays, and a replay
// under reduced motion doesn't fade in from nothing, and a leaving element placed by its own CSS
// (absolute) follows its container. Measured 8030 B.
// up front 7.85 → 7.9 KB, runtime 6.35 → 6.4 KB, linked 2.75 → 2.8 KB (2026-10-25): content
// without its own exit leaves with its closing panel, as it looks; `appear: 'later'` counts from a
// panel's opening; sizes ride springs. Measured 8069, 6512 and 2822 B.
// up front 7.9 → 8 KB, states 5.8 → 5.9 KB (2026-10-25): a token named inside a component given
// its own timing means the theme's (names resolve through --ui-theme-*, which a retimed component
// keeps), and durations given as plain strings read right. Measured 8146 and 6037 B.
// states 5.9 → 6.2 KB (2026-10-25): a state's `onFinish` runs once its animation has played on every
// part (once for a repeated part), at once when nothing plays, never for a loop or a state that
// turned off first. Only components given custom states load this chunk. Measured 6307 B.
// up front 8 → 8.15 KB (2026-10-25): `v-animate`'s `onFinish` runs once that element's entrance
// has played, inside a component's opening or on its own, and at once when nothing plays.
// Measured 8295 B.
// up front 8.15 → 8.45 KB, runtime 6.4 → 6.5 KB, button 1.2 → 1.24 KB, states 6.2 → 6.5 KB
// (2026-10-25): `onAfterEnter` / `onAfterLeave` on components, list items, states and your elements
// (`v-animate`, `targets`), `onAfterSwap`, `onAfterMove`, `onRepeat` (its helper loads only when
// used), your elements' own `enter` / `leave` hooks, a state that turns on while the player loads
// still playing, and settled(el) waiting for motion code still on its way (counted in styleKey, no
// chunk of its own). Measured 8627, 6643, 1262 and 6651 B.
// up front 8.45 → 8.55 KB, runtime 6.5 → 7.1 KB, states 6.5 → 7.25 KB, linked 2.8 → 3.05 KB
// (2026-10-25): `repeatDelay` and `repeatType: 'mirror'` (a planner shared by the runtime and the
// states player, never loaded by components that don't repeat keyframes), 3D turns and skews,
// `pathLength` drawing and `null` keyframes in the shared keyframe code, `onStart`, and `inView`
// (its observer loads only when a look asks for it). Measured 8698, 7218, 7377 and 3085 B.
// up front 8.55 → 8.85 KB, runtime 7.1 → 7.35 KB, button 1.24 → 1.38 KB, states 7.25 → 7.3 KB,
// linked 3.05 → 3.1 KB (2026-10-26): the 0.5.0 motion challenge's fixes. Nothing paints at rest
// before its entrance while the code for it loads (a part's appearance, a handover to the
// runtime): Button's +150 B is that hold. Elements that join an open component together keep
// their `after` and `steps` (the timeline itself loads with the runtime), `inView` states wait for
// the entrance, `exitOrder: 'reverse'` covers parts, `scaleX` / `scaleY`, and a dev warning for a
// GSAP hook that wasn't returned. Measured 9013, 7506, 1392, 7433 and 3135 B.
// runtime 7.35 → 7.55 KB, states 7.3 → 7.6 KB (2026-10-26): `after` waits on an element already
// on the page, an overlay's `stagger` sequences its parts, a state's `replay` plays its keyframes
// again while it's on, and `v-animate`'s states take callbacks and `inView` its own viewport. All
// load only with the runtime or the states player. Measured 7683 and 7746 B.
// up front 8.85 → 9.05 KB (2026-10-26): what must be there when a component opens: an element's
// entry kept past its removal (its name's `onAfterLeave` runs for a row removed on its own), the
// names `after` can find on the page, an overlay's part `stagger` in the CSS engine, and `replay`
// redrawing `animate`'s keyframes. Measured 9244 B.
// up front 9.05 → 9.4 KB, states 7.6 → 7.85 KB (2026-10-26): `'center'` and `'edges'` stagger by
// where each element sits across a grid (measured once per group, needed as soon as an entrance
// starts), and `swap: 'wait'`, which notes what's leaving under each name for a page that waits.
// The states player shares the stagger code. Measured 9546 and 7978 B.
// up front 9.4 → 9.5 KB, states 7.85 → 7.95 KB (2026-11-05): `stagger: 'random'`, one shuffle per
// group in the shared stagger code. Measured 9663 and 8081 B.
// up front 9.5 → 9.6 KB, runtime 7.55 → 7.7 KB, states 7.95 → 8 KB, linked 3.1 → 3.15 KB
// (2026-11-11): springs settle to the pixel over a long move (a tolerance from the distance, in the
// shared timing), `appear: 'once'`, `after` waiting on a `layoutId` slide, and a layout place that
// remembers what it was measured against. Measured 9767, 7856, 8175 and 3193 B.
// runtime 7.7 → 7.75 KB (2026-11-11): a reopen mid reverse-close stops the stages still to
// come, and a hook whose promise rejects finishes at once. Measured 7897 B.
// up front 9.6 → 9.7 KB, states 8 → 8.05 KB (2026-11-11): server-shown entrances never replay on
// hydration, RTL in the first paint, one shared v-show observer, a provider walk per owner, quiet
// attributes skipped by the layout and size observers, pixel-true CSS-engine springs; a repeated
// part listens again when its states change. Measured 9913 and 8203 B.
// runtime 7.75 → 7.8 KB, states 8.05 → 8.15 KB (2026-11-18): no code change. The same source builds
// 40 and 76 B larger after the toolchain update (rolldown 1.2.16 → 1.2.19, unplugin-vue 8.0.1).
// Measured 7937 and 8279 B.
// runtime 7.8 → 8.05 KB, states 8.15 → 8.4 KB, linked 3.15 → 3.4 KB (2026-11-18): keyframe lists
// of different lengths each spread over the whole run (`rotate: [-25, 0, 25]` next to five opacity
// keyframes turned 25° halfway), in the keyframe builder all three share. Measured 8198, 8545 and 3454 B.
// button 1.38 → 1.4 KB (2026-11-18): an `exit` function may return `false` to leave at once, read
// by the check that decides whether CSS can play a look. Measured 1415 B.
// up front 9.7 → 9.75 KB (2026-11-18): an exit carries on at the speed its element was moving (a
// throw, a live value), and an entrance that ends hands live values back their own. Measured 9955 B.
// states 8.4 → 8.45 KB (2026-11-25): the spring lookup moves out of every component's up-front
// code into the wiring that loads only once a component's motion is customised, so Button, Switch,
// Input and the rest each ship about 115 B less; the states chunk is counted with it.
// upFront +8 B (2026-11-29): an overlay mounted closed with forceMount skips its hidden enter, so
// its first open plays.
// states 8.45 → 8.9 KB (2026-12-03): `'::before'` and `'::after'` in states and held looks play on
// the element's pseudo-elements; the rule that holds their end loads on its own when one is named.
// Only components and elements given custom states load this chunk. Measured 9086 B.
// states 8.9 → 9.3 KB (2026-12-03): keyframes in a state hold their last frame while it's on and
// ease back when it ends, after playing to their end. Measured 9462 B.
// runtime 8.05 → 8.35 KB (2026-12-07): x and y timed apart add onto one `translate` instead of
// moving through `transform`, where a scale or rotate of the element bent the path. Its helpers
// sit in their own module, so linked and states don't load them. Measured 8540 B.
// upFront +32 B (2026-12-12): a closed Select or Combobox holds its panel motion's watchers until
// the first touch or open (`later` in useComponentMotion): fewer effects per closed field.
// Measured 10019 B.
// up front 9.8 → 10.15 KB (2026-12-23): elements that start or leave together are all read, then all
// written, with one style pass and one look at what's playing: a 400-cell staggered grid starts in
// 28 ms, from 255, and 400 rows leave in 40, from 78. Measured 10340 B.
// up front 10.15 → 10.35 KB, morph 1.55 → 1.7 KB (2026-12-23): a long stagger shares its wave evenly
// among what's on screen, and a morph's clip rests past the panel's own shadow. Measured 10537 and 1716 B.
// morph 1.7 → 2.9 KB (2026-12-25): a shared edge stays put while the shadow comes in, and a morph
// reopened mid-close goes on from there. Only a component that morphs loads it. Measured 2908 B.
// up front 10.35 → 10.6 KB, runtime 8.35 → 8.4 KB, linked 3.4 → 3.45 KB (2026-12-23): Safari plays a
// spring's linear() on the page's thread, at 60 frames a second. This is the check that hands it to
// smoothSpring.ts, which only Safari loads, and which plays it at 120. Measured 10822, 8564 and 3498 B.
// runtime 8.4 → 8.5 KB (2026-12-25): x and y keep to their own axis when one plays keyframes, on the
// way in too.
// runtime 8.5 → 8.6 KB, linked 3.45 → 3.5 KB (2026-12-25): x and y with the same timing of their own
// share one run, and timed apart the second adds onto the first (one used to hide the other).
// morph 2.9 → 3.15 KB (2026-12-27): the panel and its clip keep one clock in Chrome, and the shadow
// fades in as the panel lands. Only a component that morphs loads it. Measured 3139 B.
// up front 10.4 → 10.42 KB, morph 3.15 → 3.3 KB (2026-12-27): a morph's content stays in the box's
// corner as it closes, and what the button and the panel share goes home as one. Measured 10653 and
// 3341 B.
// up front 10.6 → 10.4 KB, runtime 8.6 → 8.85 KB (2026-12-27): the book of names `after` and `swap` read
// moved to its own chunk, loaded by what uses names. Measured 10551 and 9056 B.
// up front 10.42 → 10.45 KB, morph 3.3 → 3.63 KB (2026-12-27): what a button and its panel share takes
// its match's size too, and one still on a trip of its own is caught where it shows. Measured 10691
// and 3699 B.
// up front 10.45 → 10.47 KB (2026-12-27): the engine tells its own looks from an element's own styles
// by what the browser stored. Measured 10704 B.
// morph 3.63 → 3.85 KB (2026-12-27): a box whose content is on its way through shows no scrollbars.
// Measured 3934 B.
// morph 3.85 → 4.05 KB (2026-12-27): in Safari the panel's move goes by its clip's clock, frame by
// frame. Measured 4122 B.
const BUDGET = {
  upFront: 10.47 * 1024,
  runtime: 8.85 * 1024,
  morph: 4.05 * 1024,
  button: 1.4 * 1024,
  states: 9.3 * 1024,
  linked: 3.5 * 1024,
}

// Every chunk a file pulls in statically.
function closure(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return seen
  seen.add(file)
  for (const [, rel] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*"(\.[^"]+\.js)"/g))
    closure(normalize(join(dirname(file), rel)), seen)
  return seen
}
// Compressed together, as an app's bundle ships them (per-file gzip overcounts small chunks).
const gz = (files) => gzipSync(Buffer.concat([...files].map((f) => readFileSync(f)))).length
const isMotion = (f) =>
  /[\\/]motion[\\/]|(?:^|[\\/])(?:ids|presence|runner|linked|css|engine|schedule|warn|size|list|playable|targets|values|useComponentMotion|useStateMotion|states|context|morph|springEasing|springStep|ease)[-.]/.test(
    f,
  )
const chunk = (name) => readdirSync(dist).find((f) => new RegExp(`^${name}-.*\\.js$`).test(f))

const dialog = closure(join(dist, 'components/Dialog/Dialog.js'))
const upFront = [...dialog].filter(isMotion)
const failures = []
for (const lazy of ['runner', 'morph', 'linked']) {
  if (!chunk(lazy)) failures.push(`no ${lazy} chunk: it is no longer split out`)
  if (upFront.some((f) => new RegExp(`(?:^|[\\\\/])${lazy}-[^/\\\\]*\\.js$`).test(f)))
    failures.push(`Dialog loads ${lazy} up front: keep it behind its loader`)
}
const button = closure(join(dist, 'components/Button/Button.js'))
const buttonMotion = [...button].filter(isMotion)
const named = (files, name) => files.some((f) => basename(f).startsWith(`${name}-`))
if (!chunk('states')) failures.push('no states chunk: the states player is no longer split out')
for (const lazy of ['states', 'runner', 'morph', 'css'])
  if (named(buttonMotion, lazy)) failures.push(`Button loads ${lazy} up front`)
if (named(upFront, 'states')) failures.push('Dialog loads the states player up front')
const beyond = (file, base = dialog) =>
  file ? gz([...closure(join(dist, file))].filter((f) => !base.has(f))) : 0
const sizes = {
  upFront: gz(upFront),
  runtime: beyond(chunk('runner')),
  morph: beyond(chunk('morph')),
  button: gz(buttonMotion),
  states: beyond(chunk('states'), button),
  linked: beyond(chunk('linked')),
}
for (const [name, size] of Object.entries(sizes))
  if (size > BUDGET[name]) failures.push(`motion ${name} ${size} B gz > ${BUDGET[name]} B`)

if (failures.length) {
  console.error(`Motion size check failed:\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
const kb = (n) => `${(n / 1024).toFixed(1)} KB`
console.log(
  `OK: motion costs Dialog ${kb(sizes.upFront)} gz up front (the CSS engine included), Button ${kb(sizes.button)}; on demand, the runtime ${kb(sizes.runtime)}, morph ${kb(sizes.morph)}, states ${kb(sizes.states)}, linked ${kb(sizes.linked)}.`,
)
