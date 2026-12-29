import test from 'node:test'
import assert from 'node:assert/strict'
import { indexMaterials, itemKey, purchaseCatalog, suggestedPrice } from '../src/useItemCatalog.ts'
import { planPurchases } from '../src/purchasePlan.ts'
import { purchaseSummary } from '../src/purchaseSummary.ts'
import { unitSale } from '../src/profit.ts'
import { expiresAt, incomeStatus, listingFee, migrateIncome } from '../src/income.ts'
import { expenses, profit, fromUnitDraft, income, incomeView, groupHistory, netTotal, parseEntries, revise, sell, toUnitDraft, unitAmounts, validateBatch } from '../src/income.ts'

const listed = { id: '1', item: 'Crystal', server: 'Star Forge', price: 250, quantity: 3, status: 'listed' }
const sold = { id: '2', item: 'Metal', server: 'Darth Malgus', price: 125, quantity: 5, status: 'sold' }

const start = Date.UTC(2026, 11, 28, 12, 30)
const hour = 3600000

test('Purchase summary groups repeated items and counts only named purchases', () => {
  const item = 'Green Opaque Crystal'
  const lines = [5, 3, 23, 12].map((quantity, i) => ({ item, quantity, total: quantity * (i + 1) }))
  const crystal = { item, quantity: 43, total: 128 }
  assert.deepEqual(purchaseSummary(lines), { items: [crystal], quantity: 43, total: 128 })
  const metal = { item: 'Metal', quantity: 2, total: 50 }
  lines.splice(1, 0, metal)
  lines[2].item = ' green  opaque crystal '
  lines.push({ item: '', quantity: 1, total: 0 })
  assert.deepEqual(purchaseSummary(lines), { items: [crystal, metal], quantity: 45, total: 178 })
})

test('First open dates old records once without inventing a sale time', () => {
  const rows = migrateIncome([listed, sold], start)
  assert.deepEqual(rows, [listed, sold].map(row => ({ ...row, listedAt: start, hours: 48 })))
  assert.deepEqual(migrateIncome(parseEntries(JSON.stringify(rows)), start + hour), rows)
  assert.equal(incomeView(rows, null, '', 'sold', start, start).rows.length, 0)
})

test('One fee per listing, including unsold stock at the precise expiry boundary', () => {
  for (const [hours, fee] of [[12, 100], [24, 125], [48, 250], [72, 500], [168, 1000]]) {
    const row = { ...listed, listedAt: start, hours }
    const end = start + hours * hour
    assert.equal(expiresAt(row), end)
    assert.equal(listingFee(row), fee)
    assert.deepEqual(incomeView([row], null, '', 'listed', end - 1),
      { rows: [row], net: -fee, listed: 3, potential: 708 - fee })
    assert.deepEqual(incomeView([row], null, '', 'expired', end),
      { rows: [row], net: -fee, listed: 0, potential: 0 })
    assert.equal(incomeView([row], null, '', 'listed', end).rows.length, 0)
  }
})

test('Partial sales keep individual times, charge once and filter by the relevant minute', () => {
  const row = { ...listed, listedAt: start, hours: 48 }
  const [first, rest] = sell(row, 1, start + hour)
  const [second, last] = sell(rest, 1, start + 2 * hour)
  const rows = parseEntries(JSON.stringify([first, last, second]))
  const now = start + 3 * hour
  assert.deepEqual(rows.map(listingFee), [250, 0, 0])
  assert.equal(incomeView(rows, null, '', null, now).net, 472 - 250)
  assert.deepEqual(groupHistory(rows).get('crystal'), [second, first, last])
  assert.deepEqual(incomeView(rows, null, '', null, now, start, start).rows, [last])
  assert.deepEqual(incomeView(rows, listed.server, 'cry', 'sold', now, start + hour, start + hour).rows, [first])
  assert.equal(incomeStatus(first, start + 49 * hour), 'sold')
  assert.equal(incomeView([first, second, ...sell(last, 1, now)], null, '').net, 708 - 250)
  assert.throws(() => sell(row, 1, start - 1))
  for (const patch of [{ hours: 13 }, { listedAt: 'bad' }, { soldAt: start - 1 }, { feeAlreadyCounted: 1 }])
    assert.throws(() => parseEntries(JSON.stringify([{ ...first, ...patch }])))
})

