import { Table, type TableColumn } from './Table/Table'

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

const columns: TableColumn<TradeItem>[] = [
  {
    key: 'name',
    label: 'Item',
    width: 'min(22rem, 40vw)',
    render: item => (
      <span
        title={item.name}
        className="block max-w-[40vw] truncate"
        style={{ color: qualityColors[item.quality] }}
      >
        {item.name}
      </span>
    ),
  },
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
  return (
    <Table
      label="Galactic Trade Network"
      rows={items}
      columns={columns}
      rowKey={item => item.name}
      initialSort={{ key: 'sold30d', direction: 'descending' }}
    />
  )
}
