import { existsSync } from 'node:fs'
if (!existsSync('public/crew.json')) {
  try {
    await import('./catalog.mjs')
  } catch (error) {
    console.warn('Crew data unavailable. Building market only.', error.message)
  }
}
