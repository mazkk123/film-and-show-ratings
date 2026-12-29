{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const LS={get(k,d){try{return JSON.parse(localStorage.getItem('film.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('film.'+k,JSON.stringify(v))}catch{}}};
const enc=encodeURIComponent,slug=s=>s.normalize('NFD').replace(/[^\w\s-]/g,'').trim().toLowerCase().replace(/[\s_-]+/g,'-').slice(0,80)||'untitled';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const yr=t=>(t.date||'').slice(0,4),idOf=t=>slug(t.title)+'-'+(yr(t)||'0');
const nice=d=>/^\d{4}-\d\d-\d\d$/.test(d)?new Date(d+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):d||'Date unknown';
const web=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:''}catch{return ''}};

// ---- state
const F0={q:'',by:'all',kind:'all',genre:'',year:'',from:'',to:'',actors:'',match:'any',min:'',sort:'high',near:false};
let F={...F0,...LS.get('filters',{})},view=LS.get('view','find'),group=LS.get('group','actor'),open=LS.get('open',false),rows=LS.get('rows',true);
let D={},books=LS.get('books',{}),region=LS.get('region',''),near=LS.get('near',null),shown=30;
const cat=new Map(),marks={},picked=new Set(),pending=LS.get('pending',{});
let titles=null,saves=null,sample=null,canSearch=null,ctl=null,cur=null,err='';

function put(t){const id=t.id||idOf(t),o=cat.get(id)||{};const n={...o,id};for(const k in t)if(t[k]!=null&&t[k]!==''&&!(Array.isArray(t[k])&&!t[k].length))n[k]=t[k];n.cast||=[];n.genres||=[];n.awards||=[];cat.set(id,n);return n}
SEED.forEach(put);

// ---- scoring
const avg=a=>{a=a.filter(x=>typeof x==='number');return a.length?a.reduce((x,y)=>x+y)/a.length:null};
function sc(t){const c=avg([t.rt,t.mc]),a=avg([t.ra,t.im==null?null:t.im*10,t.soc]),b=Math.min(3,t.awards.reduce((s,x)=>s+(x.w||0)*.5,0)),m=avg([c,a]);
 return{c,a,b,all:m==null?null:Math.min(100,Math.round(m+b)),only:c==null&&a!=null?'audience only':a==null&&c!=null?'critics only':''}}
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
function list(){const q=fold(F.q),ac=F.actors.split(',').map(fold).filter(Boolean);
 let L=[...cat.values()].filter(t=>{
  if(view==='saved'&&!isS(t)||view==='watched'&&!isW(t))return false;
  if(q){const p={title:[t.title],actor:t.cast,genre:t.genres,director:[t.director||'']};if(!has(F.by==='all'?Object.values(p).flat():p[F.by],q))return false}
  if(F.kind!=='all'&&t.type!==F.kind||F.genre&&!t.genres.includes(F.genre)||F.year&&yr(t)!==F.year)return false;
  if(F.from&&(t.date||'')<F.from||F.to&&(t.date||'9')>F.to)return false;
  if(ac.length&&!(F.match==='all'?ac.every(a=>has(t.cast,a)):ac.some(a=>has(t.cast,a))))return false;
  if(F.min!==''&&(sc(t).all??-1)<+F.min)return false;
  if(F.near&&!nearHit(t).length)return false;return true});
 const s=t=>sc(t).all,gap=t=>{const x=sc(t);return x.c==null||x.a==null?-1:Math.abs(x.c-x.a)};
 const by={high:(a,b)=>(s(b)??-1)-(s(a)??-1),low:(a,b)=>(s(a)??999)-(s(b)??999),new:(a,b)=>(b.date||'').localeCompare(a.date||''),old:(a,b)=>(a.date||'9').localeCompare(b.date||'9'),gap:(a,b)=>gap(b)-gap(a),mine:(a,b)=>(my(b)?.r??-1)-(my(a)?.r??-1)||(my(b)?.date||'').localeCompare(my(a)?.date||''),hype:(a,b)=>!!b.lowHype-!!a.lowHype||(s(a)??999)-(s(b)??999)};
 return L.sort(by[F.sort]||by.high)}
const active=()=>Object.keys(F0).filter(k=>!['sort','by','match','kind','q','near'].includes(k)&&F[k]!==F0[k]).length;

// ---- drawing
const bar=(l,v,c,w)=>`<div class="bar" style="--v:${v==null?0:Math.round(v)}%;--c:var(--${c})${w?';--w:'+w:''}"><span>${esc(l)}</span><i></i><b>${v==null?'–':Math.round(v)}</b></div>`;
function card(t){const s=sc(t),n=nearHit(t).length,won=t.awards.filter(a=>a.w).length;
 return `<article class="card ${picked.has(t.id)?'on':''}">${shot(t)}<button class="tile" style="background:${hue(t)}" data-a="open" data-id="${esc(t.id)}" aria-label="Open ${esc(t.title)}"><span>${t.type==='show'?'Show':'Film'}</span><b>${s.all??'?'}</b><span>${s.all==null?'no score yet':s.only||'out of 100'}</span></button>
 <div class="body"><h3><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button></h3>
 <p class="m">${esc([nice(t.date),t.note,t.genres.slice(0,2).join(', ')].filter(Boolean).join(' · '))}</p>
 ${bar('Critics',s.c,'crit')}${bar('Audience',s.a,'aud')}${my(t)?.r?bar('Me',my(t).r*10,'me'):''}
 ${my(t)?`<p style="font-size:14px">${esc(['Seen '+nice(my(t).date),my(t).where].filter(Boolean).join(', '))}${my(t).note?`<br>“${esc(my(t).note.length>140?my(t).note.slice(0,140)+'…':my(t).note)}”`:''}</p>`:''}
 <p class="m">${esc(t.cast.slice(0,3).join(', '))}${won?' · Award winner':''}${n?` · At ${n} cinema${n>1?'s':''} near you`:''}</p>
 ${['low','hype'].includes(F.sort)&&(t.lowHype||t.why)?`<p style="font-size:14px"><b>Why:</b> ${esc(t.lowHype||t.why)}</p>`:''}
 <div class="acts"><button data-a="save" data-id="${esc(t.id)}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save'}</button><button data-a="watch" data-id="${esc(t.id)}" aria-pressed="${isW(t)}">${isW(t)?'Seen':'Seen it'}</button>${A(yt(t),'Trailer')}<button class="pick" data-a="pick" data-id="${esc(t.id)}" aria-pressed="${picked.has(t.id)}" aria-label="Select ${esc(t.title)}">${picked.has(t.id)?'✓':'+'}</button></div></div></article>`}
const small=t=>`<article class="mini">${shot(t)}<div class="mt"><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button><b>${sc(t).all??'?'}</b></div><p class="m">${esc([t.type==='show'?'Show':'Film',yr(t),isW(t)?'Seen':isS(t)?'Saved':''].filter(Boolean).join(' · '))}</p></article>`;
function shelves(L){const m=new Map();for(const t of L)for(const g of t.genres)m.set(g,[...(m.get(g)||[]),t]);
 const G=[...m].filter(x=>x[1].length>1).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])),in_=new Set(G.flatMap(x=>x[1])),rest=L.filter(t=>!in_.has(t)),names=rest.length?[...G,['More categories',rest]]:G;
 return names.map(([g,l])=>`<section class="shelf"><div class="sum"><h3>${esc(g)} <span class="m">${l.length}</span></h3>${m.has(g)?`<button data-a="cat" data-v="${esc(g)}">See all</button>`:''}</div><div class="rail" tabindex="0" role="group" aria-label="${esc(g)}">${l.slice(0,20).map(small).join('')}</div></section>`).join('')}
const chip=(a,v,l,on)=>`<button data-a="${a}" data-v="${v}" aria-pressed="${on}">${l}</button>`;
function options(){const G=[...new Set([...cat.values()].flatMap(t=>t.genres))].sort(),Y=[...new Set([...cat.values()].map(yr).filter(Boolean))].sort().reverse();
 $('genre').innerHTML='<option value="">Any</option>'+G.map(g=>`<option>${esc(g)}</option>`).join('');$('year').innerHTML='<option value="">Any</option>'+Y.map(g=>`<option>${esc(g)}</option>`).join('');
 $('alist').innerHTML=[...new Set([...cat.values()].flatMap(t=>t.cast))].sort().map(a=>`<option value="${esc(a)}">`).join('');
 for(const k of['q','by','genre','year','from','to','actors','match','min'])if(document.activeElement!==$(k)&&$(k).value!==String(F[k]))$(k).value=F[k]}
const SORTS={high:'Highest rated',low:'Lowest rated',new:'Newest',old:'Oldest',gap:'Critics and audience disagree',hype:'Least anticipated',mine:'My rating'};
function draw(){
 LS.set('filters',F);LS.set('view',view);LS.set('group',group);LS.set('open',open);LS.set('rows',rows);options();
 const c=[...cat.values()],top=c.filter(t=>t.type==='film'&&yr(t)===today().slice(0,4)&&!sc(t).only&&sc(t).all!=null);
 const best=(top.length>2?top:c.filter(t=>sc(t).all!=null)).sort((a,b)=>sc(b).all-sc(a).all).slice(0,3);
 $('sign').innerHTML=best.map(t=>`<button data-a="open" data-id="${esc(t.id)}"><span>${esc(t.title)}</span><span>${sc(t).all}</span></button>`).join('');
 $('cap').textContent='Best-rated films of the year with both critics’ and audience scores.';
 $('nav').innerHTML=[['find','Find',c.length],['saved','Saved',c.filter(isS).length],['watched','Watched',c.filter(isW).length],['rank','Best, worst',''],['cinema','Cinemas','']].map(([v,l,n])=>`<button data-a="view" data-v="${v}" ${view===v?'aria-current="page"':''}>${l}<small>${n===''?(v==='rank'?'by actor':'near you'):n}</small></button>`).join('');
 const lists=['find','saved','watched'].includes(view);$('search').hidden=!lists;$('fil').hidden=!open;
 $('chips').innerHTML=`<button data-a="fil" aria-expanded="${open}">Filters${active()?' ('+active()+')':''}</button>`+chip('kind','all','All',F.kind==='all')+chip('kind','film','Films',F.kind==='film')+chip('kind','show','Shows',F.kind==='show')+(near?chip('near','1','In cinemas near '+esc(near.place),F.near):'');
 $('view').innerHTML=lists?drawList():view==='rank'?drawRank():drawCinema();
 $('sel').hidden=!picked.size;$('seln').textContent=picked.size+' selected'}
function drawList(){const L=list(),free_=view==='find'&&!active()&&!F.q&&!F.near,R=free_&&rows&&L.length,q=F.q.trim()||F.actors.trim();
 const head=`<div class="sum"><h2>${view==='saved'?'Saved for later':view==='watched'?'Already watched':L.length+' title'+(L.length===1?'':'s')}</h2><div class="row"><select id="sort" aria-label="Sort" style="width:auto;max-width:210px">${Object.entries(SORTS).map(([k,l])=>`<option value="${k}" ${F.sort===k?'selected':''}>${l}</option>`).join('')}</select>${free_?`<button data-a="rows">${rows?'Show as list':'Show by category'}</button>`:''}${L.length&&!R?`<button data-a="all">Select all</button>`:''}</div></div>`;
 const more=view!=='find'?'':q?`<button class="pri" data-a="websearch">Search the web for “${esc(q)}”</button>`:F.sort==='hype'?'<button class="pri" data-a="hype">Find the least anticipated releases</button>':'';
 if(!L.length){const any=active()||F.q||F.kind!=='all'||F.near;return head+`<div class="empty"><p>${any?'Nothing here matches your search and filters.':view==='saved'?'Nothing saved yet. Tap Save on a title, or select several with + and save them together.':view==='watched'?'Nothing marked as watched yet. Tap “Seen it” on a title and it moves here.':'No titles.'}</p>${more}${any?'<button data-a="clearf">Clear filters</button>':''}</div>`}
 return head+(more?`<div style="margin-bottom:12px">${more}</div>`:'')+(R?shelves(L):`<div class="grid">${L.slice(0,shown).map(card).join('')}</div>`)+(!R&&L.length>shown?'<p style="margin-top:14px"><button data-a="more">Show more</button></p>':'')}
function drawRank(){const m=new Map();for(const t of cat.values()){if(sc(t).all==null)continue;for(const k of group==='actor'?t.cast:group==='genre'?t.genres:[yr(t)])if(k)m.set(k,[...(m.get(k)||[]),t])}
 const G=[...m].filter(([,l])=>l.length>1).sort((a,b)=>group==='year'?b[0].localeCompare(a[0]):b[1].length-a[1].length||a[0].localeCompare(b[0])).slice(0,40);
 const ln=(w,t)=>`<div class="ln">${shot(t)}<div><p class="m">${w}</p><button class="link" data-a="open" data-id="${esc(t.id)}">${esc(t.title)}</button>${bar(yr(t),sc(t).all,w==='Highest'?'aud':'crit','40px')}${w==='Lowest'&&t.why?`<p class="m">${esc(t.why)}</p>`:''}</div></div>`;
 return `<div class="sum"><h2>Highest and lowest rated</h2><div class="row">${[['actor','By actor'],['genre','By category'],['year','By year']].map(([v,l])=>chip('group',v,l,group===v)).join('')}</div></div>
 <form class="find" data-f="actor" style="margin-bottom:14px;grid-template-columns:minmax(0,1fr) auto"><input id="who" list="alist" aria-label="Actor or category" placeholder="${group==='year'?'Any year, such as 1999':group==='genre'?'Any category, such as thriller':'Any actor, such as Viola Davis'}"><button class="pri">Look up</button></form>`+
 (G.length?G.map(([k,l])=>{l.sort((a,b)=>sc(b).all-sc(a).all);return `<section class="rank"><div class="sum" style="margin:0"><h3>${esc(k)} <span class="m">${l.length} titles here</span></h3><button data-a="deep" data-v="${esc(k)}">Find more</button></div><div class="duo">${ln('Highest',l[0])}${ln('Lowest',l.at(-1))}</div></section>`}).join(''):'<div class="empty"><p>Look someone up to see their best and worst.</p></div>')}
function drawCinema(){return `<div class="sum"><h2>What’s on near you</h2></div><form class="find" data-f="near" style="grid-template-columns:minmax(0,1fr) auto"><input id="place" autocomplete="off" aria-label="Town, city or postcode" placeholder="Town, city or postcode area" value="${esc(region)}"><button class="pri">Find cinemas</button></form>
 <div class="row" style="margin-block:12px">${A('https://www.google.com/search?q='+enc('films showing near '+(region||'me')),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+(region||'me')),'Cinemas on the map')}</div>`+
 (near?`<p class="m">${esc(near.place)}, checked ${esc(nice(near.at))}. Confirm times with the cinema before you travel.</p>`+(near.cinemas.length?near.cinemas.map(c=>`<section class="rank"><div class="sum" style="margin:0"><h3>${esc(c.name)} <span class="m">${esc(c.area||'')}</span></h3>${web(c.url)?A(c.url,'Times and tickets'):A('https://www.google.com/search?q='+enc(c.name+' '+near.place+' showtimes'),'Times')}</div><div class="row">${c.films.map(f=>{const t=[...cat.values()].find(t=>fold(t.title)===fold(f.title));return t?`<button data-a="open" data-id="${esc(t.id)}">${esc(t.title)} ${sc(t).all??''}</button>`:`<button data-a="lookup" data-v="${esc(f.title)}">${esc(f.title)}</button>`}).join('')}</div></section>`).join(''):'<div class="empty"><p>No listings turned up for that place. Try the nearest larger town, or use the Google links above.</p></div>'):'<div class="empty"><p>Enter a place to see which cinemas are showing what. You can then filter the Find page to films playing near you.</p></div>')}

function sheet(h){const o=$('toast'),d=$('dlg');document.body.append(o);d.innerHTML=h;if(!d.open)d.showModal();if(!o.hidden)d.append(o)}
function mine(t){const o=my(t),d=D.id===t.id?D:{},v=k=>d[k]??o?.[k]??'';
 return `<section id="mine"><h3>My rating and memories</h3><form data-f="mine" class="mine"><div class="stars" role="group" aria-label="My rating out of 10">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button type="button" data-a="rate" data-v="${n}" aria-pressed="${+v('r')===n}" aria-label="${n} out of 10">${n}</button>`).join('')}</div>
 <div class="duo"><label>Date I saw it<input type="date" id="my-date" max="${today()}" value="${esc(v('date')||today())}"></label><label>Where, and who with<input id="my-where" maxlength="120" placeholder="The Odeon, with Sam" value="${esc(v('where'))}"></label></div>
 <label>What I want to remember<textarea id="my-note" rows="4" maxlength="2000" placeholder="Favourite scene, how it made me feel, what we talked about after">${esc(v('note'))}</textarea></label>
 <div class="row"><button class="pri">${o?'Save changes':'Save to my watched list'}</button>${o?'<button type="button" data-a="unrate">Remove my entry</button>':''}</div></form></section>`}
function booking(t,n){const b=books[t.id],ok=b&&b.at===today()&&b.place===region,near=region||'me';
 return `<section id="book"><h3>Book tickets near you</h3><form class="find" data-f="book" style="grid-template-columns:minmax(0,1fr) auto"><input id="bplace" autocomplete="off" aria-label="Town, city or postcode" placeholder="Town, city or postcode area" value="${esc(region)}"><button class="pri">Find showings</button></form>
 ${ok?(b.list.length?b.list.map(c=>`<div class="show"><div><b>${esc(c.name)}</b><p class="m">${esc([c.area,c.distance].filter(Boolean).join(' · '))}</p>${c.times?`<p>${esc(c.times)}</p>`:''}</div>${c.url?A(c.url,'Book'):A('https://www.google.com/search?q='+enc(c.name+' '+t.title+' tickets'),'Find tickets')}</div>`).join('')+'<p class="m">Nearest first, checked today. You choose seats and pay on the cinema’s own site; check the time there first.</p>':`<p>No showings of this film turned up near ${esc(region)}. ${esc(b.note)}</p>`):n.length?`<p>Listed at ${n.map(c=>esc(c.name)).join(', ')}.</p>`:''}
 <div class="row">${A('https://www.google.com/search?q='+enc(t.title+' showtimes near '+near),'Showtimes on Google')}${A('https://www.google.com/maps/search/'+enc('cinemas near '+near),'Nearest cinemas on the map')}</div></section>`}
function detail(id){const t=cat.get(id);if(!t)return;cur=id;const s=sc(t),i=esc(id),n=nearHit(t);
 sheet(`<div class="dh" style="background:${hue(t)}"><div><h2>${esc(t.title)}</h2><p>${esc([nice(t.date),t.note,t.genres.join(', ')].filter(Boolean).join(' · '))}</p></div><div class="n">${s.all??'?'}</div></div><div id="player">${shot(t)}</div><div class="db">
 ${err?`<p role="alert"><b>${esc(err)}</b></p>`:''}<div class="acts"><button data-a="save" data-id="${i}" aria-pressed="${isS(t)}">${isS(t)?'Saved':'Save for later'}</button><button data-a="watch" data-id="${i}" aria-pressed="${isW(t)}">${isW(t)?'Watched':'Seen it'}</button>${A(yt(t),'Watch trailer')}${t.type==='film'?'<button data-a="tobook">Book tickets</button>':''}<button data-a="tomine">${my(t)?'My rating':'Rate it'}</button><button class="pri" data-a="update" data-id="${i}">Update scores</button></div>
 <section><h3>What it’s about</h3><p>${esc(t.about||'No summary yet. Tap Update scores.')}</p></section>
 <div class="duo"><section><h3>Critics${s.c==null?'':': '+Math.round(s.c)}</h3>${bar('Rotten Tomatoes',t.rt,'crit','130px')}${bar('Metacritic',t.mc,'crit','130px')}</section>
 <section><h3>Audience${s.a==null?'':': '+Math.round(s.a)}</h3>${bar('Rotten Tomatoes',t.ra,'aud','130px')}${bar('IMDb ×10',t.im==null?null:t.im*10,'aud','130px')}${bar('Reddit and social',t.soc,'aud','130px')}</section></div>
 ${s.b?`<p class="m">Includes ${s.b} point${s.b===1?'':'s'} for awards won.</p>`:''}
 <section><h3>${(s.all??60)<55?'Why it scored low':'What people say'}</h3><p>${esc(t.why||'Nothing gathered yet.')}</p>${t.lowHype?`<p><b>Why few were looking forward to it:</b> ${esc(t.lowHype)}</p>`:''}${t.social?`<p><b>Reddit and social:</b> ${esc(t.social)}</p><p class="m">The social score is Claude’s estimate from the posts and coverage it could find, not a poll.</p>`:`<button data-a="social" data-id="${i}">Sample Reddit and social comments</button>`}</section>
 <section><h3>Awards</h3>${t.awards.length?`<ul>${t.awards.map(a=>`<li>${esc(a.n)}</li>`).join('')}</ul>`:'<p class="m">None recorded yet. Update scores checks for wins and nominations.</p>'}</section>
 <section><h3>Cast</h3><p class="m">${esc(t.director?(t.type==='show'?'':'Directed by ')+t.director:'')}</p><div class="row">${t.cast.map(a=>`<button data-a="actor" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div></section>
 ${mine(t)}${t.type==='film'?booking(t,n):''}
 <section><h3>Watch free</h3>${t.free?.length?`<div class="row">${t.free.map(f=>A(f.url,f.name)).join('')}</div>`:''}<div class="row"><button data-a="free" data-id="${i}">Find a direct free link</button>${free(t).map(([u,l])=>A(u,l)).join('')}</div><p class="m">${t.freeNote?esc(t.freeNote)+' ':''}These are licensed or library services, free with adverts or a library card. New releases usually take months to reach them.</p></section>
 <section><h3>More details</h3><div class="row">${links(t).map(([u,l])=>A(u,l)).join('')}</div>${t.src?.length?`<p class="m">Scores checked ${esc(nice(t.checked))} from: ${t.src.map((u,k)=>`<a target="_blank" rel="noopener" href="${esc(u)}">${esc(new URL(u).hostname.replace('www.',''))}</a>`).join(', ')}</p>`:''}</section>
 </div><div class="stick row"><button data-a="close" style="flex:1">Close</button></div>`);}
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
 rows(){rows=!rows;draw()},cat(d){F={...F,genre:d.v};shown=30;draw();scrollTo(0,0)},
 play(d){if(!$('dlg').open||cur!==d.id)detail(d.id);const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+vid(cat.get(d.id))+'?autoplay=1&playsinline=1&rel=0';f.title='Trailer';f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';$('player').replaceChildren(f);$('dlg').scrollTop=0},
 view(d){view=d.v;shown=30;draw();scrollTo(0,0)},fil(){open=!open;draw()},kind(d){F.kind=d.v;draw()},near(){F.near=!F.near;draw()},group(d){group=d.v;draw()},more(){shown+=30;draw()},
 clearf(){F={...F0,sort:F.sort};draw()},close(){$('dlg').close()},open(d){err='';detail(d.id)},stop(){ctl?.abort()},
 save(d){const t=cat.get(d.id),on=!isS(t);undoable([d.id],{saved:on},on?'Saved for later.':'Removed from saved.');if($('dlg').open)detail(d.id)},
 watch(d){const t=cat.get(d.id),on=!isW(t);undoable([d.id],on?{watched:true,saved:false}:{watched:false},on?'Moved to watched.':'Removed from watched.');if($('dlg').open)detail(d.id)},
 pick(d){picked.has(d.id)?picked.delete(d.id):picked.add(d.id);draw()},all(){list().forEach(t=>picked.add(t.id));draw()},bclear(){picked.clear();draw()},
 bsave(){const i=[...picked];picked.clear();undoable(i,{saved:true},i.length+' saved for later.')},bwatch(){const i=[...picked];picked.clear();undoable(i,{watched:true,saved:false},i.length+' marked as watched.')},compare,
 actor(d){$('dlg').close();view='find';F={...F0,q:d.v,by:'actor',sort:F.sort};draw();scrollTo(0,0)},
 refresh(){find('Finding the latest films and shows.',`List the 10 most talked-about new releases of the past few weeks${region?' in or near '+region:''}: about 6 films and 4 TV shows, with current ratings.`,()=>{view='find';rows=false;F={...F0,sort:'new'}})},
 websearch(){const q=[F.q,F.actors].filter(Boolean).join(', ');find(`Searching for ${q}.`,`Find up to 8 films or shows matching the search "${q}"${F.by!=='all'?' (searching by '+F.by+')':''}${F.actors?(F.match==='all'?' featuring all of these actors together':' featuring any of these actors'):''}${F.genre?', genre '+F.genre:''}${F.kind!=='all'?', only '+F.kind+'s':''}${F.year?', from '+F.year:''}${F.from?', released from '+F.from:''}${F.to?', released up to '+F.to:''}. ${F.sort==='low'?'Prefer the lowest rated.':F.sort==='new'?'Prefer the newest.':'Prefer the highest rated.'}`)},
 hype(){find('Looking for the least anticipated releases.','Find up to 8 recent or upcoming films and shows that audiences were least looking forward to, judged by polls, trailer reactions, Reddit and press coverage. Fill lowHype with the concrete reason for each.')},
 deep(d){deep(d.v)},lookup(d){find(`Looking up ${d.v}.`,`Find the film "${d.v}" currently in cinemas.`,n=>detail(n[0].id))},
 tobook(){$('book').scrollIntoView();$('bplace').focus({preventScroll:true})},tomine(){$('mine').scrollIntoView()},
 rate(d){draft('r',+d.v);document.querySelectorAll('.stars button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===d.v))},
 unrate(){const i=cur;D={};undoable([i],{my:null},'Your entry was removed.');detail(i)},
 async update(d){const t=cat.get(d.id);const r=await ask(`Updating ${t.title}.`,`Find current scores, awards, cast and trailer for ${about(t)}. Reply as {"titles":[one title object]}. ${SHAPE}`);if(r)add(arr(r.titles||r).slice(0,1),d.id);again(d.id)},
 async social(d){const t=cat.get(d.id);const r=await ask(`Sampling comments on ${t.title}.`,`Find what ordinary viewers say about ${about(t)} on Reddit, X, Letterboxd, YouTube and similar. Reply with JSON only: {"score":0-100 estimate of how positive viewers are, or null if you found too few real comments,"summary":"two or three sentences on the main praise and complaints, naming where they came from","src":[https URLs]}. Do not invent quotes.`);
  if(r){const n=put({id:t.id,soc:num(r.score,100),social:str(r.summary,900)||'Too few comments found to sample.',src:[...new Set([...(t.src||[]),...arr(r.src).map(web).filter(Boolean)])].slice(0,6),checked:today()});store('t/'+t.id,n)}again(d.id)},
 async free(d){const t=cat.get(d.id);const r=await ask(`Looking for free ways to watch ${t.title}.`,`Is ${about(t)} free to watch legally${region?' in '+region:''}, on ad-supported, public broadcaster or library services such as Tubi, Pluto TV, Plex, The Roku Channel, BBC iPlayer, Channel 4, ITVX, SBS, CBC Gem, Kanopy, Hoopla or official YouTube channels? Reply with JSON only: {"free":[{"name":service,"url":https link straight to the title's own page}],"note":"one sentence; if it is not free anywhere, say so and where it can be streamed or rented"}. Only licensed services, and only URLs seen in search results.`);
  if(r){const n=put({...t,freeNote:str(r.note,300)});n.free=arr(r.free).map(f=>({name:str(f?.name,40),url:web(f?.url)})).filter(f=>f.name&&f.url).slice(0,6);store('t/'+t.id,n)}again(d.id)}
};
function deep(k){const w=group==='actor'?`starring ${k}`:group==='genre'?`in the category ${k}`:`released in ${k}`;find(`Finding the best and worst for ${k}.`,`Find the 4 highest-rated and 4 lowest-rated films ${w}, by critics' and audience scores. For the low ones, make "why" explain what went wrong.`,()=>{view='find';F=group==='actor'?{...F0,q:k,by:'actor'}:group==='genre'?{...F0,q:k,by:'genre'}:{...F0,year:k}})}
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

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&act[b.dataset.a])act[b.dataset.a](b.dataset);else if(e.target===$('dlg'))$('dlg').close()});
$('dlg').addEventListener('close',()=>{document.body.append($('toast'));$('player')?.remove()});
document.addEventListener('error',e=>{const i=e.target,v=i.dataset?.pic;if(!v)return;const n=+(i.dataset.n||0)+1;i.dataset.n=n;if(IN||n>2)i.remove();else i.src=n===1?'https://i.ytimg.com/vi/'+v+'/mqdefault.jpg':'img/'+v+'.jpg'},true);
document.addEventListener('submit',e=>{e.preventDefault();const k=e.target.dataset.f;if(k==='near'){const v=$('place').value.trim();v?cinemas(v):$('place').focus()}else if(k==='book'){const v=$('bplace').value.trim();v?book(v):$('bplace').focus()}else if(k==='mine')keep();else if(k==='actor'){const v=$('who').value.trim();v?deep(v):$('who').focus()}});
document.addEventListener('input',e=>{const k=e.target.id;if(k.startsWith('my-'))draft(k.slice(3),e.target.value);if(k in F0&&k!=='sort'){F[k]=e.target.value;shown=30;draw()}});
document.addEventListener('change',e=>{if(e.target.id==='sort'){F.sort=e.target.value;draw()}});

const hot=window.claude?.hot;hot?.snapshot?.(()=>({F,view,D,picked:[...picked],place:$('place')?.value,who:$('who')?.value}));
const start=d=>{if(d?.F){F={...F0,...d.F};view=d.view||view;(d.picked||[]).forEach(i=>picked.add(i))}draw();if(d?.D?.id&&cat.has(d.D.id)){D=d.D;detail(D.id)}if(d?.place&&$('place'))$('place').value=d.place;if(d?.who&&$('who'))$('who').value=d.who};
draw();hot?.ready?hot.ready(start):hot?.data&&start(hot.data);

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
