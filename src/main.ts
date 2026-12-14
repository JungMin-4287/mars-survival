import {polar,setPolar,polarView,polarLink,bindPolar} from './polar.ts'
import {wave, defensePlots, selectedFacility, signalChanged, openWave, resetDefense, stopDefense, alertBar, defenseView, bindDefense} from './defense.ts'
import './styles.css'
import './city.css'
import {deliver, type Delivery, haulJobs} from './engine.ts'
import { firebaseHosted, roomId, room, connected, syncRoom, shareSurvey } from './classroom.ts'
import { difficulties, equipment, gearIds, metrics, supplies } from './catalog.ts'
import type { Effects, Gear, Metric } from './catalog.ts'
import { createMission, expandBase, currentIncident, daysPerTurn, defaultPlan, initialBudget, isSettings, limits, missionVersion, policies, runTurn, score, tasks, turns } from './engine.ts'
import type { History, Mission, Plan, Settings } from './engine.ts'
import { sectors } from './events.ts'
import { LocalMissionRepository, replay } from './storage.ts'
import type { MissionRecord, MissionRepository } from './storage.ts'
import { connectedLots, emptyPlots, isPlot, zone } from './terrain.ts'
import { renderFieldArt } from './fieldArt.ts'
import { gearArt, resourceGraph } from './visuals.ts'

const app = document.querySelector<HTMLDivElement>('#app')!
const previewCity = !roomId && new URLSearchParams(location.search).get('city')==='1'
let repository: MissionRepository = new LocalMissionRepository(undefined,wave?'mission-mars-2050/defense':previewCity?'mission-mars-2050/city':undefined)
let record: MissionRecord | null = null
let mission: Mission | null = null
let settings: Settings = { seed: 'ARES-2050', grade: 1, difficulty: 'training' }
let build: Gear[] = []
let plan: Plan = { ...defaultPlan }
let message = ''
let showDebrief = false
let pending = false
let plots = emptyPlots()
let activePlot = 0
let newPlot: number | undefined
let fieldMessage = ''
let live: { destination: Mission; surveyStart: number; elapsed: number; paused: boolean; lastFrame: number; frame: number } | null = null
const dayDuration = 1650
const turnDuration = dayDuration * daysPerTurn
const activity = ['발전 및 생명 유지 설비 가동', '위기 대응 작전', '탐사·정비 작업', '가동 자원 생산 및 회수', '승무원 보급 및 상태 점검']
const metricIds = Object.keys(metrics) as Metric[]
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const signed = (value: number) => value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0'
const selected = (value: string | number, target: string | number) => value === target ? 'selected' : ''
const disabled = (value: boolean) => value ? 'disabled' : ''

function effects(values: Effects) {
  return metricIds.filter(id => values[id]).map(id => `${metrics[id].name} ${signed(values[id]!)} ${metrics[id].unit}`).join(' · ')
}

function optionList<T extends string>(items: readonly T[], current: T, name: (id: T) => string) {
  return items.map(id => `<option value="${id}" ${selected(id, current)}>${name(id)}</option>`).join('')
}

function header() {
  return `<header class="top"><div class="top-inner">
    <div class="brand"><img src="./mars.svg" width="42" height="42" alt=""><div>MISSION MARS <b>2050</b><small>화성 생존 과학 시뮬레이션</small></div></div>
    <div class="top-actions"><span class="mode"><span class="signal" aria-hidden="true"></span> ${roomId ? '학급 모드' : '연습 모드'}</span><button id="help" class="quiet" type="button">도움말</button>${mission && !live ? '<button id="reset" class="quiet" type="button">새 임무</button>' : ''}</div>
  </div></header>`
}

let colony: ReturnType<typeof import('./colony.ts').createColony> | null = null
let preflight:Delivery[]=[]
let fromWorld=false
function cityControls(){
  return `<div class="city-cameras">
    ${!live && !showDebrief ? '<button id="drive">직접 운전</button>' : ''}
    <button id="expand-map" aria-pressed="false">큰 화면</button><button id="view">지상 시점</button><button id="lighting">밤</button><button id="zoom-out" aria-label="축소">−</button><button id="zoom-in" aria-label="확대">＋</button><button id="overview">전체</button>
  </div><div class="city-instructions">드래그로 회전 · 구역을 눌러 시설 선택</div>
  <span class="compass" hidden></span><div class="city-driving"><div id="direction"></div><div class="stick" aria-label="운전 조이스틱"></div><button id="target">목표 변경</button><button id="work">작업</button></div>`
}
function receiveCargo(job:number){
  const delivery={turn:mission?.history.length ?? 0,job}
  if(mission && record){
    if(record.deliveries?.some(d=>d.turn===delivery.turn && d.job===job))return
    mission=deliver(mission,delivery)
    record={...record,deliveries:[...(record.deliveries??[]),delivery]}
    void persist(record)
    const telemetryPanel=app.querySelector('.telemetry')
    if(telemetryPanel)telemetryPanel.outerHTML=telemetry(mission)
    const controls=app.querySelector('.ops-layout')
    if(controls)controls.outerHTML=operations(mission)
  } else if(!preflight.some(d=>d.job===job)) preflight.push(delivery)
  const label=app.querySelector('#cargo-info')
  if(label)label.textContent='기지 보급 · '+(record?.deliveries??preflight).filter(d=>d.turn===delivery.turn).map(d=>haulJobs[d.job].reward).join(' · ')
}
function refreshColony(){
  const board=app.querySelector<HTMLElement>('.field-board')
  if(!board){colony?.detach();return}
  const turn=mission?.history.length??0
  const collected=(record?.deliveries??preflight).filter(d=>d.turn===turn && d.job<3).map(d=>d.job)
  colony?.mount(board,{plots:wave?defensePlots:plots,active:wave?selectedFacility():activePlot,emergency:wave,newPlot,survey:live?plan.survey:undefined,
    network:mission?.network ?? !mission,paused:()=>!!live?.paused || app.inert || !!app.querySelector('dialog[open]'),
    collected,turn,canDrive:!wave && !live && !showDebrief,dust:wave===1 || !wave && !!mission && mission.status==='playing' && currentIncident(mission)?.type==='dust',
    deliver:index=>{receiveCargo(index);collected.push(index)}
  })
}

