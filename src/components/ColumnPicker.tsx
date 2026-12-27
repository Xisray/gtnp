import { useState } from 'react'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { ScrollArea } from './ScrollArea'
import { keys, labels, moveColumn, type Key } from '../columns'

type Props = {
  single: boolean
  order: Key[]
  onReorder: (order: Key[]) => void
  hidden: Key[]
  onChange: (hidden: Key[]) => void
}

export function ColumnPicker({ single, order, onReorder, hidden, onChange }: Props) {
  const [dragged, setDragged] = useState<Key | null>(null)
  const [target, setTarget] = useState<Key | null>(null)
  const available = keys(single, order)
  const defaults = keys(true)
  const isDefault = order.every((key, i) => key === defaults[i])
  const count = available.filter((key) => hidden.includes(key)).length
  return (
    <>
      <Button popoverTarget="market-columns" style={{ anchorName: '--market-columns' }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none">
          <rect x="1" y="2" width="14" height="12" rx="1" />
          <path d="M6 2v12M10 2v12" />
        </svg>
        Columns{' '}
        {count > 0 && (
          <span className="text-[#92ffc3] max-sm:hidden">
            {available.length - count}/{available.length}
          </span>
        )}
      </Button>
      <div
        id="market-columns"
        popover="auto"
        role="group"
        aria-label="Column order and visibility"
        style={{ positionAnchor: '--market-columns', positionTryFallbacks: 'flip-inline, flip-block' }}
        className="fixed inset-auto top-[anchor(bottom)] right-[anchor(right)] mt-1 w-[min(23rem,94vw)] overflow-hidden rounded border border-[#2688ad] bg-[#000e18] px-3 text-sm text-[#b2eaff] shadow-xl max-sm:inset-x-0 max-sm:mx-auto"
      >
        <div className="flex flex-col max-h-[60dvh]">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[#164d6e] py-2">
            <strong>Columns</strong>
            <Button disabled={isDefault} onClick={() => onReorder(defaults)}>
              Reset order
            </Button>
            <Button disabled={!count} onClick={() => onChange(hidden.filter((k) => !available.includes(k)))}>
              Show all
            </Button>
          </div>
          <ScrollArea axis="vertical" className="my-1 min-h-0 gap-2">
            <ol>
              {available.map((key, i) => (
                <li
                  key={key}
                  className={`flex items-center rounded hover:bg-[#041e30] ${target === key ? 'bg-[#164d6e]' : ''}`}
                  onDragOver={(event) => {
                    if (!dragged) return
                    event.preventDefault()
                    setTarget(key)
                  }}
                  onDrop={(event) => {
                    if (!dragged) return
                    event.preventDefault()
                    onReorder(moveColumn(order, single, dragged, key))
                    setTarget(null)
                    setDragged(null)
                  }}
                >
                  <button
                    type="button"
                    aria-label={`Move ${labels[key]} with up and down arrow keys`}
                    draggable
                    title="Drag or use ↑ and ↓ to reorder"
                    className="cursor-grab py-1 pr-3 text-lg select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d100] active:cursor-grabbing"
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                      event.preventDefault()
                      const next = available[i + (event.key === 'ArrowUp' ? -1 : 1)]
                      if (!next) return
                      const handle = event.currentTarget
                      onReorder(moveColumn(order, single, key, next))
                      requestAnimationFrame(() => handle.scrollIntoView({ block: 'nearest' }))
                    }}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', labels[key])
                      setDragged(key)
                    }}
                    onDragEnd={() => {
                      setDragged(null)
                      setTarget(null)
                    }}
                  >
                    ⠿
                  </button>
                  <div className="flex-1">
                    <Checkbox
                      label={labels[key]}
                      checked={!hidden.includes(key)}
                      disabled={key === 'name'}
                      onChange={(show) => onChange(show ? hidden.filter((k) => k !== key) : [...hidden, key])}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </ScrollArea>
        </div>
      </div>
    </>
  )
}
