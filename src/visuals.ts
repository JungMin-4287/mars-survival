import { equipment, metrics } from './catalog.ts'
import type { Gear, Metric } from './catalog.ts'
import { daysPerTurn, limits } from './engine.ts'
import type { Mission, Resources } from './engine.ts'
import { sectors } from './events.ts'
import type { Incident } from './events.ts'

const modules: Record<Gear, string> = {
  solar: '<path d="M0 12 40 0 59 13 19 26Z M19 26v12 M40 19v12 M8 10l19 13 M19 7l19 12 M30 3l19 13 M6 17 46 4" fill="#263e51"/>',
  electrolyzer: '<path d="M0 30V8Q14-3 28 8v22Q14 41 0 30Z M0 10q14 9 28 0 M7 20h14" fill="#568394"/><circle cx="14" cy="22" r="4" fill="#a2edfb"/>',
  recycler: '<path d="M0 16Q0 4 12 4h30q12 0 12 12t-12 12H12Q0 28 0 16Z M14 4v24m24-24v24 M8 33h44" fill="#59708f"/>',
  greenhouse: '<path d="M0 28V17Q4 2 26 1t27 16v11Z M11 28V14m15 14V3m15 25V14" fill="#427965"/>',
  reactor: '<path d="M0 34V13L9 1h22l9 12v21Z M0 14h40 M12 26h16" fill="#766569"/><circle cx="20" cy="21" r="5" fill="#ffc177"/>',
  battery: '<path d="M0 14 15 4h35l9 10v20H0Z M0 14h59 M8 21h13m6 0h13m6 0h7" fill="#665c4b"/>',
  rover: '<path d="M6 20h43l-8-12H17Z M28 8V0h14" fill="#8b7967"/><circle cx="11" cy="25" r="6" fill="#25242a"/><circle cx="43" cy="25" r="6" fill="#25242a"/>',
  shield: '<path d="M0 31V10L22 0l23 10v21l-23 9Z M9 29V15l13-6 14 6v14" fill="#82665d"/>',
}

export function gearArt(id: Gear) {
  return `<svg class="gear-art" viewBox="-5 -5 72 51" aria-hidden="true" stroke="#c8c7bb" stroke-width="1.5" stroke-linejoin="round">${modules[id]}</svg>`
}

const locations: Record<Gear, [number, number]> = {
  solar: [124, 228], electrolyzer: [266, 178], recycler: [210, 215], greenhouse: [415, 214],
  reactor: [460, 179], battery: [145, 276], rover: [515, 253], shield: [349, 240],
}

export interface SceneOptions {
  instance?: string
  constructing?: Gear
  running?: boolean
  durability?: Mission['durability']
  day?: number
  activity?: string
}

