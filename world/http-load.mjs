import {app} from '../server.mjs'
import {kitchenDemo} from '../forge.mjs'
import {randomUUID} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const dir=await mkdtemp(join(tmpdir(),'igrolab-http-load-'))
const server=app({catalogPath:join(dir,'catalog.json'),redisUrl:'',key:''})
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const post=(route,body,cookie='',prefer='')=>fetch(origin+'/api/v1/'+route,{
    method:'POST',headers:{origin,cookie,prefer,'content-type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
  const cookies=[]
  for(const letter of 'ABCDEFGHIJ'){
    const r=await post('session',{action:'register',login:'LoadFox'+letter,password:randomUUID()})
    await r.text()
    assert.equal(r.status,201)
    cookies.push(r.headers.get('set-cookie').split(';')[0])
  }
  const gameSpec=kitchenDemo('Пиццерия в городе',null,'normal')
  const times=[],errors=[],bytes={full:[],short:[]}
  const start=performance.now()
  const run=async i=>{
    const world='draft-abcd-'+(i%5+1),cookie=cookies[Math.floor(i/5)]
    let revision=0
    async function send(op,extra={},compact=false){
      const t=performance.now()
      const r=await post('world',{op,world,v:1,...extra,
        ...(op==='read'?{}:{revision,requestId:'r'+revision})},cookie,compact?'return=minimal':'')
      const body=await r.text()
      times.push(performance.now()-t)
      const data=JSON.parse(body)
      assert.equal(r.status,200,op+': HTTP '+r.status)
      if(op!=='read')revision++
      assert.equal(data.revision,revision)
      if(op==='step')bytes[compact?'short':'full'].push(Buffer.byteLength(body))
      return data
    }
    await send('open',{draft:world,gameSpec})
    const frames=[{dx:0,dz:0,dt:1/60,action:false,repeat:i+1}]
    const full=await send('step',{frames})
    assert.equal(full.state.programState.steps,i+1)
    const ack=await send('step',{frames},true)
    assert.equal(ack.steps,(i+1)*2)
    assert.ok(!ack.state)
    await send('batch',{events:[{op:'talk',id:'intro',quest:'guide'}]})
    const saved=await send('read')
    assert.equal(saved.state.programState.steps,(i+1)*2)
    assert.equal(saved.state.npcs.guide.state,'ready')
  }
  await Promise.all(Array.from({length:50},(_,i)=>run(i).catch(e=>errors.push(String(e.message).slice(0,120)))))
  const ms=Math.round(performance.now()-start)
  times.sort((a,b)=>a-b)
  const p=n=>Math.round(times[Math.ceil(times.length*n)-1]*10)/10
  const mean=a=>Math.round(a.reduce((n,x)=>n+x,0)/a.length)
  console.log(JSON.stringify({users:10,worlds:50,requests:times.length,ms,errors,
    latencyMs:{p50:p(.5),p95:p(.95),p99:p(.99)},meanFullBytes:mean(bytes.full),meanAckBytes:mean(bytes.short)}))
  if(errors.length)process.exitCode=1
}finally{
  await new Promise(resolve=>server.close(resolve))
  await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:120})
}
