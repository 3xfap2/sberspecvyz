// Run against an ephemeral local instance only. Keyless and isolated from real accounts.
import { app } from '../server.mjs';
import { kitchenDemo } from '../forge.mjs';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

const dir=await mkdtemp(join(tmpdir(),'igrolab-players-'));
const server=app({key:'',imageKey:'',redisUrl:'',catalogPath:join(dir,'catalog.json'),secureCookies:false});
const users=[],latencies=[];
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const call=async(path,cookie,body)=>{
    const start=performance.now();
    const response=await fetch(origin+'/api/v1/'+path,{method:body?'POST':'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    const data=await response.json();
    if(users.length===50)latencies.push(performance.now()-start);
    if(path==='session'&&body?.action==='register'&&response.status===429)return null;
    assert.ok(response.ok,path+' '+response.status+' '+JSON.stringify(data.error));
    if(body?.action==='register')return response.headers.get('set-cookie').split(';')[0];
    return data;
  };
  // Respect login quotas while preparing the accounts. Time only the simultaneous workload.
  for(let i=0;i<50;){
    const login='TestHero'+(i+1);
    const cookie=await call('session','',{action:'register',login,password:randomUUID()});
    if(!cookie){
      console.log('Registered',i,'waiting for next minute');
      await sleep(60200-Date.now()%60000);
      continue;
    }
    users.push({login,cookie});
    i++;
  }
  const gameSpec=kitchenDemo('Пиццерия в городе',null,'normal');
  const start=performance.now();
  const results=await Promise.allSettled(users.map(async({login,cookie},i)=>{
    const id='draft-'+(100+i)+'-abc';
    const get=async(path,body)=>(await call(path,cookie,body)).data;
    assert.equal((await get('session')).login,login);
    assert.deepEqual(await get('drafts'),{rev:0,drafts:[]});
    const draft={owner:login,id,gameSpec,idea:'Пиццерия',updatedAt:Date.now(),version:1,source:'demo'};
    assert.equal((await get('drafts',{rev:0,drafts:[draft]})).rev,1);
    const world=(op,revision,extra={})=>call('world',cookie,{world:id,v:1,op,...(op==='read'?{}:{revision,requestId:randomUUID()}),...extra});
    await world('open',0,{draft:id,gameSpec});
    for(let n=1;n<=4;n++)await world('step',n,{frames:[{dx:0,dz:0,dt:1/30,action:false,repeat:i+1}]});
    assert.equal((await world('read')).state.programState.steps,4*(i+1));
    assert.deepEqual(await get('drafts'),{rev:1,drafts:[draft]});
  }));
  const timeMs=Math.round(performance.now()-start);
  latencies.sort((a,b)=>a-b);
  const pct=n=>Math.round(latencies[Math.ceil(n*latencies.length)-1]);
  const failures=results.filter(r=>r.status==='rejected');
  console.log({users:users.length,requests:latencies.length,errors:failures.length,timeMs,p50:pct(.50),p95:pct(.95),p99:pct(.99)});
  if(failures.length)throw failures[0].reason;
  assert.equal(latencies.length,500);
}finally{
  await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:120});
}
