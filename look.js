// Recognises a poster from its artwork. Finds corners, describes each with 256 brightness comparisons,
// then checks that the matching corners sit in the same arrangement. Runs in the page's worker and in scripts/looks.mjs.
globalThis.LOOK=(()=>{
const N=90,REC=34,SIZE=1+N*REC,H=320;
// fixed comparison pattern: changing it makes data/looks unusable until rebuilt
let seed=20270101;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296,gauss=()=>Math.max(-13,Math.min(13,(rnd()+rnd()+rnd()+rnd()-2)*12));
const PAT=new Float32Array(1024);for(let i=0;i<1024;i++)PAT[i]=gauss();
const TURNS=30,ROT=[];for(let a=0;a<TURNS;a++){const c=Math.cos(a*2*Math.PI/TURNS),s=Math.sin(a*2*Math.PI/TURNS),r=new Int8Array(1024);for(let i=0;i<1024;i+=2){r[i]=Math.round(PAT[i]*c-PAT[i+1]*s);r[i+1]=Math.round(PAT[i]*s+PAT[i+1]*c)}ROT.push(r)}
const RING=[[0,-3],[1,-3],[2,-2],[3,-1],[3,0],[3,1],[2,2],[1,3],[0,3],[-1,3],[-2,2],[-3,1],[-3,0],[-3,-1],[-2,-2],[-1,-3]];
function resize(g,w,h,W,H2){const o=new Uint8Array(W*H2),fx=w/W,fy=h/H2;for(let y=0;y<H2;y++){const sy=Math.max(0,Math.min(h-1.001,(y+.5)*fy-.5)),y0=sy|0,b=sy-y0;for(let x=0;x<W;x++){const sx=Math.max(0,Math.min(w-1.001,(x+.5)*fx-.5)),x0=sx|0,a=sx-x0,i=y0*w+x0;o[y*W+x]=(g[i]*(1-a)+g[i+1]*a)*(1-b)+(g[i+w]*(1-a)+g[i+w+1]*a)*b}}return o}
function shrink(g,w,h,W,H2){while(w>=2*W&&h>=2*H2){const a=w>>1,b=h>>1,o=new Uint8Array(a*b);for(let y=0;y<b;y++)for(let x=0;x<a;x++){const i=2*y*w+2*x;o[y*a+x]=(g[i]+g[i+1]+g[i+w]+g[i+w+1]+2)>>2}g=o;w=a;h=b}return resize(g,w,h,W,H2)}
function blur(g,w,h){const t=new Uint16Array(w*h),o=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=2;x<w-2;x++){const i=y*w+x;t[i]=g[i-2]+4*g[i-1]+6*g[i]+4*g[i+1]+g[i+2]}for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const i=y*w+x;o[i]=(t[i-2*w]+4*t[i-w]+6*t[i]+4*t[i+w]+t[i+2*w])>>8}return o}
function corners(g,w,h,want){const E=18,off=RING.map(([x,y])=>y*w+x),sc=new Float32Array(w*h),out=[];
 for(const T of[20,8]){out.length=0;sc.fill(0);
  for(let y=E;y<h-E;y++)for(let x=E;x<w-E;x++){const i=y*w+x,p=g[i],hi=p+T,lo=p-T;let a=0,b=0;for(let k=0;k<16;k+=4){const v=g[i+off[k]];if(v>hi)a++;else if(v<lo)b++}if(a<2&&b<2)continue;
   let run=0,best=0,sgn=0;for(let k=0;k<25;k++){const v=g[i+off[k&15]],s=v>hi?1:v<lo?-1:0;if(s&&s===sgn)run++;else{sgn=s;run=s?1:0}if(run>best)best=run}if(best<9)continue;
   let xx=0,yy=0,xy=0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const j=i+dy*w+dx,gx=g[j+1]-g[j-1],gy=g[j+w]-g[j-w];xx+=gx*gx;yy+=gy*gy;xy+=gx*gy}const tr=xx+yy;sc[i]=xx*yy-xy*xy-.04*tr*tr}
  for(let y=E;y<h-E;y++)for(let x=E;x<w-E;x++){const i=y*w+x,s=sc[i];if(s>0&&s>=sc[i-1]&&s>sc[i+1]&&s>=sc[i-w]&&s>sc[i+w]&&s>=sc[i-w-1]&&s>sc[i+w+1]&&s>=sc[i-w+1]&&s>sc[i+w-1])out.push([x,y,s])}
  if(out.length>=want)break}
 // spread them over the picture, so one busy corner can't take them all
 const C=6,R=8,cell=Array.from({length:C*R},()=>[]);for(const c of out)cell[(c[1]*R/h|0)*C+(c[0]*C/w|0)].push(c);for(const c of cell)c.sort((a,b)=>b[2]-a[2]);
 const pick=[];for(let k=0;pick.length<want;k++){const row=cell.map(c=>c[k]).filter(Boolean).sort((a,b)=>b[2]-a[2]);if(!row.length)break;pick.push(...row.slice(0,want-pick.length))}return pick}
