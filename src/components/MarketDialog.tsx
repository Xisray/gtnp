import { useState } from 'react'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { ScrollArea } from './ScrollArea'
import { Modal } from './Modal'
import { MarketCharts } from './MarketCharts'
import { day, end, formatDate, formatPeriod, mockListings, type Listing } from './marketHistory'
import type { TradeItem } from './TradeTable'

const ranges = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
  { label: 'All', days: 541 },
]
const number = new Intl.NumberFormat('en-US')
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

function SalesPeriods({ listings, item }: { listings: Listing[]; item: TradeItem }) {
  const [expanded, setExpanded] = useState(false)
  const rows = listings.flatMap(listing => listing.sales.map(sale => ({ listing, sale })))
    .sort((a, b) => b.sale.time - a.sale.time)

  function download() {
    const csv = [
      'Period (UTC),Server,Median,Lowest,Highest,Sold',
      ...rows.map(({ listing, sale }) => [
        new Date(sale.time).toISOString(), listing.name, sale.median, sale.low, sale.high, sale.sold,
      ].join(',')),
    ].join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `${item.name}-sales.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return (
    <>
      <Button onClick={download}>Download CSV</Button>
      <details className="order-last w-full" onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary className="cursor-pointer text-[#94ddff] hover:text-white">Every sale period ({rows.length})</summary>
        {expanded && (
          <ScrollArea axis="horizontal" className="mt-1 border border-[#164d6e] bg-[#000305]">
            <table className={tableStyle}>
              <thead>
                <tr>{['Period', 'Server', 'Median', 'Lowest', 'Highest', 'Sold'].map(label => <th key={label}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map(({ listing, sale }) => (
                  <tr key={listing.name + sale.time}>
                    <td>{formatPeriod.format(sale.time)}</td>
                    <td><ServerLabel listing={listing} /></td>
                    <td>{number.format(sale.median)} ¤</td>
                    <td>{number.format(sale.low)} ¤</td>
                    <td>{number.format(sale.high)} ¤</td>
                    <td>{number.format(sale.sold)}</td>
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
      <ScrollArea axis="horizontal" className="rounded-xs border border-[#164d6e] bg-[#000305]">
        <table className={tableStyle}>
          <thead>
            <tr>
              {['Server', 'Units', 'Price', 'Market', 'Sold 7d', 'Median 7d', 'Sold 30d', 'Median 30d', 'Last sold']
                .map(label => <th key={label}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {listings.map(listing => (
              <tr key={listing.name} className={selected === listing.name ? 'bg-[#03253b] shadow-[inset_3px_0_#3ed3f4]' : ''}>
                <td className="text-[#f4fbff]"><ServerLabel listing={listing} /></td>
                <td>{number.format(listing.units)}</td>
                <td>{number.format(listing.lowest)} ¤</td>
                <td>{number.format(listing.market)} ¤</td>
                <td>{number.format(listing.sold7d)}</td>
                <td>{number.format(listing.median7d)} ¤</td>
                <td>{number.format(listing.sold30d)}</td>
                <td>{number.format(listing.median30d)} ¤</td>
                <td>{formatDate.format(listing.lastSold)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
      <p className="mt-0.5 text-[13px] text-[#0098e5]">Prices are credits per unit.</p>
    </section>
  )
}

type MarketDialogProps = {
  item: TradeItem
  color: string
  onClose: () => void
}

export function MarketDialog({ item, color, onClose }: MarketDialogProps) {
  const [listings] = useState(() => mockListings(item))
  const [selected, setSelected] = useState('Satele Shan')
  const [days, setDays] = useState(30)
  const [logScale, setLogScale] = useState(true)
  const visible = listings
    .filter(listing => !selected || listing.name === selected)
    .map(listing => ({ ...listing, sales: listing.sales.filter(sale => sale.time >= end - days * day) }))

  return (
    <Modal title="Galactic Trade Network" onClose={onClose}>
      <div className="mb-3.5 flex items-center gap-3.5">
        <div aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-xs border-2 bg-[#000a14]" style={{ color }}>
          <svg viewBox="0 0 52 52" className="size-full">
            <path fill="#244360" d="M4 28 12 9 31 3 48 18 42 39 20 48 6 42Z" />
            <path fill="#60c5da" d="M12 9 31 3 29 18 18 29 4 28Z" />
            <path fill="#7f5882" d="M31 3 48 18 29 18 18 29Z" />
            <path fill="#d9e7fa" d="M7 39 24 11 41 13 29 21 38 25 15 44Z" />
            <path fill="#5c345a" d="M11 38 25 14 33 14 23 23 31 26 15 40Z" />
            <path fill="none" stroke="#fc91bf" strokeWidth="1.5" d="M3 32Q28 2 44 14T12 44Q0 42 16 25" />
            <path fill="#fff" d="M35 6l1 7 6 1-6 1-1 7-1-7-6-1 6-1Z" />
          </svg>
        </div>
        <div className="bg-black px-2.5 py-1">
          <h3 style={{ color }} className="mb-1 font-sans text-xl leading-[1.2] font-bold underline underline-offset-4">
            {item.name}
          </h3>
          <p className="text-[#3ed3f4]">
            <span className="capitalize">{item.quality}</span>
            {item.name === 'Premium Data Spike' ? ' · Level 102 · Crafting Material › Slicing' : ` · ${item.category}`}
            {' · Vendor price '}{number.format(item.vendor)} ¤
          </p>
        </div>
      </div>
      <section aria-label="Price history" className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h4 className={`${heading} w-full`}>Price history</h4>
        <div role="group" aria-label="Server" className="flex w-full flex-wrap gap-1.5 rounded border border-[#0d4f70] bg-[#000309] p-[3px]">
          {['', ...listings.map(listing => listing.name)].map((name, index) => (
            <button
              type="button" key={name} aria-pressed={selected === name} onClick={() => setSelected(name)}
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
        {ranges.map(range => (
          <Button key={range.days} aria-pressed={days === range.days} onClick={() => setDays(range.days)}
            className="h-7 px-2.5 aria-pressed:border-[#11a9c5] aria-pressed:bg-[#063e59] aria-pressed:text-white">
            {range.label}
          </Button>
        ))}
        <Checkbox checked={logScale} onChange={setLogScale} label="Log scale"
          className="mx-2 has-[:checked]:text-[#c8ecff] [&_input:checked]:bg-[#e9bd54]" />
        <SalesPeriods listings={visible} item={item} />
        <div className="w-full">
          <h5 className="font-sans text-[15px] font-bold text-[#f4fbff]">Median price per sale period</h5>
          <p className="mb-1 text-[#0098e5]">
            Each point shows the median unit price for a sale period. Lines connect periods up to three days apart.
            {selected && ' The thin vertical lines show the lowest and highest prices for each period.'}
          </p>
          <MarketCharts listings={visible} days={days} logScale={logScale} />
        </div>
      </section>
      <ServerListings listings={listings} selected={selected} />
    </Modal>
  )
}
