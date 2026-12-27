import { materialDetails, missionMatch, parseMaterial } from '../src/materials.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { compareRows, readSort, sortEqualWeight, filters, professions } from '../src/marketView.ts'
import { fmt, keys, moveColumn } from '../src/columns.ts'
import { parsePresets, presetSearch, presetValues } from '../src/presets.ts'
import { formatDuration, parseDuration } from '../src/duration.ts'

test('Presets restore filters and multi-sort without overwriting crafting paths', () => {
  const search = new URLSearchParams({
    server: '1', q: 'a & b', category: '3,4.2', skills: '7,9', role: 'used', sold7dMin: '1',
    ratioMin: '-5', buyHourMax: '0', sort: 'lowest,units', dir: 'asc,desc', sortMode: 'equal',
  })
  const view = {
    name: 'Trade', pinned: true, multi: true, hidden: ['grade', 'lastSold'],
    columnOrder: keys(true).reverse(), search: presetSearch('?' + search + '&paths=1.2&page=4&obtainable=1'),
  }
  const [preset] = parsePresets(JSON.stringify([view]))
  assert.deepEqual(preset, view)
  assert.deepEqual(new URLSearchParams(preset.search), search)
  const values = presetValues(preset.search)
  assert.equal(values.unitsMax, null)
  assert.equal(values.paths, undefined)
  assert.equal(values.page, undefined)
  for (const key of search.keys()) assert.equal(presetValues('')[key], null)
})

test('Presets ignore broken records and reconcile saved columns with the current table', () => {
  const saved = {
    name: 'Old', search: '', multi: false, hidden: ['name', 'removed', 'units'],
    columnOrder: ['market', 'removed', 'market'],
  }
  const presets = parsePresets(JSON.stringify([null, {}, saved]))
  assert.equal(presets.length, 1)
  assert.equal(presets[0].pinned, false)
  assert.deepEqual(presets[0].hidden, ['units'])
  assert.deepEqual(presets[0].columnOrder, ['market', ...keys(true).filter((key) => key !== 'market')])
})

test('Compact durations omit zero units and preserve saved milliseconds', () => {
  assert.equal(formatDuration(null), 'Unknown')
  assert.equal(formatDuration(0), '0s')
  assert.equal(formatDuration(59_999.9), '1m')
  for (const [ms, label] of [
    [500, '0.5s'], [45_000, '45s'], [90_000, '1m 30s'], [3_600_000, '1h'],
    [3_605_001, '1h 5.001s'], [90_061_000, '25h 1m 1s'],
  ]) {
    assert.equal(formatDuration(ms), label)
    assert.equal(parseDuration(label), ms)
  }
})

test('Duration input accepts seconds and abbreviated units', () => {
  assert.equal(parseDuration('3600'), 3_600_000)
  assert.equal(parseDuration(' 1H5m30s '), 3_930_000)
  for (const invalid of ['', '0s', '-5', '2h 5', '1m 2m', '1.2345s', 'abc'])
    assert.equal(parseDuration(invalid), null)
})

test('Columns move in both directions without changing the default order', () => {
  const initial = keys(true)
  const moved = moveColumn(initial, true, 'lastMedian', 'name')
  assert.deepEqual(moved, ['lastMedian', ...initial.slice(0, -1)])
  assert.deepEqual(moveColumn(moved, true, 'lastMedian', 'lastSold'), initial)
  assert.deepEqual(initial, keys(true))
})

test('Reordering the combined market preserves server-only column positions', () => {
  const initial = keys(true)
  const moved = moveColumn(initial, false, 'market', 'highest')
  assert.deepEqual(keys(false, moved).slice(4, 6), ['market', 'highest'])
  assert.deepEqual(keys(true, moved).slice(4, 7), ['market', 'changedAt', 'highest'])
  assert.deepEqual(moveColumn(moved, false, 'highest', 'market'), initial)
})