test('History retains separate receipts and partial sales at the same price', () => {
  const lot = { ...listed, price: 68098, quantity: 21 }
  const previous = { ...lot, id: '2', status: 'sold', quantity: 2 }
  const receipt = { ...lot, id: '3', status: 'received', quantity: 1, price: 64243 }
  const rows = parseEntries(JSON.stringify([previous, receipt, lot]))
  assert.deepEqual(rows, [previous, { ...receipt, status: 'sold', basis: 'net' }, lot])
  const after = parseEntries(JSON.stringify(revise(rows, lot, sell(lot, 2))))
  assert.deepEqual(after.map(row => row.quantity), [2, 1, 2, 19])
  assert.equal(groupHistory(after).get('crystal').length, 4)
  const { net, potential, listed: units } = incomeView(rows, null, '')
  assert.deepEqual([net, potential, units], [192729, 1349103, 21])
})

test('Batch additions preserve existing IDs and distinguish status, server, name and unit price', () => {
  const extra = [
    { ...listed, id: '3', status: 'sold' },
    { ...listed, id: '4', server: 'Darth Malgus' },
    { ...listed, id: '5', price: 251 },
    { ...listed, id: '6', item: 'Red crystal' },
  ]
  const rows = [{ ...listed, id: '7', item: 'CRYSTAL' }, ...extra, listed]
  const groups = groupHistory(rows)
  assert.equal(groups.size, 2)
  assert.deepEqual(groups.get('crystal').map(row => row.id), ['7', '3', '4', '5', '1'])
  const filtered = incomeView(rows, 'Darth Malgus', '  rYs ')
  assert.deepEqual(filtered, { rows: [extra[1]], listed: 3, potential: 708, net: 0 })
  assert.deepEqual(incomeView(rows, null, 'none'), { rows: [], listed: 0, potential: 0, net: 0 })
})

test('Status filters combine with server and name and restrict all three totals', () => {
  const sale = { ...listed, id: '3', status: 'sold' }
  const rows = [listed, sale, sold]
  assert.deepEqual(incomeView(rows, null, '', 'listed'), { rows: [listed], net: 0, listed: 3, potential: 708 })
  assert.deepEqual(incomeView(rows, listed.server, 'cry', 'sold'), { rows: [sale], net: 708, listed: 0, potential: 0 })
  assert.deepEqual(incomeView(rows, null, '', null).rows, rows)
})

test('Net listings preserve individual batch totals after edits', () => {
  const first = { ...listed, price: 300, basis: 'net' }
  const second = { ...first, id: '2', price: 200, quantity: 2 }
  const other = { ...first, id: '3', price: 600 }
  const edited = revise([first, second, other], other, [{ ...other, price: 300 }])
  assert.deepEqual(parseEntries(JSON.stringify(edited)).map(row => row.price), [300, 200, 300])
  assert.equal(incomeView(edited, null, '').potential, 800)
})

test('Listings and sales show the same unit payout and fee after rounding', () => {
  for (const entry of [listed, sold]) {
    assert.deepEqual(unitAmounts({ ...entry, price: 68098 }), { price: 68098, payout: 64243, fee: 3855, tax: 6 })
  }
})

test('Net receipts reconstruct the gross unit price without taxing income twice', () => {
  const receipt = { ...sold, basis: 'net', price: 128486, quantity: 2 }
  assert.deepEqual(unitAmounts(receipt), { price: 68098, payout: 64243, fee: 3855, tax: 6 })
  assert.equal(income(receipt), 128486)
  assert.deepEqual(unitAmounts({ ...receipt, price: 125 }), { price: 66.25, payout: 62.5, fee: 3.75, tax: 6 })
})

