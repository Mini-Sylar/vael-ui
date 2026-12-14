// Its own file, so the loading choreography (a lazy chunk) is still loading when the first change comes.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Button from '../src/components/Button/Button.vue'

const keyframes = (el: Element) =>
  el.getAnimations().map((a) => (a.effect as KeyframeEffect).getKeyframes()[0]!)

test('the first loading change, right after mount, still eases the width and slides the label', async () => {
  const loading = shallowRef(false)
  await render(() =>
    h(Button, { loading: loading.value, loader: 'inline' }, () =>
      loading.value ? 'Saving…' : 'Save as draft',
    ),
  )
  const button = document.querySelector<HTMLElement>('.ui-button')!
  loading.value = true
  await vi.waitFor(() => {
    expect(keyframes(button).some((k) => 'width' in k)).toBe(true)
    const content = button.querySelector('.ui-button-content')!
    expect(keyframes(content).some((k) => 'translate' in k)).toBe(true)
  })
})
