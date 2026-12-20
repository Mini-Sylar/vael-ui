// Every component's ref type is exported as <Name>Exposed, generic ones included.
import { expectTypeOf, test } from 'vitest'
import type { Placement } from '@floating-ui/dom'
import type {
  ContextMenuExposed,
  InputExposed,
  MenuExposed,
  ScrollAreaExposed,
  SelectExposed,
  SortableExposed,
  TreeExposed,
  TreeNode,
} from '../src'
import type { ChartExposed } from '../src/chart'

test('exposed types read as the ref does', () => {
  expectTypeOf<SortableExposed['isGrabbed']>().toEqualTypeOf<boolean>()
  expectTypeOf<SortableExposed['el']>().toEqualTypeOf<HTMLElement | null>()
  expectTypeOf<MenuExposed['open']>().toEqualTypeOf<() => void>()
  expectTypeOf<ContextMenuExposed['openAt']>().parameters.toEqualTypeOf<
    [x: number, y: number, target?: Element | null]
  >()
  expectTypeOf<SelectExposed['placement']>().toEqualTypeOf<Placement>()
  expectTypeOf<InputExposed['inputEl']>().toEqualTypeOf<HTMLInputElement | null>()
  expectTypeOf<ScrollAreaExposed['scrollTop']>().toEqualTypeOf<number>()
  expectTypeOf<TreeExposed['findNode']>().returns.toEqualTypeOf<TreeNode | undefined>()
  expectTypeOf<ChartExposed>().not.toEqualTypeOf<{}>()
})
