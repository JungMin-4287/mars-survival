import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newWorld, settle } from '../classroom/polar.mjs'
import { roomApi } from '../classroom/rooms.mjs'

test('240 devices join eight rooms and vote once per round with isolated grade results', async () => {
  const records = new Map()
  const env = {
    MISSION_CONTROL_KEY: 'local-test',
    BUCKET: {
      get: async (key) => records.get(key),
      put: async (key, raw, options = {}) => {
        if (options.onlyIf && records.has(key) && options.onlyIf.etagMatches !== records.get(key).etag) return null
        const row = {
          key,
          customMetadata: options.customMetadata,
          etag: crypto.randomUUID(),
          json: async () => JSON.parse(raw),
        }
        records.set(key, row)
        return row
      },
      delete: async (keys) => keys.forEach((k) => records.delete(k)),
      list: async ({ prefix }) => ({ objects: [...records.values()].filter((r) => r.key.startsWith(prefix)) }),
    },
  }
  const request = (route, id, body, code) =>
    roomApi(
      new Request('https://test.example/api/' + route + '/' + id, {
        method: body ? 'POST' : 'GET',
        headers: code ? { 'X-Room-Code': code } : { authorization: 'Bearer local-test' },
        body: body && JSON.stringify(body),
      }),
      env,
    )
  const read = async (id) => (await request('control', id)).json()
  const rooms = await Promise.all(Array.from({ length: 8 }, (_, i) => read('1-' + (i + 1))))
  const students = Array.from({ length: 240 }, (_, i) => ({
    device: i.toString(16).padStart(32, '0'),
    team: 1 + (i % 5),
    room: rooms[Math.floor(i / 30)],
  }))
  await Promise.all(
    students.map(async ({ device, team, room }) =>
      assert.ok(
        (await request('lobby', room.id, { session: 1, device, team, ready: true, alias: '붉은달' }, room.code)).ok,
      ),
    ),
  )
  for (const room of rooms) {
    const joined = (await read(room.id)).seats
    assert.equal(joined.filter((x) => x.ready).length, 30)
    assert.equal(joined.filter((x) => x.team === 1).length, 6)
    assert.ok((await request('control', room.id, { state: 'running', wave: 1, rev: 0, note: '', speed: 1 })).ok)
  }
  assert.equal(records.size, 8)
  const command = (polar, id, round) => request('control', '1-1', { polar, id, round })
  let world = await (await command('new', null, 0)).json()
  for (let round = 0; round < 6; round++) {
    const vote = ({ room, device }) =>
      request(
        'vote',
        room.id,
        { device, session: 1, round, id: world.id, build: round % 5, field: round % 3, unit: round % 2 },
        room.code,
      )
    await Promise.all(students.map(async (s) => assert.equal((await vote(s)).status, 200)))
    assert.equal((await vote(students[0])).status, 409)
    world = await (await command('advance', world.id, round)).json()
    assert.equal(world.round, round + 1)
    assert.ok(world.cities.every((c) => c.ballots === 30))
    assert.equal((await command('advance', world.id, round)).status, 409)
  }
  assert.deepEqual((await read('1-8')).world, world)
  assert.equal((await read('2-1')).world, null)
})
test('dust changes the winner and water is conserved when mining', () => {
  const orders = [[{ build: 0, field: 1, unit: 0 }], [{ build: 0, field: 1, unit: 1 }]]
  const a = settle(newWorld('x'), orders)
  assert.equal(a.cities[0].yield, 15)
  const b = settle(a, orders)
  assert.equal(b.cities[1].yield, 15)
  assert.equal(b.ice[1], 32)
  assert.equal(settle(a, orders, [15]).cities[0].power, b.cities[0].power + 5)
})
