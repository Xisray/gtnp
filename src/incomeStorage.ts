import { useMemo, useSyncExternalStore } from 'react'
import { mergeEntries, parseEntries, type Entry } from './income'

const key = 'gtnp:income'

function subscribe(refresh: () => void) {
  function changed(event: StorageEvent) {
    if (event.key === key || event.key === null) refresh()
  }
  window.addEventListener('storage', changed)
  window.addEventListener(key, refresh)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener(key, refresh)
  }
}

function snapshot() {
  try {
    return localStorage.getItem(key)
  } catch {
    return undefined
  }
}

export function useIncome() {
  const raw = useSyncExternalStore(subscribe, snapshot)
  return useMemo(() => {
    try {
      if (raw !== undefined) return parseEntries(raw)
    } catch {
      // Preserve unreadable data instead of starting an empty ledger.
    }
    return null
  }, [raw])
}

export async function saveIncome(change: (entries: Entry[]) => Entry[]) {
  // Read inside the lock so concurrent additions in other tabs are retained.
  function write() {
    const current = parseEntries(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify(mergeEntries(change(current), current)))
    window.dispatchEvent(new Event(key))
  }
  if (navigator.locks) await navigator.locks.request(key, write)
  else write()
}
