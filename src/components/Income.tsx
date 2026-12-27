import { useState } from 'react'
import { fmt } from '../columns'
import type { Data } from '../data'
import { fromUnitDraft, income, incomeView, netTotal, revise, sell, toUnitDraft, unitAmounts, validateBatch, type Entry } from '../income'
import { saveIncome, useIncome } from '../incomeStorage'
import { Checkbox } from './Checkbox'
import { Button } from './Button'
import { Choice } from './Choice'
import { Input } from './Input'
import { ItemFilter } from './ItemCombobox'
import { IncomeItemField } from './IncomeItemField'
import { useItemCatalog, findItem, itemKey, suggestedPrice } from '../useItemCatalog'
import { ItemIcon } from './MaterialTree'
import { Modal } from './Modal'
import { ScrollArea } from './ScrollArea'

type Props = { data: Data; server?: string }
type Action = { type: 'add'; item?: string } | { type: 'edit' | 'sell' | 'delete'; entry: Entry }
const titles = { add: 'Add to income', edit: 'Edit entry', sell: 'Mark as sold', delete: 'Delete entry' }
const primary = 'border-[#51d69c]! bg-[#082f28]! font-bold text-[#92ffc3]! enabled:hover:bg-[#12503e]!'

function newRow(server = '', item = ''): Entry {
  return { id: crypto.randomUUID(), item, server, price: 0, quantity: 1, status: 'listed' }
}

