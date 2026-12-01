export async function commandSignature(secret, expires, method, path, body) {
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(['control',expires,method,path,body]))))
  return [...bytes].map(n=>n.toString(16).padStart(2,'0')).join('')
}
