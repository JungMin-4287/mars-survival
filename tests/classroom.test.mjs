import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roomApi,rooms} from '../classroom/rooms.mjs'
import teacher from '../classroom/teacher.mjs'

test('24 classrooms have isolated controls, read-only join codes and independent session numbers',async()=>{
  const records=new Map()
  const env={MISSION_CONTROL_KEY:'test',BUCKET:{
    get:async key=>records.get(key),
    list:async({prefix})=>({objects:[...records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}),
    put:async(key,data,{onlyIf})=>{
      if(onlyIf && records.has(key) && records.get(key).etag!==onlyIf.etagMatches)return null
      const object={etag:crypto.randomUUID(),json:async()=>JSON.parse(data)}
      records.set(key,object)
      return object
    },
  }}
  const call=(id,{admin=true,key='test',body,code}={})=>roomApi(new Request('https://example.com/api/'+(admin?'control/':'room/')+id,{method:body?'POST':'GET',headers:{authorization:'Bearer '+key,'X-Room-Code':code||''},body:body&&JSON.stringify(body)}),env)
  assert.equal(rooms.length,24)
  const channels=await Promise.all(rooms.map(id=>call(id).then(r=>r.json())))
  assert.equal(new Set(channels.map(c=>c.code)).size,24)
  const [a,b]=channels
  assert.equal((await call(a.id,{key:'wrong'})).status,403)
  assert.equal((await call(b.id,{admin:false,code:a.code})).status,403)
  assert.equal((await call(a.id,{admin:false,code:a.code,body:a})).status,405)
  const join=async (device,team,ready)=>roomApi(new Request('https://example.com/api/lobby/'+a.id,{method:'POST',headers:{'X-Room-Code':a.code},body:JSON.stringify({session:1,team,ready,device,alias:'화성여우'})}),env)
  const devices=Array.from({length:30},(_,i)=>i.toString(16).padStart(32,'0'))
  await Promise.all(devices.map((device,i)=>join(device,i%5+1,i<11)))
  await join(devices[11],2,true)
  const seats=(await (await call(a.id)).json()).seats
  assert.equal(seats.length,30)
  assert.equal(seats.filter(s=>s.ready).length,12)
  assert.deepEqual((await (await call(b.id)).json()).seats,[])
  assert.equal((await (await call(a.id,{admin:false,code:a.code})).json()).seats,undefined)
  assert.equal((await join(devices[0],6,true)).status,400)
  let latest=a
  for(const state of ['running','paused','running','ended','waiting']){
    const command={...latest,state,speed:2,note:'탐사 장비 점검'}
    latest=await (await call(a.id,{body:command})).json()
    assert.equal(latest.state,state)
    const survey=(room,code,plot)=>roomApi(new Request('https://example.com/api/survey/'+room,{method:'POST',headers:{'X-Room-Code':code},body:JSON.stringify({session:1,plot})}),env)
    if(state==='running'){
      await survey(a.id,a.code,0)
      await survey(a.id,a.code,1)
      await survey(a.id,a.code,0)
      assert.deepEqual((await (await call(a.id,{admin:false,code:a.code})).json()).surveyed,[0,1])
      assert.equal((await survey(b.id,a.code,2)).status,403)
    } else assert.equal((await survey(a.id,a.code,2)).status,409)
    assert.equal((await (await call(a.id,{admin:false,code:a.code})).json()).note,command.note)
    assert.equal((await (await call(b.id)).json()).state,'waiting')
  }
  assert.equal(latest.session,2)
  assert.equal((await call(a.id,{body:{...a,state:'running'}})).status,409)
  assert.equal((await teacher.fetch(new Request('https://private.example/'),{})).status,403)
})

test('teacher ticket authorizes only its signed channel, command, and time window',async()=>{
  const {commandSignature}=await import('../classroom/sign.mjs')
  const env={MISSION_CONTROL_KEY:'testing-only',BUCKET:{get:async()=>null,list:async()=>({objects:[]})}}
  const path='/api/control/3-7',expires=Date.now()+15000
  const sign=async(time)=>time+'.'+await commandSignature(env.MISSION_CONTROL_KEY,time,'GET',path,'')
  const request=(route,ticket,method='GET')=>roomApi(new Request('https://test.example'+route,{method,headers:{'X-Mars-Control':ticket}}),env)
  const ticket=await sign(expires)
  assert.equal((await request(path,ticket)).status,200)
  assert.equal((await request('/api/control/3-6',ticket)).status,403)
  assert.equal((await request(path,ticket,'POST')).status,403)
  assert.equal((await request(path,await sign(Date.now()-1))).status,403)
})
