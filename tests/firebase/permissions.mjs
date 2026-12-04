import {readFile} from 'node:fs/promises'
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing'
import {doc,getDoc,setDoc,collection,getDocs,writeBatch,updateDoc} from 'firebase/firestore'
import {test} from 'node:test'

test('Firebase teacher approval, session ownership and scoped student channel reads', async()=>{
  const testEnv=await initializeTestEnvironment({projectId:'demo-mission-mars',firestore:{rules:await readFile('firestore.rules','utf8')}})
  try {
    const google=uid=>testEnv.authenticatedContext(uid,{firebase:{sign_in_provider:'google.com'}}).firestore()
    const teacher=google('teacher'),other=google('other'),student=testEnv.authenticatedContext('anon',{firebase:{sign_in_provider:'anonymous'}}).firestore()
    const code='0'.repeat(32),path='sessions/'+code
    await testEnv.withSecurityRulesDisabled(async c=>{for(const id of ['teacher','other']) await setDoc(doc(c.firestore(),'teachers',id),{approved:true})})
    await assertFails(setDoc(doc(google('stranger'),'teachers/stranger'),{}))
    const batch=writeBatch(teacher)
    batch.set(doc(teacher,'teachers/teacher/channels/1-1'),{code})
    batch.set(doc(teacher,path),{owner:'teacher',id:'1-1',state:'waiting',speed:1,note:'',rev:0,session:1})
    await assertSucceeds(batch.commit())
    await assertFails(getDoc(doc(other,'teachers/teacher/channels/1-1')))
    await assertFails(getDoc(doc(other,path)))
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(),path)))
    await assertSucceeds(getDoc(doc(student,path)))
    await assertFails(getDocs(collection(student,'sessions')))
    await assertFails(updateDoc(doc(student,path),{state:'running',rev:1}))
    await assertSucceeds(updateDoc(doc(teacher,path),{state:'running',rev:1}))
    const atlas=doc(student,path+'/atlas/1')
    await assertSucceeds(setDoc(atlas,{'1':true},{merge:true}))
    await assertSucceeds(setDoc(atlas,{'2':true},{merge:true}))
    await assertFails(setDoc(atlas,{'3':true}))
    await assertFails(setDoc(atlas,{'8':true},{merge:true}))
    await assertFails(setDoc(doc(student,path+'/atlas/2'),{'0':true}))
    await assertFails(updateDoc(doc(teacher,path),{state:'waiting',rev:2}))
    await assertSucceeds(updateDoc(doc(teacher,path),{state:'paused',rev:2}))
    await assertFails(setDoc(atlas,{'4':true},{merge:true}))
  } finally {await testEnv.cleanup()}
})
