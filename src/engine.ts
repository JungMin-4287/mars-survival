import { difficulties, equipment, gearIds, grades, metrics, supplies } from './catalog.ts'
import type { Difficulty, Effects, Gear, Grade, Metric, Supply } from './catalog.ts'
import { connectedLots, isPlot, validLayout, zone } from './terrain.ts'
import { eventSchedule } from './events.ts'

export const haulJobs = [
  {label:'얼음층',action:'얼음 굴착',metric:'water',amount:8,reward:'물 +8 L'},
  {label:'현무암 지대',action:'암석 채취',metric:'science',amount:6,reward:'탐사 +6점'},
  {label:'태양광 정비소',action:'패널 정비',metric:'power',amount:9,reward:'전력 +9 kWh'},
  {label:'먼지 폭풍 방어',action:'보급',metric:'power',amount:12,reward:'비상 전력 +12 kWh'},
  {label:'입자 폭풍 방어',action:'보급',metric:'science',amount:8,reward:'관측 성과 +8점'},
  {label:'한파 방어',action:'보급',metric:'water',amount:10,reward:'물 +10 L'},
] as const
export interface Delivery { turn:number; job:number }
export function deliver(current:Mission, order:Delivery):Mission {
  const job=haulJobs[order.job]
  if(current.status!=='playing' || current.history.length!==order.turn || !Number.isInteger(order.job) || !job) throw Error('보급 임무 기록 오류')
  const resources={...current.resources}
  resources[job.metric]=Math.min(limits(current)[job.metric],resources[job.metric]+job.amount)
  return {...current,resources}
}

export const turns = 6
export const daysPerTurn = 5
export const initialBudget = 1000
export const missionVersion = 1

export const policies = {
  conserve: { name: '절약 운전', detail: '전력 7 kWh 절약 · 물과 식량 4씩 절약 · 건강 −3' },
  balanced: { name: '표준 운전', detail: '기본 소비량 유지 · 건강 +1' },
  recovery: { name: '회복 우선', detail: '전력 7 kWh · 물 5 L · 식량 3인분 추가 사용 · 건강 +7' },
} as const
export const tasks = {
  field: { name: '유인 지질 조사', detail: '전력 −5 · 산소 −4 · 건강 −4 · 탐사 +11' },
  rover: { name: '로봇 원격 탐사', detail: '전력 −7 · 장비 상태에 따라 탐사 최대 +8' },
  lab: { name: '실내 시료 분석', detail: '전력 −5 · 탐사 +5' },
  repair: { name: '장비 정비', detail: '예산 24P · 전력 −3 · 선택 장비 내구도 최대 +25' },
  reserve: { name: '예비 물자 인출', detail: '예산 42P · 선택 자원 보충', },
  rest: { name: '휴식 및 점검', detail: '추가 소모 없음 · 건강 +3' },
} as const

export interface Settings { seed: string; grade: Grade; difficulty: Difficulty }
export interface Plan {
  policy: keyof typeof policies
  task: keyof typeof tasks
  response: number
  gear: Gear
  supply: Supply
  survey?: number
}
export const defaultPlan: Plan = { policy: 'balanced', task: 'lab', response: -1, gear: 'solar', supply: 'oxygen' }
export type Resources = Record<Metric, number>
export interface History {
  day: number
  event: string
  response: string
  task: string
  policy: string
  resources: Resources
  changes: Resources
  notes: string[]
  science: string
  advanced: string
}
export interface Mission {
  settings: Settings
  budget: number
  network?:boolean
  layout?: (Gear | null)[]
  resources: Resources
  durability: Partial<Record<Gear, number>>
  history: History[]
  status: 'playing' | 'success' | 'failed'
}
const capacity = { oxygen: 110, water: 190, food: 180, power: 75, health: 100, science: 250 }
const initial: Resources = { oxygen: 49, water: 92, food: 133, power: 34, health: 100, science: 0 }
const demand = { oxygen: 17, water: 39, food: 20, power: 29 }
const reserve = { oxygen: 13, water: 24, food: 13, power: 19 }
const metricIds = Object.keys(metrics) as Metric[]
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))
const owns = (object: object, key: unknown): key is string =>
  typeof key === 'string' && Object.hasOwn(object, key)

