import type { Room } from './classroom'
export const teams = ['발전', '전력망', '급수', '거주', '온실']
export let team = 0
let ready = false,
  alias = '',
  timer = 0,
  pending = false,
  dirty = false
let current: Room | undefined,
  hosted = false,
  device = ''
const panel = document.createElement('main')
panel.id = 'lobby'
const status = () => panel.querySelector<HTMLElement>('[role=status]')!
function paint() {
  panel
    .querySelectorAll<HTMLButtonElement>('[data-team]')
    .forEach((b) => b.setAttribute('aria-pressed', String(team === Number(b.dataset.team))))
  const button = panel.querySelector<HTMLButtonElement>('#ready')!
  button.disabled = !team || !/^[가-힣a-zA-Z]{2,10}$/.test(alias)
  button.textContent = ready ? '준비 취소' : '준비 완료'
}
async function send() {
  if (!current) return
  if (pending) {
    dirty = true
    return
  }
  pending = true
  const state = { alias: /^[가-힣a-zA-Z]{2,10}$/.test(alias) ? alias : '', team, ready },
    code = location.hash.slice(1)
  try {
    if (hosted) {
      const { reportSeat } = await import('./firebaseClassroom')
      await reportSeat(code, current.session, state)
    } else {
      const result = await fetch('/api/lobby/' + current.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Room-Code': code },
        body: JSON.stringify({ ...state, session: current.session, device }),
        signal: AbortSignal.timeout(8000),
      })
      if (!result.ok) throw Error()
    }
    if (!dirty)
      status().textContent = ready
        ? '준비 완료 · 선생님이 시작하면 자동으로 입장합니다.'
        : '접속 확인 · 맡을 팀을 선택한 뒤 준비 완료를 누르세요.'
  } catch {
    status().textContent = '연결 확인 중 · 준비 상태를 다시 전송합니다.'
  } finally {
    pending = false
    if (dirty) {
      dirty = false
      void send()
    }
  }
}
export function lobby(room: Room | null, firebase: boolean) {
  if (!room || room.state !== 'waiting') {
    panel.remove()
    current = undefined
    clearInterval(timer)
    return
  }
  if (panel.isConnected) return
  current = room
  hosted = firebase
  const key = 'ares-seat-' + room.id + '-' + room.session
  device = crypto.randomUUID().replaceAll('-', '')
  try {
    device = localStorage.getItem(key) ?? device
    localStorage.setItem(key, device)
    team = Number(sessionStorage.getItem(key + '-team')) || 0
    alias = sessionStorage.getItem(key + '-alias') ?? ''
  } catch {}
  panel.innerHTML = `<small>MISSION MARS 2050　/　수업 대기실</small><h1>${room.id[0]}학년 ${room.id[2]}반 출동 준비</h1>
    <p>우리 반 5팀이 한 기지를 지킵니다. 선생님이 정해 준 팀을 누르세요.</p>
    <div class="team-list">${teams.map((name, i) => `<button data-team="${i + 1}">${i + 1}팀<br>${name}</button>`).join('')}</div>
    <label>나의 별칭<input id="alias" autocomplete="off" maxlength="10" placeholder="예) 달빛여우"></label>
    <p>한글 또는 영문 2~10자 · 이름, 학번, 연락처는 적지 마세요. 별칭은 선생님이 대기실에서 확인합니다.</p>
    <button class="primary" id="ready">준비 완료</button><p role="status">관제실에 접속 중…</p>`
  const input = panel.querySelector<HTMLInputElement>('#alias')!
  input.value = alias
  input.oninput = () => {
    const wasReady = ready
    alias = input.value.trim()
    ready = false
    paint()
    try {
      sessionStorage.setItem(key + '-alias', alias)
    } catch {}
    status().textContent = '별칭과 팀을 확인한 뒤 준비 완료를 누르세요.'
    if (wasReady) void send()
  }
  panel.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button) return
    if (button.dataset.team) {
      team = Number(button.dataset.team)
      ready = false
      try {
        sessionStorage.setItem(key + '-team', String(team))
      } catch {}
    } else if (button.id === 'ready' && team) ready = !ready
    paint()
    status().textContent = '관제실에 전송 중…'
    void send()
  }

  document.querySelector('#app')!.before(panel)
  paint()
  void send()
  timer = window.setInterval(() => void send(), 45000)
}
