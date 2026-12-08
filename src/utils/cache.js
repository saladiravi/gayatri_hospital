const store=new Map();

exports.cached=async(key,ttlMs,loader)=>{
    const hit=store.get(key);
    if(hit && hit.exp > Date.now()) return hit.value;
    const value=await loader();
    store.set(key,{value,exp:Date.now()+ttlMs});
    return value;
};

exports.clear=(key)=>(key ? store.delete(key) :store.clear());
