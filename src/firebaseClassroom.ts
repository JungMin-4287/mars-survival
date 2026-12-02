import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInAnonymously, signInWithPopup } from 'firebase/auth'
import { doc, getDocFromServer, getFirestore, onSnapshot, runTransaction, setDoc } from 'firebase/firestore'
import type { Room } from './classroom'

async function connect(role: 'teacher' | 'student') {
  const response = await fetch('/__/firebase/init.json')
  if (!response.ok) throw new Error('Firebase Hosting의 웹 앱 설정을 불러올 수 없습니다.')
  const app = initializeApp(await response.json(), role)
  const auth = getAuth(app)
  await auth.authStateReady()
  return {auth, db:getFirestore(app)}
}
let teacher: ReturnType<typeof connect> | undefined
export async function openTeacher() {
  teacher ??= connect('teacher').catch(error => { teacher=undefined; throw error })
  const {auth,db}=await teacher
  const user=auth.currentUser ?? (await signInWithPopup(auth,new GoogleAuthProvider())).user
  const approved=await getDocFromServer(doc(db,'teachers',user.uid))
  if (!approved.exists()) throw new Error('교사 승인이 필요합니다. 승인할 UID: '+user.uid)
  return {db,uid:user.uid}
}
type Command = Pick<Room,'state'|'speed'|'note'> & {rev:number}
export async function teacherRoom(id:string, command?:Command) {
  const {db,uid}=await openTeacher()
  if (!/^[1-3]-[1-7]$/.test(id)) throw Error('채널 번호 오류')
  const channel=doc(db,'teachers',uid,'channels',id)
  return runTransaction(db,async tx=>{
    const mapping=await tx.get(channel)
    if (!mapping.exists()) {
      if (command) throw Error('채널을 다시 선택하세요.')
      const code=crypto.randomUUID().replaceAll('-','')
      const initial={owner:uid,id,state:'waiting',note:'',speed:1,rev:0,session:1}
      tx.set(channel,{code})
      tx.set(doc(db,'sessions',code),initial)
      return {...initial,code}
    }
    const code=mapping.get('code')
    const ref=doc(db,'sessions',code)
    const current=(await tx.get(ref)).data()
    if (!current) throw Error('학급 상태를 찾을 수 없습니다.')
    if (!command) return {...current,code}
    if (current.rev!==command.rev) throw Error('다른 창에서 바뀐 상태입니다. 다시 불러오세요.')
    const next={...current,...command,rev:current.rev+1,session:current.session+Number(current.state==='ended' && command.state==='waiting')}
    tx.set(ref,next)
    return {...next,code}
  })
}

let activeStudent: Awaited<ReturnType<typeof connect>> | undefined
export async function contributeSurvey(code:string, session:number, plot:number) {
  if (!activeStudent) throw Error('학급 연결을 확인하세요.')
  await setDoc(doc(activeStudent.db,'sessions',code,'atlas',String(session)),{[plot]:true},{merge:true})
}
export async function studentChannel(id:string,code:string,changed:(room:Room|null)=>void) {
  if (!/^[0-9a-f]{32}$/.test(code)) throw Error('잘못된 참여 코드')
  activeStudent=await connect('student')
  const {auth,db}=activeStudent
  if (!auth.currentUser) await signInAnonymously(auth)
  const ref=doc(db,'sessions',code)
  const decode=(value:unknown):Room=>{
    const room=value as Room | undefined
    if (!room || room.id!==id) throw Error('학급이 일치하지 않습니다.')
    return room
  }
  const read=async()=>decode((await getDocFromServer(ref)).data())
  let atlasSession = 0
  let stopAtlas: (()=>void) | undefined
  let surveyed: number[] = []
  let current: Room | null = null
  onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
    try {
      current = snapshot.metadata.fromCache ? null : decode(snapshot.data())
      if (current && atlasSession !== current.session) {
        stopAtlas?.()
        atlasSession = current.session
        surveyed = []
        stopAtlas = onSnapshot(doc(ref,'atlas',String(atlasSession)), atlas=>{
          surveyed = Object.keys(atlas.data() ?? {}).map(Number)
          if (current) changed({...current,surveyed})
        },()=>{})
      }
      changed(current ? {...current,surveyed} : null)
    }
    catch { changed(null) }
  },()=>changed(null))
  return async()=>({...await read(),surveyed})
}
