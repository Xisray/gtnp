import { useState } from 'react'
import type { Levels } from '../paths'
import type { CrewSkill } from '../models/crew'
import { Input } from './Input'
import { Button } from './Button'
import { Modal } from './Modal'
import { maxLevel, valid } from '../useLevels'

export function ProfessionLevels({ skills, levels, saveLevels, close }: {
  skills: CrewSkill[]
  levels: Levels
  saveLevels: (levels: Levels) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(levels)
  const invalid = Object.values(draft).some((n) => !valid(n))
  return (
    <Modal title="Profession levels" width="44rem" onClose={close}>
      <p className="mb-3">Leave blank for maximum level ({maxLevel}). Enter 0 for an untrained profession.</p>
      <div className="grid items-start gap-3 sm:grid-cols-3">
        {(['crafting', 'gathering', 'mission'] as const).map((type) => (
          <section key={type} className="grid gap-2 rounded-md border border-[#195473] bg-[#00101ed9] p-3">
            <h3 className="font-bold text-[#ffce69] capitalize">{type}</h3>
            {skills.filter((s) => s.type === type).map(({ id, name }) => (
              <Input key={id} type="number" label={name} placeholder="Max" clearable
                min={0} max={maxLevel} step={1} value={draft[id] ?? ''}
                aria-invalid={draft[id] != null && !valid(draft[id])}
                onChange={(v) => {
                  const next = { ...draft }
                  if (v === '') delete next[id]
                  else next[id] = Number(v)
                  setDraft(next)
                }}
              />
            ))}
          </section>
        ))}
      </div>
      {invalid && <p role="alert" className="mt-2 text-red-300">Use whole levels from 0 to {maxLevel}.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setDraft({})}>Reset to max</Button>
        <Button className="mr-auto" disabled={skills.every(({ id }) => draft[id] != null)}
          onClick={() => {
            const next = { ...draft }
            for (const { id } of skills) next[id] ??= 0
            setDraft(next)
          }}>
          Set blanks to 0
        </Button>
        <Button onClick={close}>Cancel</Button>
        <Button disabled={invalid} onClick={() => { saveLevels(draft); close() }}>Save levels</Button>
      </div>
    </Modal>
  )
}