export function isSettings(value: unknown): value is Settings {
  if (!value || typeof value !== 'object') return false
  const { seed, difficulty, grade } = value as Settings
  return typeof seed === 'string' && seed === seed.trim() && seed.length > 0 && seed.length <= 32
    && owns(difficulties, difficulty) && grades.includes(grade)
}

export function isPlan(value: unknown): value is Plan {
  if (!value || typeof value !== 'object') return false
  const { policy, task, response, gear, supply } = value as Plan
  return owns(policies, policy) && owns(tasks, task) && Number.isInteger(response)
    && gearIds.includes(gear) && supplies.includes(supply) && ((value as Plan).survey === undefined || isPlot((value as Plan).survey))
}

export function createMission(settings: Settings, build: readonly Gear[], layout?: (Gear | null)[]): Mission {
  if (!isSettings(settings) || !Array.isArray(build) || build.some(id => !gearIds.includes(id))
    || new Set(build).size !== build.length) throw new Error('임무 설정 또는 장비 구성이 올바르지 않습니다.')
  if (layout && !validLayout(layout, build)) throw new Error('기지 배치가 올바르지 않습니다.')
  const budget = initialBudget - build.reduce((sum: number, id: Gear) => sum + equipment[id].price, 0)
  if (budget < 0) throw new Error('장비 구매 예산을 초과했습니다.')
  const resources = { ...initial }
  for (const id of supplies) resources[id] = Math.round(initial[id] * difficulties[settings.difficulty].stock)
  return {
    ...(layout ? { layout: [...layout] } : {}), settings: { ...settings }, budget, resources, status: 'playing', history: [],
    durability: Object.fromEntries(build.map(id => [id, 100])),
  }
}

export interface Expansion { turn: number; plot: number; gear: Gear }
export function expandBase(current: Mission, order: Expansion): Mission {
  if (!order || order.turn !== current.history.length || current.status !== 'playing' || !isPlot(order.plot) || !gearIds.includes(order.gear)) throw Error('유효한 건설 명령이 아닙니다.')
  const layout = current.layout ? [...current.layout] : Array.from({length:8}, (_,i) => (Object.keys(current.durability) as Gear[])[i] ?? null)
  if (layout[order.plot] || layout.includes(order.gear)) throw Error('빈 구역에 새 종류의 시설을 지으세요.')
  const budget = current.budget - equipment[order.gear].price
  if (budget < 0) throw Error('시설 건설 예산이 부족합니다.')
  layout[order.plot] = order.gear
  return {...current, layout, budget, durability:{...current.durability,[order.gear]:100}}
}

export const currentIncident = (mission: Mission) => eventSchedule(mission.settings.seed)[mission.history.length]

export function limits(mission: Mission): Resources {
  return { ...capacity, power: capacity.power + Math.round(55 * (mission.durability.battery ?? 0) / 100) }
}

