// Builds data/titles.json from Wikidata, Wikipedia and TVmaze. Run daily by .github/workflows/refresh.yml.
// Any part that fails keeps the titles from the last good run.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import '../wiki.js';
const root=new URL('../',import.meta.url),OUT=new URL('data/titles.json',root),W=globalThis.WIKI,log=(...a)=>console.log(...a);
W.agent({'User-Agent':'film-and-show-ratings/1.0 (daily catalogue)'});
const SEED=new Function(readFileSync(new URL('seed.js',root),'utf8')+';return SEED')();
const old=existsSync(OUT)?JSON.parse(readFileSync(OUT,'utf8')).titles:[];
const fold=s=>s.normalize('NFD').replace(/[^\w\s]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const slug=s=>s.normalize('NFD').replace(/[^\w\s-]/g,'').trim().toLowerCase().replace(/[\s_-]+/g,'-').slice(0,80)||'untitled';
const day=new Date().toISOString().slice(0,10),Y=+day.slice(0,4),LIMIT=+process.env.LIMIT||1e9;
const film=(from,to,n,lim)=>`SELECT ?a ?n WHERE{?f wdt:P577 ?d. FILTER(?d>="${from}"^^xsd:dateTime&&?d<"${to}"^^xsd:dateTime) ?f wdt:P31 wd:Q11424; wikibase:sitelinks ?n. FILTER(?n>=${n}) ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>.} GROUP BY ?a ?n ORDER BY DESC(?n) LIMIT ${lim}`;
const show=(from,to,n,lim)=>`SELECT ?a ?n WHERE{VALUES ?k{wd:Q5398426 wd:Q1259759 wd:Q581714} ?f wdt:P31 ?k; wdt:P580 ?d. FILTER(?d>="${from}"^^xsd:dateTime&&?d<"${to}"^^xsd:dateTime) ?f wikibase:sitelinks ?n. FILTER(?n>=${n}) ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>.} GROUP BY ?a ?n ORDER BY DESC(?n) LIMIT ${lim}`;
const J=y=>`${y}-01-01`,jobs=[[film(J(Y),J(Y+1),6,170)],[film(J(Y-1),J(Y),12,110)],[film(J(Y-2),J(Y-1),18,70)],[film(J(Y-6),J(Y-2),32,110)],[film(J(Y-16),J(Y-6),60,110)],[film('1990-01-01',J(Y-16),62,130)],[film('1930-01-01','1990-01-01',65,110)],[show(J(Y-1),J(Y+1),5,110)],[show(J(Y-6),J(Y-1),18,110)],[show('1960-01-01',J(Y-6),45,130)]];
const names=new Set(old.map(t=>t.wp).filter(Boolean));let fresh=0;
for(const [q] of jobs){try{const t=Date.now(),r=await W.sparql(q,3);for(const x of r){names.add(decodeURIComponent(x.a.value.split('/wiki/')[1]).replace(/_/g,' '));fresh++}log('wikidata',r.length,Date.now()-t+'ms')}catch(e){log('wikidata query skipped:',e.message)}await W.wait(1500)}
if(!fresh&&!names.size)throw Error('Nothing came back from Wikidata');
const all=[...names].slice(0,LIMIT),got=[];let lost=0;
for(let i=0;i<all.length;i+=20){const part=all.slice(i,i+20);try{const p=await W.pages(part,5);await W.extras(p,3).catch(e=>log('ids skipped:',e.message));got.push(...p)}catch(e){lost+=part.length;log('pages skipped:',e.message)}await W.wait(+process.env.PAUSE||1200)}
log('read',got.length,'of',all.length,'lost',lost);
// audience ratings for shows
let tv=0;for(const t of got.filter(t=>t.type==='show'&&t.imdb)){try{const r=await fetch('https://api.tvmaze.com/lookup/shows?imdb='+t.imdb);if(r.status===429){await W.wait(8000);continue}if(!r.ok)continue;const s=await r.json();t.tvm=s.rating?.average??null;t.tvurl=s.url;if(s.image?.medium)t.poster=s.image.medium.replace(/^http:/,'https:');tv++}catch{}await W.wait(550)}
log('tvmaze',tv);
const out=new Map(),year=t=>+(t.date||'0').slice(0,4),key=t=>t.type+fold(t.title);
const full=(o,n)=>{const r={...o};for(const k in n)if(n[k]!=null&&n[k]!==''&&!(Array.isArray(n[k])&&!n[k].length))r[k]=n[k];return r};
const byWp=new Map(old.filter(t=>t.wp).map(t=>[t.wp,t]));
const used=new Set();for(const s of SEED){const m=got.find(t=>key(t)===key(s)&&(s.type==='show'||Math.abs(year(t)-year(s))<=1));const id=slug(s.title)+'-'+(s.date?.slice(0,4)||'0');if(m)used.add(m.wp);
 const facts=m?{wp:m.wp,q:m.q,imdb:m.imdb,rtid:m.rtid,mcid:m.mcid,poster:m.poster,cs:m.cs,tvm:m.tvm,tvurl:m.tvurl,...(m.type==='film'?{rt:m.rt,mc:m.mc}:{})}:{};
 out.set(id,{...full(full(m||{},s),facts),id,awards:s.awards?.length?s.awards:m?.awards||[],...(m?{checked:day}:{})})}
for(const t of got){if(used.has(t.wp)||!t.date||!t.cast.length&&t.rt==null)continue;let id=slug(t.title)+'-'+year(t);if(out.has(id))id+='-'+t.q.toLowerCase();const o=byWp.get(t.wp);if(o)id=o.id;out.set(id,{...full(o&&!SEED.includes(o)?{rt:o.rt,mc:o.mc,poster:o.poster,tvm:o.tvm,tvurl:o.tvurl}:{},t),id,checked:day})}
for(const o of old)if(!out.has(o.id)&&!used.has(o.wp)&&(o.wp&&!got.some(t=>t.wp===o.wp)))out.set(o.id,o);
const L=[...out.values()].map(t=>{const r={};for(const k in t)if(t[k]!=null&&t[k]!==''&&!(Array.isArray(t[k])&&!t[k].length))r[k]=t[k];delete r.q;return r}).sort((a,b)=>a.id<b.id?-1:1);
if(L.length<old.length*.7)throw Error(`Only ${L.length} titles against ${old.length} before; keeping the old file`);
mkdirSync(new URL('data/',root),{recursive:true});writeFileSync(OUT,'{"updated":"'+day+'","titles":[\n'+L.map(t=>JSON.stringify(t)).join(',\n')+'\n]}\n');
const n=f=>L.filter(f).length;log(L.length,'titles;',n(t=>t.type==='film'),'films;',n(t=>t.rt!=null||t.mc!=null),'with critics;',n(t=>t.ra!=null||t.cs||t.tvm!=null||t.im!=null),'with audience;',n(t=>t.trailer||t.pic),'with trailers;',n(t=>t.poster||t.pic||t.trailer),'with pictures');
