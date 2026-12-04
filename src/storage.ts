import { createMission, expandBase, isPlan, isSettings, missionVersion, runTurn, turns } from './engine.ts'
import type { Expansion, Mission, Plan, Settings } from './engine.ts'
import type { Gear } from './catalog.ts'

export interface MissionRecord {
  version: typeof missionVersion
  settings: Settings
  equipment: Gear[]
  layout?: (Gear | null)[]
  expansions?: Expansion[]
  plans: Plan[]
}

// Adapters can synchronize a versioned command record without importing browser UI.
export interface MissionRepository {
  load(): Promise<MissionRecord | null>
  save(record: MissionRecord): Promise<void>
  clear(): Promise<void>
}

export function replay(record: unknown): Mission {
  if (!record || typeof record !== 'object') throw new Error('저장 형식을 읽을 수 없습니다.')
  const { version, settings, equipment, plans, layout } = record as MissionRecord
  if (version !== missionVersion || !isSettings(settings) || !Array.isArray(equipment)
    || !Array.isArray(plans) || plans.length > turns || !plans.every(isPlan)) {
    throw new Error('지원하지 않거나 손상된 저장 데이터입니다.')
  }
  const orders = (record as MissionRecord).expansions ?? []
  if (!Array.isArray(orders) || orders.length > 8 || orders.some(order => !order || !Number.isInteger(order.turn) || order.turn < 0 || order.turn > plans.length)) throw Error('건설 기록을 읽을 수 없습니다.')
  let mission = createMission(settings, equipment, layout)
  for (let turn=0; turn<=plans.length; turn++) {
    for (const order of orders.filter(item=>item.turn===turn)) mission = expandBase(mission,order)
    if (turn < plans.length) mission = runTurn(mission,plans[turn])
  }
  return mission
}

export class LocalMissionRepository implements MissionRepository {
  private readonly key: string

  private readonly storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

  constructor(storage: LocalMissionRepository['storage'] = () => localStorage, key = 'mission-mars-2050/practice') {
    this.key = key
    this.storage = storage
  }

  async load(): Promise<MissionRecord | null> {
    const raw = this.storage().getItem(this.key)
    if (raw === null) return null
    const record: unknown = JSON.parse(raw)
    replay(record)
    return record as MissionRecord
  }

  async save(record: MissionRecord): Promise<void> {
    this.storage().setItem(this.key, JSON.stringify(record))
  }

  async clear(): Promise<void> {
    this.storage().removeItem(this.key)
  }
}
