import {check} from './core/common.mjs'

// Bound both queue length and bytes. Acknowledge only after the outer COMMIT.
// Savepoints isolate a stale revision from valid writes in the same transaction.
export function groupWrites(db,write){
  let queue=[],bytes=0,timer,closed=false
  function flush(){
    timer=undefined
    const group=queue.splice(0,32)
    const errors=[]
    for(const job of group)bytes-=job.size
    try{
      db.exec('BEGIN IMMEDIATE')
      for(const [i,job] of group.entries()){
        db.exec('SAVEPOINT one_world')
        try{write(job)}
        catch(e){
          if(e.code!=='CONFLICT')throw e
          db.exec('ROLLBACK TO one_world')
          errors[i]=e
        }
        db.exec('RELEASE one_world')
      }
      db.exec('COMMIT')
      group.forEach((job,i)=>errors[i]?job.reject(errors[i]):job.resolve(job.expected+1))
    }catch(error){
      if(db.isTransaction)db.exec('ROLLBACK')
      for(const job of group)job.reject(error)
    }
    if(queue.length&&!closed)timer=setImmediate(flush)
  }
  return {
    add(job){
      check(!closed&&queue.length<1024&&bytes+job.size<=32*1024*1024,'SERVICE_UNAVAILABLE')
      return new Promise((resolve,reject)=>{
        bytes+=job.size
        queue.push({...job,resolve,reject})
        timer??=setImmediate(flush)
      })
    },
    close(){
      closed=true
      if(timer)clearImmediate(timer)
      while(queue.length)flush()
    }
  }
}
