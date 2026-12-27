import { ItemIcon } from './MaterialTree'
import { formatDuration, parseDuration } from '../duration'
import { expected, validReward } from '../profit'
import { color, fmt } from '../columns'
import { useState } from 'react'
import { ItemCombobox } from './ItemCombobox'
import { itemKey, useItemCatalog, type Catalog } from '../useItemCatalog'
import type { Product } from '../data'
import { Button } from './Button'
import { Input } from './Input'
import { Modal } from './Modal'
import type { Mission, MissionRun } from '../models/crew'
import type { Context } from './Acquisition'

type Reward = { itemId: string; value: string; search?: string }

function RewardItem({
  item, names, row, update, published,
}: {
  item?: Product
  names: Catalog['names']
  row: Reward
  update: (patch: Partial<Reward>) => void
  published?: string
}) {
  if (row.search === undefined) return (
    <div className="flex min-w-0 items-center gap-2">
      <ItemIcon item={item} compact />
      <div className="min-w-0">
        <strong className="block leading-tight" style={{ color: color(item?.quality ?? null) }}>
          {item?.name ?? 'Unknown item'}
        </strong>
        {published && <span className="block text-[13px] text-[#9bc6df]">{published}</span>}
        <button
          type="button"
          className="text-[13px] text-[#6cdafa] hover:underline"
          onClick={() => update({ itemId: '', search: '', value: '' })}
        >
          Change item
        </button>
      </div>
    </div>
  )

  const query = itemKey(row.search)
  const exact = names.get(query)
  function suggestions() {
    const matches = [...(exact ?? [])]
    for (const [name, products] of names) {
      if (matches.length >= 30) break
      if (name !== query && name.includes(query)) matches.push(...products)
    }
    return matches
  }

  return (
    <div className="group/reward min-w-0">
      <ItemCombobox
        label="Reward"
        value={row.search}
        emptyMessage="No matching items"
        suggestions={suggestions}
        change={(search, selected) => {
          const group = names.get(itemKey(search))
          const match = selected ?? (group?.length === 1 ? group[0] : undefined)
          update({ itemId: match?.id ?? '', search: selected ? undefined : search })
        }}
        renderOption={(product, props) => (
          <div key={product.id} {...props}>
            <ItemIcon compact="small" item={product} />
            <div className="min-w-0">
              <strong className="block" style={{ color: color(product.quality) }}>{product.name}</strong>
              <span className="text-xs text-[#93b5cd]">
                {product.category} · Level {product.level ?? '—'}
              </span>
            </div>
          </div>
        )}
      />
      {exact && exact.length > 1 && <p className="text-[#ffce69]">Choose a matching item from the list.</p>}
      {!exact && (query || row.value !== '') && (
        <p className="text-red-300 group-focus-within/reward:hidden">Choose a reward or enter its full name.</p>
      )}
    </div>
  )
}

