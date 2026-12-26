import type { TradeItem } from './TradeTable'

export const servers = [
  { name: 'Darth Malgus', color: '#338ced' },
  { name: 'Satele Shan', color: '#ff711c' },
  { name: 'Shae Vizla', color: '#00a888' },
  { name: 'Star Forge', color: '#d28e05' },
  { name: 'The Leviathan', color: '#e24d8b' },
  { name: 'Tulak Hord', color: '#0aac23' },
]

export const day = 86400000
export const end = Date.UTC(2026, 11, 26, 16)
export const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
export const formatPeriod = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })

export type Sale = {
  time: number
  median: number
  low: number
  high: number
  sold: number
}

// Mock snapshot used by the item details dialog.
const spikeListings = [
  [77999, 120, 120, 519562, 119, 1771462, 119],
  [278261, 305, 335, 336286, 415, 698618, 415],
  [18996, 300, 300, 3345, 270, 5835, 270],
  [119930, 50, 93, 597244, 82, 1308999, 85],
  [222, 80000, 125, 10097, 88, 129342, 125],
  [127474, 99, 65, 119993, 92, 401236, 60],
]

// Hours since Nov 26, median, lowest, highest, units sold.
const spikeSales = [
  [43,95,90,100,12478], [51,60,60,200,1734], [59,199,199,200,3000], [67,199,199,199,500],
  [75,68,68,190,8549], [83,68,68,175,1000], [91,199,175,199,39996], [107,68,68,68,715],
  [115,368,308,468,50495], [131,468,399,468,5100], [147,468,468,468,1111], [163,468,68,468,3205],
  [171,468,468,468,9999], [179,468,68,468,47065], [195,568,68,568,3999], [203,68,68,68,500],
  [227,168,168,168,2], [235,6500,6500,6500,200], [251,999,69,7000,22032], [259,999,999,999,20],
  [267,999,999,999,20], [283,609,69,609,1082], [291,999,999,999,500], [307,70,70,70,582],
  [315,555,70,555,509], [331,569,81,570,10029], [339,570,81,570,4502], [355,681,681,682,54],
  [363,800,681,998,46116], [371,95,95,595,1236], [379,594,594,594,999], [387,594,95,594,200],
  [395,590,100,590,114], [411,590,580,590,3000], [419,590,100,590,10009], [451,124,124,124,296],
  [467,580,124,580,28398], [498,142,142,142,2000], [506,141,141,141,100], [514,141,141,141,11199],
  [530,141,141,141,2000], [538,112,100,112,4030], [546,120,83,141,20036], [554,143,83,143,201],
  [562,544,143,544,3420], [570,544,544,544,600], [578,544,168,544,11974], [586,424,424,424,102],
  [594,419,168,420,50999], [602,191,191,191,11125], [610,415,191,992,122223], [618,993,993,993,54],
  [626,993,993,993,500], [634,400,400,400,7959], [642,399,199,399,10006], [650,199,175,993,20805],
  [658,800,800,993,1600], [666,800,199,800,10009], [674,200,200,579,4765], [682,579,200,579,3006],
  [690,579,570,579,22223], [698,650,246,650,401], [706,590,250,650,4210], [714,590,280,590,3414],
  [722,380,375,590,23660], [730,472,313,472,26651],
]

export function mockListings(item: TradeItem) {
  const isSpike = item.name === 'Premium Data Spike'
  return servers.map((server, index) => {
    const share = spikeListings[index][0] / 616882
    const price = Math.round(item.lowest + (item.market - item.lowest) * index / 5)
    const values = isSpike ? spikeListings[index] : [
      Math.round(item.units * share), price, item.market, Math.round(item.sold7d * share),
      item.median7d, Math.round(item.sold30d * share), item.median30d,
    ]
    const [units, lowest, market, sold7d, median7d, sold30d, median30d] = values
    const lastSold = end - (index === 2 ? 2 * day : 0)
    const useSnapshot = isSpike && index === 1
    const sales: Sale[] = []
    for (let age = 540; age >= 0; age--) {
      if (useSnapshot && age <= 30) continue
      const variation = Math.sin(age * 1.73 + index) + Math.cos(age * .37 - index)
      const median = Math.max(1, Math.round(median30d * (1 + variation * .31)))
      sales.push({
        time: lastSold - age * day,
        median,
        low: Math.max(1, Math.round(median * .65)),
        high: Math.round(median * 1.4),
        sold: Math.round(sold30d / 30 * (1 + variation * .44)),
      })
    }
    if (useSnapshot) {
      for (const [hour, median, low, high, sold] of spikeSales) {
        sales.push({ time: Date.UTC(2026, 10, 26, hour), median, low, high, sold })
      }
    }
    return { ...server, units, lowest, market, sold7d, median7d, sold30d, median30d, lastSold, sales }
  })
}

export type Listing = ReturnType<typeof mockListings>[number]