function setup() {
  const budget = initialBudget - build.reduce((sum, id) => sum + equipment[id].price, 0)
  const installed = plots[activePlot]
  const pipe = connectedLots(plots,'recycler','electrolyzer')
  const cable = connectedLots(plots,'solar','battery')
  return `<section class="field-heading"><div><p class="eyebrow">UTOPIA PLANITIA · SOL 00</p><h1 id="page-title" tabindex="-1">아레스 기지 건설</h1></div><div class="budget"><span>건설 예산</span><strong id="budget-value">${budget.toLocaleString('ko-KR')} <small>P</small></strong></div></section>
  <div class="field-deck"><div class="field-board">${cityControls()}${renderFieldArt(plots, undefined, newPlot)}</div>
  <section class="field-dock"><p class="eyebrow">건설 지휘 · 대원 4명 · 30일 생존</p><h2>${activePlot+1}구역 · ${zone(activePlot).name}</h2>
    <p class="field-directions">지도에서 구역을 누르고 지을 시설을 고르세요.</p>
    <div class="blueprints">${gearIds.map(id => {
      const item = equipment[id]
      const owned = build.includes(id)
      return `<button id="gear-${id}" data-gear="${id}" ${disabled(owned || !!installed || item.price > budget)} aria-label="${item.name} · ${owned ? '건설 완료' : item.price + '포인트'}"><span class="bp-visual">${gearArt(id)}</span><span><b>${item.name}</b><small>${owned ? '건설 완료' : item.price+' P'}</small></span></button>`
    }).join('')}</div>
    ${installed ? `<button id="remove-structure">이 구역의 ${equipment[installed].name} 철거 · 전액 반환</button>` : ''}
    <p class="field-feedback" role="status">${fieldMessage || zone(activePlot).detail}</p>
    <div class="network"><span class="${cable?'linked':''}">${cable?'전력선 연결 완료':'태양광 패널 옆에 배터리 건설'} · 최대 +2 kWh</span><span class="${pipe?'linked':''}">${pipe?'물 배관 연결 완료':'물 재활용 장치 옆에 산소발생기 건설'} · 최대 2 kWh 절약</span></div>
    <p id="cargo-info">${preflight.map(d=>haulJobs[d.job].reward).join(" · ")}</p>
    <button class="primary" id="start">화성 임무 시작</button>
  </section></div>
  <section class="setup-panel panel" aria-labelledby="settings-title">
    <div><p class="eyebrow">임무 준비</p><h2 id="settings-title">작전 설정</h2></div>
    <div class="settings"><label for="grade">학년별 과학 힌트<select id="grade" ${room ? 'disabled' : ''}>${[1, 2, 3].map(grade => `<option value="${grade}" ${selected(grade, settings.grade)}>${grade}학년</option>`).join('')}</select></label>
    <label for="difficulty">난이도<select id="difficulty" ${room ? 'disabled' : ''}>${optionList(Object.keys(difficulties) as (keyof typeof difficulties)[], settings.difficulty, id => difficulties[id].name)}</select></label>
    <label for="seed">임무 시드<input id="seed" ${room ? 'readonly' : ''} value="${escape(settings.seed)}" maxlength="32" required spellcheck="false" aria-describedby="seed-help"></label></div>
    <p id="seed-help" class="muted">같은 시드와 난이도로 출발하면 다른 팀과 같은 조건에서 전략을 비교할 수 있습니다.</p>
  </section>
  <details class="panel field-manual"><summary>시설별 생산량과 가동 조건</summary>${gearIds.map(id=>`<p><b>${equipment[id].name}</b> · ${equipment[id].effect}. ${equipment[id].limit}</p>`).join('')}</details>`

}

