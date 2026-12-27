import { availablePaths, selectPath } from '../src/paths.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { estimate, expected } from '../src/profit.ts'
const { recipe, mission, quotes } = JSON.parse(readFileSync('docs/gtn-example.json', 'utf8'))
const id = recipe.output.itemId
const crystal = recipe.materials[2].itemId
function setup() {
  const book = {
    server: { id: quotes[0].serverId, asOf: quotes[0].asOf },
    rows: new Map(quotes.map((q) => [q.itemId, { ...q.listing }])),
  }
  const settings = { index: { outputs: new Map(), drops: new Map() }, notes: {}, paths: {}, patch: '8.0.0c' }
  return {
    book,
    settings,
    calculate: (r = recipe, strategy = 'buy-inputs') => estimate(id, book, settings, strategy, r),
  }
}
test('Market, loss, multi-output and supply', () => {
  const { book, calculate } = setup()
  const x = calculate()
  assert.deepEqual(
    [x.cost, x.profitPerBatch, x.profitPerUnit, x.profitPerHour],
    [2808, -1460, -1460, -109500],
  )
  assert.equal(calculate({ ...recipe, output: { itemId: id, quantity: 3 } }).profitPerUnit, 412)
  book.rows.get(id).market = null
  assert.equal(calculate().profitPerBatch, null)
  book.rows.get(id).market = 0
  assert.equal(calculate().profitPerBatch, -2808)
  book.rows.get(crystal).units = 1
  assert.equal(calculate().cost, null)
})
test('Personal normal runs include zero, omit unknowns and defer to published fields', () => {
  const note = {
    runs: [2, 4, 0, null].map((quantity) => ({
      outcome: 'normal',
      rewards: quantity == null ? [] : [{ itemId: crystal, quantity }],
    })),
  }
  note.runs.push({ outcome: 'exceptional', rewards: [{ itemId: crystal, quantity: 99 }] })
  assert.deepEqual(expected({ ...mission, drops: null }, crystal, note), {
    units: 2,
    count: 3,
    basis: 'Observed yield',
  })
  note.runs[0].rewards[0].quantity = 14
  assert.equal(expected(mission, crystal, note).units, 2)
})
test('Mission rewards never share revenue or cost', () => {
  const { book, settings } = setup()
  const m = structuredClone(mission)
  m.drops.normal.push({ ...m.drops.normal[0], itemId: id, dropProbability: 0.5 })
  for (const [item, quantity] of [
    [id, 1],
    [crystal, 2],
  ]) {
    const x = estimate(item, book, settings, 'self-supply', m)
    assert.equal(x.profitPerBatch, quantity * book.rows.get(item).market - 80)
    assert.equal(x.totalTimeMs, 144000)
  }
})
test('Whole nested batches, sequential time and cycle detection', () => {
  const { settings, calculate } = setup()
  const intermediate = recipe.materials[0].itemId
  const sub = {
    ...recipe,
    output: { itemId: intermediate, quantity: 3 },
    materials: [{ itemId: crystal, quantity: 3 }],
  }
  settings.index.outputs.set(intermediate, [sub])
  settings.index.drops.set(crystal, [mission])
  const root = { ...recipe, materials: [{ itemId: intermediate, quantity: 4 }] }
  const x = calculate(root, 'self-supply')
  assert.equal(x.cost, 240)
  assert.equal(x.totalTimeMs, 576000)
  sub.materials = [{ itemId: intermediate, quantity: 1 }]
  assert.equal(calculate(root, 'self-supply').missing[0].reason, 'Recipe cycle')
})

test('Normal reward ranges use the minimum until valid personal samples exist', () => {
  const { book, settings } = setup()
  const drop = { itemId: crystal, minQuantity: 5, maxQuantity: 10, dropProbability: 1 }
  const m = { ...mission, cost: 125, drops: { normal: [drop] } }
  book.rows.get(crystal).market = 89
  const notes = (...values) => ({
    runs: values.map((quantity) => ({ outcome: 'normal', rewards: [{ itemId: crystal, quantity }] })),
  })
  const calculate = () => estimate(crystal, book, settings, 'self-supply', m)
  assert.equal(calculate().profitPerBatch, 320)
  assert.equal(calculate().profitPerHour, 8000)
  assert.deepEqual(expected(m, crystal, notes(0, 4, 11)), { units: 5, count: 0, basis: 'Published minimum' })
  assert.deepEqual(expected(m, crystal, notes(0, 4, 5, 6, 10, 11)), {
    units: 7,
    count: 3,
    basis: 'Observed yield',
  })
  settings.notes[m.id] = notes(6, 20)
  assert.equal(calculate().profitPerBatch, 409)
  drop.dropProbability = 0.5
  assert.equal(expected(m, crystal).units, 2.5)
  assert.deepEqual(expected(m, crystal, notes(0, 6, 11)), { units: 3, count: 2, basis: 'Observed yield' })
})

test('Best eligible mission, manual fallback and level changes apply to nested materials', () => {
  const { settings, calculate } = setup()
  const missions = [1, 150, 300, 400].map((skillLevel) => ({
    ...mission, id: String(skillLevel), skillLevel, deprecated: skillLevel === 400,
  }))
  settings.index.drops.set(crystal, missions)
  const selected = () => calculate(recipe, 'self-supply').scenario.plan.source.inputs[2].source.missionId
  assert.equal(selected(), '300')
  settings.levels = { [mission.skillId]: 150 }
  assert.equal(selected(), '150')
  settings.paths[crystal] = '1'
  assert.equal(selected(), '1')
  settings.paths[crystal] = '300'
  assert.equal(selected(), '150')
  settings.levels[mission.skillId] = 0
  assert.equal(selected(), undefined)
})

test('Trainer beats a schematic of the same skill only when available, manual choices win', () => {
  const { settings } = setup()
  const schematic = { ...recipe, id: '1', skillLevel: 200, sources: [{ type: 'schematic-item' }] }
  const trainer = { ...recipe, id: '2', skillLevel: 120, sources: [{ type: 'trainer' }] }
  settings.index.outputs.set(id, [schematic, trainer])
  const paths = availablePaths(id, settings.index)
  assert.equal(selectPath(paths), trainer)
  assert.equal(selectPath(paths, '1'), schematic)
  assert.equal(selectPath([schematic, { ...trainer, skillId: 'other' }]), schematic)
  assert.equal(selectPath(availablePaths(id, settings.index, { [recipe.skillId]: 119 })), undefined)
})
