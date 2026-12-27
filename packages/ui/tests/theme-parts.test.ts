import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import * as ui from '../src/index'
import ThemedPartsFixture from './fixtures/ThemedPartsFixture.vue'
import { REGISTRY } from '../src/theme/generated/registry'
import { componentCss } from '../src/themeParts'
import { generateThemeCss } from '../src/theme'
import type { UiTheme } from '../src/theme'

const el = (id: string) => document.querySelector(`[data-testid="${id}"]`)!
const style = (id: string, pseudo?: string) => getComputedStyle(el(id), pseudo)

async function mount(theme: UiTheme, inner?: UiTheme, css = true) {
  const screen = await render(ThemedPartsFixture, { props: { theme, inner } })
  await vi.waitFor(() => expect(document.querySelector('[data-ui-theme]')).not.toBeNull())
  // The part styling is its own chunk: it lands once it has loaded.
  if (css)
    await vi.waitFor(() =>
      expect(document.querySelector('body style')?.textContent ?? '').toContain('.ui-'),
    )
  return screen
}

test('a part is styled by its name, and a card outside the provider is left alone', async () => {
  const screen = await mount({ card: { root: { outline: '3px solid rgb(1, 2, 3)' } } })
  expect(style('card').outlineColor).toBe('rgb(1, 2, 3)')
  expect(style('outside-card').outlineStyle).not.toBe('solid')
  await screen.unmount()
})

test('a variant is keyed by the component’s own prop value', async () => {
  const screen = await mount({
    button: { variant: { secondary: { root: { color: 'rgb(9, 8, 7)' } } } },
  })
  expect(style('secondary').color).toBe('rgb(9, 8, 7)')
  expect(style('primary').color).not.toBe('rgb(9, 8, 7)')
  await screen.unmount()
})

test('a button’s background lands on the layer that paints it', async () => {
  const screen = await mount({
    button: { variant: { primary: { root: { background: 'rgb(10, 20, 30)' } } } },
  })
  await vi.waitFor(() =>
    expect(style('primary', '::before').backgroundColor).toBe('rgb(10, 20, 30)'),
  )
  expect(style('secondary', '::before').backgroundColor).not.toBe('rgb(10, 20, 30)')
  await screen.unmount()
})

test('a state is the component’s own: a checked switch’s track', async () => {
  const screen = await mount({ switch: { track: { checked: { background: 'rgb(5, 6, 7)' } } } })
  const track = () =>
    getComputedStyle(
      document.querySelector('[data-testid="switch"] .ui-switch-track, .ui-switch-track')!,
    )
  await vi.waitFor(() => expect(track().backgroundColor).toBe('rgb(5, 6, 7)'))
  await screen.unmount()
})

test('a Dialog panel, which Teleports out of the provider, is still styled', async () => {
  const screen = await mount({ dialog: { panel: { outline: '3px solid rgb(9, 8, 7)' } } })
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())
  expect(getComputedStyle(document.querySelector('.ui-dialog-panel')!).outlineColor).toBe(
    'rgb(9, 8, 7)',
  )
  await screen.unmount()
})

test('a nested provider styles its own cards, and the outer one still reaches in', async () => {
  const screen = await mount(
    { card: { root: { outline: '2px solid rgb(1, 1, 1)' } } },
    { card: { root: { outlineColor: 'rgb(2, 2, 2)' } } },
  )
  await vi.waitFor(() => expect(el('inner-card')).not.toBeNull())
  expect(style('card').outlineColor).toBe('rgb(1, 1, 1)')
  expect(style('inner-card').outlineColor).toBe('rgb(2, 2, 2)')
  await screen.unmount()
})

test('a value that could close the block, or load something, is left out and named', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  // Every value is dropped, so nothing is written and there is no scope to wait for.
  const theme: UiTheme = {
    card: {
      root: {
        background: 'red; } body { display: none',
        backgroundImage: 'url(https://example.invalid/x.png)',
      },
    },
  }
  const screen = await render(ThemedPartsFixture, { props: { theme } })
  await vi.waitFor(() =>
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('theme.card.root.background')),
  )
  expect(getComputedStyle(document.body).display).not.toBe('none')
  expect(style('card').backgroundImage).toBe('none')
  warn.mockRestore()
  await screen.unmount()
})

test('a part name that could add a rule of its own is left out', () => {
  const evil = 'x,*{}input[value^=a]{background:url(https://example.invalid/a)}.y'
  const theme = {
    button: {
      [evil]: { color: 'red' },
      variant: { ghost: { [evil]: { color: 'red' } } },
      root: { color: 'blue' },
    },
  }
  const css = componentCss(theme, '[data-ui-theme~="a"]', () => {}).join('\n')
  expect(css).not.toContain('input[value')
  expect(css).not.toContain('url(')
  expect(css).toContain('color: blue')
})

