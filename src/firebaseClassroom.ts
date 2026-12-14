import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInAnonymously, signInWithPopup } from 'firebase/auth'
import {
  collection,
  getDocs,
  writeBatch,
  serverTimestamp,
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  runTransaction,
  setDoc,
} from 'firebase/firestore'
import type { Room } from './classroom'

async function connect(role: 'teacher' | 'student') {
  const response = await fetch('/__/firebase/init.json')
  if (!response.ok) throw new Error('Firebase Hosting의 웹 앱 설정을 불러올 수 없습니다.')
  const app = initializeApp(await response.json(), role)
  const auth = getAuth(app)
  await auth.authStateReady()
  return { auth, db: getFirestore(app) }
}
let teacher: ReturnType<typeof connect> | undefined
export async function openTeacher() {
  teacher ??= connect('teacher').catch((error) => {
    teacher = undefined
    throw error
  })
  const { auth, db } = await teacher
  const user = auth.currentUser ?? (await signInWithPopup(auth, new GoogleAuthProvider())).user
  const approved = await getDocFromServer(doc(db, 'teachers', user.uid))
  if (!approved.exists()) throw new Error('교사 승인이 필요합니다. 승인할 UID: ' + user.uid)
  return { db, uid: user.uid }
}
type Command = Pick<Room, 'state' | 'speed' | 'note'> & { rev: number; wave: number }
export async function teacherRoom(id: string, command?: Command) {
  const { db, uid } = await openTeacher()
  if (!/^[1-3]-[1-8]$/.test(id)) throw Error('채널 번호 오류')
  const channel = doc(db, 'teachers', uid, 'channels', id)
  let seatsToClear: ReturnType<typeof doc>[] = []
  if (command?.state === 'running') {
    const channelData = await getDocFromServer(channel)
    const code = channelData.get('code')
    if (code) {
      const ref = doc(db, 'sessions', code)
      const before = (await getDocFromServer(ref)).data()
      if (before?.state === 'waiting')
        seatsToClear = (await getDocs(collection(ref, 'waiting', String(before.session), 'seats'))).docs.map(
          (d) => d.ref,
        )
    }
  }
  const result = await runTransaction(db, async (tx) => {
    const mapping = await tx.get(channel)
    if (!mapping.exists()) {
      if (command) throw Error('채널을 다시 선택하세요.')
      const code = crypto.randomUUID().replaceAll('-', '')
      const initial = { owner: uid, id, state: 'waiting', note: '', speed: 1, rev: 0, session: 1 }
      tx.set(channel, { code })
      tx.set(doc(db, 'sessions', code), initial)
      return { ...initial, code }
    }
    const code = mapping.get('code')
    const ref = doc(db, 'sessions', code)
    const current = (await tx.get(ref)).data()
    if (!current) throw Error('학급 상태를 찾을 수 없습니다.')
    if (!command) return { ...current, code }
    if (current.rev !== command.rev) throw Error('다른 창에서 바뀐 상태입니다. 다시 불러오세요.')
    const next = {
      ...current,
      ...command,
      wave: command.state === 'waiting' ? 0 : command.wave,
      rev: current.rev + 1,
      session: current.session + Number(current.state === 'ended' && command.state === 'waiting'),
    }
    tx.set(ref, next)
    return { ...next, code }
  })
  if (seatsToClear.length) {
    const batch = writeBatch(db)
    for (const ref of seatsToClear) batch.delete(ref)
    await batch.commit().catch(() => {})
  }
  return result
}

let activeStudent: Awaited<ReturnType<typeof connect>> | undefined
export async function contributeSurvey(code: string, session: number, plot: number, defense = false) {
  if (!activeStudent) throw Error('학급 연결을 확인하세요.')
  await setDoc(
    doc(activeStudent.db, 'sessions', code, 'atlas', String(session)),
    { [defense ? 'd' + plot : plot]: true },
    { merge: true },
  )
}
export async function studentChannel(id: string, code: string, changed: (room: Room | null) => void) {
  if (!/^[0-9a-f]{32}$/.test(code)) throw Error('잘못된 참여 코드')
  activeStudent = await connect('student')
  const { auth, db } = activeStudent
  if (!auth.currentUser) await signInAnonymously(auth)
  const ref = doc(db, 'sessions', code)
  const decode = (value: unknown): Room => {
    const room = value as Room | undefined
    if (!room || room.id !== id) throw Error('학급이 일치하지 않습니다.')
    return room
  }
  const read = async () => decode((await getDocFromServer(ref)).data())
  let atlasSession = 0
  let stopAtlas: (() => void) | undefined
  let surveyed: number[] = [],
    defenses: number[] = []
  let current: Room | null = null
  onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snapshot) => {
      try {
        current = snapshot.metadata.fromCache ? null : decode(snapshot.data())
        if (current && atlasSession !== current.session) {
          stopAtlas?.()
          atlasSession = current.session
          surveyed = []
          defenses = []
          stopAtlas = onSnapshot(
            doc(ref, 'atlas', String(atlasSession)),
            { includeMetadataChanges: true },
            (atlas) => {
              if (atlas.metadata.hasPendingWrites) return
              const marks = Object.keys(atlas.data() ?? {})
              surveyed = marks.filter((k) => /^[0-7]$/.test(k)).map(Number)
              defenses = marks.filter((k) => /^d([0-9]|[1-3][0-9]|4[0-4])$/.test(k)).map((k) => Number(k.slice(1)))
              if (current) changed({ ...current, surveyed, defenses })
            },
            () => {},
          )
        }
        changed(current ? { ...current, surveyed, defenses } : null)
      } catch {
        changed(null)
      }
    },
    () => changed(null),
  )
  return async () => ({ ...(await read()), surveyed, defenses })
}

