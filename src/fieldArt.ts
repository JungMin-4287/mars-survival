import './fieldArt.css'
import { equipment, type Gear } from './catalog.ts'

type Point = readonly [number, number]

const plotsAt: readonly Point[] = [
  [252, 168], [511, 166], [138, 234], [645, 231],
  [240, 307], [548, 310], [116, 386], [677, 385],
]
const dock: Point = [377, 267]
const roadAt: readonly Point[] = [
  [290, 193], [476, 191], [210, 247], [563, 246],
  [298, 302], [483, 305], [165, 363], [608, 361],
]
const terrainNames = ['양지 능선', '얼음 퇴적층', '현무암 지대', '착륙 평원'] as const
const W = 800
const H = 466

// Each unit is lit from the upper left, with three distinct material faces.
function block(x: number, y: number, w: number, d: number, h: number, colors: readonly string[]) {
  const join = (points: Point[]) => points.map(p => p.join(',')).join(' ')
  const right: Point = [x + w, y + w * .34]
  const left: Point = [x - d, y + d * .48]
  const front: Point = [right[0] - d, right[1] + d * .48]
  const top = ([a,b]: Point): Point => [a,b-h]
  return '<g stroke-linejoin="round" stroke-width=".7" stroke="#594a46"><polygon fill="'+colors[2]+'" points="'+join([top(left),top(front),front,left])+'"/><polygon fill="'+colors[1]+'" points="'+join([top(front),top(right),right,front])+'"/><polygon fill="'+colors[0]+'" points="'+join([top([x,y]),top(right),top(front),top(left)])+'"/></g>'
}
const alloy = ['#f0e8ca','#61666b','#a3a29b']
const dark = ['#71818c','#323d4d','#505965']
const rust = ['#edac69','#8a4d37','#c2744e']
const blue = ['#9cdce3','#385c70','#58869a']
function tank(x:number, y:number, r:number, h:number, color:string, lid:string) {
  return `<g transform="translate(${x} ${y})"><path d="M${-r} ${-h}v${h}a${r} ${r*.42} 0 0 0 ${r*2} 0v${-h}Z" fill="${color}" stroke="#5e5551"/><path d="M${-r*.62} ${-h}v${h}" stroke="#fff3d9" opacity=".55" stroke-width="2"/><ellipse cy="${-h}" rx="${r}" ry="${r*.42}" fill="${lid}" stroke="#726361"/><path d="M${-r} -4a${r} ${r*.42} 0 0 0 ${r*2} 0" fill="none" stroke="#565656"/></g>`
}
function panel(x:number,y:number) {
  return `<g transform="translate(${x} ${y})"><path d="M-2 -12v15m16-9v12" stroke="#b9ab92" stroke-width="3"/><path d="m-24 -15 17-13 36 13-18 14Z" fill="#263f65" stroke="#b7c8c1" stroke-width="1.8"/><path d="m-16 -12 17-13m-9 16 17-13m-8 16 17-13m-34-10 35 13m-41-8 35 13" stroke="#6f9fbb" stroke-width=".9"/></g>`
}
function roverBody() {
  return `<ellipse cx="7" cy="5" rx="20" ry="5" fill="#332b2f" opacity=".4"/>${block(-8,-4,21,9,9,alloy)}<path d="m-13-10 8-4 12 4-8 5Z" fill="#395970"/><path d="M2 -9v-9l7-3" fill="none" stroke="#d6ceae" stroke-width="2.3"/><ellipse cx="9" cy="-21" rx="4" ry="2.4" fill="#e9a54f"/><g fill="#293440" stroke="#97968c" stroke-width="1.5"><circle cx="-13" cy="2" r="4"/><circle cx="-4" cy="5" r="4"/><circle cx="7" cy="6" r="4"/><circle cx="14" cy="2" r="3"/></g><path d="m9-6 5-2" stroke="#a3fff3" stroke-width="2"/>`
}
function fieldCrew() {
  return '<ellipse cx="2" cy="2" rx="10" ry="3" fill="#66493e" opacity=".55"/><g stroke="#535760" stroke-linecap="round"><path d="M-3-8-6 0m9-8 3 8" fill="none" stroke-width="4"/><path d="M-5-16-8-9m13-7 4 6" fill="none" stroke="#e0d5bd" stroke-width="3"/><rect x="-5" y="-18" width="10" height="12" rx="3" fill="#e4d8be"/><rect x="-6.5" y="-26" width="13" height="12" rx="5.5" fill="#e6d6b4"/><path d="M-3-23q4-2 8 0v3q-4 3-8 1Z" fill="#445668"/><path d="M-3-12h6" stroke="#dd814f" stroke-width="2"/></g>'
}
function terrainMark(i:number) {
  switch (i % 4) {
    case 0: return '<g fill="none" stroke="#eed1a5" stroke-width="1.3"><path d="m19-21 19 5m-14-9 18 6m-9-8 14 4"/></g>'
    case 1: return '<g fill="#bed8dc" stroke="#93b4bc"><path d="m20-25 10-5 5 3-9 6Zm13 6 10-4 6 3-11 4ZM7-27l7-3 4 2-6 3Z"/></g>'
    case 2: return '<g fill="#65595a" stroke="#63504e"><path d="m19-22 6-8 8 2 3 6-9 4Zm18 5 5-7 9 4-2 4-6 2Zm-31-8 3-5 6 3-1 3Z"/></g>'
    default: return ''
  }
}
function building(kind: Gear) {
  switch (kind) {
    case 'solar': return panel(-13,0)+panel(19,10)
    case 'electrolyzer': return block(3,-3,22,16,22,alloy)+tank(-16,-1,8,26,'#579298','#c0e2d5')+tank(-1,5,8,26,'#6aa5a7','#d1e9dc')+'<path d="M-16-28v-6l18 6v9" fill="none" stroke="#c4c4ac" stroke-width="3"/>'
    case 'recycler': return block(-10,-4,34,17,12,blue)+tank(-12,-2,12,14,'#6c919a','#b8dbcf')+tank(10,5,12,14,'#7296a2','#cfe6d8')+'<path d="m-23-14 8-7 24 7 6-4" fill="none" stroke="#e1ab77" stroke-width="2"/>'
    case 'greenhouse': return block(-9,-8,37,23,5,dark)+'<path d="M-30 0q-1-23 17-32l36 12q-17 6-18 31Z" fill="#83b9aa" stroke="#e1d8b1"/><path d="M5 11q-1-24 18-31 10 1 10 18Z" fill="#477c70" stroke="#c9c6a8"/><path d="M-22 3q0-23 17-32m-6 36q0-22 17-32m-30 15 33 11" fill="none" stroke="#ced6b7" stroke-width="2"/><path d="M12 7v-10l8-5V2" fill="#375c55"/>'
    case 'reactor': return tank(0,0,22,8,'#787471','#c7bfa3')+'<path d="M-15-9l4-29h22l5 29q-12 8-31 0Z" fill="#d1c1a7" stroke="#73645d"/><path d="m-12-26 23 3 2 7-26-3Z" fill="#d28651"/><ellipse cy="-38" rx="12" ry="4" fill="#53535e" stroke="#daceb3" stroke-width="3"/><path class="fa-steam" d="M-3-43q-8-7-2-16m11 14q-6-8 1-17" fill="none" stroke="#ead5bf" stroke-linecap="round" stroke-width="3"/>'
    case 'battery': return block(-10,-9,36,12,18,rust)+block(-16,1,36,12,18,alloy)+'<path d="m-19-11 22 8m-23-4 22 8" stroke="#677572" stroke-width="1.8"/><path d="m6-5 4 2" stroke="#a6fbd9" stroke-width="2.8"/>'
    case 'rover': return block(5,-7,25,18,16,dark)+'<path d="m-7-16 13 5 16-7-13-4Z" fill="#dab78a"/><g transform="translate(-4 5)">'+roverBody()+'</g>'
    case 'shield': return block(-8,-17,38,13,24,['#ac927b','#675955','#867365'])+block(-19,-4,35,14,18,['#c1a78a','#746458','#99816d'])+'<path d="m-28-17 33 12m-25-19 32 12m-13-23 32 12" stroke="#d8b494" stroke-width="1.5"/>'
  }
}
function rock(x:number,y:number,s:number,color:string) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="m-15 2 12-7 33 9-23 4Z" fill="#612e2e" opacity=".45"/><path d="m-14 0 6-11 12-4 13 10-5 7-15 2Z" fill="${color}"/><path d="m-8-11 12-4 13 10L1-7Z" fill="#e0a37c"/><path d="m1-7 16 2-5 7-15 2Z" fill="#885247"/></g>`
}
function terrainDetail() {
  let n=2050
  const rand=()=>((n=(n*1664525+1013904223)>>>0)/4294967296)
  let flecks=''
  for(let i=0;i<450;i++){
    const x=Math.floor(rand()*800), y=Math.floor(106+rand()*360)
    const size=1+rand()*4
    flecks+=`<path d="M${x} ${y}l${size.toFixed(1)} -.6" opacity="${(.12+rand()*.28).toFixed(2)}"/>`
  }
  return '<g stroke="#ffd0a1" stroke-width="1.1">'+flecks+'</g>'
}
const detail=terrainDetail()
const stones: [number,number,number,string][]=[
  [23,241,1.5,'#a56753'],[42,250,.53,'#bb8067'],[71,187,.5,'#a56753'],[96,168,.36,'#795b54'],
  [67,323,.85,'#a87463'],[21,369,.45,'#936352'],[342,114,.34,'#b5836b'],[448,127,.25,'#be8972'],
  [610,135,.53,'#bd866c'],[754,176,1.1,'#9c7769'],[715,167,.42,'#a47d6c'],[776,284,1.5,'#a86e5e'],
  [740,299,.52,'#ba816c'],[752,375,.65,'#b07c66'],[348,383,.6,'#aa725c'],[370,377,.3,'#ac7466'],
  [364,421,.85,'#a7715f'],[329,404,.48,'#c18c74'],[46,430,1.6,'#996552'],[70,441,.6,'#c18a77'],
  [562,432,.8,'#ab7565'],[765,448,2.5,'#98644e'],[716,438,.7,'#b77e62']
]
function habitat() {
  const unit = (x:number,y:number) => `<g transform="translate(${x} ${y})"><ellipse cx="5" cy="3" rx="34" ry="10" fill="#824f43"/><path d="M-29 0q-1-27 24-36 27-6 37 22l-1 10Q7 10-29 0Z" fill="#d1cfbe" stroke="#584e4d" stroke-width="1.5"/><path d="M-24-10q7-26 30-27m-13 38q-3-26 15-37m6 35q5-21 0-33" fill="none" stroke="#879294" stroke-width="2"/><path d="M-27-9q24 9 57-7v7q-31 17-58 8Z" fill="#587581"/><path d="m-9-8 2 6m11-7v7m11-11v7" stroke="#c5c9b8" stroke-width="2"/></g>`
  return `<g transform="translate(388 224)"><ellipse cx="11" cy="11" rx="73" ry="17" fill="#663e3b" opacity=".45"/>${unit(-24,-7)}${block(1,-5,28,15,11,alloy)}${unit(27,1)}${block(-10,4,20,17,12,dark)}<path d="m-19 3 13 4 9-4" fill="none" stroke="#8bf4df" stroke-width="2"/><path d="M34-33v-22" stroke="#d6cbb5" stroke-width="2"/><ellipse cx="34" cy="-55" rx="3" ry="2" fill="#f4ac71" class="fa-light"/><path d="m-9-25-11-13m3 2q-12 3-17-13 13 0 19 11Z" fill="#eae3cb" stroke="#65727c" stroke-width="2"/></g>`
}
let previousPlots: readonly (Gear|null)[] = []
let installedAt: number[] = []
let artSerial=0

export function renderFieldArt(plots: readonly (Gear|null)[], roverTarget?: number, newPlot?: number): string {
  const id='mars-field-'+(++artSerial)
  const now=Date.now()
  installedAt=plotsAt.map((_,i)=>plots[i] && previousPlots[i]!==plots[i] && (newPlot===undefined || newPlot===i)?now:installedAt[i]??0)
  previousPlots=[...plots]
  const pads=plotsAt.map(([x,y],i)=>{
    const kind=plots[i]
    const age=now-installedAt[i]
    return `<g transform="translate(${x} ${y})">${terrainMark(i)}<path d="m-47-2 44-21 49 17v4L2 19l-49-17Z" fill="${kind?'#917765':'#94634e'}" stroke="#894f3f"/><path d="m-47-2 44-21 49 17L2 15Z" fill="${kind?'#b7a18c':'#d69c74'}" stroke="${kind?'#d9c7a9':'#ebbc8c'}" stroke-width="1.3"/>${kind?`<g class="${age<750?'fa-building-rise':''}" style="animation-delay:-${Math.min(age,750)}ms">${building(kind)}<circle cx="20" cy="5" r="1.8" class="fa-light" fill="#a0f6cb"/></g>`:'<path d="m-37-2 10-5m13-7 10-5 11 4m17 6 11 4-9 4m-14 7-10 4-11-4m-14-5-11-4" fill="none" stroke="#ffe0ad" stroke-width="1.9"/><path d="m-9-3 18 1m-7-6-4 11" stroke="#fff0c9" stroke-width="2.4"/>'}</g>`
  })
  const ground=plotsAt.map(([x,y],i)=>`M${dock.join(' ')}L${roadAt[i].join(' ')}L${x} ${y}`).join(' ')
  const target=typeof roverTarget==='number' ? plotsAt[roverTarget] : undefined
  const route=target && roverTarget!==undefined ? `M${dock.join(' ')} L${roadAt[roverTarget].join(' ')} L${target[0]+23} ${target[1]+11}` : ''
  const buttons=plotsAt.map(([x,y],i)=>{
    const kind=plots[i]
    const name=kind?equipment[kind].name:'빈 부지'
    return `<button type="button" class="fa-plot ${kind?'fa-built':''}" data-plot="${i}" style="left:${x/W*100}%;top:${y/H*100}%" aria-label="${i+1}번 부지 · ${terrainNames[i%4]} · ${name}"><span><b>${i+1}</b>${kind?`<i>${name}</i>`:''}</span></button>`
  }).join('')
  return `<div class="fa-field" role="group" aria-label="아레스 기지 건설 및 탐사 지도">
  <svg class="fa-terrain" viewBox="0 0 800 466" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="${id}-sky" x2=".15" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#496070"/><stop offset=".55" stop-color="#d8aca0"/><stop offset="1" stop-color="#fbd5a6"/></linearGradient>
  <linearGradient id="${id}-soil" x1=".3" y1="0" x2=".7" y2="1"><stop stop-color="#cb9578"/><stop offset=".41" stop-color="#be7d5c"/><stop offset="1" stop-color="#a85f48"/></linearGradient></defs>
  <rect width="800" height="466" fill="url(#${id}-sky)"/><circle cx="655" cy="55" r="19" fill="#f8dbc1" opacity=".9"/>
  <path d="M0 88 68 78 104 65 127 65 132 59 179 58 198 64 245 68 294 79 367 76 412 70 461 72 484 65 534 64 559 55 602 55 627 70 700 74 800 65V140H0Z" fill="#ad8983"/>
  <path d="m0 89 41-9 44-22 22-1 12-17 53-2 8 7 29 2 10 18 27 4 25 14 85 14H0Z" fill="#9c7269"/><path d="m79 75 37-22 5-12 49-2 7 7-40 2-9 18-17 5-9 9Z" fill="#bc8a76"/><path d="m138 49-5 16 34 2-23 4 51 4-13-27Z" fill="#825e59"/>
  <path d="m543 94 48-8 32-18 42-4 12-13 54 3 15 14 54 12v29Z" fill="#b38778"/><path d="m675 63 7-10 47 3 6 8-37-3-8 5Z" fill="#d3a18a"/>
  <path d="M0 91q112-13 208 0t212-1q128-4 208 4t172-7v379H0Z" fill="url(#${id}-soil)"/>
  <g fill="none" stroke-linecap="round"><path d="M-49 164q114-43 214-46t207-12m104-7q160 3 270-5M-40 324q68-44 120-54m430 128q61-14 121-49t191-72" stroke="#e3ac84" opacity=".5" stroke-width="5"/><path d="M-31 337q84-43 111-53m398 134q72-13 164-61t166-69M23 146q82-27 139-29m244-8 91-5" stroke="#975b4c" opacity=".5" stroke-width="2"/></g>
  ${detail}${stones.map(s=>rock(...s)).join('')}
  <path d="${ground}" fill="none" stroke="#a97158" stroke-width="12" stroke-linejoin="round"/><path d="${ground}" fill="none" stroke="#d2a07b" stroke-width="6" stroke-linejoin="round"/><path d="${ground}" fill="none" stroke="#aa7d66" stroke-width="2.2" stroke-dasharray="3 5"/>
  ${pads.slice(0,2).join('')}${habitat()}${pads.slice(2).join('')}
  ${route?`<path data-survey-path d="${route}" fill="none" stroke="#97eddb" stroke-width="2.1" stroke-dasharray="5 5"/>`:''}
  <g transform="translate(${dock.join(' ')})" class="fa-rover"><g transform="scale(.78)">${plots.includes('rover')?roverBody():fieldCrew()}</g></g>
  <g class="fa-wind" fill="none" stroke="#ffe7b9" stroke-width="1.2" opacity=".5"><path d="M45 137q21-3 35-1m5 0 9-1m500 122q22-5 40-3M64 342q24-4 43-2m593-211 29-1"/></g>
  </svg>${buttons}</div>`
}
