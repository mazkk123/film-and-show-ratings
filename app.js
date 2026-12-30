{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const LS={get(k,d){try{return JSON.parse(localStorage.getItem('film.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('film.'+k,JSON.stringify(v))}catch{}}};
const enc=encodeURIComponent,slug=s=>s.normalize('NFD').replace(/[^\w\s-]/g,'').trim().toLowerCase().replace(/[\s_-]+/g,'-').slice(0,80)||'untitled';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const yr=t=>(t.date||'').slice(0,4),idOf=t=>slug(t.title)+'-'+(yr(t)||'0');
const nice=d=>/^\d{4}-\d\d-\d\d$/.test(d)?new Date(d+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):d||'Date unknown';
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:''}catch{return ''}};

// ---- state
const F0={q:'',by:'all',kind:'all',genres:[],gm:'any',years:[],actors:[],match:'any',min:0,from:'',to:'',near:false,won:false,fresh:false,sort:'high'};
const uniq=a=>[...new Set(a)],words=v=>uniq((Array.isArray(v)?v:String(v||'').split(',')).map(x=>String(x).trim()).filter(Boolean));
// reads filters saved by any version of the page: earlier ones kept one genre, one year and a comma list of actors
const fix=o=>{o=o||{};const n={};for(const k in F0)n[k]=k in o?o[k]:F0[k];n.genres=words(o.genres??o.genre);n.years=words(o.years??o.year);n.actors=words(o.actors);n.min=+o.min||0;return n};
let view=LS.get('view','find'),group=LS.get('group','actor'),rows=LS.get('rows',true),picking=false;
const FS={},was=LS.get('fs',null),slot=()=>['saved','watched'].includes(view)?view:'find';
for(const k of['find','saved','watched'])FS[k]=fix(was?was[k]:k==='find'?LS.get('filters',{}):{});
let F=FS[slot()];const setF=f=>{F=FS[slot()]=fix(f);shown=30};
let D={},books=LS.get('books',{}),region=LS.get('region',''),near=LS.get('near',null),shown=30;
const cat=new Map(),marks={},picked=new Set(),pending=LS.get('pending',{});
let titles=null,saves=null,sample=null,canSearch=null,ctl=null,cur=null,err='';

function put(t){const id=t.id||idOf(t),o=cat.get(id)||{};const n={...o,id};for(const k in t)if(t[k]!=null&&t[k]!==''&&!(Array.isArray(t[k])&&!t[k].length))n[k]=t[k];n.cast||=[];n.genres||=[];n.awards||=[];cat.set(id,n);return n}
SEED.forEach(put);

// ---- scoring
const avg=a=>{a=a.filter(x=>typeof x==='number');return a.length?a.reduce((x,y)=>x+y)/a.length:null};
function sc(t){const c=avg([t.rt,t.mc]),a=avg([t.ra,t.im==null?null:t.im*10,t.soc]),b=Math.min(3,t.awards.reduce((s,x)=>s+(x.w||0)*.5,0)),m=avg([c,a]);
 return{c,a,b,all:m==null?null:Math.min(100,Math.round(m+b)),only:c==null&&a!=null?'audience only':a==null&&c!=null?'critics only':''}}
const WORD=[[85,'Loved','good'],[70,'Well liked','good'],[55,'Mixed','mid'],[40,'Weak','bad'],[0,'Poor','bad']],verdict=n=>n==null?['','No score yet','']:WORD.find(w=>n>=w[0]);
const HUE={Horror:'#7a1230','Science fiction':'#00616e',Comedy:'#b0430f',Drama:'#5b2a78',Action:'#a80f2a',Adventure:'#1f5f3c',Animation:'#a81e6c',Documentary:'#4a4744',Romance:'#a81e6c',Family:'#a81e6c',Thriller:'#33406e',Fantasy:'#1f5f3c',Mystery:'#33406e'};
const hue=t=>HUE[t.genres.find(g=>HUE[g])]||'#5b2a78';

// ---- storage: every change waits in pending until the account store accepts it
let flushing=false;
async function flush(){if(flushing||!saves)return;flushing=true;
 try{for(const k of Object.keys(pending)){const v=pending[k],s=JSON.stringify(v);await(k[0]==='m'?saves:titles).doc(k.slice(2)).set(JSON.parse(s));if(JSON.stringify(pending[k])===s){delete pending[k];LS.set('pending',pending)}}}
 catch(e){toast('Kept on this device for now. Could not reach your account storage.')}flushing=false}
function store(k,v){pending[k]=v;LS.set('pending',pending);flush()}
function overlay(){for(const k in pending){if(k[0]==='m')marks[k.slice(2)]=pending[k];else put(pending[k])}}
overlay();
function mark(ids,ch){const old=ids.map(i=>[i,{...(marks[i]||{saved:false,watched:false})}]);
 for(const i of ids){const n={...(marks[i]||{saved:false,watched:false}),...ch,at:Date.now()};marks[i]=n;store('m/'+i,n)}draw();return old}
function undoable(ids,ch,msg){const old=mark(ids,ch);toast(msg,()=>{for(const[i,o]of old){marks[i]=o;store('m/'+i,o)}again(cur)})}
const my=t=>marks[t.id]?.my||null;
const isS=t=>!!marks[t.id]?.saved,isW=t=>!!marks[t.id]?.watched;

// ---- links
const yt=t=>web(t.trailer)&&/^https:\/\/(www\.|m\.)?(youtube\.com\/watch|youtu\.be\/)/.test(t.trailer)?t.trailer:'https://www.youtube.com/results?search_query='+enc(t.title+' '+yr(t)+' official trailer');
const IN=!!window.claude?.use;// Claude's viewer blocks remote pictures and players, so it uses the page's own stills
const vid=t=>(yt(t).match(/(?:v=|youtu\.be\/)([\w-]{11})/)||[])[1]||'';
const still=t=>{const v=t.pic||(IN?'':vid(t));return v?`<img alt="" loading="lazy" width="640" height="360" data-pic="${esc(v)}" src="${IN?'img/'+esc(v)+'.jpg':'https://i.ytimg.com/vi/'+esc(v)+'/maxresdefault.jpg'}">`:''};
const shot=t=>{const i=`<span class="ph" style="background:${hue(t)}">${esc(t.title)}</span>${still(t)}<span class="play" aria-hidden="true"></span>`,l=`aria-label="Play trailer for ${esc(t.title)}"`;
 return IN||!vid(t)?`<a class="shot" target="_blank" rel="noopener" href="${esc(yt(t))}" ${l}>${i}</a>`:`<button class="shot" data-a="play" data-id="${esc(t.id)}" ${l}>${i}</button>`};
const google=t=>'https://www.google.com/search?q='+enc(t.title+' '+yr(t)+' '+(t.type==='show'?'tv series':'film'));
const A=(u,l)=>`<a class="btn" target="_blank" rel="noopener" href="${esc(u)}">${esc(l)}</a>`;
const links=t=>[[google(t),'Google'],[t.imdb&&/^tt\d+$/.test(t.imdb)?'https://www.imdb.com/title/'+t.imdb+'/':'https://www.imdb.com/find/?q='+enc(t.title),'IMDb'],['https://www.rottentomatoes.com/search?search='+enc(t.title),'Rotten Tomatoes'],['https://www.metacritic.com/search/'+enc(t.title)+'/','Metacritic'],['https://www.reddit.com/search/?q='+enc(t.title+' '+yr(t)+' discussion'),'Reddit'],['https://letterboxd.com/search/'+enc(t.title)+'/','Letterboxd'],['https://en.wikipedia.org/w/index.php?search='+enc(t.title+' '+yr(t)+' '+(t.type==='show'?'series':'film')),'Wikipedia']];
const free=t=>[['https://tubitv.com/search/'+enc(t.title),'Tubi'],['https://watch.plex.tv/search?q='+enc(t.title),'Plex'],['https://www.youtube.com/results?search_query='+enc(t.title+' full movie free with ads'),'YouTube free'],['https://www.kanopy.com/','Kanopy (library card)'],['https://archive.org/search?query='+enc(t.title)+'&and[]=mediatype%3A%22movies%22','Internet Archive'],['https://www.justwatch.com/us/search?q='+enc(t.title),'JustWatch']];

// ---- filtering
const has=(l,q)=>l.some(x=>fold(x).includes(q)),fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const nearHit=t=>near?.cinemas?.filter(c=>c.films.some(f=>fold(f.title)===fold(t.title)))||[];
function pass(t,f){const q=fold(f.q);
 if(view==='saved'&&!isS(t)||view==='watched'&&!isW(t))return false;
 if(q){const p={title:[t.title],actor:t.cast,genre:t.genres,director:[t.director||'']};if(!has(f.by==='all'?Object.values(p).flat():p[f.by],q))return false}
 const g=x=>t.genres.includes(x),a=x=>has(t.cast,fold(x)),d=t.date||'';
 return!(f.kind!=='all'&&t.type!==f.kind||f.genres.length&&!(f.gm==='all'?f.genres.every(g):f.genres.some(g))||f.years.length&&!f.years.includes(yr(t))
  ||f.actors.length&&!(f.match==='all'?f.actors.every(a):f.actors.some(a))||f.from&&d<f.from||f.to&&(d||'9')>f.to
  ||f.min&&(sc(t).all??-1)<f.min||f.near&&!nearHit(t).length||f.won&&!t.awards.some(x=>x.w)||f.fresh&&isW(t))}
const count=f=>{let n=0;for(const t of cat.values())if(pass(t,f))n++;return n};
// every filter in force, each with the filters that remain once it is taken off
function applied(){const o=[],w=(k,v)=>({...F,[k]:Array.isArray(F[k])?F[k].filter(x=>x!==v):F0[k]}),add=(k,v,l)=>o.push({k,v,l,f:w(k,v)});
 if(F.q.trim())o.push({k:'q',v:'',l:(F.by==='all'?'':F.by[0].toUpperCase()+F.by.slice(1)+': ')+F.q.trim(),f:{...F,q:'',by:'all'}});
 if(F.kind!=='all')add('kind','',F.kind==='film'?'Films':'Shows');
 F.genres.forEach(v=>add('genres',v,v));F.actors.forEach(v=>add('actors',v,v));F.years.forEach(v=>add('years',v,v));
 if(F.from)add('from','','From '+nice(F.from));if(F.to)add('to','','Up to '+nice(F.to));
 if(F.min)add('min','','Score '+F.min+'+');if(F.near)add('near','','In cinemas near '+(near?.place||'me'));if(F.won)add('won','','Award winners');if(F.fresh)add('fresh','','Not seen yet');return o}
function list(){const L=[...cat.values()].filter(t=>pass(t,F));
 const s=t=>sc(t).all,gap=t=>{const x=sc(t);return x.c==null||x.a==null?-1:Math.abs(x.c-x.a)};
const by={high:(a,b)=>(s(b)??-1)-(s(a)??-1),low:(a,b)=>(s(a)??999)-(s(b)??999),new:(a,b)=>(b.date||'').localeCompare(a.date||''),old:(a,b)=>(a.date||'9').localeCompare(b.date||'9'),gap:(a,b)=>gap(b)-gap(a),mine:(a,b)=>(my(b)?.r??-1)-(my(a)?.r??-1)||(my(b)?.date||'').localeCompare(my(a)?.date||''),hype:(a,b)=>!!b.lowHype-!!a.lowHype||(s(a)??999)-(s(b)??999)};
 return L.sort(by[F.sort]||by.high)}

// ---- drawing
const bar=(l,v,c,w)=>`<div class="bar" style="--v:${v==null?0:Math.round(v)}%;--c:var(--${c})${w?';--w:'+w:''}"><span>${esc(l)}</span><i></i><b>${v==null?'–':Math.round(v)}</b></div>`;
function card(t){const s=sc(t),n=nearHit(t).length,won=t.awards.some(a=>a.w),i=esc(t.id),on=picked.has(t.id);
 return `<article class="card ${on?'on':''}">${shot(t)}<div class="head"><div><h3><button class="link" data-a="open" data-id="${i}">${esc(t.title)}</button></h3>
 <p class="m">${esc([t.type==='show'?'Show':'Film',yr(t),t.note].filter(Boolean).join(' · '))}</p><p class="m">${esc(t.genres.slice(0,2).join(', '))}</p></div><p class="num"><b class="${verdict(s.all)[2]}">${s.all??'?'}</b><span>${verdict(s.all)[1]}${s.only?', '+s.only:''}</span></p></div>
 <div class="body">${bar('Critics',s.c,'crit')}${bar('Audience',s.a,'aud')}${my(t)?.r?bar('Me',my(t).r*10,'me'):''}
 <p class="m">${esc(t.cast.slice(0,3).join(', '))}</p>${won||n?`<p class="tag">${[won?'Award winner':'',n?`At ${n} cinema${n>1?'s':''} near you`:''].filter(Boolean).join(' · ')}</p>`:''}
 ${my(t)?`<p class="sm">${esc(['Seen '+nice(my(t).date),my(t).where].filter(Boolean).join(', '))}${my(t).note?`<br>“${esc(my(t).note.length>140?my(t).note.slice(0,140)+'…':my(t).note)}”`:''}</p>`:''}
 ${['low','hype'].includes(F.sort)&&(t.lowHype||t.why)?`<p class="sm"><b>Why:</b> ${esc(t.lowHype||t.why)}</p>`:''}
 <div class="acts">${picking?`<button data-a="pick" data-id="${i}" aria-pressed="${on}">${on?'Selected':'Select'}</button>`:`<button data-a="save" data-id="${i}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button><button data-a="watch" data-id="${i}" aria-pressed="${isW(t)}">${isW(t)?'Seen':'Seen it'}</button><button data-a="open" data-id="${i}">Details</button>`}</div></div></article>`}
const MARK='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z" fill="FILL" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const small=t=>{const s=sc(t),v=verdict(s.all);return `<article class="mini"><div class="pic">${shot(t)}<button class="keep" data-a="save" data-id="${esc(t.id)}" aria-pressed="${isS(t)}" aria-label="${isS(t)?'Remove from saved':'Save'}: ${esc(t.title)}">${MARK.replace('FILL',isS(t)?'currentColor':'none')}</button></div><div class="mt"><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button><b class="${v[2]}">${s.all??'?'}</b></div><p class="m">${esc([s.c==null?'':'Critics '+Math.round(s.c),s.a==null?'':'Audience '+Math.round(s.a)].filter(Boolean).join(' · ')||'No scores yet')}</p><p class="m">${esc([t.type==='show'?'Show':'Film',yr(t),isW(t)?'Seen':''].filter(Boolean).join(' · '))}</p></article>`};
const since=t=>(new Date(today()+'T12:00')-new Date((t.date||'1900-01-01')+'T12:00'))/864e5;
function shelves(L){const m=new Map();for(const t of L)for(const g of t.genres)m.set(g,[...(m.get(g)||[]),t]);
 const G=[...m].filter(x=>x[1].length>1).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])),in_=new Set(G.flatMap(x=>x[1])),rest=L.filter(t=>!in_.has(t)),names=rest.length?[...G,['More categories',rest]]:G;
 const kept=L.filter(isS),fresh=L.filter(t=>since(t)>=0&&since(t)<=90).sort((a,b)=>b.date.localeCompare(a.date));if(fresh.length)names.unshift(['New releases',fresh]);if(kept.length)names.unshift(['Saved for later',kept]);
 return names.map(([g,l])=>`<section class="shelf"><div class="sum"><h3>${esc(g)} <span class="m">${l.length}</span></h3>${m.has(g)?`<button data-a="cat" data-v="${esc(g)}">See all</button>`:g==='Saved for later'?'<button data-a="view" data-v="saved">See all</button>':''}</div><div class="rail" tabindex="0" role="group" aria-label="${esc(g)}">${l.slice(0,20).map(small).join('')}</div></section>`).join('')}
const chip=(a,v,l,on)=>`<button data-a="${a}" data-v="${v}" aria-pressed="${on}">${l}</button>`;
const opt=(k,v,l,n,on,a='tg')=>`<button class="opt" data-a="${a}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}" ${!n&&!on?'disabled':''}>${esc(l)} <small>${n}</small></button>`;
const either=(k,l)=>`<div class="seg" role="group" aria-label="${l}">${[['any','Any of these'],['all','All together']].map(([v,t])=>`<button data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${F[k]===v}">${t}</button>`).join('')}</div>`;
function panel(){const c=[...cat.values()],inView=c.filter(t=>pass(t,F0)),A=applied();
 const G=uniq(inView.flatMap(t=>t.genres).concat(F.genres)).sort(),Y=uniq(inView.map(yr).filter(Boolean).concat(F.years)).sort().reverse();
 $('p-kind').innerHTML=[['all','All'],['film','Films'],['show','Shows']].map(([v,l])=>`<button data-a="set" data-k="kind" data-v="${v}" aria-pressed="${F.kind===v}">${l}</button>`).join('');
 $('p-genre').innerHTML=G.map(g=>opt('genres',g,g,count({...F,genres:F.gm==='all'?uniq([...F.genres,g]):[g]}),F.genres.includes(g))).join('')+(F.genres.length>1?either('gm','Match categories'):'');
 const q=fold($('aq').value),n=new Map();for(const t of c)if(pass(t,{...F,actors:F.match==='all'?F.actors:[]}))for(const a of t.cast)n.set(a,(n.get(a)||0)+1);
 const names=[...n].filter(x=>!F.actors.includes(x[0])&&(!q||fold(x[0]).includes(q))).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,q?8:5);
 $('p-actor').innerHTML=F.actors.map(a=>opt('actors',a,a,count({...F,actors:[a]}),true)).join('')+names.map(([a,k])=>opt('actors',a,a,k,false)).join('')+(q&&!names.length?`<button class="opt" data-a="addactor">Add “${esc($('aq').value.trim())}” and search the web</button>`:'')+(F.actors.length>1?either('match','Match actors'):'');
 $('p-year').innerHTML=Y.map(y=>opt('years',y,y,count({...F,years:[y]}),F.years.includes(y))).join('');
 $('p-score').innerHTML=[0,50,60,70,80,90].map(m=>`<button data-a="set" data-k="min" data-v="${m}" aria-pressed="${F.min===m}">${m?m+'+':'Any'}</button>`).join('');
 $('p-more').innerHTML=opt('won','1','Award winners',count({...F,won:true}),F.won,'flip')+(view!=='watched'?opt('fresh','1','Not seen yet',count({...F,fresh:true}),F.fresh,'flip'):'')+(near?opt('near','1','In cinemas near '+near.place,count({...F,near:true}),F.near,'flip'):'');
 for(const k of['q','from','to'])if(document.activeElement!==$(k)&&$(k).value!==F[k])$(k).value=F[k];
 const m=count(F);$('showing').textContent=m?`Show ${m} title${m===1?'':'s'}`:'No matches yet';$('fopen').innerHTML='Filters'+(A.length?` <b>${A.length}</b>`:'');$('fclear').hidden=!A.length}
function suggest(){const q=fold(F.q),o=$('sug');if(q.length<2||document.activeElement!==$('q')||F.by!=='all'){o.hidden=true;return}
 const c=[...cat.values()],m=l=>uniq(l).filter(x=>x&&fold(x).includes(q)),row=(a,v,l,k,id='')=>`<button data-a="${a}" data-v="${esc(v)}" data-id="${esc(id)}"><span>${esc(l)}</span><small>${k}</small></button>`;
 const h=[...c.filter(t=>fold(t.title).includes(q)).slice(0,4).map(t=>row('open','',t.title,(t.type==='show'?'Show ':'Film ')+yr(t),t.id)),...m(c.flatMap(t=>t.cast)).slice(0,4).map(a=>row('actor',a,a,'Actor')),...m(c.flatMap(t=>t.genres)).slice(0,3).map(g=>row('cat',g,g,'Category')),...m(c.map(t=>t.director)).slice(0,2).map(d=>row('director',d,d,'Director'))];
 o.innerHTML=h.join('');o.hidden=!h.length}
const SORTS={high:'Highest rated',low:'Lowest rated',new:'Newest',old:'Oldest',gap:'Critics and audience disagree',hype:'Least anticipated',mine:'My rating'};
function draw(){
 const el=document.activeElement,was=el?.dataset?.a?{...el.dataset}:null,box=el?.closest?.('dialog,main,#side');
 const pos={};document.querySelectorAll('.rail,.quick').forEach(x=>pos[x.ariaLabel]=x.scrollLeft);
 LS.set('fs',FS);LS.set('view',view);LS.set('group',group);LS.set('rows',rows);
 const c=[...cat.values()],lists=['find','saved','watched'].includes(view),A=applied(),home=view==='find'&&!A.length;
 $('home').hidden=!home;$('search').hidden=!lists;$('side').hidden=!lists;$('page').classList.toggle('wide',!lists);
 if(home){const top=c.filter(t=>t.type==='film'&&yr(t)===today().slice(0,4)&&!sc(t).only&&sc(t).all!=null);
  $('sign').innerHTML=(top.length>2?top:c.filter(t=>sc(t).all!=null)).sort((a,b)=>sc(b).all-sc(a).all).slice(0,3).map(t=>`<button data-a="open" data-id="${esc(t.id)}"><span>${esc(t.title)}</span><span>${sc(t).all}</span></button>`).join('')}
 $('nav').innerHTML=[['find','Find',c.length],['saved','Saved',c.filter(isS).length],['watched','Watched',c.filter(isW).length],['rank','Rankings','best, worst'],['cinema','Cinemas','near you']].map(([v,l,n])=>`<button data-a="view" data-v="${v}" ${view===v?'aria-current="page"':''}>${l}<small>${n}</small></button>`).join('');
 if(lists)panel();
 $('view').innerHTML=lists?drawList(A):view==='rank'?drawRank():drawCinema();
 $('sel').hidden=!picking;$('seln').textContent=picked.size?picked.size+' selected':'Tap titles to select them';for(const b of $('sel').querySelectorAll('[data-n]'))b.disabled=picked.size<+b.dataset.n;
 document.querySelectorAll('.rail,.quick').forEach(x=>{if(pos[x.ariaLabel])x.scrollLeft=pos[x.ariaLabel]});
 if(was&&!el.isConnected){const same=[...(box||document).querySelectorAll('[data-a]')].find(b=>['a','k','v','id'].every(k=>b.dataset[k]===was[k]));same?.focus({preventScroll:true})}}
function drawList(A){const L=list(),R=view==='find'&&!A.length&&rows&&!picking&&L.length,q=(k,v,l)=>(k==='kind'?F.kind!=='all':k==='min'?F.min:F[k])?'':`<button data-a="${v===''?'flip':'set'}" data-k="${k}" data-v="${v}" aria-pressed="${v===''?F[k]:F[k]===(k==='min'?+v:v)}">${esc(l)}</button>`;
 const quick=`<div class="quick" role="group" aria-label="Quick filters">${[['p-genre','Category'],['aq','Actor'],['p-year','Year']].map(([v,l])=>`<button class="jump" data-a="fopen" data-v="${v}">${l} <span aria-hidden="true">▾</span></button>`).join('')}${q('kind','film','Films')}${q('kind','show','Shows')}${q('min',80,'Score 80+')}${q('won','','Award winners')}${view==='watched'?'':q('fresh','','Not seen yet')}${near?q('near','','Near '+near.place):''}</div>`;
 const chips=A.length?`<div class="on" role="group" aria-label="Filters in use">${A.map((x,i)=>`<button data-a="drop" data-v="${i}" aria-label="Remove ${esc(x.l)}">${esc(x.l)} <span aria-hidden="true">×</span></button>`).join('')}${A.length>1?'<button class="plain" data-a="clearf">Clear all</button>':''}</div>`:'';
 const name=view==='saved'?'Saved for later':view==='watched'?'Already watched':R?'Browse by category':A.length?'Matches':'All titles';
 const head=quick+chips+`<div class="sum"><h2>${name} <span class="m" role="status">${L.length}</span></h2><div class="row"><label class="sort">Sort<select id="sort">${Object.entries(SORTS).map(([k,l])=>`<option value="${k}" ${F.sort===k?'selected':''}>${l}</option>`).join('')}</select></label>${view==='find'&&!A.length?`<button data-a="rows">${rows?'Show as list':'Show by category'}</button>`:''}${L.length&&!R?(picking?'<button data-a="all">Select all</button>':'<button data-a="selmode">Select</button>'):''}</div></div>`;
 const said=[F.q.trim(),...F.actors,...F.genres,...F.years].filter(Boolean).join(', ');
 const more=view!=='find'?'':F.sort==='hype'?'<button data-a="hype">Find the least anticipated releases</button>':A.length?`<button data-a="websearch">Search the web${said?' for '+esc(said):' with these filters'}</button>`:'';
 if(!L.length){const fixes=A.map((x,i)=>({...x,i,n:count(x.f)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,3);
  return head+`<div class="empty"><p>${A.length?'Nothing here matches all of those together.':view==='saved'?'Nothing saved yet. Tap Save on a title, or use Select to save several at once.':view==='watched'?'Nothing marked as watched yet. Tap “Seen it” on a title and it moves here.':'No titles.'}</p>${fixes.length?`<div class="row">${fixes.map(x=>`<button data-a="drop" data-v="${x.i}">Without ${esc(x.l)}: ${x.n}</button>`).join('')}</div>`:''}<div class="row">${more}${A.length?'<button data-a="clearf">Clear all filters</button>':''}</div></div>`}
 return head+(R?shelves(L):`<div class="grid">${L.slice(0,shown).map(card).join('')}</div>`)+(!R&&L.length>shown?'<p class="end"><button data-a="more">Show more</button></p>':'')+(more?`<div class="end empty"><p>${F.sort==='hype'?'Want more upcoming titles?':'Looking for something that isn’t here?'}</p>${more}</div>`:'')}
function drawRank(){const m=new Map();for(const t of cat.values()){if(sc(t).all==null)continue;for(const k of group==='actor'?t.cast:group==='genre'?t.genres:[yr(t)])if(k)m.set(k,[...(m.get(k)||[]),t])}
 const G=[...m].filter(([,l])=>l.length>1).sort((a,b)=>group==='year'?b[0].localeCompare(a[0]):b[1].length-a[1].length||a[0].localeCompare(b[0])).slice(0,40);
 const ln=(w,t)=>`<div class="ln">${shot(t)}<div><p class="m">${w}</p><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button>${bar(yr(t),sc(t).all,w==='Highest'?'aud':'crit','40px')}${w==='Lowest'&&t.why?`<p class="m">${esc(t.why)}</p>`:''}</div></div>`;
 return `<div class="sum"><h2>Highest and lowest rated</h2><div class="row">${[['actor','By actor'],['genre','By category'],['year','By year']].map(([v,l])=>chip('group',v,l,group===v)).join('')}</div></div>
 <form class="find" data-f="actor" style="margin-bottom:14px;grid-template-columns:minmax(0,1fr) auto"><input id="who" list="alist" aria-label="Actor or category" placeholder="${group==='year'?'Any year, such as 1999':group==='genre'?'Any category, such as thriller':'Any actor, such as Viola Davis'}"><button class="pri">Look up</button></form>`+
 (G.length?G.map(([k,l])=>{l.sort((a,b)=>sc(b).all-sc(a).all);return `<section class="rank"><div class="sum" style="margin:0"><h3>${esc(k)} <span class="m">${l.length} titles here</span></h3><button data-a="deep" data-v="${esc(k)}">Find more</button></div><div class="duo">${ln('Highest',l[0])}${ln('Lowest',l.at(-1))}</div></section>`}).join(''):'<div class="empty"><p>Look someone up to see their best and worst.</p></div>')}
function drawCinema(){return `<div class="sum"><h2>What’s on near you</h2></div><form class="find" data-f="near" style="grid-template-columns:minmax(0,1fr) auto"><input id="place" autocomplete="off" aria-label="Town, city or postcode" placeholder="Town, city or postcode area" value="${esc(region)}"><button class="pri">Find cinemas</button></form>
 <div class="row" style="margin-block:12px">${A('https://www.google.com/search?q='+enc('films showing near '+(region||'me')),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+(region||'me')),'Cinemas on the map')}</div>`+
 (near?`<p class="m">${esc(near.place)}, checked ${esc(nice(near.at))}. Confirm times with the cinema before you travel.</p>`+(near.cinemas.length?near.cinemas.map(c=>`<section class="rank"><div class="sum" style="margin:0"><h3>${esc(c.name)} <span class="m">${esc(c.area||'')}</span></h3>${web(c.url)?A(c.url,'Times and tickets'):A('https://www.google.com/search?q='+enc(c.name+' '+near.place+' showtimes'),'Times')}</div><div class="row">${c.films.map(f=>{const t=[...cat.values()].find(t=>fold(t.title)===fold(f.title));return t?`<button data-a="open" data-id="${esc(t.id)}">${esc(t.title)} ${sc(t).all??''}</button>`:`<button data-a="lookup" data-v="${esc(f.title)}">${esc(f.title)}</button>`}).join('')}</div></section>`).join(''):'<div class="empty"><p>No listings turned up for that place. Try the nearest larger town, or use the Google links above.</p></div>'):'<div class="empty"><p>Enter a place to see which cinemas are showing what. You can then filter the Find page to films playing near you.</p></div>')}

let seenId=null;const unhash=()=>{try{if(location.hash)history.replaceState(null,'',location.pathname+location.search)}catch{}};
function sheet(h){const o=$('toast'),d=$('dlg'),y=d.open&&cur&&seenId===cur?d.scrollTop:0;document.body.append(o);d.innerHTML=h;if(!d.open)d.showModal();d.scrollTop=y;seenId=cur;spy();if(!o.hidden)d.append(o)}
function mine(t){const o=my(t),d=D.id===t.id?D:{},v=k=>d[k]??o?.[k]??'';
 return `<section id="mine"><h3>My diary</h3>${o?'':'<p class="m">Tap a score to rate it. Add a date and a memory if you like.</p>'}<form data-f="mine" class="mine"><div class="stars" role="group" aria-label="My rating out of 10">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button type="button" data-a="rate" data-v="${n}" aria-pressed="${+v('r')===n}" aria-label="${n} out of 10">${n}</button>`).join('')}</div>
 <details ${o||Object.keys(d).length>1?'open':''}><summary>Date, place and memories</summary><div class="mine"><div class="duo"><label>Date I saw it<input type="date" id="my-date" max="${today()}" value="${esc(v('date')||today())}"></label><label>Where, and who with<input id="my-where" maxlength="120" placeholder="The Odeon, with Sam" value="${esc(v('where'))}"></label></div>
 <label>What I want to remember<textarea id="my-note" rows="4" maxlength="2000" placeholder="Favourite scene, how it made me feel, what we talked about after">${esc(v('note'))}</textarea></label></div></details>
 <div class="row"><button class="pri">${o?'Save changes':'Save to my watched list'}</button>${o?'<button type="button" data-a="unrate">Remove my entry</button>':''}</div></form></section>`}
function booking(t,n){const b=books[t.id],ok=b&&b.at===today()&&b.place===region,near=region||'me';
 return `<div id="book"><h4>In cinemas near you</h4><form class="find" data-f="book" style="grid-template-columns:minmax(0,1fr) auto"><input id="bplace" autocomplete="off" aria-label="Town, city or postcode" placeholder="Town, city or postcode area" value="${esc(region)}"><button class="pri">Find showings</button></form>
 ${ok?(b.list.length?b.list.map(c=>`<div class="show"><div><b>${esc(c.name)}</b><p class="m">${esc([c.area,c.distance].filter(Boolean).join(' · '))}</p>${c.times?`<p>${esc(c.times)}</p>`:''}</div>${c.url?A(c.url,'Book'):A('https://www.google.com/search?q='+enc(c.name+' '+t.title+' tickets'),'Find tickets')}</div>`).join('')+'<p class="m">Nearest first, checked today. You choose seats and pay on the cinema’s own site; check the time there first.</p>':`<p>No showings of this film turned up near ${esc(region)}. ${esc(b.note)}</p>`):n.length?`<p>Listed at ${n.map(c=>esc(c.name)).join(', ')}.</p>`:''}
 <div class="row">${A('https://www.google.com/search?q='+enc(t.title+' showtimes near '+near),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+near),'Nearest cinemas on the map')}</div></div>`}
const TABS=[['s-top','Overview'],['s-scores','Scores'],['s-watch','Where to watch'],['mine','My diary'],['s-people','Cast and awards'],['s-more','More']];
const abar=t=>`<button data-a="save" data-id="${esc(t.id)}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button><button data-a="watch" data-id="${esc(t.id)}" aria-pressed="${isW(t)}">${isW(t)?'Seen':'Seen it'}</button><button class="pri" data-a="go" data-v="s-watch">${t.type==='film'&&since(t)<120?'Book tickets':'Where to watch'}</button>`;
// marks the tab of the section being read
function spy(){const d=$('dlg'),n=d.querySelector('.tabs');if(!n)return;const top=n.getBoundingClientRect().bottom+30;let at=TABS[0][0];for(const[i]of TABS)if($(i)?.getBoundingClientRect().top<=top)at=i;if(d.scrollTop+d.clientHeight>=d.scrollHeight-4&&d.scrollTop>0)at=TABS.at(-1)[0];
 for(const b of n.children){const on=b.dataset.v===at;if(on!==(b.getAttribute('aria-current')==='true')){b.setAttribute('aria-current',on);if(on)n.scrollLeft=b.offsetLeft-n.clientWidth/2+b.offsetWidth/2}}}
const like=t=>[...cat.values()].filter(x=>x.id!==t.id).map(x=>[x,x.genres.filter(g=>t.genres.includes(g)).length+2*x.cast.filter(a=>t.cast.includes(a)).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]||(sc(b[0]).all??0)-(sc(a[0]).all??0)).slice(0,8).map(x=>x[0]);
function detail(id){const t=cat.get(id);if(!t)return;cur=id;const s=sc(t),i=esc(id),n=nearHit(t),v=verdict(s.all),L=like(t),box=(l,x)=>`<div><b class="${verdict(x==null?null:Math.round(x))[2]}">${x==null?'–':Math.round(x)}</b><span>${l}</span></div>`;
 try{if(decodeURIComponent(location.hash.slice(1))!==id)location.hash=id}catch{}
 sheet(`<div class="x"><button data-a="close" aria-label="Close">×</button></div><div id="player">${shot(t)}</div>
 <div class="ti" id="s-top"><h2>${esc(t.title)}</h2><p class="m">${esc([t.type==='show'?'Show':'Film',nice(t.date),t.note,t.genres.join(', ')].filter(Boolean).join(' · '))}</p>
 <div class="score"><div class="big"><b class="${v[2]}">${s.all??'?'}</b><span><strong>${v[1]}</strong>${s.only?'<br>'+s.only:''}</span></div>${box('Critics',s.c)}${box('Audience',s.a)}</div></div>
 <div class="tw"><div class="tabs" role="group" aria-label="Sections">${TABS.map(([k,l])=>`<button data-a="go" data-v="${k}">${l}</button>`).join('')}</div></div><div class="db">
 ${err?`<p role="alert"><b>${esc(err)}</b></p>`:''}<section><h3>What it’s about</h3><p>${esc(t.about||'No summary yet. Tap Update scores.')}</p><h4>${(s.all??60)<55?'Why it scored low':'What people say'}</h4><p>${esc(t.why||'Nothing gathered yet.')}</p>${t.lowHype?`<p><b>Why few were looking forward to it:</b> ${esc(t.lowHype)}</p>`:''}</section>
 <section id="s-scores"><h3>Scores by source</h3><div class="duo"><div><h4>Critics</h4>${bar('Rotten Tomatoes',t.rt,'crit','130px')}${bar('Metacritic',t.mc,'crit','130px')}</div><div><h4>Audience</h4>${bar('Rotten Tomatoes',t.ra,'aud','130px')}${bar('IMDb ×10',t.im==null?null:t.im*10,'aud','130px')}${bar('Reddit and social',t.soc,'aud','130px')}</div></div>
 ${s.b?`<p class="m">The overall score includes ${s.b} point${s.b===1?'':'s'} for awards won.</p>`:''}${t.social?`<p><b>Reddit and social:</b> ${esc(t.social)}</p><p class="m">The social score is Claude’s estimate from the posts and coverage it could find, not a poll.</p>`:''}
 <div class="row"><button data-a="update" data-id="${i}">Update scores</button>${t.social?'':`<button data-a="social" data-id="${i}">Sample Reddit and social</button>`}</div></section>
 <section id="s-watch"><h3>Where to watch</h3>${t.type==='film'?booking(t,n):''}<h4>Free, with adverts or a library card</h4>${t.free?.length?`<div class="row">${t.free.map(f=>A(f.url,f.name)).join('')}</div>`:''}<div class="row"><button data-a="free" data-id="${i}">Find a direct free link</button></div><div class="row lite">${free(t).map(([u,l])=>A(u,l)).join('')}</div><p class="m">${t.freeNote?esc(t.freeNote)+' ':''}New releases usually take months to reach these.</p></section>
 ${mine(t)}
 <section id="s-people"><h3>Cast and awards</h3><p class="m">${esc(t.director?(t.type==='show'?'':'Directed by ')+t.director:'')}</p><div class="row lite">${t.cast.map(a=>`<button data-a="actor" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div><h4>Awards</h4>${t.awards.length?`<ul>${t.awards.map(a=>`<li>${esc(a.n)}</li>`).join('')}</ul>`:'<p class="m">None recorded yet. Update scores checks for wins and nominations.</p>'}</section>
 <section id="s-more"><h3>Read more</h3><div class="row lite">${links(t).map(([u,l])=>A(u,l)).join('')}</div>${t.src?.length?`<p class="m">Scores checked ${esc(nice(t.checked))} from: ${t.src.map(u=>`<a target="_blank" rel="noopener" href="${esc(u)}">${esc(new URL(u).hostname.replace('www.',''))}</a>`).join(', ')}</p>`:''}${L.length?`<h4>More like this</h4><div class="rail" tabindex="0" role="group" aria-label="More like this">${L.map(small).join('')}</div>`:''}</section>
 </div><div class="stick acts" id="abar">${abar(t)}</div>`)}
// Save and Seen inside a title's page redraw only the buttons, so a playing trailer carries on
function touch(id){if(!$('dlg').open||!cur)return;if($('abar'))$('abar').innerHTML=abar(cat.get(cur));const b=[...$('dlg').querySelectorAll('.keep')].find(b=>b.dataset.id===id);if(b){const t=cat.get(id);b.setAttribute('aria-pressed',isS(t));b.innerHTML=MARK.replace('FILL',isS(t)?'currentColor':'none')}}
function compare(){const L=[...picked].map(i=>cat.get(i)).filter(Boolean).slice(0,4);cur=null;
 if(L.length<2)return toast('Select at least two titles to compare.');
 const rows=[['Overall score',t=>sc(t).all,'aud'],['Rotten Tomatoes critics',t=>t.rt,'crit'],['Metacritic',t=>t.mc,'crit'],['Rotten Tomatoes audience',t=>t.ra,'aud'],['IMDb ×10',t=>t.im==null?null:t.im*10,'aud'],['Reddit and social',t=>t.soc,'aud'],...(L.some(t=>my(t)?.r)?[['My rating ×10',t=>my(t)?.r?my(t).r*10:null,'me']]:[])];
 sheet(`<div class="db"><h2>Side by side</h2>${picked.size>4?'<p class="m">Showing the first four you selected.</p>':''}${rows.map(([l,f,c])=>`<section><h3>${l}</h3>${L.map(t=>bar(t.title,f(t),c,'42%')).join('')}</section>`).join('')}<section><h3>Awards and cast</h3>${L.map(t=>`<p><b>${esc(t.title)}</b><br>${esc(t.awards.map(a=>a.n).join('; ')||'No awards recorded')}<br><span class="m">${esc(t.cast.slice(0,5).join(', '))}</span></p>`).join('')}</section></div><div class="stick row"><button data-a="close" style="flex:1">Close</button></div>`);}
let tt;function toast(m,undo){clearTimeout(tt);const o=$('toast');o.textContent=m;if(undo){const b=document.createElement('button');b.textContent='Undo';b.onclick=()=>{o.hidden=true;undo()};o.append(b)}($('dlg').open?$('dlg'):document.body).append(o);o.hidden=false;tt=setTimeout(()=>o.hidden=true,6000)}

// ---- live search through Claude
const SHAPE=`Reply with JSON only. Each title object: {"title":string,"type":"film"|"show","date":"YYYY-MM-DD" (first release; for a returning show, the latest season's start),"note":string (season label or ""),"genres":[up to 3, plain names such as "Science fiction"],"director":string,"cast":[up to 8 actor names],"rt":Rotten Tomatoes critics percent,"mc":Metacritic score,"ra":Rotten Tomatoes audience percent,"im":IMDb rating out of 10,"about":"one or two sentence spoiler-free summary","why":"one or two sentences on what critics and audiences praised or disliked","lowHype":"if it was poorly anticipated, why, else null","awards":[{"n":"award body, year and what it won or was nominated for","w":number of awards WON, 0 for nominations}],"imdb":"tt id or null","trailer":"YouTube watch URL or null","src":[up to 4 https page URLs the scores came from]}. Use null for any score or URL you did not actually see in search results; never guess one. Use the newest figure where sources differ.`;
const num=(v,m)=>typeof v==='number'&&v>=0&&v<=m?v:null,str=(v,n=600)=>typeof v==='string'?v.slice(0,n):'',arr=v=>Array.isArray(v)?v:[];
function clean(x){if(!x||!str(x.title))return null;const src=arr(x.src).map(web).filter(Boolean).slice(0,4);
 return{title:str(x.title,140),type:x.type==='show'?'show':'film',date:/^\d{4}-\d\d-\d\d$/.test(x.date)?x.date:'',note:str(x.note,60),genres:arr(x.genres).map(g=>str(g,30)).filter(Boolean).slice(0,3).map(g=>/^sci-?fi$/i.test(g)?'Science fiction':g),director:str(x.director,120),cast:arr(x.cast).map(c=>str(c,60)).filter(Boolean).slice(0,8),rt:num(x.rt,100),mc:num(x.mc,100),ra:num(x.ra,100),im:num(x.im,10),about:str(x.about),why:str(x.why),lowHype:str(x.lowHype)||null,awards:arr(x.awards).filter(a=>str(a?.n)).slice(0,10).map(a=>({n:str(a.n,200),w:Math.min(20,Math.max(0,Math.round(+a.w||0)))})),imdb:/^tt\d+$/.test(x.imdb)?x.imdb:'',trailer:web(x.trailer),src,checked:today()}}
function add(list,id){const out=[];for(const x of arr(list)){const c=clean(x);if(!c)continue;const same=id?cat.get(id):[...cat.values()].find(t=>fold(t.title)===fold(c.title)&&t.type===c.type&&Math.abs(yr(t)-yr(c))<=1);
  if(same)c.id=same.id;const n=put(c);store('t/'+n.id,n);out.push(n)}return out}
async function ask(msg,prompt){err='';if(ctl){toast('One search at a time. Stop the current one first.');return null}
 if(!sample||canSearch===false){toast(sample===null&&canSearch===null?'Still connecting to Claude. Try again in a moment.':'Live search isn’t available here. Open this page in the Claude app while signed in.');return null}
 const c=ctl=new AbortController();const t0=Date.now(),say=()=>{$('busyt').textContent=msg+' '+Math.round((Date.now()-t0)/1000)+'s'};say();$('busy').hidden=false;$('refresh').disabled=true;const iv=setInterval(say,1000);
 try{return await sample.json(`Today is ${today()}. Search the web first. ${prompt}`,{webSearch:true,signal:c.signal,cache:false})}
 catch(e){if(!c.signal.aborted){err=e?.code==='rate_limited'?'Too many searches just now. Wait a minute and try again.':e?.code==='not_granted'?'Claude wasn’t given permission to search from this page.':'That search didn’t come back properly. Try again.';toast(err)}return null}
 finally{clearInterval(iv);ctl=null;$('busy').hidden=true;$('refresh').disabled=false}}
async function find(msg,prompt,then){const r=await ask(msg,`${prompt} Reply as {"titles":[...]}. ${SHAPE}`);if(!r)return;const n=add(r.titles||r);if(n.length&&then)then(n);draw();toast(n.length?`${n.length} title${n.length>1?'s':''} added or updated.`:'Nothing found.')}
const about=t=>`"${t.title}" (${yr(t)}, ${t.type==='show'?'TV series'+(t.note?', '+t.note:''):'film'}${t.director?', '+t.director:''})`;
const again=id=>{draw();if($('dlg').open&&cur===id)detail(id)};

const act={
 rows(){rows=!rows;draw()},cat(d){setF({...F,q:'',by:'all',genres:uniq([...F.genres,d.v])});draw();scrollTo(0,0)},
 play(d){if(!$('dlg').open||cur!==d.id)detail(d.id);const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+vid(cat.get(d.id))+'?autoplay=1&playsinline=1&rel=0';f.title='Trailer';f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';$('player').replaceChildren(f);$('dlg').scrollTop=0},
 view(d){view=d.v;F=FS[slot()];picking=false;picked.clear();shown=30;draw();scrollTo(0,0)},
 set(d){const v=d.k==='min'?+d.v:d.v;setF({...F,[d.k]:F[d.k]===v&&(d.k==='kind'||d.k==='min')?F0[d.k]:v});draw()},flip(d){setF({...F,[d.k]:!F[d.k]});draw()},
 tg(d){const l=F[d.k];setF({...F,[d.k]:l.includes(d.v)?l.filter(x=>x!==d.v):[...l,d.v]});if(d.k==='actors')$('aq').value='';draw()},
 drop(d){const x=applied()[d.v];if(x)setF(x.f);draw()},fopen(d){draw();$('fdlg').showModal();if(d.v)$(d.v).closest('section').scrollIntoView()},fdone(){$('fdlg').close();$('view').scrollIntoView()},
 addactor(){const v=$('aq').value.trim();if(!v)return;$('aq').value='';setF({...F,actors:uniq([...F.actors,v])});$('fdlg').open&&$('fdlg').close();draw();act.websearch()},
 director(d){view='find';setF({...F0,q:d.v,by:'director',sort:F.sort});draw()},selmode(){picking=true;draw()},group(d){group=d.v;draw()},more(){shown+=30;draw()},
 clearf(){setF({...F0,sort:F.sort});draw()},close(){unhash();$('dlg').close()},open(d){err='';detail(d.id)},stop(){ctl?.abort()},
 save(d){const t=cat.get(d.id),on=!isS(t);undoable([d.id],{saved:on},on?'Saved for later.':'Removed from saved.');touch(d.id)},
 watch(d){const t=cat.get(d.id),on=!isW(t);undoable([d.id],on?{watched:true,saved:false}:{watched:false},on?'Moved to watched.':'Removed from watched.');touch(d.id)},
 pick(d){picked.has(d.id)?picked.delete(d.id):picked.add(d.id);draw()},all(){list().forEach(t=>picked.add(t.id));draw()},bclear(){picking=false;picked.clear();draw()},
 bsave(){const i=[...picked];picking=false;picked.clear();undoable(i,{saved:true},i.length+' saved for later.')},bwatch(){const i=[...picked];picking=false;picked.clear();undoable(i,{watched:true,saved:false},i.length+' marked as watched.')},compare,
 actor(d){$('dlg').open&&$('dlg').close();const s=F.sort;view='find';F=FS.find;setF({...F0,actors:[d.v],sort:s});draw();scrollTo(0,0)},
 refresh(){find('Finding the latest films and shows.',`List the 10 most talked-about new releases of the past few weeks${region?' in or near '+region:''}: about 6 films and 4 TV shows, with current ratings.`,()=>{view='find';rows=false;setF({...F0,sort:'new'})})},
 websearch(){const w=[F.q.trim()&&`matching "${F.q.trim()}"${F.by!=='all'?' as '+F.by:''}`,F.actors.length&&`featuring ${F.match==='all'?'all':'any'} of these actors: ${F.actors.join(', ')}`,F.genres.length&&`in ${F.gm==='all'?'all':'any'} of these genres: ${F.genres.join(', ')}`,F.years.length&&`released in ${F.years.join(' or ')}`,F.from&&'released from '+F.from,F.to&&'released up to '+F.to,F.min&&`rated about ${F.min} out of 100 or higher`,F.won&&'that won major awards',F.near&&near&&'showing in cinemas near '+near.place].filter(Boolean);
  find('Searching the web.',`Find up to 8 ${F.kind==='film'?'films':F.kind==='show'?'TV shows':'films or TV shows'} ${w.join('; ')}. ${F.sort==='low'?'Prefer the lowest rated.':F.sort==='new'?'Prefer the newest.':'Prefer the highest rated.'}`)},
 hype(){find('Looking for the least anticipated releases.','Find up to 8 recent or upcoming films and shows that audiences were least looking forward to, judged by polls, trailer reactions, Reddit and press coverage. Fill lowHype with the concrete reason for each.')},
 deep(d){deep(d.v)},lookup(d){find(`Looking up ${d.v}.`,`Find the film "${d.v}" currently in cinemas.`,n=>detail(n[0].id))},
 go(d){d.v==='s-top'?$('dlg').scrollTop=0:$(d.v).scrollIntoView()},
 rate(d){draft('r',+d.v);document.querySelectorAll('.stars button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===d.v));$('mine').querySelector('details').open=true},
 unrate(){const i=cur;D={};undoable([i],{my:null},'Your entry was removed.');detail(i)},
 async update(d){const t=cat.get(d.id);const r=await ask(`Updating ${t.title}.`,`Find current scores, awards, cast and trailer for ${about(t)}. Reply as {"titles":[one title object]}. ${SHAPE}`);if(r)add(arr(r.titles||r).slice(0,1),d.id);again(d.id)},
 async social(d){const t=cat.get(d.id);const r=await ask(`Sampling comments on ${t.title}.`,`Find what ordinary viewers say about ${about(t)} on Reddit, X, Letterboxd, YouTube and similar. Reply with JSON only: {"score":0-100 estimate of how positive viewers are, or null if you found too few real comments,"summary":"two or three sentences on the main praise and complaints, naming where they came from","src":[https URLs]}. Do not invent quotes.`);
  if(r){const n=put({id:t.id,soc:num(r.score,100),social:str(r.summary,900)||'Too few comments found to sample.',src:[...new Set([...(t.src||[]),...arr(r.src).map(web).filter(Boolean)])].slice(0,6),checked:today()});store('t/'+t.id,n)}again(d.id)},
 async free(d){const t=cat.get(d.id);const r=await ask(`Looking for free ways to watch ${t.title}.`,`Is ${about(t)} free to watch legally${region?' in '+region:''}, on ad-supported, public broadcaster or library services such as Tubi, Pluto TV, Plex, The Roku Channel, BBC iPlayer, Channel 4, ITVX, SBS, CBC Gem, Kanopy, Hoopla or official YouTube channels? Reply with JSON only: {"free":[{"name":service,"url":https link straight to the title's own page}],"note":"one sentence; if it is not free anywhere, say so and where it can be streamed or rented"}. Only licensed services, and only URLs seen in search results.`);
  if(r){const n=put({...t,freeNote:str(r.note,300)});n.free=arr(r.free).map(f=>({name:str(f?.name,40),url:web(f?.url)})).filter(f=>f.name&&f.url).slice(0,6);store('t/'+t.id,n)}again(d.id)}
};
function deep(k){const w=group==='actor'?`starring ${k}`:group==='genre'?`in the category ${k}`:`released in ${k}`;find(`Finding the best and worst for ${k}.`,`Find the 4 highest-rated and 4 lowest-rated films ${w}, by critics' and audience scores. For the low ones, make "why" explain what went wrong.`,()=>{view='find';setF(group==='actor'?{...F0,actors:[k]}:group==='genre'?{...F0,q:k,by:'genre'}:{...F0,years:[k]})})}
function draft(k,v){if(D.id!==cur)D={id:cur};D[k]=v}
function keep(){const i=cur,o=my(cat.get(i))||{},d=D.id===i?D:{},g=k=>d[k]??o[k];
 if(!g('r')&&!(g('note')||'').trim())return toast('Pick a rating or write a note first.');
 const m={r:g('r')||null,date:g('date')||today(),where:(g('where')||'').trim(),note:(g('note')||'').trim()};D={};undoable([i],{my:m,watched:true,saved:false},'Saved to your watched list.');detail(i)}
async function book(p){const t=cat.get(cur),i=cur;region=p;LS.set('region',p);
 if(!sample||canSearch===false){draw();detail(i);return toast('Use the Google links below. Finding showings here only works in the Claude version.')}
 const r=await ask(`Finding ${t.title} near ${p}.`,`Find cinemas nearest to "${p}" showing ${about(t)} today or in the next 7 days. Reply with JSON only: {"cinemas":[{"name":string,"area":string,"distance":"approximate distance if known, else empty","times":"dates and times you saw, else empty","url":"https page on the cinema's own site or an official ticket seller to book this film there, else that cinema's listings page, else null"}],"note":"if none, one sentence on why, such as release date or that its cinema run has ended"}. Up to 6, nearest first. Only cinemas whose listings show this film; never guess times or URLs.`);
 if(r){books[i]={place:p,at:today(),note:str(r.note,250),list:arr(r.cinemas).map(c=>({name:str(c?.name,90),area:str(c?.area,90),distance:str(c?.distance,40),times:str(c?.times,250),url:web(c?.url)})).filter(c=>c.name).slice(0,6)};for(const k in books)if(books[k].at!==today())delete books[k];LS.set('books',books)}
 again(i);if($('dlg').open&&cur===i)$('book')?.scrollIntoView()}
async function cinemas(p){region=p;LS.set('region',p);const r=await ask(`Checking cinemas near ${p}.`,`List up to 8 cinemas in or near "${p}" and the films each is showing now or this week. Reply with JSON only: {"cinemas":[{"name":string,"area":string,"url":"https page for its listings, or null","films":[{"title":string}]}]}. Only include films you found in listings for that cinema or its chain in that area.`);
 if(r){near={place:p,at:today(),cinemas:arr(r.cinemas).map(c=>({name:str(c?.name,90),area:str(c?.area,90),url:web(c?.url),films:arr(c?.films).map(f=>({title:str(f?.title??f,120)})).filter(f=>f.title).slice(0,14)})).filter(c=>c.name).slice(0,8)};LS.set('near',near)}draw()}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!e.target.closest('#q'))$('sug').hidden=true;if(b&&act[b.dataset.a])act[b.dataset.a](b.dataset);else if(e.target===$('dlg')||e.target===$('fdlg'))e.target.close()});
$('dlg').addEventListener('close',()=>{document.body.append($('toast'));$('player')?.remove();seenId=null;unhash()});
$('dlg').addEventListener('scroll',spy,{passive:true});
// a title's page has its own #address, so Back closes it and a link opens it
const route=()=>{let i='';try{i=decodeURIComponent(location.hash.slice(1))}catch{}if(cat.has(i)){if(!$('dlg').open||cur!==i)detail(i)}else if($('dlg').open&&cur)$('dlg').close()};addEventListener('hashchange',route);
document.addEventListener('error',e=>{const i=e.target,v=i.dataset?.pic;if(!v)return;const n=+(i.dataset.n||0)+1;i.dataset.n=n;if(IN||n>2)i.remove();else i.src=n===1?'https://i.ytimg.com/vi/'+v+'/mqdefault.jpg':'img/'+v+'.jpg'},true);
document.addEventListener('submit',e=>{e.preventDefault();const k=e.target.dataset.f;if(k==='near'){const v=$('place').value.trim();v?cinemas(v):$('place').focus()}else if(k==='book'){const v=$('bplace').value.trim();v?book(v):$('bplace').focus()}else if(k==='mine')keep();else if(k==='q'){$('sug').hidden=true;$('q').blur()}else if(k==='aq'){const b=$('p-actor').querySelector('[aria-pressed=false],[data-a=addactor]');$('aq').value.trim()&&b?.click()}else if(k==='actor'){const v=$('who').value.trim();v?deep(v):$('who').focus()}});
document.addEventListener('input',e=>{const k=e.target.id;if(k.startsWith('my-'))draft(k.slice(3),e.target.value);if(k==='aq')panel();if(['q','from','to'].includes(k)){setF({...F,[k]:e.target.value,...(k==='q'?{by:'all'}:{})});draw();if(k==='q')suggest()}});
document.addEventListener('change',e=>{if(e.target.id==='sort'){F.sort=e.target.value;draw()}});

$('q').addEventListener('focus',suggest);
document.addEventListener('keydown',e=>{const o=$('sug');if(o.hidden)return;if(e.key==='Escape'){e.preventDefault();$('q').focus();o.hidden=true}else if(/^Arrow(Down|Up)$/.test(e.key)&&e.target.closest('#search')){e.preventDefault();const b=[...o.children],i=b.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1);(b[i]||$('q')).focus()}});
const wide=matchMedia('(min-width:960px)'),place=()=>{if(wide.matches&&$('fdlg').open)$('fdlg').close();$(wide.matches?'side':'fslot').append($('fil'))};wide.addEventListener('change',place);place();
const hot=window.claude?.hot;hot?.snapshot?.(()=>({F,view,D,picked:[...picked],place:$('place')?.value,who:$('who')?.value}));
const start=d=>{if(d?.F){view=d.view||view;setF(d.F);picking=!!d.picked?.length;(d.picked||[]).forEach(i=>picked.add(i))}draw();if(d?.D?.id&&cat.has(d.D.id)){D=d.D;detail(D.id)}if(d?.place&&$('place'))$('place').value=d.place;if(d?.who&&$('who'))$('who').value=d.who};
draw();route();hot?.ready?hot.ready(start):hot?.data&&start(hot.data);

// ---- connect
const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):Promise.resolve(null);
use('sample').then(async s=>{sample=s;if(!s){canSearch=false;return}try{canSearch=!!(await s.limits()).webSearch}catch{canSearch=true}});
Promise.all([use('db'),use('user')]).then(async([db,user])=>{if(!db||!user)return;const id=await user.id();if(!id)return;
 titles=db.collection('data/users/'+id+'/lists/titles');saves=db.collection('data/users/'+id);
 const soft=()=>{const a=document.activeElement;if(a&&(a.id==='place'||a.id==='who'))return;draw()};
 titles.onSnapshot(s=>{s.docs.forEach(d=>put({...d.data(),id:d.id}));overlay();soft()},()=>{});
 saves.onSnapshot(s=>{s.docs.forEach(d=>marks[d.id]=d.data());overlay();soft()},()=>toast('Couldn’t load your saved lists. Changes are kept on this device.'));
 flush()}).catch(()=>{});
}
