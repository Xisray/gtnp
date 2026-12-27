import { fmt } from '../columns'
import { ProfessionLevels } from './ProfessionLevels'
import type { Levels } from '../paths'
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
              min={key === 'ratio' || /^(buy|own)/.test(key) ? undefined : 0}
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
      {key === 'ratio' && (
        <div className="mt-1 flex justify-between text-xs tabular-nums">
          <span className="text-[#75eab0]">−20% below</span>
          <span>0% at market</span>
          <span className="text-[#ff9285]">+20% above</span>
        </div>
      )}
    </fieldset>
  )
}

const sections = [
  ['Listing', ['lowest', 'market', 'ratio', 'units']],
  ['Sales history', ['sold7d', 'sold30d', 'median7d', 'median30d', 'lastMedian']],
  ['Item', ['grade']],
  ['Total time in seconds', ['soloSeconds', 'crewSeconds']],
  ['Profit potential', ['buyMaxUnit', 'buyMaxHour', 'ownMaxUnit', 'ownMaxHour']],
  ['Profit', ['buyUnit', 'buyBatch', 'buyHour', 'ownUnit', 'ownBatch', 'ownHour']],
] as const

export function MarketFilters({
  value,
  skills,
  update,
  count,
  levels,
  saveLevels,
}: {
  value: Filters
  skills: CrewSkill[]
  update: Update
  count: number
  levels: Levels
  saveLevels: (levels: Levels) => void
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
  const [editing, setEditing] = useState(false)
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
      <Choice
        label="Profession role"
        placeholder="Any relation"
        className="w-52 max-sm:w-[calc(50%-4px)]"
        options={[
          { value: 'related', label: 'Any relation' },
          { value: 'acquired', label: 'Obtained by' },
          { value: 'used', label: 'Used in recipes' },
        ]}
        value={value.role === 'related' ? null : value.role}
        onChange={(role) => update({ role: role === 'related' ? null : role })}
      />
      <Button onClick={() => setEditing(true)}>
        Levels{Object.keys(levels).length > 0 && ' (' + Object.keys(levels).length + ')'}
      </Button>
      {editing && <ProfessionLevels skills={skills} levels={levels} saveLevels={saveLevels} close={() => setEditing(false)} />}
      <Button onClick={() => setExpanded(true)}>
        More filters{value.count ? ' (' + value.count + ')' : ''}
      </Button>
      {expanded && (
        <Modal title="More filters" width="76rem" onClose={() => setExpanded(false)}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,35rem),1fr))] gap-3">
            {sections.map(([title, fields]) => {
              const ranges = fields.flatMap((field) => value.ranges.filter((r) => r.key === field))
              return ranges.length > 0 && (
                <section key={title} className="rounded-md border border-[#195473] bg-[#00101ed9] p-3">
                  <h3 className="mb-2 border-b border-[#164d6e] pb-1 font-bold text-[#ffce69]">{title}</h3>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-3">
                    {ranges.map((range) => (
                      <RangeField key={range.key} range={range} update={update} />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#164d6e] pt-3">
            <strong className="mr-auto text-[#ffce69]">{fmt(count)} items</strong>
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
