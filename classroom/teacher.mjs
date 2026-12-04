const html = /*HTML*/null
import {commandSignature} from './sign.mjs'
export default {async fetch(req,env) {
  const url=new URL(req.url)
  if (!req.headers.get('oai-authenticated-user-id')) return new Response('교사 계정으로 로그인하세요.',{status:403})
  if (url.pathname==='/' && req.method==='GET') return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})
  if (!/^\/api\/control\/[1-3]-[1-7]$/.test(url.pathname)) return new Response(null,{status:404})
  if (req.method!=='POST' || req.headers.get('origin')!==url.origin || !req.headers.get('content-type')?.startsWith('application/json')) return new Response(null,{status:403})
  const {method,body}=await req.json()
  if (!['GET','POST'].includes(method) || typeof body!=='string' || body.length>4096 || (method==='GET' && body)) return new Response(null,{status:400})
  if (!env.MISSION_CONTROL_KEY) return new Response(null,{status:503})
  const expires=Date.now()+20000
  const signature=await commandSignature(env.MISSION_CONTROL_KEY,expires,method,url.pathname,body)
  return Response.json({ticket:expires+'.'+signature},{headers:{'Cache-Control':'no-store'}})
}}