function telemetry(current: Mission) {
  const cap = limits(current)
  return `<section class="telemetry" aria-label="기지 자원 현황">${metricIds.map(id => {
    const value = current.resources[id]
    const ratio = value / cap[id]
    const warning = id === 'science' ? '' : value === 0 ? '고갈' : ratio <= 0.2 ? '위험' : ''
    return `<div class="metric" data-metric="${id}" style="--series:${metrics[id].color}"><span><i aria-hidden="true">${metrics[id].icon}</i> ${metrics[id].name}</span><strong>${value} <small>${metrics[id].unit}</small></strong><meter min="0" max="${cap[id]}" value="${value}" aria-label="${metrics[id].name} 저장량"></meter>${id === 'science' ? '' : `<b class="warning" ${warning ? '' : 'hidden'}>${warning || '위험'}</b>`}</div>`
  }).join('')}</section>`
}

function progress(current: Mission) {
  return `<ol class="timeline" aria-label="임무 진행">${Array.from({ length: turns }, (_, index) => {
    const elapsed = current.history.length
    const state = index < elapsed ? '완료' : index === elapsed && current.status === 'playing' ? '진행 중' : '대기'
    return `<li class="${index < elapsed ? 'complete' : index === elapsed && state === '진행 중' ? 'active' : ''}"><span>${(index + 1) * daysPerTurn}일</span><small>${state}</small></li>`
  }).join('')}</ol>`
}

function equipmentStatus(current: Mission) {
  return `<section class="panel system"><h2>장비 가동 상태</h2>
    ${build.length ? `<ul>${build.map(id => `<li>${gearArt(id)}<span>${equipment[id].name}</span><strong>${current.durability[id]}% ${current.durability[id] === 0 ? '정지' : ''}</strong></li>`).join('')}</ul>` : '<p class="muted">기본 설비로 운영 중입니다.</p>'}</section>`
}

function debrief(step: History, grade: number) {
  return `<section class="panel debrief" aria-labelledby="report-title"><p class="eyebrow">작전 기록 전송 완료</p>
    <h2 id="report-title" tabindex="-1">${step.day}일차 보고 · ${step.event}</h2><p>대응 <b>${step.response}</b> · ${step.policy} / ${step.task}</p>
    <p class="delta">${effects(step.changes) || '자원 변화 없음'}</p>
    <ul>${step.notes.map(note => `<li>${note}</li>`).join('')}</ul>
    <div class="science"><h3>선택의 과학</h3><p>${step.science}</p>${grade > 1 ? `<p>${step.advanced}</p>` : `<details><summary>심화 설명</summary><p>${step.advanced}</p></details>`}</div>
    <button class="primary" id="continue">${step.day === 30 || mission?.status === 'failed' ? '최종 결과 보기' : '다음 5일 계획하기'} <span aria-hidden="true">→</span></button></section>`
}

function operations(current: Mission) {
  const incident = currentIncident(current)
  const sector = sectors[incident.type]
  const availableGear = build.filter(id => current.durability[id] !== undefined)
  const selectedResponse = incident.responses[plan.response]
  let predicted: Mission | undefined
  let issue = ''
  if (selectedResponse) {
    try { predicted = runTurn(current, plan) }
    catch (error) { issue = (error as Error).message }
  }
  const hint = settings.grade === 1 ? '예상 변화에서 줄어드는 자원을 확인하고 부족하면 절약 운전이나 예비 물자 인출을 검토하세요.'
    : settings.grade === 2 ? '비용이 0P여도 전력·물·건강을 사용할 수 있습니다. 같은 대응에 운전 계획을 바꿔 순변화를 비교하세요.'
      : '환경 피해에는 난이도와 차폐가 반영됩니다. 발전, 필수 전력, 대응, 작업, 추가 장비 순으로 계산하며 경계값에서 생산이 줄어듭니다.'
  return `<div class="ops-layout">
  <section class="panel operations" aria-labelledby="incident-title">
    <p class="eyebrow"><span aria-hidden="true">${sector.icon}</span> ${sector.name} · 현장 관측</p>
    <h2 id="incident-title">${incident.title}</h2><p>${incident.observation}</p>
    <p class="impact">초기 영향 (표준 기준) <strong>${effects(incident.impact) || '기지 피해 없음'}</strong></p>
    <fieldset><legend>위기 대응</legend>${incident.responses.map((response, index) => {
      const noGear = response.gear && !current.durability[response.gear]
      const unavailable = noGear || response.cost > current.budget
      return `<label class="response ${unavailable ? 'unavailable' : ''}"><input id="response-${index}" type="radio" name="response" value="${index}" ${plan.response === index ? 'checked' : ''} ${disabled(Boolean(unavailable))}><span><b>${response.label}</b><small>${response.cost} P · ${effects(response.effects)}${noGear ? ` · ${equipment[response.gear!].name} 필요` : response.cost > current.budget ? ' · 예산 부족' : ''}</small></span></label>`
    }).join('')}</fieldset>
    <div class="settings ops-settings"><label for="policy">기지 운전<select id="policy">${optionList(Object.keys(policies) as Plan['policy'][], plan.policy, id => policies[id].name)}</select><small>${policies[plan.policy].detail}</small></label>
    <label for="task">탐사·정비 작업<select id="task">${optionList((Object.keys(tasks) as Plan['task'][]).filter(id => (id !== 'rover' || !!current.durability.rover) && (id !== 'repair' || availableGear.length > 0)), plan.task, id => tasks[id].name)}</select><small>${tasks[plan.task].detail}</small></label>
    ${plan.task === 'repair' ? `<label for="repair-gear">정비 장비<select id="repair-gear">${optionList(availableGear, plan.gear, id => `${equipment[id].name} (${current.durability[id]}%)`)}</select></label>` : ''}
    ${plan.task === 'reserve' ? `<label for="reserve-supply">인출 자원<select id="reserve-supply">${optionList(supplies, plan.supply, id => metrics[id].name)}</select></label>` : ''}</div>
    <details class="hint"><summary>과학·운영 힌트</summary><p>${hint}</p></details>
    <div class="forecast"><strong>5일 뒤 예상 변화</strong><p role="status">${predicted ? (effects(predicted.history.at(-1)!.changes) || '자원 변화 없음') + ` · 남은 예산 ${predicted.budget} P${predicted.status === 'failed' ? ' · 생존 실패 예상' : ''}` : issue || '위기 대응을 선택하면 예상 결과가 표시됩니다.'}</p></div>
    <button id="advance" class="primary" ${disabled(!predicted)}>5일 작전 실행 <span aria-hidden="true">→</span></button>
  </section></div>`
}

