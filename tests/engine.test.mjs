import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gearIds, supplies } from '../src/catalog.ts'
import { createMission, currentIncident, defaultPlan, limits, runTurn, score } from '../src/engine.ts'
import { eventSchedule, incidents } from '../src/events.ts'
import { LocalMissionRepository, replay } from '../src/storage.ts'

const settings = { seed: 'ARES-2050', difficulty: 'standard', grade: 2 }
const powerBuild = ['reactor', 'recycler', 'rover', 'battery']
const solarBuild = ['solar', 'recycler', 'rover', 'shield']
const choose = (mission, options) => {
  const candidates = currentIncident(mission).responses.flatMap((_, response) => options.map(option => ({ ...defaultPlan, ...option, response })))
  const outcomes = candidates.flatMap(plan => {
    try { return [{ plan, mission: runTurn(mission, plan) }] } catch { return [] }
  })
  assert.ok(outcomes.length, 'At least one affordable plan must remain: ' + currentIncident(mission).id)
  return outcomes.sort((a, b) => rating(b.mission) - rating(a.mission))[0]
}
const rating = mission => mission.resources.health * 2.3 + mission.resources.science
  + mission.resources.water * .2 + mission.resources.food * .5
  + mission.resources.oxygen * .52 + mission.resources.power * .28 + mission.budget * .045
function campaign(config, equipment, options) {
  let mission = createMission(config, equipment)
  const plans = []
  while (mission.status === 'playing') {
    const next = choose(mission, options(mission))
    mission = next.mission
    plans.push(next.plan)
  }
  return { mission, record: { version: 1, settings: config, equipment, plans } }
}

test('same seed reproduces six unique events and the complete command replay', () => {
  assert.deepEqual(eventSchedule(settings.seed), eventSchedule(settings.seed))
  assert.notDeepEqual(eventSchedule('other'), eventSchedule(settings.seed))
  assert.equal(new Set(eventSchedule(settings.seed).map(event => event.id)).size, 6)
  const { mission, record } = campaign(settings, powerBuild, () => [{ task: 'rover' }, { task: 'rest' }])
  assert.deepEqual(replay(JSON.parse(JSON.stringify(record))), mission)
  assert.equal(mission.status, 'success')
  assert.equal(mission.history.at(-1).day, 30)
})

test('all incident types can be reached, with a free fallback and distinct outcomes', () => {
  assert.ok(incidents.length >= 30)
  assert.equal(new Set(incidents.map(event => event.id)).size, incidents.length)
  const observed = new Set()
  for (let number = 0; number < 200 && observed.size < incidents.length; number++) {
    const mission = createMission({ ...settings, seed: 'event-' + number }, [])
    const incident = currentIncident(mission)
    if (observed.has(incident.id)) continue
    observed.add(incident.id)
    assert.ok(incident.responses.length >= 2 && incident.responses.length <= 4)
    assert.ok(incident.science && incident.observation && incident.advanced)
    const stressed = { ...mission, budget: 0, resources: { oxygen: 0, water: 0, food: 0, power: 0, health: 1, science: 0 } }
    assert.ok(incident.responses.some((_, response) => {
      try { runTurn(stressed, { ...defaultPlan, task: 'rest', policy: 'conserve', response }); return true } catch { return false }
    }), incident.id + ' has an emergency route')
    const next = choose(mission, [{ task: 'lab' }, { task: 'rest' }]).mission
    assert.equal(next.history[0].event, incident.title)
  }
  assert.equal(observed.size, incidents.length)
})

test('purchases and run-time costs are bounded and command validation is strict', () => {
  assert.throws(() => createMission(settings, gearIds), /예산/)
  assert.throws(() => createMission(settings, ['solar', 'solar']), /구성/)
  assert.throws(() => createMission({ ...settings, difficulty: 'toString' }, []), /설정/)
  const mission = createMission(settings, ['reactor', 'recycler', 'battery', 'rover'])
  assert.throws(() => runTurn({ ...mission, budget: 0 }, { ...defaultPlan, response: 0, task: 'reserve' }), /예산/)
  assert.throws(() => runTurn(mission, { ...defaultPlan, response: 100 }), /선택/)
  assert.throws(() => replay({ version: 2 }), /저장/)
})

