const artwork=new Map(),seen=new Set();
let db;
function open(){
 if(db)return db;
 db=new Promise((resolve,reject)=>{
  const request=indexedDB.open('boop-lucky-artwork-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('images');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return db;
}
export const imageFor=seed=>artwork.get(seed);
export async function loadArt(seed){
 if(seen.has(seed))return;seen.add(seed);
 try{
  const database=await open();
  const cached=await new Promise((resolve,reject)=>{
   const q=database.transaction('images','readonly').objectStore('images').get(seed);
   q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  });
  if(typeof cached==='string'&&cached.startsWith('data:image/png;base64,')){artwork.set(seed,cached);return cached;}
 }catch{/* local image still renders */}
}
export async function storeArt(seed,data){
 artwork.set(seed,data);seen.add(seed);
 try{
  const database=await open();
  await new Promise((resolve,reject)=>{
   const tx=database.transaction('images','readwrite');
   tx.objectStore('images').put(data,seed);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
 }catch{/* show the image even if this session cannot save it */}
}
