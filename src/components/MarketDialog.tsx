import { ItemIcon } from './MaterialTree'
import { useEffect, useState } from 'react'
import { Button } from './Button'
import { IncomeDialog } from './Income'
import { Checkbox } from './Checkbox'
import { ScrollArea } from './ScrollArea'
import { Modal } from './Modal'
import { MarketCharts } from './MarketCharts'
import { day, formatDate, formatPeriod, type Listing } from './marketHistory'
import { color as qualityColor, qualityName, fmt, categoryLabel } from '../columns'
import { historyFor, type Product } from '../data'
import { Acquisition, type Context } from './Acquisition'

const ranges = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
  { label: 'All', days: 0 },
]
const heading = 'font-sans text-sm leading-[1.2] font-bold tracking-[.06em] text-[#ffbb29] uppercase'
const tableStyle = `
  w-full whitespace-nowrap text-right tabular-nums text-[#b2eaff]
  [&_th]:bg-[#00121d] [&_th]:text-xs [&_th]:tracking-[.03em] [&_th]:text-[#aef1fc] [&_th]:uppercase
  [&_tr>*]:border-b [&_tr>*]:border-[#0c2f45] [&_tr>*]:px-2.5 [&_tr>*]:py-[5px]
  [&_tr>*:first-child]:text-left [&_tbody_tr:hover]:bg-[#041c2b]
`

function ServerLabel({ listing }: { listing: Listing }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-0.5 w-3.5" style={{ backgroundColor: listing.color }} />
      {listing.name}
    </span>
  )
}

