import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtemp,rm} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {sessionQueue} from './session-queue.mjs'
import {sqlite} from './storage.mjs'
import {groupWrites} from './group-write.mjs'

const request=()=>new EventEmitter()
test('session queue verifies all requests separately and preserves capacity',async()=>{
  const q=sessionQueue(3)
  let inFlight=0,peak=0,calls=0
  const replies=await Promise.all(Array.from({length:80},(_,i)=>q.verify(async()=>{
    calls++
    peak=Math.max(peak,++inFlight)
    await new Promise(r=>setImmediate(r))
    inFlight--
    return i%7===0?null:'user'+i
  },request())))
  assert.equal(peak,3)
  assert.equal(calls,80)
  replies.forEach((v,i)=>assert.equal(v,i%7===0?null:'user'+i))
  q.close()
})
test('overload, disconnect, timeout and shutdown never grant a session',async()=>{
  const q=sessionQueue(1,1,30)
  let unlock
  const running=q.verify(()=>new Promise(r=>{unlock=r}),request())
  const denied={code:'SESSION_BUSY'}
  const check=()=>assert.fail('should not run')
  const client=request()
  const pending=q.verify(check,client)
  await assert.rejects(q.verify(check,request()),denied)
  client.emit('aborted')
  await assert.rejects(pending,denied)
  assert.equal(client.listenerCount('aborted'),0)
  await assert.rejects(q.verify(check,request()),denied)
  const last=q.verify(check,request())
  q.close()
  await assert.rejects(last,denied)
  unlock('user')
  assert.equal(await running,'user')
  await assert.rejects(q.verify(check,request()),denied)
})
test('failed verifier releases its slot',async()=>{
  const q=sessionQueue(1)
  await assert.rejects(q.verify(()=>{throw Error('offline')},request()),/offline/)
  assert.equal(await q.verify(()=>null,request()),null)
  q.close()
})
test('savepoint rolls back partial receipts without affecting neighboring writes',async t=>{
  const db=sqlite(':memory:')
  t.after(()=>db.close())
  const token=x=>['request',x,x]
  await db.commit('a',0,{n:1},[token('used')])
  const jobs=await Promise.allSettled([
    db.commit('b',0,{n:10},[token('used')]),
    db.commit('a',1,{n:2},[token('new'),token('used')]),
    db.commit('c',0,{n:11},[token('used')]),
    db.commit('a',0,{n:3},[token('stale')])
  ])
  assert.deepEqual(jobs.map(x=>x.reason?.code??x.value),[1,'CONFLICT',1,'CONFLICT'])
  assert.equal(db.lookup('a','request','new'),undefined)
  assert.equal((await db.read('a')).state.n,1)
  assert.equal((await db.read('c')).state.n,11)
})
test('outer failure never acknowledges a partial group',async()=>{
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE fixture(n INTEGER)')
  const queue=groupWrites(db,job=>{
    db.prepare('INSERT INTO fixture VALUES (?)').run(job.n)
    if(job.n===2)throw Error('disk error')
  })
  const results=await Promise.allSettled([1,2,3].map(n=>queue.add({size:1,n,expected:0})))
  assert.ok(results.every(x=>x.reason?.message==='disk error'))
  assert.equal(db.prepare('SELECT count(*) AS n FROM fixture').get().n,0)
  assert.equal(await queue.add({size:1,n:4,expected:0}),1)
  queue.close()
  db.close()
})
test('compressed journal survives close and reopen alongside original plain JSON',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'world-codec-'))
  const file=join(dir,'fixture.sqlite')
  let store=sqlite(file)
  t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true,maxRetries:5})})
  const inputs=Array.from({length:130000},(_,i)=>[i%2,0,false,1/60,1])
  const state={programState:{inputs,steps:inputs.length}}
  assert.ok(Buffer.byteLength(JSON.stringify(state))>4194304)
  await store.commit('old',0,{n:1},[])
  await store.commit('long',0,state,[['request','r','digest']])
  store.close()
  store=sqlite(file)
  assert.equal((await store.read('old')).state.n,1)
  const restored=await store.read('long')
  assert.equal(restored.state.programState.steps,130000)
  assert.equal(JSON.stringify(restored.state),JSON.stringify(state))
  assert.equal(store.lookup('long','request','r').rev,1)
  await assert.rejects(store.commit('long',1,{programState:{inputs:[]},data:'a'.repeat(16777216)},[]),{code:'TOO_LARGE'})
  assert.equal((await store.read('long')).revision,1)
})