function surveyedPlots() {
  return [...new Set([...(room?.surveyed ?? []), ...(record?.plans.flatMap(p=>p.survey === undefined ? [] : [p.survey]) ?? [])])]
}

function updateAtlas() {
  const marks = surveyedPlots()
  const label = app.querySelector('[data-atlas-count]')
  if (label) label.textContent = `${marks.length} / 8구역`
  for (const button of app.querySelectorAll<HTMLElement>('[data-plot]')) {
    const found = marks.includes(Number(button.dataset.plot))
    button.classList.toggle('survey-complete', found)
    if (found && !button.getAttribute('aria-label')?.includes('조사 완료')) button.setAttribute('aria-label', button.getAttribute('aria-label')+' · 조사 완료')
  }
}
document.addEventListener('mars-atlas', updateAtlas)
let publishingAtlas = false
async function publishAtlas() {
  if (!roomId || !room || publishingAtlas || !connected || room.state !== 'running') return
  publishingAtlas = true
  try {
    for (const plot of surveyedPlots()) if (!room.surveyed?.includes(plot)) await shareSurvey(plot)
  } catch {
    // Completed surveys are stored in the mission record and retried on reconnect.
  } finally { publishingAtlas = false }
}

function playing(current: Mission) {
  const elapsed = current.history.length * daysPerTurn
  const timeDay = live ? elapsed + 1 : elapsed
  const target = zone(activePlot)
  const canSurvey = !showDebrief && (!live || plan.survey === undefined)
  const underway = live ? plan.survey : undefined
  const availableBuilds = gearIds.filter(id=>!build.includes(id) && equipment[id].price <= current.budget)
  const dispatchLabel = current.durability.rover ? '탐사차' : '탐사대'
  return `<div class="section-title"><div><p class="eyebrow">기지 작전실 · ${difficulties[settings.difficulty].name}</p><h1 id="page-title" tabindex="-1">${live ? '기지 실시간 가동' : showDebrief ? `${elapsed}일차 작전 완료` : `${elapsed + 1}–${elapsed + daysPerTurn}일차 작전`}</h1></div>
    <div class="budget"><span>작전 예산</span><strong>${current.budget} <small>P</small></strong></div></div>
    ${progress(current)}
    <div class="field-deck operation-field"><div class="field-board">${cityControls()}${renderFieldArt(plots, underway)}</div>
    <section class="field-dock"><p class="eyebrow" data-live-sol>SOL ${String(timeDay).padStart(2,'0')}</p>
    <h2>${activePlot+1}구역 · ${target.name}</h2>
    <p>${target.detail}</p>${plots[activePlot] ? `<p>시설 · ${equipment[plots[activePlot]!].name} (${current.durability[plots[activePlot]!] ?? 0}%)</p>` : ''}
    ${!showDebrief ? `<p>현장 조사에 전력 ${target.power} kWh${current.durability.rover ? '' : ', 산소 2 kg'} 사용 · 물 +${target.water} L · 탐사 +${target.science}점</p>
    <button id="send-survey" class="primary" ${disabled(!canSurvey)}>이곳으로 ${dispatchLabel} ${live ? '출동' : '출동 예약'}</button>
    <p class="field-feedback" role="status">${fieldMessage || (plan.survey !== undefined ? `${plan.survey+1}구역 출동 ${live ? '지시 완료' : '예약됨'}` : '지도를 눌러 조사 구역을 고르세요. 5일에 한 번 출동할 수 있습니다.')}</p>
    ${plan.survey !== undefined && !live ? '<button id="cancel-survey">출동 예약 취소</button>' : ''}` : '<p>지도의 시설을 눌러 가동 상태를 확인하세요.</p>'}
    <div class="atlas-counter"><span>${roomId ? '우리 반 공동 탐사 지도' : '나의 탐사 지도'}</span><strong data-atlas-count></strong></div>
    ${!live && !showDebrief && !plots[activePlot] && availableBuilds.length ? `<details class="field-expansion"><summary>이 구역에 시설 증설</summary><div class="blueprints">${availableBuilds.map(id=>`<button data-expand="${id}"><span><b>${equipment[id].name}</b><small>${equipment[id].price} P</small></span></button>`).join('')}</div></details>` : ''}
    <p id="cargo-info">${(record?.deliveries??[]).filter(d=>d.turn===current.history.length).map(d=>haulJobs[d.job].reward).join(" · ")}</p>
    <span data-live-activity>${live ? activity[0] : ''}</span></section></div>
    ${telemetry(current)}
    ${live ? `<section class="panel live-controls" aria-label="실시간 작전 제어">
      <div><h2>5일간의 기지 변화</h2><p>현장 지도를 눌러 출동을 지시할 수 있습니다.</p></div>
      <progress id="live-progress" max="${turnDuration}" value="0" aria-label="5일 작전 진행"></progress>
      <div class="result-actions"><button id="pause-live" type="button">시간 멈춤</button><button id="finish-live" type="button">작전 결과 바로 보기</button></div>
    </section>` : `<div class="command-layout">${showDebrief ? debrief(current.history.at(-1)!, settings.grade) : operations(current)}${equipmentStatus(current)}</div>`}`
}

