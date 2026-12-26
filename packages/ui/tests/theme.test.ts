import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import ThemedFixture from './fixtures/ThemedFixture.vue'
import ThemedUiDefaultsFixture from './fixtures/ThemedUiDefaultsFixture.vue'
import NestedThemeFixture from './fixtures/NestedThemeFixture.vue'
import ScopedDialogFixture from './fixtures/ScopedDialogFixture.vue'
import '../src/components/Textarea/Textarea.css'
import '../src/components/Select/Select.css'
import '../src/components/CascadeSelect/CascadeSelect.css'
import '../src/components/TreeSelect/TreeSelect.css'
import '../src/components/OtpInput/OtpInput.css'
import '../src/components/internal/TimeField.css'
import '../src/components/CommandPalette/CommandPalette.css'

function bgOf(testId: string) {
  // The button's box is painted by its ::before layer.
  return getComputedStyle(document.querySelector(`[data-testid="${testId}"]`)!, '::before')
    .backgroundColor
}
function colorOf(testId: string) {
  return getComputedStyle(document.querySelector(`[data-testid="${testId}"]`)!).color
}

// ConfigProvider renders its theme <style> in place (not in <head>, which broke SSR
// hydration). Vite's dev CSS injection owns <head>, so only <body> is counted.
function themeStyleCount() {
  return document.querySelectorAll('body style').length
}

test('a mid-tone seed color repaints the button, gets white contrast text, and cleans up its <style> on unmount', async () => {
  // indigo-500-ish — clearly not near-white, not near-black
  const screen = await render(ThemedFixture, { props: { theme: { primary: '#6366f1' } } })

  await vi.waitFor(() => expect(bgOf('themed-primary')).toBe('rgb(99, 102, 241)'))
  // luminance of #6366f1 is low enough that WCAG picks light text
  expect(colorOf('themed-primary')).toBe('rgb(250, 250, 250)')
  expect(themeStyleCount()).toBe(1)

  await screen.unmount()
  await vi.waitFor(() => expect(themeStyleCount()).toBe(0))
})

test('a pale seed color flips contrast text to dark (luminance actually computed, not hardcoded)', async () => {
  const screen = await render(ThemedFixture, { props: { theme: { primary: '#fde68a' } } }) // pale yellow

  await vi.waitFor(() => expect(bgOf('themed-primary')).toBe('rgb(253, 230, 138)'))
  expect(colorOf('themed-primary')).toBe('rgb(24, 24, 27)')
  await screen.unmount()
})

test('hover state is darker than the base seed via color-mix, not identical', async () => {
  const screen = await render(ThemedFixture, { props: { theme: { primary: '#6366f1' } } })
  await vi.waitFor(() => expect(bgOf('themed-primary')).toBe('rgb(99, 102, 241)'))

  // Read from the themed button itself, not document.documentElement — the
  // override is scoped to this ConfigProvider's own subtree (a real wrapper
  // element with a unique attribute, not `:root`), so it never touches the
  // document root at all. See ConfigProvider.vue's scopeSelector comment.
  const hoverMix = getComputedStyle(
    document.querySelector('[data-testid="themed-primary"]')!,
  ).getPropertyValue('--ui-primary-hover')
  expect(hoverMix).toContain('color-mix')
  // Resolve what that color-mix actually paints as by applying it to a probe
  const probe = document.createElement('div')
  probe.style.color = hoverMix
  document.body.appendChild(probe)
  const resolved = getComputedStyle(probe).color
  probe.remove()
  expect(resolved).not.toBe('rgb(99, 102, 241)')
  await screen.unmount()
})

test('danger seed themes independently from primary', async () => {
  const screen = await render(ThemedFixture, {
    props: { theme: { primary: '#6366f1', danger: '#059669' } }, // green "danger" — proves it is not hardcoded red
  })
  await vi.waitFor(() => expect(bgOf('themed-danger')).toBe('rgb(5, 150, 105)'))
  await screen.unmount()
})

test('no theme prop injects no stylesheet at all', async () => {
  const screen = await render(ThemedFixture, { props: { theme: {} } })
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(themeStyleCount()).toBe(0)
  await screen.unmount()
})

