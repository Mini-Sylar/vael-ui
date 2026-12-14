import { inject } from 'vue'
import type { InjectionKey, Ref, ShallowRef } from 'vue'
import type { Path } from './paths'
import type { Scheme, Target, ThemeJson } from './types'

/** What every panel of the builder shares: the theme, the scheme being edited, one way to change it. */
export interface Editor {
  /** Read only: changes go through `set`. */
  theme: Readonly<Ref<ThemeJson>>
  scheme: ShallowRef<Scheme>
  /** What each `--ui-*` colour resolves to in the preview, set or not. */
  resolved: ShallowRef<Record<string, string>>
  /** The preview's root, inside the theme: reads what any variable resolves to there. */
  stage: ShallowRef<HTMLElement | null>
  /** Sets or (with `undefined`) removes one value; changes under one `merge` key in a moment are one undo step. */
  set: (path: Path, value: string | ThemeJson | undefined, merge?: string) => void
  /** The component rule the Components tab is on. */
  target: ShallowRef<Target | null>
}

export const EDITOR: InjectionKey<Editor> = Symbol('theme-builder')

export function useEditor(): Editor {
  const editor = inject(EDITOR)
  if (!editor) throw new Error('useEditor() runs inside the theme builder')
  return editor
}