// gray picture -> {n, xy in 0..1, d: 8 words each}
function describe(g,w,h,{max=N,height=H,levels=4}={}){const W0=Math.max(60,Math.round(w*height/h));let G=shrink(g,w,h,W0,height),q=[],tot=0;for(let l=0;l<levels;l++)tot+=1/1.44**l;const xy=[],D=[];
 for(let l=0;l<levels;l++){const s=1.2**l,W=Math.round(W0/s),Hh=Math.round(height/s);if(W<50||Hh<50)break;const L=l?resize(G,W0,height,W,Hh):G,B=blur(L,W,Hh);
  for(const[x,y]of corners(L,W,Hh,Math.ceil(max/1.44**l/tot))){let mx=0,my=0;for(let dy=-13;dy<=13;dy+=1){const r=Math.sqrt(169-dy*dy)|0;for(let dx=-r;dx<=r;dx++){const v=B[(y+dy)*W+x+dx];mx+=dx*v;my+=dy*v}}
   const a=((Math.round(Math.atan2(my,mx)/(2*Math.PI)*TURNS)%TURNS)+TURNS)%TURNS,P=ROT[a],c=y*W+x;for(let k=0;k<8;k++){let v=0;for(let b=0;b<32;b++){const j=(k*32+b)*4;const A=Math.max(-17,Math.min(17,P[j])),Bb=Math.max(-17,Math.min(17,P[j+1])),Cc=Math.max(-17,Math.min(17,P[j+2])),Dd=Math.max(-17,Math.min(17,P[j+3]));if(B[c+Bb*W+A]<B[c+Dd*W+Cc])v|=1<<b}D.push(v>>>0)}xy.push(x/W,y/Hh)}}
 const n=Math.min(max,xy.length/2);return{n,xy:Float32Array.from(xy.slice(0,2*n)),d:Uint32Array.from(D.slice(0,8*n))}}
function pack(f){const o=new Uint8Array(SIZE),v=new DataView(o.buffer);o[0]=Math.min(N,f.n);for(let i=0;i<o[0];i++){const p=1+i*REC;o[p]=Math.round(f.xy[2*i]*255);o[p+1]=Math.round(f.xy[2*i+1]*255);for(let k=0;k<8;k++)v.setUint32(p+2+4*k,f.d[8*i+k],true)}return o}
// joins packed records into one searchable index; ids[i] names record i
function index(parts,ids){let n=0;for(const p of parts)for(let o=0;o<p.length;o+=SIZE)n+=p[o];const d=new Uint32Array(n*8),xy=new Uint8Array(n*2),own=new Uint16Array(n),first=[];let j=0,t=0;
 for(const p of parts){const v=new DataView(p.buffer,p.byteOffset,p.byteLength);for(let o=0;o+SIZE<=p.length;o+=SIZE,t++){first.push(j);for(let i=0;i<p[o];i++,j++){const q=o+1+i*REC;xy[2*j]=p[q];xy[2*j+1]=p[q+1];own[j]=t;for(let k=0;k<8;k++)d[8*j+k]=v.getUint32(q+2+4*k,true)}}}first.push(j);return{n,d,xy,own,first,ids}}