test('Reverse estimates reproduce net amounts near every GTN rate change', () => {
  for (const limit of [1e6, 1e7, 1e8, 5e8, 1e9]) {
    for (const delta of [-1, 0, 1]) {
      const payout = unitSale(limit).payout + delta
      const estimate = unitAmounts({ ...sold, basis: 'net', quantity: 1, price: payout })
      assert.deepEqual(unitSale(estimate.price), { payout, tax: estimate.tax })
    }
  }
})

test('Only sold units earn income and direct receipts are already net totals', () => {
  assert.equal(income(listed), 0)
  assert.equal(income({ ...sold, price: 68098 }), 64243 * 5)
  assert.equal(income({ ...sold, basis: 'net' }), 125)
})

test('Old payment records load as sold with the exact net amount', () => {
  const [receipt] = parseEntries(JSON.stringify([{ ...sold, status: 'received' }]))
  assert.deepEqual(receipt, { ...sold, basis: 'net' })
  assert.equal(income(receipt), 125)
})

test('Both unit inputs produce the same potential income regardless of sale status', () => {
  for (const draft of [{ ...listed, price: 68098 }, { ...listed, basis: 'net', price: 64243 }]) {
    const row = fromUnitDraft({ ...draft, quantity: 23 })
    assert.equal(netTotal(row), 1477589)
    assert.equal(income(row), 0)
    assert.equal(income({ ...row, status: 'sold' }), 1477589)
    assert.equal(toUnitDraft(row).price, draft.price)
    assert.equal(netTotal(fromUnitDraft({ ...draft, quantity: 2 })), 128486)
  }
})

test('Editing existing payments retains the full amount even for recurring decimals', () => {
  const row = { ...sold, basis: 'net', quantity: 3, price: 100 }
  assert.deepEqual(fromUnitDraft(toUnitDraft(row)), row)
})

test('Stored net totals are already after tax', () => {
  assert.equal(netTotal(listed), 708)
  assert.equal(netTotal({ ...listed, quantity: 2 }), 472)
  const row = { ...listed, basis: 'net', price: 128486, quantity: 2 }
  assert.equal(unitAmounts(row).price, 68098)
  assert.equal(netTotal({ ...row, quantity: 1 }), 128486)
  assert.equal(income(row), 0)
  assert.equal(income({ ...row, status: 'sold' }), 128486)
})

test('Splitting a net listing allocates whole credits without losing the remainder', () => {
  const row = { ...listed, basis: 'net', price: 100 }
  const [sale, rest] = sell(row, 1)
  assert.equal(income(sale), 33)
  assert.equal(netTotal(rest), 67)
  assert.equal(income(rest), 0)
  assert.equal(income(sell(rest, 2)[0]), 67)
})

test('Partial sale keeps unsold stock and a distinct sale, then sells the remainder', () => {
  const [sale, rest] = sell(listed, 2)
  assert.deepEqual(rest, { ...listed, quantity: 1 })
  assert.notEqual(sale.id, rest.id)
  assert.equal(income(sale), 472)
  assert.deepEqual(sell(rest, 1), [{ ...rest, status: 'sold' }])
  for (const n of [0, -1, 0.5, 4]) assert.throws(() => sell(listed, n))
  assert.throws(() => sell(sale, 1))
})

test('Editing and removing preserve other tabs’ additions and reject stale edits', () => {
  const updated = { ...listed, price: 300 }
  const rows = revise([sold, listed], listed, [updated])
  assert.deepEqual(rows, [sold, updated])
  assert.throws(() => revise(rows, listed, []))
  assert.deepEqual(revise(rows, updated, []), [sold])
  assert.throws(() => revise([], updated, [listed]))
})

test('A mixed batch preserves separate items, servers and statuses after reload', () => {
  const batch = validateBatch([{ ...listed, item: ' Crystal ' }, sold])
  assert.deepEqual(parseEntries(JSON.stringify(batch)), [listed, sold])
  assert.deepEqual(parseEntries(null), [])
})

