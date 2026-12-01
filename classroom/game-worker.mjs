export default {async fetch(req,env) {
  const path = new URL(req.url).pathname
  if (/^\/api\/(control|room)\/[1-3]-[1-7]$/.test(path)) return roomApi(req,env)
  const name = path==='/' ? '/index.html' : path
  if (!Object.hasOwn(files,name)) return new Response(null,{status:404})
  const type = name.endsWith('.html')?'text/html':name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'image/svg+xml'
  return new Response(files[name],{headers:{'Content-Type':type+'; charset=utf-8','Referrer-Policy':'no-referrer'}})
}}
