import { useEffect, useMemo, useState } from 'react'
import { durations, expiresAt, groupHistory, incomeStatus, listingFee, type IncomeStatus } from '../income'
import { IncomeTime } from './IncomeTime'
import { fmt } from '../columns'
import type { Data } from '../data'
import { expenses, fromUnitDraft, incomeView, netTotal, profit, revise, sell, toUnitDraft, unitAmounts, validateBatch, type Entry, type Purchase } from '../income'
import { planPurchases } from '../purchasePlan'
import { purchaseSummary } from '../purchaseSummary'
import { saveIncome, useIncome } from '../incomeStorage'
import { Checkbox } from './Checkbox'
import { Button } from './Button'
import { Choice } from './Choice'
import { Input } from './Input'
import { ItemFilter } from './ItemCombobox'
import { IncomeItemField } from './IncomeItemField'
import { useItemCatalog, findItem, indexMaterials, itemKey, purchaseCatalog, suggestedPrice, type Catalog } from '../useItemCatalog'
import { ItemIcon } from './MaterialTree'
import { Modal } from './Modal'
import { ScrollArea } from './ScrollArea'

type Props = { data: Data; server?: string }
type Action = { type: 'add'; item?: string } | { type: 'edit' | 'sell' | 'delete'; entry: Entry }
const titles = { add: 'Add to income', edit: 'Edit entry', sell: 'Mark as sold', delete: 'Delete entry' }
const primary = 'border-[#51d69c]! bg-[#082f28]! font-bold text-[#92ffc3]! enabled:hover:bg-[#12503e]!'

const durationOptions = durations.map(d => ({ value: String(d.hours), label: d.label + ' · ' + fmt(d.fee) + ' ¤' }))
const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' })

function displayTime(time?: number) {
  return time === undefined ? 'Unknown' : formatter.format(time)
}

function currentMinute() {
  return Math.floor(Date.now() / 60000) * 60000
}

