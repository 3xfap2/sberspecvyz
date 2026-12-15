import { request } from 'node:https';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const active=new AsyncLocalStorage();
// Estimates for accounting only. The provider may bill more than the hold.
export function estimateOutput(model,stage,bytes){
  const flash=model===deepSeekModel;
  if(stage==='igrolab_code')return flash?12288:bytes>6000?4800:6000;
  if(stage==='igrolab_review')return flash?2048:1300;
  return 2000;
}
export const haikuModel='anthropic/claude-haiku-5-5';
export const deepSeekModel='deepseek/deepseek-v4.1-flash';
// Millionths of a ruble per token. Flash rates rounded up for reservations.
const rates=new Map([
  ['openai/gpt-6.3-astra',{input:2100,output:8400,tariff:'proxy-astra-2026-12-13'}],
  [haikuModel,{input:45,output:170,tariff:'proxy-haiku55-2026-12-15'}],
  [deepSeekModel,{input:30,output:110,tariff:'proxy-deepseek-flash-2026-12-15'}],
]);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const day=()=>new Date().toISOString().slice(0,10);
export const limit=150_000_000; // integer millionths of a ruble
const unavailable='Не удалось сохранить резерв расходов. Запрос к ИИ не отправлен.';
function denied(message=unavailable){return Object.assign(new Error(message),{billing:true});}

