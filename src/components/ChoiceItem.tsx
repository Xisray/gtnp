import type { ChoiceOption } from './choiceOptions'

type ChoiceItemProps = {
  option: ChoiceOption
  selected: string[]
  partial?: Set<string>
  expanded: Set<string>
  toggleBranch: (value: string) => void
  choose: (value: string) => void
  tree: boolean
  depth?: number
  disabled?: boolean
}

export function ChoiceItem({ option, selected, partial, expanded, toggleBranch, choose, tree, depth = 0, disabled }: ChoiceItemProps) {
  const children = option.subitems ?? []
  const hasChildren = children.length > 0
  const unavailable = disabled || option.disabled
  const checked = selected.includes(option.value)
  const mixed = partial?.has(option.value)
  const open = expanded.has(option.value)

  return (
    <div
      role={tree ? 'treeitem' : 'option'}
      aria-label={option.label}
      aria-selected={partial ? undefined : checked}
      aria-checked={partial ? mixed ? 'mixed' : checked : undefined}
      aria-disabled={unavailable}
      aria-expanded={hasChildren ? open : undefined}
      tabIndex={unavailable ? undefined : -1}
      className="outline-none"
      onKeyDown={event => {
        if (event.target !== event.currentTarget || unavailable) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          choose(option.value)
        }
        if (hasChildren && event.key === 'ArrowRight' && !open) {
          event.preventDefault()
          toggleBranch(option.value)
        }
        if (hasChildren && event.key === 'ArrowLeft' && open) {
          event.preventDefault()
          toggleBranch(option.value)
        }
      }}
    >
      <div
        style={{ paddingLeft: 17 + depth * 16 }}
        onClick={event => {
          if (unavailable) return
          event.currentTarget.parentElement?.focus()
          choose(option.value)
        }}
        className={`
          relative flex items-center gap-1 rounded-xs py-1 pr-2 text-left wrap-anywhere
          ${checked || mixed ? 'text-[#ffd050] text-shadow-[0_0_3px_#ffd05080]' : 'text-shadow-[0_1px_1px_#000]'}
          ${unavailable ? 'cursor-not-allowed opacity-35' : `
            cursor-pointer
            [&:is(:hover,:focus-visible>*)]:text-[#ddf6ff]
            [&:is(:hover,:focus-visible>*)]:bg-[linear-gradient(180deg,#226c9959,#79cbfaa6_40%,#357bb28c_65%,#052f4c4d)]
            [&:is(:hover,:focus-visible>*)]:shadow-[inset_0_1px_2px_#86deff59,inset_0_-1px_2px_#3099d666]
          `}
        `}
      >
        {(checked || mixed) && (
          <span
            aria-hidden="true"
            style={{ left: (mixed ? 4 : 6) + depth * 16 }}
            className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-[#ffd050] shadow-[0_0_3px_#ffd050cc] ${mixed ? 'h-0.5 w-[9px]' : 'size-[5px]'}`}
          />
        )}
        <span className="min-w-0 flex-1">{option.label}</span>
        {hasChildren && (
          <span
            aria-hidden="true"
            className="grid size-5 shrink-0 place-items-center rounded-xs hover:bg-[#3ed3f433]"
            onClick={event => {
              event.stopPropagation()
              if (!unavailable) toggleBranch(option.value)
            }}
          >
            <span className={`border-y-[4px] border-l-[6px] border-y-transparent border-l-current ${open ? 'rotate-90' : ''}`} />
          </span>
        )}
      </div>
      {open && hasChildren && (
        <div role="group">
          {children.map(child => (
            <ChoiceItem
              key={child.value}
              option={child}
              selected={selected}
              partial={partial}
              expanded={expanded}
              toggleBranch={toggleBranch}
              choose={choose}
              tree={tree}
              depth={depth + 1}
              disabled={unavailable}
            />
          ))}
        </div>
      )}
    </div>
  )
}
