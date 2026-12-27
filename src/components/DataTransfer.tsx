import { useRef, useState } from 'react'
import { exportData, prepareImport, savedSections, sections, type Section } from '../backup'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { Modal } from './Modal'

export function DataTransfer() {
  const [available, setAvailable] = useState<Set<Section> | null>(null)
  const [selected, setSelected] = useState<Section[]>([])
  const [pending, setPending] = useState<ReturnType<typeof prepareImport>>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  function open() {
    setPending(undefined)
    setError('')
    try {
      const saved = new Set(savedSections(localStorage).values())
      setAvailable(saved)
      setSelected([...saved])
    } catch {
      setAvailable(new Set())
      setSelected([])
      setError('Browser storage is unavailable.')
    }
  }

  function download() {
    try {
      const data = exportData(localStorage, selected)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      link.download = 'gtnp-' + new Date().toISOString().slice(0, 10) + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setError('')
    } catch {
      setError('Could not read the selected data. Check your saved records and browser storage.')
    }
  }

  async function read(input: File) {
    setBusy(true)
    setError('')
    try {
      setPending(prepareImport(await input.text()))
    } catch {
      setError('Choose a valid GTNP backup file. No data was changed.')
    } finally {
      setBusy(false)
    }
  }

  async function restore() {
    if (!pending) return
    setBusy(true)
    try {
      const write = () => pending.apply(localStorage)
      if (navigator.locks) await navigator.locks.request('gtnp:income', write)
      else write()
      location.reload()
    } catch {
      setError('Import failed. Check available browser storage and try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" aria-label="Export or import data"
        title="Export or import data"
        className="flex items-center justify-center gap-1 px-2 font-bold tracking-wider text-[#7cc8e8] uppercase hover:bg-[#78c8f014] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f5d100] max-sm:flex-1">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M7 20V4m-5 5 5-5 5 5m5-5v16m-5-5 5 5 5-5" />
        </svg>
        <span className="sm:max-lg:hidden">Data</span>
      </button>
      {available && (
        <Modal title="Export / Import data" width="28rem" onClose={() => !busy && setAvailable(null)}>
          <div className="space-y-3 py-2">
            {pending ? (
              <>
                <p>Import will replace the following saved data and reload the page. Other data will stay unchanged.</p>
                <ul className="list-inside list-disc text-[#ffce69]">
                  {pending.labels.map(label => <li key={label}>{label}</li>)}
                </ul>
                <div className="flex justify-end gap-2">
                  <Button disabled={busy} onClick={open}>Cancel</Button>
                  <Button disabled={busy} onClick={restore}>Replace and import</Button>
                </div>
              </>
            ) : (
              <>
                <fieldset className="grid" disabled={busy}>
                  <legend className="mb-1 font-bold text-[#ffce69]">Choose saved data to export</legend>
                  {(Object.keys(sections) as Section[]).map(key => (
                    <Checkbox key={key} label={sections[key]} disabled={!available.has(key)}
                      checked={selected.includes(key)}
                      onChange={checked => setSelected(checked ? [...selected, key] : selected.filter(k => k !== key))} />
                  ))}
                </fieldset>
                {!available.size && <p>No saved data to export yet.</p>}
                <div className="flex flex-wrap justify-between gap-2 border-t border-[#195473] pt-3">
                  <Button disabled={busy || !selected.length} onClick={download}>Export JSON</Button>
                  <Button disabled={busy} onClick={() => file.current?.click()}>Import JSON</Button>
                  <input hidden ref={file} type="file" accept=".json,application/json" onChange={event => {
                    const input = event.target.files?.[0]
                    event.target.value = ''
                    if (input) void read(input)
                  }} />
                </div>
              </>
            )}
            {error && <p role="alert" className="text-red-300">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}