export function ledger(directory,accountPath,sharedLimit=limit){
  if(!Number.isSafeInteger(sharedLimit)||sharedLimit<0)throw Error('Неверный бюджет');
  const running=new Set();
  const path=resolve(directory,'game-budget.sqlite');
  function transaction(fn){
    const db=new DatabaseSync(path);
    try{
      db.exec(`PRAGMA busy_timeout=3000; BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY CHECK(id=1),used INTEGER NOT NULL CHECK(used BETWEEN 0 AND 3));
        INSERT OR IGNORE INTO budget VALUES(1,0);
        CREATE TABLE IF NOT EXISTS daily(day TEXT, owner TEXT, n INTEGER NOT NULL, PRIMARY KEY(day,owner));
        CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY, digest TEXT, started INTEGER, status INTEGER, result TEXT);
        CREATE TABLE IF NOT EXISTS charges(seq INTEGER PRIMARY KEY, operation TEXT, stage TEXT, model TEXT, tariff TEXT,
          started INTEGER, state TEXT, reserved INTEGER, cost INTEGER, provider_id TEXT, input INTEGER, output INTEGER, epoch INTEGER);
        CREATE TABLE IF NOT EXISTS rejected(operation TEXT PRIMARY KEY, created INTEGER, reason TEXT, payload TEXT);
        CREATE TABLE IF NOT EXISTS money(id INTEGER PRIMARY KEY,epoch INTEGER);
        INSERT OR IGNORE INTO money VALUES(1,1);`);
      if(!db.prepare("SELECT 1 FROM daily WHERE day='legacy'").get()){
        // Import today's previous Go counters once, without copying accounts or sessions.
        const old=accountPath&&existsSync(accountPath)?JSON.parse(readFileSync(accountPath,'utf8')).Usage:null;
        const add=db.prepare('INSERT INTO daily VALUES(?,?,?)');
        if(old?.Day===day()){
          let total=0;
          for(const [login,n] of Object.entries(old.Accounts||{})){add.run(old.Day,hash(login),n);total+=n;}
          if(old.Total>total)add.run(old.Day,'legacy',old.Total-total);
        }
        add.run('legacy','',0);
      }
      if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='ai_quota'").get()){
        // Old installations only recorded individual usage in the daily journal.
        db.exec(`CREATE TABLE ai_quota(owner TEXT PRIMARY KEY,used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 3));
          INSERT INTO ai_quota SELECT owner,min(3,sum(n),(SELECT used FROM budget WHERE id=1))
          FROM daily WHERE length(owner)=64 AND n>0 AND (SELECT used FROM budget WHERE id=1)>0 GROUP BY owner;`);
      }
      const result=fn(db);
      db.exec('COMMIT');
      return result;
    }finally{if(db.isTransaction)db.exec('ROLLBACK');db.close();}
  }
  function status(db){
    const {spent,held}=db.prepare(`SELECT coalesce(sum(cost),0) spent,
      coalesce(sum(CASE WHEN cost IS NULL THEN reserved ELSE 0 END),0) held
      FROM charges WHERE epoch=(SELECT epoch FROM money WHERE id=1)`).get();
    return {spent,held,available:sharedLimit-spent-held};
  }
  function take(db,owner,reserveAi){
    const date=day();
    const counts=db.prepare('SELECT coalesce(sum(n),0) total, coalesce(sum(CASE WHEN owner=? THEN n ELSE 0 END),0) personal FROM daily WHERE day=?').get(owner,date);
    if(counts.total>=100||counts.personal>=10)throw denied('На сегодня попытки закончились.');
    if(!(reserveAi?reserveAi():db.prepare('INSERT INTO ai_quota VALUES(?,1) ON CONFLICT(owner) DO UPDATE SET used=used+1 WHERE used<3').run(owner).changes))
      throw denied('Все 3 попытки с ИИ использованы. До ручного сброса можно играть в сохранённых играх.');
    db.prepare('INSERT INTO daily VALUES(?,?,1) ON CONFLICT(day,owner) DO UPDATE SET n=n+1').run(date,owner);
  }
  return {
    status:()=>transaction(status),
    remaining:login=>transaction(db=>3-(db.prepare('SELECT used FROM ai_quota WHERE owner=?').get(hash(login))?.used??0)),
    resetAttempts:()=>transaction(db=>db.exec('DELETE FROM ai_quota')),
    journal:()=>transaction(db=>db.prepare('SELECT * FROM charges ORDER BY seq').all()),
    reconcile(seq,rubles){
      if(!Number.isSafeInteger(seq)||!/^(0|[1-9]\d{0,6})(\.\d{1,6})?$/.test(rubles))throw Error('Укажи номер и точную сумму из отчёта.');
      const cost=Math.round(Number(rubles)*1e6);
      transaction(db=>{
        const row=db.prepare("UPDATE charges SET cost=?,state='manual' WHERE seq=? AND (state='unknown' OR (state='pending' AND started<?))").run(cost,seq,Date.now()-600000);
        if(!row.changes)throw Error('Нет неподтверждённой записи с таким номером или запрос ещё выполняется.');
      });
    },
    reset:()=>transaction(db=>{
      if(status(db).held)throw denied('Есть неподтверждённые расходы. Сначала сверь журнал провайдера.');
      db.exec('UPDATE money SET epoch=epoch+1');
    }),
    start(login,requestId,path,body,pollOnly=false){
      const owner=hash(login), id=hash([owner,requestId]);
      const digest=createHash('sha256').update(JSON.stringify([path,body],(k,v)=>
        v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v)).digest('hex');
      return transaction(db=>{
        const old=db.prepare('SELECT * FROM operations WHERE id=?').get(id);
        if(old){
          if(old.digest!==digest)return {status:409,value:{error:{message:'Для изменённого запроса нужен новый номер операции.'}}};
          if(old.status)return {status:old.status,value:JSON.parse(old.result)};
          if(!running.has(id))return {status:409,value:{error:{message:'Результат не подтверждён. Проверь журнал перед новой попыткой.'},uncertain:true}};
          return {status:202,value:{pending:true}};
        }
        if(pollOnly)return {status:409,value:{uncertain:true,error:{message:'Не удалось найти исходный запрос. Новая попытка не запущена.'}}};
        db.prepare('INSERT INTO operations(id,digest,started) VALUES(?,?,?)').run(id,digest,Date.now());
        running.add(id);
        return {id,owner};
      });
    },
    rejected:()=>transaction(db=>db.prepare('SELECT * FROM rejected ORDER BY created DESC').all()),
    finish(op,status,value,payload){
      running.delete(op.id);
      transaction(db=>{
        if(status>=400 && payload){
          db.prepare('INSERT OR IGNORE INTO rejected VALUES(?,?,?,?)').run(op.id,Date.now(),String(value.error?.message||status).slice(0,200),payload.slice(0,24000));
          db.exec('DELETE FROM rejected WHERE rowid NOT IN (SELECT rowid FROM rejected ORDER BY rowid DESC LIMIT 5)');
        }
        db.prepare('UPDATE operations SET status=?, result=? WHERE id=? AND status IS NULL').run(status,JSON.stringify(value),op.id);
      });
    },
    // Used by offline integration fixtures which replace the entire provider.
    fixture(op,reserveAi){transaction(db=>take(db,op.owner,reserveAi));op.taken=true;},
    hold(op,stage,model,reserved){
      const seq=transaction(db=>{
        if(!op.taken)take(db,op.owner);
        const {total}=db.prepare('SELECT coalesce(sum(coalesce(cost,reserved)),0) total FROM charges WHERE operation=?').get(op.id);
        if(total+reserved>limit)throw denied('Запрос превышает лимит 150 ₽ на одну игру. Попробуй более короткое описание.');
        if(status(db).available<reserved)throw denied(op.taken
          ?'На проверку игры не хватило общего бюджета. Создание уже могло быть оплачено.'
          :'Общего бюджета не хватает на этот запрос. Попытка сохранена. Можно играть без ИИ.');
        return db.prepare(`INSERT INTO charges(operation,stage,model,tariff,started,state,reserved,epoch)
          VALUES(?,?,?,?,?,'pending',?,(SELECT epoch FROM money WHERE id=1))`)
          .run(op.id,stage,model,rates.get(model)?.tariff??'test',Date.now(),reserved).lastInsertRowid;
      });
      op.taken=true;
      return seq;
    },
    settle(seq,state,meta){
      const usage=meta?.usage, raw=usage?.cost_rub;
      const amount=typeof raw==='number'&&Number.isFinite(raw)&&raw>=0?Math.ceil(raw*1e6):null;
      const cost=Number.isSafeInteger(amount)?amount:null;
      const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
      const ref=typeof meta?.id==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(meta.id)?meta.id:null;
      transaction(db=>db.prepare(`UPDATE charges SET state=?,cost=?,provider_id=?,input=?,output=? WHERE seq=? AND state='pending'`)
        .run(cost===null?'unknown':state,cost,ref,count(usage?.prompt_tokens),count(usage?.completion_tokens),seq));
    }
  };
}