test('Highest remains in both markets, server-only keys resume after selection', () => {
  for (const single of [true, false]) assert.ok(keys(single).includes('highest'))
  const order = readSort('buyUnit,market,market,missing,lowest', 'desc,asc,desc,desc,desc', false)
  assert.deepEqual(order, [
    { key: 'market', direction: 'ascending' },
    { key: 'lowest', direction: 'descending' },
  ])
  assert.equal(readSort('buyUnit', 'asc', true)[0].key, 'buyUnit')
})
test('Sort by priority with missing fields last and exact item ID ties', () => {
  const rows = [
    [null, 1],
    [10, 9],
    [10, null],
    [2, 5],
    [2, 0],
    [null, 8],
    [2, 5],
  ].map(([lowest, units], i) => ({ lowest, units, itemId: '1614096448109083542' + i }))
  const order = readSort('lowest,units', 'asc,desc', true)
  const result = rows.toReversed().sort(compareRows(order))
  assert.deepEqual(
    result.map((r) => r.itemId.at(-1)),
    ['3', '6', '4', '1', '2', '5', '0'],
  )
})
test('Equal weight is independent of column order and every unique column can change the result', () => {
  const rows = [
    { itemId: 'b', lowest: 1, units: 20, market: 30 },
    { itemId: 'c', lowest: 2, units: 10, market: 10 },
    { itemId: 'a', lowest: 3, units: 30, market: 20 },
  ]
  const order = readSort('lowest,units,market', 'asc,desc,asc', true)
  const ids = (columns) => sortEqualWeight(rows, columns).map((r) => r.itemId)
  // Cyclic ranks (1,2,3), (2,3,1), (3,1,2) tie on average.
  assert.deepEqual(ids(order), ['a', 'b', 'c'])
  for (const [i, column] of order.entries()) {
    const direction = column.direction === 'ascending' ? 'descending' : 'ascending'
    const changed = order.with(i, { ...column, direction })
    assert.notDeepEqual(ids(changed), ids(order), column.key)
    assert.deepEqual(ids(changed.toReversed()), ids(changed))
    assert.deepEqual(ids([changed[1], changed[2], changed[0]]), ids(changed))
  }
})

test('Equal weight averages tied places and assigns every missing value the last place', () => {
  const rows = [
    { itemId: 'd', units: 9, lowest: 4 },
    { itemId: 'e', units: 9, lowest: 3 },
    { itemId: 'c', units: 2, lowest: 2 },
    { itemId: 'a', units: null, lowest: 1 },
    { itemId: 'b', lowest: 5 },
  ]
  const order = readSort('units,lowest', 'desc,asc', true)
  // Rank sums in input order are 5.5, 4.5, 5, 6, 10.
  assert.deepEqual(sortEqualWeight(rows, order).map((r) => r.itemId), ['e', 'c', 'd', 'a', 'b'])
})

test('Batch filters and sorting apply only to single servers', () => {
  const query = '?buyBatchMin=-15&ownBatchMax=25'
  const f = filters(query, true, [])
  assert.ok(f.matches({ buyBatch: -15, ownBatch: 25 }))
  assert.ok(!f.matches({ buyBatch: -16, ownBatch: 25 }))
  assert.ok(!f.matches({ buyBatch: 0, ownBatch: 26 }))
  assert.ok(!f.matches({ buyBatch: null, ownBatch: 20 }))
  assert.equal(filters(query, false, []).count, 0)
  assert.deepEqual(readSort('buyBatch,ownBatch', 'desc,asc', true).map((o) => o.key), ['buyBatch', 'ownBatch'])
  assert.equal(readSort('buyBatch,ownBatch', 'desc,asc', false)[0].key, 'sold30d')
})

