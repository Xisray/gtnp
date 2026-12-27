import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
} from 'react'
import { simpleTooltipClass } from '../tooltipStyle'
import { TableHeader } from './TableHeader'
import { TableRow } from './TableRow'
import { TableViewport } from '../ScrollArea'
import { useVirtualizer } from '@tanstack/react-virtual'

const touchRows = window.matchMedia('(max-width:40rem), (max-width:56.25rem) and (max-height:30rem)')
function subscribeSize(fn: () => void) {
  touchRows.addEventListener('change', fn)
  return () => touchRows.removeEventListener('change', fn)
}
function getRowHeight() {
  return touchRows.matches ? 44 : 30
}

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
  onRow: (row: Row) => void
  multi: boolean
  equalWeight: boolean
  sort: Sort<Row>[]
  setSort: (s: Sort<Row>[]) => void
}

export function Table<Row>({ label, columns, rows, rowKey, sort, setSort, multi, equalWeight, onRow }: TableProps<Row>) {
  'use no memo' // TanStack Virtual reads mutable scroll state on each render.
  const viewport = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLSpanElement>(null)
  // Cells with their own tooltip handle hover and focus themselves.
  useLayoutEffect(() => {
    const target = viewport.current!
    const panel = hint.current!
    let cell: HTMLTableCellElement | null = null
    function hide() {
      cell = null
      if (panel.matches(':popover-open')) panel.hidePopover()
    }
    function show(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
      const next = event.target.closest('td')
      if (!next || next.cellIndex === 0) {
        hide()
        return
      }
      if (next === cell) return
      if (next.scrollWidth <= next.clientWidth || next.querySelector('[role="tooltip"]')) {
        hide()
        return
      }
      cell = next
      panel.textContent = next.textContent
      panel.showPopover()
      const box = panel.getBoundingClientRect()
      const bounds = next.getBoundingClientRect()
      const gap = 6
      const centered = bounds.left + (bounds.width - box.width) / 2
      const x = Math.min(window.innerWidth - box.width - gap, Math.max(gap, centered))
      const above = bounds.top - box.height - gap
      const y = above >= gap ? above : bounds.bottom + gap
      panel.style.left = x + 'px'
      panel.style.top = y + 'px'
    }
    const controller = new AbortController()
    const { signal } = controller
    target.addEventListener('pointerover', show, { signal })
    target.addEventListener('pointerleave', hide, { signal })
    target.addEventListener('pointerdown', hide, { signal })
    target.addEventListener('scroll', hide, { signal })
    window.addEventListener('keydown', hide, { signal })
    return () => {
      hide()
      controller.abort()
    }
  }, [rows, columns])
  const rowHeight = useSyncExternalStore(subscribeSize, getRowHeight)
  const getItemKey = useCallback((index: number) => rowKey(rows[index]), [rows, rowKey])
  // oxlint-disable-next-line react/incompatible-library -- This component explicitly opts out of compiler memoization.
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => rowHeight,
    overscan: 10,
    getItemKey,
  })
  useLayoutEffect(() => {
    virtual.measure()
  }, [rowHeight, virtual])
  useLayoutEffect(() => {
    viewport.current?.scrollTo({ top: 0 })
  }, [rows])
  const visible = virtual.getVirtualItems()
  const before = visible[0]?.start ?? 0
  const after = virtual.getTotalSize() - (visible.at(-1)?.end ?? 0)
  function spacer(height: number) {
    return height > 0 ? (
      <tr aria-hidden="true">
        <td colSpan={columns.length} style={{ height }} className="p-0" />
      </tr>
    ) : null
  }
  function sortBy(column: TableColumn<Row>, shift: boolean) {
    const current = sort.find((s) => s.key === column.key)
    const direction: Sort<Row>['direction'] = current
      ? current.direction === 'ascending'
        ? 'descending'
        : 'ascending'
      : column.numeric
        ? 'descending'
        : 'ascending'
    const next = { key: column.key, direction }
    if (!shift && !multi) setSort([next])
    else setSort(current ? sort.map((s) => (s === current ? next : s)) : [...sort, next])
  }
  return (
    <TableViewport viewport={viewport} label={label}>
      <table
        aria-label={label}
        aria-rowcount={rows.length + 1}
        style={
          {
            '--row-height': rowHeight + 'px',
            minWidth: 'calc(' + columns.map((c) => c.width ?? '8rem').join(' + ') + ')',
          } as CSSProperties
        }
        className="w-full table-fixed border-separate border-spacing-0 text-sm leading-[1.35] text-[#b2eaff]"
      >
        <colgroup>
          {columns.map((c) => (
            <col key={String(c.key)} style={{ width: c.width }} />
          ))}
        </colgroup>
        <TableHeader columns={columns} sort={sort} equalWeight={equalWeight} onSort={sortBy} />
        <tbody>
          {spacer(before)}
          {visible.map(({ index, key }) => (
            <TableRow key={key} index={index} onRow={onRow} row={rows[index]} columns={columns} />
          ))}
          {spacer(after)}
        </tbody>
      </table>
      <span
        ref={hint}
        role="tooltip"
        popover="manual"
        className={'pointer-events-none fixed inset-auto m-0 rounded-lg border ' + simpleTooltipClass}
      />
    </TableViewport>
  )
}
