import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { hash } from './world/contract.mjs';
import { check } from './world/core/common.mjs';
import { worldTables } from './world/storage.mjs';
import { parseGame, suitableText } from './game-spec.mjs';

const key=(principal,id)=>hash(['world4',principal,id]);
export function draftStore(path) {
  let db;
  function open(){
    if(db)return;
    const file=new DatabaseSync(path);
    try{
      file.exec(worldTables);
      const old=resolve(dirname(path),'drafts.sqlite');
      const migrate=existsSync(old)&&!file.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='shelves'").get();
      if(migrate)file.prepare('ATTACH DATABASE ? AS legacy').run(old);
      file.exec('BEGIN IMMEDIATE');
      file.exec('CREATE TABLE IF NOT EXISTS main.shelves(owner TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)');
      if(migrate)file.exec('INSERT OR IGNORE INTO main.shelves SELECT owner,rev,data FROM legacy.shelves');
      file.exec('COMMIT');
      if(migrate)file.exec('DETACH DATABASE legacy');
      db=file;
    }catch(err){file.close();throw err;}
  }
  function read(owner,principal){
    open();
    const row=db.prepare('SELECT rev,data FROM shelves WHERE owner=?').get(owner);
    const out={rev:row?.rev||0,drafts:row?JSON.parse(row.data):[]};
    if(principal){
      const lookup=db.prepare('SELECT rev FROM worlds WHERE k=?');
      for(const {id} of out.drafts){
        const rev=lookup.get(key(principal,id))?.rev;
        if(rev)(out.worldRevs??={})[id]=rev;
      }
    }
    return out;
  }
  function save(owner,body,principal){
    open();
    db.exec('BEGIN IMMEDIATE');
    try{
      const status=write(owner,body,principal);
      db.exec(status===200?'COMMIT':'ROLLBACK');
      return status;
    }finally{if(db.isTransaction)db.exec('ROLLBACK');}
  }
  function write(owner,{rev,drafts,remove},principal){
    if(!Number.isSafeInteger(rev)||rev<0||!Array.isArray(drafts)||drafts.length>20||
        new Set(drafts.map(d=>d?.id)).size!==drafts.length)return 422;
    const current=read(owner);
    if(rev!==current.rev)return 409;
    for(const d of drafts){
      if(d?.sprites!==undefined&&(!d.sprites||typeof d.sprites!=='object'||Array.isArray(d.sprites)||
        Object.entries(d.sprites).some(([k,v])=>!['enemy','item','decor'].includes(k)||typeof v!=='string'||!/^[0-7]{144}$/.test(v))))return 422;
      if(!d||(d.art!==undefined&&(typeof d.art!=='string'||!/^[0-7]{144}$/.test(d.art)))||d.owner!==owner||typeof d.id!=='string'||!/^draft-[a-zA-Z0-9-]{1,90}$/.test(d.id)||
         !suitableText(d.idea,500)||!Number.isSafeInteger(d.updatedAt)||!Number.isSafeInteger(d.version)||
         ![d.past,d.future].every(v=>v===undefined||Array.isArray(v)&&v.length<=8))return 422;
      if(current.drafts.some(old=>old.id===d.id&&JSON.stringify(old)===JSON.stringify(d)))continue;
      if(!parseGame(d.gameSpec)||[...d.past||[],...d.future||[]].some(v=>!v||!parseGame(v.gameSpec)))return 422;
    }
    const removed=current.drafts.filter(old=>!drafts.some(d=>d.id===old.id));
    if(removed.length>1||remove&&(!removed.length||removed[0].id!==remove.id))return 409;
    if(removed.length){
      const k=key(principal,removed[0].id);
      const actual=db.prepare('SELECT rev FROM worlds WHERE k=?').get(k)?.rev??0;
      if((remove?.worldRev??0)!==actual)return 409;
      db.prepare('DELETE FROM receipts WHERE k=?').run(k);
      db.prepare('DELETE FROM worlds WHERE k=?').run(k);
      db.prepare('INSERT OR IGNORE INTO removed_worlds VALUES(?)').run(k);
    }
    for(const d of drafts)if(db.prepare('SELECT 1 FROM removed_worlds WHERE k=?').get(key(principal,d.id)))return 409;
    const data=JSON.stringify(drafts);
    const result=rev===0 ? db.prepare('INSERT OR IGNORE INTO shelves VALUES (?,1,?)').run(owner,data)
      :db.prepare('UPDATE shelves SET rev=rev+1,data=? WHERE owner=? AND rev=?').run(data,owner,rev);
    return result.changes?200:409;
  }
  return {open,read,save,close:()=>db?.close()};
}

// Executed inside the world's SQLite savepoint. Both writes commit or both roll back.
export function guardDraft(login,command,version,chapter){
  return db=>{
    const row=db.prepare('SELECT rev,data FROM shelves WHERE owner=?').get(login);
    if(!row){check(version===undefined&&!chapter,'CONFLICT');return;}
    const drafts=JSON.parse(row.data);
    const index=drafts.findIndex(d=>d.id===command.world);
    const draft=drafts[index];
    if(!draft){check(version===undefined&&!chapter,'CONFLICT');return;}
    if(version!==undefined)check(version===draft.version,'CONFLICT');
    else check(hash(command.gameSpec)===hash(draft.gameSpec),'CONFLICT');
    if(command.op!=='chapter')return;
    check(chapter?.rev===row.rev&&suitableText(chapter.idea,500)&&['demo','ai'].includes(chapter.source),'CONFLICT');
    check(parseGame(command.gameSpec),'CONFLICT');
    const past=[...draft.past||[],{gameSpec:draft.gameSpec,source:draft.source}].slice(-8);
    drafts.splice(index,1);
    drafts.unshift({...draft,version:draft.version+1,gameSpec:command.gameSpec,idea:chapter.idea,
      source:chapter.source,past,future:[],updatedAt:Date.now()});
    const data=JSON.stringify(drafts);
    check(Buffer.byteLength(data)<4*1024*1024,'CONFLICT');
    db.prepare('UPDATE shelves SET rev=rev+1,data=? WHERE owner=?').run(data,login);
  };
}
