import { room, roomId, connected, shareSurvey } from './classroom.ts'
import { teams, team } from './lobby.ts'
import { haulJobs } from './engine.ts'
import type { Gear } from './catalog.ts'
import './defense.css'

// One bit per work station. Classmates can finish different stations in any order.
const threats = [
  {
    name: '먼지 폭풍',
    effect: '태양광 출력 저하',
    science:
      '대기 중 먼지가 햇빛을 가립니다. 표면을 닦아도 맑은 날의 35%까지만 발전해요. 예비 전력을 연결하고 필수 설비를 살리세요.',
    jobs: ['wipe', 'wire', 'balance', 'balance', 'wipe'],
  },
  {
    name: '태양 입자 폭풍',
    effect: '고에너지 입자 증가',
    science:
      '화성의 얇은 대기는 고에너지 입자를 충분히 막지 못합니다. 외부 활동을 멈추고 보호 구역의 차폐와 비상 설비를 점검하세요.',
    jobs: ['wire', 'balance', 'shield', 'shield', 'wire'],
  },
  {
    name: '야간 한파',
    effect: '배관 동결 위험',
    science:
      '얇은 대기와 건조한 표면은 밤사이 열을 오래 붙잡지 못합니다. 단열재로 열 손실을 줄이고 히터에 전력을 보내세요.',
    jobs: ['wire', 'balance', 'heat', 'heat', 'heat'],
  },
]
export const defensePlots: (Gear | null)[] = ['solar', 'battery', 'recycler', null, 'shield', null, 'greenhouse', null]
const positions = [0, 1, 2, 4, 6]
const query = Number(new URLSearchParams(location.search).get('defense'))
export let wave = !roomId && [1, 2, 3].includes(query) ? query : 0
let lastSignal = 0,
  sector = 0,
  lane = 0
let local: number[] = []
export const soloProtection = (event: number) => 3 * local.filter((mark) => Math.floor(mark / 15) + 1 === event).length
let stop: (() => void) | undefined
const perTeam = roomId ? 3 : 1
const done = () => (roomId ? (room?.defenses ?? []) : local)
const key = (i: number, j: number) => (wave - 1) * 15 + i * 3 + j
const count = (i: number) =>
  Array.from({ length: perTeam }, (_, j) => done().includes(key(i, j))).filter(Boolean).length
