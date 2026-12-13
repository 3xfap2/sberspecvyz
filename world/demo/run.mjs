import {createRun} from '../../public/season.mjs'
import {app} from '../../server.mjs'
import {createProgram,walkTo} from '../../public/game-program.mjs'
import {suitableText} from '../../game-spec.mjs'
import {offlineGame,stories} from './stories.mjs'
import {randomUUID,createHash} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile,stat} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'

// Standalone local test harness. Temporary users and database, no application data.
const world='draft-cafe-65'
async function withServer(fn){
  const dir=await mkdtemp(join(tmpdir(),'igrolab-proof-'))
  let server,origin,cookie
  async function stop(){
    if(server?.listening)await new Promise(r=>server.close(r))
  }
  async function start(){
    await stop()
    server=app({key:'',imageKey:'',router:null,redisUrl:'',catalogPath:join(dir,'catalog.json')})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    origin='http://127.0.0.1:'+server.address().port
  }
  async function post(route,body,session=cookie){
    return fetch(origin+'/api/v1/'+route,{method:'POST',
      headers:{'content-type':'application/json',origin,cookie:session??''},
      body:JSON.stringify(body),signal:AbortSignal.timeout(30000)})
  }
  async function user(login){
    const res=await post('session',{action:'register',login,password:randomUUID()},'')
    await res.text()
    assert.equal(res.status,201)
    return res.headers.get('set-cookie').split(';')[0]
  }
  async function call(data,status=200,session=cookie){
    const res=await post('world',{v:1,world,...data},session)
    const result=await res.json()
    if(res.status!==status)throw Error(data.op+' HTTP '+res.status+' expected '+status)
    return result
  }
  try{
    await start()
    cookie=await user('DemoFox')
    return await fn({post,call,user,start})
  }finally{
    await stop()
    await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:120})
  }
}

export function pathFor(spec){
  const game=createRun(spec,suitableText),frames=[]
  function step(dx,dz,action=false){
    if(game.ended)return
    assert.ok(frames.length<3600*(game.rounds||1))
    game.step(dx,dz,action,.05)
    const {x,z}=game.state
    frames.push({input:{dx,dz,action,dt:.05},point:[+x.toFixed(3),+z.toFixed(3),game.score,Number(action)]})
  }
  for(let round=0;round<(game.rounds||1);round++){
    if(round){assert.ok(game.waiting);step(0,0,true)}
    for(const item of (game.stage||spec).program.test){
      const o=game.objects.get(item.to)
      walkTo(game,o,step)
      if(item.press&&!game.waiting)step(0,0,true)
      for(let i=0;i<Math.round(item.wait*20)&&!game.waiting;i++)step(0,0)
    }
  }
  assert.equal(game.ended,'win')
  return frames
}