type Draft = { id: string; outcome: MissionRun['outcome']; rewards: Reward[] }
export function RewardEditor({ ctx, m, close }: { ctx: Context; m: Mission; close: () => void }) {
  const { settings, item, save, data } = ctx
  const { names } = useItemCatalog(data)
  const note = settings.notes[m.id]
  const [duration, setDuration] = useState(note?.timeMs ? formatDuration(note.timeMs) : '')
  const [error, setError] = useState('')
  const known = new Set([
    item.id,
    ...(m.drops?.normal ?? []).map((d) => d.itemId),
    ...(note?.runs ?? []).flatMap((run) =>
      run.outcome === 'normal' ? run.rewards.map((x) => x.itemId) : [],
    ),
  ])
  function newRun(): Draft {
    return {
      id: crypto.randomUUID(),
      outcome: 'normal',
      rewards: Array.from(known, (itemId) => ({ itemId, value: '' })),
    }
  }
  const [runs, set] = useState<Draft[]>(() => {
    const saved = note?.runs
      .filter((x) => x.outcome === 'normal')
      .map((r) => ({
        ...r,
        rewards: r.rewards.map((x) => ({ itemId: x.itemId, value: String(x.quantity) })),
      }))
    if (!saved?.length) return [newRun()]
    return saved.some((r) => r.rewards.some((reward) => reward.itemId === item.id))
      ? saved
      : [...saved, newRun()]
  })
  const published = m.drops?.normal?.find((d) => d.itemId === item.id)
  const preview = expected(m, item.id, {
    missionId: m.id,
    patch: settings.patch,
    timeMs: null,
    runs: runs.map((r) => ({
      ...r,
      rewards: r.rewards
        .filter((x) => /^\d+$/.test(x.value))
        .map((x) => ({ itemId: x.itemId, quantity: Number(x.value) })),
    })),
  })
  const invalidReward = runs.some(run => run.rewards.some(row =>
    (row.search?.trim() || row.value !== '') && !data.products.has(row.itemId)
  ))
  function submit() {
    if (invalidReward) return
    const result: MissionRun[] = []
    const timeMs = parseDuration(duration)
    if (duration.trim() && timeMs == null)
      return setError('Enter a positive duration such as 1h 5m 30s or a number of seconds.')
    for (const run of runs) {
      const rewards: MissionRun['rewards'] = []
      for (const { itemId, value } of run.rewards) {
        if (value === '') continue
        if (
          !/^\d+$/.test(itemId) ||
          !/^\d+$/.test(value) ||
          !Number.isSafeInteger(+value) ||
          rewards.some((x) => x.itemId === itemId)
        )
          return setError('Choose each reward once per run and enter a whole quantity ≥ 0.')
        rewards.push({ itemId, quantity: +value })
      }
      if (rewards.length) result.push({ id: run.id, outcome: run.outcome, rewards })
    }
    try {
      save({
        missionId: m.id,
        patch: settings.patch,
        timeMs,
        runs: [...(note?.runs.filter((x) => x.outcome !== 'normal') ?? []), ...result],
      })
      close()
    } catch {
      setError('Local storage unavailable. Changes were not saved.')
    }
  }
  return (
    <Modal title={m.name} onClose={close} width="46rem">
      <div className="space-y-3 py-1 wrap-anywhere">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-sans text-lg font-bold text-[#ffce69]">Reward observations</h3>
          {m.timeMs != null ? (
            <span className="text-[#9bc6df]">
              Duration {formatDuration(m.timeMs)} · Cost {fmt(m.cost)} ¤
            </span>
          ) : (
            <Input
              className="w-44"
              label="Duration (h, m, s)"
              placeholder="1h 5m 30s"
              value={duration}
              onChange={setDuration}
            />
          )}
        </div>
        <p className="text-[#bfdaeb]">
          Enter all rewards from one normal success together. Enter <strong className="text-white">0</strong>{' '}
          if the item didn’t drop. Leave unknown quantities blank.
        </p>
        {runs.map((r, i) => {
          function change(p: Partial<Draft>) {
            set(runs.with(i, { ...r, ...p }))
          }
          return (
            <div key={r.id} className="overflow-hidden rounded-md border border-[#1e5675] bg-[#031323]">
              <div className="flex items-center justify-between gap-2 bg-[#062235] px-3 py-2">
                <strong className="text-white">Normal run {i + 1}</strong>
                <button
                  type="button"
                  className="text-[13px] text-[#f5b5a6] hover:underline"
                  onClick={() => set(runs.filter((x) => x !== r))}
                >
                  Remove run
                </button>
              </div>
              {r.rewards.map((row, j) => {
                const d = m.drops?.normal?.find((x) => x.itemId === row.itemId)
                function update(p: Partial<typeof row>) {
                  change({ rewards: r.rewards.with(j, { ...row, ...p }) })
                }
                return (
                  <div
                    key={j}
                    className="grid items-center gap-3 border-b border-[#16364c] p-3 grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_8rem_auto]"
                  >
                    <RewardItem
                      names={names}
                      item={data.products.get(row.itemId)}
                      row={row}
                      update={update}
                      published={
                        d
                          ? 'Published · ×' + (d.amount ?? '—') + ' · ' + (d.percent ?? '—') + ' chance'
                          : undefined
                      }
                    />
                    <Input
                      className="max-sm:col-start-1 max-sm:row-start-2"
                      label="Received"
                      type="number"
                      min={0}
                      value={row.value}
                      placeholder="Quantity"
                      onChange={(value) => update({ value })}
                    />
                    <Button
                      aria-label={'Remove reward ' + (j + 1) + ' from run ' + (i + 1)}
                      className="text-red-200 max-sm:col-start-2 max-sm:row-start-1"
                      onClick={() => change({ rewards: r.rewards.filter((x) => x !== row) })}
                    >
                      ×
                    </Button>
                    {row.value !== '' && !validReward(d, Number(row.value)) && (
                      <p className="text-[13px] text-[#ffce69] col-span-full">
                        Excluded from estimates · Outside the published normal rewards.
                      </p>
                    )}
                  </div>
                )
              })}
              <div className="flex flex-wrap gap-2 p-2">
                {[...known]
                  .filter((id) => !r.rewards.some((x) => x.itemId === id))
                  .map((id) => (
                    <Button
                      key={id}
                      onClick={() => change({ rewards: [...r.rewards, { itemId: id, value: '' }] })}
                    >
                      + {data.products.get(id)?.name ?? id}
                    </Button>
                  ))}
                <button
                  type="button"
                  className="px-3 py-2 text-[#6cdafa] hover:underline"
                  onClick={() => change({ rewards: [...r.rewards, { itemId: '', value: '', search: '' }] })}
                >
                  + Search other rewards
                </button>
              </div>
            </div>
          )
        })}
        <Button onClick={() => set([...runs, newRun()])}>+ Add run</Button>
        <div className="rounded-md border border-[#195473] bg-[#000d18] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong style={{ color: color(item.quality) }}>{item.name}</strong>
            <strong className="text-[#75eab0]">
              {preview.units == null ? 'Yield unknown' : fmt(preview.units) + ' units / normal run'}
            </strong>
          </div>
          <p className="mt-1 text-[13px] text-[#a2cde1]">
            {preview.count} {preview.count === 1 ? 'sample' : 'samples'}{' '}
            {published?.dropProbability != null &&
              ' · Published chance ' + fmt(published.dropProbability * 100) + '%'}
            {preview.units != null && ' · ' + preview.basis}
          </p>
        </div>
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#164d6e] pt-3">
          <span className="text-[13px] text-[#9bc6df]">This browser only · Patch {settings.patch}</span>
          <div className="flex flex-wrap gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button className="border-cyan-400 bg-[#0b4059] font-bold" disabled={invalidReward} onClick={submit}>
              Save observations
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
