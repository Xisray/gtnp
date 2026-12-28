import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { migrateIncome, parseEntries, type Entry } from './income'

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
  const entries = useMemo(() => {
    try {
      if (raw !== undefined) return parseEntries(raw)
    } catch {
      // Preserve unreadable data instead of starting an empty ledger.
    }
    return null
  }, [raw])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!entries?.some(row => row.listedAt === undefined)) return
    const now = Math.floor(Date.now() / 60000) * 60000
    void saveIncome(current => migrateIncome(current, now)).catch(() => setFailed(true))
  }, [entries])
  return failed ? null : entries
}

export async function saveIncome(change: (entries: Entry[]) => Entry[]) {
  // Read inside the lock so concurrent additions in other tabs are retained.
  function write() {
    const current = parseEntries(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify(change(current)))
    window.dispatchEvent(new Event(key))
  }
  if (navigator.locks) await navigator.locks.request(key, write)
  else write()
}
