import type { TableColumn } from './Table'

type TableRowProps<Row> = {
  onRow: (row: Row) => void
  index: number
  row: Row
  columns: TableColumn<Row>[]
}

export function TableRow<Row>({ row, columns, index, onRow }: TableRowProps<Row>) {
  return (
    <tr
      onClick={(e) => {
        e.currentTarget.querySelector('button')?.focus({ preventScroll: true })
        onRow(row)
      }}
      aria-rowindex={index + 2}
      className="group cursor-pointer hover:bg-[#3ed3f412]"
    >
      {columns.map((column) => (
        <td
          key={String(column.key)}
          className={`
            h-[var(--row-height)] border-b border-[#0c2f45] px-2 py-0 whitespace-nowrap
            first:sticky first:left-0 first:bg-[#000305] first:group-hover:bg-[#041215]
            overflow-hidden text-ellipsis cursor-pointer
            ${column.numeric ? 'text-right tabular-nums' : 'text-left'}
          `}
        >
          {column.render ? column.render(row) : String(row[column.key])}
        </td>
      ))}
    </tr>
  )
}
