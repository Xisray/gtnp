import { Tooltip } from './Tooltip'
import { formatDuration } from '../duration'
import { Table, type Sort, type TableColumn } from './Table/Table'
import { DetailedTooltip } from './DetailedTooltip'
import { type Key, type TradeItem, color, labels, fmt, materialLabel } from '../columns'
const help: Record<Key, string> = {
  name: 'Item name and quality color. Click anywhere on the row for details.',
  category: 'GTN category and subcategory for this item.',
  units: 'Total quantity currently listed across all offers in the selected market.',
  lowest: 'The cheapest current listing per unit in the selected market.',
  highest: 'The highest of all server minimum prices, even when viewing one server.',
  changedAt: 'When the listing data last changed on this server, in UTC.',
  market:
    'GTN reference price per unit. All servers shows the median of server prices. The Price filter uses this value.',
  vendor: 'Credits an NPC vendor pays you for one unit.',
  ratio: 'How far Lowest is above or below Market, as a percentage of Market.',
  sold7d: 'Total units sold in the seven days before the snapshot.',
  sold30d: 'Total units sold in the thirty days before the snapshot.',
  median7d:
    'Median sale price per unit over seven days. The combined view weights server medians by sales volume.',
  median30d:
    'Median sale price per unit over thirty days. The combined view weights server medians by sales volume.',
  buyUnit: 'Profit per unit at Market after buying all required ingredients at Lowest, after GTN tax.',
  buyBatch: 'Profit after GTN tax for the planned batch with ingredients purchased at Lowest.',
  buyHour:
    'Profit per hour of final crafting, buying ingredients at Lowest and selling at Market after GTN tax.',
  ownUnit:
    'Profit per unit at Market after GTN tax, using the selected self-supply route and normal mission rewards.',
  ownBatch: 'Profit after GTN tax for the planned batch using the selected self-supply route.',
  ownHour:
    'Profit per hour at Market after GTN tax, including all self-supply steps for your crew.',
  buyMaxUnit: 'Maximum profit per unit when buying inputs at Lowest, limited by available supply.',
  buyMaxHour: 'Maximum hourly profit with purchased inputs, limited by supply and crew size.',
  ownMaxUnit: 'Maximum profit per unit using the selected self-supply route.',
  ownMaxHour: 'Maximum hourly profit for your crew using self supply. ≈ marks an estimate.',
  soloSeconds: 'All crafts and missions in sequence for one companion. Filters use seconds.',
  crewSeconds: 'Total time with your crew. Blank crew size means unlimited. ≈ marks a feasible schedule that may take longer than optimal. Filters use seconds.',
  profession: 'Crew skills that produce, gather or use this item, including its GTN skill category.',
  level: 'The level shown for this item in the GTN catalog.',
  grade: 'Material grade used to match gathering and mission rewards.',
  rating: 'Equipment rating from the crafting catalog, when available.',
  quality: 'Numeric item quality from the GTN catalog. For example, 3 is Premium and 4 is Prototype.',
  lastSold: 'Most recent recorded sale on this server, in UTC.',
  lastMedian: 'Median price per unit during the most recent sale period on this server.',
}
function itemKey(row: TradeItem) {
  return row.itemId
}
function columnWidth(key: Key) {
  if (key === 'name') return 'min(24rem, 42vw)'
  if (key === 'category') return 'min(20rem, 55vw)'
  if (key.includes('Max')) return '11rem'
  if (key === 'highest') return '9.5rem'
  if (key === 'profession') return '16rem'
  if (key === 'changedAt' || key === 'lastSold') return '11rem'
  if (key === 'units' || key === 'sold7d' || key === 'sold30d' || key === 'ratio') return '7.5rem'
  return '8.5rem'
}
export function TradeTable({
  rows,
  fields,
  sort,
  setSort,
  open,
  multi,
  equalWeight,
  single,
}: {
  rows: TradeItem[]
  fields: Key[]
  multi: boolean
  equalWeight: boolean
  single: boolean
  sort: Sort<TradeItem>[]
  setSort: (s: Sort<TradeItem>[]) => void
  open: (id: string) => void
}) {
  const columns: TableColumn<TradeItem>[] = fields.map((key) => ({
    key,
    label: key === 'highest' && single ? 'Highest (all)' : labels[key],
    width: columnWidth(key),
    numeric: key !== 'category' && key !== 'name' && key !== 'profession',
    tooltip: help[key],
    render: (r) => {
      if (key === 'name') {
        const style = { color: color(r.product.quality) }
        return (
          <DetailedTooltip
            className="w-full max-w-full align-middle"
            header={
              <>
                {r.product.iconUrl && (
                  <img
                    className="size-12 shrink-0 rounded border"
                    style={{ borderColor: style.color }}
                    src={r.product.iconUrl}
                    alt=""
                    onError={(e) => (e.currentTarget.hidden = true)}
                  />
                )}
                <span className="min-w-0 wrap-anywhere" style={style}>
                  {r.name}
                </span>
              </>
            }
            body={
              <>
                {(r.product.kind || r.product.grade != null) && (
                  <span className="block text-[#58dafa]">{materialLabel(r.product)}</span>
                )}
                {r.product.skillName && <span className="block">Crew skill · {r.product.skillName}</span>}
                {r.assumedYield && (
                  <span className="block text-amber-200">Estimated yield · Open item to review assumptions and add observations</span>
                )}
                {r.category}
                <br />
                {fmt(r.units ?? 0)} listed
                {!!r.lowest && <> · Lowest {fmt(r.lowest)} ¤</>}
                {!!r.market && <> · Market {fmt(r.market)} ¤</>}
              </>
            }
            footer={<>Vendor {fmt(r.vendor)} ¤</>}
          >
            <button
              style={style}
              className="flex min-w-0 items-center gap-2 hover:underline"
              aria-haspopup="dialog"
            >
              <span
                aria-hidden="true"
                className="size-6 shrink-0 overflow-hidden rounded-sm border bg-[#061624] max-sm:size-8"
                style={{ borderColor: style.color + '80' }}
              >
                {r.product.iconUrl && (
                  <img
                    key={r.product.iconUrl}
                    src={r.product.iconUrl}
                    alt=""
                    width="24"
                    height="24"
                    decoding="async"
                    className="size-full object-cover"
                    onError={(e) => (e.currentTarget.hidden = true)}
                  />
                )}
              </span>
              <span className="truncate">{r.name}</span>
              {r.assumedYield && <span className="text-amber-200" aria-label="Assumed yield">*</span>}
            </button>
          </DetailedTooltip>
        )
      }
      if (key === 'category' || key === 'profession') return r[key] ?? '—'
      const v = r[key]
      if (v == null) return '—'
      if (['level', 'grade', 'rating', 'quality'].includes(key)) return fmt(v)
      if (key === 'changedAt' || key === 'lastSold')
        return new Date(v).toISOString().slice(0, 16).replace('T', ' ')
      if (key === 'soloSeconds' || key === 'crewSeconds')
        return (key === 'crewSeconds' && r.approximate ? '≈ ' : '') + formatDuration(v * 1000)
      if (key === 'buyMaxUnit' || key === 'buyMaxHour' || key === 'ownMaxUnit' || key === 'ownMaxHour') {
        const best = key.startsWith('buy') ? r.buyPotential : r.ownPotential
        const hourly = key.endsWith('Hour')
        const point = hourly ? best?.hour : best?.unit
        if (!point) return '—'
        const approximate = hourly && (best?.sampled || best?.approximate)
        const hint = point === 'unbounded'
          ? 'No finite maximum with unlimited companions'
          : (approximate ? 'Best quantity found' : 'Quantity needed') + ' ×' + fmt(point.quantity)
        return (
          <Tooltip className="w-full justify-end" text={hint + (best?.assumed ? ' · Includes assumed yields' : '')}>
            <span tabIndex={0} className={v < 0 ? 'text-red-300' : 'text-emerald-300'}>
              {approximate ? '≈ ' : ''}{fmt(v)} ¤
            </span>
          </Tooltip>
        )
      }
      if (key === 'ratio') return Math.round(v) + '%'
      return (
        <span className={/^(buy|own)/.test(key) ? (v < 0 ? 'text-red-300' : 'text-emerald-300') : ''}>
          {fmt(v)}
          {!/^units|^sold/.test(key) && ' ¤'}
        </span>
      )
    },
  }))
  return (
    <Table
      label="Galactic Trade Network"
      columns={columns}
      rows={rows}
      rowKey={itemKey}
      onRow={(row) => open(row.itemId)}
      multi={multi}
      equalWeight={equalWeight}
      sort={sort}
      setSort={setSort}
    />
  )
}
