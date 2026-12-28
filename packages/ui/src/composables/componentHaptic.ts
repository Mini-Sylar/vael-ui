// vael-ui's own haptics: silent unless ConfigProvider turns `haptics` on, so the player (useHaptic)
// loads only then. ConfigProvider fetches it ahead, so the first tick still lands with its moment.
import { inject } from 'vue'
import { defaultsKey } from '../config'
import type { UiDefaults } from '../config'
import type { HapticImpact, HapticNotification, UseHapticReturn } from './useHaptic'

let player: Promise<typeof import('./useHaptic')> | undefined
let loaded: typeof import('./useHaptic') | undefined
/** @internal Fetches the player ahead of the first tick. */
export const loadHaptics = () => (player ??= import('./useHaptic').then((m) => (loaded = m)))

const isOn = (setting: UiDefaults['haptics']) => setting === true || typeof setting === 'object'

// One small object per component: its methods are shared, nothing is set up until a tick plays.
class ComponentHaptic {
  private haptic: UseHapticReturn | undefined
  constructor(private provided: { readonly value: UiDefaults }) {}
  private play(fn: (h: UseHapticReturn) => void) {
    if (!isOn(this.provided.value.haptics)) return
    const setting = () => this.provided.value.haptics
    if (this.haptic || loaded) return fn((this.haptic ??= loaded!.createHaptic(setting)))
    // On but not here yet (the first moment after turning it on): it plays once it arrives.
    void loadHaptics().then((m) => fn((this.haptic ??= m.createHaptic(setting))))
  }
  selection() {
    this.play((h) => h.selection())
  }
  impact(weight?: HapticImpact) {
    this.play((h) => h.impact(weight))
  }
  notification(type: HapticNotification) {
    this.play((h) => h.notification(type))
  }
}

// No provider, nothing can turn it on.
const silent = {
  selection() {},
  impact(_weight?: HapticImpact) {},
  notification(_type: HapticNotification) {},
}

/** @internal */
export function useComponentHaptic(): Pick<
  ComponentHaptic,
  'selection' | 'impact' | 'notification'
> {
  const provided = inject(defaultsKey, undefined)
  return provided ? new ComponentHaptic(provided) : silent
}
