import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEntries, validateBatch } from '../src/income.ts'

const listed = { item: 'Crystal', server: 'Star Forge', price: 250, quantity: 3, status: 'listed' }
const sold = { item: 'Metal', server: 'Darth Malgus', price: 125, quantity: 5, status: 'sold' }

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
