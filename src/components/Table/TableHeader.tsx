import type { Sort, TableColumn } from './Table'
import { Tooltip } from '../Tooltip'

type TableHeaderProps<Row> = {
  columns: TableColumn<Row>[]
  sort: Sort<Row>[]
  equalWeight: boolean
  onSort: (column: TableColumn<Row>, shift: boolean) => void
}

export function TableHeader<Row>({ columns, sort, equalWeight, onSort }: TableHeaderProps<Row>) {
  return (
    <thead className="sticky top-0 z-10">
      <tr>
        {columns.map((column) => {
          const rank = sort.findIndex((s) => s.key === column.key)
          const direction = sort[rank]?.direction
          const button = (
            <button
              type="button"
              onClick={(e) => onSort(column, e.shiftKey)}
              aria-description={direction && (equalWeight ? 'Equal weight, ' : 'Sort priority ' + (rank + 1) + ', ') + direction}
              className={`
                flex h-9 w-full items-center gap-1 px-2 text-xs leading-[1.1] font-semibold
                tracking-[0.03em] whitespace-nowrap uppercase hover:text-[#f4fbff]
                focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d100]
                [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
                ${column.numeric ? 'justify-end text-right' : 'justify-start text-left'}
                ${direction ? 'text-[#f5c542]' : 'text-[#aef1fc]'}
              `}
            >
              {column.label}
              {direction && (
                <span
                  aria-hidden="true"
                  className={column.numeric ? 'order-first text-[0.625rem]' : 'text-[0.625rem]'}
                >
                  {!equalWeight && sort.length > 1 && rank + 1}
                  {direction === 'ascending' ? '▲' : '▼'}
                </span>
              )}
            </button>
          )
          return (
            <th
              key={String(column.key)}
              scope="col"
              aria-sort={rank === 0 && (!equalWeight || sort.length === 1) ? direction : undefined}
              className={`
                ${column.numeric ? 'text-right' : 'text-left'} border-b border-[#164d6e] bg-[linear-gradient(#04202f,#00121d)] p-0
                first:sticky first:left-0 first:z-10
              `}
            >
              {column.tooltip ? (
                <Tooltip text={column.tooltip} className="flex w-full">
                  {button}
                </Tooltip>
              ) : (
                button
              )}
            </th>
          )
        })}
      </tr>
    </thead>
  )
}
