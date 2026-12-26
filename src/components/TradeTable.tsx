import { useState } from 'react'
import { Table, type TableColumn } from './Table/Table'
import { DetailedTooltip } from './DetailedTooltip'
import { MarketDialog } from './MarketDialog'

export type TradeItem = {
  name: string
  quality: 'premium' | 'prototype' | 'artifact' | 'legendary' | 'standard'
  category: string
  units: number
  lowest: number
  highest: number
  market: number
  vendor: number
  ratio: number
  sold7d: number
  median7d: number
  sold30d: number
  median30d: number
}

const qualityColors = {
  standard: '#ffffff',
  premium: '#00fe00',
  prototype: '#1d8cfe',
  artifact: '#bf00fd',
  legendary: '#ffdf5e',
}

const formatNumber = new Intl.NumberFormat('en-US')

function priceColumn(
  key: 'lowest' | 'highest' | 'market' | 'vendor' | 'median7d' | 'median30d',
  label: string,
  tooltip: string,
): TableColumn<TradeItem> {
  return {
    key, label, tooltip, numeric: true, width: '9.25rem',
    render: item => <>{formatNumber.format(item[key])}<span aria-hidden="true"> ¤</span></>,
  }
}

function itemColumn(open: (item: TradeItem) => void): TableColumn<TradeItem> {
  return {
    key: 'name',
    label: 'Item',
    width: 'min(22rem, 40vw)',
    render: item => (
      <DetailedTooltip
        className="max-w-[40vw] align-middle"
        header={<span style={{ color: qualityColors[item.quality] }}>{item.name}</span>}
        body={
          <>
            <span className="block">{item.category}</span>
            <span className="mt-[2.4px] block capitalize">{item.quality}</span>
            <span className="mt-2.5 block text-[#efbc55]">
              Units on offer: {formatNumber.format(item.units)}
            </span>
            <span className="block text-[#efbc55]">
              Lowest price: {formatNumber.format(item.lowest)} ¤
            </span>
          </>
        }
        footer={
          <>
            <span className="text-[10pt] text-[#a2c5d8]">Sell value</span>
            <span className="tabular-nums text-[#63f578]">{formatNumber.format(item.vendor)} ¤</span>
          </>
        }
      >
        <button type="button" onClick={() => open(item)} aria-haspopup="dialog"
          className="truncate hover:underline focus-visible:underline" style={{ color: qualityColors[item.quality] }}>
          {item.name}
        </button>
      </DetailedTooltip>
    ),
  }
}

const columns: TableColumn<TradeItem>[] = [
  { key: 'category', label: 'Category', width: '12.5rem' },
  {
    key: 'units', label: 'Units', numeric: true, width: '6rem',
    tooltip: 'Units on offer',
    render: item => formatNumber.format(item.units),
  },
  priceColumn('lowest', 'Lowest', 'The lowest unit price on the server where it is cheapest'),
  priceColumn('highest', 'Highest', 'The lowest unit price on the server where it is dearest'),
  priceColumn('market', 'Market', 'The median of the market prices the servers state'),
  priceColumn('vendor', 'Vendor', 'What a vendor pays for one unit'),
  {
    key: 'ratio', label: 'vs market', numeric: true, width: '6rem',
    tooltip: 'The lowest price above or below the market price',
    render: item => `${item.ratio}%`,
  },
  {
    key: 'sold7d', label: 'Sold 7d', numeric: true, width: '5.5rem',
    tooltip: 'Units sold in the 7 days before the reading',
    render: item => formatNumber.format(item.sold7d),
  },
  priceColumn('median7d', 'Median 7d', 'The median unit price of those sales'),
  {
    key: 'sold30d', label: 'Sold 30d', numeric: true, width: '5.75rem',
    tooltip: 'Units sold in the 30 days before the reading',
    render: item => formatNumber.format(item.sold30d),
  },
  priceColumn('median30d', 'Median 30d', 'The median unit price of those sales'),
]

export function TradeTable({ items }: { items: TradeItem[] }) {
  const [selected, setSelected] = useState<TradeItem | null>(null)
  return (
    <>
      <Table
        label="Galactic Trade Network"
        rows={items}
        columns={[itemColumn(setSelected), ...columns]}
        rowKey={item => item.name}
        initialSort={{ key: 'sold30d', direction: 'descending' }}
      />
      {selected && (
        <MarketDialog item={selected} color={qualityColors[selected.quality]} onClose={() => setSelected(null)} />
      )}
    </>
  )
}
