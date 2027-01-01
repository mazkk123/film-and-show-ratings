// Keeps the artwork matching off the page's main thread.
importScripts('look.js');
let ix=null,ready=null;
const load=async()=>{const j=await(await fetch('data/looks/index.json',{cache:'no-cache'})).json(),n=Math.ceil(j.ids.length/128);if(!n)throw Error('empty');
 const parts=await Promise.all(Array.from({length:n},async(_,s)=>{const r=await fetch(`data/looks/${s}.bin`,{cache:'no-cache'});if(!r.ok)throw Error('looks');return new Uint8Array(await r.arrayBuffer())}));ix=LOOK.index(parts,j.ids)};
onmessage=async e=>{const{n,g,w,h,opt}=e.data;try{await(ready||=load());if(!g)return postMessage({n,ok:true});const best=new Map();for(const r of LOOK.match(LOOK.describe(g,w,h,opt),ix)){const id=r.id.replace('~','');if(r.hits>(best.get(id)||0))best.set(id,r.hits)}postMessage({n,hits:[...best].map(([id,hits])=>({id,hits}))})}catch(x){ready=null;postMessage({n,err:String(x.message||x)})}};