function drawLive() {
  if (!live || !mission) return
  const elapsed = live.elapsed
  const path = app.querySelector<SVGPathElement>('[data-survey-path]')
  if (path) {
    const fraction = Math.min(1, (elapsed - live.surveyStart) / 2200)
    const distance = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : fraction
    const point = path.getPointAtLength(distance * path.getTotalLength())
    app.querySelector('.fa-rover')?.setAttribute('transform', `translate(${point.x} ${point.y})`)
  }
  const day = Math.min(daysPerTurn - 1, Math.floor(elapsed / dayDuration))
  const phase = elapsed / turnDuration
  const date = mission.history.length * daysPerTurn + day + 1
  app.querySelector('[data-live-sol]')!.textContent = `SOL ${String(date).padStart(2, '0')}`
  app.querySelector('[data-live-activity]')!.textContent = activity[day]
  app.querySelector<HTMLProgressElement>('#live-progress')!.value = elapsed
  for (const id of metricIds) {
    const element = app.querySelector<HTMLElement>(`[data-metric="${id}"]`)!
    const origin = mission.resources[id]
    const target = live.destination.resources[id]
    const value = Math.round(origin + (target - origin) * phase)
    element.querySelector('strong')!.firstChild!.nodeValue = `${value} `
    element.querySelector<HTMLMeterElement>('meter')!.value = value
    const label = element.querySelector<HTMLElement>('.warning')
    if (label) {
      label.hidden = value / limits(mission)[id] > .2
      label.textContent = value === 0 ? '고갈' : '위험'
    }
  }
}

function finishTurn() {
  if (!live || !record) return
  cancelAnimationFrame(live.frame)
  mission = live.destination
  live = null
  showDebrief = true
  render('report-title')
}

function animateTurn(timestamp: number) {
  if (!live || live.paused) return
  if (live.lastFrame) live.elapsed += Math.min(timestamp - live.lastFrame, 1000) * (roomId !== null && (!connected || room?.state !== 'running') ? 0 : room?.speed ?? 1)
  live.lastFrame = timestamp
  if (live.elapsed >= turnDuration) {
    finishTurn()
    return
  }
  drawLive()
  live.frame = requestAnimationFrame(animateTurn)
}

function startTurn(destination: Mission) {
  live = { destination, surveyStart: 0, paused: false, elapsed: 0, lastFrame: 0, frame: 0 }
  render('page-title')
  live.frame = requestAnimationFrame(animateTurn)
}

function toggleTime(button: HTMLButtonElement) {
  if (!live) return
  live.paused = !live.paused
  app.querySelector('.field-board')?.classList.toggle('field-paused', live.paused)
  button.textContent = live.paused ? '시간 다시 흐르게' : '시간 멈춤'
  button.setAttribute('aria-pressed', String(live.paused))
  if (live.paused) cancelAnimationFrame(live.frame)
  else {
    live.lastFrame = 0
    live.frame = requestAnimationFrame(animateTurn)
  }
}

