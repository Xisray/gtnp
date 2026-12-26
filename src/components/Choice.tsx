import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { ClearButton } from './ClearButton'
import { ChoiceItem } from './ChoiceItem'
import { ScrollArea } from './ScrollArea'
import { branchSelection, choiceLabels, initialBranches, type ChoiceOption } from './choiceOptions'

type ChoiceProps = {
  label: string
  options: ChoiceOption[]
  placeholder?: string
  disabled?: boolean
  className?: string
} & (
  | { multichoice?: false; value: string | null; onChange: (value: string | null) => void }
  | { multichoice: true; value: string[]; onChange: (value: string[]) => void }
)

export function Choice(props: ChoiceProps) {
  const { label, options, placeholder = '—', disabled, className = '' } = props
  const id = useId()
  const anchor = `--choice-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const tree = options.some(option => option.subitems?.length)
  const selection = props.multichoice && tree ? branchSelection(options, props.value) : undefined
  const selected = selection?.selected ?? (props.multichoice ? props.value : props.value === null ? [] : [props.value])
  const labels = choiceLabels(options, selected, !!selection)
  const hasSelection = labels.length > 0
  const [expanded, setExpanded] = useState(() => initialBranches(options, selected))

  function toggleBranch(value: string) {
    setExpanded(current => {
      const next = new Set(current)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  function choose(value: string) {
    if (props.multichoice) {
      if (selection) {
        const next = branchSelection(options, selected, value)
        if (next.expand.size) setExpanded(current => new Set([...current, ...next.expand]))
        props.onChange(next.selected)
        return
      }
      props.onChange(props.value.includes(value)
        ? props.value.filter(item => item !== value)
        : [...props.value, value])
      return
    }

    props.onChange(value)
    list.current?.hidePopover()
    trigger.current?.focus()
  }

  function clear() {
    if (props.multichoice) props.onChange([])
    else props.onChange(null)
    trigger.current?.focus()
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[tabindex="-1"]'))
    const index = items.findIndex(item => item === event.target)
    let target: HTMLElement | undefined
    if (tree && event.key === 'ArrowRight' && !event.defaultPrevented) {
      target = items[index]?.querySelector<HTMLElement>('[role="group"] > [tabindex="-1"]') ?? undefined
    }
    if (tree && event.key === 'ArrowLeft' && !event.defaultPrevented) {
      target = items[index]?.parentElement?.closest<HTMLElement>('[role="treeitem"]') ?? undefined
    }
    if (event.key === 'ArrowDown') target = items[(index + 1) % items.length]
    if (event.key === 'ArrowUp') target = items[(index - 1 + items.length) % items.length]
    if (event.key === 'Home') target = items[0]
    if (event.key === 'End') target = items.at(-1)
    if (target) {
      event.preventDefault()
      target.focus()
    }
  }

  return (
    <div className={`grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)_2rem_24px] gap-y-[3px] ${className}`}>
      <label htmlFor={id} id={`${id}-label`} className="col-span-full text-xs tracking-[0.04em] text-[#7cc8e8] uppercase">
        {label}
      </label>
      <button
        id={id}
        ref={trigger}
        type="button"
        disabled={disabled}
        popoverTarget={`${id}-list`}
        aria-haspopup={tree ? 'tree' : 'listbox'}
        aria-labelledby={`${id}-label ${id}-value`}
        style={{ anchorName: anchor }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            list.current?.showPopover()
          }
        }}
        className={`
          group col-span-full row-start-2 grid h-8 min-w-0 grid-cols-subgrid items-center rounded-[5px] border py-0.5
          text-left focus-visible:outline-2 focus-visible:outline-offset-2
          disabled:cursor-not-allowed disabled:opacity-45
          [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
          ${hasSelection
            ? 'border-[#51d69c] bg-[#082f28] text-[#92ffc3] focus-visible:outline-[#51d69c] focus-visible:shadow-[0_0_0_2px_#52efab42]'
            : `border-[#2688ad] text-[#7cd7ef]
              bg-[linear-gradient(180deg,#011828f2,#000a12db_40%,#000d17e6_75%,#002f43f2)]
              shadow-[inset_0_1px_2px_#000b16,inset_0_-1px_2px_#53d3f1a6,0_0_2px_#37b6db80]
              focus-visible:outline-[#f5d100]
              [&:enabled:is(:hover,:has(+:popover-open))]:border-[#5ed4ef]
              [&:enabled:is(:hover,:has(+:popover-open))]:text-[#a1e6fa]
              [&:enabled:is(:hover,:has(+:popover-open))]:shadow-[inset_0_1px_2px_#87eeffcc,inset_0_-1px_2px_#70eaffcc,0_0_4px_#20ace18c]
              [&:enabled:is(:hover,:has(+:popover-open))]:bg-[radial-gradient(ellipse_70%_30%_at_50%_0,#35d1ffe6,transparent),radial-gradient(ellipse_70%_25%_at_50%_100%,#23c2f8d9,transparent),linear-gradient(180deg,#075074,#001221e6_32%,#00101ce6_65%,#064e6b)]
            `}
        `}
      >
        <span
          id={`${id}-value`}
          title={labels.join(', ') || undefined}
          className={`min-w-0 truncate pr-1 pl-2 text-shadow-[0_1px_1px_#000,0_0_2px_#33b6e0b3] ${hasSelection && !disabled ? 'col-span-1' : 'col-span-2'}`}
        >
          {labels.join(', ') || placeholder}
        </span>
        <span aria-hidden="true" className="col-start-3 grid h-[22px] w-5 place-items-center rounded border border-[#238eb5] bg-[linear-gradient(180deg,#07334d,#00121f_58%,#002338)] shadow-[inset_0_1px_1px_#4fc5eba6,inset_0_-1px_2px_#000913] group-hover:border-[#56d3ee]">
          <span className="border-x-[5px] border-t-[6px] border-x-transparent border-t-[#99e1f4] drop-shadow-[0_0_1px_#35a4d8]" />
        </span>
      </button>
      <div
        id={`${id}-list`}
        ref={list}
        popover="auto"
        role={tree ? 'tree' : 'listbox'}
        aria-labelledby={`${id}-label`}
        aria-multiselectable={props.multichoice}
        onKeyDown={moveFocus}
        onToggle={event => {
          if (event.newState !== 'open') return
          const menu = event.currentTarget
          const active = menu.querySelector<HTMLElement>('[tabindex="-1"][aria-selected="true"], [tabindex="-1"][aria-checked="true"]')
            ?? menu.querySelector<HTMLElement>('[tabindex="-1"]')
          active?.focus()
        }}
        style={{ positionAnchor: anchor, positionTryFallbacks: 'flip-block, flip-inline' }}
        className="fixed inset-auto top-[anchor(bottom)] left-[anchor(left)] m-0 w-[anchor-size(width)] max-w-[100vw] overflow-hidden rounded border border-[#3a9ec2] bg-[linear-gradient(180deg,#000c16f0,#000e18e8)] p-[3px] text-[13px] leading-[1.2] font-semibold text-[#7cd7ef] shadow-[inset_0_0_0_1px_#073c57,0_0_3px_#25addebf,0_4px_8px_#000000a6]"
      >
        <ScrollArea axis="vertical" className="max-h-[252px]">
          {options.map(option => (
            <ChoiceItem
              key={option.value}
              option={option}
              selected={selected}
              partial={selection?.partial}
              expanded={expanded}
              toggleBranch={toggleBranch}
              choose={choose}
              tree={tree}
            />
          ))}
        </ScrollArea>
      </div>
      {hasSelection && !disabled && (
        <ClearButton label={label} onClick={clear} className="col-start-2 row-start-2 my-px" />
      )}
    </div>
  )
}
