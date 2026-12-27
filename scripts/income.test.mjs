import test from 'node:test'
import assert from 'node:assert/strict'
import { income, parseEntries, revise, sell, unitAmounts, validateBatch } from '../src/income.ts'

const listed = { id: '1', item: 'Crystal', server: 'Star Forge', price: 250, quantity: 3, status: 'listed' }
const sold = { id: '2', item: 'Metal', server: 'Darth Malgus', price: 125, quantity: 5, status: 'sold' }

test('Listings and sales show the same unit payout and fee after rounding', () => {
  for (const entry of [listed, sold]) {
    assert.deepEqual(unitAmounts({ ...entry, price: 68098 }), { payout: 64243, fee: 3855, tax: 6 })
  }
  assert.deepEqual(unitAmounts({ ...sold, status: 'received', price: 125, quantity: 2 }),
    { payout: 62.5, fee: null, tax: null })
})

test('Only sold units earn income and direct receipts are already net totals', () => {
  assert.equal(income(listed), 0)
  assert.equal(income({ ...sold, price: 68098 }), 64243 * 5)
  assert.equal(income({ ...sold, status: 'received' }), 125)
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