function result(current: Mission) {
  const result = score(current)
  const survive = current.status === 'success'
  const origin = createMission(current.settings, record?.equipment ?? build).resources
  const shortages = current.history.flatMap(step => step.notes.filter(note => note.includes('부족 · 건강')).map(note => `${step.day}일 · ${note}`))
  return `<section class="panel result"><p class="eyebrow">최종 임무 보고서 · ${difficulties[settings.difficulty].name} · ${escape(settings.seed)}</p>
    <h1 id="page-title" tabindex="-1">${survive ? '30일 생존 성공' : `${current.history.at(-1)!.day}일차 임무 중단`}</h1>
    <p>${survive ? '탐사대가 30일 작전을 완료했습니다.' : '탐사대 건강 지표가 0에 도달했습니다. 아래 작전 기록에서 손실이 누적된 구간을 찾아보세요.'}</p>
    <div class="brief-stats"><span><b>${result.total}</b>종합 점수</span><span><b>${result.science}</b>탐사 성과</span><span><b>${result.resources} / 60</b>자원 관리</span><span><b>${current.resources.health} / 100</b>최종 건강</span></div>
    <p class="muted">종합 점수는 (생존 보너스 ${result.survival} + 자원 관리 ${result.resources} + 탐사 ${result.science} × 2) × 난이도 배율 ${difficulties[settings.difficulty].reward}을 반올림한 값입니다.</p>
    <div class="result-actions"><button id="print" class="primary">인쇄 / PDF 저장</button><button id="download">결과 파일 저장</button><button id="retry">같은 조건으로 재도전</button></div>
  </section>
  ${telemetry(current)}
  <section class="panel chart-panel"><h2>자원 관리 분석</h2>${resourceGraph(current, origin)}
    ${shortages.length ? `<h3>건강에 영향을 준 자원 부족</h3><ul>${shortages.map(note => `<li>${note}</li>`).join('')}</ul>` : '<p>필수 자원 부족으로 잃은 건강 점수가 없습니다.</p>'}
  </section>
  <section class="panel logs"><h2>선택 및 과학 기록</h2>${current.history.map(step => `<details open><summary>${step.day}일 · ${step.event}</summary><p><b>${step.response}</b> · ${step.policy} / ${step.task}</p><p class="delta">${effects(step.changes) || '자원 변화 없음'}</p><ul>${step.notes.map(note => `<li>${note}</li>`).join('')}</ul><p>${step.science}</p><p class="muted">${step.advanced}</p></details>`).join('')}</section>`
}

function dialogs() {
  return `<dialog id="help-dialog" aria-labelledby="help-title"><h2 id="help-title">아레스 탐사대 브리핑</h2><ol>
    <li>방어전에서는 다섯 팀이 한 기지를 지킵니다. A·B·C조가 동시에 작업할 수 있으며 다른 팀도 지원할 수 있어요. 복구하면 보상을 한 번 받으세요.</li>
    <li>3D 지도에서 구역을 누르고 시설을 건설하세요. 드래그로 회전하고 지상 시점에서 기지를 둘러보세요.</li>
    <li>직접 운전에서 방향키 또는 화면 조이스틱으로 청록색 원에 들어가 작업하고 기지로 돌아와 인계하세요. 5일마다 얼음, 암석, 태양광 정비를 한 번씩 수행할 수 있습니다.</li>
    <li>학년, 난이도 및 임무 시드를 고릅니다. 입문은 비축량이 많고 피해가 적습니다.</li>
    <li>1,000P로 장비를 고릅니다. 예산을 남겨 두면 작전 중 대응에 사용할 수 있습니다.</li>
    <li>관측을 읽고 대응·운전·작업을 조합하세요. 예상 자원 변화를 확인한 뒤 5일을 진행합니다.</li>
    <li>건강을 0보다 높게 유지하며 6턴을 마치고, 결과에서 각 선택의 과학 원리를 분석합니다.</li></ol>
    <p>수업 60분 · 설명 5분, 장비 10분, 플레이 30분, 분석 10분, 공유 5분.</p>
    <p>연습 기록은 이 브라우저에 저장됩니다. 실명이나 학번 없이 플레이합니다.</p>
    <form method="dialog"><button class="primary" autofocus>브리핑 닫기</button></form>
  </dialog>
  <dialog id="reset-dialog" aria-labelledby="reset-title"><h2 id="reset-title">현재 임무를 초기화할까요?</h2><p>이 브라우저의 현재 작전 기록이 삭제됩니다.</p>
    <div class="result-actions"><form method="dialog"><button autofocus>취소</button></form><button id="confirm-reset" class="primary">초기화하고 다시 편성</button></div>
  </dialog>`
}

