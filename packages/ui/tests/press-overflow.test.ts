// A pressed row keeps its edges clickable, and that area is nothing its list can scroll to.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { cdp } from 'vitest/browser'

afterEach(() => (document.body.innerHTML = ''))
const chrome = navigator.userAgent.includes('Chrome')

test
  .skipIf(!chrome)
  .each(['ui-command-palette-item', 'ui-menu-item', 'ui-card ui-card--interactive'])(
  'pressing .%s adds nothing to scroll to',
  async (classes) => {
    await Promise.all([
      import('../src/components/CommandPalette/CommandPalette.css'),
      import('../src/components/Menu/Menu.css'),
      import('../src/components/Card/Card.css'),
    ])
    const list = document.createElement('div')
    list.style.cssText = 'width: 600px; overflow: auto'
    list.innerHTML = `<div id="row" class="${classes}">Row</div>`
    document.body.append(list)
    const client = cdp() as unknown as { send: (method: string, params?: object) => Promise<any> }
    await client.send('DOM.enable')
    await client.send('CSS.enable')
    const { root } = await client.send('DOM.getDocument', { depth: -1, pierce: true })
    const find = (node: any): any =>
      node.attributes?.includes('row')
        ? node
        : [...(node.children ?? []), node.contentDocument].filter(Boolean).map(find).find(Boolean)
    await client.send('CSS.forcePseudoState', {
      nodeId: find(root).nodeId,
      forcedPseudoClasses: ['active'],
    })
    const row = document.querySelector('#row')!
    expect(getComputedStyle(row, '::after').position).toBe('absolute')
    expect(list.scrollWidth).toBe(600)
    expect(list.scrollHeight).toBe(list.clientHeight)
  },
)