const total = () => teams.reduce((n, _, i) => n + count(i), 0)
const complete = () => total() === perTeam * 5
export const selectedFacility = () => positions[sector]
export function resetDefense() {
  local = []
  wave = 0
  sector = 0
  lane = 0
}
export function openWave(next: number) {
  wave = next
  sector = Math.max(0, team - 1)
  lane = 0
}
export function signalChanged() {
  if (!roomId || !room || room.state !== 'running' || lastSignal === (room.wave ?? 0)) return false
  lastSignal = room.wave ?? 0
  openWave(lastSignal)
  return true
}
export function alertBar() {
  if (roomId && !room?.wave) return ''
  const active = room?.wave || 1
  return `<button class="def-alert" data-wave="${active}"><b>⚠ ${roomId ? '우리 반 공동 경보' : '기지 방어전'} · ${threats[active - 1].name}</b><span>5개 구역 지키기　→</span></button>`
}
export function defenseView(map: string) {
  const threat = threats[wave - 1]
  return `<section class="defense wave-${wave}">
 <div class="def-heading"><div><small>${roomId ? '우리 반 공동 작전 · 팀당 3곳' : '혼자 연습 · 팀당 1곳'}　/　비상 상황 0${wave}</small><h1 id="page-title" tabindex="-1">${threat.name}</h1></div>
 <button data-wave="0">기지 복귀</button></div>
 <div class="def-status"><strong id="def-counter"></strong><progress id="def-meter" max="${5 * perTeam}" value="0"></progress><span id="hazard"></span></div>
 <div class="team-bar">${teams.map((name, i) => `<button data-sector="${i}">${i + 1}팀 <span>${name}</span><b></b></button>`).join('')}</div>
 <div class="field-deck"><div class="field-board">${map}<div class="weather"></div><span class="hazard-label">${threat.effect}</span></div>
 <section class="field-dock"><h2 id="sector-title"></h2><div id="lanes"></div><div id="workbench"></div>
 <div role="status" id="def-msg"></div></section></div>
 <section class="def-science"><strong>관측 기록</strong> ${threat.science} <small>수치와 제한 시간은 수업용 모형입니다.</small></section>
 ${roomId ? '' : `<nav class="wave-options">${threats.map((v, i) => `<button data-wave="${i + 1}" aria-pressed="${i + 1 === wave}">${v.name}</button>`).join('')}</nav>`}
 </section>`
}
export function stopDefense() {
  stop?.()
  stop = undefined
}
export function bindDefense(rewarded: boolean, claim: () => void) {
  stopDefense()
  const root = document.querySelector<HTMLElement>('.defense')
  if (!root) return
  const find = (s: string) => root.querySelector<HTMLElement>(s)!
  const bench = find('#workbench'),
    msg = find('#def-msg')
  const sessionWave = wave
  let pending = false,
    seconds = 40,
    running = false,
    stamp = performance.now(),
    activeKey = -1
  const paused = () =>
    document.hidden ||
    !!document.querySelector('dialog[open]') ||
    (!!roomId && (!connected || room?.state !== 'running'))
  function refresh() {
    const n = total()
    find('#def-counter').textContent = `시설 복구　${n} / ${5 * perTeam}`
    ;(find('#def-meter') as HTMLProgressElement).value = n
    find('#hazard').textContent = complete()
      ? '방어 성공'
      : wave === 1
        ? `태양광 ${Math.round(10 + (25 * count(0)) / perTeam)}% / 평소`
        : threats[wave - 1].effect
    root!.classList.toggle('safe', complete())
    root!.querySelectorAll<HTMLElement>('[data-sector]').forEach((el, i) => {
      el.setAttribute('aria-pressed', String(sector === i))
      el.classList.toggle('restored', count(i) === perTeam)
      el.querySelector('b')!.textContent = count(i) === perTeam ? '✓ 완료' : count(i) + ' / ' + perTeam
    })
    root!.querySelectorAll<HTMLElement>('[data-plot]').forEach((el) => {
      const i = positions.indexOf(Number(el.dataset.plot))
      if (i < 0) {
        el.style.display = 'none'
        return
      }
      el.textContent = i + 1 + '팀' + (count(i) === perTeam ? ' ✓' : '')
      el.setAttribute('aria-label', teams[i] + '팀 구역')
      el.setAttribute('data-selected', String(i === sector))
      el.classList.toggle('restored', count(i) === perTeam)
    })
    find('#sector-title').textContent = `${sector + 1}팀 · ${teams[sector]} 구역`
    find('#lanes').innerHTML = roomId
      ? `<p>두 명씩 한 조가 되어 A·B·C를 나눠 맡으세요.</p>${[0, 1, 2].map((i) => `<button data-lane="${i}" aria-pressed="${i === lane}">${'ABC'[i]} ${done().includes(key(sector, i)) ? '✓' : '조'}</button>`).join('')}`
      : ''
    if (complete() || done().includes(key(sector, lane))) {
      running = false
      bench.innerHTML = complete()
        ? `<div class="success"><b>기지 방어 성공!</b><p>${['발전량이 낮아도 비상 전력과 절전으로 필수 설비가 살아났어요.', '차폐 구역에서 대원의 피폭을 줄였어요.', '단열과 난방으로 배관 동결을 막았어요.'][wave - 1]}</p>${rewarded ? '보급 완료' : `<button class="primary" id="claim">생존 임무에 적용 · ${haulJobs[wave + 2].reward}</button>`}</div>`
        : '<p class="success">✓ 복구 완료</p><button id="assist">미완료 구역 지원하기 →</button>'
      msg.textContent = ''
    } else if (activeKey !== key(sector, lane)) task()
  }
  function select(i: number, j?: number) {
    if (pending) return
    sector = i
    lane =
      j ??
      Math.max(
        0,
        Array.from({ length: perTeam }, (_, k) => k).findIndex((k) => !done().includes(key(i, k))),
      )
    activeKey = -1
    running = false
    refresh()
    if (matchMedia('(max-width:880px)').matches) find('.field-dock').scrollIntoView({ block: 'nearest' })
  }
  async function finish() {
    if (pending || paused() || done().includes(activeKey)) return
    pending = true
    running = false
    const id = activeKey
    msg.textContent = '복구 신호 전송 중…'
    try {
      if (roomId) await shareSurvey(id, true)
      else local.push(id)
      if (wave === sessionWave && root!.isConnected) refresh()
    } catch {
      msg.innerHTML = '신호를 보내지 못했습니다. <button id="retry-signal">재전송</button>'
    } finally {
      pending = false
    }
  }
  function task() {
    activeKey = key(sector, lane)
    seconds = 40
    running = false
    msg.textContent = ''
    const kind = threats[wave - 1].jobs[sector]
    const names = [
      ['비상 통신', '채굴기', '조명'],
      ['배전 제어', '충전기', '탐사차'],
      ['순환 펌프', '시료 분석', '세척기'],
      ['공기 순환', '체육실', '복도등'],
      ['온실 난방', '성장등', '카메라'],
    ][sector]
    const need = 4 + lane
    const cost = [need, 5, 2]
    const render = (title: string, instruction: string, html: string) => {
      bench.innerHTML = `<div class="def-clock"><b>${title}</b><strong id="clock">40초</strong></div><p>${instruction}</p>${html}<p class="readout" aria-live="polite"></p>`
    }
    const begin = () => {
      if (!running) {
        stamp = performance.now()
        running = true
      }
    }
    let completed = false
    const change = (text: string, solved: boolean) => {
      if (completed || paused()) return
      begin()
      find('.readout').textContent = text
      if (solved) {
        completed = true
        void finish()
      }
    }
    if (kind === 'wipe' || kind === 'shield' || kind === 'heat') {
      const cleaning = kind === 'wipe'
      const title = cleaning
        ? sector === 0
          ? '발전 패널 청소'
          : '온실 채광창 청소'
        : kind === 'shield'
          ? '물 차폐벽 설치'
          : '배관 단열재 설치'
      const how = cleaning
        ? '먼지 낀 칸을 손가락으로 쓸거나 눌러서 빛을 확보하세요.'
        : kind === 'shield'
          ? '빈칸에 물팩을 채우세요. 수소가 많은 물은 일부 고에너지 입자를 줄이는 데 도움이 됩니다.'
          : '빈칸을 눌러 단열재를 둘러 주세요. 열이 빠져나가는 틈을 막습니다.'
      render(
        title,
        how,
        `<div class="patches ${kind}">${Array.from({ length: 12 }, (_, i) => `<button data-cell="${i}" aria-label="${title} ${i + 1}">${cleaning ? '≋' : '＋'}</button>`).join('')}</div>`,
      )
      let n = 0
      const tiles = find('.patches')
      const patch = (target: Element | null) => {
        const cell = target?.closest<HTMLElement>('[data-cell]')
        if (!cell || !tiles.contains(cell) || cell.classList.contains('fixed') || completed || paused()) return
        cell.classList.add('fixed')
        cell.textContent = cleaning ? '' : kind === 'shield' ? '◈' : '▥'
        change(`${++n} / 12칸 · ${cleaning ? '빛 투과 면적' : '보호 면적'} ${Math.round((n / 12) * 100)}%`, n === 12)
      }
      tiles.onpointerdown = (e) => {
        tiles.setPointerCapture(e.pointerId)
        patch(e.target as Element)
      }
      tiles.onpointermove = (e) => {
        if (tiles.hasPointerCapture(e.pointerId)) patch(document.elementFromPoint(e.clientX, e.clientY))
      }
      tiles.onclick = (e) => patch(e.target as Element)
    } else if (kind === 'wire') {
      const paths = [
        ['━', '┓', '┏', '┛', '┗', '━'],
        ['┓', '┏', '┛', '┗', '━', '━'],
        ['━', '━', '┓', '┏', '┛', '┗'],
      ]
      const path = paths[lane]
      const turns = path.map((p, i) => (i + lane + 1) % (p === '━' ? 2 : 4))
      render(
        '비상 회로 연결',
        '각 조각을 눌러 90°씩 돌리세요. 두 조각씩 세 줄을 아래 견본과 맞추세요.',
        `<div class="wires">${path.map((p, i) => `<button data-wire="${i}" aria-label="회로 ${i + 1} 회전"><i>${p}</i></button>`).join('')}</div><div class="sample">연결 견본　${path.slice(0, 2).join('')}　/　${path.slice(2, 4).join('')}　/　${path.slice(4).join('')}</div>`,
      )
      const paint = () =>
        bench.querySelectorAll<HTMLElement>('[data-wire]').forEach((b, i) => {
          b.classList.toggle('fixed', !turns[i])
          b.querySelector('i')!.style.transform = 'rotate(' + turns[i] * 90 + 'deg)'
        })
      paint()
      find('.wires').onclick = (e) => {
        const b = (e.target as Element).closest<HTMLElement>('[data-wire]')
        if (!b || completed || paused()) return
        const i = Number(b.dataset.wire)
        turns[i] = (turns[i] + 1) % (path[i] === '━' ? 2 : 4)
        paint()
        change(
          '접점 정렬 ' + turns.filter((v) => !v).length + ' / 6',
          turns.every((v) => !v),
        )
      }
    } else {
      const on = [false, true, true]
      render(
        '부하 조절',
        `가용 전력 ${need + 2} kW 안에서 필수 설비를 켜고 여유가 되면 보조 설비도 살리세요.`,
        `<div class="loads">${names.map((n, i) => `<button data-load="${i}">${n} ${i === 0 ? '· 필수' : ''}　${cost[i]} kW <b></b></button>`).join('')}</div><button class="primary" id="energize">배전 실행</button>`,
      )
      const show = () => {
        bench.querySelectorAll<HTMLElement>('[data-load]').forEach((el, i) => {
          el.setAttribute('aria-pressed', String(on[i]))
          el.querySelector('b')!.textContent = on[i] ? '켜짐' : '꺼짐'
        })
        const sum = cost.reduce((n, c, i) => n + (on[i] ? c : 0), 0)
        find('.readout').textContent = `사용 ${sum} / ${need + 2} kW`
        return sum
      }
      show()
      find('.loads').onclick = (e) => {
        const el = (e.target as Element).closest<HTMLElement>('[data-load]')
        if (!el || paused()) return
        begin()
        const i = Number(el.dataset.load)
        on[i] = !on[i]
        show()
      }
      find('#energize').onclick = () => {
        const sum = show()
        change(
          sum > need + 2 ? '과부하 · 전력을 덜 쓰도록 바꾸세요.' : !on[0] ? '필수 설비가 꺼져 있어요.' : '공급 안정',
          on[0] && sum <= need + 2,
        )
      }
    }
  }
  const tick = setInterval(() => {
    const now = performance.now(),
      dt = Math.min(1, (now - stamp) / 1000)
    stamp = now
    if (!running || paused()) return
    seconds -= dt
    if (seconds <= 0) {
      task()
      msg.textContent = '작업 시간 초과 · 이 작업만 다시 시도하세요.'
      return
    }
    find('#clock').textContent = Math.ceil(seconds) + '초'
  }, 200)
  root.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b || paused()) return
    if (b.dataset.sector !== undefined) select(Number(b.dataset.sector))
    if (b.dataset.lane !== undefined) select(sector, Number(b.dataset.lane))
    if (b.dataset.plot !== undefined) {
      e.stopPropagation()
      const i = positions.indexOf(Number(b.dataset.plot))
      if (i >= 0) select(i)
    }
    if (b.id === 'assist' && !complete()) select(teams.findIndex((_, i) => count(i) < perTeam))
    if (b.id === 'retry-signal') void finish()
    if (b.id === 'claim' && complete()) claim()
  }
  document.addEventListener('mars-atlas', refresh)
  stop = () => {
    clearInterval(tick)
    document.removeEventListener('mars-atlas', refresh)
  }
  refresh()
}
