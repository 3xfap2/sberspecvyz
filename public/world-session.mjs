// A single ordered stream per draft. Reuse the same request ID after a lost response.
const streams=new Map(),observed=new Map();
const token=()=>Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
export async function connectWorld({game,login,signal,restart,update}){
  const draft=game.draftId, publication=game.publicationId;
  const world=draft||'pub-'+publication.replaceAll('-','').toLowerCase();
  const key='igrolab:world:'+login+':'+world;
  const source=draft?{draft,gameSpec:game.gameSpec,draftVersion:game.version}:{publication};
  let revision=0,state,locked=false,offline=false,frames=[],ticks=0;
  let queue=[];
  let tail=streams.get(key)||Promise.resolve();
  function persist(){
    try{
      deviceStore.set(key,queue.length?JSON.stringify(queue):null).catch(()=>update('Не удалось сохранить очередь на устройстве.'));
    }catch{update('Нет места для копии. Оставь игру открытой.');}
  }
  async function send(command){
    const headers={'content-type':'application/json'};
    if(command.op==='step')headers.prefer='return=play';
    const response=await fetch('/api/v1/world',{method:'POST',headers,body:JSON.stringify(command),
      signal:AbortSignal.timeout(8000)});
    // A gateway can answer with HTML. Retry the same command and requestId.
    if(response.status>=500||response.status===429||response.status===408)
      throw Object.assign(new Error('RETRY'),{retry:true});
    let r;
    try{r=await response.json();}
    catch(error){
      if(response.ok)error.retry=true;
      throw error;
    }
    if(!r.ok)throw new Error(r.error?.message||r.error);
    if(r.replayed&&r.appliedRevision!==r.revision)throw new Error('CONFLICT');
    revision=r.revision;
    if(draft)observed.set(key,revision);
    if(r.delta&&state){
      const {ended,steps,...delta}=r.delta;
      Object.assign(state,delta);
      Object.assign(state.programState,{ended,steps});
    }else if(r.state)state=r.state;
    return r;
  }
  function mutation(op,data={}){
    return {op,v:1,world,requestId:token(),...data};
  }
  async function drain(){
    while(queue.length&&!locked){
      const command=queue[0];
      if(command.revision===undefined){command.revision=revision;persist();}
      try{
        await send(command);
        queue.shift();persist();offline=false;
      }catch(err){
        if(err.retry||err.name==='TimeoutError'||err instanceof TypeError){
          offline=true;update('Связь прервалась. Повторим сохранение.');return;
        }
        offline=false;locked=true;
        update(err.message==='CONFLICT'?'Игра открыта в другом окне. Загрузи сохранение.':'Сохранение остановлено. Открой игру заново.');
        return;
      }
    }
    if(!locked&&!signal.aborted)update('');
  }
  function schedule(){
    tail=tail.then(drain);
    streams.set(key,tail);
    const last=tail;
    last.finally(()=>{if(streams.get(key)===last)streams.delete(key);});
    return tail;
  }
  function flush(){
    if(ticks){
      queue.push(mutation('step',{frames}));
      frames=[];ticks=0;persist();
      return schedule();
    }
    return tail;
  }
  async function write(op,data){
    flush();
    if(locked||offline||signal.aborted)return false;
    queue.push(mutation(op,data));
    persist();
    await schedule();
    return !locked&&!offline;
  }
  const read=()=>send({op:'read',v:1,world});
  await tail;
  if(signal.aborted)return;
  try{queue=JSON.parse(await deviceStore.get(key)||'[]');}catch{queue=[];}
  if(!Array.isArray(queue)||queue.some(c=>c?.world!==world||!['step','save','rewind','batch','chapter'].includes(c.op)))throw new Error('PENDING');
  if(queue.length){
    await schedule();
    if(locked||offline)throw new Error('PENDING');
  }
  try{await read();}
  catch(err){
    if(err.message!=='NOT_FOUND')throw err;
    await send({...mutation('open',source),revision});
  }
  if(signal.aborted)return;
  if(draft&&JSON.stringify(state.design.gameSpec)!==JSON.stringify(game.gameSpec)){
    try{await send({...mutation('refresh',source),revision});}
    catch(err){
      if(err.message!=='MIGRATION_REQUIRED')throw err;
      await send({...mutation('migrate',{...source,resetAttempt:true}),revision});
    }
  }
  if(restart&&!state.won)await send({...mutation('restart'),revision});
  if(signal.aborted)return;
  const retry=()=>{if(offline&&!locked)schedule();};
  const timer=setInterval(retry,5000);
  window.addEventListener('online',retry,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();},{signal});
  window.addEventListener('pagehide',flush,{signal});
  signal.addEventListener('abort',()=>{clearInterval(timer);flush();},{once:true});
  return {
    get state(){return state;},
    get stopped(){return locked||queue.length>=50;},
    get pending(){return offline;},
    async reload(){locked=true;await tail;queue=[];persist();},
    async sync(){await flush();return !locked&&!offline;},
    write, flush,
    event(...events){return write('batch',{events:events.map(e=>({...e,id:token()}))});},
    async restore(program){
      let n=0;
      for(const [x,z,action,dt,count,jump] of state.programState.inputs){
        for(let i=0;i<count;i++){
          if(signal.aborted)return;
          program.step(x,z,action,dt,jump);
          if(++n%400===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
      }
      const p=state.programState;
      if(n!==p.steps||p.ended!==program.ended||p.player.x!==program.state.x||p.player.z!==program.state.z)
        throw new Error('MIGRATION_REQUIRED');
    },
    frame(dx,dz,action,dt,ended,jump=false){
      if(locked)return;
      const last=frames.at(-1);
      if(!jump&&last&&!last.jump&&last.dx===dx&&last.dz===dz&&last.action===action&&last.dt===dt)last.repeat++;
      else frames.push({dx,dz,action,dt,repeat:1,...jump&&{jump}});
      if(++ticks>=90||ended)flush();
    }
  };
}

export async function deletionInfo(login,id,savedRevision){
  const key='igrolab:world:'+login+':'+id;
  await streams.get(key);
  return {key,remove:{id,worldRev:Math.max(observed.get(key)||0,savedRevision)}};
}
