import { Fragment, useState } from 'react'
import { Input } from './Input'
import { Choice } from './Choice'
import { Button } from './Button'
import { Modal } from './Modal'
import { rangeParam, type filters } from '../marketView'
import type { CrewSkill } from '../models/crew'
type Filters = ReturnType<typeof filters>
type Update = (values: Record<string, string | null>, replace?: boolean) => void

export function RangeField({ range, update }: { range: Filters['ranges'][number]; update: Update }) {
  const { key, label, min, max } = range
  const invalid = min != null && max != null && min > max
  return (
    <fieldset className="min-w-0">
      <legend
        className={
          'mb-[3px] text-xs uppercase tracking-[.04em] ' + (invalid ? 'text-red-300' : 'text-[#7cc8e8]')
        }
      >
        {label}
        {invalid && ' · Min exceeds max'}
      </legend>
      <div className="grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)] items-center">
        {(['min', 'max'] as const).map((side) => (
          <Fragment key={side}>
            {side === 'max' && <span aria-hidden="true" className="h-px bg-[#52b7d7]" />}
            <Input
              type="number"
              step="any"
              min={/^(buy|own)/.test(key) ? undefined : 0}
              aria-invalid={invalid}
              aria-label={label + ' ' + side}
              placeholder={side}
              clearable
              value={range[side] ?? ''}
              onChange={(v) => update({ [rangeParam(key, side)]: v }, true)}
            />
          </Fragment>
        ))}
      </div>
    </fieldset>
  )
}

export function MarketFilters({
  value,
  skills,
  update,
  count,
}: {
  value: Filters
  skills: CrewSkill[]
  update: Update
  count: number
}) {
  const groups = [
    { value: 'crafting', label: 'Crafting' },
    { value: 'gathering', label: 'Gathering' },
    { value: 'mission', label: 'Mission skills' },
  ]
    .map((group) => ({
      ...group,
      subitems: skills.filter((s) => s.type === group.value).map((s) => ({ value: s.id, label: s.name })),
    }))
    .filter((g) => g.subitems.length)
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <Choice
        multichoice
        label="Professions"
        placeholder="All professions"
        className="w-48 max-sm:w-[calc(50%-4px)]"
        options={groups}
        value={value.related}
        onChange={(v) => update({ skills: v.filter((k) => skills.some((s) => s.id === k)).join(',') })}
      />
      <Button onClick={() => setExpanded(true)}>
        More filters{value.count ? ' (' + value.count + ')' : ''}
      </Button>
      {expanded && (
        <Modal title="More filters" width="43rem" onClose={() => setExpanded(false)}>
          <div className="grid gap-3 sm:grid-cols-2">
            {value.ranges.map((range) => (
              <RangeField key={range.key} range={range} update={update} />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#164d6e] pt-3">
            <strong className="mr-auto text-[#ffce69]">{count.toLocaleString('en-US')} items</strong>
            <Button
              onClick={() =>
                update(
                  Object.fromEntries(
                    value.ranges
                      .flatMap(({ key }) => [rangeParam(key, 'min'), rangeParam(key, 'max')])
                      .map((k) => [k, null]),
                  ),
                  true,
                )
              }
            >
              Reset extra filters
            </Button>
            <Button onClick={() => setExpanded(false)}>Done</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
