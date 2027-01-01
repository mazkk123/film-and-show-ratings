// Camera search: recognises posters by their artwork first, then by the words on them. Pictures never leave the device.
globalThis.SCAN=app=>{
const{$,esc,cat,fold,tile,toast}=app,SURE=12,LIKELY=9;
let stream=null,loop=0,job=0,worker=null,wait=new Map(),seq=0,busy=false,last=null,since=0,reader=null,found=[];
const d=$('cam'),say=t=>{if($('camsay').textContent!==t)$('camsay').textContent=t};
const mode=m=>{d.dataset.mode=m};// live, work, found, none, blocked

// ---- artwork
function send(m,move){worker||=Object.assign(new Worker('look-worker.js'),{onmessage:e=>{const w=wait.get(e.data.n);wait.delete(e.data.n);w&&(e.data.err?w[1](Error(e.data.err)):w[0](e.data))},onerror:()=>{for(const w of wait.values())w[1](Error('worker'));wait.clear();worker=null}});const n=++seq;return new Promise((a,b)=>{wait.set(n,[a,b]);worker.postMessage({...m,n},move||[])})}
const pad=document.createElement('canvas');
function grey(src,x,y,w,h,H){const k=Math.min(1,H/h),W=Math.round(w*k),Hh=Math.round(h*k);pad.width=W;pad.height=Hh;const c=pad.getContext('2d',{willReadFrequently:true});c.drawImage(src,x,y,w,h,0,0,W,Hh);const px=c.getImageData(0,0,W,Hh).data,g=new Uint8Array(W*Hh);let sum=0;for(let i=0,p=0;i<g.length;i++,p+=4){g[i]=(px[p]*77+px[p+1]*150+px[p+2]*29)>>8;sum+=g[i]}return{g,w:W,h:Hh,light:sum/g.length}}
const artwork=(p,max,height)=>send({g:p.g,w:p.w,h:p.h,opt:{max,height:Math.min(height,p.h),levels:5}},[p.g.buffer]).then(r=>r.hits.filter(x=>cat.has(x.id)));
// the part of the camera picture behind the on-screen frame, with a little to spare
function framed(){const v=$('camv'),V=v.getBoundingClientRect(),f=$('camframe').getBoundingClientRect(),k=Math.max(V.width/v.videoWidth,V.height/v.videoHeight),ox=(v.videoWidth-V.width/k)/2,oy=(v.videoHeight-V.height/k)/2,m=f.width*.06,x=Math.max(0,ox+(f.left-V.left-m)/k),y=Math.max(0,oy+(f.top-V.top-m)/k);return[x,y,Math.min(v.videoWidth-x,(f.width+2*m)/k),Math.min(v.videoHeight-y,(f.height+2*m)/k)]}

// ---- words
const plain=s=>fold(s).replace(/['’.]/g,'').replace(/[^a-z0-9 ]+/g,' ').split(' ').filter(Boolean);
function near(a,b){if(a===b)return true;const n=Math.min(a.length,b.length),max=n>=9?2:n>=5?1:0;if(!max||Math.abs(a.length-b.length)>max)return false;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[b.length]<=max}
const SMALL=new Set('the a an of and in on to at for is it i ii iii with from part movie film season series new only now'.split(' '));
function byWords(words){const size=new Map(),big=Math.max(0,...words.map(w=>w.size||0));for(const w of words)for(const x of plain(w.text))if(x.length>1)size.set(x,Math.max(size.get(x)||0,w.size||0));const W=[...size.keys()];if(!W.length)return[];
 // an exact word counts in full, a near miss for less, so a lookalike spelling is only ever a suggestion
 const seen=w=>size.has(w)?1:W.some(x=>near(x,w))?.7:0;
 const df=new Map();for(const t of cat.values())for(const w of new Set(plain(t.title)))df.set(w,(df.get(w)||0)+1);const val=w=>SMALL.has(w)?.2:Math.log(cat.size/(df.get(w)||1))/2,cache=new Map(),hit=w=>{if(!cache.has(w))cache.set(w,seen(w));return cache.get(w)};
 const person=n=>{const p=plain(n).filter(x=>x.length>2);return p.length>1&&p.every(hit)};
 return[...cat.values()].map(t=>{const T=[...new Set(plain(t.title))],all=T.reduce((s,w)=>s+val(w),0),got=T.reduce((s,w)=>s+hit(w)*val(w),0),small=T.length===1&&(T[0].length<4||(size.get(T[0])||0)<big*.5),cover=all?got/all*(small?.6:1):0,names=t.cast.filter(person).length+(t.director||'').split(',').filter(person).length;
  return{id:t.id,s:(cover>.55?cover*cover*Math.min(9,2+all*1.6):0)+Math.min(4,names)*3.2}}).filter(x=>x.s>=3).sort((a,b)=>b.s-a.s).slice(0,8)}
const script=u=>new Promise((a,b)=>{const s=document.createElement('script');s.src=u;s.onload=a;s.onerror=()=>b(Error('reader'));document.head.append(s)});
const getReader=()=>reader||=(async()=>{if(!window.Tesseract)await script('vendor/tesseract/tesseract.min.js');const at=new URL('vendor/tesseract/',document.baseURI).href,w=await Tesseract.createWorker('eng',1,{workerPath:at+'worker.min.js',corePath:at+'tesseract-core-simd-lstm.wasm.js',langPath:at.slice(0,-1),workerBlobURL:false});await w.setParameters({tessedit_pageseg_mode:'11'});return w})().catch(e=>{reader=null;throw e});
async function read(src,w,h){const r=await getReader(),k=Math.min(1600/Math.max(w,h),2.5),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,c.width,c.height);
 // plain grey with the contrast stretched: dim photos read far better
 const im=x.getImageData(0,0,c.width,c.height),p=im.data,H=new Uint32Array(256);for(let i=0;i<p.length;i+=4){p[i]=(p[i]*77+p[i+1]*150+p[i+2]*29)>>8;H[p[i]]++}let lo=0,hi=255,a=0;const n=p.length/4;while(lo<90&&a<n*.005)a+=H[lo++];a=0;while(hi>150&&a<n*.005)a+=H[hi--];const g=255/Math.max(40,hi-lo);for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=Math.max(0,Math.min(255,(p[i]-lo)*g));x.putImageData(im,0,0);
 const{data}=await r.recognize(c,{},{blocks:true});return(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(q=>q.lines.flatMap(l=>l.words))).filter(v=>v.confidence>35&&/[a-z0-9]{2}/i.test(v.text)).map(v=>({text:v.text,size:v.bbox.y1-v.bbox.y0,sure:v.confidence}))}

// ---- camera
async function start(){stop();delete d.dataset.photo;mode('live');show([]);say('Starting the camera.');const me=++job;send({}).catch(()=>{});
 if(!navigator.mediaDevices?.getUserMedia)return blocked('This browser can’t show a live camera here. Take or choose a photo instead.');
 try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});if(me!==job||!d.open){s.getTracks().forEach(t=>t.stop());return}
  stream=s;const v=$('camv');v.srcObject=s;await v.play().catch(()=>{});$('camlight').hidden=!s.getVideoTracks()[0].getCapabilities?.().torch;$('camlight').setAttribute('aria-pressed',false);say('Fit a poster inside the frame.');since=Date.now();last=null;tick(me)}
 catch(e){if(me===job)blocked(e.name==='NotAllowedError'?'Camera access is off for this page. You can still take or choose a photo. To use live scanning, allow the camera for this site in your browser’s settings.':'No camera was found. Choose a photo instead.')}}
