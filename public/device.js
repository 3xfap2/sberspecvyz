// Only offline data, pending sync, and sound preferences live on the device.
const deviceStore = (() => {
  let db;
  function open(){
    return db ||= new Promise((resolve,reject)=>{
      const req=indexedDB.open('igrolab-device',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('local');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
  }
  async function access(key,value,write){
    const base=await open();
    return new Promise((resolve,reject)=>{
      const tx=base.transaction('local',write?'readwrite':'readonly');
      const store=tx.objectStore('local');
      const request=write?(value==null?store.delete(key):store.put(value,key)):store.get(key);
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function legacy(key){
    try{return localStorage.getItem(key);}catch{return null;}
  }
  function forget(key){
    try{localStorage.removeItem(key);}catch{/* Storage is disabled. */}
  }
  async function set(key,value){
    await access(key,value,true);
    if(legacy(key)!=null)forget(key);
  }
  async function get(key){
    const value=await access(key,null,false);
    if(value!==undefined)return value;
    const old=legacy(key);
    if(old!==null)await set(key,old);
    return old;
  }
  return {get,set,legacy,forget};
})();
