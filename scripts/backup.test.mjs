import assert from 'node:assert/strict'
import test from 'node:test'
import { exportData, prepareImport, sections } from '../src/backup.ts'

function storage(initial) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]))
  return {
    data,
    get length() { return data.size },
    key: i => [...data.keys()][i],
    getItem: key => data.get(key) ?? null,
    setItem: (key, raw) => data.set(key, raw),
    removeItem: key => data.delete(key),
  }
}

const saved = {
  'gtnp:crew': { companions: 8 },
  'gtnp:unlocked': { '123': 1 },
  'gtnp:presets': [{ name: 'Тест', search: 'q=ore', multi: false, pinned: true, hidden: [], columnOrder: ['name'] }],
  'gtnp:profession-levels': { archaeology: 0, slicing: 700 },
  'gtnp:8.0.0c': {
    '123': { missionId: '123', patch: '8.0.0c', timeMs: 12000,
      runs: [{ id: 'run', outcome: 'normal', rewards: [{ itemId: '42', quantity: 0 }] }] },
  },
  'gtnp:7.8.1:yields': { '456': 5 },
  'gtnp:column-order': ['name', 'lowest'],
  'gtnp:hidden-columns': ['grade'],
  'gtnp:income': [{ id: '1', item: 'Ore', server: 'DM', price: 1055, quantity: 3, status: 'sold', basis: 'net' }],
}

test('All saved sections round-trip without unrelated browser data', () => {
  const source = storage({ ...saved, other: 42, 'gtnp:unknown': 'private' })
  const backup = prepareImport(exportData(source, Object.keys(sections)))
  assert.equal(backup.labels.length, 8)
  assert.ok(backup.labels.includes('Mission unlocks'))
  const target = storage({})
  backup.apply(target)
  assert.deepEqual(target.data, storage(saved).data)
})

test('Only selected keys are replaced, and only on confirmation', () => {
  const initial = { 'gtnp:crew': { companions: 1 }, 'gtnp:income': [], 'gtnp:7.7.0': {} }
  const target = storage(initial)
  const backup = prepareImport(exportData(storage(saved), ['income']))
  assert.deepEqual(backup.labels, ['Income'])
  assert.deepEqual(target.data, storage(initial).data)
  backup.apply(target)
  assert.deepEqual(target.data, storage({ ...initial, 'gtnp:income': saved['gtnp:income'] }).data)
})

test('Reject empty, unknown and malformed backups before applying any changes', () => {
  assert.throws(() => prepareImport('broken'))
  assert.throws(() => prepareImport('{"format":"other","data":{}}'))
  for (const data of [{}, { other: 1 }, { 'gtnp:income': [{}] }, { 'gtnp:8.0.0c': { '123': {} } },
    { 'gtnp:crew': { companions: -1 } }, { 'gtnp:profession-levels': { slicing: 701 } },
    { 'gtnp:presets': [null] }, { 'gtnp:hidden-columns': [1] }, { 'gtnp:7.8.1:yields': { '456': 0 } }]) {
    assert.throws(() => prepareImport(JSON.stringify({ format: 'gtnp-backup-v1', data })))
  }
})

test('Storage failure rolls back new and overwritten keys', () => {
  const target = storage({ 'gtnp:crew': { companions: 1 } })
  const before = new Map(target.data)
  const write = target.setItem
  target.setItem = (key, raw) => {
    if (key === 'gtnp:income') throw Error('Quota')
    write(key, raw)
  }
  const backup = prepareImport(exportData(storage(saved), Object.keys(sections)))
  assert.throws(() => backup.apply(target), /Quota/)
  assert.deepEqual(target.data, before)
})