const bits=v=>{v-=v>>>1&0x55555555;v=(v&0x33333333)+(v>>>2&0x33333333);return Math.imul(v+(v>>>4)&0x0f0f0f0f,0x01010101)>>>24};
const dist=(a,i,b,j)=>{let s=0;for(let k=0;k<8;k++)s+=bits(a[i+k]^b[j+k]);return s};
function fit(a){// affine from three pairs [x,y,u,v]
 const[[x1,y1,u1,v1],[x2,y2,u2,v2],[x3,y3,u3,v3]]=a,D=x1*(y2-y3)+x2*(y3-y1)+x3*(y1-y2);if(Math.abs(D)<.004)return null;const f=(p,q,r)=>[(p*(y2-y3)+q*(y3-y1)+r*(y1-y2))/D,(p*(x3-x2)+q*(x1-x3)+r*(x2-x1))/D,(p*(x2*y3-x3*y2)+q*(x3*y1-x1*y3)+r*(x1*y2-x2*y1))/D],m=[...f(u1,u2,u3),...f(v1,v2,v3)],det=m[0]*m[4]-m[1]*m[3];
 const sx=Math.hypot(m[0],m[3]),sy=Math.hypot(m[1],m[4]);return det>.06&&det<12&&sx/sy<3.2&&sy/sx<3.2&&det/(sx*sy)>.55?m:null}
function verify(q,ix,t){const P=[];for(let i=0;i<q.n;i++){let b=999,c=999,at=-1;for(let j=ix.first[t];j<ix.first[t+1];j++){const d=dist(q.d,8*i,ix.d,8*j);if(d<b){c=b;b=d;at=j}else if(d<c)c=d}if(b<=72&&b<.86*c)P.push([ix.xy[2*at]/255,ix.xy[2*at+1]/255,q.xy[2*i],q.xy[2*i+1],at,b])}
 if(P.length<5)return 0;P.sort((a,b)=>a[5]-b[5]);let best=0,r=7;const R=n=>(r=r*48271%2147483647)%n;
 for(let k=0;k<400;k++){const top=Math.min(P.length,6+(k>>2)),a=R(top),b=R(top),c=R(top);if(a===b||b===c||a===c)continue;const m=fit([P[a],P[b],P[c]]);if(!m)continue;const hit=new Set();for(const p of P){const u=m[0]*p[0]+m[1]*p[1]+m[2]-p[2],v=m[3]*p[0]+m[4]*p[1]+m[5]-p[3];if(u*u+v*v<.0009)hit.add(p[4])}if(hit.size>best)best=hit.size}return best}
// best titles for a described picture: [{id,hits}], where hits is how many corners agree on one placement
function match(q,ix,keep=14){const votes=new Float32Array(ix.first.length-1),D=ix.d,own=ix.own,who=new Uint32Array(4096),far=new Uint8Array(4096);
 for(let i=0;i<q.n;i++){const o=8*i,a=q.d[o],b=q.d[o+1],c=q.d[o+2],e=q.d[o+3],f=q.d[o+4],g=q.d[o+5],h=q.d[o+6],k=q.d[o+7];let lim=68,m=0;
  for(let j=0,p=0;j<ix.n;j++,p+=8){let s=bits(a^D[p])+bits(b^D[p+1]);if(s>24)continue;s+=bits(c^D[p+2])+bits(e^D[p+3]);if(s>42)continue;s+=bits(f^D[p+4])+bits(g^D[p+5])+bits(h^D[p+6])+bits(k^D[p+7]);if(s<=lim&&m<4096){who[m]=j;far[m++]=s;if(s+7<lim)lim=s+7}}
  // only the closest lookalikes vote, and a corner that looks like many posters counts for less
  let n=0;for(let x=0;x<m;x++)if(far[x]<=lim)n++;for(let x=0;x<m;x++)if(far[x]<=lim)votes[own[who[x]]]+=(74-far[x])/Math.sqrt(n)/20}
 const top=[...votes.keys()].filter(i=>votes[i]>0).sort((x,y)=>votes[y]-votes[x]).slice(0,keep);return top.map(t=>({id:ix.ids[t],hits:verify(q,ix,t)})).sort((x,y)=>y.hits-x.hits)}
const gray=(px,n,ch=4)=>{const g=new Uint8Array(n);for(let i=0,p=0;i<n;i++,p+=ch)g[i]=(px[p]*77+px[p+1]*150+px[p+2]*29)>>8;return g};
return{N,SIZE,describe,pack,index,match,gray,shrink}})();
