import {newWorld,settle,validVote} from './polar.mjs'
import {commandSignature} from './sign.mjs'
export const rooms = Array.from({length:24}, (_, i) => (1 + Math.floor(i/8)) + '-' + (1 + i%8))
const states = ['waiting','running','paused','ended']
const transitions = {waiting:['waiting','running'],running:['running','paused','ended'],paused:['paused','running','ended'],ended:['ended','waiting']}
const json = (value,status=200) => Response.json(value,{status,headers:{'cache-control':'no-store'}})
const initial = id => ({id,state:'waiting',speed:1,note:'',rev:0,session:1})
async function accessCode(secret,id) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('student:'+id)))
  return [...bytes.slice(0,12)].map(n=>n.toString(16).padStart(2,'0')).join('')
}
export async function roomApi(req,env) {
  const url = new URL(req.url)
  const admin = url.pathname.startsWith('/api/control/')
  if (!env.MISSION_CONTROL_KEY || !env.BUCKET) return json({error:'서비스 연결 대기'},503)
  if (admin && req.headers.get('authorization') !== 'Bearer '+env.MISSION_CONTROL_KEY) {
    const [expiry,signature]=(req.headers.get('X-Mars-Control') || '').split('.')
    const expires=Number(expiry)
    if (!Number.isSafeInteger(expires) || expires<Date.now() || expires>Date.now()+30000) return json({},403)
    const expected=await commandSignature(env.MISSION_CONTROL_KEY,expires,req.method,url.pathname,await req.clone().text())
    if (signature!==expected) return json({},403)
  }
  const id = url.pathname.split('/').pop()
  if (!rooms.includes(id)) return json({},404)
  const code = await accessCode(env.MISSION_CONTROL_KEY,id)
  if (!admin && req.headers.get('X-Room-Code') !== code) return json({},403)
  const key = 'mars-room/'+id
  const object = await env.BUCKET.get(key)
  const current = object ? await object.json() : initial(id)
  const worldKey='mars-polar/'+id[0]
  const worldObject=async()=>env.BUCKET.get(worldKey)
  const attach=async row=>({...row,world:await (await worldObject())?.json()??null})
  const votePrefix=world=>'mars-vote/'+id[0]+'/'+world.id+'/'+world.round+'/'
  if(url.pathname.startsWith('/api/vote/')){
    if(req.method!=='POST')return json({},405)
    const vote=await req.json().catch(()=>null)
    if(!validVote(vote)||typeof vote.device!=='string'||!/^[a-f0-9]{32}$/.test(vote.device))return json({},400)
    const world=await (await worldObject())?.json()
    if(!world||current.state!=='running'||current.session!==vote.session||world.id!==vote.id||world.round!==vote.round||world.round>=6)return json({},409)
    const data=JSON.stringify({build:vote.build,field:vote.field,unit:vote.unit})
    const saved=await env.BUCKET.put(votePrefix(world)+id[2]+'/'+vote.device,data,{onlyIf:{etagDoesNotMatch:'*'},customMetadata:{vote:data}})
    return json({accepted:!!saved},saved?200:409)
  }
  if(admin && req.method==='POST'){
    const command=await req.clone().json().catch(()=>null)
    if(command?.polar){
      const previous=await worldObject(),world=await previous?.json()
      if((world?.id??null)!==command.id||(world?.round??0)!==command.round)return json({},409)
      let next
      if(command.polar==='new')next=newWorld(crypto.randomUUID())
      else if(command.polar==='advance'&&world&&world.round<6){
        const prefix=votePrefix(world)
        const page=await env.BUCKET.list({prefix,include:['customMetadata'],limit:1000})
        if(page.truncated)return json({},429)
        const votes=Array.from({length:8},()=>[])
        await Promise.all(page.objects.map(async item=>{
          const index=Number(item.key.slice(prefix.length,prefix.length+1))-1
          const data=item.customMetadata?.vote?JSON.parse(item.customMetadata.vote):await (await env.BUCKET.get(item.key))?.json()
          if(validVote(data)&&votes[index])votes[index].push(data)
        }))
        const protection=await Promise.all(votes.map(async(_,i)=>{
          const channel=await (await env.BUCKET.get('mars-room/'+id[0]+'-'+(i+1)))?.json()
          return (channel?.defenses??[]).filter(mark=>Math.floor(mark/15)+1===channel.wave).length
        }))
        next=settle(world,votes,protection)
      }else return json({},400)
      const saved=await env.BUCKET.put(worldKey,JSON.stringify(next),{onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'}})
      return saved?json(next):json({},409)
    }
  }
  const prefix = 'mars-lobby/'+id+'/'+current.session+'/'
  if (url.pathname.startsWith('/api/lobby/')) {
    if(req.method!=='POST')return json({},405)
    const seat=await req.json().catch(()=>null)
    if(!seat || current.state!=='waiting' || seat.session!==current.session)return json({},409)
    if(typeof seat.device!=='string'|| !/^[0-9a-f]{32}$/.test(seat.device) ||
       !Number.isInteger(seat.team)||seat.team<0||seat.team>5||typeof seat.ready!=='boolean'||
       (seat.ready && (!seat.team || !seat.alias))||typeof seat.alias!=='string'|| (seat.alias!=='' && !/^[가-힣a-zA-Z]{2,10}$/.test(seat.alias)))return json({},400)
    const entry={team:seat.team,ready:seat.ready,alias:seat.alias,seen:Date.now()}
    await env.BUCKET.put(prefix+seat.device, JSON.stringify(entry),{customMetadata:{entry:JSON.stringify(entry)}})
    return json({ok:true})
  }
  if(admin && req.method==='GET' && current.state==='waiting'){
    const page=await env.BUCKET.list({prefix,include:['customMetadata'],limit:200})
    const seats=await Promise.all(page.objects.map(async obj=>obj.customMetadata?.entry?
      JSON.parse(obj.customMetadata.entry):await (await env.BUCKET.get(obj.key))?.json()))
    return json(await attach({...current,code,seats:seats.filter(s=>s && Date.now()-s.seen<90000)}))
  }
  if (url.pathname.startsWith('/api/survey/')) {
    if (req.method !== 'POST') return json({},405)
    const action = await req.json().catch(()=>null)
    const field = action?.station !== undefined ? 'defenses' : 'surveyed'
    const index = field === 'defenses' ? action.station : action?.plot
    if (!Number.isInteger(index) || index < 0 || index > (field === 'defenses' ? 44 : 7)) return json({},400)
    if (field==='defenses' && current.wave!==1+Math.floor(index/15)) return json({},403)
    if (current.state !== 'running' || current.session !== action.session) return json({},409)
    const marks = [...new Set([...(current[field] || []), index])]
    if (marks.length !== current[field]?.length) {
      const written = await env.BUCKET.put(key, JSON.stringify({...current,[field]:marks}), {onlyIf:{etagMatches:object.etag}})
      if (!written) return json({},409)
    }
    return json(await attach({...current,[field]:marks}))
  }
  if (req.method === 'GET') return json(await attach(admin ? {...current,code} : current))
  if (!admin || req.method !== 'POST') return json({},405)
  const body = await req.json().catch(()=>null)
  if (!body || !states.includes(body.state) || !transitions[current.state].includes(body.state) || ![0.5,1,2].includes(body.speed) || typeof body.note!=='string' || body.note.length>150) return json({},400)
  if (body.rev!==current.rev) return json({},409)
  const wave = body.wave ?? current.wave ?? 0
  if(![0,1,2,3].includes(wave))return json({},400)
  const next = {...current,wave:body.state==='waiting'?0:wave,state:body.state,speed:body.speed,note:body.note,rev:current.rev+1,
    session:current.session+Number(current.state==='ended' && body.state==='waiting')}
  if (next.session !== current.session) { next.surveyed = []; next.defenses = [] }
  const write = await env.BUCKET.put(key,JSON.stringify(next),{onlyIf:object ? {etagMatches:object.etag} : {etagDoesNotMatch:'*'}})
  if(write && current.state==='waiting' && next.state==='running'){
    try{
      const {objects}=await env.BUCKET.list({prefix,limit:200})
      if(objects.length)await env.BUCKET.delete(objects.map(obj=>obj.key))
    }catch{/* The waiting list is never returned after the start. */}
  }
  return write ? json(await attach({...next,code})) : json({},409)
}
