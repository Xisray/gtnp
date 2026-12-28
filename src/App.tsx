import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLevels } from './useLevels'
import { MarketItemFilter } from './components/ItemCombobox'
import { MarketFilters } from './components/MarketFilters'
import { compareRows, filters, marketParams, professions, readSort, sortEqualWeight, type Order } from './marketView'
import { Income } from './components/Income'
import { Button } from './components/Button'
import { Checkbox } from './components/Checkbox'
import { Choice } from './components/Choice'
import { Input } from './components/Input'
import { Header } from './components/Header'
import { DataTransfer } from './components/DataTransfer'
import { Logo } from './components/Logo'
import { ColumnPicker } from './components/ColumnPicker'
import { Presets } from './components/Presets'
import { presetValues } from './presets'
import {
  csv, keys, fmt, categoryLabel, labels, readHidden, saveHidden, readColumnOrder, saveColumnOrder,
} from './columns'
import { SortBar } from './components/SortBar'
import { TradeTable } from './components/TradeTable'
import { MarketDialog } from './components/MarketDialog'
import { Modal } from './components/Modal'
import { base, load, indexCrew, type Data, type Notes } from './data'
import { withPotential } from './potential'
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
function readCounts(key: string): Record<string, number> {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key) ?? '{}'))
      .filter((pair): pair is [string, number] => typeof pair[1] === 'number' && Number.isSafeInteger(pair[1]) && pair[1] > 0))
  } catch {
    return {}
  }
}

