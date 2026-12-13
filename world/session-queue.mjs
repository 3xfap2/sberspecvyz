// Keep some of the shared Go client's 24 slots free for other endpoints.
// Each request still performs its own requireUser() including origin and rate checks.
export function sessionQueue(limit=12,capacity=512,timeoutMs=2500){
  let active=0,closed=false
  const waiting=new Set()
  const busy=()=>Object.assign(Error('SESSION_BUSY'),{code:'SESSION_BUSY'})
  function release(){
    const next=waiting.values().next().value
    if(!next){active--;return}
    waiting.delete(next)
    next.grant()
  }
  return {
    async verify(requireUser,request){
      if(closed)throw busy()
      if(active<limit)active++
      else{
        if(waiting.size>=capacity)throw busy()
        await new Promise((resolve,reject)=>{
          const clear=()=>{
            clearTimeout(timer)
            request.off('aborted',ticket.cancel)
          }
          const ticket={
            grant(){clear();resolve()},
            cancel(){waiting.delete(ticket);clear();reject(busy())}
          }
          const timer=setTimeout(ticket.cancel,timeoutMs)
          waiting.add(ticket)
          request.once('aborted',ticket.cancel)
        })
      }
      try{
        if(closed||request.aborted)throw busy()
        return await requireUser()
      }finally{release()}
    },
    close(){
      closed=true
      for(const ticket of waiting)ticket.cancel()
    }
  }
}
