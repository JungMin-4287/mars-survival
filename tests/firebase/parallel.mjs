import { readFile } from 'node:fs/promises'
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing'
import { doc, onSnapshot, setDoc, updateDoc, getDoc, writeBatch } from 'firebase/firestore'
import assert from 'node:assert/strict'
import { test } from 'node:test'

// The emulator injects identities. This measures subscription fan-out, not Firebase Auth or hosting.
test(
  '8 classrooms subscribe to control and defense events without leaking between channels',
  { timeout: 150000 },
  async () => {
    const env = await initializeTestEnvironment({
      projectId: 'demo-mission-mars',
      firestore: { rules: await readFile('firestore.rules', 'utf8') },
    })
    const stops = []
    try {
      const ctx = env.authenticatedContext('lead', { firebase: { sign_in_provider: 'google.com' } }).firestore()
      const size = Number(process.env.MARS_PER_ROOM ?? 5)
      const paths = Array.from({ length: 8 }, (_, i) => 'sessions/' + (i + 1).toString(16).repeat(32))
      await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'teachers/lead'), { approved: true }))
      const batch = writeBatch(ctx)
      paths.forEach((p, i) => {
        const id = '2-' + (i + 1)
        batch.set(doc(ctx, 'teachers/lead/channels/' + id), { code: p.slice(9) })
        batch.set(doc(ctx, p), { owner: 'lead', id, state: 'waiting', speed: 1, note: '', session: 1, rev: 0 })
      })
      await batch.commit()
      const clients = Array.from({ length: 8 * size }, (_, i) => ({
        db: env.authenticatedContext('team' + i, { firebase: { sign_in_provider: 'anonymous' } }).firestore(),
        path: paths[i % 8],
        index: i % 8,
        state: null,
        marks: null,
      }))
      let failure
      for (const client of clients) {
        for (const [key, suffix] of [
          ['state', ''],
          ['marks', '/atlas/1'],
        ]) {
          stops.push(
            onSnapshot(
              doc(client.db, client.path + suffix),
              { includeMetadataChanges: true },
              (snap) => {
                if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) client[key] = snap.data() ?? {}
              },
              (err) => {
                failure = err
              },
            ),
          )
        }
      }
      const check = async (fn) => {
        const until = Date.now() + 60000
        while (!clients.every(fn)) {
          if (failure) throw failure
          if (Date.now() > until) throw Error('Unconfirmed snapshots: ' + clients.filter((c) => !fn(c)).length)
          await new Promise((resolve) => setTimeout(resolve, 40))
        }
      }
      await check((c) => c.state?.state === 'waiting' && c.marks !== null)
      const start = Date.now()
      await Promise.all(paths.map((p) => updateDoc(doc(ctx, p), { state: 'running', rev: 1, wave: 1 })))
      await check((c) => c.state.state === 'running')
      const elapsed = Date.now() - start
      await Promise.all(
        clients
          .slice(0, 8)
          .map((c) => setDoc(doc(c.db, c.path + '/atlas/1'), { ['d' + (c.index % 5)]: true }, { merge: true })),
      )
      await check((c) => c.marks['d' + (c.index % 5)])
      assert.ok(clients.every((c) => Object.keys(c.marks).length === 1))
      for (let i = 1; i < 15; i++) {
        await Promise.all(
          clients
            .slice(8 * (i % size), 8 * (i % size) + 8)
            .map((c) =>
              setDoc(doc(c.db, c.path + '/atlas/1'), { ['d' + (((c.index % 5) + i) % 15)]: true }, { merge: true }),
            ),
        )
      }
      await check((c) => Object.keys(c.marks).length === 15)
      const atlas = doc(clients[0].db, paths[0] + '/atlas/1')
      assert.equal(Object.keys((await getDoc(doc(ctx, paths[0] + '/atlas/1'))).data()).length, 15)
      await assertFails(setDoc(atlas, { d15: true }, { merge: true }))
      await assertFails(setDoc(atlas, { d0: false }, { merge: true }))
      await updateDoc(doc(ctx, paths[0]), { state: 'paused', rev: 2 })
      await check((c) => c.state.state === (c.index === 0 ? 'paused' : 'running'))
      await assertFails(setDoc(atlas, { 0: true }, { merge: true }))
      console.log(clients.length + ' clients, ' + stops.length + ' subscriptions, start fan-out ' + elapsed + ' ms')
    } finally {
      for (const stop of stops) stop()
      await env.cleanup()
    }
  },
)