function render(focus?: string) {
  stopDefense()
  if(polar){
    app.innerHTML=header()+'<main class="shell" id="main">'+polarView()+'</main>'+dialogs()
    colony?.detach()
    bindPolar(()=>render('page-title'))
    if(focus)document.getElementById(focus)?.focus()
    return
  }
  if(wave && live)openWave(0)
  const hintOpen = app.querySelector<HTMLDetailsElement>('.hint')?.open
  app.innerHTML = `${header()}<main id="main" tabindex="-1" class="shell">
    <div id="message" class="${message ? 'message' : ''}" role="status">${escape(message)}</div>
    ${!wave && !live && !showDebrief && (!mission||mission.status==='playing')?polarLink()+alertBar():''}
    ${wave?defenseView(cityControls()+renderFieldArt(defensePlots)):mission ? mission.status === 'playing' || showDebrief ? playing(mission) : result(mission) : setup()}
    <footer>교육용 가상 모델 · 자원과 점수는 게임 지표이며 실제 생존 확률이나 정밀 예측값이 아닙니다.</footer>
    </main>${dialogs()}`
  const plotButton = app.querySelector<HTMLButtonElement>(`[data-plot="${activePlot}"]`)
  plotButton?.setAttribute('data-selected', 'true')
  plotButton?.setAttribute('aria-pressed', 'true')
  if (live) {
    app.querySelector('.field-board')?.classList.toggle('field-paused', live.paused)
    const pause = app.querySelector<HTMLButtonElement>('#pause-live')!
    pause.textContent = live.paused ? '시간 다시 흐르게' : '시간 멈춤'
    drawLive()
  }
  updateAtlas()
  refreshColony()
  mountDefense()
  if (hintOpen) app.querySelector<HTMLDetailsElement>('.hint')?.setAttribute('open', '')
  if (focus) document.getElementById(focus)?.focus({ preventScroll: !['page-title', 'report-title'].includes(focus) })
}

async function persist(next: MissionRecord) {
  try {
    await repository.save(next)
    message = ''
  } catch {
    message = '브라우저에 기록을 저장할 수 없습니다. 이 탭에서는 계속 진행할 수 있습니다.'
  }
}

async function reset() {
  try {
    await repository.clear()
    message = ''
  } catch {
    message = '이 브라우저의 저장 기록을 지울 수 없습니다.'
    render('reset')
    return
  }
  if (live) cancelAnimationFrame(live.frame)
  live = null
  record = null
  preflight=[]
  resetDefense()
  setPolar(false)
  build = []
  plots = emptyPlots()
  activePlot = 0
  fieldMessage = ''
  mission = null
  showDebrief = false
  plan = { ...defaultPlan }
  render('page-title')
}

function download() {
  if (!mission || !record) return
  const contents = JSON.stringify({ ...record, status: mission.status, score: score(mission), history: mission.history }, null, 2)
  const path = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = path
  link.download = 'mission-mars-2050-result.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(path), 1000)
}

app.addEventListener('input', event => {
  const target = event.target
  if (target instanceof HTMLInputElement && target.id === 'seed') settings = { ...settings, seed: target.value }
})

