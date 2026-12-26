import type { TableColumn } from './Table'

type TableRowProps<Row> = {
  row: Row
  columns: TableColumn<Row>[]
}

export function TableRow<Row>({ row, columns }: TableRowProps<Row>) {
  return (
    <tr className="group hover:bg-[#3ed3f412]">
      {columns.map(column => (
        <td
          key={String(column.key)}
          className={`
            h-[30px] border-b border-[#0c2f45] px-2 py-0 whitespace-nowrap
            first:sticky first:left-0 first:bg-[#000305] first:group-hover:bg-[#041215]
            group-last:border-b-0
            [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
            ${column.numeric ? 'text-right tabular-nums' : 'text-left'}
          `}
        >
          {column.render ? column.render(row) : String(row[column.key])}
        </td>
      ))}
    </tr>
  )
}
