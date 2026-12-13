import {app} from '../server.mjs'
import {buildMissions} from '../public/missions.mjs'
import {execFileSync} from 'node:child_process'
import {mkdtemp,copyFile,readFile,rm,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const dir=await mkdtemp(join(tmpdir(),'world-players-'))
const accountPath=join(dir,'accounts.json')
const redisUrl=process.env.IGROLAB_TEST_REDIS_URL||''
async function burst(users,cookies){
  const server=app({accountPath,catalogPath:join(dir,'catalog-'+users+'.json'),redisUrl,key:'',router:null,imageKey:''})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try{
    const origin='http://127.0.0.1:'+server.address().port
    const gameSpec=buildMissions('Футбол · Курьер · Кафе',null,'normal')
    const world='draft-abcd-'+users,times=[],errors=[],codes={}
    async function player(i){
      const call=async(op,revision,extra={})=>{
        const body={v:1,op,world,...extra,...(op==='read'?{}:{revision,requestId:'save'+revision})}
        const t=performance.now()
        const res=await fetch(origin+'/api/v1/world',{method:'POST',
          headers:{origin,cookie:'igrolab_session='+cookies[i],'content-type':'application/json'},
          body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
        const data=await res.json()
        times.push(performance.now()-t)
        codes[res.status]=(codes[res.status]||0)+1
        assert.equal(res.status,200,op+' '+res.status)
        return data
      }
      await call('open',0,{draft:world,gameSpec})
      const packet={frames:[{dx:1,dz:0,dt:.05,action:false,repeat:i+1}]}
      const first=await call('step',1,packet)
      assert.equal(first.state.programState.steps,i+1)
      const retry=await call('step',1,packet)
      assert.equal(retry.replayed,true)
      assert.equal(retry.revision,2)
      const gift={events:[{op:'talk',id:'intro',quest:'guide'},{op:'choose',id:'help',quest:'guide',choice:'help'},{op:'talk',id:'thanks',quest:'guide'}]}
      await call('batch',2,gift)
      assert.equal((await call('batch',2,gift)).replayed,true)
      await call('step',3,{frames:[{dx:0,dz:1,dt:.05,action:false,repeat:20}]})
      const saved=await call('read')
      assert.equal(saved.revision,4)
      assert.equal(saved.state.programState.steps,i+21)
      assert.equal(saved.state.rewards.length,1)
      assert.equal(saved.state.npcs.guide.trust,2)
    }
    const start=performance.now()
    await Promise.all(Array.from({length:users},(_,i)=>player(i).catch(e=>errors.push({i,error:e.message.slice(0,90)}))))
    const ms=Math.round(performance.now()-start)
    times.sort((a,b)=>a-b)
    const p=q=>Math.round(times[Math.ceil(times.length*q)-1]*10)/10
    console.log(JSON.stringify({users,redis:!!redisUrl,requests:times.length,codes,ms,latencyMs:{p50:p(.5),p95:p(.95),p99:p(.99)},errors}))
    if(errors.length||times.length!==users*7)process.exitCode=1
  }finally{await new Promise(r=>server.close(r))}
}
try{
  for(const name of ['main.go','go.mod'])await copyFile(new URL('../auth/'+name,import.meta.url),join(dir,name))
  await copyFile(new URL('./players.go.txt',import.meta.url),join(dir,'players_test.go'))
  execFileSync('go',['test','-count=1','-run','^TestLocalPlayers$','.'],{cwd:dir,stdio:'inherit'})
  const file=join(dir,'sessions.json')
  const cookies=JSON.parse(await readFile(file,'utf8'))
  await unlink(file)
  assert.equal(new Set(cookies).size,100)
  for(const n of [50,100])await burst(n,cookies)
}finally{await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:120})}