app.addEventListener('change', event => {
  const target = event.target
  if (!(target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) return
  const { id, value } = target
  if (id === 'grade') settings = { ...settings, grade: Number(value) as Settings['grade'] }
  if (id === 'difficulty') settings = { ...settings, difficulty: value as Settings['difficulty'] }
  if (id === 'policy') plan = { ...plan, policy: value as Plan['policy'] }
  if (id === 'task') plan = { ...plan, task: value as Plan['task'], gear: build.includes(plan.gear) ? plan.gear : build[0] ?? defaultPlan.gear }
  if (id === 'repair-gear') plan = { ...plan, gear: value as Gear }
  if (id === 'reserve-supply') plan = { ...plan, supply: value as Plan['supply'] }
  if (target.name === 'response') plan = { ...plan, response: Number(value) }
  if (id !== 'seed') render(id)
})

app.addEventListener('click', async event => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest('button')
  if (!button || button.disabled || pending) return
  pending = true
  try {
    if (roomId !== null && ['start','advance','finish-live'].includes(button.id)) {
      await syncRoom()
      if (!connected || room?.state !== 'running') return
    }
    if(button.id==='to-polar'){setPolar(true);render('page-title');return}
    if(button.dataset.wave!==undefined){
      const next=Number(button.dataset.wave)
      if(!next||!roomId||room?.wave===next){
        if(polar && next){fromWorld=true;setPolar(false)}
        if(!next && (fromWorld||room?.world)){setPolar(true);fromWorld=false}
        openWave(next);render('page-title')
      }
      return
    }
    const gear = button.dataset.gear as Gear | undefined
    if (button.dataset.plot !== undefined) {
      const index = Number(button.dataset.plot)
      if (!isPlot(index)) return
      activePlot = index
      fieldMessage = ''
      render()
      app.querySelector<HTMLButtonElement>(`[data-plot="${index}"]`)?.focus({preventScroll:true})
    }
    if (gear && !mission && !plots[activePlot] && !build.includes(gear)) {
      const spent = build.reduce((sum,id) => sum + equipment[id].price,0)
      if (spent + equipment[gear].price > initialBudget) return
      plots[activePlot] = gear
      build = [...build, gear]
      newPlot = activePlot
      fieldMessage = `${activePlot+1}구역에 ${equipment[gear].name} 건설 완료. ${equipment[gear].effect}.`
      const next = plots.findIndex(plot => plot === null)
      if (next >= 0) activePlot = next
      render()
      newPlot = undefined
    }
    const expansion = button.dataset.expand as Gear | undefined
    if (expansion && mission && record && !live && !showDebrief) {
      const order = {turn:mission.history.length,plot:activePlot,gear:expansion}
      mission = expandBase(mission,order)
      plots = [...mission.layout!]
      build = plots.filter((id):id is Gear => id !== null)
      record = {...record,expansions:[...(record.expansions ?? []),order]}
      await persist(record)
      newPlot = activePlot
      fieldMessage = `${activePlot+1}구역에 ${equipment[expansion].name} 건설 완료`
      render()
      newPlot = undefined
    }
    if (button.id === 'remove-structure' && !mission) {
      const removed = plots[activePlot]!
      build = build.filter(id => id !== removed)
      plots[activePlot] = null
      fieldMessage = `${equipment[removed].name} 철거 · ${equipment[removed].price} P 반환`
      render()
    }
    if (button.id === 'cancel-survey' && !live) {
      delete plan.survey
      fieldMessage = '출동 예약을 취소했습니다.'
      render('send-survey')
    }
    if (button.id === 'send-survey' && mission && record && !showDebrief) {
      const next = { ...plan, survey: activePlot }
      if (live) {
        if (plan.survey !== undefined) return
        const destination = runTurn(mission, next)
        const updated = { ...record, plans: [...record.plans.slice(0,-1), next] }
        live.surveyStart = live.elapsed
        live.destination = destination
        record = updated
        plan = next
        await persist(updated)
        void publishAtlas()
      } else {
        if (next.response >= 0) runTurn(mission, next)
        plan = next
      }
      fieldMessage = `${activePlot+1}구역 ${zone(activePlot).name} · ${live ? '현장 조사 출동' : '출동 예약됨'}`
      render()
    }
    if (button.id === 'help') app.querySelector<HTMLDialogElement>('#help-dialog')?.showModal()
    if (button.id === 'reset' || button.id === 'retry') app.querySelector<HTMLDialogElement>('#reset-dialog')?.showModal()
    if (button.id === 'confirm-reset') await reset()
    if (button.id === 'start') {
      settings = { ...settings, seed: settings.seed.trim() }
      if (!isSettings(settings)) {
        message = '1~32자의 임무 시드를 입력하세요.'
        render('seed')
        return
      }
      fieldMessage = ''
      record = { version: missionVersion, equipment: [...build], layout: [...plots], settings, plans: [],network:true,deliveries:[...preflight] }
      mission = replay(record)
      await persist(record)
      render('page-title')
    }
    if (button.id === 'advance' && mission && record) {
      fieldMessage = ''
      const destination = runTurn(mission, plan)
      record = { ...record, plans: [...record.plans, { ...plan }] }
      await persist(record)
      startTurn(destination)
      void publishAtlas()
    }
    if (button.id === 'pause-live') toggleTime(button)
    if (button.id === 'finish-live') finishTurn()
    if (button.id === 'continue') {
      showDebrief = false
      fieldMessage = ''
      plan = { ...defaultPlan }
      render('page-title')
    }
    if (button.id === 'print') window.print()
    if (button.id === 'download') download()
  } catch (error) {
    message = (error as Error).message
    render(button.id)
  } finally {
    pending = false
  }
})

function mountDefense(){
 if(!wave)return
 const reward=wave+2
 const claimed=()=>!!(record?.deliveries??preflight).some(d=>d.job===reward)
 bindDefense(claimed(),()=>{
   if(!claimed() && (!mission||mission.status==='playing'))receiveCargo(reward)
   if(fromWorld || room?.world){setPolar(true);fromWorld=false}
   openWave(0);render('page-title')
 })
}
async function init() {
  if (roomId !== null) {
    await syncRoom()
    if (!room) {
      setTimeout(() => void init(), 3000)
      return
    }
    repository = new LocalMissionRepository(undefined, 'mission-mars-2050/class/'+room.id+'/'+room.session)
    settings = { ...settings, grade: Number(room.id[0]) as Settings['grade'], seed: 'ARES-'+room.session }
    setInterval(() => void publishAtlas(), 7000)
    if (!firebaseHosted) setInterval(() => void syncRoom(), 2500)
  }
  try {
    record = await repository.load()
    if (record) {
      mission = replay(record)
      settings = record.settings
      build = Object.keys(mission.durability) as Gear[]
      plots = mission.layout ? [...mission.layout] : emptyPlots().map((_, i) => build[i] ?? null)
    }
  } catch {
    message = '저장된 임무를 불러올 수 없습니다. 새 연습 임무를 시작할 수 있습니다.'
  }
  if(roomId){
    signalChanged()
    if(room?.world && !wave)setPolar(true)
    document.addEventListener('polar-update',()=>{
      if(!live && !wave){setPolar(!!room?.world);render('page-title')}
    })
    document.addEventListener('mars-atlas',()=>{
      if(signalChanged() && !live){setPolar(!wave && !!room?.world);render('page-title')}
    })
  }
  render()
  try {
    const {createColony}=await import('./colony.ts')
    colony=createColony()
    refreshColony()
    mountDefense()
  } catch (error) {
    console.warn('3D 지도 초기화 실패',error)
    colony?.detach()
    colony=null
    render()
  }
}

void init()
