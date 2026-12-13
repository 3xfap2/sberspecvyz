import {groupWrites} from './group-write.mjs'
import {promisify} from 'node:util'
import {deflateRaw,inflateRaw} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import {check} from './core/common.mjs'
import {hash} from './contract.mjs'
const deflate=promisify(deflateRaw),inflate=promisify(inflateRaw)
const limit=4*1024*1024
async function decode(body){
  if(!body.startsWith('z1:'))return JSON.parse(body)
  const json=await inflate(Buffer.from(body.slice(3),'base64'),{maxOutputLength:limit*4})
  return JSON.parse(json.toString('utf8'))
}
async function cacheCall(fn){
  let timer
  try{return await Promise.race([Promise.resolve().then(fn),new Promise(resolve=>{timer=setTimeout(resolve,70)})])}
  catch{return undefined}finally{clearTimeout(timer)}
}
export const worldTables=`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS worlds(k TEXT PRIMARY KEY, rev INTEGER NOT NULL, digest TEXT NOT NULL, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts(k TEXT, kind TEXT, token TEXT, digest TEXT NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY(k,kind,token));
    CREATE TABLE IF NOT EXISTS removed_worlds(k TEXT PRIMARY KEY);`
export function sqlite(path,{cache}={}){
  const db=new DatabaseSync(path)
  db.exec(worldTables)
  const meta=db.prepare('SELECT rev,digest FROM worlds WHERE k=?')
  const body=db.prepare('SELECT body FROM worlds WHERE k=? AND rev=?')
  const receipt=db.prepare('SELECT digest,rev FROM receipts WHERE k=? AND kind=? AND token=?')
  const add=db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)')
  const put=db.prepare('INSERT INTO worlds VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET rev=excluded.rev,digest=excluded.digest,body=excluded.body')
  const writes=groupWrites(db,({k,expected,tokens,json,digest,remove,guard})=>{
    check((meta.get(k)?.rev??0)===expected,'CONFLICT')
    check(!db.prepare('SELECT 1 FROM removed_worlds WHERE k=?').get(k),'CONFLICT')
    guard?.(db)
    if(remove){
      db.prepare('DELETE FROM receipts WHERE k=?').run(k)
      db.prepare('DELETE FROM worlds WHERE k=?').run(k)
      return
    }
    for(const [kind,key,d] of tokens){
      check(!receipt.get(k,kind,key),'CONFLICT')
      add.run(k,kind,key,d,expected+1)
    }
    put.run(k,expected+1,digest,json)
  })
  return {
    close(){writes.close();db.close()},
    remove(k,expected,guard){return writes.add({k,expected,guard,remove:true,size:0})},
    lookup(k,kind,token){return receipt.get(k,kind,token)},
    async read(k){
      for(let retry=0;retry<3;retry++){
        const info=meta.get(k)
        if(!info)return null
        const tag='igrolab:v4:'+k+':'+info.rev+':'+info.digest
        if(cache){
          const hit=await cacheCall(()=>cache.get(tag))
          if(typeof hit==='string'&&hash(hit)===info.digest)return {revision:info.rev,state:await decode(hit)}
        }
        const row=body.get(k,info.rev)
        if(!row)continue
        check(hash(row.body)===info.digest,'CORRUPT')
        if(cache)await cacheCall(()=>cache.set(tag,row.body,{EX:120}))
        return {revision:info.rev,state:await decode(row.body)}
      }
      check(false,'CONFLICT')
    },
    async commit(k,expected,state,tokens,guard){
      let json=JSON.stringify(state)
      let size=Buffer.byteLength(json)
      if(size>limit){
        check(size<=4*limit&&Array.isArray(state.programState?.inputs),'TOO_LARGE')
        json='z1:'+(await deflate(json,{level:1})).toString('base64')
        size=Buffer.byteLength(json)
        check(size<=limit,'TOO_LARGE')
      }
      return writes.add({k,expected,tokens,guard,json,size,digest:hash(json)})
    }
  }
}
