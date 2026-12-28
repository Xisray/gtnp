import { estimateUnitPrice, unitSale } from './profit.ts'

export type Purchase = { item: string; quantity: number; total: number }

export const durations = [
  { hours: 12, label: '12 hours', fee: 100 },
  { hours: 24, label: '1 day', fee: 125 },
  { hours: 48, label: '2 days', fee: 250 },
  { hours: 72, label: '3 days', fee: 500 },
  { hours: 168, label: '7 days', fee: 1000 },
]
export type IncomeStatus = Entry['status'] | 'expired'

export type Entry = {
  purchases?: Purchase[]
  // Partial sales retain the original purchase lines and occupy a slice of the crafted batch.
  batch?: { start: number; size: number }
  id: string
  item: string
  server: string
  price: number
  quantity: number
  status: 'listed' | 'sold'
  listedAt?: number
  soldAt?: number
  hours?: number
  // The first partial sale carries the original listing fee.
  feeAlreadyCounted?: boolean
  // The amount entered by the user is either a unit price (default) or a batch payout.
  basis?: 'unit' | 'net'
}

export function migrateIncome(entries: Entry[], now: number) {
  return entries.map(row => row.listedAt === undefined ? { ...row, listedAt: now, hours: 48 } : row)
}

export function listingFee(entry: Entry) {
  return entry.feeAlreadyCounted ? 0 : durations.find(d => d.hours === entry.hours)?.fee ?? 0
}

export function expiresAt(entry: Entry) {
  if (entry.listedAt !== undefined && entry.hours) return entry.listedAt + entry.hours * 3600000
}

export function incomeStatus(entry: Entry, now: number): IncomeStatus {
  if (entry.status === 'sold') return 'sold'
  return (expiresAt(entry) ?? Infinity) <= now ? 'expired' : 'listed'
}

export function eventTime(entry: Entry) {
  return entry.status === 'sold' ? entry.soldAt : entry.listedAt
}

function validTime(time: number) {
  return Number.isSafeInteger(time) && time >= 0 && time < 253402300800000
}

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0
}

function validPurchases({ purchases, batch, quantity }: Entry) {
  if (purchases === undefined) return batch === undefined
  return Array.isArray(purchases) && purchases.every(p =>
    p && typeof p.item === 'string' && p.item.trim() && positive(p.quantity) && positive(p.total)) &&
    Number.isSafeInteger(purchases.reduce((sum, p) => sum + p.total, 0)) &&
    (batch === undefined || (batch && purchases.length && positive(batch.size) &&
      Number.isSafeInteger(batch.start) && batch.start >= 0 && batch.start + quantity <= batch.size))
}

export function expenses(entry: Entry, quantity = entry.quantity) {
  const total = entry.purchases?.reduce((sum, p) => sum + p.total, 0) ?? 0
  if (!total || !entry.quantity) return 0
  const { start, size } = entry.batch ?? { start: 0, size: entry.quantity }
  // Round cumulative amounts so repeated partial sales conserve every credit.
  return Math.round(total * ((start + quantity) / size)) - Math.round(total * (start / size))
}

export function profit(entry: Entry, quantity = entry.quantity) {
  return netTotal(entry, quantity) - expenses(entry, quantity) - listingFee(entry)
}

function valid(entry: Entry) {
  return entry && typeof entry.id === 'string' && entry.id &&
    typeof entry.item === 'string' && entry.item.trim() &&
    typeof entry.server === 'string' && entry.server.trim() &&
    ['listed', 'sold'].includes(entry.status) &&
    (entry.listedAt === undefined ? entry.hours === undefined :
      validTime(entry.listedAt) && durations.some(d => d.hours === entry.hours)) &&
    (entry.soldAt === undefined || (entry.status === 'sold' && validTime(entry.soldAt) &&
      entry.listedAt !== undefined && entry.soldAt >= entry.listedAt)) &&
    (entry.feeAlreadyCounted === undefined || typeof entry.feeAlreadyCounted === 'boolean') &&
    (entry.basis === undefined || entry.basis === 'unit' || entry.basis === 'net') &&
    positive(entry.price) && positive(entry.quantity) && validPurchases(entry) &&
    (entry.basis === 'net' || Number.isSafeInteger(entry.price * entry.quantity))
}

export function parseEntries(raw: string | null): Entry[] {
  const entries = JSON.parse(raw ?? '[]', (key, value) =>
    key && value?.status === 'received' ? { ...value, status: 'sold', basis: 'net' } : value)
  if (!Array.isArray(entries) || !entries.every(valid) || new Set(entries.map(e => e.id)).size !== entries.length)
    throw Error('Cannot read saved income records. No changes were made.')
  return entries
}