test('Signed ranges include bounds and reject missing values and inverted limits', () => {
  const f = filters('?buyUnitMin=-20&buyUnitMax=0&marketMin=0', true, [])
  for (const buyUnit of [-20, 0]) assert.ok(f.matches({ buyUnit, market: 0 }))
  for (const buyUnit of [-21, 1, null]) assert.ok(!f.matches({ buyUnit, market: 0 }))
  assert.ok(!filters('?marketMin=8&marketMax=5', true, []).matches({ market: 6 }))
  assert.ok(filters('?buyUnitMin=10', false, []).matches({ buyUnit: null }))
})
test('Match any selected profession across active recipes and missions', () => {
  const skills = ['artifice', 'archaeology', 'slicing']
  const index = {
    outputs: new Map(),
    inputs: new Map([['1', [{ skillId: 'artifice' }]]]),
    drops: new Map([['1', [{ skillId: 'archaeology' }, { skillId: 'slicing', deprecated: true }]]]),
  }
  const row = professions(
    { id: '1' },
    index,
    skills.map((id) => ({ id, name: id })),
  )
  assert.ok(filters('?skills=slicing,artifice', true, skills).matches(row))
  assert.ok(!filters('?skills=slicing', true, skills).matches(row))
  assert.ok(filters('?skills=archaeology', true, skills).matches(row))
})

test('Price uses Lowest independently of Market, with signed percentage bounds', () => {
  const f = filters('?lowestMax=80&marketMin=100&ratioMin=-25&ratioMax=-20', true, [])
  assert.equal(f.count, 3)
  assert.ok(f.matches({ lowest: 80, market: 100, ratio: -20 }))
  assert.ok(!f.matches({ lowest: 81, market: 100, ratio: -20 }))
  assert.ok(!f.matches({ lowest: 80, market: 99, ratio: -20 }))
  assert.ok(!f.matches({ lowest: 80, market: 120, ratio: -33 }))
})
test('Grade and median ranges require data, Last median only applies per server', () => {
  for (const key of ['median7d', 'median30d', 'lastMedian', 'grade']) {
    const f = filters('?' + key + 'Min=2&' + key + 'Max=5', true, [])
    assert.ok(f.matches({ [key]: 5 }))
    for (const v of [null, 1, 6]) assert.ok(!f.matches({ [key]: v }))
  }
  assert.ok(filters('?lastMedianMin=10', false, []).matches({ lastMedian: null }))
})

test('Material types and acquisition skills use the whole FQN', () => {
  const cases = [
    ['arc.crystal.premium.clear_grade9', 'Power Crystal', 9, 'archaeology'],
    ['arc.crystal.premium.red_grade10', 'Color Crystal', 10, 'archaeology'],
    ['tre.crystal.artifact.grade9', 'Gemstone', 9, 'treasure-hunting'],
    ['supplement.rawsynth.standard.grade9', 'Crafting Material', 9, 'archaeology'],
    ['arc.tablet.premium.grade9', 'Artifact Fragment', 9, 'archaeology'],
    ['arc.crystal.premium.harvest_04c_clear', 'Power Crystal', 4, 'archaeology'],
    ['und.hypo.prototype.mission_02a', 'Medical Supplies', 1, 'diplomacy'],
    ['dip.fabric.prototype.mission_03a', 'Luxury Fabric', 2, 'underworld-trading'],
    ['bio.sample.premium.harvest_11a', 'Biochemical Compound', 8, 'bioanalysis'],
    ['bio.sample.premium.harvest_11b', 'Biochemical Sample', 8, 'bioanalysis'],
    ['sca.scrap.premium.harvest_end01a', 'Scavenged Metal', 6, 'scavenging'],
    ['sli.tech_part.prototype.grade11', 'Sliced Tech Part', 11, 'slicing'],
    ['inv.mesh.artifact.mission_10a', 'Researched Compound', 7, 'investigation'],
  ]
  for (const [suffix, kind, grade, skillId] of cases) {
    assert.deepEqual(parseMaterial('itm.mat.craft.' + suffix), { kind, grade, skillId }, suffix)
  }
  assert.deepEqual(parseMaterial('itm.gen.artifice.combo_mat.prototype.grade11_slicing'), {
    kind: 'Crafting Component',
    skillId: 'artifice',
    grade: 11,
  })
  for (const fqn of [null, '', 'itm.gen.armor.grade9', 'itm.mat.craft.unknown']) {
    assert.deepEqual(parseMaterial(fqn), {})
  }
})