function stop(){clearTimeout(loop);job++;stream?.getTracks().forEach(t=>t.stop());stream=null;$('camv').srcObject=null}
function blocked(t){stop();mode('blocked');say(t)}
async function tick(me){if(me!==job||d.dataset.mode!=='live')return;const v=$('camv');
 if(v.videoWidth&&!busy&&!document.hidden){try{const p=grey(v,...framed(),420),dark=p.light<28,r=await artwork(p,300,420);if(me!==job||d.dataset.mode!=='live')return;const[a,b]=r,clear=a&&a.hits>=1.5*(b?.hits||0);
   if(clear&&(a.hits>=SURE||a.hits>=LIKELY&&last===a.id))return done([a.id],r.slice(1,5).filter(x=>x.hits>=6).map(x=>x.id));last=clear&&a.hits>=LIKELY?a.id:null;
   const t=Date.now()-since;say(dark?'Too dark to see. Find more light.':last?'Hold still.':t>9000?'Not recognised yet. Tap the button and I’ll read the words on it.':t>4000?'Move closer, until the poster fills the frame.':'Fit a poster inside the frame.')}
  catch{if(me===job){say('Tap the button to scan.');return}}}
 loop=setTimeout(()=>tick(me),350)}

// ---- a still picture, from the button or the photo library
async function still(src,w,h,crop){const me=++job;clearTimeout(loop);busy=true;mode('work');say('Comparing the artwork.');let r=[];
 try{const all=await artwork(grey(src,0,0,w,h,640),700,640);const m=new Map(all.map(x=>[x.id,x.hits]));if(crop)for(const x of await artwork(grey(src,...crop,480),450,480))if(x.hits>(m.get(x.id)||0))m.set(x.id,x.hits);r=[...m].map(([id,hits])=>({id,hits})).sort((a,b)=>b.hits-a.hits)}catch{}
 if(me!==job)return busy=false;const sure=r.filter(x=>x.hits>=10&&x.hits>=.3*r[0].hits);
 if(sure.length){busy=false;return done(sure.slice(0,4).map(x=>x.id),r.filter(x=>x.hits>=6&&!sure.includes(x)).slice(0,4).map(x=>x.id))}
 say('Reading the words on it. The first time takes a little longer.');let W=[];try{let c=src;if(crop){c=document.createElement('canvas');[c.width,c.height]=[crop[2],crop[3]].map(Math.round);c.getContext('2d').drawImage(src,...crop,0,0,c.width,c.height)}W=await read(c,crop?crop[2]:w,crop?crop[3]:h)}catch{}
 busy=false;if(me!==job)return;const t=byWords(W),look=r.filter(x=>x.hits>=8).map(x=>x.id);
 if(t[0]?.s>=7&&t[0].s>=1.25*(t[1]?.s||0))return done([t[0].id],[...look,...t.slice(1).map(x=>x.id)].slice(0,4),'words');
 const maybe=[...new Set([...look,...t.map(x=>x.id)])].slice(0,6);none(maybe,W)}
