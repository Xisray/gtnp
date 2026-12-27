import { useId, useMemo, useState } from 'react'
import { fmt } from '../columns'
import type { Data } from '../data'
import { income, revise, sell, unitAmounts, validateBatch, type Entry } from '../income'
import { saveIncome, useIncome } from '../incomeStorage'
import { unitSale } from '../profit'
import { Button } from './Button'
import { Choice } from './Choice'
import { Input } from './Input'
import { Modal } from './Modal'
import { ScrollArea } from './ScrollArea'

type Props = { data: Data; server?: string }
type Action = { type: 'add'; item?: string } | { type: 'edit' | 'sell' | 'delete'; entry: Entry }
const titles = { add: 'Add to income', edit: 'Edit entry', sell: 'Mark as sold', delete: 'Delete entry' }
const modes = [
  { value: 'listed', label: 'Listed' },
  { value: 'sold', label: 'Sold · list price' },
  { value: 'received', label: 'Sold · net payment' },
] as const
const primary = 'border-[#51d69c]! bg-[#082f28]! font-bold text-[#92ffc3]! enabled:hover:bg-[#12503e]!'

function newRow(server = '', item = ''): Entry {
  return { id: crypto.randomUUID(), item, server, price: 0, quantity: 1, status: 'listed' }
}

function ItemField({ data, value, change }: { data: Data; value: string; change: (item: string) => void }) {
  const id = useId()
  const matches = useMemo(() => {
    const query = value.trim().toLowerCase()
    const names = new Set<string>()
    if (query) {
      for (const { name } of data.products.values()) {
        if (name && name !== 'Unknown item' && name.toLowerCase().includes(query)) names.add(name)
        if (names.size === 24) break
      }
    }
    return [...names]
  }, [data, value])
  return (
    <div className="min-w-0 max-lg:col-span-full">
      <Input label="Item" list={id} autoComplete="off" placeholder="Item name" required value={value} onChange={change} />
      <datalist id={id}>{matches.map(name => <option key={name} value={name} />)}</datalist>
    </div>
  )
}

