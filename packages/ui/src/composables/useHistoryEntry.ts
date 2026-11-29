import { toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

// Shared by every panel (dialogs, popovers): each popstate must be judged once against every open entry.
let lastHistoryId = 0
let pendingBacks = 0
const historyOwners = new Map<number, () => void>()
const deferredPushes = new Map<number, () => void>()
let popStateListening = false
// The entry of a panel the app closed, left in place for a page change that may follow (see
// popHistoryEntryIfOwned), while it's still the current one.
let spent: { restore: () => void } | null = null
// Some entry was ever left that way: landing on one later skips it.
let anySpent = false

// A back() that has landed, or one that turned out not to be needed: pushes held behind it go.
function backSettled() {
  pendingBacks--
  if (pendingBacks === 0) {
    const pushes = [...deferredPushes.values()]
    deferredPushes.clear()
    pushes.forEach((push) => push())
  }
}

function clearSpent() {
  spent?.restore()
  spent = null
}

// Our own step through history; its landing is counted off in onPopState.
function step(direction: -1 | 1) {
  pendingBacks++
  history.go(direction)
}

function onPopState() {
  if (pendingBacks > 0) {
    // Our own step landing.
    backSettled()
  } else if (spent) {
    // Off a spent entry: it showed the page under it, so the step back the person took meant the
    // page before that one. On to it.
    clearSpent()
    step(-1)
  } else if (anySpent && history.state?.__uiSpent) {
    // Forward onto a spent entry: it's the page before it again, so on past it.
    step(1)
  } else {
    const current = history.state?.__uiDialog
    const live = typeof current === 'number' ? current : 0
    for (const [id, close] of historyOwners) {
      if (id <= live) continue
      historyOwners.delete(id)
      close()
    }
  }
  syncPopStateListener()
}

function syncPopStateListener() {
  const shouldListen = historyOwners.size > 0 || pendingBacks > 0 || anySpent
  if (shouldListen === popStateListening) return
  popStateListening = shouldListen
  if (shouldListen) window.addEventListener('popstate', onPopState)
  else window.removeEventListener('popstate', onPopState)
}

/**
 * Leaves the current entry, a closed panel's, for whatever comes next: the next page pushed (a
 * router committing a link tapped in the panel, however long its page took to load) replaces it
 * rather than stacking on it, and a step back off it goes on to the page before. No timing to
 * guess, and nothing that could land on top of a page change still on its way.
 */
function spendEntry(id: number) {
  clearSpent()
  anySpent = true
  history.replaceState({ ...history.state, __uiDialog: undefined, __uiSpent: id }, '')
  const own = Object.getOwnPropertyDescriptor(history, 'pushState')
  const replacing: History['pushState'] = (data, unused, url) => {
    clearSpent()
    history.replaceState(data, unused, url)
  }
  const restore = () => {
    if (history.pushState !== replacing) return
    if (own) Object.defineProperty(history, 'pushState', own)
    else delete (history as Partial<History>).pushState
  }
  history.pushState = replacing
  spent = { restore }
}

/**
 * A history entry for a panel of your own, so a back gesture closes it instead of leaving the page.
 * It shares one stack with every vael-ui overlay that sets `closeOnHistoryBack`, so a back gesture
 * closes the top panel only.
 *
 * Call `push()` when the panel opens; `onBack` runs when a back gesture takes the entry. Call
 * `pop(true)` when the panel closes itself (Escape, a pick, a press outside), or `pop(false)` when
 * something else closes it, such as a link that is about to change the page.
 */
export function useHistoryEntry(
  enabled: MaybeRefOrGetter<boolean | undefined>,
  onBack: () => void,
) {
  // Entries carry an increasing id, and the shared popstate handler closes only the panels whose
  // entry is gone, so popping an inner panel's entry never closes the outer one. `history.state` is
  // checked before popping so we only ever consume our own still-current entry.
  let historyId = 0

  function push() {
    if (!toValue(enabled) || typeof history === 'undefined') return
    historyId = ++lastHistoryId
    const id = historyId
    const pushNow = () => {
      try {
        history.pushState({ __uiDialog: id }, '')
        historyOwners.set(id, () => {
          historyId = 0
          onBack()
        })
      } catch {
        // Some engines throttle pushState: no entry this time, so no back-gesture close.
        historyId = 0
      }
      syncPopStateListener()
    }
    // A back() from an earlier close is still in flight: pushing now would let it pop this entry.
    if (pendingBacks > 0) deferredPushes.set(id, pushNow)
    else pushNow()
  }

  function pop(closedItself: boolean) {
    const id = historyId
    if (!id) return
    historyId = 0
    if (deferredPushes.delete(id)) return
    historyOwners.delete(id)
    if (history.state?.__uiDialog === id) {
      // Closed itself: nothing follows, so step back now. Closed by the app, a page change may be on
      // its way (a link in the panel whose page is still loading), and a step back landing first
      // would make the router drop it: the entry stays until that page takes it over, or the
      // person steps back past it.
      if (closedItself) step(-1)
      else spendEntry(id)
    }
    syncPopStateListener()
  }

  return { push, pop }
}