function guess(W){const big=Math.max(0,...W.filter(w=>w.sure>55).map(w=>w.size));return W.filter(w=>w.size>=big*.5&&w.sure>55).map(w=>w.text.replace(/[^\p{L}\p{N}'’:&-]/gu,'')).filter(w=>w.length>1).slice(0,6).join(' ')}
function done(ids,others=[],how){stream&&$('camv').pause();clearTimeout(loop);job++;mode('found');navigator.vibrate?.(40);found=ids;show(ids,others.filter(i=>!ids.includes(i)),how);say(ids.length>1?ids.length+' titles found.':how==='words'?'I think it’s this one.':'Found it.')}
function none(maybe,W){stream&&$('camv').pause();mode('none');found=maybe;say(maybe.length?'Is it one of these?':'No match in the catalogue.');$('camout').innerHTML=(maybe.length?`<div class="hits">${maybe.map(i=>tile(i)).join('')}</div>`:'')+ask(maybe.length?'None of these? Search by title':'Search by title',guess(W))+next();$('camout').scrollTop=0}
const ask=(l,v='')=>`<form class="find" data-f="camq"><label>${l}<input id="camq" autocomplete="off" enterkeyhint="search" value="${esc(v)}" placeholder="Film or show title"></label><button>Search</button></form>`;
const next=()=>`<button class="wide" data-a="camagain">${stream?'Scan another':'Try another photo'}</button>`;
function show(ids,others=[],how){$('camout').innerHTML=ids.length?`<div class="hits">${ids.map(i=>tile(i,true)).join('')}</div>${how==='words'?'<p class="m">Going by the words on it, so check it’s right.</p>':''}${next()}<details><summary>Not right?</summary>${others.length?`<div class="hits">${others.map(i=>tile(i)).join('')}</div>`:''}${ask('Search by title')}</details>`:'';$('camout').scrollTop=0}
$('camfile').addEventListener('change',onfile);$('camshot').addEventListener('change',onfile);
async function onfile(e){const f=e.target.files[0];e.target.value='';if(!f)return;const im=new Image();im.src=URL.createObjectURL(f);try{await im.decode()}catch{URL.revokeObjectURL(im.src);return toast('That picture couldn’t be opened. Try a JPEG or a screenshot.')}
 if(!d.open){d.showModal();send({}).catch(()=>{})}stop();d.dataset.photo=1;$('campic').src=im.src;$('campic').hidden=false;await still(im,im.naturalWidth,im.naturalHeight);setTimeout(()=>URL.revokeObjectURL(im.src),1e3)}
d.addEventListener('close',()=>{stop();busy=false;$('campic').hidden=true});
document.addEventListener('visibilitychange',()=>{if(!d.open)return;if(document.hidden){if(stream)stop(),d.dataset.paused=1}else if(d.dataset.paused){delete d.dataset.paused;if(d.dataset.mode==='live')start()}});
return{
 open(){if(!d.open)d.showModal();$('campic').hidden=true;start()},
 again(){if(d.dataset.photo)return $('camfile').click();if(stream?.getVideoTracks()[0]?.readyState==='live'){mode('live');show([]);job++;last=null;since=Date.now();$('camv').play().catch(()=>{});say('Fit a poster inside the frame.');tick(job)}else if(d.dataset.photo)$('camfile').click();else start()},
 shutter(){const v=$('camv');if(!v.videoWidth||busy)return;const c=document.createElement('canvas'),crop=framed();c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);v.pause();still(c,c.width,c.height,crop)},
 async light(){const t=stream?.getVideoTracks()[0],b=$('camlight'),on=b.getAttribute('aria-pressed')!=='true';try{await t.applyConstraints({advanced:[{torch:on}]});b.setAttribute('aria-pressed',on)}catch{b.hidden=true}},
 refresh(){const o=$('camout');for(const a of o.querySelectorAll('[data-hit]')){const n=document.createElement('div');n.innerHTML=tile(a.dataset.hit,a.classList.contains('big'));a.replaceWith(n.firstElementChild)}},
 pick(ids){done(ids)},busy:t=>say(t),test:{byWords,guess,read}}};
