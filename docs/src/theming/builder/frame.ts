// What the builder and its preview window say to each other. Same origin, plain JSON.
import type { Scheme, Target, ThemeJson } from './types'

export type PreviewView = 'app' | 'components' | 'component'

export interface FrameState {
  theme: ThemeJson
  scheme: Scheme
  view: PreviewView
  category: string
  target: Target | null
  inspecting: boolean
}

export type ToFrame = { type: 'builder:state'; state: FrameState }

export type FromFrame =
  | { type: 'builder:ready' }
  | { type: 'builder:painted' }
  | { type: 'builder:picked'; target: Target }
  | { type: 'builder:inspecting'; on: boolean }
  /** The component sheet's height, so the frame can be as tall as it: its panels then always have room. */
  | { type: 'builder:height'; height: number }
  /** A part just chosen, by its place in the frame, for the builder to scroll to. */
  | { type: 'builder:reveal'; top: number; bottom: number }
  | {
      type: 'builder:key'
      key: string
      metaKey: boolean
      ctrlKey: boolean
      shiftKey: boolean
      altKey: boolean
    }

export const isMessage = (data: unknown): data is { type: string } =>
  !!data &&
  typeof data === 'object' &&
  typeof (data as { type?: unknown }).type === 'string' &&
  (data as { type: string }).type.startsWith('builder:')