test('Jedipedia exceptions distinguish retired materials and the unbound food by ID', () => {
  const retired = materialDetails['16141020474498037656']
  assert.equal(retired.kind, 'Obsolete Material')
  assert.equal(retired.skillId, 'archaeology')
  assert.equal(retired.grade, undefined)
  assert.equal(materialDetails['16141009717248233510'].fqn, 'itm.potion.food.ooc_regen_tier05')
  assert.equal(materialDetails['16141022802338741085'], undefined)
  const ossus = Object.values(materialDetails).filter((m) => m.fqn.includes('.ossus.'))
  assert.equal(new Set(ossus.map((m) => m.fqn)).size, 5)
  assert.ok(ossus.every((m) => !m.grade && !m.skillId))
})

test('Named rewards match whole item names and respect grade and skill', () => {
  const thread = {
    name: 'Cranoran Thread',
    ...parseMaterial('itm.mat.craft.supplement.rawsynth.standard.grade9'),
  }
  const bendu = { skillId: 'archaeology', grade: 9, rewardText: 'Grade 9: Cranoran Thread' }
  assert.equal(missionMatch(thread, bendu), 'name')
  assert.equal(missionMatch(thread, { ...bendu, rewardText: 'Grade 9: CRANORAN  THREAD.\n' }), 'name')
  assert.equal(missionMatch(thread, { ...bendu, rewardText: 'Grade 9: Cranoran Threads' }), undefined)
  assert.equal(missionMatch(thread, { ...bendu, skillId: 'scavenging' }), undefined)
  assert.equal(missionMatch(thread, { ...bendu, grade: 8 }), undefined)
  assert.equal(missionMatch(thread, { ...bendu, rewardText: null }), undefined)
  const cloth = { ...bendu, grade: 11, rewardText: 'Grade 11: Veda Cloth' }
  assert.equal(missionMatch({ ...thread, grade: 11, name: 'Premium Veda Cloth' }, cloth), 'name')
  assert.equal(missionMatch({ ...thread, grade: 8, name: 'Veda Cloth' }, cloth), undefined)
})

test('Alternate mission labels remain suggestions for the matching material family', () => {
  function match(skillId, kind, rewardText) {
    return missionMatch({ name: 'Test item', skillId, grade: 10, kind }, { skillId, grade: 10, rewardText })
  }
  assert.equal(match('diplomacy', 'Medical Supplies', 'Grade 10 Medical Equipment'), 'type')
  assert.equal(match('underworld-trading', 'Luxury Fabric', 'Grade 10 Underworld Fabrics'), 'type')
  assert.equal(match('underworld-trading', 'Luxury Fabric', 'Grade 10 Underworld Metals and Fabrics'), 'type')
  assert.equal(match('archaeology', 'Power Crystal', 'Grade 10 Crystals and Artifact Fragments'), 'type')
  assert.equal(
    match('archaeology', 'Color Crystal', 'Grade 10 Power Crystals and Artifact Fragments'),
    undefined,
  )
  assert.equal(match('archaeology', 'Power Crystal', 'Grade 10 Power Crystals'), 'type')
})

