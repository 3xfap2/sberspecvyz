import assert from 'node:assert/strict';

export async function endurance({url,evaluate,send,until,pause}){
  await send('Network.enable');
  const network=offline=>send('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await evaluate("gameApi('session',{action:'register',login:'AuditUser',password:'Игролаб1'}).then(async data=>{await enterAccount(data);openWorkspace('cabinet','create','Я детектив в музее');document.getElementById('cabCreateSubmit').click()})");
  const ready="connectedWorld && connectedWorld.state.programState.steps>0 && document.querySelector('.mission-map')";
  await until("!!("+ready+")");
  // A reverse proxy can return an HTML 503 while the application restarts.
  await evaluate(`window.auditFetch=window.fetch;window.fetch=(url,opts)=>{
    if(url==='/api/v1/world'&&JSON.parse(opts.body).op==='step')return Promise.resolve(new Response('<p>Service unavailable</p>',{status:503}));
    return auditFetch(url,opts);
  };void 0`);
  await pause(450);
  await evaluate("connectedWorld.flush();void 0");
  await until("connectedWorld.pending || connectedWorld.stopped");
  assert.equal(await evaluate("connectedWorld.pending"),true,'503 should be retried');
  await evaluate("window.fetch=auditFetch;delete window.auditFetch;window.dispatchEvent(new Event('online'));void 0");
  await until("!connectedWorld.pending && !connectedWorld.stopped");
  await evaluate(`window.auditIds=[];window.auditFetch=window.fetch;window.fetch=async (url,opts)=>{
    const response=await auditFetch(url,opts);
    if(url==='/api/v1/world'&&JSON.parse(opts.body).op==='step'){
      auditIds.push(JSON.parse(opts.body).requestId);
      if(auditIds.length===1){await response.text();return new Response('{');}
    }
    return response;
  };void 0`);
  await pause(450);
  await evaluate("connectedWorld.flush();void 0");
  await until("connectedWorld.pending");
  await evaluate("window.dispatchEvent(new Event('online'));void 0");
  await until("auditIds.length>=2 && !connectedWorld.pending");
  assert.ok(await evaluate("auditIds[0]===auditIds[1] && !connectedWorld.stopped"));
  await evaluate("window.fetch=auditFetch;delete window.auditFetch;void 0");
  const before=await evaluate("connectedWorld.state.programState.steps");
  await pause(400);
  await network(true);
  try{
    await evaluate("connectedWorld.flush();void 0");
    await until("connectedWorld.pending");
    await pause(450);
  }finally{await network(false);}
  await until("!connectedWorld.pending && connectedWorld.state.programState.steps>"+before);
  const after=await evaluate("connectedWorld.state.programState.steps");
  assert.ok(after>before);
  await network(true);
  try{
    await evaluate("connectedWorld.flush();void 0");
    await pause(500);
    await evaluate("closeGameModal();void 0");
    await until("document.getElementById('gameModal').hidden");
    await pause(450);
  }finally{await network(false);}
  const key="('igrolab:world:AuditUser:'+loadDrafts()[0].id)";
  await evaluate("deviceStore.get("+key+").then(q=>{window.pendingFrames=JSON.parse(q||'[]').flatMap(p=>p.frames||[]).reduce((s,f)=>s+f.repeat,0)})");
  await until('window.pendingFrames>0');
  const toReplay=await evaluate('window.pendingFrames');
  await send('Page.reload',{});
  await pause(500);
  await until("typeof loadDrafts==='function' && loadDrafts()[0]?.owner==='AuditUser'");
  await evaluate('openGameModal(buildPreviewGame(loadDrafts()[0]));void 0');
  await until("!!("+ready+")");
  const restored=await evaluate('connectedWorld.state.programState.steps');
  console.log('Offline, reconnect, close offline, reload',{before,after,toReplay,restored});
  assert.ok(restored>=after+toReplay);
  await evaluate("closeGameModal();void 0");
  await send('Page.navigate',{url:url+'offline.html'});
  await until("document.readyState==='complete' && document.querySelectorAll('#options button').length===20");
  const report=[];
  for(let n=1;n<=30;n++){
    const idea=['Футбол','Курьер','Кафе','Я детектив в музее','Построй мост'][(n-1)%5];
    await evaluate("document.querySelector('textarea').value="+JSON.stringify(idea)+";document.querySelector('#start').click();void 0");
    await until("document.querySelector('.mission-map') && BABYLON.EngineStore.Instances.length===1");
    await pause(210);
    await evaluate("document.getElementById('back').click();void 0");
    await until("!document.querySelector('.mission-map') && BABYLON.EngineStore.Instances.length===0");
    if(n%5===0){
      await pause(300);
      await send('HeapProfiler.collectGarbage');
      const {usedSize}=await send('Runtime.getHeapUsage');
      const stats=await send('Memory.getDOMCounters');
      const sample={n,heapMB:Math.round(usedSize/104857.6)/10,...stats};
      console.log(sample);report.push(sample);
    }
  }
  const base=report[1],last=report.at(-1);
  assert.ok(last.heapMB<base.heapMB+12,'Check JS heap growth');
  assert.ok(last.jsEventListeners<=base.jsEventListeners+15,'Check listener growth');
  assert.ok(last.nodes<=base.nodes+120,'Check detached nodes');
}
