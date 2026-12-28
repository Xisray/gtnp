import type { GatheringLocation, Mission, Recipe } from './models/crew'
import type { indexCrew } from './data'

export type Levels = Record<string, number>
type Activity = Recipe | Mission
type Index = ReturnType<typeof indexCrew>

export function meetsLevel(x: Activity | GatheringLocation, levels: Levels = {}) {
  const required = 'skillLevel' in x ? x.skillLevel : x.requiredRank
  const level = levels[x.skillId]
  return level == null || (level > 0 && required != null && level >= required)
}

export function available(x: Activity, levels?: Levels, unlocked?: Record<string, number>) {
  return !x.deprecated && meetsLevel(x, levels) && ('output' in x || !x.unlockable || !!unlocked?.[x.id])
}

export function availablePaths(id: string, index: Index, levels?: Levels, unlocked?: Record<string, number>) {
  const known = [...(index.outputs.get(id) ?? []), ...(index.drops.get(id) ?? [])]
    .filter(x => available(x, levels, unlocked))
  const suggestions = (index.suggestions?.get(id) ?? []).filter(x => available(x, levels, unlocked))
  return known.length && known.every(x => 'output' in x) ? known : [...known, ...suggestions]
}

export function selectPath(paths: Activity[], override?: string): Activity | undefined {
  const manual = paths.find((x) => x.id === override)
  if (manual) return manual
  const trained = new Set(paths.flatMap((x) =>
    'output' in x && x.sources.some((s) => s.type === 'trainer') ? [x.skillId] : [],
  ))
  let best: Activity | undefined
  for (const x of paths) {
    if ('output' in x && trained.has(x.skillId) &&
      !x.sources.some((s) => s.type === 'trainer') &&
      x.sources.some((s) => s.type === 'schematic-item')) continue
    if (!best || x.skillLevel > best.skillLevel ||
      (x.skillLevel === best.skillLevel && 'tier' in x && 'tier' in best && x.tier > best.tier)) best = x
  }
  return best
}