test('theme.fontSize scales component text within its scope, and leaves the touch minimum alone', async () => {
  const screen = await render(ThemedFixture, { props: { theme: { fontSize: '20px' } } })
  const button = screen.container.querySelector('[data-testid="themed-primary"]')!
  const input = screen.container.querySelector('[data-testid="themed-input"]')!
  const plain = screen.container.querySelector('[data-testid="themed-plain"]')!
  const touchFontSize = () =>
    getComputedStyle(input).getPropertyValue('--ui-touch-font-size').trim()

  // Button and Input round their text to whole pixels (their boxes sit on the pixel grid).
  await vi.waitFor(() => expect(getComputedStyle(button).fontSize).toBe('18px'))
  expect(getComputedStyle(input).fontSize).toBe('18px')
  expect(getComputedStyle(plain).fontSize).toBe('20px')
  expect(touchFontSize()).toBe('0px')
  expect(getComputedStyle(document.documentElement).fontSize).toBe('16px')

  await screen.rerender({ theme: { fontSize: '12px' } })
  await vi.waitFor(() => expect(getComputedStyle(button).fontSize).toBe('11px'))
  expect(getComputedStyle(input).fontSize).toBe('11px')
  expect(getComputedStyle(plain).fontSize).toBe('12px')
  expect(touchFontSize()).toBe('0px')
  await screen.unmount()
})

test('the document root font size also scales component text', async () => {
  const originalFontSize = document.documentElement.style.fontSize
  const screen = await render(ThemedFixture, { props: { theme: {} } })
  const button = screen.container.querySelector('[data-testid="themed-primary"]')!
  const input = screen.container.querySelector('[data-testid="themed-input"]')!
  try {
    document.documentElement.style.fontSize = '20px'
    await vi.waitFor(() => expect(getComputedStyle(button).fontSize).toBe('18px'))
    expect(getComputedStyle(input).fontSize).toBe('18px')
  } finally {
    document.documentElement.style.fontSize = originalFontSize
    await screen.unmount()
  }
})

// Every form control shares one touch rule, so none drifts to a different size than its neighbors.
// Not `(hover: none)`: Samsung phones say they hover.
test('every form control shares the same touch font-size floor', () => {
  const TOUCH = '(pointer: coarse)'
  const floored = new Set<string>()
  const queries = new Set<string>()
  const walk = (rules: CSSRuleList, media?: string) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) walk(rule.cssRules, rule.conditionText)
      // Before the generic branch: with CSS nesting, a style rule has `cssRules` too.
      else if (rule instanceof CSSStyleRule) {
        if (rule.style.cssText.includes('max(var(--ui-touch-font-size)')) {
          floored.add(rule.selectorText)
          queries.add(media ?? 'none')
        }
      } else if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules, media)
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules)
    } catch {}
  }
  expect([...queries]).toEqual([TOUCH])
  for (const selector of [
    '.ui-input--md',
    '.ui-textarea--md',
    '.ui-select-trigger--md',
    '.ui-cascade-select-trigger--md',
    '.ui-tree-select-trigger--md',
    '.ui-otp-input',
    '.ui-time-field-input',
    '.ui-command-palette-input',
  ]) {
    expect(floored, selector).toContain(selector)
  }
  expect(
    getComputedStyle(document.documentElement).getPropertyValue('--ui-touch-font-size').trim(),
  ).toBe('0px')
})

test('a nested ConfigProvider theme is scoped to its own subtree — it must NOT leak to buttons outside it', async () => {
  // Regression test for a real bug: generateThemeCss originally always
  // targeted :root, so ANY ConfigProvider's theme (nested or not) silently
  // overrode the same global tokens for the whole page. Confirmed directly
  // before this was fixed: an inner provider's radius:'0px' also changed a
  // sibling button rendered entirely outside its own subtree.
  const screen = await render(NestedThemeFixture, { props: { innerRadius: '0px' } })
  await vi.waitFor(() => expect(document.querySelector('[data-testid="inner-btn"]')).not.toBeNull())

  const outerRadius = getComputedStyle(
    document.querySelector('[data-testid="outer-btn"]')!,
  ).borderRadius
  const innerRadius = getComputedStyle(
    document.querySelector('[data-testid="inner-btn"]')!,
  ).borderRadius

  expect(innerRadius).toBe('0px')
  expect(outerRadius).not.toBe('0px')
  await screen.unmount()
})

