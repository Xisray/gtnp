import { useState, type ReactNode } from 'react'
import { TableHeader } from './TableHeader'
import { TableRow } from './TableRow'
import { ScrollArea } from '../ScrollArea'

export type TableColumn<Row> = {
  key: keyof Row
  label: string
  tooltip?: string
  width?: string
  numeric?: boolean
  render?: (row: Row) => ReactNode
}

export type Sort<Row> = {
  key: keyof Row
  direction: 'ascending' | 'descending'
}

type TableProps<Row> = {
  label: string
  columns: TableColumn<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string | number
  initialSort?: Sort<Row>
}

export function Table<Row>({ label, columns, rows, rowKey, initialSort }: TableProps<Row>) {
  const [sort, setSort] = useState(initialSort)

  function sortBy(column: TableColumn<Row>) {
    const direction = sort?.key === column.key
      ? sort.direction === 'ascending' ? 'descending' : 'ascending'
      : column.numeric ? 'descending' : 'ascending'
    setSort({ key: column.key, direction })
  }

  const sortedRows = sort ? rows.toSorted((a, b) => {
    const left = a[sort.key]
    const right = b[sort.key]
    const result = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left).localeCompare(String(right))
    return sort.direction === 'ascending' ? result : -result
  }) : rows

  return (
    <ScrollArea axis="horizontal" className="w-full rounded-[3px] border border-[#164d6e] bg-[#000305]">
      <table aria-label={label} className="w-full border-separate border-spacing-0 text-sm leading-[1.35] text-[#b2eaff]">
        <TableHeader columns={columns} sort={sort} onSort={sortBy} />
        <tbody>
          {sortedRows.map(row => (
            <TableRow key={rowKey(row)} row={row} columns={columns} />
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}
