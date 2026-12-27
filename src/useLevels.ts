import { useState } from 'react'
import type { Levels } from './paths'

const storage = 'gtnp:profession-levels'
export const maxLevel = 700
export function valid(n: number) {
  return Number.isInteger(n) && n >= 0 && n <= maxLevel
}

export function useLevels() {
  const [levels, setLevels] = useState<Levels>(() => {
    try {
      const saved: Levels = JSON.parse(localStorage.getItem(storage) ?? '{}')
      return Object.fromEntries(Object.entries(saved).filter(([, n]) => valid(n)))
    } catch {
      return {}
    }
  })
  function save(next: Levels) {
    setLevels(next)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
    } catch {
      // Keep session settings when browser storage is disabled.
    }
  }
  return [levels, save] as const
}