test('a scoped theme still reaches a Dialog opened from inside it, despite Dialog Teleporting to body', async () => {
  // Regression test: Teleport moves the dialog's real DOM node out from
  // under the ConfigProvider's own scope wrapper entirely, so plain CSS
  // custom-property inheritance can't reach it on its own — confirmed
  // directly before the fix: a dialog opened from inside a radius:'0px'
  // scoped provider rendered with the library's default 14px panel radius,
  // not 0px. Dialog now injects the nearest scope via context (Vue's
  // provide/inject, unaffected by Teleport) and re-applies it to its own
  // teleported root.
  const screen = await render(ScopedDialogFixture)
  await screen.getByTestId('trigger').click()
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())

  // .ui-dialog-panel's own radius is `calc(var(--ui-radius) + 4px)`, not the
  // raw token — 4px confirms --ui-radius really did resolve to 0px here
  // (the un-fixed baseline, confirmed directly before this fix, was 14px:
  // the library default calc(10px + 4px), meaning the override never
  // reached the teleported panel at all).
  const panelRadius = getComputedStyle(document.querySelector('.ui-dialog-panel')!).borderRadius
  expect(panelRadius).toBe('4px')
})

test('theme.button.ui applies app-wide; a local ui prop adds to it per part', async () => {
  const screen = await render(ThemedUiDefaultsFixture)

  await expect.element(screen.getByTestId('inherits')).toHaveClass('from-theme')
  await expect.element(screen.getByTestId('overrides')).toHaveClass('local-override')
  await expect.element(screen.getByTestId('overrides')).toHaveClass('from-theme')
})

test('theme ui and a local ui merge per part: classes through classMerge, styles per property', async () => {
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const { h } = await import('vue')
  // Drops an earlier `p-*` class, as a Tailwind merger would.
  const classMerge = (classes: string) =>
    classes
      .split(' ')
      .filter(
        (c, i, all) => !(c.startsWith('p-') && all.slice(i + 1).some((n) => n.startsWith('p-'))),
      )
      .join(' ')
  const theme = {
    button: {
      ui: {
        root: { class: 'p-2 themed', style: 'color: red; outline-offset: 3px' },
        label: { style: { color: 'blue', letterSpacing: '1px' } },
      },
    },
  }
  const screen = await render(() =>
    h(ConfigProvider, { theme, classMerge }, () => [
      h(
        Button,
        {
          'data-testid': 'merged',
          ui: { root: { class: 'p-4', style: { color: 'green' } }, label: 'local-label' },
        },
        () => 'Save',
      ),
    ]),
  )
  const button = screen.getByTestId('merged').element() as HTMLElement
  expect(button.classList.contains('themed')).toBe(true)
  expect(button.classList.contains('p-4')).toBe(true)
  expect(button.classList.contains('p-2')).toBe(false)
  expect(button.style.color).toBe('green')
  expect(button.style.outlineOffset).toBe('3px')
  const label = button.querySelector<HTMLElement>('.ui-button-label')!
  expect(label.classList.contains('local-label')).toBe(true)
  expect(label.style.color).toBe('blue')
  expect(label.style.letterSpacing).toBe('1px')
})

test('useThemedUi hands back the local ui untouched without a theme, and merges once one is set', async () => {
  const { useThemedUi, themeKey } = await import('../src/theme')
  const { classMergerKey } = await import('../src/classes')
  const { computed, defineComponent, h, provide, shallowRef } = await import('vue')
  const local = { root: 'mine', label: { class: ['a', { b: true }], style: 'color: red' } }
  const theme = shallowRef<{ button: { ui: Record<string, unknown> } } | undefined>()
  let plain!: () => unknown
  let themed!: () => unknown
  const Probe = defineComponent({
    setup() {
      themed = useThemedUi(
        (t) => t.button,
        () => local as never,
      )
      return () => null
    },
  })
  const Plain = defineComponent({
    setup() {
      plain = useThemedUi(
        (t) => t.button,
        () => local as never,
      )
      return () => null
    },
  })
  await render(() => h(Plain))
  await render(
    defineComponent({
      setup() {
        provide(
          themeKey,
          computed(() => theme.value as never),
        )
        provide(classMergerKey, (classes: string) => `${classes} merged`)
        return () => h(Probe)
      },
    }),
  )
  expect(plain()).toBe(local)
  expect(themed()).toBe(local)
  theme.value = {
    button: { ui: { root: { class: 'theirs', style: { margin: '1px' } }, inner: 'x' } },
  }
  expect(themed()).toEqual({
    root: { class: 'theirs mine merged', style: { margin: '1px' } },
    inner: 'x',
    label: local.label,
  })
  theme.value = { button: { ui: { label: { style: { color: 'blue', padding: '2px' } } } } }
  expect(themed()).toEqual({
    root: 'mine',
    label: { class: 'a b merged', style: { color: 'red', padding: '2px' } },
  })
})