export function demo(){
  return withServer(async({post,call,user,start})=>{
    const author=await post('game-specs',{prompt:'Пиццерия на площади, 2 заказа',difficulty:'normal'})
    assert.equal(author.status,200)
    const {data}=await author.json()
    assert.equal(data.source,'demo')
    const specs=[data.game,await offlineGame(stories[0],true),await offlineGame(stories[1])]
    const output={chapters:[],checks:{}}
    let rev=0,seq=0
    const make=(op,extra)=>({op,...extra,revision:rev,requestId:'proof'+(++seq)})
    const write=async cmd=>{
      const response=await call(cmd)
      assert.equal(response.revision,rev+1)
      rev=response.revision
      return response.state
    }
    for(const [i,spec] of specs.entries()){
      const {report}=await call({op:'assess',gameSpec:spec})
      assert.equal(report.runs[0].outcome,'win')
      const state=await write(make(i?'chapter':'open',{draft:world,gameSpec:spec}))
      assert.equal(state.chapter,i+1)
      assert.equal(state.past.length,i)
      assert.equal(state.won,false)
      const startMap=createProgram(spec.program.code,suitableText)
      const targets=[...new Set(spec.program.test.map(t=>t.to))].map(id=>{
        const {x,z}=startMap.objects.get(id)
        return [x,z]
      })
      const chapter={targets,title:spec.title,story:spec.story,source:i?'fixture':'demo',report,
        hash:createHash('sha256').update(spec.program.code).digest('hex'),
        camp:state.camp,advice:(await call({op:'mentor',topic:'next'})).answer.text}
      if(i===0){
        await call({op:'read'},401,'')
        await call({op:'read'},404,await user('DemoOwl'))
        output.checks.private=true
        const batch=make('batch',{events:[
          {op:'talk',id:'intro',quest:'guide'},{op:'choose',quest:'guide',id:'aid',choice:'help'},
          {op:'talk',id:'thanks',quest:'guide'},
          {op:'sample',id:'miss',seconds:120,falls:4,errors:3,cleared:false,segment:'oven'}
        ]})
        const struggling=await write(batch)
        assert.equal(struggling.director.phase,'support')
        assert.equal(struggling.rewards.length,1)
        const accepted=await write(make('batch',{events:[{op:'decide',id:'ok',accept:true}]}))
        output.checks.delay=[accepted.parameters.hintDelay,accepted.segmentSettings.oven.parameters.hintDelay]
        assert.deepEqual(output.checks.delay,[8,4])
        await call({...batch,requestId:'late'},409)
        output.checks.conflict=true
      }else if(i===1){
        assert.equal(state.npcs.guide.trust,2)
        assert.equal(state.bonus.kind,'helper')
        await write(make('batch',{events:[{op:'talk',quest:'guide',id:'hello2'},
          {op:'choose',quest:'guide',id:'choice2',choice:'explore'}]}))
      }else{
        assert.deepEqual(state.camp.landmarks.map(x=>x.id),['beacon','atlas'])
        assert.equal(state.bonus.kind,'scout')
        chapter.nearby=(await call({op:'mentor',topic:'nearby'})).answer.text
      }
      const frames=pathFor(spec)
      const cut=Math.floor(frames.length/2)
      // The interpreter accepts 3600 frames per route, HTTP accepts 1200 per packet.
      let packet
      async function sendRange(from,to){
        let state
        for(let i=from;i<to;i+=1200){
          packet=make('step',{frames:frames.slice(i,Math.min(i+1200,to)).map(f=>f.input)})
          state=await write(packet)
        }
        return state
      }
      const half=await sendRange(0,cut)
      if(i===0){
        await start()
        const repeat=await call(packet)
        assert.equal(repeat.replayed,true)
        assert.equal(repeat.revision,rev)
        assert.deepEqual(repeat.state,half)
        assert.equal(repeat.state.rewards.length,1)
        output.checks.recovery={steps:half.programState.steps,revision:rev,rewards:repeat.state.rewards.length}
      }
      const final=await sendRange(cut,frames.length)
      assert.ok(final.won)
      assert.equal(final.programState.steps,frames.length)
      assert.equal(final.programState.score,frames.at(-1).point[2])
      assert.equal(final.director.phase,'celebrate')
      Object.assign(chapter,{points:frames.map(f=>f.point),score:final.programState.score,
        trust:final.npcs.guide.trust,revision:rev,events:final.director.log.map(e=>e.event)})
      output.chapters.push(chapter)
    }
    const last=await call({op:'read'})
    assert.equal(last.state.past.length,2)
    assert.equal(last.revision,rev)
    assert.equal(new Set(output.chapters.map(c=>c.hash)).size,3)
    output.checks.chapters=last.state.past.length+1
    output.checks.revision=rev
    return output
  })
}

export async function inspect(file){
  if((await stat(file)).size>131000)throw Error('GameSpec is too large')
  const raw=JSON.parse(await readFile(file,'utf8'))
  const gameSpec=raw?.data?.game??raw?.game??raw
  return withServer(async({call})=>(await call({op:'assess',gameSpec})).report)
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [flag,path]=process.argv.slice(2)
  if(flag==='--input'&&path){
    const report=await inspect(path)
    console.log(JSON.stringify(report,null,2))
    if(report.status!=='passed')process.exitCode=2
  }else if(!flag||flag==='--html'&&path){
    const result=await demo()
    if(path){
      const template=await readFile(new URL('template.html',import.meta.url),'utf8')
      const data=JSON.stringify(result).replaceAll('<','\\u003c')
      await writeFile(path,template.replace('/*RESULT*/null',()=>data),{flag:'wx'})
    }
    console.log(JSON.stringify(result,(key,v)=>key==='points'?v.length:v,2))
  }else throw Error('Expected --html new-file.html or --input game.json')
}
