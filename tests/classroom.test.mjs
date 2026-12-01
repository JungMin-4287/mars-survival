import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roomApi,rooms} from '../classroom/rooms.mjs'
import teacher from '../classroom/teacher.mjs'

test('21 classrooms have isolated controls, read-only join codes and independent session numbers',async()=>{
  const records=new Map()
  const env={MISSION_CONTROL_KEY:'test',BUCKET:{
    get:async key=>records.get(key),
    put:async(key,data,{onlyIf})=>{
      if(records.has(key) && records.get(key).etag!==onlyIf.etagMatches)return null
      const object={etag:crypto.randomUUID(),json:async()=>JSON.parse(data)}
      records.set(key,object)
      return object
    },
  }}
  const call=(id,{admin=true,key='test',body,code}={})=>roomApi(new Request('https://example.com/api/'+(admin?'control/':'room/')+id,{method:body?'POST':'GET',headers:{authorization:'Bearer '+key,'X-Room-Code':code||''},body:body&&JSON.stringify(body)}),env)
  assert.equal(rooms.length,21)
  const channels=await Promise.all(rooms.map(id=>call(id).then(r=>r.json())))
  assert.equal(new Set(channels.map(c=>c.code)).size,21)
  const [a,b]=channels
  assert.equal((await call(a.id,{key:'wrong'})).status,403)
  assert.equal((await call(b.id,{admin:false,code:a.code})).status,403)
  assert.equal((await call(a.id,{admin:false,code:a.code,body:a})).status,405)
  let latest=a
  for(const state of ['running','paused','running','ended','waiting']){
    const command={...latest,state,speed:2,note:'탐사 장비 점검'}
    latest=await (await call(a.id,{body:command})).json()
    assert.equal(latest.state,state)
    assert.equal((await (await call(a.id,{admin:false,code:a.code})).json()).note,command.note)
    assert.equal((await (await call(b.id)).json()).state,'waiting')
  }
  assert.equal(latest.session,2)
  assert.equal((await call(a.id,{body:{...a,state:'running'}})).status,409)
  assert.equal((await teacher.fetch(new Request('https://private.example/'),{})).status,403)
})
