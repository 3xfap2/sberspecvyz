import {createClient} from 'redis';
import {DatabaseSync,backup} from 'node:sqlite';
import {randomBytes,createCipheriv,createDecipheriv,randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {readFile,writeFile,mkdtemp,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {providers} from './providers.mjs';
import {supported} from './payments.mjs';

// One small demo deployment, one durable, non-evicting Redis, separate from the cache.
// A freshly deployed process must restore a known snapshot, never recreate the quota.
const key='igrolab:durable:1';
const files=['accounts.json','published-games.json','messenger-data.json','game-budget.sqlite','world-v4.sqlite'];
const swap=`if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2]); return 1`;

function seal(data,secret){
  const nonce=randomBytes(12);
  const c=createCipheriv('aes-256-gcm',secret,nonce);
  const encrypted=Buffer.concat([c.update(gzipSync(JSON.stringify(data),{level:1})),c.final()]);
  return Buffer.concat([nonce,c.getAuthTag(),encrypted]).toString('base64');
}
function open(raw,secret){
  const data=Buffer.from(raw,'base64');
  const d=createDecipheriv('aes-256-gcm',secret,data.subarray(0,12));
  d.setAuthTag(data.subarray(12,28));
  return JSON.parse(gunzipSync(Buffer.concat([d.update(data.subarray(28)),d.final()])));
}
async function capture(dir,selected=files){
  const data={};
  for(const name of selected){
    const path=resolve(dir,name);
    if(!existsSync(path))continue;
    if(name.endsWith('.sqlite')){
      const db=new DatabaseSync(path,{readOnly:true});
      const tmp=resolve(dir,randomUUID()+'.snapshot');
      try{
        await backup(db,tmp);
        data[name]=(await readFile(tmp)).toString('base64');
      }finally{db.close();await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
    }else data[name]=(await readFile(path)).toString('base64');
  }
  return data;
}
export async function connectStorage(env,dir,init=false,transport){
  if(!/^rediss:\/\//.test(env.IGROLAB_STORE_URL)||!/^[a-f0-9]{64}$/i.test(env.IGROLAB_STORE_KEY))
    throw Error('Для хранилища нужны rediss и отдельный ключ из 64 hex-символов');
  const secret=Buffer.from(env.IGROLAB_STORE_KEY,'hex');
  const client=transport||createClient({url:env.IGROLAB_STORE_URL,disableOfflineQueue:true,socket:{reconnectStrategy:false,connectTimeout:6000}});
  if(!transport){
    client.on('error',()=>console.error('Сбой соединения с хранилищем'));
    await client.connect();
  }
  try{
    if(init){
      const initial=await capture(dir,init==='budget'?['game-budget.sqlite']:files);
      if(!initial['game-budget.sqlite'])throw Error('Сначала инициализируй локальный журнал расходов');
      if(!await client.set(key,seal(initial,secret),{NX:true}))throw Error('Хранилище уже создано');
      client.destroy();return;
    }
    let raw=await client.get(key);
    if(!raw)throw Error('Нет сохранения. Автоматический сброс запрещён.');
    const data=open(raw,secret);
    if(!data['game-budget.sqlite'])throw Error('Нет журнала расходов');
    const folder=await mkdtemp(resolve(dir,'instance-'));
    for(const name of files)if(data[name])await writeFile(resolve(folder,name),Buffer.from(data[name],'base64'),{mode:0o600});
    let queue=Promise.resolve();
    function save(){
      queue=queue.then(async()=>{
        const snapshot=await capture(folder);
        if(!snapshot['game-budget.sqlite']||!snapshot['world-v4.sqlite'])throw Error('Неполный снимок');
        const next=seal(snapshot,secret);
        if(!await client.eval(swap,{keys:[key],arguments:[raw,next]}))throw Error('Версия данных устарела');
        raw=next;
      });
      return queue;
    }
    return {folder,save,close:()=>client.destroy()};
  }catch(e){client.destroy();throw e;}
}

export function deployment(env,store){
  if(env.IGROLAB_FREE_DEMO==='1'||env.RENDER==='true'&&env.IGROLAB_ENABLE_PAID!=='1')return {freeDemo:true};
  const config=providers(env);
  if(env.RENDER==='true'&&(!store||!config.key||!supported(config.router,config.model)))throw Error('Не подключено хранилище или платный провайдер');
  return config;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]!=='--init'||!process.env.IGROLAB_DATA_DIR)throw Error('Укажи --init и IGROLAB_DATA_DIR');
  await connectStorage(process.env,process.env.IGROLAB_DATA_DIR,'budget');
  console.log('Журнал перенесён. Не запускайте одновременно независимую платную копию.');
}
