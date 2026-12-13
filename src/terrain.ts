import { gearIds } from './catalog.ts'
import type { Gear } from './catalog.ts'

export const terrain = [
  { name: '양지 능선', power: 3, water: 0, science: 3, detail: '햇빛을 오래 받는 능선입니다. 이곳의 태양광 패널은 5일마다 최대 5 kWh를 더 생산합니다.' },
  { name: '얼음 퇴적층', power: 6, water: 6, science: 2, detail: '얼음이 섞인 토양입니다. 시료를 가열하고 정화하면 물을 회수할 수 있습니다.' },
  { name: '현무암 지대', power: 5, water: 0, science: 7, detail: '화산암의 층이 드러난 곳입니다. 암석 시료에서 화성의 지질 역사를 조사합니다.' },
  { name: '착륙 평원', power: 2, water: 0, science: 2, detail: '경사가 완만하고 이동 거리가 짧아 적은 전력으로 조사할 수 있습니다.' },
] as const
export const zone = (plot: number) => terrain[plot % terrain.length]
export const isPlot = (plot: unknown): plot is number => typeof plot === 'number' && Number.isInteger(plot) && plot >= 0 && plot < 8
export function emptyPlots(): (Gear | null)[] { return Array(8).fill(null) }
export function validLayout(layout: unknown, gear: readonly Gear[]): layout is (Gear | null)[] {
  if (!Array.isArray(layout) || layout.length !== 8 || layout.some(id => id !== null && !gearIds.includes(id))) return false
  const placed = layout.filter(id => id !== null)
  return placed.length === gear.length && gear.every(id => placed.includes(id))
}

// Plots follow the perimeter clockwise. Plots 8 and 1 share an edge.
export function connectedLots(layout:readonly (Gear|null)[],left:Gear,right:Gear){
  const a=layout.indexOf(left),b=layout.indexOf(right)
  return a>=0 && b>=0 && [1,7].includes(Math.abs(a-b))
}
