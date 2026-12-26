import type { Sort, TableColumn } from './Table'
import { Tooltip } from '../Tooltip'

type TableHeaderProps<Row> = {
  columns: TableColumn<Row>[]
  sort?: Sort<Row>
  onSort: (column: TableColumn<Row>) => void
}

export function TableHeader<Row>({ columns, sort, onSort }: TableHeaderProps<Row>) {
  return (
    <thead>
      <tr>
        {columns.map(column => {
          const direction = sort?.key === column.key ? sort.direction : undefined
          const button = (
            <button
              type="button"
              onClick={() => onSort(column)}
              className={`
                flex h-9 w-full items-center gap-1 px-2 text-xs leading-[1.1] font-semibold
                tracking-[0.03em] whitespace-nowrap uppercase hover:text-[#f4fbff]
                focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d100]
                [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
                ${column.numeric ? 'justify-end' : ''}
                ${direction ? 'text-[#f5c542]' : 'text-[#aef1fc]'}
              `}
            >
              {column.label}
              {direction && (
                <span aria-hidden="true" className="text-[0.625rem]">
                  {direction === 'ascending' ? '▲' : '▼'}
                </span>
              )}
            </button>
          )
          return (
            <th
              key={String(column.key)}
              scope="col"
              aria-sort={direction}
              style={{ minWidth: column.width }}
              className="
                border-b border-[#164d6e] bg-[linear-gradient(#04202f,#00121d)] p-0
                first:sticky first:left-0 first:z-10
              "
            >
              {column.tooltip ? <Tooltip text={column.tooltip} className="flex">{button}</Tooltip> : button}
            </th>
          )
        })}
      </tr>
    </thead>
  )
}
