import { fmt } from '../columns'
import { useId, useRef } from 'react'
import { ChartPlot, left, right } from './ChartPlot'
import { day, formatDate, formatPeriod, type Listing, type Sale } from './marketHistory'

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact' })
const grid = '#16435d'

type ServerSale = Sale & { name: string; color: string }

function PriceTooltip({ sales }: { sales: ServerSale[] }) {
  return (
    <>
      <div className="text-xs text-[#a2c5d8]">{formatPeriod.format(sales[0].time)}</div>
      {sales.map((sale) => (
        <div key={sale.name} className="grid grid-cols-[14px_auto_1fr] items-center gap-x-2">
          <span className="h-0.5 rounded-xs" style={{ backgroundColor: sale.color }} />
          <strong className="text-[#f4fbff]">{fmt(sale.median)}</strong>
          <span>{sale.name}</span>
          <small className="col-start-2 col-end-4 text-xs text-[#a2c5d8]">
            {fmt(sale.low)} – {fmt(sale.high)} · {fmt(sale.sold)} sold
          </small>
        </div>
      ))}
    </>
  )
}

type MarketChartsProps = {
  listings: Listing[]
  end: number
  days: number
  logScale: boolean
}

export function MarketCharts({ listings, end, days, logScale }: MarketChartsProps) {
  const gradient = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const start = Math.floor(end / day) * day - days * day
  const sales = listings
    .flatMap(({ name, color, sales }) => sales.map((sale) => ({ ...sale, name, color })))
    .sort((a, b) => a.time - b.time)
  const x = (time: number) => left + ((time - start) / (end - start)) * (right - left)
  const scale = (value: number) => (logScale ? Math.log(Math.max(1, value)) : value)
  const minimum = logScale ? Math.min(...sales.map((sale) => sale.low)) : 0
  const maximum = Math.max(...sales.map((sale) => sale.high))
  const lower = logScale ? Math.max(1, minimum * 0.75) : 0
  const upper = Math.max(lower + 1, maximum * 1.25)
  const y = (price: number) => 232 - (222 * (scale(price) - scale(lower))) / (scale(upper) - scale(lower))
  const ticks = logScale
    ? Array.from({ length: 10 }, (_, index) => [1, 2, 5].map((n) => n * 10 ** index))
        .flat()
        .filter((n) => n >= lower && n <= upper)
    : Array.from({ length: 6 }, (_, index) => Math.round((upper * index) / 5))
  const interval = days <= 30 ? 7 : days <= 90 ? 21 : 90
  const dates = Array.from(
    { length: Math.floor(days / interval) },
    (_, index) => start + (index + 1) * interval * day,
  )
  const totals = new Map<number, number>()
  const periods = new Map<number, ServerSale[]>()
  for (const sale of sales) {
    const period = periods.get(sale.time)
    if (period) period.push(sale)
    else periods.set(sale.time, [sale])
    const date = Math.floor(sale.time / day) * day
    totals.set(date, (totals.get(date) ?? 0) + sale.sold)
  }
  const peak = Math.max(1, ...totals.values())
  const step = 10 ** Math.floor(Math.log10(peak)) / 2
  const ceiling = Math.ceil(peak / step) * step
  const barWidth = ((right - left) / days) * 0.7
  const pricePoints = Array.from(periods, ([time, period]) => ({
    x: x(time),
    marker: (
      <>
        <path d={`M${x(time)} 10V232`} stroke="#7cc8e8" />
        {period.map((sale) => (
          <circle
            key={sale.name}
            cx={x(time)}
            cy={y(sale.median)}
            r="4.5"
            fill={sale.color}
            stroke="#000305"
            strokeWidth="2"
          />
        ))}
      </>
    ),
    tooltip: <PriceTooltip sales={period} />,
  }))
  const bars = Array.from(totals, ([date, units]) => {
    const height = (79 * units) / ceiling
    const offset = Math.max(left, x(date + day / 2) - barWidth / 2)
    const shape = { x: offset, y: 88 - height, width: barWidth, height, rx: Math.min(3, barWidth / 2) }
    return {
      date,
      shape,
      x: offset + barWidth / 2,
      marker: <rect {...shape} fill="#9fd0ec" />,
      tooltip: (
        <>
          {formatDate.format(date)}: {fmt(units)} sold
        </>
      ),
    }
  })

  return (
    <div ref={viewport} className="overflow-x-auto">
      <div className="min-w-[590px]">
        <ChartPlot
          label="Median price per sale period"
          height={260}
          top={10}
          bottom={232}
          points={pricePoints}
          viewport={viewport}
        >
          <defs>
            <linearGradient id={gradient} x2="0" y2="1">
              <stop stopColor={listings[0]?.color} stopOpacity=".32" />
              <stop offset="1" stopColor={listings[0]?.color} stopOpacity=".01" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <path d={`M${left} ${y(tick)}H${right}`} stroke={grid} strokeDasharray="3 4" />
              <text x="52" y={y(tick)} textAnchor="end" dominantBaseline="middle">
                {fmt(tick)}
              </text>
            </g>
          ))}
          {dates.map((date) => (
            <g key={date}>
              <path d={`M${x(date)} 10V232`} stroke={grid} strokeDasharray="3 4" />
              <text x={x(date)} y="251" textAnchor="middle">
                {shortDate.format(date)}
              </text>
            </g>
          ))}
          {listings.map(({ name, color, sales }) => (
            <g key={name} stroke={color} fill="none">
              {listings.length === 1 && (
                <path
                  stroke="none"
                  fill={`url(#${gradient})`}
                  d={sales
                    .map((sale, i) => {
                      const first = !i || sale.time - sales[i - 1].time > 3 * day
                      const last = !sales[i + 1] || sales[i + 1].time - sale.time > 3 * day
                      const px = x(sale.time)
                      return (
                        (first ? `M${px} 232` : '') + `L${px} ${y(sale.median)}` + (last ? `L${px} 232Z` : '')
                      )
                    })
                    .join(' ')}
                />
              )}
              {listings.length === 1 &&
                sales.map((sale) => (
                  <path key={sale.time} opacity=".45" d={`M${x(sale.time)} ${y(sale.low)}V${y(sale.high)}`} />
                ))}
              <path
                strokeWidth="1.8"
                strokeLinejoin="round"
                d={sales
                  .map(
                    (sale, i) =>
                      (!i || sale.time - sales[i - 1].time > 3 * day ? 'M' : 'L') +
                      x(sale.time) +
                      ' ' +
                      y(sale.median),
                  )
                  .join(' ')}
              />
              {sales.map((sale) => (
                <circle key={'dot' + sale.time} cx={x(sale.time)} cy={y(sale.median)} r="1.6" fill={color} />
              ))}
            </g>
          ))}
        </ChartPlot>
        <h5 className="mt-2 mb-1 font-sans text-[15px] font-bold text-[#f4fbff]">Units sold per day</h5>
        <ChartPlot
          label="Units sold per day"
          height={110}
          top={8}
          bottom={88}
          points={bars}
          viewport={viewport}
        >
          <defs>
            <linearGradient id={gradient + '-volume'} x2="0" y2="1">
              <stop stopColor="#85f1ff" />
              <stop offset="1" stopColor="#0d6087" />
            </linearGradient>
          </defs>
          <path d={`M${left} 9H${right}M${left} 88H${right}`} stroke={grid} strokeDasharray="3 4" />
          <text x="52" y="12" textAnchor="end">
            {compact.format(ceiling).replaceAll(',', ' ')}
          </text>
          <text x="52" y="91" textAnchor="end">
            0
          </text>
          {bars.map(({ date, shape }) => (
            <rect key={date} {...shape} fill={`url(#${gradient}-volume)`} />
          ))}
        </ChartPlot>
      </div>
    </div>
  )
}
