import type { Market } from '../data'
import type { SalePeriod } from '../models/gtn'
export const day = 86400000
export const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
export const formatPeriod = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})
export type Sale = SalePeriod
export type Listing = Partial<Market> & { name: string; color: string; sales: Sale[]; asOf: number }