export function IncomeDialog({ data, server, action, close }: Props & { action: Action; close: () => void }) {
  const original = action.type === 'add' ? undefined : action.entry
  const [rows, setRows] = useState(() => [action.type === 'add' ? newRow(server, action.item) : action.entry])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const names = new Set(data.books.map(b => b.server.name))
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
        ? sell(action.entry, rows[0].quantity) : validateBatch(rows)
      await saveIncome(entries => original ? revise(entries, original, replacement) : [...replacement, ...entries])
      close()
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof DOMException)
        ? reason.message : 'Unable to save. Check browser storage and try again.')
      setSaving(false)
    }
  }

  return (
    <Modal title={titles[action.type]} width={selling || action.type === 'delete' ? '28rem' : '73rem'} onClose={close}>
      <form onSubmit={event => { event.preventDefault(); void submit() }} className="space-y-3 py-2">
        {action.type === 'delete' ? (
          <p className="wrap-anywhere">Delete {fmt(action.entry.quantity)} × {action.entry.item} on {action.entry.server}?</p>
        ) : action.type === 'sell' ? (
          <>
            <p className="wrap-anywhere">{action.entry.item} · {action.entry.server} · {fmt(action.entry.quantity)} listed</p>
            <Input label="Quantity sold" type="number" min={1} max={action.entry.quantity} required
              value={rows[0].quantity || ''} onChange={v => update(rows[0].id, { quantity: +v })} />
            <p className="text-[#92ffc3]">
              {fmt(income({ ...rows[0], status: 'sold' }))} ¤ after {unitSale(action.entry.price).tax}% GTN tax
            </p>
          </>
        ) : (
          <>
            <p className="text-[#93b5cd]">Enter the list price per unit or the total net payment for an already sold batch.</p>
            {rows.map((row, i) => (
              <fieldset key={row.id} className="min-w-0 rounded border border-[#164d6e] bg-[#000912] p-3">
                <legend className="px-1 text-xs font-bold text-[#ffbb29]">#{i + 1}</legend>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_12rem_13rem_7rem_11rem]">
                  <ItemField data={data} value={row.item} change={item => update(row.id, { item })} />
                  {servers.length ? (
                    <Choice label="Server" options={servers} value={row.server || null} placeholder="Select server"
                      onChange={v => update(row.id, { server: v ?? '' })} className="max-sm:col-span-full" />
                  ) : (
                    <Input label="Server" required value={row.server} onChange={server => update(row.id, { server })} />
                  )}
                  <Choice label="Status" options={[...modes]} value={row.status} className="max-sm:col-span-full"
                    onChange={v => {
                      const status = modes.find(mode => mode.value === v)?.value ?? 'listed'
                      const changedBasis = (status === 'received') !== (row.status === 'received')
                      update(row.id, { status, price: changedBasis ? 0 : row.price })
                    }} />
                  <Input label="Quantity" type="number" required min={1} value={row.quantity || ''}
                    onChange={v => update(row.id, { quantity: +v })} />
                  <Input label={row.status === 'received' ? 'Net total ¤' : 'Unit price ¤'} type="number" required min={1}
                    value={row.price || ''} onChange={v => update(row.id, { price: +v })} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#7cc8e8]">
                    {row.status === 'listed' ? 'Listed value' : 'Net income'} · {fmt(row.status === 'listed' ? row.price * row.quantity : income(row))} ¤
                    {row.status === 'sold' && row.price > 0 && ` after ${unitSale(row.price).tax}% GTN tax`}
                  </span>
                  {rows.length > 1 && <Button onClick={() => setRows(rows.filter(r => r.id !== row.id))}>Remove</Button>}
                </div>
              </fieldset>
            ))}
          </>
        )}
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {action.type === 'add' && <Button className="mr-auto" onClick={() => setRows([...rows, newRow(rows.at(-1)?.server)])}>+ Add row</Button>}
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" disabled={saving} className={action.type === 'delete' ? 'text-rose-300!' : primary}>
            {action.type === 'delete' ? 'Delete' : selling ? 'Confirm sale' : rows.length > 1 ? `Save ${rows.length} entries` : 'Save entry'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function UnitPrices({ entry }: { entry: Entry }) {
  const { payout, fee, tax } = unitAmounts(entry)
  return (
    <>
      <div>
        <p className="text-xs text-[#7cc8e8]">Unit price</p>
        {entry.status === 'received' ? '—' : fmt(entry.price) + ' ¤'}
      </div>
      <div>
        <p className="text-xs text-[#7cc8e8]">Fee per unit{tax !== null && ` (${tax}%)`}</p>
        {fee === null ? '—' : fmt(fee) + ' ¤'}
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
  const [action, setAction] = useState<Action>()
  if (!entries) return <p role="alert" className="text-amber-300">Cannot read income records from browser storage.</p>
  const net = entries.reduce((sum, entry) => sum + income(entry), 0)
  const listed = entries.reduce((sum, entry) => sum + (entry.status === 'listed' ? entry.quantity : 0), 0)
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
          <Button className={primary + ' sm:ml-auto'} onClick={() => setAction({ type: 'add' })}>+ Add entries</Button>
        </div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <h3 className="font-sans font-bold tracking-wider text-[#ffbb29] uppercase">Listings & sales</h3>
          <span className="text-xs text-[#93b5cd]">All servers · Saved in this browser</span>
        </div>
        <div className="divide-y divide-[#103349] rounded border border-[#164d6e] bg-[#00060b]">
          {!entries.length && <p className="px-3 py-10 text-center text-[#93b5cd]">Add a listing or a completed sale to start tracking income.</p>}
          {entries.map(entry => (
            <article key={entry.id} className="grid grid-cols-2 items-center gap-3 p-3 wrap-anywhere tabular-nums hover:bg-[#041c2b] sm:grid-cols-4 xl:grid-cols-[minmax(0,1fr)_4rem_4.5rem_7rem_8rem_7rem_8rem_15.5rem]">
              <div className="max-xl:col-span-2">
                <strong className="wrap-anywhere text-[#f4fbff]">{entry.item}</strong>
                <p className="text-xs wrap-anywhere text-[#93b5cd]">{entry.server}</p>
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
      {action && <IncomeDialog {...props} action={action} close={() => setAction(undefined)} />}
    </ScrollArea>
  )
}