export function validateBatch(entries: Entry[]) {
  const index = entries.findIndex(entry => !valid(entry))
  if (index >= 0) throw Error(`Row ${index + 1}: check the item, server, dates, duration, quantity, price and purchases.`)
  return entries.map(entry => ({
    ...entry, item: entry.item.trim(), server: entry.server.trim(),
    ...(entry.purchases && { purchases: entry.purchases.map(p => ({ ...p, item: p.item.trim() })) }),
  }))
}

export function unitAmounts(entry: Entry) {
  if (entry.basis === 'net') {
    const payout = entry.quantity > 0 ? entry.price / entry.quantity : 0
    const { price, tax } = estimateUnitPrice(payout)
    return { price, payout, fee: price - payout, tax }
  }
  const { payout, tax } = unitSale(entry.price)
  return { price: entry.price, payout, fee: entry.price - payout, tax }
}

export function netTotal(entry: Entry, quantity = entry.quantity) {
  if (entry.basis !== 'net') return unitSale(entry.price).payout * quantity
  if (quantity === entry.quantity) return entry.price
  return Math.round(entry.price * (quantity / entry.quantity))
}

// Keep the stored batch amount for existing receipts, including uneven splits.
export function toUnitDraft(entry: Entry) {
  return entry.basis === 'net' ? { ...entry, price: entry.price / entry.quantity } : entry
}

export function fromUnitDraft(row: Entry) {
  return row.basis === 'net' ? { ...row, price: Math.round(row.price * row.quantity) } : row
}

export function income(entry: Entry) {
  return entry.status === 'listed' ? 0 : netTotal(entry)
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function groupHistory(rows: Entry[]) {
  const groups = new Map<string, Entry[]>()
  for (const row of rows.toSorted((a, b) => (eventTime(b) ?? -1) - (eventTime(a) ?? -1))) {
    const key = normalized(row.item)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}

export function incomeView(entries: Entry[], server: string | null, search: string, status: IncomeStatus | null = null,
  now = Date.now(), from?: number, to?: number) {
  const query = normalized(search)
  const rows = entries.filter(entry => {
    const time = eventTime(entry)
    return (!status || incomeStatus(entry, now) === status) && (!server || entry.server === server) &&
      normalized(entry.item).includes(query) &&
      (from === undefined || (time !== undefined && time >= from)) &&
      (to === undefined || (time !== undefined && time < to + 60000))
  })
  let net = 0, listed = 0, potential = 0
  for (const row of rows) {
    if (row.status === 'sold') net += profit(row)
    else {
      net -= listingFee(row)
      if (incomeStatus(row, now) === 'listed') {
        listed += row.quantity
        potential += profit(row)
      }
    }
  }
  return { rows, net, listed, potential }
}

export function sell(entry: Entry, quantity: number, soldAt = Date.now()): Entry[] {
  if (entry.status !== 'listed' || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > entry.quantity)
    throw Error('Choose a quantity within the listed amount.')
  const sold: Entry = { ...entry, quantity, status: 'sold' }
  if (entry.listedAt !== undefined) {
    if (!validTime(soldAt) || soldAt < entry.listedAt) throw Error('Sale time must be on or after listing time.')
    sold.soldAt = soldAt
  }
  if (quantity === entry.quantity) return [sold]
  const remaining = { ...entry, quantity: entry.quantity - quantity }
  if (entry.hours) remaining.feeAlreadyCounted = true
  if (entry.purchases?.length) {
    sold.batch = entry.batch ?? { start: 0, size: entry.quantity }
    remaining.batch = { ...sold.batch, start: sold.batch.start + quantity }
  }
  if (entry.basis === 'net') {
    sold.price = netTotal(entry, quantity)
    remaining.price = entry.price - sold.price
    if (!sold.price || !remaining.price) throw Error('The net payment is too small to split into whole credits.')
  }
  return [
    { ...sold, id: crypto.randomUUID() },
    remaining,
  ]
}

export function revise(entries: Entry[], original: Entry, replacement: Entry[]) {
  const index = entries.findIndex(entry => entry.id === original.id)
  if (index < 0 || JSON.stringify(entries[index]) !== JSON.stringify(original))
    throw Error('This entry changed in another tab. Close this window and try again.')
  return entries.toSpliced(index, 1, ...replacement)
}
