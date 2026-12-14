import { mergeProps, Transition } from 'vue'
import type { BaseTransitionProps, FunctionalComponent, TransitionProps, VNode } from 'vue'

type Merge = (...parts: TransitionProps[]) => TransitionProps
const merge = mergeProps as unknown as Merge
const resolve = Transition as FunctionalComponent<TransitionProps>
const noSlots = { slots: {} } as unknown as Parameters<typeof resolve>[1]

// <Transition> mounts an instance just to hand BaseTransition its props; calling it gets them for free.
export function transitionProps(...parts: TransitionProps[]): BaseTransitionProps<Element> {
  const props = parts.length > 1 ? merge(...parts) : parts[0]
  return (resolve(props, noSlots) as VNode).props as BaseTransitionProps<Element>
}

// The Vapor copies keep <Transition>, which resolves the props itself.
export function mergeTransitionProps(...parts: TransitionProps[]): TransitionProps {
  return parts.length > 1 ? merge(...parts) : parts[0]
}
