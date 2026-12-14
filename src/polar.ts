import { soloProtection, resetDefense } from './defense.ts'
import {
  newWorld,
  settle,
  climate,
  buildings,
  iceFields,
  type Vote,
  type World,
  type City,
} from '../classroom/polar.mjs'
import { roomId, room, firebaseHosted, connected } from './classroom.ts'
import './polar.css'

const home = roomId ? Number(roomId[2]) - 1 : 0
let sim = newWorld('demo'),
  vote: Vote = { build: 0, field: 0, unit: 0 }
const params = new URLSearchParams(location.search)
export let polar = !roomId && params.get('polar') === '1'
export const setPolar = (open: boolean) => {
  polar = open
}
const units = ['정찰 드론', '휴머노이드', '파병 보류']
const sites = [
  [276, 290],
  [375, 230],
  [469, 310],
]
const point = (i: number) => [380 + 278 * Math.sin((i * Math.PI) / 4), 302 - 215 * Math.cos((i * Math.PI) / 4)]
const title = (city: City) =>
  city.active
    ? !city.people
      ? '기능 정지'
      : city.levels.filter(Boolean).length >= 4 && city.people >= 14
        ? '자치국'
        : city.levels.reduce((s, n) => s + n, 0) >= 3
          ? '도시'
          : '기지'
    : '착륙지'
