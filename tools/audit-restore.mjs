import {app} from '../server.mjs';
import {mkdtemp,cp,rm,mkdir,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';

const root=await mkdtemp(join(tmpdir(),'igrolab-restore-'));
const login='TestBuilder', password=randomUUID(),id='draft-abcd-f001';
let server,origin,cookie='',saved;
const route=async(path,body)=>{
  const response=await fetch(origin+'/api/v1/'+path,{method:body?'POST':'GET',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  assert.ok(response.ok,path+' '+response.status+' '+JSON.stringify(result.error));
  if(path==='session'&&body)cookie=response.headers.get('set-cookie').split(';')[0];
  return result.data??result;
};
async function open(name){
  const dir=join(root,name);
  await mkdir(dir,{recursive:true});
  server=app({key:'',imageKey:'',redisUrl:'',catalogPath:join(dir,'published-games.json'),secureCookies:false});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  cookie='';
}
async function close(){
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
}
const snapshot=async()=>({
  drafts:await route('drafts'),games:await route('games'),feed:await route('messenger'),
  progress:(await route('world',{op:'read',v:1,world:id})).state
});
try{
  await open('initial');
  await route('session',{action:'register',login,password});
  const idea='Я детектив в музее';
  const {game}=await route('game-specs',{prompt:idea,difficulty:'normal'});
  const draft={owner:login,id,gameSpec:game,idea,art:'2'.repeat(144),updatedAt:Date.now(),version:2,past:[{gameSpec:game,source:'demo'}]};
  await route('drafts',{rev:0,drafts:[draft]});
  await route('games',{author:login,game});
  await route('messenger/posts',{author:login,text:'Нашёл картину в музее!',game});
  await route('world',{v:1,op:'open',world:id,draft:id,requestId:randomUUID(),revision:0,gameSpec:game});
  await route('world',{v:1,op:'step',world:id,requestId:randomUUID(),revision:1,frames:[{dx:0,dz:0,action:false,dt:1/30,repeat:45}]});
  saved=await snapshot();
  assert.equal(saved.progress.programState.steps,45);
  assert.equal(saved.games.length,1);
  assert.equal(saved.drafts.drafts[0].art,draft.art);
  assert.ok(saved.feed.posts.some(p=>p.author===login));
  if(process.argv.includes('--roblox')){
    for(const [reference,pattern] of [['https://www.roblox.com/games/920587237/Adopt-Me',/Adopt Me/i],['https://www.roblox.com/ru/games/4924922222/Brookhaven-RP',/Brookhaven/i],['https://www.roblox.com/games/2753915549/Blox-Fruits',/Blox Fruits/i],['Город мостов',/Город мостов/]]){
      const res=await route('game-inspiration',{reference});
      console.log(res.title,res.description?.length,res.notice);
      assert.match(res.title,pattern);
      if(reference.startsWith('https'))assert.ok(res.description?.length);
      assert.ok(res.questions?.liked&&res.questions.borrow);
    }
  }
  await close();
  await cp(join(root,'initial'),join(root,'backup'),{recursive:true});
  await cp(join(root,'backup'),join(root,'restored'),{recursive:true});
  console.log('Restored',await readdir(join(root,'restored')));
  for(const name of ['world-v4.sqlite','drafts.sqlite']){
    const db=new DatabaseSync(join(root,'restored',name),{readOnly:true});
    try{assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');}finally{db.close();}
  }
  await open('restored');
  await route('session',{action:'login',login,password});
  assert.deepEqual(await snapshot(),saved);
  await route('drafts',{rev:1,drafts:[{...draft,version:3}]});
  assert.equal((await route('drafts')).rev,2);
  console.log('OK: login, draft, art, history, publication, post, world, new write');
}finally{
  await close();
  await rm(root,{recursive:true,force:true,maxRetries:10});
}