export async function observeDefenses(code: string, session: number, show: (ids: number[] | null) => void) {
  const { db } = await openTeacher()
  return onSnapshot(
    doc(db, 'sessions', code, 'atlas', String(session)),
    (snap) => {
      show(
        Object.keys(snap.data() ?? {})
          .filter((k) => /^d([0-9]|[1-3][0-9]|4[0-4])$/.test(k))
          .map((k) => Number(k.slice(1))),
      )
    },
    () => show(null),
  )
}

export async function reportSeat(code: string, session: number, seat: { team: number; alias: string; ready: boolean }) {
  if (!activeStudent?.auth.currentUser) throw Error('학생 인증 대기')
  const { db, auth } = activeStudent
  return setDoc(doc(db, 'sessions', code, 'waiting', String(session), 'seats', auth.currentUser!.uid), {
    ...seat,
    seen: serverTimestamp(),
  })
}
export async function watchSeats(code: string, session: number, show: (seats: unknown[] | null) => void) {
  const { db } = await openTeacher()
  return onSnapshot(
    collection(db, 'sessions', code, 'waiting', String(session), 'seats'),
    (snapshot) => {
      show(snapshot.docs.map((doc) => ({ ...doc.data(), seen: doc.get('seen').toMillis() })))
    },
    () => show(null),
  )
}

export async function getSeats(code: string, session: number) {
  const { db } = await openTeacher()
  const rows = await getDocs(collection(db, 'sessions', code, 'waiting', String(session), 'seats'))
  return rows.docs.map((d) => ({ ...d.data(), seen: d.get('seen').toMillis() }))
}

import { newWorld, settle, type Vote, type World } from '../classroom/polar.mjs'
export async function votePolar(code: string, ballot: Vote & { id: string; round: number; session: number }) {
  if (!activeStudent?.auth.currentUser) throw Error('인증 대기')
  const { auth, db } = activeStudent
  await setDoc(
    doc(db, 'sessions', code, 'elections', ballot.id + '-' + ballot.round, 'votes', auth.currentUser!.uid),
    ballot,
  )
}
export async function gradeWorld(
  grade: string,
  action: { polar: 'new' | 'advance'; id: string | null; round: number },
) {
  const { db } = await openTeacher()
  const rows = await Promise.all(Array.from({ length: 8 }, (_, i) => teacherRoom(grade + '-' + (i + 1))))
  const refs = rows.map((row) => doc(db, 'sessions', row.code))
  const first = (await getDocFromServer(refs[0])).get('world') as World | undefined
  if ((first?.id ?? null) !== action.id || (first?.round ?? 0) !== action.round)
    throw Error('학년 현황을 다시 확인하세요.')
  let next: World
  if (action.polar === 'new') next = newWorld(crypto.randomUUID())
  else {
    if (!first) throw Error('공동 세계를 먼저 여세요.')
    const orders = await Promise.all(
      refs.map(async (ref) => {
        const result = await getDocs(collection(ref, 'elections', first.id + '-' + first.round, 'votes'))
        return result.docs.map((v) => v.data() as Vote)
      }),
    )
    const protection = await Promise.all(
      refs.map(async (ref) => {
        const data = (await getDocFromServer(ref)).data()!
        const atlas = await getDocFromServer(doc(ref, 'atlas', String(data.session)))
        return Object.keys(atlas.data() ?? {}).filter(
          (k) => k.startsWith('d') && Math.floor(Number(k.slice(1)) / 15) + 1 === data.wave,
        ).length
      }),
    )
    next = settle(first, orders, protection)
  }
  await runTransaction(db, async (tx) => {
    const all = await Promise.all(refs.map((ref) => tx.get(ref)))
    for (const value of all) {
      const data = value.data()!
      if ((data.world?.id ?? null) !== action.id || (data.world?.round ?? 0) !== action.round)
        throw Error('진행 상태가 바뀌었습니다.')
      tx.update(value.ref, { world: next, rev: data.rev + 1 })
    }
  })
  return next
}
