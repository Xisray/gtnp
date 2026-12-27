import { useState } from 'react'
import { parsePresets, presetSearch, type MarketView, type Preset } from '../presets'
import { Button } from './Button'
import { Input } from './Input'
import { Modal } from './Modal'

const storage = 'gtnp:presets'

function readPresets() {
  try {
    return parsePresets(localStorage.getItem(storage) ?? '[]')
  } catch {
    return null
  }
}

function Pin({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" stroke="currentColor"
      strokeWidth="1.8" strokeLinejoin="round" fill={filled ? 'currentColor' : 'none'}>
      <path d="M14 3l7 7-3 1-4 5v4L4 10h4l5-4zM9 15l-6 6" />
    </svg>
  )
}

type Props = {
  view: MarketView
  apply: (preset: Preset) => void
}

export function Presets({ view, apply }: Props) {
  const [saved, setPresets] = useState(readPresets)
  const [isOpen, setOpen] = useState(false)
  const presets = saved ?? []
  const pinned = presets.filter((p) => p.pinned)
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState<Preset | null>(null)
  const [error, setError] = useState('')
  const trimmed = name.trim()
  const duplicate = presets.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())

  function open() {
    setName('')
    setDeleting(null)
    setError('')
    setPresets(readPresets())
    setOpen(true)
  }

  function save(next: Preset[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      setPresets(next)
      setDeleting(null)
      setError('')
      return true
    } catch {
      setError('Could not save changes. Check browser storage.')
      return false
    }
  }

  return (
    <>
      <Button aria-haspopup="dialog" onClick={open}>Presets</Button>
      {pinned.map((preset) => (
        <Button key={preset.name} title={preset.name} onClick={() => apply(preset)}>
          <span className="text-[#92ffc3]"><Pin filled /></span>
          <span className="max-w-36 truncate">{preset.name}</span>
        </Button>
      ))}
      {isOpen && (
        <Modal title="Presets" width="30rem" onClose={() => setOpen(false)}>
          <p className="mb-3 text-xs text-[#93b5cd]">
            Save filters, sorting and column layout in this browser. Pin a preset for quick access on the toolbar.
          </p>
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (!saved || !trimmed || duplicate) return
              const preset = { ...view, search: presetSearch(view.search), name: trimmed, pinned: false }
              if (save([preset, ...presets])) setName('')
            }}
          >
            <Input className="flex-1" label="Preset name" value={name} onChange={setName} maxLength={64} />
            <Button type="submit" disabled={!saved || !trimmed || duplicate}>Save current</Button>
          </form>
          {duplicate && <p role="alert" className="mt-1 text-amber-300">This name is already in use.</p>}
          {!saved && <p role="alert" className="mt-1 text-amber-300">Could not read presets from this browser.</p>}
          {error && <p role="alert" className="mt-1 text-amber-300">{error}</p>}
          <ul className="mt-3 divide-y divide-[#164d6e]">
            {[...pinned, ...presets.filter((p) => !p.pinned)].map((preset) => (
              <li key={preset.name} className="flex items-center gap-2 py-2">
                <Button
                  aria-label={`Pin ${preset.name}`}
                  aria-pressed={preset.pinned}
                  title={preset.pinned ? 'Unpin from toolbar' : 'Pin to toolbar'}
                  className="aria-pressed:text-[#92ffc3] aria-pressed:border-[#51d69c]"
                  onClick={() => save(presets.map((p) => p === preset ? { ...p, pinned: !p.pinned } : p))}
                >
                  <Pin filled={preset.pinned} />
                </Button>
                <span className="min-w-0 flex-1 wrap-anywhere">{preset.name}</span>
                {deleting === preset ? (
                  <>
                    <Button onClick={() => setDeleting(null)}>Cancel</Button>
                    <Button className="text-red-300" onClick={() => save(presets.filter((p) => p !== preset))}>
                      Confirm delete
                    </Button>
                  </>
                ) : (
                  <>
                    <Button onClick={() => {
                      apply(preset)
                      setOpen(false)
                    }}>Apply</Button>
                    <Button onClick={() => setDeleting(preset)}>Delete</Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}