function useCurrentMinute() {
  const [now, setNow] = useState(currentMinute)
  useEffect(() => {
    function refresh() { setNow(currentMinute()) }
    const timer = window.setInterval(refresh, 1000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return now
}

function newRow(server = '', item = ''): Entry {
  return { id: crypto.randomUUID(), item, server, price: 0, quantity: 1, status: 'listed', listedAt: currentMinute(), hours: 48 }
}

function Purchases({ row, catalog, change, plan }: {
  plan: () => ReturnType<typeof planPurchases>
  row: Entry
  catalog: Catalog
  change: (patch: Partial<Entry>) => void
}) {
  const [notice, setNotice] = useState('')
  const purchases = row.purchases ?? []
  const isResale = (p: Purchase) => itemKey(p.item) === itemKey(row.item)
  // Keep the unit price per line, including while its quantity field is empty.
  const [prices, setPrices] = useState(() => purchases.map(p =>
    isResale(p) && p.total % p.quantity === 0 ? p.total / p.quantity : undefined))
  if (!catalog.names.size && !purchases.length) return null
  const summary = purchaseSummary(purchases)
  function fill() {
    try {
      const result = plan()
      setNotice([
        result.approximate && 'Used available components first. Lowest total cost could not be verified.',
        result.missing.length > 0 && 'Short at autofill: ' + result.missing.map(m => fmt(m.quantity) + ' × ' + m.item).join(', '),
      ].filter(Boolean).join(' '))
      if (!result.purchases.length) return
      setPrices(result.purchases.map(p => p.total / p.quantity))
      change({ purchases: result.purchases })
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Unable to calculate purchases.')
    }
  }
  function edit(index: number, patch: Partial<Purchase>) {
    const current = purchases[index]
    const price = prices[index]
    const next = { ...current, ...patch }
    if (patch.quantity !== undefined && price)
      next.total = next.quantity * price
    if (patch.total !== undefined || itemKey(next.item) !== itemKey(current.item))
      setPrices(prices.with(index, undefined))
    change({ purchases: purchases.with(index, next) })
  }
  function addPurchase() {
    const item = catalog.names.size === 1 ? row.item : ''
    setPrices([...prices, undefined])
    change({ purchases: [...purchases, { item, quantity: 1, total: 0 }] })
  }
  return (
    <div className="space-y-2 border-t border-[#164d6e] pt-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-[#7cc8e8]">Purchases{row.batch && ` · Entry cost ${fmt(expenses(row))} ¤`}</span>
        {catalog.names.size > 1 && <Button className="text-xs" onClick={fill}
          disabled={!row.server || !Number.isSafeInteger(row.quantity) || row.quantity < 1}
          title="Calculate quantities and estimated totals at Lowest on the selected server">
          {purchases.length ? 'Replace with autofill' : 'Autofill'}
        </Button>}
        {catalog.names.size > 0 && <Button className="text-xs" onClick={addPurchase}>+ Add purchase</Button>}
      </div>
      {notice && <p role="status" className="text-xs text-amber-300">{notice}</p>}
      {row.batch && <p className="text-xs text-[#ffcf70]">
        Enter purchases for the original batch of {fmt(row.batch.size)} units.
        This entry uses {fmt(row.quantity)} of them. Changes apply only to this entry.
      </p>}
      {purchases.map((purchase, i) => (
        <div key={i} className={`grid items-end gap-2 ${isResale(purchase)
          ? 'grid-cols-[1fr_1.25fr_1.5fr_auto] sm:grid-cols-[minmax(0,1fr)_5rem_7rem_8rem_auto]'
          : 'grid-cols-[1fr_1.5fr_auto] sm:grid-cols-[minmax(0,1fr)_5rem_9rem_auto]'}`}>
          <div className="min-w-0 max-sm:col-span-full">
            <IncomeItemField purchase catalog={catalog} server={row.server} value={purchase.item} change={item => edit(i, { item })} />
          </div>
          <Input label="Quantity" type="number" min={1} required value={purchase.quantity || ''}
            onChange={v => edit(i, { quantity: +v })} />
          {isResale(purchase) && <Input label="Unit cost ¤" type="number" min={1}
            value={prices[i] || ''} onChange={v => {
              setPrices(prices.with(i, +v))
              change({ purchases: purchases.with(i, { ...purchase, total: purchase.quantity * +v }) })
            }} />}
          <Input label="Total spent ¤" type="number" min={1} required value={purchase.total || ''}
            onChange={v => edit(i, { total: +v })} />
          <Button aria-label={`Remove purchase ${i + 1}`} onClick={() => {
            setPrices(prices.toSpliced(i, 1))
            change(purchases.length === 1
              ? { purchases: undefined, batch: undefined } : { purchases: purchases.toSpliced(i, 1) })
          }}>×</Button>
          {purchase.item && ![...catalog.names.keys()].some(name => name.includes(itemKey(purchase.item))) && (
            <p className="col-span-full text-xs text-amber-300">Choose the listed item or one of its crafting materials.</p>
          )}
        </div>
      ))}
      {summary.items.length > 0 && (
        <table aria-label="Purchase summary" className="w-full text-right text-sm tabular-nums">
          <thead className="text-xs uppercase text-[#7cc8e8]">
            <tr>
              <th className="text-left">Purchased item</th>
              <th className="px-2">Quantity</th>
              <th>Total spent</th>
            </tr>
          </thead>
          <tbody>
            {summary.items.map(p => (
              <tr key={p.item}>
                <th scope="row" className="text-left font-normal wrap-anywhere">{p.item}</th>
                <td className="px-2">{fmt(p.quantity)}</td>
                <td>{fmt(p.total)} ¤</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-[#164d6e] font-bold text-[#92ffc3]">
            <tr>
              <th scope="row" className="pt-1 text-left">Grand total</th>
              <td className="px-2 pt-1">{fmt(summary.quantity)}</td>
              <td className="pt-1">{fmt(summary.total)} ¤</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  )
}

function ProfitAmount({ value }: { value: number }) {
  return <strong className={value < 0 ? 'text-rose-300' : 'text-[#92ffc3]'}>{fmt(value)} ¤</strong>
}

export function IncomeDialog({ data, server, action, close }: Props & { action: Action; close: () => void }) {
  const now = useCurrentMinute()
  const catalog = useItemCatalog(data)
  const inputs = useMemo(() => indexMaterials(data.crew.recipes), [data.crew.recipes])
  const original = action.type === 'add' ? undefined : action.entry
  const [drafts, setDrafts] = useState(() => [action.type === 'add' ? newRow(server, action.item) : toUnitDraft(action.entry)])
  // Both price inputs set a basis when edited. Keep that override until the item changes.
  const rows = drafts.map(row => action.type === 'add' && !row.basis
    ? { ...row, price: suggestedPrice(catalog, row.item, row.server) } : row)
  const materials = rows.map(row => purchaseCatalog(catalog, data.products, inputs, row.item, row.server))
  const invalidPurchase = rows.some((row, i) => row.purchases?.some(p => !materials[i].names.has(itemKey(p.item))))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saleTime, setSaleTime] = useState<number | undefined>(currentMinute)
  const names = new Set(data.books.map(b => b.server.name))
  if (server && names.size) names.add(server)
  if (original) names.add(original.server)
  const servers = Array.from(names, name => ({ label: name, value: name }))
  const selling = action.type === 'sell'
  function update(id: string, patch: Partial<Entry>) {
    setDrafts(current => current.map(row => row.id === id ? { ...row, ...patch } : row))
    setError('')
  }

  async function submit() {
    if ((action.type === 'add' || action.type === 'edit') && invalidPurchase) {
      setError('Choose the listed item or one of its crafting materials for each purchase.')
      return
    }
    setSaving(true)
    try {
      const replacement = action.type === 'delete' ? [] : action.type === 'sell'
        ? sell(action.entry, rows[0].quantity, saleTime) : validateBatch(rows.map(fromUnitDraft))
      await saveIncome(entries => original ? revise(entries, original, replacement) : [...replacement, ...entries])
      close()
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof DOMException)
        ? reason.message : 'Unable to save. Check browser storage and try again.')
      setSaving(false)
    }
  }

  return (
    <Modal title={titles[action.type]} width={selling || action.type === 'delete' ? '28rem' : '40rem'} onClose={close}>
      <form onSubmit={event => { event.preventDefault(); void submit() }} className="space-y-3 py-2">
        {action.type === 'delete' ? (
          <p className="wrap-anywhere">Delete {fmt(action.entry.quantity)} × {action.entry.item} on {action.entry.server}?</p>
        ) : action.type === 'sell' ? (
          <>
            <p className="wrap-anywhere">{action.entry.item} · {action.entry.server} · {fmt(action.entry.quantity)} listed</p>
            <Input label="Quantity sold" type="number" min={1} max={action.entry.quantity} required
              value={rows[0].quantity || ''} onChange={v => update(rows[0].id, { quantity: +v })} />
            <IncomeTime label="Sold at" required value={saleTime} min={action.entry.listedAt} change={setSaleTime} />
            <p className="text-[#92ffc3]">
              {fmt(netTotal(action.entry, rows[0].quantity))} ¤ after {unitAmounts(action.entry).tax}% GTN tax
            </p>
            <p>Listing fee {fmt(listingFee(action.entry))} ¤ · Purchases {fmt(expenses(action.entry, rows[0].quantity))} ¤
              {' · '}Profit <ProfitAmount value={profit(action.entry, rows[0].quantity)} /></p>
          </>
        ) : (
          <>
            {rows.map((row, i) => {
              const { price, payout, tax, fee } = unitAmounts({ ...row, quantity: 1 })
              const fromNet = row.basis === 'net'
              const expired = incomeStatus(row, now) === 'expired'
              return (
                <fieldset key={row.id} className="min-w-0 space-y-3 rounded border border-[#164d6e] bg-[#000912] p-3">
                  {rows.length > 1 && <legend className="px-1 text-xs font-bold text-[#ffbb29]">#{i + 1}</legend>}
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                    <IncomeItemField catalog={catalog} server={row.server} value={row.item} change={item =>
                        update(row.id, action.type === 'add' && itemKey(item) !== itemKey(row.item)
                          ? { item, basis: undefined } : { item })} />
                    {servers.length ? (
                      <Choice label="Server" className="max-sm:col-span-full" options={servers} value={row.server || null} placeholder="Select server"
                        onChange={v => update(row.id, { server: v ?? '' })} />
                    ) : (
                      <Input label="Server" className="max-sm:col-span-full" required value={row.server} onChange={server => update(row.id, { server })} />
                    )}
                  </div>
                  <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_6rem_auto]">
                    <Input label="Unit price ¤" type="number" required min={fromNet ? 0 : 1}
                      step={fromNet && !Number.isInteger(price) ? 'any' : 1}
                      value={fromNet ? Number(price.toFixed(2)) || '' : row.price || ''}
                      onChange={v => update(row.id, { basis: 'unit', price: +v })} />
                    <Input label="Net per unit ¤" type="number" required min={Number.isInteger(payout) ? 1 : 0}
                      step={Number.isInteger(payout) ? 1 : 'any'} value={Number(payout.toFixed(2)) || ''}
                      onChange={v => update(row.id, { basis: 'net', price: +v })} />
                    <Input label="Quantity" type="number" required min={1} max={row.batch && row.batch.size - row.batch.start} value={row.quantity || ''}
                      onChange={v => update(row.id, { quantity: +v })} />
                    <Checkbox label="Sold" checked={row.status === 'sold'}
                      onChange={sold => update(row.id, { status: sold ? 'sold' : 'listed', soldAt: sold ? currentMinute() : undefined })} />
                  </div>
                  <div className="grid items-end gap-2 sm:grid-cols-[11.5rem_minmax(0,1fr)_minmax(0,1fr)]">
                    <Choice label="Duration" className="text-[13px]" options={durationOptions} value={String(row.hours)}
                      onChange={value => update(row.id, { hours: value ? Number(value) : 48 })} />
                    <IncomeTime label="Listed at" required value={row.listedAt} max={row.soldAt}
                      change={listedAt => update(row.id, { listedAt })} />
                    {row.status === 'sold'
                      ? <IncomeTime label="Sold at" value={row.soldAt} required={action.type === 'add' || original?.status !== 'sold' || original.soldAt !== undefined}
                          min={action.type === 'add' ? undefined : row.listedAt}
                          change={soldAt => update(row.id, action.type === 'add' && soldAt !== undefined && row.listedAt !== undefined && soldAt < row.listedAt
                            ? { soldAt, listedAt: soldAt } : { soldAt })} />
                      : <div className="text-xs text-[#7cc8e8]">
                          {expired ? 'Expired' : 'Expires'}
                          <p className="text-sm text-[#dcf2ff]">{displayTime(expiresAt(row))}</p>
                        </div>}
                  </div>
                  <p className="text-xs text-[#7cc8e8]">Listing fee · {fmt(listingFee(row))} ¤
                    {row.feeAlreadyCounted && ' (included in the first sale)'}</p>
                  <Purchases key={JSON.stringify([row.item, row.server, row.quantity])}
                    row={row} catalog={materials[i]} change={patch => update(row.id, patch)}
                    plan={() => planPurchases(findItem(catalog, row.item, row.server)!.id,
                      row.batch?.size ?? row.quantity, inputs, data.products, catalog.markets.get(row.server) ?? new Map())} />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#164d6e] pt-2 text-xs tabular-nums">
                    <span className="text-[#7cc8e8]">
                      GTN fee per unit {price > 0 && `(${tax}%)`} · {fromNet && price > 0 && '≈ '}{fmt(fee)} ¤
                    </span>
                    <span className="flex items-center gap-2 text-[#b2eaff]">
                      {row.status === 'sold' || expired ? 'Profit' : 'Potential profit'}
                      <span className="text-base"><ProfitAmount value={expired ? 0 - listingFee(row) : profit(fromUnitDraft(row))} /></span>
                    </span>
                  </div>
                  {rows.length > 1 && <Button className="text-xs" onClick={() => setDrafts(drafts.filter(r => r.id !== row.id))}>Remove</Button>}
                </fieldset>
              )
            })}
          </>
        )}
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {action.type === 'add' && <Button className="mr-auto" onClick={() => setDrafts([...drafts, newRow(rows.at(-1)?.server)])}>+ Add row</Button>}
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" disabled={saving} className={action.type === 'delete' ? 'text-rose-300!' : primary}>
            {action.type === 'delete' ? 'Delete' : selling ? 'Confirm sale' : rows.length > 1 ? `Save ${fmt(rows.length)} entries` : 'Save entry'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function UnitPrices({ entry }: { entry: Entry }) {
  const { price, payout, fee, tax } = unitAmounts(entry)
  const estimate = entry.basis === 'net' ? '≈ ' : ''
  return (
    <>
      <div>
        <p className="text-xs text-[#7cc8e8]">Unit price</p>
        {estimate}{fmt(price)} ¤
      </div>
      <div>
        <p className="text-xs text-[#7cc8e8]">Fee per unit ({tax}%)</p>
        {estimate}{fmt(fee)} ¤
      </div>
      <div className="text-[#92ffc3]">
        <p className="text-xs text-[#7cc8e8]">Net per unit</p>
        {fmt(payout)} ¤
      </div>
    </>
  )
}

export function Income(props: Props) {
  const entries = useIncome()
  const catalog = useItemCatalog(props.data)
  const [action, setAction] = useState<Action>()
  const [server, setServer] = useState<string | null>(null)
  const [status, setStatus] = useState<IncomeStatus | null>(null)
  const [from, setFrom] = useState<number>()
  const [to, setTo] = useState<number>()
  const now = useCurrentMinute()
  const [search, setSearch] = useState('')
  if (!entries) return <p role="alert" className="text-amber-300">Cannot read income records from browser storage.</p>
  const servers = new Set(props.data.books.map(book => book.server.name))
  for (const entry of entries) servers.add(entry.server)
  if (server) servers.add(server)
  const { rows, net, listed, potential } = incomeView(entries, server, search, status, now, from, to)
  const fees = rows.reduce((sum, row) => sum + listingFee(row), 0)
  const spent = rows.reduce((sum, row) => row.status === 'sold' ? sum + expenses(row) : sum, 0)
  return (
    <ScrollArea axis="vertical" className="min-h-0 flex-1">
      <section className="mx-auto max-w-7xl py-3 pr-2">
        <div className="mb-4 flex flex-wrap items-center gap-x-8 gap-y-3 rounded border border-[#25799a] bg-[linear-gradient(115deg,#07344a,#00121d_75%)] p-4 shadow-[inset_0_1px_4px_#38cce840]">
          <div>
            <h2 className="font-sans text-xs tracking-widest text-[#7cc8e8] uppercase">Net profit</h2>
            <span className="text-2xl tabular-nums"><ProfitAmount value={net} /></span>
            <p className="text-xs text-[#93b5cd]">Net income {fmt(net + spent + fees)} ¤ · Purchases {fmt(spent)} ¤ · Listing fees {fmt(fees)} ¤</p>
          </div>
          <div>
            <p className="text-xs tracking-widest text-[#7cc8e8] uppercase">Units listed</p>
            <strong className="text-2xl text-[#f4fbff] tabular-nums">{fmt(listed)}</strong>
          </div>
          <div>
            <p className="text-xs tracking-widest text-[#7cc8e8] uppercase">Potential profit</p>
            <strong className="text-2xl text-[#ffcf70] tabular-nums">{fmt(potential)} ¤</strong>
          </div>
          <Button className={primary + ' sm:ml-auto'} onClick={() => setAction({ type: 'add' })}>+ Add entries</Button>
        </div>
        <div className="mb-3 grid grid-cols-2 items-end gap-2 lg:grid-cols-[12rem_9rem_1fr_13rem_13rem]">
          <Choice label="Server" options={Array.from(servers, name => ({ value: name, label: name }))}
            placeholder="All servers" value={server} onChange={setServer} />
          <Choice label="Status" placeholder="All" value={status}
            options={[{ value: 'all', label: 'All' }, { value: 'listed', label: 'Listed' }, { value: 'sold', label: 'Sold' }, { value: 'expired', label: 'Expired' }]}
            onChange={value => setStatus(value === 'listed' || value === 'sold' || value === 'expired' ? value : null)} />
          <ItemFilter className="max-lg:col-span-full" label="Item name" value={search} change={setSearch}
            rows={rows} option={({ item, server }) => ({ name: item, product: findItem(catalog, item, server) })} />
          <IncomeTime label="From" value={from} max={to} change={setFrom} />
          <IncomeTime label="To" value={to} min={from} change={setTo} />
        </div>
        {(from !== undefined || to !== undefined) && <div className="mb-3 flex items-center gap-3 text-xs text-[#93b5cd]">
          {from !== undefined && to !== undefined && from > to ? 'From must be earlier than To.' : 'Local time · Sale date for sold items, listing date otherwise.'}
          <Button onClick={() => { setFrom(undefined); setTo(undefined) }}>Clear dates</Button>
        </div>}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <h3 className="font-sans font-bold tracking-wider text-[#ffbb29] uppercase">Listings & sales</h3>
          <span className="text-xs text-[#93b5cd]">{server || search.trim() || status || from !== undefined || to !== undefined ? 'Filtered totals' : 'All servers'} · Saved in this browser</span>
        </div>
        <div className="divide-y divide-[#103349] rounded border border-[#164d6e] bg-[#00060b]">
          {!entries.length && <p className="px-3 py-10 text-center text-[#93b5cd]">Add a listing or a completed sale to start tracking income.</p>}
          {!!entries.length && !rows.length && <p className="px-3 py-10 text-center text-[#93b5cd]">No listings or sales match these filters.</p>}
          {Array.from(groupHistory(rows), ([name, history]) =>
            <ItemHistory key={name} history={history} now={now} catalog={catalog} setAction={setAction} />)}
        </div>
      </section>
      {action && <IncomeDialog {...props} server={server ?? props.server} action={action} close={() => setAction(undefined)} />}
    </ScrollArea>
  )
}

function ItemHistory({ history, now, catalog, setAction }: {
  history: Entry[]
  now: number
  catalog: Catalog
  setAction: (action: Action) => void
}) {
  const [open, setOpen] = useState(false)
  const first = history[0]
  const { net, listed, potential } = incomeView(history, null, '', null, now)
  const units = (status: IncomeStatus) => history.reduce((sum, row) =>
    sum + (incomeStatus(row, now) === status ? row.quantity : 0), 0)
  return (
    <section className="tabular-nums">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="grid w-full grid-cols-2 items-center gap-3 p-3 text-left hover:bg-[#073044] sm:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr]">
        <span className="flex items-center gap-2 max-sm:col-span-full">
          <span aria-hidden className="text-[#7cc8e8]">{open ? '▼' : '▶'}</span>
          <ItemIcon compact item={findItem(catalog, first.item, first.server)} />
          <span className="min-w-0">
            <strong className="block wrap-anywhere text-[#f4fbff]">{first.item}</strong>
            <span className="text-xs text-[#93b5cd]">History ({fmt(history.length)}) · Expired {fmt(units('expired'))}</span>
          </span>
        </span>
        <span><span className="block text-xs text-[#7cc8e8]">Units sold</span>{fmt(units('sold'))}</span>
        <span><span className="block text-xs text-[#7cc8e8]">Units listed</span>{fmt(listed)}</span>
        <span><span className="block text-xs text-[#7cc8e8]">Net profit</span><ProfitAmount value={net} /></span>
        <span><span className="block text-xs text-[#7cc8e8]">Potential profit</span>{fmt(potential)} ¤</span>
      </button>
      {open && history.map(entry => {
        const status = incomeStatus(entry, now)
        const duration = durations.find(d => d.hours === entry.hours)
        return (
          <article key={entry.id} className="grid grid-cols-2 items-center gap-3 border-t border-[#164d6e] bg-[#041623] p-3 text-sm wrap-anywhere sm:grid-cols-4 xl:grid-cols-[minmax(0,1fr)_4.5rem_6rem_8rem_6rem_8rem_15.5rem]">
            <div className="text-xs text-[#93b5cd] max-xl:col-span-2">
              <strong className={status === 'expired' ? 'text-rose-300' : status === 'sold' ? 'text-[#92ffc3]' : 'text-[#ffbb29]'}>
                {status === 'expired' ? 'Expired' : status === 'sold' ? 'Sold' : 'Listed'}
              </strong> · {entry.server}
              <p>Listed {displayTime(entry.listedAt)}</p>
              <p className="text-[#dcf2ff]">{status === 'sold' ? 'Sold ' + displayTime(entry.soldAt)
                : (status === 'expired' ? 'Expired ' : 'Expires ') + displayTime(expiresAt(entry))}</p>
              <p>{duration?.label} · Listing fee {fmt(listingFee(entry))} ¤</p>
            </div>
            <div><p className="text-xs text-[#7cc8e8]">Quantity</p>{fmt(entry.quantity)}</div>
            <UnitPrices entry={entry} />
            <div>
              <p className="text-xs text-[#7cc8e8]">{status === 'listed' ? 'Potential profit' : 'Profit'}</p>
              <ProfitAmount value={status === 'expired' ? 0 - listingFee(entry) : profit(entry)} />
              {!!entry.purchases?.length && <p className="text-xs text-[#93b5cd]">Cost {fmt(expenses(entry))} ¤</p>}
            </div>
            <div className="flex flex-wrap justify-end gap-1.5 max-xl:col-span-full">
              {entry.status === 'listed' && <Button className={primary} onClick={() => setAction({ type: 'sell', entry })}>Mark sold</Button>}
              <Button onClick={() => setAction({ type: 'edit', entry })}>Edit</Button>
              <Button onClick={() => setAction({ type: 'delete', entry })}>Delete</Button>
            </div>
          </article>
        )
      })}
    </section>
  )
}