function Market({ data }: { data: Data }) {
  const href = useSyncExternalStore(subscribe, () => location.href)
  const url = new URL(href)
  const { get } = useMemo(() => parse(url.search), [url.search])
  const id = url.pathname.slice(base.length).replace(/\/$/, '')
  const open = (next: string) => navigate(base + next + location.search)
  function update(values: Record<string, string | null>, replace = false) {
    const next = marketParams(location.search)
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
  const index = useMemo(() => indexCrew(crew, notes, products), [crew, notes, products])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [craftYields, setCraftYields] = useState(() => readCounts(storage + ':yields'))
  const [companions, setCompanions] = useState<number | undefined>(() => readCounts('gtnp:crew').companions)
  function changeCrew(n?: number) {
    setCompanions(n)
    localStorage.setItem('gtnp:crew', JSON.stringify({ companions: n }))
  }
  const [unlocked, setUnlocked] = useState(() => readCounts('gtnp:unlocked'))
  const [missionStrategy, setMissionStrategy] = useState<Settings['missionStrategy']>('fastest')
  const [levels, saveLevels] = useLevels()
  const paths = get('paths')
  const settings: Settings = useMemo(
    () => ({
      index,
      levels,
      unlocked,
      missionStrategy,
      patch: crew.patch,
      companions,
      quantities,
      craftYields,
      notes,
      paths: Object.fromEntries(
        paths
          .split(',')
          .filter((x) => /^\d+\.\d+$/.test(x))
          .map((x) => x.split('.')),
      ),
    }),
    [index, crew, notes, paths, levels, unlocked, missionStrategy, companions, quantities, craftYields],
  )
  const rows = useMemo(
    () =>
      Array.from((book?.rows ?? all).values(), (r) => {
        const product = products.get(r.itemId)!
        return withPotential({
          ...r,
          highest: all.get(r.itemId)?.highest ?? null,
          level: product.level,
          grade: product.grade,
          rating: product.rating,
          quality: product.quality,
          ...professions(product, index, crew.skills, settings.levels, settings.unlocked),
          fqn: product.fqn,
          product,
          name: product.name ?? 'Unknown item',
          vendor: product.vendor,
          category: categoryLabel(product),
          ratio: r.market && r.lowest != null ? ((r.lowest - r.market) * 100) / r.market : null,
          ...profits(r.itemId, book, settings),
        }, book, settings)
      }),
    [book, all, products, settings, index, crew],
  )
  const valid = categories.flatMap((x) => [x.value, ...x.subitems.map((s) => s.value)])
  const cats = get('category')
    .split(',')
    .filter((x) => valid.includes(x))
    .join(',')
  const query = get('q').trim().toLowerCase()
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
  const equalWeight = get('sortMode') === 'equal'
  const [multi, setMulti] = useState(() => equalWeight || get('sort').includes(','))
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
    const filtered = rows.filter(
      (r) =>
        (!cats ||
          selected.includes(String(r.product.categoryId)) ||
          selected.includes(r.product.categoryId + '.' + r.product.subcategoryId)) &&
        (!query || [r.itemId, r.name, r.fqn].some((x) => x?.toLowerCase().includes(query))) &&
        selection.matches(r),
    )
    return equalWeight ? sortEqualWeight(filtered, order) : filtered.sort(compareRows(order))
  }, [rows, cats, query, selection, order, equalWeight])
  const product = products.get(id)
  const income = id === 'income'
  const navigation = (
    <nav aria-label="Trade network" className="
      ml-8 flex h-10 shrink-0 gap-2 text-sm sm:max-md:ml-4
      max-sm:absolute max-sm:top-full max-sm:left-0 max-sm:mt-0.5 max-sm:ml-0 max-sm:w-screen
      max-sm:justify-center max-sm:border-b max-sm:border-[#164d6e] max-sm:bg-[#021726]
    ">
      {['', 'income'].map(path => (
        <a
          key={path}
          href={base + path + url.search}
          aria-current={path === (income ? 'income' : '') ? 'page' : undefined}
          onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
            event.preventDefault()
            if (path !== id) open(path)
          }}
          className="
            flex items-center justify-center rounded-t border-b-2 border-transparent px-4 font-bold sm:max-md:px-2
            tracking-wider text-[#7cc8e8] uppercase hover:bg-[#78c8f014] hover:text-white
            focus-visible:outline-2 focus-visible:outline-[#f5d100] max-sm:flex-1
            aria-[current=page]:border-[#70e4bd] aria-[current=page]:text-[#92ffc3]
            aria-[current=page]:bg-[linear-gradient(transparent,#70e4bd20)]
          "
        >
          {path ? 'Income' : 'Market'}
        </a>
      ))}
      <DataTransfer />
    </nav>
  )
  const market = !income && (
    <>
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
        <MarketItemFilter rows={sorted} value={get('q')} change={q => update({ q }, true)} />
        <Input label="Companions" type="number" min={1} placeholder="∞" clearable
          className="w-32" value={companions ?? ''}
          onChange={v => {
            if (!v || (Number.isSafeInteger(+v) && +v > 0)) changeCrew(v ? +v : undefined)
          }} />
        <MarketFilters
          value={selection} skills={crew.skills} update={update} count={sorted.length}
          levels={levels} saveLevels={saveLevels}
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
        {(multi || equalWeight || order.length > 1 || order.some((o) => hidden.includes(o.key))) && (
          <SortBar
            order={order}
            setOrder={setOrder}
            multi={multi}
            equalWeight={equalWeight}
            setEqualWeight={(equal) => update({ sortMode: equal ? 'equal' : null })}
          />
        )}
      </div>
      <TradeTable
        rows={sorted}
        open={open}
        fields={fields}
        multi={multi}
        equalWeight={equalWeight}
        single={single}
        sort={order}
        setSort={(next) => setOrder(next as Order[])}
      />
    </>
  )
  return (
    <div className="flex h-dvh flex-col overflow-hidden [&>header]:shrink-0">
      <Header
        left={
          <>
            <div className="@container min-w-0 max-w-[166px] flex-1"><Logo /></div>
            {navigation}
          </>
        }
        right={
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
        }
      />
      <main className="flex min-h-0 flex-1 flex-col gap-2 p-3 text-sm text-[#b2eaff] max-sm:gap-1.5 md:p-6">
        {income ? <Income data={data} server={book?.server.name} /> : market}
      </main>
      {!income && id &&
        (product ? (
          <MarketDialog
            key={id}
            item={product}
            data={data}
            book={book}
            settings={settings}
            changeCrew={changeCrew}
            changeStrategy={setMissionStrategy}
            unlock={(mission, checked) => {
              const next = { ...unlocked }
              if (checked) next[mission] = 1
              else delete next[mission]
              setUnlocked(next)
              localStorage.setItem('gtnp:unlocked', JSON.stringify(next))
            }}
            changeQuantity={n => {
              const next = { ...quantities }
              if (n) next[id] = n
              else delete next[id]
              setQuantities(next)
            }}
            changeYield={(recipe, n) => {
              const next = { ...craftYields }
              if (n) next[recipe] = n
              else delete next[recipe]
              setCraftYields(next)
              localStorage.setItem(storage + ':yields', JSON.stringify(next))
            }}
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