export function runTurn(current: Mission, plan: Plan): Mission {
  if (current.status !== 'playing' || !isPlan(plan)) throw new Error('진행할 수 없는 작전입니다.')
  const incident = currentIncident(current)
  const response = incident?.responses[plan.response]
  if (!response) throw new Error('위기 대응을 선택하세요.')
  if (response.gear && !current.durability[response.gear]) throw new Error('대응에 필요한 장비가 작동하지 않습니다.')
  if (plan.task === 'rover' && !current.durability.rover) throw new Error('작동 가능한 탐사 로봇이 필요합니다.')
  if (plan.task === 'repair' && current.durability[plan.gear] === undefined) throw new Error('구매한 장비를 선택하세요.')
  const budget = current.budget - response.cost - (plan.task === 'repair' ? 24 : plan.task === 'reserve' ? 42 : 0)
  if (budget < 0) throw new Error('대응과 작업에 필요한 예산이 부족합니다.')

  const resources = { ...current.resources }
  const durability = { ...current.durability }
  const notes: string[] = []
  const difficulty = difficulties[current.settings.difficulty]
  const elapsed = current.history.length
  const condition = (gear: Gear) => (durability[gear] ?? 0) / 100
  const wear = (gear: Gear, amount: number) => {
    const level = durability[gear]
    if (level !== undefined) durability[gear] = clamp(level - amount, 100)
  }
  const add = (effect: Effects) => {
    for (const id of metricIds) resources[id] += effect[id] ?? 0
  }

  const solar = incident.sunlight ?? 1
  const solarPlot = current.layout?.indexOf('solar') ?? -1
  const ridgeBonus = solarPlot >= 0 && solarPlot % 4 === 0 ? 5 : 0
  const generation = Math.round((30 + (25 + ridgeBonus) * condition('solar')) * solar + 33 * condition('reactor'))
  resources.power += generation
  notes.push(`발전 +${generation} kWh · 일사량 ${Math.round(solar * 100)}%`)
  const baseLifeSupport = Math.min(1, Math.max(0, resources.power) / 10)
  resources.oxygen += Math.floor(14 * baseLifeSupport)
  resources.water += Math.floor(24 * baseLifeSupport)
  // The 10 kWh for life support is included in the essential power load below.
  const essentialPower = Math.round(demand.power * difficulty.demand)
    + (plan.policy === 'conserve' ? -7 : plan.policy === 'recovery' ? 7 : 0)
  resources.power -= essentialPower
  notes.push(`기본 생명 유지 설비 · 산소 +${Math.floor(14 * baseLifeSupport)} kg · 물 +${Math.floor(24 * baseLifeSupport)} L · 필수 전력 −${essentialPower} kWh`)

  if (incident.wear) wear(incident.wear.gear, incident.wear.loss)
  const impact = { ...incident.impact }
  for (const id of metricIds) {
    const value = impact[id]
    if (value !== undefined && value < 0) {
      const mitigation = id === 'health' && incident.type === 'radiation' ? 1 - 0.5 * condition('shield') : 1
      impact[id] = Math.round(value * difficulty.hazard * mitigation)
    }
  }
  add(impact)
  if (impact.health) notes.push(`현장 환경 · 건강 ${impact.health > 0 ? '+' : '−'}${Math.abs(impact.health)}`)
  for (const id of supplies) {
    const cost = -(response.effects[id] ?? 0)
    if (cost > 0 && resources[id] < cost) throw new Error(`대응에 필요한 ${metrics[id].name}이 부족합니다.`)
  }
  add(response.effects)
  if (plan.task === 'reserve') resources[plan.supply] += reserve[plan.supply]

  function operate(gear: Gear, power: number, water: number, product: Metric, amount: number) {
    if (!condition(gear)) return
    const fraction = Math.min(1, Math.max(0, resources.power) / power, water ? Math.max(0, resources.water) / water : 1)
    const output = Math.floor(amount * fraction * condition(gear))
    if (output > 0) {
      resources.power -= Math.ceil(power * fraction)
      resources.water -= Math.ceil(water * fraction)
      resources[product] += output
    }
    notes.push(`${equipment[gear].name} · ${metrics[product].name} +${output} ${metrics[product].unit}${fraction < 1 ? ' (전력 또는 물 부족)' : ''}`)
  }
  // Reserve the planned task load before secondary equipment draws power.
  const taskPower = { field: 5, rover: 7, lab: 5, repair: 3, reserve: 0, rest: 0 }[plan.task]
  if ((taskPower && resources.power < taskPower) || (plan.task === 'field' && resources.oxygen < 4)) {
    throw new Error('작업에 필요한 전력 또는 산소가 부족합니다. 작업 계획을 조정하세요.')
  }
  resources.power -= taskPower
  if (plan.survey !== undefined) {
    const site = zone(plan.survey)
    const robotic = condition('rover') > 0
    if (resources.power < site.power || (!robotic && resources.oxygen < 2)) throw new Error('현장 출동에 필요한 전력 또는 산소가 부족합니다.')
    add({ power: -site.power, oxygen: robotic ? 0 : -2, water: site.water, science: site.science })
    notes.push(`${plan.survey + 1}구역 ${site.name} · ${robotic ? '탐사차' : '탐사대'} 현장 조사 · 전력 −${site.power} kWh${robotic ? '' : ' · 산소 −2 kg'} · 물 +${site.water} L · 탐사 +${site.science}점`)
  }
  if (plan.task === 'field') add({ oxygen: -4, health: -4, science: 11 })
  if (plan.task === 'lab') add({ science: 5 })
  if (plan.task === 'rover') add({ science: Math.round(8 * condition('rover')) })
  if (plan.task === 'rest') add({ health: 3 })
  if (plan.task === 'repair') wear(plan.gear, -25)

  const pipe = current.network && current.layout && connectedLots(current.layout,'recycler','electrolyzer') && condition('recycler') && condition('electrolyzer')
  const cable = current.network && current.layout && connectedLots(current.layout,'solar','battery') && condition('solar') && condition('battery')
  if(cable && solar>0){
    const recovered=Math.round(2*Math.min(1,solar)*condition('solar')*condition('battery'))
    resources.power+=recovered
    notes.push(`태양광 직결 · 배선 손실 감소로 전력 +${recovered} kWh`)
  }
  if(pipe) notes.push('물 재활용 장치와 산소발생기 직결 · 펌프 가동 전력 최대 2 kWh 절약')
  operate('recycler', pipe ? 6 : 8, 0, 'water', 24)
  operate('electrolyzer', 12, 10, 'oxygen', 9)
  if (elapsed >= 2) operate('greenhouse', 6, 3, 'food', 6)

  const extra = plan.policy === 'conserve' ? -4 : plan.policy === 'recovery' ? 5 : 0
  resources.oxygen -= Math.round(demand.oxygen * difficulty.demand)
  resources.water -= Math.round(demand.water * difficulty.demand) + extra
  resources.food -= Math.round(demand.food * difficulty.demand) + Math.min(3, extra)
  resources.health += plan.policy === 'conserve' ? -3 : plan.policy === 'recovery' ? 7 : 1

  const shortfalls = supplies.filter(id => resources[id] < 0)
  for (const id of shortfalls) {
    const missing = -resources[id]
    const loss = Math.min(70, Math.ceil(11 + 32 * missing / demand[id]))
    resources.health -= loss
    notes.push(`${metrics[id].name} ${missing} ${metrics[id].unit} 부족 · 건강 −${loss}`)
  }
  for (const gear of gearIds) {
    if (gear === 'rover' && plan.task !== 'rover' && response.gear !== 'rover' && plan.survey === undefined) continue
    if (gear === 'greenhouse' && elapsed < 2) continue
    wear(gear, gear === 'reactor' ? 7 : 5)
  }

  const ceilings = limits({ ...current, durability })
  for (const id of metricIds) resources[id] = clamp(resources[id], ceilings[id])
  const day = (elapsed + 1) * daysPerTurn
  const status = resources.health <= 0 ? 'failed' : elapsed + 1 === turns ? 'success' : 'playing'
  const changes = Object.fromEntries(metricIds.map(id => [id, resources[id] - current.resources[id]])) as Resources
  const history = [...current.history, {
    day, event: incident.title, response: response.label, policy: policies[plan.policy].name, task: tasks[plan.task].name,
    resources, changes, notes, science: incident.science, advanced: incident.advanced,
  }]
  return { ...current, budget, resources, durability, history, status }
}

export function score(mission: Mission) {
  const cap = limits(mission)
  const resources = Math.round(supplies.reduce((sum, id) => sum + mission.resources[id] / cap[id], 0) * 15)
  const survival = mission.status === 'success' ? mission.resources.health : 0
  const science = mission.resources.science
  const total = Math.round((resources + survival + science * 2) * difficulties[mission.settings.difficulty].reward)
  return { resources, survival, science, total }
}
