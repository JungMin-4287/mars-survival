export const roomId = new URLSearchParams(location.search).get('room')
export interface Room { id:string; state:'waiting'|'running'|'paused'|'ended'; speed:number; note:string; session:number; surveyed?:number[] }
export let room: Room | null = null
export let connected = false
export const firebaseHosted = /\.(web\.app|firebaseapp\.com)$/.test(location.hostname)
let firebaseReader: Promise<() => Promise<Room>> | undefined
let request: Promise<void> | undefined
const banner = document.createElement('aside')
const label = document.createElement('strong')
const notice = document.createElement('span')
const practice = document.createElement('a')
practice.href = './'
practice.textContent = '개인 연습으로 이동'
banner.className = 'class-banner'
banner.setAttribute('aria-live','polite')
banner.append(label,notice,practice)
const states = {waiting:'선생님의 시작을 기다리는 중',running:'수업 진행 중',paused:'선생님이 수업을 잠시 멈췄습니다',ended:'수업이 종료되었습니다'}
async function read() {
  if (roomId === null) return
  if (!banner.isConnected) document.body.prepend(banner)
  try {
    if (!/^[1-3]-[1-7]$/.test(roomId)) throw Error()
    if (firebaseHosted) {
      firebaseReader ??= import('./firebaseClassroom').then(m=>m.studentChannel(roomId,location.hash.slice(1),apply)).catch(error=>{firebaseReader=undefined;throw error})
      apply(await (await firebaseReader)())
    } else {
      const response = await fetch('/api/room/'+roomId,{headers:{'X-Room-Code':location.hash.slice(1)},cache:'no-store',signal:AbortSignal.timeout(4500)})
      if (!response.ok) throw Error()
      apply(await response.json())
    }
  } catch { apply(null) }
}
function apply(updated:Room|null) {
  const app = document.querySelector<HTMLElement>('#app')!
  if (updated && roomId) {
    if (room && updated.session!==room.session) {location.reload();return}
    const previousAtlas = room?.surveyed?.join(',')
    room=updated
    if (previousAtlas !== room.surveyed?.join(',')) document.dispatchEvent(new Event('mars-atlas'))
    connected=true
    label.textContent=roomId[0]+'학년 '+roomId[2]+'반 · '+states[room.state]
    notice.textContent=room.note
  } else {
    connected=false
    label.textContent='학급 연결 대기 · 선생님의 참여 링크와 인터넷 연결을 확인하세요.'
    notice.textContent=''
  }
  app.inert=!connected || room?.state!=='running'
  document.body.classList.toggle('class-held',app.inert)
}
export function syncRoom() {
  if (!request) request=read().finally(()=>{request=undefined})
  return request
}

export async function shareSurvey(plot:number) {
  if (!roomId || !connected || !room || room.state !== 'running') return
  if (firebaseHosted) {
    const {contributeSurvey} = await import('./firebaseClassroom')
    await contributeSurvey(location.hash.slice(1), room.session, plot)
    return
  }
  const session = room.session
  for (let attempt=0; attempt<3; attempt++) {
    const response = await fetch('/api/survey/'+roomId,{method:'POST',headers:{'Content-Type':'application/json','X-Room-Code':location.hash.slice(1)},body:JSON.stringify({plot,session}),signal:AbortSignal.timeout(4500)})
    if (response.ok) {apply(await response.json());return}
    if (response.status!==409) break
  }
  throw Error('학급 탐사 지도 전송을 다시 시도하세요.')
}