function findSeed(id) {
  for (let number = 0; number < 2000; number++) {
    const seed = 'lab-' + number
    if (eventSchedule(seed)[0].id === id) return seed
  }
  throw new Error('Missing incident ' + id)
}

test('electrolysis is limited by energy, improved by power equipment and consumes water', () => {
  const config = { ...settings, seed: findSeed('global-dust') }
  const plan = { ...defaultPlan, response: 0, task: 'rest' }
  const powerless = createMission(config, ['electrolyzer'])
  powerless.resources.power = 0
  const weak = runTurn(powerless, plan)
  assert.match(weak.history[0].notes.join(' '), /산소발생기 · 산소 \+0/)
  assert.throws(() => runTurn(powerless, { ...plan, task: 'lab' }), /전력/)
  const supplied = createMission(config, ['electrolyzer', 'reactor'])
  const baseline = createMission(config, ['reactor'])
  const withDevice = runTurn(supplied, plan)
  const withoutDevice = runTurn(baseline, plan)
  assert.equal(withDevice.resources.oxygen - withoutDevice.resources.oxygen, 9)
  assert.equal(withDevice.resources.water - withoutDevice.resources.water, -10)
  assert.equal(withDevice.resources.power - withoutDevice.resources.power, -12)
})

test('battery capacity, radiation shielding, wear, and repair affect the simulation', () => {
  const config = { ...settings, seed: findSeed('solar-particles') }
  const baseline = createMission(config, [])
  const enhanced = createMission(config, ['shield', 'battery', 'rover'])
  assert.equal(limits(enhanced).power - limits(baseline).power, 55)
  const plan = { ...defaultPlan, response: 0, task: 'lab' }
  assert.ok(runTurn(enhanced, plan).resources.health > runTurn(baseline, plan).resources.health)
  enhanced.durability.rover = 0
  assert.throws(() => runTurn(enhanced, { ...plan, task: 'rover' }), /로봇/)
  assert.equal(runTurn(enhanced, { ...plan, task: 'repair', gear: 'rover' }).durability.rover, 25)
})

test('failure ends the mission and remains visible after replay; a fresh mission resets it', () => {
  const config = { ...settings, seed: findSeed('global-dust'), difficulty: 'advanced' }
  const { mission, record } = campaign(config, [], () => [{ task: 'rest', policy: 'recovery' }])
  assert.equal(mission.status, 'failed')
  assert.ok(mission.history.length < 6)
  assert.equal(replay(record).status, 'failed')
  assert.throws(() => runTurn(mission, record.plans[0]), /진행/)
  assert.equal(score(mission).survival, 0)
  assert.equal(createMission(config, []).resources.health, 100)
})

