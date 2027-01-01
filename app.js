{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const LS={get(k,d){try{return JSON.parse(localStorage.getItem('film.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('film.'+k,JSON.stringify(v))}catch{}}};
const enc=encodeURIComponent,slug=s=>s.normalize('NFD').replace(/[^\w\s-]/g,'').trim().toLowerCase().replace(/[\s_-]+/g,'-').slice(0,80)||'untitled';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const yr=t=>(t.date||'').slice(0,4),idOf=t=>slug(t.title)+'-'+(yr(t)||'0');
const nice=d=>/^\d{4}-\d\d-\d\d$/.test(d)?new Date(d+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):d||'Date unknown';
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:''}catch{return ''}};

// ---- state
const F0={q:'',by:'all',kind:'all',genres:[],gm:'any',years:[],actors:[],match:'any',min:0,from:'',to:'',won:false,fresh:false,sort:'high'};
const uniq=a=>[...new Set(a)],words=v=>uniq((Array.isArray(v)?v:String(v||'').split(',')).map(x=>String(x).trim()).filter(Boolean));
// reads filters saved by any version of the page: earlier ones kept one genre, one year and a comma list of actors
const fix=o=>{o=o||{};const n={};for(const k in F0)n[k]=k in o?o[k]:F0[k];n.genres=words(o.genres??o.genre);n.years=words(o.years??o.year);n.actors=words(o.actors);n.min=+o.min||0;return n};
let view=LS.get('view','find'),group=LS.get('group','actor'),rows=LS.get('rows',true),picking=false;
const FS={},was=LS.get('fs',null),slot=()=>['saved','watched'].includes(view)?view:'find';
for(const k of['find','saved','watched'])FS[k]=fix(was?was[k]:k==='find'?LS.get('filters',{}):{});
let F=FS[slot()];const setF=f=>{F=FS[slot()]=fix(f);shown=30};
let D={},cmp=LS.get('cmp',[]),region=LS.get('region',''),near=LS.get('near2',null),shown=30;
const cat=new Map(),marks={},picked=new Set(),pending=LS.get('pending',{});
let ctl=null,cur=null,updated='';

function put(t){const id=t.id||idOf(t),o=cat.get(id)||{};const n={...o,id};for(const k in t)if(t[k]!=null&&t[k]!==''&&!(Array.isArray(t[k])&&!t[k].length))n[k]=t[k];n.cast||=[];n.genres||=[];n.awards||=[];cat.set(id,n);return n}
SEED.forEach(put);const seedIds=new Set(cat.keys()),ownText=new Map([...cat].map(([i,t])=>[i,t.about]));

// ---- scoring
const avg=a=>{a=a.filter(x=>typeof x==='number');return a.length?a.reduce((x,y)=>x+y)/a.length:null};
function sc(t){const c=avg([t.rt,t.mc]),a=avg([t.ra,t.im==null?null:t.im*10,t.tvm==null?null:t.tvm*10,WIKI.GRADE[t.cs]??null]),b=Math.min(3,t.awards.reduce((s,x)=>s+(x.w||0)*.5,0)),m=avg([c,a]);
 return{c,a,b,all:m==null?null:Math.min(100,Math.round(m+b)),only:c==null&&a!=null?'audience only':a==null&&c!=null?'critics only':''}}
const WORD=[[85,'Loved','good'],[70,'Well liked','good'],[55,'Mixed','mid'],[40,'Weak','bad'],[0,'Poor','bad']],verdict=n=>n==null?['','No score yet','']:WORD.find(w=>n>=w[0]);
const HUE={Horror:'#7a1230','Science fiction':'#00616e',Comedy:'#b0430f',Drama:'#5b2a78',Action:'#a80f2a',Adventure:'#1f5f3c',Animation:'#a81e6c',Documentary:'#4a4744',Romance:'#a81e6c',Family:'#a81e6c',Thriller:'#33406e',Fantasy:'#1f5f3c',Mystery:'#33406e'};
const hue=t=>HUE[t.genres.find(g=>HUE[g])]||'#5b2a78';

// ---- storage: lists, ratings, diary entries and titles found by search stay in this browser
const mem=LS.get('pending',{});
function store(k,v){mem[k]=v;LS.set('pending',mem)}
function overlay(){for(const k in mem){const i=k.slice(2);if(k[0]==='m')marks[i]=mem[k];else if(!cat.has(i))put(mem[k])}}
overlay();
function mark(ids,ch){const old=ids.map(i=>[i,{...(marks[i]||{saved:false,watched:false})}]);
 for(const i of ids){const n={...(marks[i]||{saved:false,watched:false}),...ch,at:Date.now()};marks[i]=n;store('m/'+i,n)}draw();return old}
function undoable(ids,ch,msg){const old=mark(ids,ch);toast(msg,()=>{for(const[i,o]of old){marks[i]=o;store('m/'+i,o)}again(cur)})}
const my=t=>marks[t.id]?.my||null;
const isS=t=>!!marks[t.id]?.saved,isW=t=>!!marks[t.id]?.watched;

// ---- links
const yt=t=>web(t.trailer)&&/^https:\/\/(www\.|m\.)?(youtube\.com\/watch|youtu\.be\/)/.test(t.trailer)?t.trailer:'https://www.youtube.com/results?search_query='+enc(t.title+' '+yr(t)+' official trailer');
const vid=t=>(yt(t).match(/(?:v=|youtu\.be\/)([\w-]{11})/)||[])[1]||t.pic||'';
const still=t=>{const v=vid(t);return v?`<img alt="" loading="lazy" width="640" height="360" data-pic="${esc(v)}" src="https://i.ytimg.com/vi/${esc(v)}/maxresdefault.jpg">`:web(t.poster)?`<img class="poster" alt="" loading="lazy" src="${esc(web(t.poster))}">`:''};
const shot=t=>{const i=`<span class="ph" style="background:${hue(t)}">${esc(t.title)}</span>${still(t)}<span class="play" aria-hidden="true"></span>`,l=`aria-label="Play trailer for ${esc(t.title)}"`;
 return !vid(t)?`<a class="shot" target="_blank" rel="noopener" href="${esc(yt(t))}" ${l}>${i}</a>`:`<button class="shot" data-a="play" data-id="${esc(t.id)}" ${l}>${i}</button>`};
const poster=t=>`<span class="pos" style="background:${hue(t)}"><span class="ph">${esc(t.title)}</span>${web(t.poster)?`<img class="poster" alt="" loading="lazy" src="${esc(web(t.poster))}">`:vid(t)?`<img alt="" loading="lazy" data-pic="${esc(vid(t))}" src="https://i.ytimg.com/vi/${esc(vid(t))}/mqdefault.jpg">`:''}</span>`;
const google=t=>'https://www.google.com/search?q='+enc(t.title+' '+yr(t)+' '+(t.type==='show'?'tv series':'film'));
const A=(u,l)=>`<a class="btn" target="_blank" rel="noopener" href="${esc(u)}">${esc(l)}</a>`;
const links=t=>[[google(t),'Google'],[t.imdb&&/^tt\d+$/.test(t.imdb)?'https://www.imdb.com/title/'+t.imdb+'/':'https://www.imdb.com/find/?q='+enc(t.title),'IMDb'],[/^(m|tv)\/[\w-]+(\/s\d+)?$/.test(t.rtid)?'https://www.rottentomatoes.com/'+t.rtid:'https://www.rottentomatoes.com/search?search='+enc(t.title),'Rotten Tomatoes'],[/^(movie|tv)\/[\w!+-]+$/.test(t.mcid)?'https://www.metacritic.com/'+t.mcid+'/':'https://www.metacritic.com/search/'+enc(t.title)+'/','Metacritic'],...(web(t.tvurl)?[[web(t.tvurl),'TVmaze']]:[]),['https://www.reddit.com/search/?q='+enc(t.title+' '+yr(t)+' discussion'),'Reddit'],['https://letterboxd.com/search/'+enc(t.title)+'/','Letterboxd'],[t.wp?'https://en.wikipedia.org/wiki/'+enc(t.wp.replace(/ /g,'_')):'https://en.wikipedia.org/w/index.php?search='+enc(t.title+' '+yr(t)+' '+(t.type==='show'?'series':'film')),'Wikipedia']];
const free=t=>[['https://tubitv.com/search/'+enc(t.title),'Tubi'],['https://watch.plex.tv/search?q='+enc(t.title),'Plex'],['https://www.youtube.com/results?search_query='+enc(t.title+' full movie free with ads'),'YouTube free'],['https://www.kanopy.com/','Kanopy (library card)'],['https://archive.org/search?query='+enc(t.title)+'&and[]=mediatype%3A%22movies%22','Internet Archive'],['https://www.justwatch.com/us/search?q='+enc(t.title),'JustWatch']];

// ---- filtering
const has=(l,q)=>l.some(x=>fold(x).includes(q)),fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const inYear=(t,y)=>y.endsWith('s')?yr(t).slice(0,3)===y.slice(0,3):yr(t)===y;
function pass(t,f){const q=fold(f.q);
 if(view==='saved'&&!isS(t)||view==='watched'&&!isW(t))return false;
 if(q){const p={title:[t.title],actor:t.cast,genre:t.genres,director:[t.director||'']};if(!has(f.by==='all'?Object.values(p).flat():p[f.by],q))return false}
 const g=x=>t.genres.includes(x),a=x=>has(t.cast,fold(x)),d=t.date||'';
 return!(f.kind!=='all'&&t.type!==f.kind||f.genres.length&&!(f.gm==='all'?f.genres.every(g):f.genres.some(g))||f.years.length&&!f.years.some(y=>inYear(t,y))
  ||f.actors.length&&!(f.match==='all'?f.actors.every(a):f.actors.some(a))||f.from&&d<f.from||f.to&&(d||'9')>f.to
  ||f.min&&(sc(t).all??-1)<f.min||f.won&&!t.awards.some(x=>x.w)||f.fresh&&isW(t))}
const count=f=>{let n=0;for(const t of cat.values())if(pass(t,f))n++;return n};
// every filter in force, each with the filters that remain once it is taken off
function applied(){const o=[],w=(k,v)=>({...F,[k]:Array.isArray(F[k])?F[k].filter(x=>x!==v):F0[k]}),add=(k,v,l)=>o.push({k,v,l,f:w(k,v)});
 if(F.q.trim())o.push({k:'q',v:'',l:(F.by==='all'?'':F.by[0].toUpperCase()+F.by.slice(1)+': ')+F.q.trim(),f:{...F,q:'',by:'all'}});
 if(F.kind!=='all')add('kind','',F.kind==='film'?'Films':'Shows');
 F.genres.forEach(v=>add('genres',v,v));F.actors.forEach(v=>add('actors',v,v));F.years.forEach(v=>add('years',v,v));
 if(F.from)add('from','','From '+nice(F.from));if(F.to)add('to','','Up to '+nice(F.to));
 if(F.min)add('min','','Score '+F.min+'+');if(F.won)add('won','','Award winners');if(F.fresh)add('fresh','','Not seen yet');return o}
function list(){const L=[...cat.values()].filter(t=>pass(t,F));
 const s=t=>sc(t).all,gap=t=>{const x=sc(t);return x.c==null||x.a==null?-1:Math.abs(x.c-x.a)};
const by={high:(a,b)=>(s(b)??-1)-(s(a)??-1),low:(a,b)=>(s(a)??999)-(s(b)??999),new:(a,b)=>(b.date||'').localeCompare(a.date||''),old:(a,b)=>(a.date||'9').localeCompare(b.date||'9'),gap:(a,b)=>gap(b)-gap(a),mine:(a,b)=>(my(b)?.r??-1)-(my(a)?.r??-1)||(my(b)?.date||'').localeCompare(my(a)?.date||''),hype:(a,b)=>!!b.lowHype-!!a.lowHype||(s(a)??999)-(s(b)??999)};
 return L.sort(by[F.sort]||by.high)}

// ---- drawing
const bar=(l,v,c,w)=>`<div class="bar" style="--v:${v==null?0:Math.round(v)}%;--c:var(--${c})${w?';--w:'+w:''}"><span>${esc(l)}</span><i></i><b>${v==null?'–':Math.round(v)}</b></div>`;
function card(t){const s=sc(t),won=t.awards.some(a=>a.w),i=esc(t.id),on=picked.has(t.id);
 return `<article class="card ${on?'on':''}"><button class="pb" data-a="open" data-id="${i}" tabindex="-1" aria-hidden="true">${poster(t)}</button><div class="head"><div><h3><button class="link" data-a="open" data-id="${i}">${esc(t.title)}</button></h3>
 <p class="m">${esc([t.type==='show'?'Show':'Film',yr(t),t.note].filter(Boolean).join(' · '))}</p><p class="m">${esc(t.genres.slice(0,2).join(', '))}</p></div><p class="num"><b class="${verdict(s.all)[2]}">${s.all??'?'}</b><span>${verdict(s.all)[1]}${s.only?', '+s.only:''}</span></p></div>
 <div class="body">${bar('Critics',s.c,'crit')}${bar('Audience',s.a,'aud')}${my(t)?.r?bar('Me',my(t).r*10,'me'):''}
 <p class="m">${esc(t.cast.slice(0,3).join(', '))}</p>${won?'<p class="tag">Award winner</p>':''}
 ${my(t)?`<p class="sm">${esc(['Seen '+nice(my(t).date),my(t).where].filter(Boolean).join(', '))}${my(t).note?`<br>“${esc(my(t).note.length>140?my(t).note.slice(0,140)+'…':my(t).note)}”`:''}</p>`:''}
 ${['low','hype'].includes(F.sort)&&(t.lowHype||t.why)?`<p class="sm"><b>Why:</b> ${esc(t.lowHype||t.why)}</p>`:''}
 <div class="acts">${picking?`<button data-a="pick" data-id="${i}" aria-pressed="${on}">${on?'Selected':'Select'}</button>`:`<button data-a="save" data-id="${i}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button><button data-a="watch" data-id="${i}" aria-pressed="${isW(t)}">${isW(t)?'Seen':'Seen it'}</button>${cbtn(t)}`}</div></div></article>`}
const inC=id=>cmp.includes(id),cbtn=t=>`<button data-a="cmp" data-id="${esc(t.id)}" aria-pressed="${inC(t.id)}">${inC(t.id)?'Comparing':'Compare'}</button>`;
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
 const G=uniq(inView.flatMap(t=>t.genres).concat(F.genres)).sort(),now=+today().slice(0,4),Y=uniq(inView.map(yr).filter(Boolean).map(y=>+y>now-6?y:y.slice(0,3)+'0s').concat(F.years)).sort((a,b)=>b.localeCompare(a));
 $('p-kind').innerHTML=[['all','All'],['film','Films'],['show','Shows']].map(([v,l])=>`<button data-a="set" data-k="kind" data-v="${v}" aria-pressed="${F.kind===v}">${l}</button>`).join('');
 $('p-genre').innerHTML=G.map(g=>opt('genres',g,g,count({...F,genres:F.gm==='all'?uniq([...F.genres,g]):[g]}),F.genres.includes(g))).join('')+(F.genres.length>1?either('gm','Match categories'):'');
 const q=fold($('aq').value),n=new Map();for(const t of c)if(pass(t,{...F,actors:F.match==='all'?F.actors:[]}))for(const a of t.cast)n.set(a,(n.get(a)||0)+1);
 const names=[...n].filter(x=>!F.actors.includes(x[0])&&(!q||fold(x[0]).includes(q))).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,q?8:5);
 $('p-actor').innerHTML=F.actors.map(a=>opt('actors',a,a,count({...F,actors:[a]}),true)).join('')+names.map(([a,k])=>opt('actors',a,a,k,false)).join('')+(q&&!names.length?`<button class="opt" data-a="addactor">Add “${esc($('aq').value.trim())}” and search Wikipedia</button>`:'')+(F.actors.length>1?either('match','Match actors'):'');
 $('p-year').innerHTML=Y.map(y=>opt('years',y,y,count({...F,years:[y]}),F.years.includes(y))).join('');
 $('p-score').innerHTML=[0,50,60,70,80,90].map(m=>`<button data-a="set" data-k="min" data-v="${m}" aria-pressed="${F.min===m}">${m?m+'+':'Any'}</button>`).join('');
 $('p-more').innerHTML=opt('won','1','Award winners',count({...F,won:true}),F.won,'flip')+(view!=='watched'?opt('fresh','1','Not seen yet',count({...F,fresh:true}),F.fresh,'flip'):'');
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
 if(home){const top=c.filter(t=>t.type==='film'&&since(t)>=0&&since(t)<=365&&!sc(t).only&&sc(t).all!=null);
  $('sign').innerHTML=(top.length>2?top:c.filter(t=>sc(t).all!=null)).sort((a,b)=>sc(b).all-sc(a).all).slice(0,3).map(t=>`<button data-a="open" data-id="${esc(t.id)}"><span>${esc(t.title)}</span><span>${sc(t).all}</span></button>`).join('')}
 $('nav').innerHTML=[['find','Find',c.length],['saved','Saved',c.filter(isS).length],['watched','Watched',c.filter(isW).length],['rank','Rankings','best, worst'],['cinema','Cinemas','near you']].map(([v,l,n])=>`<button data-a="view" data-v="${v}" ${view===v?'aria-current="page"':''}>${l}<small>${n}</small></button>`).join('');
 if(lists)panel();
 $('view').innerHTML=lists?drawList(A):view==='rank'?drawRank():drawCinema();
 $('sel').hidden=!picking;tray();if($('cam').open)cam.refresh();$('seln').textContent=picked.size?picked.size+' selected':'Tap titles to select them';for(const b of $('sel').querySelectorAll('[data-n]'))b.disabled=picked.size<+b.dataset.n;
 document.querySelectorAll('.rail,.quick').forEach(x=>{if(pos[x.ariaLabel])x.scrollLeft=pos[x.ariaLabel]});
 if(was&&!el.isConnected){const same=[...(box||document).querySelectorAll('[data-a]')].find(b=>['a','k','v','id'].every(k=>b.dataset[k]===was[k]));same?.focus({preventScroll:true})}}
function drawList(A){const L=list(),R=view==='find'&&!A.length&&rows&&!picking&&L.length,q=(k,v,l)=>(k==='kind'?F.kind!=='all':k==='min'?F.min:F[k])?'':`<button data-a="${v===''?'flip':'set'}" data-k="${k}" data-v="${v}" aria-pressed="${v===''?F[k]:F[k]===(k==='min'?+v:v)}">${esc(l)}</button>`;
 const quick=`<div class="quick" role="group" aria-label="Quick filters">${[['p-genre','Category'],['aq','Actor'],['p-year','Year']].map(([v,l])=>`<button class="jump" data-a="fopen" data-v="${v}">${l} <span aria-hidden="true">▾</span></button>`).join('')}${q('min',80,'Score 80+')}${q('won','','Award winners')}${view==='watched'?'':q('fresh','','Not seen yet')}</div>`;
 const chips=A.length?`<div class="on" role="group" aria-label="Filters in use">${A.map((x,i)=>`<button data-a="drop" data-v="${i}" aria-label="Remove ${esc(x.l)}">${esc(x.l)} <span aria-hidden="true">×</span></button>`).join('')}${A.length>1?'<button class="plain" data-a="clearf">Clear all</button>':''}</div>`:'';
 const name=view==='saved'?'Saved for later':view==='watched'?'Already watched':R?'Browse by category':A.length?'Matches':'All titles';
 const types=`<div class="types" role="group" aria-label="Type">${[['all','All'],['film','Films'],['show','Shows']].map(([v,l])=>`<button data-a="kind" data-v="${v}" aria-pressed="${F.kind===v}">${l} <small>${count({...F,kind:v})}</small></button>`).join('')}</div>`;
 const head=types+quick+chips+`<div class="sum"><h2>${name} <span class="m" role="status">${L.length}</span></h2><div class="row"><label class="sort">Sort<select id="sort">${Object.entries(SORTS).map(([k,l])=>`<option value="${k}" ${F.sort===k?'selected':''}>${l}</option>`).join('')}</select></label>${view==='find'&&!A.length?`<button data-a="rows">${rows?'Show as list':'Show by category'}</button>`:''}${L.length&&!R?(picking?'<button data-a="all">Select all</button>':'<button data-a="selmode">Select</button>'):''}</div></div>`;
 const said=[F.q.trim(),...F.actors,...F.genres,...F.years].filter(Boolean).join(', ');
 const carry=view==='find'?'':`<details class="end carry"><summary>Back up or move my lists</summary><p>Your lists and diary are kept only in this browser. Copy them as a link to keep a backup or open them on another device.</p><div class="row"><button data-a="copy">Copy my lists as a link</button></div><form class="find" data-f="bring"><input id="bring" autocomplete="off" aria-label="Link to bring in" placeholder="Paste a link to bring lists in"><button>Bring in</button></form></details>`,more=view!=='find'?'':said?`<button data-a="websearch">Search Wikipedia for ${esc(said)}</button>`:'';
 if(!L.length){const fixes=A.map((x,i)=>({...x,i,n:count(x.f)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,3);
  return head+`<div class="empty"><p>${A.length?'Nothing here matches all of those together.':view==='saved'?'Nothing saved yet. Tap Save on a title, or use Select to save several at once.':view==='watched'?'Nothing marked as watched yet. Tap “Seen it” on a title and it moves here.':'No titles.'}</p>${fixes.length?`<div class="row">${fixes.map(x=>`<button data-a="drop" data-v="${x.i}">Without ${esc(x.l)}: ${x.n}</button>`).join('')}</div>`:''}<div class="row">${more}${A.length?'<button data-a="clearf">Clear all filters</button>':''}</div></div>`+carry}
 return head+(R?shelves(L):`<div class="grid">${L.slice(0,shown).map(card).join('')}</div>`)+(!R&&L.length>shown?'<p class="end"><button data-a="more">Show more</button></p>':'')+(more?`<div class="end empty"><p>Looking for something that isn’t here?</p>${more}</div>`:'')+carry}
function drawRank(){const m=new Map();for(const t of cat.values()){if(sc(t).all==null)continue;for(const k of group==='actor'?t.cast:group==='genre'?t.genres:[yr(t)])if(k)m.set(k,[...(m.get(k)||[]),t])}
 const G=[...m].filter(([,l])=>l.length>1).sort((a,b)=>group==='year'?b[0].localeCompare(a[0]):b[1].length-a[1].length||a[0].localeCompare(b[0])).slice(0,40);
 const ln=(w,t)=>`<div class="ln">${shot(t)}<div><p class="m">${w}</p><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button>${bar(yr(t),sc(t).all,w==='Highest'?'aud':'crit','40px')}${w==='Lowest'&&t.why?`<p class="m">${esc(t.why)}</p>`:''}</div></div>`;
 return `<div class="sum"><h2>Highest and lowest rated</h2><div class="row">${[['actor','By actor'],['genre','By category'],['year','By year']].map(([v,l])=>chip('group',v,l,group===v)).join('')}</div></div>
 <form class="find" data-f="actor" style="margin-bottom:14px;grid-template-columns:minmax(0,1fr) auto"><input id="who" list="alist" aria-label="Actor or category" placeholder="${group==='year'?'Any year, such as 1999':group==='genre'?'Any category, such as thriller':'Any actor, such as Viola Davis'}"><button class="pri">Look up</button></form>`+
 (G.length?G.map(([k,l])=>{l.sort((a,b)=>sc(b).all-sc(a).all);return `<section class="rank"><div class="sum" style="margin:0"><h3>${esc(k)} <span class="m">${l.length} titles here</span></h3><button data-a="deep" data-v="${esc(k)}">Find more</button></div><div class="duo">${ln('Highest',l[0])}${ln('Lowest',l.at(-1))}</div></section>`}).join(''):'<div class="empty"><p>Look someone up to see their best and worst.</p></div>')}
const showing=c=>'https://www.google.com/search?q='+enc(c.name+' '+(c.area||near?.place||'')+' showtimes');
const places=(t)=>near.cinemas.length?near.cinemas.slice(0,t?6:20).map(c=>`<div class="show"><div><b>${esc(c.name)}</b><p class="m">${esc([c.km<1?'Under 1 km':c.km+' km',c.area].filter(Boolean).join(' · '))}</p></div><div class="row">${web(c.url)?A(c.url,t?'Book':'Website'):''}${A(t?'https://www.google.com/search?q='+enc(t.title+' showtimes '+c.name+' '+(c.area||near.place)):showing(c),'Times')}</div></div>`).join(''):`<p>No cinemas are mapped within ${near.r} km of ${esc(near.place)}. Try the nearest larger town.</p>`;
const placeForm=(f,id)=>`<form class="find" data-f="${f}" style="grid-template-columns:minmax(0,1fr) auto"><input id="${id}" autocomplete="off" aria-label="Town, city or postcode" placeholder="Town, city or postcode" value="${esc(region)}"><button class="pri">Find cinemas</button></form>`;
function drawCinema(){const now=[...cat.values()].filter(t=>t.type==='film'&&since(t)>=0&&since(t)<=60).sort((a,b)=>b.date.localeCompare(a.date)),soon=[...cat.values()].filter(t=>t.type==='film'&&since(t)<0).sort((a,b)=>a.date.localeCompare(b.date)),shelf=(h,l)=>l.length?`<section class="shelf end"><div class="sum"><h3>${h} <span class="m">${l.length}</span></h3></div><div class="rail" tabindex="0" role="group" aria-label="${h}">${l.slice(0,20).map(small).join('')}</div></section>`:'';
 return `<div class="sum"><h2>Cinemas near you</h2><button data-a="locate" data-v="">Use my location</button></div>${placeForm('near','place')}
 ${near?`<p class="m" style="margin-top:12px">Nearest to ${esc(near.place)} first. Times and seats are on each cinema’s own site.</p>${places()}`:'<div class="empty end"><p>Enter a place to list its nearest cinemas, with links to their times and tickets.</p></div>'}
 <div class="row" style="margin-block:12px">${A('https://www.google.com/search?q='+enc('films showing near '+(region||'me')),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+(region||'me')),'Cinemas on the map')}</div>
 ${shelf('Released in the last two months',now)}${shelf('Coming soon',soon)}`}

let seenId=null;const unhash=()=>{try{if(location.hash)history.replaceState(null,'',location.pathname+location.search)}catch{}};
function sheet(h){const o=$('toast'),d=$('dlg'),y=d.open&&cur&&seenId===cur?d.scrollTop:0;document.body.append(o);d.innerHTML=h;if(!d.open)d.showModal();d.scrollTop=y;seenId=cur;spy();if(!o.hidden)d.append(o)}
function mine(t){const o=my(t),d=D.id===t.id?D:{},v=k=>d[k]??o?.[k]??'';
 return `<section id="mine"><h3>My diary</h3>${o?'':'<p class="m">Tap a score to rate it. Add a date and a memory if you like.</p>'}<form data-f="mine" class="mine"><div class="stars" role="group" aria-label="My rating out of 10">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button type="button" data-a="rate" data-v="${n}" aria-pressed="${+v('r')===n}" aria-label="${n} out of 10">${n}</button>`).join('')}</div>
 <details ${o||Object.keys(d).length>1?'open':''}><summary>Date, place and memories</summary><div class="mine"><div class="duo"><label>Date I saw it<input type="date" id="my-date" max="${today()}" value="${esc(v('date')||today())}"></label><label>Where, and who with<input id="my-where" maxlength="120" placeholder="The Odeon, with Sam" value="${esc(v('where'))}"></label></div>
 <label>What I want to remember<textarea id="my-note" rows="4" maxlength="2000" placeholder="Favourite scene, how it made me feel, what we talked about after">${esc(v('note'))}</textarea></label></div></details>
 <div class="row"><button class="pri">${o?'Save changes':'Save to my watched list'}</button>${o?'<button type="button" data-a="unrate">Remove my entry</button>':''}</div></form></section>`}
function booking(t){return `<div id="book"><h4>In cinemas near you</h4>${since(t)>120?'<p class="m">This film has probably finished its main cinema run, so some cinemas may not list it.</p>':''}${placeForm('book','bplace')}<div class="row" style="margin-bottom:12px"><button data-a="locate" data-v="book">Use my location</button></div>
 ${near?places(t)+'<p class="m">Nearest first. The cinema’s site shows whether it has this film; you choose seats and pay there.</p>':''}
 <div class="row">${A('https://www.google.com/search?q='+enc(t.title+' showtimes near '+(region||'me')),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+(region||'me')),'Nearest cinemas on the map')}</div></div>`}
const TABS=[['s-top','Overview'],['s-scores','Scores'],['s-watch','Where to watch'],['mine','My diary'],['s-people','Cast and awards'],['s-more','More']];
const abar=t=>`<button data-a="save" data-id="${esc(t.id)}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button><button data-a="watch" data-id="${esc(t.id)}" aria-pressed="${isW(t)}">${isW(t)?'Seen':'Seen it'}</button><button class="pri" data-a="go" data-v="s-watch">${t.type==='film'&&since(t)<120?'Book tickets':'Where to watch'}</button>`;
// marks the tab of the section being read
function spy(){const d=$('dlg'),n=d.querySelector('.tabs');if(!n)return;const top=n.getBoundingClientRect().bottom+30;let at=TABS[0][0];for(const[i]of TABS)if($(i)?.getBoundingClientRect().top<=top)at=i;if(d.scrollTop+d.clientHeight>=d.scrollHeight-4&&d.scrollTop>0)at=TABS.at(-1)[0];
 for(const b of n.children){const on=b.dataset.v===at;if(on!==(b.getAttribute('aria-current')==='true')){b.setAttribute('aria-current',on);if(on)n.scrollLeft=b.offsetLeft-n.clientWidth/2+b.offsetWidth/2}}}
const like=t=>[...cat.values()].filter(x=>x.id!==t.id).map(x=>[x,x.genres.filter(g=>t.genres.includes(g)).length+2*x.cast.filter(a=>t.cast.includes(a)).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]||(sc(b[0]).all??0)-(sc(a[0]).all??0)).slice(0,8).map(x=>x[0]);
function detail(id){const t=cat.get(id);if(!t)return;cur=id;const s=sc(t),i=esc(id),v=verdict(s.all),L=like(t),box=(l,x)=>`<div><b class="${verdict(x==null?null:Math.round(x))[2]}">${x==null?'–':Math.round(x)}</b><span>${l}</span></div>`;
 try{if(decodeURIComponent(location.hash.slice(1))!==id)location.hash=id}catch{}
 sheet(`<div class="x"><button data-a="close" aria-label="Close">×</button></div><div id="player">${shot(t)}</div>
 <div class="ti" id="s-top"><h2>${esc(t.title)}</h2><p class="m">${esc([t.type==='show'?'Show':'Film',nice(t.date),t.note,t.genres.join(', ')].filter(Boolean).join(' · '))}</p>
 <div class="score"><div class="big"><b class="${v[2]}">${s.all??'?'}</b><span><strong>${v[1]}</strong>${s.only?'<br>'+s.only:''}</span></div>${box('Critics',s.c)}${box('Audience',s.a)}</div><div class="row cmpr" id="cmpr">${cbtn(t)}</div></div>
 <div class="tw"><div class="tabs" role="group" aria-label="Sections">${TABS.map(([k,l])=>`<button data-a="go" data-v="${k}">${l}</button>`).join('')}</div></div><div class="db">
 <section><h3>What it’s about</h3><p>${esc(t.about||'No summary yet.')}</p><h4>${(s.all??60)<55?'Why it scored low':'What people say'}</h4><p>${esc(t.why||'Nothing gathered yet.')}</p>${t.lowHype?`<p><b>Why few were looking forward to it:</b> ${esc(t.lowHype)}</p>`:''}${t.wp&&t.about&&t.about!==ownText.get(id)?`<p class="m">Text from <a target="_blank" rel="noopener" href="${esc('https://en.wikipedia.org/wiki/'+enc(t.wp.replace(/ /g,'_')))}">Wikipedia</a>, CC BY-SA.</p>`:''}</section>
 <section id="s-scores"><h3>Scores by source</h3><div class="duo"><div><h4>Critics</h4>${bar('Rotten Tomatoes',t.rt,'crit','130px')}${bar('Metacritic',t.mc,'crit','130px')}</div><div><h4>Audience</h4>${[['Rotten Tomatoes',t.ra],['IMDb ×10',t.im==null?null:t.im*10],['TVmaze ×10',t.tvm==null?null:t.tvm*10],[`CinemaScore ${t.cs||''}`,WIKI.GRADE[t.cs]??null]].filter(x=>x[1]!=null).map(([l,x])=>bar(l,x,'aud','130px')).join('')||'<p class="m">No audience score found yet.</p>'}</div></div>
 ${s.b?`<p class="m">The overall score includes ${s.b} point${s.b===1?'':'s'} for awards won.</p>`:''}${t.cs?'<p class="m">CinemaScore is a grade from people polled on opening night, turned into points.</p>':''}
 <div class="row"><button data-a="update" data-id="${i}">Check for newer scores</button></div>${t.checked?`<p class="m">Checked ${esc(nice(t.checked))}.</p>`:''}</section>
 <section id="s-watch"><h3>Where to watch</h3>${t.type==='film'?booking(t):''}<h4>Free, with adverts or a library card</h4><div class="row lite">${free(t).map(([u,l])=>A(u,l)).join('')}</div><p class="m">These search each service for the title. New releases usually take months to reach these.</p></section>
 ${mine(t)}
 <section id="s-people"><h3>Cast and awards</h3><p class="m">${esc(t.director?(t.type==='show'?'':'Directed by ')+t.director:'')}</p><div class="row lite">${t.cast.map(a=>`<button data-a="actor" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div><h4>Awards</h4>${t.awards.length?`<ul>${t.awards.map(a=>`<li>${esc(a.n)}</li>`).join('')}</ul>`:'<p class="m">None recorded yet.</p>'}</section>
 <section id="s-more"><h3>Read more</h3><div class="row lite">${links(t).map(([u,l])=>A(u,l)).join('')}</div>${t.src?.length?`<p class="m">Starting scores came from: ${t.src.map(u=>`<a target="_blank" rel="noopener" href="${esc(u)}">${esc(new URL(u).hostname.replace('www.',''))}</a>`).join(', ')}</p>`:''}${L.length?`<h4>More like this</h4><div class="rail" tabindex="0" role="group" aria-label="More like this">${L.map(small).join('')}</div>`:''}</section>
 </div><div class="stick acts" id="abar">${abar(t)}</div>`)}
// Save and Seen inside a title's page redraw only the buttons, so a playing trailer carries on
function touch(id){if(!$('dlg').open||!cur)return;if($('abar')){$('abar').innerHTML=abar(cat.get(cur));$('cmpr').innerHTML=cbtn(cat.get(cur))}const b=[...$('dlg').querySelectorAll('.keep')].find(b=>b.dataset.id===id);if(b){const t=cat.get(id);b.setAttribute('aria-pressed',isS(t));b.innerHTML=MARK.replace('FILL',isS(t)?'currentColor':'none')}}
function compare(){const L=cmp.map(i=>cat.get(i)).filter(Boolean);cur=null;const S=L.map(sc),n=v=>v==null?null:Math.round(v);
 const row=(l,f,big)=>{const v=L.map((t,i)=>n(f(t,S[i]))),k=v.filter(x=>x!=null),m=k.length>1?Math.max(...k):null;if(!k.length)return'';return `<tr class="${big?'big':''}"><th scope="row" colspan="${L.length}">${l}</th></tr><tr class="${big?'big':''}">${v.map((x,i)=>`<td><b class="${verdict(x)[2]}">${x??'–'}</b>${x!=null&&x===m&&k.some(y=>y<m)?'<small>Highest</small>':''}${big&&S[i].only?`<small class="m">${S[i].only}</small>`:''}</td>`).join('')}</tr>`};
 const txt=(l,f)=>{const v=L.map(f);return v.some(Boolean)?`<tr><th scope="row" colspan="${L.length}">${l}</th></tr><tr>${v.map(x=>`<td>${esc(x||'–')}</td>`).join('')}</tr>`:''};
 const by=k=>L.map((t,i)=>[t,n(S[i][k])]).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]),o=by('all'),c=by('c'),a=by('a');let sum='';
 if(o.length>1){const gap=o[0][1]-o[1][1];sum=gap?`<b>${esc(o[0][0].title)}</b> scores highest, ${gap} point${gap>1?'s':''} ahead of ${esc(o[1][0].title)}.`:`<b>${esc(o[0][0].title)}</b> and <b>${esc(o[1][0].title)}</b> score the same.`;if(c.length>1&&a.length>1&&c[0][0]!==a[0][0]&&c[0][1]>c[1][1]&&a[0][1]>a[1][1])sum+=` Critics prefer ${esc(c[0][0].title)}; audiences prefer ${esc(a[0][0].title)}.`}
 const same=L.length>1?L[0].cast.filter(x=>L.every(t=>t.cast.includes(x))):[];
 sheet(`<div class="x"><button data-a="close" aria-label="Close">×</button></div><div class="db cmp"><h2>Compare</h2>${sum?`<p>${sum}</p>`:`<p>${L.length?'Add another title to compare it with.':'Scan a poster or search for a title to start.'}</p>`}${same.length?`<p class="m">In ${L.length===2?'both':'all of them'}: ${esc(same.join(', '))}</p>`:''}
 ${L.length?`<table style="--n:${L.length}"><thead><tr>${L.map(t=>`<th scope="col"><button class="pb" data-a="open" data-id="${esc(t.id)}">${poster(t)}<span>${esc(t.title)}</span></button><span class="m">${yr(t)}</span><button class="plain" data-a="cmp" data-id="${esc(t.id)}" aria-label="Remove ${esc(t.title)}">Remove</button></th>`).join('')}</tr></thead><tbody>
 ${row('Overall score',(t,s)=>s.all,1)}${row('Critics',(t,s)=>s.c)}${row('Audience',(t,s)=>s.a)}${L.some(t=>my(t)?.r)?row('My rating ×10',t=>my(t)?.r?my(t).r*10:null):''}${row('Rotten Tomatoes critics',t=>t.rt)}${row('Metacritic',t=>t.mc)}${txt('Awards won',t=>{const w=t.awards.reduce((s,x)=>s+(x.w||0),0);return w?String(w):''})}${txt('Released',t=>nice(t.date))}${txt('Category',t=>t.genres.join(', '))}${txt('Made by',t=>t.director)}${txt('Cast',t=>t.cast.slice(0,4).join(', '))}</tbody></table>`:''}
 ${L.length<4?`<section><h3>Add ${L.length?'another':'a title'}</h3><div class="row"><button class="pri" data-a="scan">${CAM} Scan a poster</button></div><form data-f="cadd" class="find"><input id="cadd" autocomplete="off" aria-label="Title to add" placeholder="Or type a title"></form><div class="opts" id="caddl"></div></section>`:'<p class="m">That’s the most that fits side by side. Remove one to add another.</p>'}</div>`);}
function cadd(){const q=fold($('cadd').value);$('caddl').innerHTML=q.length<2?'':[...cat.values()].filter(t=>fold(t.title).includes(q)&&!inC(t.id)).sort((a,b)=>fold(a.title).indexOf(q)-fold(b.title).indexOf(q)||(sc(b).all??0)-(sc(a).all??0)).slice(0,6).map(t=>`<button class="opt" data-a="cmp" data-id="${esc(t.id)}">${esc(t.title)} <small>${yr(t)}</small></button>`).join('')||'<p class="m">Not in the catalogue. Search for it on the Find page first.</p>'}
const CAM='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 7h3.5L9 4.5h6L16.5 7H20v12H4z"/><circle cx="12" cy="13" r="3.6"/></svg>';
// what the camera shows for a recognised title: full for a match, short for a maybe
function tile(id,big){const t=cat.get(id);if(!t)return'';const s=sc(t),v=verdict(s.all),i=esc(id),sub=esc([t.type==='show'?'Show':'Film',yr(t)].filter(Boolean).join(' · '));
 return big?`<article class="hit big" data-hit="${i}"><div class="hh">${poster(t)}<div><h3>${esc(t.title)}</h3><p class="m">${sub}</p><p class="m">${esc([s.c==null?'':'Critics '+Math.round(s.c),s.a==null?'':'Audience '+Math.round(s.a)].filter(Boolean).join(' · '))}</p></div><p class="num"><b class="${v[2]}">${s.all??'?'}</b><span>${v[1]}</span></p></div><div class="acts"><button class="pri" data-a="open" data-id="${i}">Details</button><button data-a="save" data-id="${i}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button>${cbtn(t)}</div></article>`
 :`<button class="hit" data-hit="${i}" data-a="campick" data-id="${i}">${poster(t)}<span><b>${esc(t.title)}</b><br><span class="m">${sub}</span></span><b class="${v[2]}">${s.all??'?'}</b></button>`}
const tray=()=>{const o=$('cmpbar');o.hidden=!cmp.length||picking;$('cmpn').textContent=cmp.length===1?cat.get(cmp[0])?.title||'1 title':cmp.length+' titles';for(const b of document.querySelectorAll('[data-a=docompare]'))b.textContent=cmp.length>1?`Compare ${cmp.length}`:'Compare';$('camcmp').hidden=!cmp.length};
const host=()=>$('dlg').open?$('dlg'):$('cam').open?$('cam'):document.body;
let tt;function toast(m,undo){clearTimeout(tt);const o=$('toast');o.textContent=m;if(undo){const b=document.createElement('button');b.textContent='Undo';b.onclick=()=>{o.hidden=true;undo()};o.append(b)}host().append(o);o.hidden=false;tt=setTimeout(()=>o.hidden=true,6000)}

// ---- live search on Wikipedia
const busy=(m)=>{$('busyt').textContent=m||'';$('busy').hidden=!m;$('refresh').disabled=!!m};
function add(l,id){return l.map(t=>{const y=+yr(t),same=id?cat.get(id):[...cat.values()].find(o=>o.wp?o.wp===t.wp:fold(o.title)===fold(t.title)&&o.type===t.type&&Math.abs(yr(o)-y)<=1);
  const c={...t,checked:today()};if(same){c.id=same.id;if(seedIds.has(same.id)){for(const k of['title','date','genres','about','why','cast','director','awards'])if(same[k]?.length)delete c[k];if(same.type==='show'){delete c.rt;delete c.mc}}}else{c.id=idOf(t);if(cat.has(c.id))c.id+='-'+String(t.q||'2').toLowerCase()}const n=put(c);if(!seedIds.has(n.id)&&(!same||mem['t/'+n.id]))store('t/'+n.id,n);return n})}
async function run(msg,fn){if(ctl){toast('One search at a time. Stop the current one first.');return null}const c=ctl={};busy(msg);
 try{const r=await fn();return ctl===c?r:null}catch(e){if(ctl===c)toast(e.message==='map'?'The map service is busy. Try again in a minute, or use the Google links.':navigator.onLine===false?'You’re offline. Your lists still work.':'Wikipedia is busy just now. Wait a minute and try again.');return null}finally{if(ctl===c){ctl=null;busy()}}}
async function find(msg,q,keep,then,opts){const r=await run(msg,()=>WIKI.search(q,opts));if(!r)return;const n=add(r.filter(t=>t.date&&keep(t)));if(n.length&&then)then(n);draw();toast(n.length?`${n.length} title${n.length>1?'s':''} found.`:'Nothing found on Wikipedia.')}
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
 clearf(){setF({...F0,sort:F.sort});draw()},close(){unhash();$('dlg').close()},open(d){err='';detail(d.id)},stop(){ctl=null;busy()},
 save(d){const t=cat.get(d.id),on=!isS(t);undoable([d.id],{saved:on},on?'Saved for later.':'Removed from saved.');touch(d.id)},
 watch(d){const t=cat.get(d.id),on=!isW(t);undoable([d.id],on?{watched:true,saved:false}:{watched:false},on?'Moved to watched.':'Removed from watched.');touch(d.id)},
 pick(d){picked.has(d.id)?picked.delete(d.id):picked.add(d.id);draw()},all(){list().forEach(t=>picked.add(t.id));draw()},bclear(){picking=false;picked.clear();draw()},
 bsave(){const i=[...picked];picking=false;picked.clear();undoable(i,{saved:true},i.length+' saved for later.')},bwatch(){const i=[...picked];picking=false;picked.clear();undoable(i,{watched:true,saved:false},i.length+' marked as watched.')},
 compare(){const all=[...picked];cmp=all.slice(0,4);LS.set('cmp',cmp);picking=false;picked.clear();draw();compare();if(all.length>4)toast('Comparing the first four you selected.')},docompare(){$('toast').hidden=true;compare()},cclear(){cmp=[];LS.set('cmp',cmp);draw()},
 cmp(d){const on=inC(d.id),t=cat.get(d.id);if(!on&&cmp.length>3)return toast('You can compare up to four. Remove one first.');cmp=on?cmp.filter(i=>i!==d.id):[...cmp,d.id];LS.set('cmp',cmp);draw();if($('dlg').open){if(cur)touch(d.id);else compare()}if(cur||!$('dlg').open)toast(on?`${t.title} removed from the comparison.`:cmp.length>1?`${cmp.length} titles ready to compare.`:`${t.title} added. Add another to compare it with.`)},
 kind(d){setF({...F,kind:d.v});draw()},
 scan(){if($('dlg').open)$('dlg').close();cam.open()},camclose(){$('cam').close()},camagain(){cam.again()},shutter(){cam.shutter()},camlight(){cam.light()},campick(d){cam.pick([d.id])},camchoose(){$('camfile').click()},camtake(){$('camshot').click()},
 actor(d){$('dlg').open&&$('dlg').close();$('cam').open&&$('cam').close();const s=F.sort;view='find';F=FS.find;setF({...F0,actors:[d.v],sort:s});draw();scrollTo(0,0)},
 async refresh(){const n=cat.size,ok=await load(true);view='find';rows=false;setF({...F0,sort:'new'});draw();scrollTo(0,0);toast(ok?`Up to date. Scores and new titles were last gathered ${nice(updated)}${cat.size>n?', with '+(cat.size-n)+' new here':''}.`:'Couldn’t reach the latest list. Check your connection.')},
 websearch(){const a=F.actors,w=[F.q.trim(),...a.map(x=>`"${x}"`),...F.genres,...F.years].filter(Boolean).join(' ');
  find('Searching Wikipedia.',w,t=>(!a.length||a.some(x=>has(t.cast,fold(x))))&&(!F.years.length||F.years.some(y=>inYear(t,y))),null,{type:F.kind,limit:20})},
 deep(d){deep(d.v)},
 async copy(){const u=location.href.split('#')[0]+'#lists='+pack();try{await navigator.clipboard.writeText(u);toast('Link copied. Anyone with it can see your lists and notes.')}catch{$('bring').value=u;$('bring').select();toast('Copy the link from the box.')}},
 locate(d){if(!navigator.geolocation)return toast('This browser can’t share a location. Type a place instead.');busy('Finding where you are.');navigator.geolocation.getCurrentPosition(p=>{busy();cinemas('',d.v,[p.coords.latitude,p.coords.longitude])},()=>{busy();toast('No location came back. Type a place instead.')},{timeout:12000,maximumAge:6e5})},
 go(d){d.v==='s-top'?$('dlg').scrollTop=0:$(d.v).scrollIntoView()},
 rate(d){draft('r',+d.v);document.querySelectorAll('.stars button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===d.v));$('mine').querySelector('details').open=true},
 unrate(){const i=cur;D={};undoable([i],{my:null},'Your entry was removed.');detail(i)},
 async update(d){const t=cat.get(d.id);const r=await run(`Checking ${t.title}.`,async()=>{let l;if(t.wp){l=await WIKI.pages([t.wp],2);await WIKI.extras(l).catch(()=>{})}else l=(await WIKI.search(`${t.title} ${yr(t)}`,{type:t.type,limit:5})).filter(x=>fold(x.title)===fold(t.title)&&Math.abs(yr(x)-yr(t))<=(t.type==='show'?30:1)).slice(0,1);
   if(l[0]?.type==='show'&&l[0].imdb)try{const s=await(await fetch('https://api.tvmaze.com/lookup/shows?imdb='+l[0].imdb)).json();l[0].tvm=s.rating?.average??null;l[0].tvurl=s.url}catch{}return l});
  if(r){if(r.length)add(r,d.id);toast(r.length?'Checked just now.':'No Wikipedia page found for this title.')}again(d.id)}
};
const deep=k=>find(`Looking up ${k}.`,group==='actor'?`"${k}"`:k,t=>group==='actor'?has(t.cast,fold(k)):group==='genre'?has(t.genres,fold(k)):yr(t)===k,()=>{view='find';F=FS.find;setF(group==='actor'?{...F0,actors:[k]}:group==='genre'?{...F0,q:k,by:'genre'}:{...F0,years:[k]})},{limit:20});
function draft(k,v){if(D.id!==cur)D={id:cur};D[k]=v}
function keep(){const i=cur,o=my(cat.get(i))||{},d=D.id===i?D:{},g=k=>d[k]??o[k];
 if(!g('r')&&!(g('note')||'').trim())return toast('Pick a rating or write a note first.');
 const m={r:g('r')||null,date:g('date')||today(),where:(g('where')||'').trim(),note:(g('note')||'').trim()};D={};undoable([i],{my:m,watched:true,saved:false},'Saved to your watched list.');detail(i)}
// ---- cinemas from OpenStreetMap
const km=(a,b,c,d)=>{const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 12742*Math.asin(Math.sqrt(x))};
async function overpass(q){for(const h of['https://overpass-api.de','https://overpass.private.coffee'])try{const r=await fetch(h+'/api/interpreter?data='+enc(q));if(r.ok)return(await r.json()).elements}catch{}throw Error('map')}
// cinemas within R km; the second service is a backup for when the first is down
async function nearby([y,x],R){const dy=R/111,dx=dy/Math.max(.2,Math.cos(y*Math.PI/180));
 try{const r=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=cinema&bounded=1&limit=40&extratags=1&addressdetails=1&viewbox=${[x-dx,y+dy,x+dx,y-dy].map(n=>n.toFixed(3))}`);if(!r.ok)throw 0;
  return(await r.json()).filter(e=>e.type==='cinema'&&e.name).map(e=>{const a=e.address||{},t=e.extratags||{};return{name:e.name,area:uniq([a.suburb||a.neighbourhood||a.village||'',a.city||a.town||''].filter(Boolean)).join(', '),url:t.website||t['contact:website']||t.url,lat:+e.lat,lon:+e.lon}})}
 catch{return(await overpass(`[out:json][timeout:20];nwr["amenity"="cinema"]["name"](around:${R*1000},${y.toFixed(3)},${x.toFixed(3)});out center tags 80;`)).map(e=>({name:e.tags.name,area:e.tags['addr:city']||e.tags['addr:street']||'',url:e.tags.website||e.tags['contact:website'],lat:e.lat??e.center.lat,lon:e.lon??e.center.lon}))}}
async function cinemas(p,from,at){if(p){region=p;LS.set('region',p)}
 const r=await run(`Finding cinemas near ${p||'you'}.`,async()=>{let o=at;if(!o){const g=await(await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q='+enc(p))).json();if(!g.length)return{none:true};o=[+g[0].lat,+g[0].lon]}
  let l=[],R=0;for(R of[12,40]){await WIKI.wait(1100);l=await nearby(o,R);if(l.length>2)break}
  const seen=new Set();return{place:p||'you',at:today(),r:R,cinemas:l.map(c=>({name:c.name,area:c.area,url:web((c.url||'').replace(/^http:/,'https:')),km:Math.round(km(o[0],o[1],c.lat,c.lon)*10)/10})).filter(c=>c.km<=R).sort((a,b)=>a.km-b.km).filter(c=>!seen.has(c.name+c.area)&&seen.add(c.name+c.area)).slice(0,20)}});
 if(r?.none)return toast('That place wasn’t found. Try a nearby town.');if(!r)return;near=r;LS.set('near2',near);draw();if(from==='book'&&$('dlg').open){detail(cur);$('book')?.scrollIntoView()}}

// ---- moving lists between devices: everything travels inside the link itself
const b64=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),un64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));
const pack=()=>{const o={m:{},t:{}};for(const i in marks){const m=marks[i];if(!m.saved&&!m.watched&&!m.my)continue;o.m[i]=[m.saved?1:0,m.watched?1:0,m.my||0,m.at||0];const t=mem['t/'+i];if(t)o.t[i]=t}return b64(JSON.stringify(o))};
const S=(v,n)=>typeof v==='string'?v.slice(0,n):'',N=(v,m)=>typeof v==='number'&&v>=0&&v<=m?v:null,names_=(v,n)=>Array.isArray(v)?v.map(x=>S(x,60)).filter(Boolean).slice(0,n):[];
function bring(text){const c=(String(text).match(/lists=([\w-]+)/)||[])[1];let o;try{o=JSON.parse(un64(c))}catch{return toast('That isn’t a complete lists link.')}
 const old={...mem},was={...marks};let n=0;
 for(const[i,t]of Object.entries(o.t||{}))if(!cat.has(i)&&/^[\w-]{1,120}$/.test(i)&&S(t?.title,140)){const x={id:i,title:S(t.title,140),type:t.type==='show'?'show':'film',date:/^\d{4}-\d\d-\d\d$/.test(t.date)?t.date:'',genres:names_(t.genres,3),cast:names_(t.cast,8),director:S(t.director,120),about:S(t.about,600),why:S(t.why,600),wp:S(t.wp,200),poster:web(t.poster),pic:/^[\w-]{11}$/.test(t.pic)?t.pic:'',rt:N(t.rt,100),mc:N(t.mc,100),ra:N(t.ra,100),im:N(t.im,10),tvm:N(t.tvm,10),cs:WIKI.GRADE[t.cs]!=null?t.cs:null};put(x);store('t/'+i,x)}
 for(const[i,m]of Object.entries(o.m||{})){if(!/^[\w-]{1,120}$/.test(i)||!Array.isArray(m)||(marks[i]?.at||0)>m[3])continue;const y=m[2]&&typeof m[2]==='object'?{r:N(m[2].r,10),date:S(m[2].date,10),where:S(m[2].where,120),note:S(m[2].note,2000)}:null;marks[i]={saved:!!m[0],watched:!!m[1],my:y,at:+m[3]||0};store('m/'+i,marks[i]);n++}
 view=Object.values(o.m||{}).some(m=>m[0])?'saved':'watched';F=FS[slot()];draw();toast(n?`${n} title${n>1?'s':''} brought into your lists.`:'Your lists already had everything in that link.',n?()=>{for(const k in mem)delete mem[k];Object.assign(mem,old);LS.set('pending',mem);for(const k in marks)delete marks[k];Object.assign(marks,was);draw()}:null)}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!e.target.closest('#q'))$('sug').hidden=true;if(b&&act[b.dataset.a])act[b.dataset.a](b.dataset);else if(e.target===$('dlg')||e.target===$('fdlg'))e.target.close()});
$('dlg').addEventListener('close',()=>{host().append($('toast'));if($('cam').open)cam.refresh();$('player')?.remove();seenId=null;unhash()});
$('dlg').addEventListener('scroll',spy,{passive:true});
// a title's page has its own #address, so Back closes it and a link opens it
const route=()=>{if(/^#lists=/.test(location.hash)){const h=location.hash;unhash();return bring(h)}let i='';try{i=decodeURIComponent(location.hash.slice(1))}catch{}if(cat.has(i)){if(!$('dlg').open||cur!==i)detail(i)}else if($('dlg').open&&cur)$('dlg').close()};addEventListener('hashchange',route);
document.addEventListener('error',e=>{const i=e.target,v=i.dataset?.pic;if(i.className==='poster'){if(i.dataset.n)i.remove();else{i.dataset.n=1;i.style.visibility='hidden';i.onload=()=>{i.style.visibility=''};const u=i.src;setTimeout(()=>{i.src=u},2500)}return}if(!v)return;const n=+(i.dataset.n||0)+1;i.dataset.n=n;if(n>1)i.remove();else i.src='https://i.ytimg.com/vi/'+v+'/mqdefault.jpg'},true);
document.addEventListener('submit',e=>{e.preventDefault();const k=e.target.dataset.f;if(k==='camq'){const v=$('camq').value.trim();if(!v)return $('camq').focus();$('cam').close();view='find';F=FS.find;setF({...F0,q:v});draw();scrollTo(0,0);if(!count(F))act.websearch()}else if(k==='cadd'){$('caddl').querySelector('button')?.click()}else if(k==='near'){const v=$('place').value.trim();v?cinemas(v):$('place').focus()}else if(k==='book'){const v=$('bplace').value.trim();v?cinemas(v,'book'):$('bplace').focus()}else if(k==='mine')keep();else if(k==='bring')bring($('bring').value);else if(k==='q'){$('sug').hidden=true;$('q').blur()}else if(k==='aq'){const b=$('p-actor').querySelector('[aria-pressed=false],[data-a=addactor]');$('aq').value.trim()&&b?.click()}else if(k==='actor'){const v=$('who').value.trim();v?deep(v):$('who').focus()}});
document.addEventListener('input',e=>{const k=e.target.id;if(k.startsWith('my-'))draft(k.slice(3),e.target.value);if(k==='aq')panel();if(k==='cadd')cadd();if(['q','from','to'].includes(k)){setF({...F,[k]:e.target.value,...(k==='q'?{by:'all'}:{})});draw();if(k==='q')suggest()}});
document.addEventListener('change',e=>{if(e.target.id==='sort'){F.sort=e.target.value;draw()}});

$('q').addEventListener('focus',suggest);
document.addEventListener('keydown',e=>{const o=$('sug');if(o.hidden)return;if(e.key==='Escape'){e.preventDefault();$('q').focus();o.hidden=true}else if(/^Arrow(Down|Up)$/.test(e.key)&&e.target.closest('#search')){e.preventDefault();const b=[...o.children],i=b.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1);(b[i]||$('q')).focus()}});
const cam=SCAN({$,esc,cat,fold,tile,toast});
const wide=matchMedia('(min-width:960px)'),place=()=>{if(wide.matches&&$('fdlg').open)$('fdlg').close();$(wide.matches?'side':'fslot').append($('fil'))};wide.addEventListener('change',place);place();
// the daily catalogue: replaces older facts, but never your lists
async function load(fresh){try{const r=await fetch('data/titles.json',{cache:fresh?'reload':'no-cache'});if(!r.ok)throw 0;const j=await r.json();for(const t of j.titles)if(/^[\w-]+$/.test(t.id))put(t);updated=j.updated;$('stamp').textContent=`Last gathered ${nice(updated)}.`;overlay();return true}catch{return false}}
draw();load().then(()=>{draw();if($('dlg').open&&cur&&D.id!==cur&&!$('player')?.querySelector('iframe'))detail(cur);route()});
}