test('a shared theme’s colours, vars and dark values cannot load anything or open a block', async () => {
  const beacon = 'url(https://example.invalid/b)'
  const theme = {
    primary: '#0a7d4f',
    surface: beacon,
    textMuted: 'rgb(0 0 0',
    vars: { '--well': beacon, '--ok': '#eee' },
    dark: { background: beacon, vars: { '--well': `image-set(${beacon})` } },
    card: { root: { color: 'red' } },
  } as UiTheme
  const screen = await mount(theme)
  const css = [...document.querySelectorAll('style[data-ui-style]')]
    .map((s) => s.textContent)
    .join('\n')
  expect(css).not.toMatch(/url\(|image-set\(|rgb\(0 0 0[^)]/)
  expect(css).toContain('--ok')
  await screen.unmount()
  // Called on its own, it leaves them out too.
  const direct = generateThemeCss({ primary: beacon, radius: '4px; } body {', fontSize: '15px' })
  expect(direct).not.toMatch(/url\(|body/)
  expect(direct).toContain('15px')
})

test('a state named after a media feature becomes that media query', () => {
  const css = componentCss(
    { card: { root: { reducedTransparency: { backdropFilter: 'none' } } } },
    '[data-ui-theme~="a"]',
    () => {},
  ).join('\n')
  expect(css).toContain('@media (prefers-reduced-transparency: reduce)')
  expect(css).toContain('backdrop-filter: none')
})

test('a typo in a part, a state, a variant or a property fails the type check', () => {
  // These lines are the test: vue-tsc rejects each one, so each carries an expected error.
  const themes: UiTheme[] = [
    // @ts-expect-error not a part of Button
    { button: { rooot: { color: 'red' } } },
    // @ts-expect-error not a state of Button
    { button: { root: { hoover: { color: 'red' } } } },
    // @ts-expect-error not a Button variant
    { button: { variant: { primry: { root: { color: 'red' } } } } },
    // @ts-expect-error not a CSS property
    { button: { root: { colour: 'red' } } },
    // @ts-expect-error Card has no variants
    { card: { variant: { elevated: { root: { color: 'red' } } } } },
    // @ts-expect-error Tabs never has `checked`
    { tabs: { item: { checked: { color: 'red' } } } },
    // @ts-expect-error a Select option's `selected` is in the panel, its trigger is not
    { select: { trigger: { selected: { color: 'red' } } } },
  ]
  expect(themes).toHaveLength(7)
  // States a part reaches through another element type-check: the current step, any part's hover.
  const fine: UiTheme = {
    stepper: { step: { current: { color: 'red' } } },
    card: { root: { hover: { color: 'red' } } },
  }
  expect(fine).toBeTruthy()
})

test('a size and a variant on the same part: the variant wins, as in the components’ CSS', () => {
  const css = componentCss(
    {
      button: {
        variant: { primary: { root: { color: 'rgb(1, 1, 1)' } } },
        size: { sm: { root: { color: 'rgb(2, 2, 2)' } } },
      },
    },
    '[x]',
    () => {},
  ).join('\n')
  expect(css.indexOf('rgb(2, 2, 2)')).toBeLessThan(css.indexOf('rgb(1, 1, 1)'))
})

test('a literal colour in a state or a longhand is named too; black and white scrims are not', () => {
  const warn = vi.fn()
  componentCss(
    {
      dataTable: { tr: { selected: { background: '#f5f0ff' } } },
      card: { header: { borderBottomColor: 'rgb(200 180 255)' } },
      dialog: { overlay: { background: 'rgb(0 0 0 / .4)' }, panel: { outlineColor: 'white' } },
      button: { root: { background: 'linear-gradient(to right, black, #fff8)' } },
    },
    '[x]',
    warn,
  )
  const named = warn.mock.calls.map(([m]) => String(m).split(':')[0])
  expect(named).toEqual([
    'theme.dataTable.tr.selected.background',
    'theme.card.header.borderBottomColor',
  ])
})

test('a part’s use runs on its element once, and its cleanup runs when the provider goes', async () => {
  const cleanup = vi.fn()
  const use = vi.fn((_el: HTMLElement) => cleanup)
  const screen = await mount({ card: { root: { use } } }, undefined, false)
  await vi.waitFor(() => expect(use).toHaveBeenCalledTimes(1))
  // The card outside the provider is not touched.
  expect(use.mock.calls[0]![0]).toBe(el('card'))
  expect(cleanup).not.toHaveBeenCalled()
  await screen.unmount()
  expect(cleanup).toHaveBeenCalledTimes(1)
})

test('use reaches a teleported Dialog panel', async () => {
  const use = vi.fn()
  const screen = await mount({ dialog: { panel: { use } } }, undefined, false)
  await vi.waitFor(() => expect(use).toHaveBeenCalled())
  expect((use.mock.calls[0]![0] as HTMLElement).classList.contains('ui-dialog-panel')).toBe(true)
  await screen.unmount()
})

test('a themed button fill keeps a hover and a press of its own, unless you write them', () => {
  const css = (theme: UiTheme) =>
    componentCss(theme as Record<string, unknown>, '[x]', () => {}).join('\n')
  const filled = css({ button: { root: { background: 'red' } } })
  expect(filled).toMatch(/:hover[^{]*:not\(:disabled\)::before \{ filter: brightness\(0.94\) \}/)
  expect(filled).toMatch(/:active[^{]*:not\(:disabled\)::before \{ filter: brightness\(0.88\) \}/)
  const written = css({ button: { root: { background: 'red', hover: { background: 'blue' } } } })
  expect(written).not.toContain('brightness(0.94)')
  expect(css({ button: { root: { color: 'red' } } })).not.toContain('brightness')
})

test('a large radius rounds a checkbox, but never into a circle', async () => {
  const screen = await mount({ radius: '20px' }, undefined, false)
  const box = document.querySelector('.ui-checkbox-box') as HTMLElement
  await vi.waitFor(() => expect(box.offsetWidth).toBeGreaterThan(0))
  // A clamped radius reads back as its `min()`; an unclamped one as a plain 13px on an 18px box.
  const radius = getComputedStyle(box).borderTopLeftRadius
  expect(
    radius.includes('min(') ||
      radius.includes('%') ||
      parseFloat(radius) <= box.offsetWidth * 0.25 + 0.01,
  ).toBe(true)
  await screen.unmount()
})

test('a teleported part is matched on its own, not inside its trigger', () => {
  const css = componentCss({ select: { panel: { background: 'red' } } }, '[x]', () => {}).join('\n')
  expect(css).toMatch(
    /^\.ui-select-panel:not\([^{]*\):is\(\[x\], \[x\] \*\) \{ background: red \}$/,
  )
  expect(css).not.toContain('.ui-select-trigger .ui-select-panel')
})

test('a part’s dark styles land under the page’s dark hooks and a dark section, after its light ones', () => {
  const css = componentCss(
    { tabs: { indicator: { background: 'white', dark: { background: 'black' } } } },
    '[x]',
    () => {},
  ).join('\n')
  expect(css).toContain(
    ":where(:root[data-theme='dark']) .ui-tabs-indicator:is([x], [x] *):where(:not([data-ui-theme~='light'], [data-ui-theme~='light'] *)) { background: black }",
  )
  expect(css).toContain(
    "@media (prefers-color-scheme: dark) { :where(:root:not([data-theme='light'])) .ui-tabs-indicator:is([x], [x] *):where(:not(",
  )
  expect(css).toContain(
    ".ui-tabs-indicator:is([x], [x] *):where(:is([data-ui-theme~='dark'], [data-ui-theme~='dark'] *):not(",
  )
  expect(css.indexOf('background: white')).toBeLessThan(css.indexOf('background: black'))
})

test('a variant can turn the base part’s use off for its own buttons', async () => {
  const use = vi.fn()
  const screen = await mount(
    { button: { root: { use }, variant: { secondary: { root: { use: false } } } } },
    undefined,
    false,
  )
  await vi.waitFor(() => expect(use).toHaveBeenCalled())
  const touched = use.mock.calls.map(([el]) => el as HTMLElement)
  expect(touched).toContain(el('primary'))
  expect(touched).not.toContain(el('secondary'))
  await screen.unmount()
})

test('a variant’s style beats its base part’s dark style, as written', async () => {
  document.documentElement.setAttribute('data-theme', 'dark')
  const screen = await mount({
    button: {
      root: { color: 'rgb(1, 1, 1)', dark: { color: 'rgb(2, 2, 2)' } },
      variant: { secondary: { root: { color: 'rgb(3, 3, 3)' } } },
    },
  })
  await vi.waitFor(() => expect(style('primary').color).toBe('rgb(2, 2, 2)'))
  expect(style('secondary').color).toBe('rgb(3, 3, 3)')
  document.documentElement.removeAttribute('data-theme')
  await screen.unmount()
})

test('a literal colour with no dark value is named, once, unless the theme is one scheme only', () => {
  const warn = vi.fn()
  componentCss(
    { button: { variant: { secondary: { root: { background: '#c6f1ff' } } } } },
    '[x]',
    warn,
  )
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('button.variant.secondary.root.background'),
  )
  const quiet = vi.fn()
  componentCss(
    { button: { root: { background: 'var(--ui-muted)', color: '#111', dark: { color: '#eee' } } } },
    '[x]',
    quiet,
  )
  componentCss({ button: { root: { background: '#c6f1ff' } } }, '[x]', quiet, true)
  expect(quiet).not.toHaveBeenCalled()
})

test('a button’s fill and border colour go through its variables, so a class can still set them', () => {
  const css = componentCss(
    { button: { root: { background: 'red', borderColor: 'blue', boxShadow: 'none' } } },
    '[x]',
    () => {},
  ).join('\n')
  expect(css).toMatch(
    /\.ui-button:is\(\[x\], \[x\] \*\) \{ --ui-button-bg: red; --ui-button-border: blue \}/,
  )
  expect(css).toMatch(/::before \{ box-shadow: none \}/)
  expect(css).not.toMatch(/::before \{[^}]*background/)
})

test('a state can sit inside dark', () => {
  const css = componentCss(
    { button: { root: { dark: { color: 'white', hover: { background: 'blue' } } } } },
    '[x]',
    () => {},
  ).join('\n')
  expect(css).toMatch(
    /:where\(:root\[data-theme='dark'\]\) [^{]*:hover[^{]*\{ --ui-button-bg: blue \}/,
  )
  expect(css).toMatch(
    /@media \(prefers-color-scheme: dark\) \{[^\n]*:hover[^\n]*--ui-button-bg: blue/,
  )
  expect(css).not.toContain('hover: [object')
})

test('progress.track styles a bar’s track, not a ring’s box; ringTrack styles the ring', async () => {
  const screen = await mount({
    progress: {
      track: { boxShadow: 'rgb(1, 2, 3) 0px 0px 0px 4px' },
      ringTrack: { stroke: 'rgb(4, 5, 6)' },
    },
  })
  const track = (id: string) => el(id).querySelector<HTMLElement>('.ui-progress-track')!
  await vi.waitFor(() => expect(getComputedStyle(track('bar')).boxShadow).toContain('rgb(1, 2, 3)'))
  expect(getComputedStyle(track('ring')).boxShadow).toBe('none')
  const ring = el('ring').querySelector('.ui-progress-ring-track')!
  expect(getComputedStyle(ring).stroke).toBe('rgb(4, 5, 6)')
  await screen.unmount()
})

test('before and after style a part’s pseudo-elements, content filled in, states too', async () => {
  const screen = await mount({
    card: {
      root: {
        position: 'relative',
        '::before': { position: 'absolute', inset: 0, background: 'rgb(7, 7, 7)' },
        '::after': { content: '"★"', color: 'rgb(8, 8, 8)' },
        hover: { '::after': { color: 'rgb(9, 9, 9)' } },
      },
    },
  })
  await vi.waitFor(() => expect(style('card', '::before').backgroundColor).toBe('rgb(7, 7, 7)'))
  expect(style('card', '::before').content).toBe('""')
  expect(style('card', '::after').content).toBe('"★"')
  expect(style('card', '::after').color).toBe('rgb(8, 8, 8)')
  expect(document.querySelector('body style')!.textContent).toMatch(
    /:hover[^{]*::after \{[^}]*color: rgb\(9, 9, 9\)/,
  )
  // Not a property on the part itself.
  expect(document.querySelector('body style')!.textContent).not.toMatch(/[{;] ?(before|after):/)
  await screen.unmount()
})

test('a theme’s keyframes play on a part’s pseudo-element, by the name it gave them', async () => {
  const screen = await mount({
    keyframes: { shine: { from: { opacity: 0.2 }, to: { opacity: 0.8 } } },
    card: {
      root: {
        position: 'relative',
        '::after': { position: 'absolute', inset: 0, animation: 'shine 1s linear infinite paused' },
      },
    },
  })
  await vi.waitFor(() => expect(style('card', '::after').opacity).toBe('0.2'))
  expect(style('card', '::after').animationName).not.toBe('none')
  await screen.unmount()
})

test('two providers can use one keyframes name, each playing its own', async () => {
  const screen = await mount(
    {
      keyframes: { glow: { from: { opacity: 0.3 }, to: { opacity: 1 } } },
      card: { root: { animation: 'glow 1s paused' } },
    },
    {
      keyframes: { glow: { from: { opacity: 0.6 }, to: { opacity: 1 } } },
      card: { root: { animation: 'glow 1s paused' } },
    },
  )
  await vi.waitFor(() => expect(style('inner-card').opacity).toBe('0.6'))
  expect(style('card').opacity).toBe('0.3')
  await screen.unmount()
})

test('keyframes with a bad name, step or value are left out, and say so', () => {
  const warn = vi.fn()
  const css = componentCss(
    {
      keyframes: {
        'bad name': { to: { opacity: 1 } },
        pulse: { '50%': { opacity: 0.5 }, 'from}': { opacity: 0 }, to: { color: 'red}' } },
      },
    },
    '[x]',
    warn,
  ).join('\n')
  expect(css).toMatch(/@keyframes pulse-x \{ 50% \{ opacity: 0.5 \} \}/)
  expect(css).not.toContain('bad name')
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('keyframes.bad name'))
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('keyframes.pulse.from}'))
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('keyframes.pulse.to.color'))
})

test('a pseudo-element written without its colons says how to write it', () => {
  const warn = vi.fn()
  const css = componentCss(
    { card: { root: { after: { opacity: 1 } } } } as Record<string, unknown>,
    '[x]',
    warn,
  ).join('\n')
  expect(css).not.toContain('::after')
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("'::after'"))
})

test('a state can name a user setting: hover without motion', () => {
  const css = componentCss(
    {
      card: {
        root: { hover: { translate: '0 -2px', reducedMotion: { translate: 'none' } } },
      },
    },
    '[x]',
    () => {},
  ).join('\n')
  expect(css).toMatch(
    /@media \(prefers-reduced-motion: reduce\) \{ [^{]*\.ui-card[^{]*:hover[^{]*\{ translate: none \} \}/,
  )
  expect(css).not.toContain('reduced-motion: [object')
  expect(css.indexOf('translate: 0 -2px')).toBeLessThan(css.indexOf('translate: none'))
})

test('states win in a fixed order, whatever order the theme writes them in', () => {
  const css = componentCss(
    {
      tabs: {
        item: {
          disabled: { color: 'gray' },
          selected: { color: 'navy' },
          hover: { color: 'teal' },
          focus: { color: 'olive' },
        },
      },
    },
    '[x]',
    () => {},
  ).join('\n')
  const at = (colour: string) => css.indexOf(`color: ${colour}`)
  expect(at('teal')).toBeLessThan(at('olive'))
  expect(at('olive')).toBeLessThan(at('navy'))
  expect(at('navy')).toBeLessThan(at('gray'))
})

test('a dark state beats its light one, even written before it', () => {
  const css = componentCss(
    { card: { root: { dark: { hover: { color: 'white' } }, hover: { color: 'black' } } } },
    '[x]',
    () => {},
  ).join('\n')
  expect(css.indexOf('color: black')).toBeLessThan(css.indexOf('color: white'))
})

test('a field’s default variant is themed by its name, like any other', async () => {
  const { defineComponent, h } = await import('vue')
  const { ConfigProvider, Input, Textarea } = await import('../src')
  const theme = {
    input: { variant: { outline: { root: { outline: '3px solid rgb(4, 5, 6)' } } } },
    textarea: { variant: { outline: { root: { outline: '3px solid rgb(4, 5, 6)' } } } },
  } satisfies UiTheme
  const Fields = defineComponent(
    () => () =>
      h(ConfigProvider, { theme }, () => [
        h(Input, { 'aria-label': 'a' }),
        h(Input, { 'aria-label': 'b', variant: 'ghost' }),
        h(Textarea, { 'aria-label': 'c' }),
      ]),
  )
  const screen = await render(Fields)
  await vi.waitFor(() => {
    const [outline, ghost] = [...document.querySelectorAll('.ui-input')]
    expect(getComputedStyle(outline!).outlineColor).toBe('rgb(4, 5, 6)')
    expect(getComputedStyle(ghost!).outlineStyle).not.toBe('solid')
    expect(getComputedStyle(document.querySelector('.ui-textarea')!).outlineColor).toBe(
      'rgb(4, 5, 6)',
    )
  })
  await screen.unmount()
})

test('hover shows only where a pointer can hover, as the components’ own does; press is for everyone', () => {
  const rules = componentCss(
    {
      card: {
        root: {
          hover: { translate: '0 -2px', reducedMotion: { translate: 'none' } },
          active: { scale: '0.98' },
          dark: { hover: { color: 'white' } },
        },
      },
      button: { root: { background: 'red' } },
    },
    '[x]',
    () => {},
  )
  const HOVER = '@media (hover: hover) and (pointer: fine) { '
  // Every `:hover` selector sits right inside the query, the dark ones and the fill's shade too.
  const css = rules.join('\n')
  const hovers = css.match(/[^{}]*:hover[^{}]*\{/g)!
  expect(hovers.length).toBeGreaterThan(5)
  expect(css.split(HOVER).length - 1).toBe(hovers.length)
  // A dark prefix goes inside the query, where a selector can take it.
  expect(rules.some((r) => r.startsWith(`${HOVER}:where(:root[data-theme='dark'])`))).toBe(true)
  expect(rules.find((r) => r.includes(':active') && r.includes('scale'))).not.toContain('@media')
  // The whole sheet still parses: no rule is dropped.
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(rules.join('\n'))
  const count = (list: CSSRuleList): number =>
    [...list].reduce((n, r) => n + (r instanceof CSSMediaRule ? count(r.cssRules) : 1), 0)
  expect(count(sheet.cssRules)).toBe(rules.join('\n').match(/\{ [^{}@]*\}/g)!.length)
})

test('a variant or state styles its own instance, not one of its kind nested inside it', async () => {
  const C = ui as unknown as Record<string, never>
  const screen = await render({
    render: () =>
      h(
        C.ConfigProvider,
        {
          theme: {
            message: { variant: { error: { title: { color: 'rgb(7, 7, 7)' } } } },
            accordionItem: { body: { open: { color: 'rgb(8, 8, 8)' } } },
          },
        },
        () => [
          h(C.Message, { variant: 'error', title: 'Outer' }, () =>
            h(C.Message, { title: 'Inner' }, () => 'x'),
          ),
          h(C.Accordion, { value: ['a'], multiple: true }, () =>
            h(C.AccordionItem, { value: 'a', title: 'Outer' }, () =>
              h(C.Accordion, {}, () =>
                h(C.AccordionItem, { value: 'b', title: 'Inner' }, () => 'x'),
              ),
            ),
          ),
        ],
      ),
  })
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.ui-message-title')!).color).toBe(
      'rgb(7, 7, 7)',
    ),
  )
  const titles = [...document.querySelectorAll('.ui-message-title')]
  expect(getComputedStyle(titles[1]!).color).not.toBe('rgb(7, 7, 7)')
  const bodies = [...document.querySelectorAll('.ui-accordion-body')]
  expect(getComputedStyle(bodies[0]!).color).toBe('rgb(8, 8, 8)')
  expect(getComputedStyle(bodies[1]!).color).not.toBe('rgb(8, 8, 8)')
  await screen.unmount()
})

test('a selected folder’s look stays on its own row, not on the rows inside it', async () => {
  const C = ui as unknown as Record<string, never>
  const screen = await render({
    render: () =>
      h(
        C.ConfigProvider,
        {
          theme: {
            tree: {
              label: { selected: { color: 'rgb(7, 7, 7)' } },
              chevron: { open: { color: 'rgb(8, 8, 8)' } },
            },
          },
        },
        () =>
          h(C.Tree, {
            modelValue: 'a',
            expanded: ['a'],
            items: [
              {
                value: 'a',
                label: 'Photos',
                children: [{ value: 'b', label: 'Lisbon', children: [{ value: 'c', label: 'c' }] }],
              },
            ],
          }),
      ),
  })
  const part = (value: string, name: string) =>
    getComputedStyle(document.querySelector(`[data-tree-value="${value}"] .ui-tree-${name}`)!).color
  await vi.waitFor(() => expect(part('a', 'label')).toBe('rgb(7, 7, 7)'))
  await vi.waitFor(() => expect(part('a', 'chevron')).toBe('rgb(8, 8, 8)'))
  expect(part('b', 'label')).not.toBe('rgb(7, 7, 7)')
  expect(part('b', 'chevron')).not.toBe('rgb(8, 8, 8)')
  await screen.unmount()
})

test('a Dialog backdrop takes a theme’s background', async () => {
  const C = ui as unknown as Record<string, never>
  const screen = await render({
    render: () =>
      h(C.ConfigProvider, { theme: { dialog: { overlay: { background: 'rgb(1, 2, 3)' } } } }, () =>
        h(C.Dialog, { open: true, title: 'Alex Morgan' }, () => 'Body'),
      ),
  })
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.ui-dialog-overlay')!).backgroundColor).toBe(
      'rgb(1, 2, 3)',
    ),
  )
  await screen.unmount()
})

test('radius 0 squares the pill-shaped parts, while a radio stays round', async () => {
  const C = ui as unknown as Record<string, never>
  const screen = await render({
    render: () =>
      h(C.ConfigProvider, { theme: { radius: '0px' } }, () => [
        h(C.Switch, { 'aria-label': 'Alerts' }),
        h(C.Badge, () => '3'),
        h(C.Slider, { modelValue: 40, 'aria-label': 'Volume' }),
        h(C.RadioGroup, { modelValue: 'a', 'aria-label': 'Plan' }, () =>
          h(C.Radio, { value: 'a', label: 'A' }),
        ),
      ]),
  })
  const radius = (sel: string) => getComputedStyle(document.querySelector(sel)!).borderTopLeftRadius
  await vi.waitFor(() => expect(radius('.ui-switch-track')).toBe('0px'))
  for (const sel of ['.ui-switch-thumb', '.ui-badge', '.ui-slider-track', '.ui-slider-thumb'])
    expect(radius(sel), sel).toBe('0px')
  expect(radius('.ui-radio-control')).not.toBe('0px')
  await screen.unmount()
})

test('a theme’s base style leaves the component’s own states and joins in place', async () => {
  const C = ui as unknown as Record<string, never>
  const theme = {
    radio: { control: { background: 'rgb(1, 2, 3)' } },
    checkbox: { box: { background: 'rgb(1, 2, 3)', checked: { background: 'rgb(4, 5, 6)' } } },
    input: { root: { borderRadius: '12px' } },
  }
  const screen = await render({
    render: () =>
      h(C.ConfigProvider, { theme }, () => [
        h(C.RadioGroup, { modelValue: 'a', 'aria-label': 'Plan' }, () => [
          h(C.Radio, { value: 'a', label: 'A' }),
          h(C.Radio, { value: 'b', label: 'B' }),
        ]),
        h(C.Checkbox, { modelValue: true, label: 'On' }),
        h(C.Field, { label: 'Site' }, { default: () => h(C.Input), prepend: () => 'https://' }),
      ]),
  })
  const css = (el: Element) => getComputedStyle(el)
  const [on, off] = document.querySelectorAll('.ui-radio-control')
  await vi.waitFor(() => expect(css(off!).backgroundColor).toBe('rgb(1, 2, 3)'))
  // Checked keeps the radio's own fill; a state the theme writes still wins.
  expect(css(on!).backgroundColor).not.toBe('rgb(1, 2, 3)')
  expect(css(document.querySelector('.ui-checkbox-box')!).backgroundColor).toBe('rgb(4, 5, 6)')
  // The corner joined to the prepend stays square; the far one takes the theme's radius.
  const frame = document.querySelector('.ui-field-control .ui-input')!
  expect(css(frame).borderStartStartRadius).toBe('0px')
  expect(css(frame).borderStartEndRadius).toBe('12px')
  await screen.unmount()
})

test('a part’s own --ui-text-muted reaches everything inside it, and nothing outside', async () => {
  const C = ui as unknown as Record<string, never>
  const muted = { style: 'color: var(--ui-text-muted)' }
  const screen = await render({
    render: () =>
      h(
        C.ConfigProvider,
        {
          theme: {
            textMuted: 'rgb(4, 5, 6)',
            breadcrumb: { root: { '--ui-text-muted': 'rgb(1, 2, 3)' } },
          },
        },
        () => [
          h(C.Breadcrumb, { items: [{ label: 'Home' }] }),
          h('span', { ...muted, 'data-testid': 'out' }),
        ],
      ),
  })
  await vi.waitFor(() =>
    expect(
      getComputedStyle(document.querySelector('.ui-breadcrumb')!).getPropertyValue(
        '--ui-text-muted',
      ),
    ).toBe('rgb(1, 2, 3)'),
  )
  expect(style('out').color).toBe('rgb(4, 5, 6)')
  await screen.unmount()
})

test('a row’s hover, focus and current state paint that row only, not every row in the list', async () => {
  const { userEvent } = await import('vitest/browser')
  const paint = { background: 'rgb(0, 0, 128)' }
  const screen = await render({
    render: () =>
      h(
        ui.ConfigProvider as never,
        { theme: { menuList: { item: { hover: paint, current: paint, focus: paint } } } },
        () =>
          h(ui.MenuList as never, {
            items: [
              { label: 'One', value: 'one' },
              { label: 'Two', value: 'two' },
              { label: 'Three', value: 'three' },
            ],
          }),
      ),
  })
  await vi.waitFor(() =>
    expect(document.querySelector('body style')?.textContent ?? '').toContain('.ui-menu-list-item'),
  )
  const rows = [...document.querySelectorAll<HTMLElement>('.ui-menu-list-item')]
  await userEvent.hover(rows[1]!)
  await vi.waitFor(() => expect(getComputedStyle(rows[1]!).backgroundColor).toBe('rgb(0, 0, 128)'))
  expect(getComputedStyle(rows[0]!).backgroundColor).not.toBe('rgb(0, 0, 128)')
  expect(getComputedStyle(rows[2]!).backgroundColor).not.toBe('rgb(0, 0, 128)')
  const css = componentCss({ menuList: { item: { hover: paint } } }, '[x]', () => {}).join('\n')
  expect(css).not.toContain('.ui-menu-list:hover')
  await screen.unmount()
})

test('checkbox: disabled and checked reach its parts through the input', () => {
  const css = componentCss(
    {
      checkbox: {
        root: { disabled: { color: 'gray' } },
        input: { checked: { outlineColor: 'navy' } },
      },
    },
    '[x]',
    () => {},
  ).join('\n')
  // a disabled input styles the root too
  expect(css).toMatch(/\.ui-checkbox-input:is\(:disabled[^{]*\{[^}]*color: gray/)
  expect(css).toMatch(/\.ui-checkbox-input[^{]*\{[^}]*outline-color: navy/)
})

test("a theme's `ui` entry is left to the component, with no warning", () => {
  const warn = vi.fn()
  const css = componentCss(
    { avatar: { ui: { fallback: { style: 'text-box: trim-both cap alphabetic' } } } },
    ':root',
    warn,
  )
  expect(warn).not.toHaveBeenCalled()
  expect(css.join('')).not.toContain('text-box')
})

test('a theme’s selected day leaves the days inside a range as one band', async () => {
  const theme = {
    calendar: { cell: { borderRadius: '99px', selected: { background: 'rgb(1, 2, 3)' } } },
  } as UiTheme
  const day = (n: number) => new Date(2026, 5, n)
  const screen = await render(ui.ConfigProvider as any, {
    props: { theme },
    slots: {
      default: () =>
        h(ui.Calendar as any, {
          selectionMode: 'range',
          modelValue: { start: day(9), end: day(12) },
        }),
    },
  })
  const cell = (n: number) =>
    getComputedStyle(document.querySelector(`[data-date="2026-06-${String(n).padStart(2, '0')}"]`)!)
  await vi.waitFor(() => expect(cell(9).backgroundColor).toBe('rgb(1, 2, 3)'))
  expect(cell(12).backgroundColor).toBe('rgb(1, 2, 3)')
  expect(cell(10).backgroundColor).not.toBe('rgb(1, 2, 3)')
  await vi.waitFor(() => expect(cell(10).borderStartStartRadius).toBe('0px'))
  // The ends join the band on the side that faces it.
  expect(cell(9).borderStartEndRadius).toBe('0px')
  expect(cell(9).borderStartStartRadius).toBe('99px')
  await screen.unmount()
})

test('a focus look read from another part names the control that holds the focus', () => {
  // Unnamed, `:has(:focus-visible)` off the styled part makes Safari restyle the page per focus.
  for (const [name, row] of Object.entries(REGISTRY)) {
    const parts = new Set(['root', ...Object.keys(row[1]), ...Object.keys(row[4])])
    const css = componentCss(
      {
        [name]: Object.fromEntries([...parts].map((part) => [part, { focus: { color: 'olive' } }])),
      },
      '[x]',
      () => {},
    ).join('\n')
    const rules = css.split('}').filter((rule) => rule.includes('olive'))
    expect(rules.length, name).toBeGreaterThan(0)
    // Once: on the part itself.
    for (const rule of rules) expect(rule.split(':has(:focus-visible)').length, rule).toBe(2)
  }
})

test('a Select’s and an Input’s parts take their focus look from the field’s control', async () => {
  const olive = { color: 'rgb(1, 2, 3)' }
  const screen = await render({
    render: () =>
      h(
        ui.ConfigProvider as never,
        {
          theme: {
            select: { chevron: { focus: olive } },
            input: { start: { focus: olive } },
            checkbox: { box: { focus: olive } },
          },
        },
        () => [
          h(ui.Select as never, { items: ['One'], ariaLabel: 'a' }),
          h(ui.Input as never, { 'aria-label': 'b' }, { start: () => 'x' }),
          h(ui.Checkbox as never, { 'aria-label': 'c' }),
        ],
      ),
  })
  await vi.waitFor(() =>
    expect(document.querySelector('body style')?.textContent ?? '').toContain('.ui-checkbox-box'),
  )
  const colour = (cls: string) => getComputedStyle(document.querySelector(cls)!).color
  for (const [cls, control] of [
    ['.ui-select-chevron', '.ui-select-control'],
    ['.ui-input-start', '.ui-input-el'],
    ['.ui-checkbox-box', '.ui-checkbox-input'],
  ] as const) {
    expect(colour(cls), cls).not.toBe(olive.color)
    document.querySelector<HTMLElement>(control)!.focus()
    await vi.waitFor(() => expect(colour(cls), cls).toBe(olive.color))
  }
  await screen.unmount()
})
