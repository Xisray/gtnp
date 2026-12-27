import test from 'node:test'
import assert from 'node:assert/strict'
import { unitSale } from '../src/profit.ts'
import { fromUnitDraft, income, netTotal, parseEntries, revise, sell, toUnitDraft, unitAmounts, validateBatch } from '../src/income.ts'

const listed = { id: '1', item: 'Crystal', server: 'Star Forge', price: 250, quantity: 3, status: 'listed' }
const sold = { id: '2', item: 'Metal', server: 'Darth Malgus', price: 125, quantity: 5, status: 'sold' }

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
