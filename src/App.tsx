import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLevels } from './useLevels'
import { MarketFilters } from './components/MarketFilters'
import { compareRows, filters, professions, readSort, type Order } from './marketView'
import { Button } from './components/Button'
import { Checkbox } from './components/Checkbox'
import { Choice } from './components/Choice'
import { Input } from './components/Input'
import { ColumnPicker } from './components/ColumnPicker'
import { Presets } from './components/Presets'
import { presetValues } from './presets'
import {
  csv, keys, fmt, categoryLabel, labels, readHidden, saveHidden, readColumnOrder, saveColumnOrder,
} from './columns'
import { TradeTable } from './components/TradeTable'
import { MarketDialog } from './components/MarketDialog'
import { Modal } from './components/Modal'
import { base, load, indexCrew, type Data, type Notes } from './data'
import { profits, type Settings } from './profit'

function subscribe(fn: () => void) {
  window.addEventListener('popstate', fn)
  return () => window.removeEventListener('popstate', fn)
}
function navigate(path: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
function readNotes(key: string): Notes {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}
  } catch {
    return {}
  }
}
function parse(search: string) {
  const params = new URLSearchParams(search)
  const get = (k: string) => params.get(k) ?? ''
  return { get }
}
function Market({ data }: { data: Data }) {
  const href = useSyncExternalStore(subscribe, () => location.href)
  const url = new URL(href)
  const { get } = useMemo(() => parse(url.search), [url.search])
  const id = url.pathname.slice(base.length).replace(/\/$/, '')
  const open = (next: string) => navigate(base + next + location.search)
  function update(values: Record<string, string | null>, replace = false) {
    const next = new URLSearchParams(location.search)
    next.delete('page')
    for (const [k, v] of Object.entries(values))
      if (v) next.set(k, v)
      else next.delete(k)
    navigate(location.pathname + (next.size ? '?' + next : ''), replace)
  }
  const { crew, products, books, all, categories } = data
  const book = books.find((b) => b.server.id === get('server')) ?? (!all.size ? books[0] : undefined)
  const storage = 'gtnp:' + crew.patch
  const [notes, setNotes] = useState(() => readNotes(storage))
  const index = useMemo(() => indexCrew(crew, notes), [crew, notes])
  const [levels, saveLevels] = useLevels()
  const paths = get('paths')
  const settings: Settings = useMemo(
    () => ({
      index,
      levels,
      patch: crew.patch,
      notes,
      paths: Object.fromEntries(
        paths
          .split(',')
          .filter((x) => /^\d+\.\d+$/.test(x))
          .map((x) => x.split('.')),
      ),
    }),
    [index, crew, notes, paths, levels],
  )
  const rows = useMemo(
    () =>
      Array.from((book?.rows ?? all).values(), (r) => {
        const product = products.get(r.itemId)!
        return {
          ...r,
          highest: all.get(r.itemId)?.highest ?? null,
          level: product.level,
          grade: product.grade,
          rating: product.rating,
          quality: product.quality,
          ...professions(product, index, crew.skills, settings.levels),
          fqn: product.fqn,
          product,
          name: product.name ?? 'Unknown item',
          vendor: product.vendor,
          category: categoryLabel(product),
          ratio: r.market && r.lowest != null ? ((r.lowest - r.market) * 100) / r.market : null,
          ...profits(r.itemId, book, settings),
        }
      }),
    [book, all, products, settings, index, crew],
  )
  const valid = categories.flatMap((x) => [x.value, ...x.subitems.map((s) => s.value)])
  const cats = get('category')
    .split(',')
    .filter((x) => valid.includes(x))
    .join(',')
  const query = get('q').trim().toLowerCase(),
    sold = get('sold') === '1'
  const [hidden, setHidden] = useState(readHidden)
  const [columnOrder, setColumnOrder] = useState(readColumnOrder)
  function changeColumns(next: typeof columnOrder) {
    setColumnOrder(next)
    saveColumnOrder(next)
  }
  function changeHidden(next: typeof hidden) {
    setHidden(next)
    saveHidden(next)
  }
  const available = keys(!!book, columnOrder)
  const fields = available.filter((k) => !hidden.includes(k))
  const single = !!book
  const [multi, setMulti] = useState(() => get('sort').includes(','))
  const pendingSort = keys(true).find((k) => /^(buy|own)/.test(k) && get('sort').split(',').includes(k))
  const selection = useMemo(
    () =>
      filters(
        url.search,
        single,
        crew.skills.map((s) => s.id),
      ),
    [url.search, single, crew],
  )
  const order = useMemo(() => readSort(get('sort'), get('dir'), single), [get, single])
  function setOrder(next: Order[]) {
    update({
      sort: next.map((s) => s.key).join(','),
      dir: next.map((s) => (s.direction === 'ascending' ? 'asc' : 'desc')).join(','),
    })
  }
  const sorted = useMemo(() => {
    const selected = cats.split(',')
    return rows
      .filter(
        (r) =>
          (!cats ||
            selected.includes(String(r.product.categoryId)) ||
            selected.includes(r.product.categoryId + '.' + r.product.subcategoryId)) &&
          (!query || [r.itemId, r.name, r.fqn].some((x) => x?.toLowerCase().includes(query))) &&
          (!sold || (r.sold7d ?? 0) > 0) &&
          selection.matches(r),
      )
      .sort(compareRows(order))
  }, [rows, cats, query, sold, selection, order])
  const product = products.get(id)
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-3 text-sm text-[#b2eaff] md:p-6">
        <div className="flex items-center gap-x-5 text-xs text-[#93b5cd] max-lg:flex-col max-lg:items-end max-sm:text-[10px]">
          <strong className="text-[#b2eaff] tabular-nums">
            {fmt(sorted.length)} items · {fmt(sorted.reduce((sum, r) => sum + (r.units ?? 0), 0))} units
          </strong>
          <span>
            {book
              ? new Date(book.server.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
              : 'All servers'}{' '}
            ·{' '}
            <a className="underline" href="https://swtor.jedipedia.net/en/galactic-trade-network">
              Jedipedia
            </a>
          </span>
          <span>
            Patch <strong className="text-[#d3efff]">{crew.patch}</strong>
          </span>
        </div>
        <div className="flex min-h-0 shrink-0 flex-wrap items-end gap-2 overflow-y-auto [max-height:max(4rem,calc(100dvh-17rem))] max-sm:gap-1.5 max-sm:text-xs max-sm:[&_button:not([role])]:px-1.5 max-sm:[max-height:58dvh]">
          {data.errors.length > 0 && (
            <div role="alert" className="w-full text-amber-300">
              Partial data · {data.errors.join(', ')} <Button onClick={() => location.reload()}>Retry</Button>
            </div>
          )}
          <Choice
            className="w-44 max-sm:w-[calc(50%-4px)]"
            label="Server"
            options={books.map(({ server }) => ({ value: server.id, label: server.name }))}
            placeholder="All servers"
            value={book?.server.id ?? null}
            onChange={(server) => update({ server })}
          />
          <Choice
            multichoice
            label="Category"
            placeholder="All categories"
            className="w-52 max-sm:w-[calc(50%-4px)]"
            options={categories}
            value={cats ? cats.split(',') : []}
            onChange={(v) => update({ category: v.join(',') })}
          />
          <Input
            label="Filter"
            placeholder="Search items"
            clearable
            value={get('q')}
            onChange={(q) => update({ q }, true)}
            className="w-48 max-sm:w-[calc(50%-4px)]"
          />
          <MarketFilters
            value={selection} skills={crew.skills} update={update} count={sorted.length}
            levels={levels} saveLevels={saveLevels}
          />
          <Checkbox
            label="Sold in 7 days"
            checked={sold}
            onChange={(v) => update({ sold: v ? '1' : null })}
          />
          <Button onClick={() => navigate(base)}>Clear filters</Button>
          {!book && pendingSort && (
            <p className="self-center text-xs">Select a server to sort by {labels[pendingSort]}.</p>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Checkbox label="Multi-sort" checked={multi} onChange={setMulti} />
            <Presets
              view={{ search: url.search, multi, hidden, columnOrder }}
              apply={(preset) => {
                changeColumns(preset.columnOrder)
                changeHidden(preset.hidden)
                setMulti(preset.multi)
                update(presetValues(preset.search))
              }}
            />
            <ColumnPicker
              single={single}
              order={columnOrder}
              onReorder={changeColumns}
              hidden={hidden}
              onChange={changeHidden}
            />
            <Button aria-label="Download CSV" disabled={!sorted.length} onClick={() => csv(sorted, fields)}>
              <span className="max-sm:sr-only">Download </span>CSV
            </Button>
          </div>
          {(multi || order.length > 1 || order.some((o) => hidden.includes(o.key))) && (
            <div className="flex w-full flex-wrap items-center gap-2 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:whitespace-nowrap">
              <span className="max-sm:sr-only">Sort priority</span>
              {order.map((o, i) => (
                <div key={o.key} className="flex items-center rounded border border-[#164d6e]">
                  <button
                    className="p-1.5 text-[#ffce69]"
                    onClick={() =>
                      setOrder(
                        order.with(i, {
                          ...o,
                          direction: o.direction === 'ascending' ? 'descending' : 'ascending',
                        }),
                      )
                    }
                  >
                    {i + 1}. {labels[o.key]} {o.direction === 'ascending' ? '▲' : '▼'}
                  </button>
                  {i > 0 && (
                    <button
                      className="px-2"
                      aria-label={'Move ' + labels[o.key] + ' earlier'}
                      onClick={() => setOrder(order.with(i - 1, o).with(i, order[i - 1]))}
                    >
                      ←
                    </button>
                  )}
                  <button
                    className="px-2"
                    aria-label={'Remove ' + labels[o.key] + ' sort'}
                    onClick={() => setOrder(order.filter((v) => v !== o))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <span className="max-sm:sr-only">
                {multi
                  ? 'Click a header to add or reverse a sort level.'
                  : 'Shift-click a header to add a sort level.'}
              </span>
            </div>
          )}
        </div>
        <TradeTable
          rows={sorted}
          open={open}
          fields={fields}
          multi={multi}
          single={single}
          sort={order}
          setSort={(next) => setOrder(next as Order[])}
        />
      </main>
      {id &&
        (product ? (
          <MarketDialog
            key={id}
            item={product}
            data={data}
            book={book}
            settings={settings}
            open={open}
            onClose={() => open('')}
            choose={(item, path) =>
              update({
                paths: Object.entries({ ...settings.paths, [item]: path })
                  .filter(([, value]) => value)
                  .map((x) => x.join('.'))
                  .join(','),
              })
            }
            save={(note) => {
              const next = { ...notes, [note.missionId]: note }
              localStorage.setItem(storage, JSON.stringify(next))
              setNotes(next)
            }}
          />
        ) : (
          <Modal title="Unknown item" onClose={() => open('')}>
            Item not found.
          </Modal>
        ))}
    </div>
  )
}
let pending: Promise<Data> | undefined
export default function App() {
  const [data, setData] = useState<Data>(),
    [error, setError] = useState('')
  useEffect(() => {
    pending ??= load()
    pending.then(setData).catch((e) => setError(String(e)))
  }, [])
  return data ? (
    <Market data={data} />
  ) : (
    <div role="status" className="p-8 text-[#b2eaff]">
      {error ? (
        <>
          {error} <Button onClick={() => location.reload()}>Retry</Button>
        </>
      ) : (
        'Loading Galactic Trade Network…'
      )}
    </div>
  )
}