test('multiple equipment strategies are viable across seeds and all resource ranges hold', () => {
  const totals = new Map()
  const strategies = [
    { build: powerBuild, options: () => [{ task: 'rover' }, { task: 'rest' }, { task: 'rest', policy: 'conserve' }] },
    { build: solarBuild, options: () => [{ task: 'field' }, { task: 'lab' }, { task: 'rest', policy: 'conserve' }] },
  ]
  for (const difficulty of ['training', 'standard', 'advanced']) {
    for (const strategy of strategies) {
      let successes = 0
      for (let number = 0; number < 24; number++) {
        const { mission, record } = campaign({ seed: 'class-' + number, grade: 3, difficulty }, strategy.build, strategy.options)
        if (mission.status === 'success') successes++
        let state = createMission(record.settings, record.equipment)
        for (const plan of record.plans) {
          state = runTurn(state, plan)
          assert.ok(state.budget >= 0 && state.budget <= 1000)
          const caps = limits(state)
          for (const [id, value] of Object.entries(state.resources)) {
            assert.ok(Number.isInteger(value) && value >= 0 && value <= caps[id])
          }
          assert.ok(Object.values(state.durability).every(value => value >= 0 && value <= 100))
        }
        const outcome = score(mission)
        if (number === 0 && difficulty === 'standard') totals.set(strategy.build[0], outcome.total)
        assert.ok(outcome.resources >= 0 && outcome.resources <= 60)
        const multiplier = { training: 1, standard: 1.1, advanced: 1.2 }[difficulty]
        assert.equal(outcome.total, Math.round((outcome.resources + outcome.survival + outcome.science * 2) * multiplier))
        assert.ok(supplies.every(id => id in mission.resources))
      }
      console.log(difficulty, strategy.build.join('/'), successes + '/24 completed')
      assert.ok(successes >= (difficulty === 'advanced' ? 15 : 22))
    }
  }
  assert.notEqual(totals.get('reactor'), totals.get('solar'))
})

test('local adapter persists, restores and clears a versioned mission', async () => {
  const values = new Map()
  const repository = new LocalMissionRepository(() => ({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }))
  const { record } = campaign(settings, powerBuild, () => [{ task: 'rest' }])
  assert.equal(await repository.load(), null)
  await repository.save(record)
  assert.deepEqual(await repository.load(), record)
  await repository.clear()
  assert.equal(await repository.load(), null)
})

test('field layout and one survey per turn affect output and survive replay', () => {
  const layout = ['solar',null,null,null,null,null,null,null]
  const lowland = [null,'solar',null,null,null,null,null,null]
  const plan = {...defaultPlan,task:'rest',response:0}
  const start = createMission(settings,['solar'],layout)
  const ice = runTurn(start,{...plan,survey:1})
  const plain = runTurn(start,plan)
  assert.ok(ice.resources.water > plain.resources.water)
  assert.ok(ice.resources.science > plain.resources.science)
  assert.ok(ice.resources.power < plain.resources.power)
  assert.ok(ice.resources.oxygen < plain.resources.oxygen)
  assert.ok(plain.resources.power >= runTurn(createMission(settings,['solar'],lowland),plan).resources.power)
  assert.deepEqual(replay({version:1,settings,equipment:['solar'],layout,plans:[{...plan,survey:1}]}),ice)
  assert.throws(()=>runTurn(start,{...plan,survey:8}))
  assert.throws(()=>createMission(settings,['solar'],Array(8).fill(null)))
})

test('only a unique delivery in the current turn credits each resource; reload preserves the stock', () => {
  const record={version:1,settings,equipment:[],plans:[],deliveries:[{turn:0,job:0},{turn:0,job:1},{turn:0,job:2}]}
  const baseline=createMission(settings,[])
  const result=replay(record)
  assert.equal(result.resources.water,baseline.resources.water+8)
  assert.equal(result.resources.science,baseline.resources.science+6)
  assert.equal(result.resources.power,baseline.resources.power+9)
  assert.throws(()=>replay({...record,deliveries:[...record.deliveries,{turn:0,job:0}]}))
  assert.throws(()=>replay({...record,deliveries:[{turn:1,job:2}]}))
})

test('adjoining utility buildings save power on new bases and preserve legacy replays',()=>{
  const equipment=['recycler','electrolyzer']
  const layout=[...equipment,...Array(6).fill(null)]
  const original={version:1,settings,equipment,layout,plans:[{...defaultPlan,task:'rest',response:0}]}
  const before=replay(original)
  const connected=replay({...original,network:true})
  const separate=replay({...original,network:true,layout:['recycler',null,'electrolyzer',null,null,null,null,null]})
  assert.equal(connected.resources.power,before.resources.power+2)
  assert.equal(separate.resources.power,before.resources.power)
})