test('the seed color survives dark mode instead of reverting to the library default', async () => {
  // Regression test: the library's own `:root[data-theme='dark']` block has
  // HIGHER specificity than a plain `:root` override (attribute selector),
  // so a theme that only overrode `:root` would silently lose in dark mode
  // no matter what order the stylesheets loaded in.
  document.documentElement.dataset.theme = 'dark'
  try {
    const screen = await render(ThemedFixture, { props: { theme: { primary: '#6366f1' } } })
    await vi.waitFor(() => expect(bgOf('themed-primary')).toBe('rgb(99, 102, 241)'))
    // Contrast still computed correctly, not just carried over from light mode
    expect(colorOf('themed-primary')).toBe('rgb(250, 250, 250)')
    await screen.unmount()
  } finally {
    delete document.documentElement.dataset.theme
  }
})

test('setting or clearing a theme keeps the subtree mounted (focus and DOM identity survive)', async () => {
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const { defineComponent, h } = await import('vue')
  type Theme = { primary?: string } | undefined
  const Wrapper = defineComponent({
    props: { theme: { type: Object as () => Theme, default: undefined } },
    setup(props) {
      return () =>
        h(ConfigProvider, { theme: props.theme }, () =>
          h('button', { 'data-testid': 'inner' }, 'inner'),
        )
    },
  })
  const screen = await render(Wrapper, { props: { theme: undefined as Theme } })
  const before = screen.container.querySelector<HTMLButtonElement>('[data-testid="inner"]')!
  before.focus()
  await screen.rerender({ theme: { primary: '#6366f1' } as Theme })
  expect(screen.container.querySelector('[data-testid="inner"]')).toBe(before)
  expect(document.activeElement).toBe(before)
  await screen.rerender({ theme: undefined })
  expect(screen.container.querySelector('[data-testid="inner"]')).toBe(before)
})

test('native parts follow the theme: color-scheme is dark with the dark tokens, light otherwise', () => {
  const root = document.documentElement
  const scheme = () => getComputedStyle(document.body).colorScheme
  try {
    root.setAttribute('data-theme', 'dark')
    expect(scheme()).toBe('dark')
    root.setAttribute('data-theme', 'light')
    expect(scheme()).toBe('light')
  } finally {
    root.removeAttribute('data-theme')
  }
})

test('theme contrast colours parse without the DOM, the same on server and client, oklch included', async () => {
  const { resolveRgb } = await import('../src/theme')
  expect(resolveRgb('#fc0')).toEqual([255, 204, 0])
  expect(resolveRgb('rgb(10 20 30)')).toEqual([10, 20, 30])
  expect(resolveRgb('hsl(0 100% 50%)').map(Math.round)).toEqual([255, 0, 0])
  // oklch(0.9 0.18 100) is a light yellow; read as rgb it would be near black.
  const [r, g, b] = resolveRgb('oklch(0.9 0.18 100)')
  expect(r).toBeGreaterThan(200)
  expect(g).toBeGreaterThan(200)
  expect(b).toBeLessThan(120)
  expect(resolveRgb('rebeccapurple')).toEqual([102, 51, 153])
})

test('a seed gets whichever ink reads better on it, mid-light colours included', async () => {
  const { generateThemeCss } = await import('../src/theme')
  const inkOn = (primary: string) =>
    /--ui-primary-contrast: (#\w+)/.exec(generateThemeCss({ primary }))?.[1]
  // White on these is under 3:1; dark ink is over 6:1.
  expect(inkOn('#818cf8')).toBe('#18181b')
  expect(inkOn('#c4b5fd')).toBe('#18181b')
  expect(inkOn('#6366f1')).toBe('#fafafa')
  expect(inkOn('#18181b')).toBe('#fafafa')
})

test('success, warning and info are seeds: each brings its hover and its ink', async () => {
  const { generateThemeCss } = await import('../src/theme')
  const css = generateThemeCss({ success: '#15803d', warning: '#fbbf24', info: '#1d4ed8' })
  expect(css).toContain('--ui-success: #15803d;')
  expect(css).toContain('--ui-success-contrast: #fafafa;')
  expect(css).toContain('--ui-success-hover: color-mix(in oklch, #15803d 85%, black);')
  expect(css).toContain('--ui-warning-contrast: #18181b;')
  // The dark preset's own darker info fill gives way to the seed.
  expect(css).toContain('--ui-info-solid: #1d4ed8;')
})
