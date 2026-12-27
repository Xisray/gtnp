import { labels } from '../columns'
import type { Order } from '../marketView'
import { Tooltip } from './Tooltip'

type Props = {
  order: Order[]
  setOrder: (next: Order[]) => void
  equalWeight: boolean
  setEqualWeight: (equal: boolean) => void
  multi: boolean
}

const modes = [
  { label: 'Priority', icon: 'M2 3h12M2 8h8M2 13h4', hint: 'Each column breaks ties in the columns before it.' },
  { label: 'Equal weight', icon: 'M2 5h12M2 11h12', hint: 'Items with the best average rank appear first.' },
]

export function SortBar({ order, setOrder, equalWeight, setEqualWeight, multi }: Props) {
  return (
    <section
      aria-label="Sorting"
      className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-[3px] border border-[#164d6e]
        bg-linear-to-b from-[#04202f] to-[#00121d] p-1.5 text-xs whitespace-nowrap
        [&_button]:cursor-pointer [&_button:focus-visible]:outline-2 [&_button:focus-visible]:-outline-offset-2
        [&_button:focus-visible]:outline-[#f5d100]"
    >
      <div role="group" aria-label="Multi-sort mode" className="flex rounded-[3px] bg-[#000d18] p-0.5 max-sm:w-full">
        {modes.map(({ label, icon, hint }, index) => {
          const equal = index === 1
          return (
            <Tooltip key={label} text={hint} className="max-sm:flex-1">
              <button
                aria-pressed={equalWeight === equal}
                onClick={() => equalWeight !== equal && setEqualWeight(equal)}
                className="flex h-7 w-full items-center justify-center gap-2 rounded-[2px] border border-transparent
                  px-3 font-semibold text-[#7cc8e8] hover:text-white aria-pressed:border-[#3999bd]
                  aria-pressed:bg-[#114462] aria-pressed:text-[#c2f6ff] aria-pressed:shadow-[inset_0_0_8px_#42c9f833] max-sm:h-10"
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2">
                  <path d={icon} />
                </svg>
                {label}
              </button>
            </Tooltip>
          )
        })}
      </div>
      <ol
        aria-label="Sort columns"
        className="flex min-w-0 flex-wrap items-center gap-1.5 sm:border-l sm:border-[#164d6e] sm:pl-2
          max-sm:w-full max-sm:flex-nowrap max-sm:overflow-x-auto"
      >
        {order.map((column, i) => {
          const label = labels[column.key]
          const ascending = column.direction === 'ascending'
          const reverse = ascending ? 'descending' : 'ascending'
          return (
            <li
              key={column.key}
              className="flex shrink-0 items-center divide-x divide-[#164d6e] rounded-[3px] border border-[#246181]
                bg-[#082539] text-[#c8ecff] [&_button]:flex [&_button]:h-7 [&_button]:items-center
                [&_button]:justify-center [&_button:hover]:bg-[#78c8f024] max-sm:[&_button]:h-10"
            >
              <Tooltip text={'Sort ' + label + ' ' + reverse}>
                <button
                  aria-label={label + ', ' + column.direction + '. Sort ' + reverse}
                  onClick={() => setOrder(order.with(i, { ...column, direction: reverse }))}
                  className="gap-1.5 px-2 font-semibold hover:text-white"
                >
                  {!equalWeight && (
                    <span className="min-w-4 rounded-[2px] bg-[#164863] px-1 text-[11px] text-[#aef1fc]">{i + 1}</span>
                  )}
                  {label}
                  <span aria-hidden="true" className="text-[10px] text-[#f5c542]">{ascending ? '▲' : '▼'}</span>
                </button>
              </Tooltip>
              {!equalWeight && i > 0 && (
                <Tooltip text="Move up one priority">
                  <button
                    className="w-7 text-[#7cc8e8] hover:text-white max-sm:w-9"
                    aria-label={'Move ' + label + ' earlier'}
                    onClick={() => setOrder(order.with(i - 1, column).with(i, order[i - 1]))}
                  >
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M10 3 5 8l5 5" />
                    </svg>
                  </button>
                </Tooltip>
              )}
              <Tooltip text={order.length === 1 ? 'Reset to default sorting' : 'Remove ' + label}>
                <button
                  className="w-7 text-[#7cc8e8] hover:text-[#ff9285] max-sm:w-9"
                  aria-label={order.length === 1 ? 'Reset to default sorting' : 'Remove ' + label + ' sort'}
                  onClick={() => setOrder(order.filter((v) => v !== column))}
                >
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5">
                    <path d="m3 3 10 10M13 3 3 13" />
                  </svg>
                </button>
              </Tooltip>
            </li>
          )
        })}
      </ol>
      <span className="ml-auto pr-1 text-[#7cc8e8] max-sm:hidden">
        {multi ? 'Click' : 'Shift-click'} a header to add a column
      </span>
    </section>
  )
}
