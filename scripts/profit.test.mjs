import { potential, withPotential } from '../src/potential.ts'
import { availablePaths, selectPath } from '../src/paths.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { estimate, expected, unitSale } from '../src/profit.ts'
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
test('GTN tax uses unit prices and inclusive upper limits', () => {
  assert.deepEqual(unitSale(68098), { tax: 6, payout: 64243 })
  for (const [limit, tax] of [
    [1_000_000, 6],
    [10_000_000, 8],
    [100_000_000, 10],
    [500_000_000, 12],
    [1_000_000_000, 14],
  ]) {
    assert.equal(unitSale(limit).tax, tax)
    assert.equal(unitSale(limit + 1).tax, tax + 2)
  }
  const { book, calculate } = setup()
  book.rows.get(id).market = 68098
  assert.equal(calculate({ ...recipe, output: { itemId: id, quantity: 20 } }).netRevenue, 20 * 64243)
})

test('Market, loss, multi-output and supply', () => {
  const { book, calculate } = setup()
  const x = calculate()
  assert.deepEqual(
    [x.cost, x.profitPerBatch, x.profitPerUnit, x.profitPerHour],
    [2808, -1536, -1536, -115200],
  )
  assert.equal(calculate({ ...recipe, output: { itemId: id, quantity: 3 } }).profitPerUnit, 336)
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
    assert.equal(x.profitPerBatch, quantity * Math.round(book.rows.get(item).market / 1.06) - 80)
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
  assert.equal(calculate().profitPerBatch, 295)
  assert.equal(calculate().profitPerHour, 7375)
  assert.deepEqual(expected(m, crystal, notes(0, 4, 11)), { units: 5, count: 0, basis: 'Published minimum' })
  assert.deepEqual(expected(m, crystal, notes(0, 4, 5, 6, 10, 11)), {
    units: 7,
    count: 3,
    basis: 'Observed yield',
  })
  settings.notes[m.id] = notes(6, 20)
  assert.equal(calculate().profitPerBatch, 379)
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

test('Companions respect dependencies, including the 105 second critical path', () => {
  const { settings, calculate } = setup()
  function craft(itemId, seconds, ...inputs) {
    const r = { ...recipe, id: itemId, timeMs: seconds * 1000, output: { itemId, quantity: 1 },
      materials: inputs.map(itemId => ({ itemId, quantity: 1 })) }
    settings.index.outputs.set(itemId, [r])
    return r
  }
  const root = craft(id, 60, 'B', 'C', 'G')
  craft('B', 30, 'D', 'E')
  craft('C', 25)
  craft('G', 5)
  craft('D', 15)
  craft('E', 5)
  for (const [companions, seconds] of [[undefined, 105], [2, 105], [1, 140]]) {
    settings.companions = companions
    const x = calculate(root, 'self-supply')
    assert.equal(x.totalTimeMs, 140000)
    assert.equal(x.crewTimeMs, seconds * 1000)
    assert.equal(x.exact, true)
  }
  settings.companions = 2
  for (const key of ['B', 'C', 'G']) craft(key, 30)
  assert.equal(calculate(root, 'self-supply').crewTimeMs, 120000)
})

test('Requested units use whole batches and sell only the target, observations replace assumptions', () => {
  const { settings, calculate } = setup()
  settings.quantities = { [id]: 5 }
  settings.companions = 2
  const root = { ...recipe, output: { itemId: id, quantity: null }, materials: [{ itemId: crystal, quantity: 4 }] }
  settings.index.drops.set(crystal, [{ ...mission, drops: null }])
  const run = () => calculate(root, 'self-supply')
  assert.equal(run().scenario.plan.source.assumed, true)
  assert.equal(run().cost, 5 * mission.cost)
  settings.craftYields = { [root.id]: 2 }
  const x = run()
  assert.equal(x.netRevenue, 5 * 1272)
  assert.equal(x.cost, 3 * mission.cost)
  assert.equal(x.scenario.plan.source.inputs[0].quantity, 12)
  assert.equal(x.scenario.plan.source.inputs[0].source.assumed, true)
  settings.notes[mission.id] = { runs: [{ outcome: 'normal', rewards: [{ itemId: crystal, quantity: 6 }] }] }
  assert.equal(run().cost, 2 * mission.cost)
  assert.equal(run().crewTimeMs, mission.timeMs + 2 * recipe.timeMs)
})

test('Artifice with four companions reaches both ceilings without a huge order', () => {
  const { book, settings } = setup()
  settings.companions = 4
  settings.quantities = { [id]: 100000000 }
  book.rows.get(id).market = 898
  const root = { ...recipe, timeMs: 48000, materials: [] }
  for (const [name, cost, seconds, units] of [
    ['Slaves of Begeren', 125, 144, 5],
    ['Memoirs of a Crimelord', 386, 270, 6],
    ['Rejuvenation', 600, 270, 8],
  ]) {
    root.materials.push({ itemId: name, quantity: 2 })
    settings.index.drops.set(name, [{
      ...mission, id: name, cost, timeMs: seconds * 1000,
      drops: { normal: [{ itemId: name, dropProbability: 1, minQuantity: units }] },
    }])
  }
  const best = potential(id, book, settings, 'self-supply', root)
  assert.equal(best.unit.quantity, 60)
  assert.equal(best.unit.profit.toFixed(2), '518.33')
  assert.equal(best.hour.quantity, 240)
  assert.equal(best.hour.profit.toFixed(2), '28369.44')
  settings.index.outputs.set(id, [root])
  const row = withPotential({ itemId: id }, book, settings)
  assert.equal(row.ownMaxUnit, best.unit.profit)
  assert.equal(row.ownMaxHour, best.hour.profit)
  assert.equal(row.ownPotential.unit.quantity, 60)
  assert.equal(row.ownPotential.hour.quantity, 240)
  assert.equal(settings.quantities[id], 100000000)
  for (const { quantity } of [best.unit, best.hour]) {
    settings.quantities[id] = quantity
    const actual = estimate(id, book, settings, 'self-supply', root)
    assert.equal(actual.profitPerUnit, best.unit.profit)
    if (quantity === 240) assert.equal(actual.profitPerHour, best.hour.profit)
  }
  settings.companions = 1
  assert.equal(potential(id, book, settings, 'self-supply', root).hour.quantity, 60)
  delete settings.companions
  assert.equal(potential(id, book, settings, 'self-supply', root).hour, 'unbounded')
})

test('Purchased inputs respect stock and full output batches even when the current order exceeds stock', () => {
  const { book, settings } = setup()
  settings.companions = 4
  settings.quantities = { [id]: 1000 }
  const root = { ...recipe, output: { itemId: id, quantity: 3 }, materials: [{ itemId: crystal, quantity: 2 }] }
  Object.assign(book.rows.get(crystal), { units: 5, lowest: 1 })
  const best = () => potential(id, book, settings, 'buy-inputs', root)
  assert.equal(best().unit.quantity, 3)
  assert.equal(best().hour.quantity, 6)
  settings.index.outputs.set(id, [root])
  const row = withPotential({ itemId: id }, book, settings)
  assert.equal(row.buyMaxHour, best().hour.profit)
  assert.equal(row.buyMaxUnit, best().unit.profit)
  assert.equal(row.buyPotential.hour.quantity, 6)
  book.rows.get(crystal).lowest = 5000
  assert.equal(best().hour.quantity, 3)
  book.rows.get(crystal).units = 1
  assert.equal(best(), null)
})

test('Fractional mission observations and assumed yields support whole item targets', () => {
  const { book, settings } = setup()
  settings.companions = 4
  book.rows.get(crystal).market = 2000
  const root = { ...mission, drops: null }
  const best = () => potential(crystal, book, settings, 'self-supply', root)
  assert.equal(best().assumed, true)
  assert.equal(best().hour.quantity, 4)
  settings.notes[root.id] = { runs: [3, 4, 3].map(quantity => ({
    outcome: 'normal', rewards: [{ itemId: crystal, quantity }],
  })) }
  assert.equal(best().unit.quantity, 10)
  assert.equal(best().hour.quantity, 40)
  book.rows.get(crystal).market = null
  assert.equal(best(), null)
})

test('Shared drops are pooled before rounding across nested crafts', () => {
  const { book, settings } = setup()
  settings.companions = 2
  const materials = ['left', 'right'].map(itemId => ({ itemId, quantity: 1 }))
  for (const { itemId } of materials) {
    settings.index.outputs.set(itemId, [{ ...recipe, id: itemId, output: { itemId, quantity: 2 },
      materials: [{ itemId: crystal, quantity: 1 }] }])
  }
  settings.index.drops.set(crystal, [mission])
  const root = { ...recipe, materials }
  const best = potential(id, book, settings, 'self-supply', root)
  assert.equal(best.unit.quantity, 2)
  assert.equal(best.unit.profit, 1272 - mission.cost / 2)
  assert.equal(best.hour.quantity, 4)
  settings.quantities = { [id]: 4 }
  assert.equal(estimate(id, book, settings, 'self-supply', root).profitPerHour, best.hour.profit)
  book.rows.get(id).market = 1
  assert.ok(potential(id, book, settings, 'self-supply', root).hour.profit < 0)
})
test('one mission run tracks distinct yields and keeps blanks separate from zero drops', () => {
  const m = { drops: { normal: [] } }
  const note = { runs: [
    { outcome: 'normal', rewards: [{ itemId: '1', quantity: 3 }, { itemId: '2', quantity: 8 }] },
    { outcome: 'normal', rewards: [{ itemId: '1', quantity: 0 }] },
  ] }
  assert.equal(expected(m, '1', note).units, 1.5)
  assert.equal(expected(m, '2', note).units, 8)
  assert.equal(expected(m, '2', note).count, 1)
})

import { dispatchPlan } from '../src/schedule.ts'

test('unlimited companions reuse slots for crafting and fit short tasks into slack', () => {
  const jobs = new Map([
    ['a', { runs: 1, duration: 10, yield: 1, inputs: [] }],
    ['b', { runs: 3, duration: 3, yield: 1, inputs: [] }],
    ['c', { runs: 1, duration: 2, yield: 1, inputs: [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 3 }] }],
  ])
  const full = dispatchPlan('c', jobs)
  assert.equal(full.workers, 2)
  assert.equal(full.time, 12)
  assert.equal(full.entries.at(-1).start, 10)
  assert.equal(dispatchPlan('c', jobs, 1).time, 21)
})

test('large orders compress full waves and schedule the remainder separately', () => {
  const jobs = new Map([['a', { runs: 10001, duration: 20, yield: 1, inputs: [] }]])
  assert.deepEqual(dispatchPlan('a', jobs, 4).entries, [
    { id: 'a', start: 0, parallel: 4, waves: 2500 },
    { id: 'a', start: 50000, parallel: 1, waves: 1 },
  ])
  assert.equal(dispatchPlan('a', jobs).workers, 10001)
})

function checkDispatch(jobs, route) {
  const events = []
  const runs = new Map()
  for (const { id, start, parallel, waves } of route.entries) {
    const job = jobs.get(id)
    assert.ok(start >= 0 && parallel > 0 && waves > 0)
    runs.set(id, (runs.get(id) ?? 0) + parallel * waves)
    for (let wave = 0; wave < waves; wave++) {
      const time = start + wave * job.duration
      events.push({ id, time, delta: parallel }, { id, time: time + job.duration, delta: -parallel })
    }
  }
  const stock = new Map()
  let busy = 0, peak = 0
  for (const { id, time, delta } of events.sort((a, b) => a.time - b.time || a.delta - b.delta)) {
    assert.ok(time <= route.time)
    busy += delta
    peak = Math.max(peak, busy)
    const job = jobs.get(id)
    if (delta < 0) stock.set(id, (stock.get(id) ?? 0) - delta * job.yield)
    else for (const { itemId, quantity } of job.inputs) {
      const remaining = (stock.get(itemId) ?? 0) - delta * quantity
      assert.ok(remaining >= -1e-9, itemId)
      stock.set(itemId, remaining)
    }
  }
  assert.equal(peak, route.workers)
  for (const [id, job] of jobs) assert.equal(runs.get(id), job.runs)
}

test('minimum crew avoids greedy 3+2 packing and the large-order stage fallback', () => {
  for (const long of [12, 501]) {
    const jobs = new Map([
      ['long', { runs: long, duration: 6, yield: 1, inputs: [] }],
      ['medium', { runs: 2, duration: 3, yield: 1, inputs: [] }],
      ['short', { runs: 3, duration: 2, yield: 1, inputs: [] }],
      ['root', { runs: 1, duration: 1, yield: 1, inputs: [
        { itemId: 'long', quantity: long }, { itemId: 'medium', quantity: 2 }, { itemId: 'short', quantity: 3 },
      ] }],
    ])
    const route = dispatchPlan('root', jobs)
    assert.equal(route.time, 7)
    // All long runs are compulsory. Two more workers each fill six time units.
    assert.equal(route.workers, long + 2)
    checkDispatch(jobs, route)
    assert.deepEqual(dispatchPlan('root', jobs, route.workers), route)
    assert.equal(dispatchPlan('root', jobs, route.workers + 1).time, route.time)
    jobs.get('root').duration++
    assert.ok(dispatchPlan('root', jobs, route.workers).time > route.time)
  }
})

test('minimum crew respects shared fractional output and different branch deadlines', () => {
  const jobs = new Map([
    ['shared', { runs: 2, duration: 2, yield: 1.5, inputs: [] }],
    ['a', { runs: 1, duration: 6, yield: 1, inputs: [{ itemId: 'shared', quantity: 1 }] }],
    ['b', { runs: 1, duration: 4, yield: 1, inputs: [{ itemId: 'shared', quantity: 2 }] }],
    ['other', { runs: 1, duration: 2, yield: 1, inputs: [] }],
    ['root', { runs: 1, duration: 3, yield: 1, inputs: ['a','b','other'].map(itemId => ({ itemId, quantity: 1 })) }],
  ])
  const route = dispatchPlan('root', jobs)
  assert.equal(route.time, 11)
  assert.equal(route.workers, 2)
  checkDispatch(jobs, route)
})

test('minimum crew compresses long sequences without recursive calls per run', () => {
  const jobs = new Map([
    ['long', { runs: 1, duration: 100000, yield: 1, inputs: [] }],
    ['short', { runs: 100000, duration: 1, yield: 1, inputs: [] }],
    ['root', { runs: 1, duration: 1, yield: 1, inputs: [
      { itemId: 'long', quantity: 1 }, { itemId: 'short', quantity: 100000 },
    ] }],
  ])
  const route = dispatchPlan('root', jobs)
  assert.equal(route.workers, 2)
  assert.equal(route.time, 100001)
  assert.deepEqual(route.entries.find(e => e.id === 'short'), { id: 'short', start: 0, parallel: 1, waves: 100000 })
})

test('manual crew minimizes duration for the three-tier Artifice recipe without a prior unlimited search', () => {
  const jobs = new Map()
  let previous
  for (const [id, runs, duration] of [['premium',6,215],['prototype',3,245],['artifact',1,275]]) {
    const inputs = [1610,6430,6430].map((seconds, i) => {
      const itemId = id+i
      jobs.set(itemId, { runs, duration: seconds*1000, yield: 1, inputs: [] })
      return { itemId, quantity: 1 }
    })
    if (previous) inputs.push({itemId:previous, quantity:jobs.get(previous).runs/runs})
    jobs.set(id, {runs,duration:duration*1000,yield:1,inputs})
    previous=id
  }
  const route = dispatchPlan('artifact', jobs, 8)
  assert.equal(route.time, 19810000)
  checkDispatch(jobs, route)
  const faster = dispatchPlan('artifact', jobs, 7)
  assert.equal(faster.time, 21420000)
  assert.equal(faster.exact, true)
  checkDispatch(jobs, faster)
})

test('fixed crew interleaves large orders instead of rounding each material up to a whole wave', () => {
  const jobs = new Map([
    ['a', { runs: 501, duration: 10, yield: 1, inputs: [] }],
    ['b', { runs: 1, duration: 10, yield: 1, inputs: [] }],
    ['root', { runs: 1, duration: 5, yield: 1, inputs: [
      { itemId: 'a', quantity: 501 }, { itemId: 'b', quantity: 1 },
    ] }],
  ])
  const route = dispatchPlan('root', jobs, 2)
  assert.equal(route.time, 2515)
  checkDispatch(jobs, route)
})
