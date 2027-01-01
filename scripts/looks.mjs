// Indexes the artwork of every poster and trailer still for the camera search, in data/looks. Needs sharp (npm i --no-save sharp).
// Each picture site gets its own queue. The run stops after MINUTES and the next one carries on.
// Only new or changed pictures are fetched; records keep their place, so daily commits stay small.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import sharp from 'sharp';
import '../look.js';
const root=new URL('../',import.meta.url),dir=new URL('data/looks/',root),L=globalThis.LOOK,PER=128,MAX=+process.env.LIMIT||1e9;mkdirSync(dir,{recursive:true});
const {titles}=JSON.parse(readFileSync(new URL('data/titles.json',root),'utf8')),ixf=new URL('index.json',dir),old=existsSync(ixf)?JSON.parse(readFileSync(ixf,'utf8')):{ids:[],src:[]};
const clean=u=>u.replace(/\?utm_.*/,''),want=new Map();for(const t of titles){if(t.poster)want.set(t.id,clean(t.poster));if(t.pic)want.set(t.id+'~',`https://i.ytimg.com/vi/${t.pic}/hqdefault.jpg`)}
const shards=[];for(let s=0;s*PER<old.ids.length;s++)shards.push(new Uint8Array(readFileSync(new URL(s+'.bin',dir))));
const at=new Map(old.ids.map((i,k)=>[i,k])),free=old.ids.map((i,k)=>want.has(i)?-1:k).filter(k=>k>=0),todo=[...want].filter(([i,u])=>!at.has(i)||old.src[at.get(i)]!==u).slice(0,MAX),dirty=new Set(),wait=ms=>new Promise(r=>setTimeout(r,ms));
const end=Date.now()+(+process.env.MINUTES||9)*6e4,queues=new Map();for(const x of todo){const h=new URL(x[1]).host.replace(/^(thumb|upload)\./,'');queues.set(h,[...(queues.get(h)||[]),x])}
let ok=0,bad=0,left=0;const go=async list=>{for(let z=0;z<list.length;z++){if(Date.now()>end){left+=list.length-z;break}const[id,u]=list[z];try{let r;for(let k=0;k<4;k++){r=await fetch(u,{headers:{'User-Agent':'film-and-show-ratings/1.0 (daily catalogue)'}});if(r.status!==429||Date.now()>end)break;await wait((+r.headers.get('retry-after')||6)*1000)}if(!r.ok)throw Error(r.status);
  let im=sharp(Buffer.from(await r.arrayBuffer())).removeAlpha().toColourspace('srgb');if(id.endsWith('~'))im=im.extract({left:0,top:45,width:480,height:270});const{data,info}=await im.raw().toBuffer({resolveWithObject:true});
  const f=L.describe(L.gray(data,info.width*info.height,info.channels),info.width,info.height);if(f.n<20)throw Error('too plain');
  let k=at.get(id)??free.pop()??old.ids.length;if(k>=shards.length*PER)shards.push(new Uint8Array(0));const s=k/PER|0,need=(k%PER+1)*L.SIZE;if(shards[s].length<need){const n=new Uint8Array(need);n.set(shards[s]);shards[s]=n}
  shards[s].set(L.pack(f),k%PER*L.SIZE);old.ids[k]=id;old.src[k]=u;at.set(id,k);dirty.add(s);ok++}catch(e){bad++;if(bad<6)console.log('skipped',id,e.message)}await wait(+process.env.PAUSE||120)}};await Promise.all([...queues.values()].map(go));
for(const k of free){old.ids[k]='';const s=k/PER|0;shards[s][k%PER*L.SIZE]=0;dirty.add(s)}
for(const s of dirty)writeFileSync(new URL(s+'.bin',dir),shards[s]);writeFileSync(ixf,JSON.stringify(old));
console.log('artwork:',ok,'added,',bad,'skipped,',left,'left for next time,',old.ids.filter(Boolean).length,'in all,',(shards.reduce((a,s)=>a+s.length,0)/1e6).toFixed(1)+'MB');
