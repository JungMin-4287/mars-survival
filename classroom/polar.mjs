// Identical deterministic rules in practice, teacher client and the Dots worker.
export const buildings = ['태양광 단지', '물 순환소', '가압 온실', '차폐 거주동', '로봇 공장']
export const climate = ['백야', '먼지 폭풍', '태양 입자 폭풍', '맑은 하늘', '한파', '먼지 폭풍']
export const iceFields = ['오로라', '보레알', '폴라리스']
export function newWorld(id) {
  return {
    id,
    round: 0,
    ice: [50, 62, 50],
    cities: Array.from({ length: 8 }, () => ({
      levels: [0, 0, 0, 0, 0],
      water: 24,
      power: 36,
      people: 12,
      food: 20,
      score: 0,
      active: false,
      build: -1,
      field: -1,
      unit: -1,
      force: 0,
      yield: 0,
      ballots: 0,
      defense: 0,
    })),
  }
}
export const validVote = (v) =>
  !!v &&
  Number.isInteger(v.build) &&
  v.build >= 0 &&
  v.build < 5 &&
  Number.isInteger(v.field) &&
  v.field >= 0 &&
  v.field < 3 &&
  Number.isInteger(v.unit) &&
  v.unit >= 0 &&
  v.unit < 3
function majority(votes, field, count) {
  const values = Array(count).fill(0)
  for (const vote of votes) values[vote[field]]++
  return values.indexOf(Math.max(...values))
}
export function settle(world, orders, protection = []) {
  if (world.round >= 6) throw Error('30일 작전이 끝났습니다.')
  const next = structuredClone(world),
    day = world.round
  const dust = day === 1 || day === 5
  next.round++
  for (const [i, city] of next.cities.entries()) {
    const votes = (orders[i] ?? []).filter(validVote)
    city.ballots = votes.length
    city.build = -1
    city.field = -1
    city.unit = -1
    city.force = 0
    city.yield = 0
    if (!votes.length && !city.active) continue
    city.active = true
    if (!city.people) continue
    city.defense = Math.min(15, Math.max(0, protection[i] ?? 0))
    if (votes.length) {
      city.build = majority(votes, 'build', 5)
      city.levels[city.build]++
      city.field = majority(votes, 'field', 3)
      city.unit = majority(votes, 'unit', 3)
    }
    const [solar, , green, shield, factory] = city.levels
    city.power = Math.max(
      0,
      city.power +
        Math.round((16 + solar * 10) * (dust ? 0.35 : 1)) -
        10 -
        (day === 4 ? 9 : 0) +
        Math.floor(city.defense / 3),
    )
    if (day === 2) city.people = Math.max(0, city.people - Math.max(0, 3 - shield * 2 - Math.floor(city.defense / 5)))
    const growing = Math.min(green, Math.floor(city.power / 3), Math.floor(city.water / 2))
    city.power -= 3 * growing
    city.water -= 2 * growing
    city.food += 4 * growing + 2
    if (city.unit >= 0 && city.unit < 2 && city.people) {
      const cost = city.unit === 0 ? 4 : 7
      if (city.power >= cost && world.ice[city.field]) {
        city.power -= cost
        // Rotorcraft lose optical navigation performance in airborne dust.
        city.force = (city.unit === 0 ? (dust ? 1 : 5) : 4) + factory * 2
      }
    }
  }
  for (let mine = 0; mine < 3; mine++) {
    const visitors = next.cities.filter((c) => c.field === mine && c.force > 0)
    if (!visitors.length) continue
    const highest = Math.max(...visitors.map((c) => c.force))
    const leaders = visitors.filter((c) => c.force === highest)
    const share = Math.floor(Math.min(next.ice[mine], mine === 1 ? 15 : 12) / leaders.length)
    for (const c of leaders) {
      // Melting and purification cost energy. No passive production without power.
      c.yield = Math.min(share, Math.floor(c.power / 2) * 3)
      c.power -= Math.ceil(c.yield / 3) * 2
      c.water += c.yield
      next.ice[mine] -= c.yield
    }
  }
  for (const c of next.cities) {
    if (!c.active || !c.people) continue
    const demand = Math.ceil(c.people / 3)
    c.water -= Math.max(1, demand - 2 * c.levels[1])
    c.food -= demand
    if (c.food < 0 || c.water < 0 || c.power === 0) c.people = Math.max(0, c.people - 3)
    else if (c.food >= 4 && c.water >= 5) c.people = Math.min(14 + 4 * c.levels[3], c.people + 2)
    c.water = Math.max(0, c.water)
    c.food = Math.max(0, c.food)
    const variety = c.levels.filter((n) => n > 0).length
    c.score = Math.max(
      0,
      c.people * 6 +
        variety * 10 +
        Math.min(c.water, 25) +
        Math.min(c.power, 25) +
        Math.min(c.food, 25) +
        c.levels[2] * 4,
    )
    if (!c.people) c.score = 0
  }
  return next
}
