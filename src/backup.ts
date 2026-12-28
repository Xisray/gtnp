import { parseEntries } from './income.ts'
import { parsePresets } from './presets.ts'
import { valid as validLevel } from './useLevels.ts'

export const sections = {
  crew: 'Companions',
  presets: 'Market presets',
  levels: 'Profession levels',
  missions: 'Mission observations and unlocks',
  yields: 'Crafting yields',
  columns: 'Column order and visibility',
  income: 'Income',
}
export type Section = keyof typeof sections

const fixed = new Map<string, Section>([
  ['gtnp:crew', 'crew'],
  ['gtnp:unlocked', 'missions'],
  ['gtnp:presets', 'presets'],
  ['gtnp:profession-levels', 'levels'],
  ['gtnp:column-order', 'columns'],
  ['gtnp:hidden-columns', 'columns'],
  ['gtnp:income', 'income'],
])

function sectionOf(key: string) {
  const match = /^gtnp:(\d+(?:\.\d+)+[a-z]*|—)(:yields)?$/i.exec(key)
  return match ? match[2] ? 'yields' : 'missions' : fixed.get(key)
}

function record(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function count(v: unknown, min = 1) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min
}

function validRun(run: unknown) {
  return record(run) && typeof run.id === 'string' &&
    typeof run.outcome === 'string' && ['normal', 'exceptional', 'failure', 'unknown'].includes(run.outcome) &&
    Array.isArray(run.rewards) && run.rewards.every((reward: unknown) =>
      record(reward) && typeof reward.itemId === 'string' && /^\d+$/.test(reward.itemId) && count(reward.quantity, 0))
}

function strings(v: unknown) {
  return Array.isArray(v) && v.every(item => typeof item === 'string')
}

function valid(section: Section, key: string, value: unknown) {
  switch (section) {
    case 'crew':
      return record(value) && Object.keys(value).every(k => k === 'companions' && count(value[k]))
    case 'levels':
      return record(value) && Object.values(value).every(n => typeof n === 'number' && validLevel(n))
    case 'missions':
      if (key === 'gtnp:unlocked') return record(value) && Object.entries(value).every(([id, n]) => /^\d+$/.test(id) && n === 1)
      return record(value) && Object.entries(value).every(([id, note]) =>
        /^\d+$/.test(id) && record(note) && note.missionId === id && note.patch === key.slice(5) &&
        (note.timeMs === null || count(note.timeMs)) && Array.isArray(note.runs) && note.runs.every(validRun))
    case 'yields':
      return record(value) && Object.entries(value).every(([id, n]) => /^\d+$/.test(id) && count(n))
    case 'columns':
      return strings(value)
    case 'presets':
      return Array.isArray(value) && parsePresets(JSON.stringify(value)).length === value.length &&
        value.every(p => strings(p.hidden) && strings(p.columnOrder))
    case 'income':
      parseEntries(JSON.stringify(value))
      return Array.isArray(value)
  }
}

export function savedSections(storage: Storage) {
  const saved = new Map<string, Section>()
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)!
    const section = sectionOf(key)
    if (section) saved.set(key, section)
  }
  return saved
}

const format = 'gtnp-backup-v1'

export function exportData(storage: Storage, selected: Section[]) {
  const data: Record<string, unknown> = {}
  for (const [key, section] of savedSections(storage)) {
    if (!selected.includes(section)) continue
    const value: unknown = JSON.parse(storage.getItem(key)!)
    if (!valid(section, key, value)) throw Error(sections[section])
    data[key] = value
  }
  if (!Object.keys(data).length) throw Error('Empty selection')
  return JSON.stringify({ format, data }, null, 2)
}

export function prepareImport(raw: string) {
  const file: unknown = JSON.parse(raw)
  if (!record(file) || file.format !== format || !record(file.data)) throw Error('Unknown format')
  const labels = new Set<string>()
  const changes = Object.entries(file.data).map(([key, value]) => {
    const section = sectionOf(key)
    if (!section || !valid(section, key, value)) throw Error('Invalid section')
    const patch = section === 'missions' || section === 'yields' ? ' · ' + key.split(':')[1] : ''
    labels.add(key === 'gtnp:unlocked' ? 'Mission unlocks' : sections[section] + patch)
    return { key, raw: JSON.stringify(value) }
  })
  if (!changes.length) throw Error('Empty backup')
  return {
    labels: [...labels],
    apply(storage: Storage) {
      const previous = changes.map(({ key }) => storage.getItem(key))
      let written = 0
      try {
        for (const change of changes) {
          storage.setItem(change.key, change.raw)
          written++
        }
      } catch (error) {
        // Undo completed writes if the browser runs out of storage.
        while (written > 0) {
          const { key } = changes[--written]
          const old = previous[written]
          if (old === null) storage.removeItem(key)
          else storage.setItem(key, old)
        }
        throw error
      }
    },
  }
}