export function paidScope(book,fn,fixture=false){return active.run({book,fixture},fn);}
export function bindPayment(op){active.getStore().op=op;}
export function completePayment(status,value){
  const ctx=active.getStore();
  if(!ctx?.op)return;
  if(ctx.blocked){status=429;value={error:{message:ctx.blocked}};}
  if(ctx.uncertain&&status>=400)value={...value,uncertain:true};
  ctx.book.finish(ctx.op,status,value,ctx.generated);
  return {status,value};
}
export function supported(router,model){
  return router?.proxyApi===true&&rates.has(model);
}

// Built-in fetch also has a finite response-header timeout. Keep the TLS
// connection alive while the model works. Never follow redirects or retry.
function waitForGame(url,{headers,method,body}){
  return new Promise((resolve,reject)=>{
    const req=request(url,{method,headers,agent:false},res=>{
      const chunks=[];
      res.on('error',reject);
      res.on('data',chunk=>chunks.push(chunk));
      res.on('end',()=>{
        const status=res.statusCode;
        resolve(new Response([204,205,304].includes(status)?null:Buffer.concat(chunks),{status}));
      });
    });
    req.on('error',reject);
    req.setSocketKeepAlive(true,30000);
    req.end(body);
  });
}

// The complete serialized request includes tools, schema, previous code and context.
// The normal short-context tariff uses the most expensive input category (cache write).
export async function paidFetch(fetcher,url,options,stage){
  const ctx=active.getStore();
  if(!ctx||ctx.fixture){
    if(fetcher===globalThis.fetch)throw denied();
    return fetcher(url,options); // injected unit-test transport
  }
  let seq;
  try{
    if(!ctx.op||url!=='https://api.proxyapi.ru/v1/chat/completions')throw denied('Нет проверенного тарифа для этой услуги.');
    const {model,messages}=JSON.parse(options.body);
    const output=estimateOutput(model,stage,Buffer.byteLength(messages?.[1]?.content??''));
    const input=Buffer.byteLength(options.body)+2048;
    const rate=rates.get(model);
    if(!rate||input>100000)throw denied('Не удалось подтвердить цену запроса.');
    seq=ctx.book.hold(ctx.op,stage,model,input*rate.input+output*rate.output);
    // Persist the estimated reservation before any byte leaves for the provider.
    await ctx.book.checkpoint?.();
  }catch(error){
    ctx.blocked=error.billing?error.message:unavailable;
    throw error;
  }
  let meta,response;
  try{
    response=fetcher===globalThis.fetch && !options.signal ? await waitForGame(url,options) : await fetcher(url,options);
    try{meta=await response.clone().json();}catch{} // missing usage keeps the full reservation
    const content=meta?.choices?.[0]?.message?.content;
    if(stage==='igrolab_code'&&typeof content==='string')ctx.generated=content;
    if(stage==='igrolab_review'&&ctx.generated&&typeof content==='string')ctx.generated=JSON.stringify({review:content.slice(0,1200),generation:ctx.generated});
    return response;
  }finally{
    if(!response||!response.ok||meta?.usage?.cost_rub==null)ctx.uncertain=true;
    ctx.book.settle(seq,response?.ok?'received':'error',meta);
  }
}
