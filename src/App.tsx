import { useState } from 'react'
import { Button } from './components/Button'
import { Choice } from './components/Choice'

const servers = [
  { value: 'darth-malgus', label: 'Darth Malgus' },
  { value: 'satele-shan', label: 'Satele Shan' },
  { value: 'shae-vizla', label: 'Shae Vizla' },
  { value: 'star-forge', label: 'Star Forge' },
  { value: 'the-leviathan', label: 'The Leviathan' },
  { value: 'tulak-hord', label: 'Tulak Hord' },
]

function App() {
  const [server, setServer] = useState<string | null>(null)
  const [selectedServers, setSelectedServers] = useState<string[]>([])

  return (
    <main className="flex flex-wrap items-end gap-4 p-8">
      <Choice
        label="Server"
        placeholder="All servers"
        options={servers}
        value={server}
        onChange={setServer}
        className="w-56"
      />
      <Choice
        multichoice
        label="Servers"
        placeholder="All servers"
        options={servers}
        value={selectedServers}
        onChange={setSelectedServers}
        className="w-64"
      />
      <Button>Download CSV</Button>
    </main>
  )
}

export default App