test('One invalid row rejects the entire batch and identifies its position', () => {
  for (const change of [
    { item: ' ' }, { server: '' }, { status: 'unknown' }, { price: 0 }, { price: -1 },
    { quantity: 1.5 }, { quantity: NaN }, { price: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.throws(() => validateBatch([listed, { ...sold, ...change }]), /Row 2/)
  }
})

test('Malformed storage cannot silently replace the ledger with an empty list', () => {
  for (const raw of ['{', '{}', '[null]', JSON.stringify([listed, {}])])
    assert.throws(() => parseEntries(raw))
})

test('Suggested prices use Lowest then Market on the selected server and leave missing prices blank', () => {
  const names = new Map([['crystal', [{ id: '1' }]]])
  const markets = new Map([['A', new Map([['1', { lowest: 35, market: 30 }]])],
    ['B', new Map([['1', { lowest: null, market: 28 }]])]])
  const catalog = { names, markets }
  assert.equal(suggestedPrice(catalog, ' Crystal ', 'A'), 35)
  assert.equal(suggestedPrice(catalog, 'Crystal', 'B'), 28)
  assert.equal(suggestedPrice(catalog, 'Crystal', 'C'), 0)
  assert.equal(suggestedPrice(catalog, 'Metal', 'A'), 0)
})

const craft = { ...listed, id: 'craft', price: 68098, quantity: 23, purchases: [
  { item: 'Ore', quantity: 30, total: 15 * 30000 + 15 * 35000 },
] }

test('Each purchase total is deducted once after tax, with separate costs per batch', () => {
  const other = { ...craft, id: '4', purchases: [...craft.purchases, { item: 'Flux', quantity: 3, total: 600000 }] }
  const rows = parseEntries(JSON.stringify(validateBatch([craft, other, listed])))
  assert.deepEqual(rows, [craft, other, listed])
  assert.equal(expenses(craft), 975000)
  assert.equal(profit(craft), 502589)
  assert.equal(profit(other), -97411)
  assert.equal(incomeView(rows, null, '').potential, 502589 - 97411 + 708)
  const sale = sell(craft, 23)[0]
  assert.equal(incomeView([sale, other], null, '', 'sold').net, 502589)
})

test('Partial sales keep purchase details and allocate all credits even after repeated reloads', () => {
  let remaining = { ...craft, basis: 'net', price: 1477589 }
  const sales = []
  for (const n of [1, 5, 3, 10, 4]) {
    const [sale, rest] = parseEntries(JSON.stringify(sell(remaining, n)))
    assert.equal(expenses(sale), expenses(remaining, n))
    assert.deepEqual(sale.purchases, craft.purchases)
    sales.push(sale)
    remaining = rest
  }
  assert.equal(remaining, undefined)
  assert.equal(sales.reduce((sum, row) => sum + expenses(row), 0), 975000)
  assert.equal(incomeView(sales, null, '').net, 502589)
})

test('Invalid purchases and invalid batch shares fail validation and storage import', () => {
  const [line] = craft.purchases
  for (const patch of [
    { purchases: {} }, { purchases: [null] }, { purchases: [{ ...line, item: '  ' }] },
    { purchases: [{ ...line, quantity: 0 }] }, { purchases: [{ ...line, total: -1 }] },
    { purchases: [{ ...line, total: 0.1 }] }, { batch: { start: 1, size: 23 } },
  ]) {
    const row = { ...craft, ...patch }
    assert.throws(() => validateBatch([row]), /Row 1/)
    assert.throws(() => parseEntries(JSON.stringify([row])))
  }
})

test('Purchases follow active recipes through intermediate crafts, shared inputs and cycles', () => {
  const products = new Map(['Sword', 'Blade', 'Ingot', 'Ore', 'Grip', 'Leather', 'Gem'].map(name =>
    [name, { id: name, name }]))
  const catalog = {
    names: new Map([...products].map(([name, product]) => [itemKey(name), [product]])),
    markets: new Map(),
  }
  function recipe(id, ...materials) {
    return { output: { itemId: id }, materials: materials.map(itemId => ({ itemId })) }
  }
  const inputs = indexMaterials([
    recipe('Sword', 'Blade', 'Grip'), recipe('Blade', 'Ingot'), recipe('Ingot', 'Ore', 'Sword'),
    recipe('Grip', 'Ingot'), recipe('Grip', 'Leather'), { ...recipe('Sword', 'Gem'), deprecated: true },
  ])
  const options = name => purchaseCatalog(catalog, products, inputs, name, '').names
  assert.deepEqual([...options(' Sword ').keys()], ['sword', 'blade', 'grip', 'ingot', 'leather', 'ore'])
  assert.deepEqual([...options('Ore').keys()], ['ore'])
  assert.equal(options('Unknown').size, 0)
  assert.equal(options('').size, 0)
  assert.equal(catalog.names.size, 7)
})

test('Resale keeps separate purchase lots and deducts both from the payout', () => {
  const item = 'Dielectric Cell Fiber'
  const purchases = [
    { item, quantity: 321, total: 321 * 150 },
    { item, quantity: 96, total: 96 * 231 },
  ]
  const [entry] = parseEntries(JSON.stringify(validateBatch([
    { ...listed, item, price: 1499, quantity: 417, purchases },
  ])))
  assert.deepEqual(entry.purchases, purchases)
  assert.equal(expenses(entry), 70326)
  assert.equal(profit(entry), 519312)
  assert.equal(sell(entry, 321).reduce((sum, part) => sum + profit(part), 0), 519312)
})

function totalCost({ purchases }) {
  return purchases.reduce((sum, p) => sum + p.total, 0)
}

function plan(quantity, recipes, offers) {
  const products = new Map()
  const inputs = indexMaterials(recipes.map(([id, count, materials]) => ({
    output: { itemId: id, quantity: count },
    materials: Object.entries(materials).map(([itemId, quantity]) => {
      products.set(itemId, { name: itemId })
      return { itemId, quantity }
    }),
  })))
  const market = new Map(Object.entries(offers).map(([id, [lowest, units = 1000]]) => [id, { lowest, units }]))
  return planPurchases('A', quantity, inputs, products, market)
}

test('Autofill crafts the root and buys cheaper nested materials, or buys the component when cheaper', () => {
  const recipes = [['A', 1, { B: 1, C: 1 }], ['B', 1, { D: 1, E: 1 }]]
  const offers = { A: [1], B: [1000], C: [300], D: [200], E: [500] }
  const result = plan(23, recipes, offers)
  assert.deepEqual(result.missing, [])
  assert.deepEqual(result.purchases.map(p => p.item).sort(), ['C', 'D', 'E'])
  assert.equal(totalCost(result), 23000)
  assert.equal(totalCost(plan(23, recipes, { ...offers, B: [400] })), 16100)
})

test('Autofill rounds whole runs, shares intermediate output and reports only unavailable raw units', () => {
  const recipes = [['A', 3, { B: 1, C: 1 }], ['B', 1, { D: 1 }], ['C', 1, { D: 1 }], ['D', 4, { E: 3 }]]
  assert.deepEqual(plan(7, recipes, { E: [50, 5] }), {
    purchases: [{ item: 'E', quantity: 5, total: 250 }],
    missing: [{ item: 'E', quantity: 1 }],
  })
  assert.deepEqual(plan(7, recipes, {}).missing, [{ item: 'E', quantity: 6 }])
})

test('Autofill allocates shared stock where it saves most and buys the remaining component', () => {
  const recipes = [['A', 1, { B: 1, C: 1 }], ['B', 1, { D: 1 }], ['C', 1, { D: 1 }]]
  const result = plan(3, recipes, { B: [50], C: [100], D: [10, 4] })
  assert.deepEqual(result.missing, [])
  assert.equal(totalCost(result), 140)
  assert.equal(result.purchases.find(p => p.item === 'B').quantity, 2)
})

test('Autofill mixes recipes with limited stock and prefers a complete plan to a cheaper shortage', () => {
  const recipes = [['A', 1, { B: 2 }], ['A', 1, { C: 1 }]]
  const result = plan(3, recipes, { B: [2, 5], C: [30, 2] })
  assert.deepEqual(result.missing, [])
  assert.equal(totalCost(result), 38)
})