export function IncomeDialog({ data, server, action, close }: Props & { action: Action; close: () => void }) {
  const catalog = useItemCatalog(data)
  const original = action.type === 'add' ? undefined : action.entry
  const [drafts, setRows] = useState(() => [action.type === 'add' ? newRow(server, action.item) : toUnitDraft(action.entry)])
  // Both price inputs set a basis when edited. Keep that override until the item changes.
  const rows = drafts.map(row => action.type === 'add' && !row.basis
    ? { ...row, price: suggestedPrice(catalog, row.item, row.server) } : row)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const names = new Set(data.books.map(b => b.server.name))
  if (server && names.size) names.add(server)
  if (original) names.add(original.server)
  const servers = Array.from(names, name => ({ label: name, value: name }))
  const selling = action.type === 'sell'
  function update(id: string, patch: Partial<Entry>) {
    setRows(current => current.map(row => row.id === id ? { ...row, ...patch } : row))
    setError('')
  }

  async function submit() {
    setSaving(true)
    try {
      const replacement = action.type === 'delete' ? [] : action.type === 'sell'
        ? sell(action.entry, rows[0].quantity) : validateBatch(rows.map(fromUnitDraft))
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
            <p className="text-[#92ffc3]">
              {fmt(netTotal(action.entry, rows[0].quantity))} ¤ after {unitAmounts(action.entry).tax}% GTN tax
            </p>
          </>
        ) : (
          <>
            {rows.map((row, i) => {
              const { price, payout, tax, fee } = unitAmounts({ ...row, quantity: 1 })
              const fromNet = row.basis === 'net'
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
                    <Input label="Quantity" type="number" required min={1} value={row.quantity || ''}
                      onChange={v => update(row.id, { quantity: +v })} />
                    <Checkbox label="Sold" checked={row.status === 'sold'}
                      onChange={sold => update(row.id, { status: sold ? 'sold' : 'listed' })} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#164d6e] pt-2 text-xs tabular-nums">
                    <span className="text-[#7cc8e8]">
                      GTN fee per unit {price > 0 && `(${tax}%)`} · {fromNet && price > 0 && '≈ '}{fmt(fee)} ¤
                    </span>
                    <span className="flex items-center gap-2 text-[#b2eaff]">
                      {row.status === 'sold' ? 'Total income' : 'Potential income'}
                      <strong className="text-base text-[#92ffc3]">{fmt(netTotal(fromUnitDraft(row)))} ¤</strong>
                    </span>
                  </div>
                  {rows.length > 1 && <Button className="text-xs" onClick={() => setRows(drafts.filter(r => r.id !== row.id))}>Remove</Button>}
                </fieldset>
              )
            })}
          </>
        )}
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {action.type === 'add' && <Button className="mr-auto" onClick={() => setRows([...drafts, newRow(rows.at(-1)?.server)])}>+ Add row</Button>}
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
  const [status, setStatus] = useState<Entry['status'] | null>(null)
  const [search, setSearch] = useState('')
  if (!entries) return <p role="alert" className="text-amber-300">Cannot read income records from browser storage.</p>
  const servers = new Set(props.data.books.map(book => book.server.name))
  for (const entry of entries) servers.add(entry.server)
  if (server) servers.add(server)
  const { rows, net, listed, potential } = incomeView(entries, server, search, status)
  return (
    <ScrollArea axis="vertical" className="min-h-0 flex-1">
      <section className="mx-auto max-w-7xl py-3 pr-2">
        <div className="mb-4 flex flex-wrap items-center gap-x-8 gap-y-3 rounded border border-[#25799a] bg-[linear-gradient(115deg,#07344a,#00121d_75%)] p-4 shadow-[inset_0_1px_4px_#38cce840]">
          <div>
            <h2 className="font-sans text-xs tracking-widest text-[#7cc8e8] uppercase">Net income</h2>
            <strong className="text-2xl text-[#92ffc3] tabular-nums">{fmt(net)} ¤</strong>
          </div>
          <div>
            <p className="text-xs tracking-widest text-[#7cc8e8] uppercase">Units listed</p>
            <strong className="text-2xl text-[#f4fbff] tabular-nums">{fmt(listed)}</strong>
          </div>
          <div>
            <p className="text-xs tracking-widest text-[#7cc8e8] uppercase">Potential income</p>
            <strong className="text-2xl text-[#ffcf70] tabular-nums">{fmt(potential)} ¤</strong>
          </div>
          <Button className={primary + ' sm:ml-auto'} onClick={() => setAction({ type: 'add' })}>+ Add entries</Button>
        </div>
        <div className="mb-3 grid grid-cols-2 items-end gap-2 sm:grid-cols-[12rem_10rem_minmax(0,20rem)]">
          <Choice label="Server" options={Array.from(servers, name => ({ value: name, label: name }))}
            placeholder="All servers" value={server} onChange={setServer} />
          <Choice label="Status" placeholder="All" value={status}
            options={[{ value: 'all', label: 'All' }, { value: 'listed', label: 'Listed' }, { value: 'sold', label: 'Sold' }]}
            onChange={value => setStatus(value === 'listed' || value === 'sold' ? value : null)} />
          <ItemFilter className="max-sm:col-span-full" label="Item name" value={search} change={setSearch}
            rows={rows} option={({ item, server }) => ({ name: item, product: findItem(catalog, item, server) })} />
        </div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <h3 className="font-sans font-bold tracking-wider text-[#ffbb29] uppercase">Listings & sales</h3>
          <span className="text-xs text-[#93b5cd]">{server || search.trim() || status ? 'Filtered totals' : 'All servers'} · Saved in this browser</span>
        </div>
        <div className="divide-y divide-[#103349] rounded border border-[#164d6e] bg-[#00060b]">
          {!entries.length && <p className="px-3 py-10 text-center text-[#93b5cd]">Add a listing or a completed sale to start tracking income.</p>}
          {!!entries.length && !rows.length && <p className="px-3 py-10 text-center text-[#93b5cd]">No listings or sales match these filters.</p>}
          {rows.map(entry => (
            <article key={entry.id} className="grid grid-cols-2 items-center gap-3 p-3 wrap-anywhere tabular-nums hover:bg-[#041c2b] sm:grid-cols-4 xl:grid-cols-[minmax(0,1fr)_4rem_4.5rem_7rem_8rem_7rem_8rem_15.5rem]">
              <div className="flex items-center gap-2 max-xl:col-span-2">
                <ItemIcon compact item={findItem(catalog, entry.item, entry.server)} />
                <div className="min-w-0">
                  <strong className="wrap-anywhere text-[#f4fbff]">{entry.item}</strong>
                  <p className="text-xs wrap-anywhere text-[#93b5cd]">{entry.server}</p>
                </div>
              </div>
              <span className={entry.status === 'listed' ? 'text-[#ffbb29]' : 'text-[#92ffc3]'}>{entry.status === 'listed' ? 'Listed' : 'Sold'}</span>
              <div><p className="text-xs text-[#7cc8e8]">Quantity</p>{fmt(entry.quantity)}</div>
              <UnitPrices entry={entry} />
              <div className="text-[#92ffc3]"><p className="text-xs text-[#7cc8e8]">Net income</p>
                {entry.status === 'listed' ? '—' : fmt(income(entry)) + ' ¤'}</div>
              <div className="flex flex-wrap justify-end gap-1.5 max-xl:col-span-full">
                {entry.status === 'listed' && <Button className={primary} onClick={() => setAction({ type: 'sell', entry })}>Mark sold</Button>}
                <Button onClick={() => setAction({ type: 'edit', entry })}>Edit</Button>
                <Button onClick={() => setAction({ type: 'delete', entry })}>Delete</Button>
              </div>
            </article>
          ))}
        </div>
      </section>
      {action && <IncomeDialog {...props} server={server ?? props.server} action={action} close={() => setAction(undefined)} />}
    </ScrollArea>
  )
}
