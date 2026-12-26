import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Input from '../src/components/Input/Input.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

for (const [name, component] of [
  ['Input', Input],
  ['Textarea', Textarea],
] as const)
  test(`${name}: text you draw yourself follows a font that changes later`, async () => {
    const { container } = await render(component as typeof Input, {
      props: { modelValue: 'Hello', style: 'font-size: 20px; font-weight: 400' },
      slots: { display: ({ value }: { value: string }) => h('span', { class: 'drawn' }, value) },
    })
    const drawn = () => getComputedStyle(container.querySelector('.drawn')!)
    const field = container.querySelector<HTMLElement>('input, textarea')!
    // The field takes its font from the box around it, which grows without a render.
    field.style.font = 'inherit'
    await expect.poll(() => drawn().fontSize).toBe('20px')
    const box = field.closest<HTMLElement>('.ui-input, .ui-textarea')!
    field.style.width = '200px'
    await new Promise((done) => setTimeout(done, 50))
    box.style.fontSize = '40px'
    box.style.fontWeight = '700'
    expect(drawn().fontSize).toBe('40px')
    expect(drawn().fontWeight).toBe('700')
  })
