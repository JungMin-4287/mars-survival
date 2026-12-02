import {commandSignature} from './sign.mjs'
export const rooms = Array.from({length:21}, (_, i) => (1 + Math.floor(i/7)) + '-' + (1 + i%7))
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
  if (url.pathname.startsWith('/api/survey/')) {
    if (req.method !== 'POST') return json({},405)
    const action = await req.json().catch(()=>null)
    if (!action || !Number.isInteger(action.plot) || action.plot < 0 || action.plot > 7) return json({},400)
    if (current.state !== 'running' || current.session !== action.session) return json({},409)
    const surveyed = [...new Set([...(current.surveyed || []), action.plot])]
    if (surveyed.length !== current.surveyed?.length) {
      const written = await env.BUCKET.put(key, JSON.stringify({...current,surveyed}), {onlyIf:{etagMatches:object.etag}})
      if (!written) return json({},409)
    }
    return json({...current,surveyed})
  }
  if (req.method === 'GET') return json(admin ? {...current,code} : current)
  if (!admin || req.method !== 'POST') return json({},405)
  const body = await req.json().catch(()=>null)
  if (!body || !states.includes(body.state) || !transitions[current.state].includes(body.state) || ![0.5,1,2].includes(body.speed) || typeof body.note!=='string' || body.note.length>150) return json({},400)
  if (body.rev!==current.rev) return json({},409)
  const next = {...current,state:body.state,speed:body.speed,note:body.note,rev:current.rev+1,
    session:current.session+Number(current.state==='ended' && body.state==='waiting')}
  if (next.session !== current.session) next.surveyed = []
  const write = await env.BUCKET.put(key,JSON.stringify(next),{onlyIf:object ? {etagMatches:object.etag} : {etagDoesNotMatch:'*'}})
  return write ? json({...next,code}) : json({},409)
}
