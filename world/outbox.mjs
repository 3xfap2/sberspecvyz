import {DatabaseSync} from 'node:sqlite'
import {hash,token} from './contract.mjs'
import {check,id} from './core/common.mjs'
// Local Node transport example. One FIFO per verified account and world.
// Never rewrite revisions after a conflict. The caller must reconcile explicitly.
export function outbox(file,user,world){
  check(typeof user==='string'&&user.trim()&&id(world))
  const db=new DatabaseSync(file),scope=hash([user,world])
  db.exec('CREATE TABLE IF NOT EXISTS queue(seq INTEGER PRIMARY KEY, scope TEXT NOT NULL, rid TEXT NOT NULL, body TEXT NOT NULL, UNIQUE(scope,rid))')
  const head=db.prepare('SELECT * FROM queue WHERE scope=? ORDER BY seq LIMIT 1')
  let busy=false
  return {
    close(){db.close()},
    enqueue(c){
      check(c.world===world&&token(c.requestId)&&((c.op==='batch'&&Array.isArray(c.events))||(c.op==='step'&&Array.isArray(c.frames))||c.op==='save'))
      const body=JSON.stringify(c)
      check(Buffer.byteLength(body)<=131072)
      const existing=db.prepare('SELECT body FROM queue WHERE scope=? AND rid=?').get(scope,c.requestId)
      if(existing){check(hash(JSON.parse(existing.body))===hash(c),'TOKEN_REUSED');return}
      db.prepare('INSERT INTO queue(scope,rid,body) VALUES(?,?,?)').run(scope,c.requestId,body)
    },
    peek(){const row=head.get(scope);return row?JSON.parse(row.body):null},
    discardAfterReview(requestId){check(!busy&&head.get(scope)?.rid===requestId);db.prepare('DELETE FROM queue WHERE scope=? AND rid=?').run(scope,requestId)},
    async flush(send){
      check(!busy,'BUSY');busy=true
      try{
        let sent=0,row
        while((row=head.get(scope))){
          const response=await send(JSON.parse(row.body))
          if(!response?.ok||!Number.isSafeInteger(response.revision))return {sent,blocked:response}
          db.prepare('DELETE FROM queue WHERE seq=? AND scope=? AND rid=?').run(row.seq,scope,row.rid)
          sent++
        }
        return {sent}
      }finally{busy=false}
    }
  }
}