test('Profession roles distinguish use from acquisition and check the selected source level', () => {
  const skills = ['artifice', 'treasure-hunting', 'archaeology']
  const index = {
    outputs: new Map([['1', [{ skillId: 'artifice', skillLevel: 350 }]]]),
    inputs: new Map([['1', [
      { skillId: 'artifice', skillLevel: 200 },
      { skillId: 'artifice', skillLevel: 1, deprecated: true },
    ]]]),
    drops: new Map([['1', [{ skillId: 'treasure-hunting', skillLevel: 80 }]]]),
    gathering: new Map([['1', [{ skillId: 'archaeology', requiredRank: 100 }]]]),
  }
  const check = (search, levels) => filters(search, true, skills).matches(
    professions({ id: '1' }, index, skills.map((id) => ({ id, name: id })), levels),
  )
  const low = { artifice: 349, 'treasure-hunting': 79, archaeology: 99 }
  assert.ok(!check('?skills=archaeology,treasure-hunting', low))
  assert.ok(check('?skills=archaeology', { ...low, archaeology: 100 }))
  assert.ok(check('?skills=artifice', low))
  assert.ok(!check('?skills=artifice', { artifice: 0 }))
  assert.ok(!check('?role=used&skills=artifice', { artifice: 199 }))
  assert.ok(check('?role=used&skills=artifice', { ...low, artifice: 200 }))
  assert.ok(check('?role=used&skills=artifice', low))
  assert.ok(!check('?role=used&skills=treasure-hunting'))
  assert.ok(!check('?role=acquired&skills=artifice', low))
  assert.ok(check('?role=acquired&skills=artifice,treasure-hunting', { artifice: 0 }))
  assert.ok(check('?role=acquired&skills=artifice', { ...low, artifice: 350 }))
})

test('Category labels alone do not match and roles without selected skills leave the market unfiltered', () => {
  const index = { outputs: new Map(), inputs: new Map(), drops: new Map() }
  const row = professions({ id: '1', skillId: 'a', sub: 'B' }, index, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])
  assert.equal(row.profession, 'A, B')
  for (const role of ['used', 'acquired', 'related']) {
    const query = '?role=' + role + '&obtainable=1'
    assert.ok(filters(query, true, ['a', 'b']).matches(row))
    assert.ok(!filters(query + '&skills=a,b', true, ['a', 'b']).matches(row))
  }
})

test('Solo and crew totals filter in seconds on both market views', () => {
  for (const single of [true, false]) {
    const query = 'soloSecondsMin=140&crewSecondsMax=105'
    const view = filters(query, single, [])
    assert.equal(view.count, 2)
    assert.equal(view.matches({ soloSeconds: 140, crewSeconds: 105 }), true)
    assert.equal(view.matches({ soloSeconds: 139, crewSeconds: 105 }), false)
    assert.equal(view.matches({ soloSeconds: 140, crewSeconds: 106 }), false)
    assert.equal(view.matches({ soloSeconds: 140, crewSeconds: null }), false)
    assert.equal(readSort('crewSeconds', 'asc', single)[0].key, 'crewSeconds')
    assert.equal(presetSearch(query), query)
  }
})

test('Potential filters support losses, unlimited throughput, server selection and presets', () => {
  for (const key of ['buyMaxHour', 'buyMaxUnit', 'ownMaxHour', 'ownMaxUnit']) {
    const query = key + 'Min=-15&' + key + 'Max=11'
    const view = filters(query, true, [])
    assert.equal(view.matches({ [key]: -15 }), true)
    assert.equal(view.matches({ [key]: 12 }), false)
    assert.equal(view.matches({ [key]: null }), false)
    assert.equal(view.matches({ [key]: Infinity }), false)
    assert.equal(filters(query, false, []).count, 0)
    assert.equal(keys(false).includes(key), false)
    assert.equal(readSort(key, 'desc', true)[0].key, key)
    assert.equal(presetSearch(query), query)
  }
})

test('Legacy sold checkbox becomes an editable 7-day range', () => {
  assert.equal(presetSearch('sold=1'), 'sold7dMin=1')
  assert.equal(presetSearch('sold=1&sold7dMin=3'), 'sold7dMin=3')
  assert.equal(filters('sold=1', true, []).matches({ sold7d: 0 }), false)
  assert.equal(filters('sold=1', true, []).count, 1)
  assert.equal(filters('', true, []).matches({ sold7d: 0 }), true)
})

test('Numbers use spaces for groups and a decimal point', () => {
  assert.equal(fmt(-1234567.89), '-1 234 567.89')
  assert.equal(fmt(1000), '1 000')
  assert.equal(fmt(null), '—')
})