function current(): World | undefined {
  return roomId ? (room?.world ?? undefined) : sim
}
export function polarLink() {
  if (!current()) return ''
  return '<button class="def-alert world-link" id="to-polar"><b>❄ 북극권 개척전 · 8개 반</b><span>세계 지도 열기　→</span></button>'
}
function cityIcon(city: City) {
  const modules = city.levels.flatMap((n, k) => Array.from({ length: n }, () => k))
  return `<ellipse rx="41" ry="12" fill="#461f1d" opacity=".6"/>${modules
    .map((kind, i) => {
      const x = [-28, 25, -16, 12, 0, 33][i],
        y = [-8, -6, -21, -26, -32, -16][i],
        h = [9, 18, 14, 23, 17][kind]
      return `<g transform="translate(${x} ${y})"><rect x="-8" y="-${h}" width="16" height="${h + 6}" rx="3" fill="#968d89" stroke="#524443"/><ellipse cy="-${h}" rx="8" ry="4" fill="${['#5ac7ff', '#adcfff', '#88e3a1', '#ebbc8b', '#ed9663'][kind]}"/><path d="M-6 -5h12M-6 0h12" stroke="#173642" stroke-width="3"/></g>`
    })
    .join(
      '',
    )}<path d="M-19 2v-8a19 15 0 0 1 38 0v8q-20 10-38 0" fill="#f7dfc4" stroke="#624849" stroke-width="2"/><path d="M-18 -5q18 7 36 0" stroke="#234659" stroke-width="5" fill="none"/><path d="M0 -19v-15" stroke="#ffdf9f" stroke-width="2"/><circle cy="-34" r="3" fill="#88ffe9"/>`
}
function map(w: World) {
  const cap = Array.from({ length: 18 }, (_, i) => {
    const r = 164 - i * 7
    const pts = Array.from({ length: 89 }, (_, j) => {
      const a = (j / 89) * 2 * Math.PI,
        v = r * (1 + 0.07 * Math.sin(a * 6 + i * 0.2) + 0.04 * Math.cos(a * 9 - i * 0.11) + 0.025 * Math.sin(a * 21))
      return (380 + v * Math.cos(a)).toFixed(1) + ',' + (299 + 0.86 * v * Math.sin(a)).toFixed(1)
    })
    return (
      '<polygon points="' +
      pts.join(' ') +
      '" fill="' +
      ['#abc7d2', '#cae5e6', '#e9f3ef', '#bad8da'][i % 4] +
      '" stroke="#95b8c9" stroke-width="1.1"/>'
    )
  }).join('')
  const lines = w.cities
    .map((c, i) => {
      if (c.field < 0 || !c.force) return ''
      const [x, y] = point(i),
        [a, b] = sites[c.field],
        d = `M${x} ${y}Q${(x + a) / 2 + 38} ${(y + b) / 2 - 18} ${a} ${b}`
      return `<path d="${d}" stroke="${c.yield ? '#85ffe7' : '#fcb884'}" stroke-width="4" stroke-dasharray="8 5" fill="none"/><g><circle r="14" fill="#152530" stroke="#eac7a5"/><use href="#unit${c.unit}"/><animateMotion path="${d}" dur="${4 + i * 0.45}s" repeatCount="indefinite"/></g>`
    })
    .join('')
  return `<svg viewBox="0 0 760 598" role="img" aria-label="북극 물얼음과 주변 8개 반의 도시">
 <defs>
 <radialGradient id="rock"><stop stop-color="#c98d71"/><stop offset="1" stop-color="#793f31"/></radialGradient>
 <pattern id="grid" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M42 0H0V42" stroke="#ffdabe" opacity=".16" fill="none"/></pattern>
 <g id="unit0" stroke="#a8e7fc" stroke-width="3" fill="none"><path d="M-9 -4L9 5M9 -4L-9 5"/><circle cx="-7" cy="-4" r="4"/><circle cx="7" cy="-4" r="4"/></g>
 <g id="unit1" stroke="#ffc086" stroke-width="3" fill="none"><rect x="-3" y="-10" width="6" height="5"/><path d="M-8 3v-5h16v5M0 -2v7l5 5M0 5l-5 5"/></g>
 </defs>
 <rect width="760" height="598" fill="url(#rock)"/>
 ${Array.from({ length: 66 }, (_, i) => `<ellipse cx="${(i * 373) % 760}" cy="${(i * i * 29) % 599}" rx="${5 + (i % 21)}" ry="${4 + (i % 14)}" fill="#522821" fill-opacity=".16" stroke="#eca680" stroke-opacity=".24" stroke-width="2"/>`).join('')}
 <rect width="760" height="598" fill="url(#grid)"/>
 ${[188, 217, 250, 295].map((r) => `<ellipse cx="380" cy="299" rx="${r * 1.22}" ry="${r * 0.96}" stroke="#ffdfbe66" stroke-width="1" fill="none" stroke-dasharray="5 6"/>`).join('')}
 ${cap}${lines}
 ${sites.map(([x, y], i) => `<g transform="translate(${x} ${y})"><rect x="-58" y="-21" width="116" height="50" rx="10" fill="${vote.field === i ? '#15394e' : '#355464'}" stroke="${vote.field === i ? '#83fff8' : '#dbeef5'}" stroke-width="3"/><text text-anchor="middle" y="0" font-size="19" fill="#fff">${iceFields[i]}</text><text text-anchor="middle" y="21" font-size="18" fill="#9ff7e8">${w.ice[i]} L</text></g>`).join('')}
 ${w.cities.map((c, i) => `<g transform="translate(${point(i).join(' ')})">${cityIcon(c)}<rect x="-62" y="10" width="124" height="35" rx="8" fill="${home === i ? '#ffbd82' : '#251f21'}"/><text y="35" font-weight="bold" text-anchor="middle" font-size="21" fill="${home === i ? '#301d1c' : '#fff'}">${i + 1}반 ${title(c)}</text></g>`).join('')}
 </svg>`
}
const key = (world: World) => 'mars-order-' + roomId + '-' + world.id + '-' + world.round
let submitted = ''
function sent(w: World) {
  try {
    return submitted === key(w) || !!localStorage.getItem(key(w))
  } catch {
    return submitted === key(w)
  }
}
const help = [
  '햇빛을 전기로 바꿉니다. 폭풍 때는 평소의 35%만 발전해요.',
  '한 라운드 물 소비량을 2 L 줄입니다.',
  '물 2 L와 전력 3 kWh로 식량 4인분을 생산합니다.',
  '수용 인원 +4명. 태양 입자에 의한 건강 피해를 줄입니다.',
  '로봇 경쟁력 +2. 현지에서 부품을 공급합니다.',
]
export function polarView() {
  const w = current()
  if (!w) return '<button id="leave-world">기지 복귀</button>'
  const hazard = roomId ? room?.wave : [0, 1, 2, 0, 3, 1][w.round]
  const c = w.cities[home],
    end = w.round === 6,
    disabled = sent(w) || end || !!(c.active && !c.people)
  const rank = w.cities
    .map((x, i) => ({ ...x, i }))
    .filter((x) => x.active)
    .sort((a, b) => b.score - a.score)
  const buttons = (k: keyof Vote, items: string[]) =>
    `<div class="orders">${items.map((b, i) => `<button type="button" data-order="${k}" data-choice="${i}" aria-pressed="${vote[k] === i}" ${disabled ? 'disabled' : ''}>${b}${k === 'build' ? ' · ' + c.levels[i] : ''}</button>`).join('')}</div>`
  return `<section class="polar"><div class="def-heading"><div><small>북극권　/　${roomId ? roomId[0] + '학년 공동 세계' : '연습 · 2~8반은 컴퓨터'}　/　${w.round * 5}일 경과</small><h1 id="page-title" tabindex="-1">${end ? '30일 개척 결과' : w.round + 1 + '차 개척 · ' + climate[w.round]}</h1></div><button id="leave-world">기지 복귀</button></div>
 ${hazard && !end ? `<button class="def-alert" data-wave="${hazard}"><b>⚠ ${['', '먼지 폭풍', '태양 입자 폭풍', '야간 한파'][hazard]} · 방어전 출동</b><span>방어 지원 최대 +5 kWh　→</span></button>` : ''}
 <div class="stats">${[
   ['주민', c.people + '명'],
   ['물', c.water + ' L'],
   ['전력', c.power + ' kWh'],
   ['식량', c.food + '인분'],
   ['발전 점수', c.score + '점'],
 ]
   .map(([n, v]) => `<span>${n}<b>${v}</b></span>`)
   .join('')}</div>
 <div class="planet-grid"><div class="planet"><div id="ice-map">${map(w)}</div><div class="planet-caption">북극 물얼음 · 거점 간 수백 km를 가정한 모식도</div></div>
 <section class="orders-panel"><b>${home + 1}반 · ${title(c)}　${end ? '최종 보고' : '개척 의회'}</b>
 ${c.active ? `<p class="dispatch">지난 5일 · ${c.ballots}표 · ${buildings[c.build] ?? '건설 대기'} · ${c.field < 0 || c.unit === 2 ? '파병 보류' : units[c.unit] + ' → ' + iceFields[c.field] + ' (경쟁력 ' + c.force + ')'} · 물 +${c.yield} L · 방어 지원 +${Math.floor(c.defense / 3)} kWh</p>` : ''}
 ${
   end
     ? `<h2>최종 1위 · ${
         rank
           .filter((x) => x.score === rank[0]?.score && x.score > 0)
           .map((x) => x.i + 1 + '반')
           .join(', ') || '생존 기지 없음'
       }</h2><p>시설 4종과 주민 14명 이상으로 자치국을 세울 수 있습니다.</p>${!roomId ? '<button id="again-polar">새 세계 열기</button>' : ''}`
     : `
 <label>① 건설할 시설</label>${buttons('build', buildings)}<p id="b-tip">${help[vote.build]}</p>
 <label>② 로봇 파병</label>${buttons('unit', units)}<p>드론 4 kWh · 경쟁력 5 (먼지 속 1)<br>휴머노이드 7 kWh · 경쟁력 4</p>
 <label>③ 목표 얼음 지대</label>${buttons('field', iceFields)}
 <button id="ballot" class="primary" ${disabled ? 'disabled' : ''}>${sent(w) ? '투표 완료 · 관제실 집계 대기' : disabled ? '기지 기능 정지' : roomId ? '우리 반에 한 표 보내기' : '결정하고 5일 진행'}</button><p role="status" id="order-info">${roomId ? '각 항목의 최다 득표안으로 진행합니다. 동률이면 앞 순서가 우선입니다.' : '내가 1반을 지휘합니다. 6회 결정으로 30일을 버티세요.'}</p>`
 }
 </section></div>
 <div class="polar-rank">${rank.map((x, i) => `<div><b>${rank.findIndex((r) => r.score === x.score) + 1}위　${x.i + 1}반 · ${title(x)}</b><span>${x.score}점 · ${x.people}명 · 채굴 +${x.yield} L</span></div>`).join('')}</div>
 <div class="def-science">같은 얼음 지대에 파병하면 경쟁력이 가장 높은 반이 채굴권을 갖습니다. 동률은 나눠 갖고, 물 3 L를 얻을 때마다 전력 2 kWh가 필요합니다. 물과 식량이 모자라거나 전력이 떨어지면 주민이 대피합니다. 시설 4종과 주민 14명이면 자치국이 됩니다. 주민 수, 시설 다양성, 비축량, 온실로 순위를 정합니다.</div>
 <p>미래의 가상 극지 도시입니다. 화성 중위도 지하에도 물얼음이 있습니다. 온실과 거주동 안에서 기압과 온도를 조절하는 실험이며, 행성 전체를 30일 안에 바꿀 수는 없습니다.</p>
 </section>`
}
export function bindPolar(redraw: () => void) {
  const panel = document.querySelector<HTMLElement>('.polar')
  if (!panel) return
  panel.onclick = async (e) => {
    const el = (e.target as Element).closest('button')
    if (!el) return
    const w = current()
    if (el.id === 'leave-world') {
      setPolar(false)
      redraw()
      return
    }
    if (!w) return
    if (el.id === 'again-polar') {
      resetDefense()
      sim = newWorld('demo')
      vote = { build: 0, field: 0, unit: 0 }
      redraw()
      return
    }
    if (el.dataset.order) {
      const k = el.dataset.order as keyof Vote
      vote[k] = Number(el.dataset.choice)
      panel
        .querySelectorAll('[data-order="' + k + '"]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === el)))
      panel.querySelector('#b-tip')!.textContent = help[vote.build]
      if (k === 'field') panel.querySelector('#ice-map')!.innerHTML = map(w)
    }
    if (el.id !== 'ballot' || sent(w)) return
    if (!roomId) {
      const orders = w.cities.map((_, i) => [
        i === 0 ? vote : { build: (i + w.round) % 5, unit: (i + w.round) % 2, field: (i * 2 + w.round) % 3 },
      ])
      sim = settle(w, orders, [soloProtection([0, 1, 2, 0, 3, 1][w.round])])
      redraw()
      return
    }
    if (!connected || room?.state !== 'running') return
    panel.querySelectorAll<HTMLButtonElement>('[data-order],#ballot').forEach((b) => (b.disabled = true))
    try {
      const ballot = { ...vote, id: w.id, round: w.round, session: room.session }
      if (firebaseHosted) await (await import('./firebaseClassroom.ts')).votePolar(location.hash.slice(1), ballot)
      else {
        const deviceKey = 'ares-seat-' + room.id + '-' + room.session
        const device = localStorage.getItem(deviceKey) ?? crypto.randomUUID().replaceAll('-', '')
        localStorage.setItem(deviceKey, device)
        const r = await fetch('/api/vote/' + roomId, {
          method: 'POST',
          body: JSON.stringify({ ...ballot, device }),
          headers: { 'Content-Type': 'application/json', 'X-Room-Code': location.hash.slice(1) },
          signal: AbortSignal.timeout(8000),
        })
        if (!r.ok) throw Error()
      }
      submitted = key(w)
      try {
        localStorage.setItem(submitted, '1')
      } catch {}
      if (panel.isConnected) redraw()
    } catch {
      panel.querySelectorAll<HTMLButtonElement>('[data-order],#ballot').forEach((b) => (b.disabled = false))
      panel.querySelector('#order-info')!.textContent = '이미 제출했거나 연결이 끊겼습니다. 라운드와 접속을 확인하세요.'
    }
  }
}