function SalesPeriods({ listings, item }: { listings: Listing[]; item: Product }) {
  const [expanded, setExpanded] = useState(false)
  const rows = listings
    .flatMap((listing) => listing.sales.map((sale) => ({ listing, sale })))
    .sort((a, b) => b.sale.time - a.sale.time)

  function download() {
    const csv = [
      'Period (UTC),Server,Median,Lowest,Highest,Sold',
      ...rows.map(({ listing, sale }) =>
        [new Date(sale.time).toISOString(), listing.name, sale.median, sale.low, sale.high, sale.sold].join(
          ',',
        ),
      ),
    ].join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `${item.name || 'Item'}-sales.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return (
    <>
      <Button onClick={download}>Download CSV</Button>
      <details className="order-last w-full" onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary className="cursor-pointer text-[#94ddff] hover:text-white">
          Every sale period ({fmt(rows.length)})
        </summary>
        {expanded && (
          <ScrollArea axis="horizontal" className="mt-1 border border-[#164d6e] bg-[#000305]">
            <table className={tableStyle}>
              <thead>
                <tr>
                  {['Period', 'Server', 'Median', 'Lowest', 'Highest', 'Sold'].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ listing, sale }) => (
                  <tr key={listing.name + sale.time}>
                    <td>{formatPeriod.format(sale.time)}</td>
                    <td>
                      <ServerLabel listing={listing} />
                    </td>
                    <td>{fmt(sale.median)} ¤</td>
                    <td>{fmt(sale.low)} ¤</td>
                    <td>{fmt(sale.high)} ¤</td>
                    <td>{fmt(sale.sold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
      </details>
    </>
  )
}

function ServerListings({ listings, selected }: { listings: Listing[]; selected: string }) {
  return (
    <section className="mt-3">
      <h4 className={`${heading} mb-1.5`}>Listings by server</h4>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {listings.map((l) => (
          <article
            key={l.name}
            className={`overflow-hidden rounded border bg-linear-to-br from-[#06243a] to-[#000912] ${
              selected === l.name
                ? 'border-[#54dcff] shadow-[inset_0_0_18px_#17caff22,0_0_7px_#17caff55]'
                : 'border-[#195171]'
            }`}
          >
            <header className="flex items-center justify-between gap-2 border-b border-[#1c526f] bg-linear-to-r from-[#0b3951] to-transparent px-3 py-2 font-bold text-white">
              <ServerLabel listing={l} />
              <span className="text-sm text-[#9bdfff]">{fmt(l.units)} units</span>
            </header>
            <dl className="grid grid-cols-2 gap-3 px-3 py-3 tabular-nums">
              {(
                [
                  ['Lowest', l.lowest],
                  ['Market', l.market],
                ] as const
              ).map(([label, price]) => (
                <div key={label}>
                  <dt className="text-xs tracking-widest text-[#9bc6df] uppercase">{label}</dt>
                  <dd className="text-lg font-bold wrap-anywhere text-[#ffd17a]">{fmt(price)} ¤</dd>
                </div>
              ))}
            </dl>
            <table className={tableStyle}>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Sold</th>
                  <th>Median</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>7 days</td>
                  <td>{fmt(l.sold7d)}</td>
                  <td>{fmt(l.median7d)} ¤</td>
                </tr>
                <tr>
                  <td>30 days</td>
                  <td>{fmt(l.sold30d)}</td>
                  <td>{fmt(l.median30d)} ¤</td>
                </tr>
              </tbody>
            </table>
            <footer className="space-y-1 px-3 py-2 text-xs text-[#95bdd3]">
              <p className="flex justify-between">
                Last sold <span>{l.lastSold ? formatDate.format(l.lastSold) : '—'}</span>
              </p>
              <p className="flex justify-between">
                Snapshot UTC <span>{formatPeriod.format(l.asOf)}</span>
              </p>
            </footer>
          </article>
        ))}
      </div>
      <p className="mt-0.5 text-[13px] text-[#0098e5]">
        Prices are credits per unit. Snapshot times are UTC.
      </p>
    </section>
  )
}

export function MarketDialog(props: Context & { onClose: () => void }) {
  const { item, onClose, data, book } = props
  const color = qualityColor(item.quality)
  const [periods, setPeriods] = useState<Awaited<ReturnType<typeof historyFor>>>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    historyFor(item.id, controller.signal)
      .then(setPeriods)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [item.id])
  const listings: Listing[] = data.books.map(({ server, rows }, i) => ({
    ...rows.get(item.id),
    name: server.name,
    asOf: server.asOf,
    color: ['#48cfff', '#ff9651', '#40e3bb', '#ffd261', '#ff7eb7', '#ad93ff'][i % 6],
    sales: periods?.[server.id] ?? [],
  }))
  const end = Math.max(
    0,
    ...listings.map((l) => l.asOf),
    ...listings.flatMap((l) => l.sales.map((s) => s.time)),
  )
  const [selected, setSelected] = useState(book?.server.name ?? '')
  const [view, setView] = useState('Acquisition')
  const [adding, setAdding] = useState(false)
  const [days, setDays] = useState(30)
  const [logScale, setLogScale] = useState(true)
  const visible = listings
    .filter((listing) => !selected || listing.name === selected)
    .map((listing) => ({
      ...listing,
      sales: listing.sales.filter((sale) => !days || sale.time >= end - days * day),
    }))

  return (
    <Modal title="Galactic Trade Network" onClose={onClose}>
      <div className="mb-2 flex flex-wrap items-center gap-3 rounded-md border border-[#254960] bg-linear-to-r from-[#041e31] to-[#00060b] p-3 max-sm:p-2">
        <ItemIcon item={item} />
        <div className="min-w-0 flex-[1_1_18rem] wrap-anywhere">
          <h3 style={{ color }} className="mb-1 font-sans text-xl leading-tight font-bold">
            {item.name}
          </h3>
          <p className="text-[#58dafa]">
            {[
              qualityName(item.quality),
              categoryLabel(item),
              item.kind !== item.category && item.kind !== item.sub && item.kind,
              item.skillName !== item.sub && item.skillName,
            ]
              .filter((x) => x && x !== '—')
              .join(' · ')}
          </p>
          <p className="text-[#bbd9ec]">
            {[
              item.level != null && 'Level ' + item.level,
              item.grade != null && 'Grade ' + item.grade,
              item.itemLevel != null && item.itemLevel !== item.level && 'Item level ' + item.itemLevel,
              item.rating != null && 'Rating ' + item.rating,
              item.vendor != null && 'Vendor ' + fmt(item.vendor) + ' ¤',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p>
            {item.description}{' '}
            {item.detailUrl && (
              <a className="underline" href={item.detailUrl} target="_blank" rel="noreferrer">
                Jedipedia ↗
              </a>
            )}
          </p>
        </div>
        <Button
          className="ml-auto border-[#bc9149] bg-linear-to-b from-[#66451d] to-[#28190a] font-bold text-[#ffe0a2]"
          onClick={() => setAdding(true)}
        >
          + Add to income
        </Button>
      </div>
      {adding && (
        <IncomeDialog
          data={data}
          server={selected}
          action={{ type: 'add', item: item.name ?? '' }}
          close={() => setAdding(false)}
        />
      )}
      <div
        role="group"
        aria-label="Server"
        className="flex w-full flex-wrap gap-1.5 rounded border border-[#0d4f70] bg-[#000309] p-[3px]"
      >
        {['', ...listings.map((listing) => listing.name)].map((name, index) => (
          <button
            type="button"
            key={name}
            aria-pressed={selected === name}
            onClick={() => setSelected(name)}
            className="
                flex h-9 grow items-center justify-center rounded border border-[#0d4f70] px-3
                bg-[linear-gradient(#000a17,#000309)] whitespace-nowrap text-[#3ed3f4] uppercase
                hover:border-[#4dd9ff] hover:text-white aria-pressed:border-[#4dd9ff]
                aria-pressed:bg-[linear-gradient(#53cfe8,#1c90b5)] aria-pressed:text-black
                aria-pressed:shadow-[inset_0_1px_#ffffff8c,0_0_6px_#4dd9ff8c]
              "
          >
            {index ? <ServerLabel listing={listings[index - 1]} /> : 'All'}
          </button>
        ))}
      </div>
      <nav
        aria-label="Item sections"
        className="my-3 grid grid-cols-2 gap-1 border-b border-[#2184a4] sm:grid-cols-4"
      >
        {['Acquisition', 'Estimated profit', 'Price history', 'Listings by server'].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === view}
            onClick={() => setView(name)}
            className="cursor-pointer rounded-t border border-b-2 border-[#165170] bg-[#031829] px-2 py-2 text-sm font-bold tracking-wide text-[#9fd4f3] uppercase hover:text-white aria-pressed:border-b-[#ffbf42] aria-pressed:bg-linear-to-t aria-pressed:from-[#135675] aria-pressed:to-[#062238] aria-pressed:text-white"
          >
            {name}
          </button>
        ))}
      </nav>
      {(view === 'Acquisition' || view === 'Estimated profit') && (
        <Acquisition
          key={view}
          {...props}
          profit={view === 'Estimated profit'}
          book={data.books.find((b) => b.server.name === selected)}
        />
      )}
      {view === 'Price history' && (
        <section
          aria-label="Price history"
          className="flex flex-wrap items-center gap-2 rounded border border-[#1d5e80] bg-linear-to-b from-[#06253a] to-[#010b13] p-3"
        >
          <h4 className={heading + ' mr-auto'}>Price history</h4>
          {ranges.map((range) => (
            <Button
              key={range.days}
              aria-pressed={days === range.days}
              onClick={() => setDays(range.days)}
              className="h-7 px-2.5 aria-pressed:border-[#11a9c5] aria-pressed:bg-[#063e59] aria-pressed:text-white"
            >
              {range.label}
            </Button>
          ))}
          <Checkbox
            checked={logScale}
            onChange={setLogScale}
            label="Log scale"
            className="mx-2 has-[:checked]:text-[#c8ecff] [&_input:checked]:bg-[#e9bd54]"
          />
          <SalesPeriods listings={visible} item={item} />
          <div className="w-full border-t border-[#20506b] pt-3">
            <h5 className="font-sans text-[15px] font-bold text-[#f4fbff]">Median price per sale period</h5>
            <p className="mb-2 text-sm text-[#98c5dc]">
              Each point shows the median unit price for a sale period. Lines connect periods up to three days
              apart.
              {selected && ' The thin vertical lines show the lowest and highest prices for each period.'}
            </p>
            {visible.some((l) => l.sales.length) ? (
              <MarketCharts
                end={end}
                listings={visible}
                days={
                  days ||
                  Math.max(
                    1,
                    Math.ceil((end - Math.min(...visible.flatMap((l) => l.sales.map((x) => x.time)))) / day),
                  )
                }
                logScale={logScale}
              />
            ) : (
              <p>
                {failed ? 'History unavailable' : periods ? 'No sales in this period' : 'Loading history…'}
              </p>
            )}
          </div>
        </section>
      )}
      {view === 'Listings by server' && <ServerListings listings={listings} selected={selected} />}
    </Modal>
  )
}