export function baseScene(build: Gear[], incident?: Incident, options: SceneOptions = {}) {
  const prefix = options.instance ?? 'base'
  const markers = build.map(id => {
    const [x, y] = locations[id]
    const name = equipment[id].name
    const durability = options.durability?.[id]
    const status = durability === undefined ? '설치됨' : durability === 0 ? '정지' : `${durability}%`
    return `<g transform="translate(${x} ${y})" class="map-facility ${id === options.constructing ? 'constructing' : ''} ${durability === 0 ? 'offline' : ''}" stroke="#f4dbb7" stroke-width="1.6" stroke-linejoin="round">
      <title>${name} · ${status}</title>
      <path class="build-pad" d="M-15 29 28 13 75 27 31 45Z"/>
      <g class="facility-body">${modules[id]}<circle class="facility-light" cx="4" cy="28" r="2" fill="#d2f8ab" stroke="none"/></g>
      <g class="build-beam" aria-hidden="true"><path d="M-7 6 56-12 70 27 31 45Z"/><path d="M-7 6 31 25 56-12M31 25v20"/></g>
    </g>`
  }).join('')
  const dust = incident?.type === 'dust'
    ? '<g fill="none" stroke="#efb090" opacity=".45"><path d="M30 88q120-29 238 4t325-13M85 117q124-23 218 9t340-16M12 148q88-20 210-7"/></g>' : ''
  const pads = Object.entries(locations).filter(([id]) => !build.includes(id as Gear)).map(([, [x, y]]) =>
    `<path transform="translate(${x} ${y})" d="M-15 29 28 13 75 27 31 45Z" class="empty-pad"/>`).join('')
  return `<div class="scene ${options.running ? 'scene-live' : ''} ${incident?.type === 'dust' ? 'scene-dust' : ''}">
  <svg viewBox="0 0 660 362" role="img" aria-labelledby="${prefix}-scene-title">
    <title id="${prefix}-scene-title">화성의 붉은 지형에 위치한 아레스 기지${build.length ? ' 및 선택한 장비' : ''}</title>
    <defs>
      <linearGradient id="${prefix}-sky" x2="0" y2="1"><stop stop-color="#211d29"/><stop offset="1" stop-color="#bc6b57"/></linearGradient>
      <linearGradient id="${prefix}-terrain" x2=".15" y2="1"><stop stop-color="#a25642"/><stop offset="1" stop-color="#46282a"/></linearGradient>
      <linearGradient id="${prefix}-shell" x2="0" y2="1"><stop stop-color="#e0c3a3"/><stop offset="1" stop-color="#79685e"/></linearGradient>
      <radialGradient id="${prefix}-glow"><stop stop-color="#ffd7a5" stop-opacity=".54"/><stop offset="1" stop-color="#ffac83" stop-opacity="0"/></radialGradient>
      <pattern id="${prefix}-grid" width="27" height="27" patternUnits="userSpaceOnUse"><path d="M0 27V0h27" fill="none" stroke="#efbfb3" opacity=".14"/></pattern>
    </defs>
    <path d="M0 0h660v185H0Z" fill="url(#${prefix}-sky)"/>
    <circle cx="515" cy="93" r="110" fill="url(#${prefix}-glow)"/><circle cx="515" cy="93" r="29" fill="#ffd4aa" opacity=".72"/>
    <g fill="#ffe7d5" opacity=".63"><circle cx="84" cy="67" r="1"/><circle cx="167" cy="48" r="1"/><circle cx="316" cy="73" r="1"/><circle cx="376" cy="49" r="1"/><circle cx="427" cy="86" r="1"/><circle cx="599" cy="62" r="1"/></g>
    <path d="M0 167 66 133l23 5 39-39 26 4 41 42 51 13 66-24 35 13 44-15 23 16 75-10 39 11 52-42 27 9 53 31v58H0Z" fill="#6f3b3e"/>
    <path d="m0 169 85-16 40-42 26-8-20 29 40 18 37 40-116 4Zm440 17 87-28 54-40 26-2-29 20 17 12 65 11v40Z" fill="#8d4944"/>
    <path d="M0 193q170-28 330-14t330-8v191H0Z" fill="url(#${prefix}-terrain)"/>
    <path d="M0 206q126-22 234-11l-105 36L0 260m660-67q-107 8-131 33l131-8M0 299l86-20 46 9-95 36-37 2m660-52-105 1-46 25 151-5M0 356l153-29 115 7-30 28m197 0 79-22 146 5" fill="#532e31" opacity=".7"/>
    <path d="M0 0h660v362H0Z" fill="url(#${prefix}-grid)"/>
    <path d="M203 273 303 225 447 255 350 304Z" fill="#271d23" opacity=".48"/>
    <path class="supply-network" d="M128 269 184 288 311 264 412 269 519 283 M316 259 465 201 M272 214 313 253 M210 247 313 253" fill="none" stroke="#f7c285" stroke-width="2" stroke-dasharray="4 6" opacity=".55"/>
    ${pads}
    <path d="M62 316q170-60 274-62t249 56" fill="none" stroke="#c58365" stroke-width="2" stroke-dasharray="5 7" opacity=".66"/>
    <path d="M247 242 284 220h98l39 22-66 40h-64Z" fill="#59484a" stroke="#ae8b75" stroke-width="2"/>
    <path d="M275 210q1-18 25-26h55q22 8 22 23v32q-8 16-27 18h-52q-23-5-23-21Z" fill="url(#${prefix}-shell)" stroke="#ead4b6" stroke-width="2"/>
    <path d="M291 188q-14 14 0 27h68q15-14 1-26m-69 26v38m68-39v39" fill="none" stroke="#6d5b57" stroke-width="2"/>
    <path d="M299 225h52v12h-52Z" fill="#22333d" stroke="#c6ab8f"/><path d="M304 229h11m6 0h9m7 0h9" stroke="#8be4ed" stroke-width="3"/>
    <path d="M375 220h29v17h-29z M302 184v-24h15m-8 0v-18" fill="none" stroke="#e7cdb2" stroke-width="2"/>
    <path d="M295 152q14 14 29 0Z" fill="#c7a78b"/><circle cx="309" cy="142" r="3" fill="#ff966d"/>
    <path d="M245 250h-19m19 3h-14m177-15 16 7m-16-2 12 6" stroke="#dcc3a9" opacity=".7"/>
    ${markers}
    <g class="base-ray" fill="none" stroke="#ffdeac" opacity=".55"><path d="M292 154q17-20 34 0m-41-7q24-31 48 0m-54-9q30-41 60 0"/></g>
    <g class="live-vehicle" fill="#f9ba76" stroke="#28232a" stroke-width="1.7"><path d="M-13 1 8-5l11 6-20 6Z"/><path d="M-13 1v7l12 6 20-6V1L-1 7Z"/><circle cx="-8" cy="11" r="3"/><circle cx="12" cy="10" r="3"/><path d="M1 3v-9l7-3" fill="none" stroke="#ffe9ae"/><path d="M20 4l19 2-16 4Z" fill="#ffd38e" stroke="none" opacity=".65"/></g>
    ${dust}
    <path d="M22 41V24h17m582 0h17v17M22 321v17h17m582 0h17v-17" fill="none" stroke="#ffc094" stroke-width="2" opacity=".75"/>
  </svg>
  <div class="scene-label"><span class="signal" aria-hidden="true"></span> 아레스 기지 <span>· UTOPIA PLANITIA</span></div>
  <div class="scene-status">${options.running ? '<span class="signal"></span> 실시간 가동' : incident ? sectors[incident.type].icon + ' ' + sectors[incident.type].name + ' 관측' : '기지 원격 영상'}</div>
  ${options.day !== undefined ? `<div class="scene-clock"><strong data-live-sol>SOL ${String(options.day).padStart(2, '0')}</strong><span data-live-activity>${options.activity ?? '대기'}</span></div>` : ''}
  </div>`
}

