const html = /*HTML*/null
const origin = 'https://mission-mars-2050-jungmin.daemos2.chatgpt.site'
export default {async fetch(req,env) {
  const url=new URL(req.url)
  if (!req.headers.get('oai-authenticated-user-id')) return new Response('교사 계정으로 로그인하세요.',{status:403})
  if (url.pathname==='/' && req.method==='GET') return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})
  if (!/^\/api\/control\/[1-3]-[1-7]$/.test(url.pathname)) return new Response(null,{status:404})
  if (req.method!=='GET' && (req.method!=='POST'||req.headers.get('origin')!==url.origin || !req.headers.get('content-type')?.startsWith('application/json'))) return new Response(null,{status:403})
  return fetch(origin+url.pathname,{method:req.method,headers:{Authorization:'Bearer '+env.MISSION_CONTROL_KEY,'Content-Type':'application/json'},body:req.method==='POST'?await req.text():undefined,redirect:'error'})
}}
