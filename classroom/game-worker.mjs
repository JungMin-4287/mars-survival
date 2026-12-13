export default {async fetch(req,env) {
  const path = new URL(req.url).pathname
  if (path.startsWith('/api/control/') && req.headers.get('origin')==='https://mission-mars-2050-control.daemos2.chatgpt.site') {
    const headers={'Access-Control-Allow-Origin':req.headers.get('origin'),'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'X-Mars-Control, Content-Type','Vary':'Origin'}
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers})
    const response=await roomApi(req,env)
    for (const [key,value] of Object.entries(headers)) response.headers.set(key,value)
    return response
  }
  if (/^\/api\/(control|room|survey|lobby|vote)\/[1-3]-[1-8]$/.test(path)) return roomApi(req,env)
  const name = path==='/' ? '/index.html' : path
  if (!Object.hasOwn(files,name)) return new Response(null,{status:404})
  const type = name.endsWith('.html')?'text/html':name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'image/svg+xml'
  return new Response(files[name],{headers:{'Content-Type':type+'; charset=utf-8','Referrer-Policy':'no-referrer'}})
}}