export function resourceGraph(mission: Mission, origin: Resources) {
  const ids: Metric[] = ['oxygen', 'water', 'food', 'power', 'health', 'science']
  const cap = limits(mission)
  const records = [origin, ...mission.history.map(step => step.resources)]
  const x = (index: number) => 49 + index * 72
  const lines = ids.map((id, series) => {
    const range = Math.max(cap[id], ...records.map(resources => resources[id]))
    const points = records.map((resources, index) => [x(index), 154 - resources[id] / range * 126])
    return `<polyline points="${points.map(([px, py]) => `${px},${py}`).join(' ')}" fill="none" stroke="${metrics[id].color}" stroke-width="2.5" ${series ? `stroke-dasharray="${series * 2 + 2} ${series % 2 ? 3 : 5}"` : ''}/>${points.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="2.6" fill="${metrics[id].color}"/>`).join('')}`
  }).join('')
  return `<figure class="graph"><figcaption>자원 변화 · 계열별 기준 상한 대비 비율</figcaption>
  <svg viewBox="0 0 510 185" role="img" aria-label="출발부터 임무 종료까지 자원 변화 그래프. 아래 표에서 수치를 확인할 수 있습니다.">
  ${[0, 50, 100].map(percent => `<path d="M46 ${154 - percent * 1.26}h439" stroke="#43434e"/><text x="6" y="${158 - percent * 1.26}">${percent}%</text>`).join('')}
  ${records.map((_, index) => `<text x="${x(index)}" y="175" text-anchor="middle">${index * daysPerTurn}일</text>`).join('')}${lines}</svg>
  <ul class="legend">${ids.map(id => `<li style="--series:${metrics[id].color}"><span>${metrics[id].icon}</span> ${metrics[id].name} (${metrics[id].unit})</li>`).join('')}</ul>
  </figure>
  <table><caption>일차별 실제 자원 수치</caption><thead><tr><th scope="col">일차</th>${ids.map(id => `<th scope="col">${metrics[id].name}</th>`).join('')}</tr></thead>
  <tbody>${records.map((resources, index) => `<tr><th scope="row">${index * daysPerTurn}</th>${ids.map(id => `<td>${resources[id]}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}
