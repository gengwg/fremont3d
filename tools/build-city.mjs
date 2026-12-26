// data/ -> compact local-metre site/city.json (x east, z south, integers in decimetres)
import fs from 'node:fs';
import zlib from 'node:zlib';
const LAT0=37.5485, LON0=-121.972, KX=111320*Math.cos(LAT0*Math.PI/180), KZ=110996;
const BOX=[-8200,-5600,9000,8600]; // metres: west, north, east, south
const file=f=>new URL('../'+f,import.meta.url), gz=f=>zlib.gunzipSync(fs.readFileSync(file(f))).toString();
const osm=JSON.parse(gz('data/osm.json.gz')), terrain=JSON.parse(fs.readFileSync(file('data/terrain.json')));
const P=(lon,lat)=>[Math.round((lon-LON0)*KX*10),Math.round(-(lat-LAT0)*KZ*10)], px=g=>P(g.lon,g.lat);
const inside=(p,m=0)=>p[0]>(BOX[0]-m)*10&&p[0]<(BOX[2]+m)*10&&p[1]>(BOX[1]-m)*10&&p[1]<(BOX[3]+m)*10;
const area=p=>{let s=0;for(let i=0,j=p.length-1;i<p.length;j=i++)s+=p[j][0]*p[i][1]-p[i][0]*p[j][1];return s/200};
const pip=(x,y,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c};
const hash=n=>{n=Math.imul(n^(n>>>15),2246822519);n=Math.imul(n^(n>>>13),3266489917);return((n^(n>>>16))>>>0)/4294967296};
const box=p=>{const X=p.map(q=>q[0]),Y=p.map(q=>q[1]);return[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)]};
const within=z=>{const b=box(z);return(x,y)=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]&&pip(x,y,z)};
const slim=(p,tol,closed)=>{const r=p.slice();for(let again=true;again&&r.length>(closed?4:2);){again=false;for(let i=closed?0:1;i<r.length-(closed?0:1);i++){const a=r[(i+r.length-1)%r.length],b=r[i],c=r[(i+1)%r.length],l=Math.hypot(c[0]-a[0],c[1]-a[1])||1;if(Math.abs((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/l<tol){r.splice(i,1);again=true;break}}}return r};

const zones=[],roads=[],rails=[],water=[],isles=[],streams=[],signals=[],places=[];
const kind=t=>/^(park|garden|nature_reserve|golf_course|dog_park)$/.test(t.leisure)?'park':/^(pitch|track)$/.test(t.leisure)?'pitch':t.natural==='wood'||t.landuse==='forest'?'wood':/orchard|vineyard|plant_nursery/.test(t.landuse)?'orchard':t.landuse==='farmland'?'farm':t.natural==='wetland'?'marsh':/^(grass|meadow|recreation_ground|cemetery|village_green)$/.test(t.landuse)||/scrub|grassland|heath/.test(t.natural)?'grass':t.amenity==='parking'?'parking':t.landuse==='residential'?'res':t.landuse==='industrial'?'ind':/commercial|retail/.test(t.landuse)?'com':t.landuse==='construction'?'cons':/^(school|university|college)$/.test(t.amenity)?'school':/townhall|police|hospital|library|place_of_worship/.test(t.amenity)?'civic':null;
for(const e of osm.elements){
  const t=e.tags;
  if(e.type==='node'){const p=px(e);if(!inside(p))continue;if(t.highway==='traffic_signals')signals.push(...p);else if(t.name&&/^(suburb|neighbourhood|quarter|town|village|city)$/.test(t.place))places.push([t.name,...p]);continue}
  if(e.type==='relation'){const k=t.natural==='water'?'water':kind(t);for(const m of e.members||[]){const g=m.geometry.map(px);if(g.length<4||g[0][0]!==g.at(-1)[0]||g[0][1]!==g.at(-1)[1]||!g.some(q=>inside(q)))continue;const r=slim(g.slice(0,-1),12,1);if(k==='water')(m.role==='inner'?isles:water).push(r);else if(k&&m.role!=='inner')zones.push({k,n:t.name||'',p:r})}continue}
  if(!e.geometry)continue;const pts=e.geometry.map(px),closed=e.nodes[0]===e.nodes.at(-1);if(!pts.some(p=>inside(p)))continue;
  if(t.highway&&!(closed&&t.area)){if(/construction|proposed|raceway|bus_stop|platform|corridor/.test(t.highway))continue;roads.push({c:/living_street|residential/.test(t.highway)?'residential':t.highway==='cycleway'?'footway':t.highway,n:t.name||'',o:t.oneway==='yes'?1:0,b:t.bridge&&t.bridge!=='no'?1:t.tunnel&&t.tunnel!=='no'?-1:0,l:+t.lanes||0,ids:e.nodes,p:pts});continue}
  if(/^(rail|subway|narrow_gauge)$/.test(t.railway)){rails.push({n:t.name||'',t:t.railway==='subway'?1:0,b:t.bridge?1:t.tunnel?-1:0,s:t.service?1:0,ids:e.nodes,p:pts});continue}
  if(/^(river|canal|stream)$/.test(t.waterway)&&!t.tunnel){streams.push({n:t.name||'',c:t.waterway,p:pts});continue}
  if(!closed||pts.length<4)continue;const ring=slim(pts.slice(0,-1),12,1);if(t.natural==='water'){water.push(ring);continue}const k=kind(t);if(k)zones.push({k,n:t.name||'',p:ring});
}
const rail=rails.filter(r=>!r.s),len=p=>{let l=0;for(let i=1;i<p.length;i++)l+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return l/10};
{const n=new Map();for(const r of roads)for(const id of r.ids)n.set(id,(n.get(id)||0)+1);for(let i=roads.length-1;i>=0;i--){const r=roads[i];if(!r.n&&!r.b&&len(r.p)<(/footway|path/.test(r.c)?24:r.c==='service'?18:0)){roads.splice(i,1);continue}
  for(let k=r.p.length-2;k>0;k--){if(n.get(r.ids[k])>1)continue;const a=r.p[k-1],b=r.p[k],c=r.p[k+1],l=Math.hypot(c[0]-a[0],c[1]-a[1])||1;if(Math.abs((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/l<3){r.p.splice(k,1);r.ids.splice(k,1)}}}}

// ---------- buildings. kinds: 0 house, 1 apartments, 2 mid-rise, 3 shops, 4 warehouse or factory, 5 school, office or civic, 6 garage or carport
const zs=k=>zones.filter(z=>k.includes(z.k)).map(z=>within(z.p)),ind=zs(['ind']),com=zs(['com']),civ=zs(['school','civic']);
const all=[];gz('data/buildings.tsv.gz').split('\n').forEach((line,id)=>{const[h,fl,cls,sub,name,co]=line.split('\t');let p=co.split(' ').map(c=>P(...c.split(',').map(Number)));p=p.filter((q,i)=>{const n=p[(i+1)%p.length];return q[0]!==n[0]||q[1]!==n[1]});if(p.length<3)return;const b=box(p),cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2;if(!inside([cx,cy]))return;p=slim(p,7,1);if(area(p)<0)p.reverse();const a=area(p);if(a<30)return;all.push({id,p,a,cx,cy,h:+h||0,fl:+fl||0,cls,sub,name})});
const G=new Map(),C=400;for(const b of all){const q=box(b.p);for(let i=Math.floor(q[0]/C);i<=Math.floor(q[2]/C);i++)for(let j=Math.floor(q[1]/C);j<=Math.floor(q[3]/C);j++){const k=i+','+j;G.has(k)?G.get(k).push(b):G.set(k,[b])}}
const clear=line=>{for(let i=0;i<line.length-1;i++){const[a,b]=line[i],[c,d]=line[i+1],n=Math.ceil(Math.hypot(c-a,d-b)/30)||1;for(let k=0;k<=n;k++){const x=a+(c-a)*k/n,y=b+(d-b)*k/n;for(const q of G.get(Math.floor(x/C)+','+Math.floor(y/C))||[])if(!q.gone&&pip(x,y,q.p))q.gone=1}}};
for(const r of roads)if(!/footway|path|service|pedestrian|track/.test(r.c)&&r.b>=0)clear(r.p);for(const r of rail)if(r.b>=0)clear(r.p);
const blds=[],stat={};
for(const b of all){if(b.gone)continue;
  const {a,cx,cy,cls,sub}=b,r=hash(b.id+1),I=ind.some(z=>z(cx,cy)),K=com.some(z=>z(cx,cy)),V=civ.some(z=>z(cx,cy)),h=b.h||(a<420?4.4:a<1500?6:8);let k,f;
  if(/carport|garage|roof|shed/.test(cls)){k=6;f=1}
  else if(/apartments|dormitory/.test(cls)||b.fl>2&&/residential/.test(sub)){k=b.fl>4||h>16?2:1;f=b.fl||Math.max(2,Math.round(h/3.1))}
  else if(/hotel|hospital|office/.test(cls)||h>15&&a>300&&!I){k=5;f=b.fl||Math.max(2,Math.round(h/3.9))}
  else if(/school|university|church|library|education|civic|religious|medical/.test(cls+sub)||V&&a>150){k=5;f=b.fl||Math.max(1,Math.round(h/4.4))}
  else if(/industrial|warehouse|factory/.test(cls+sub)||I&&a>300||a>5200){k=4;f=Math.max(1,Math.round(h/4))}
  else if(/retail|commercial|supermarket|restaurant/.test(cls+sub)||K&&a>120){k=3;f=b.fl||Math.max(1,Math.round(h/4.6))}
  else if(a>620){k=h>5.4||a<1400?1:3;f=Math.max(1,Math.min(4,Math.round(h/3.1)))}
  else{k=a<34?6:0;f=b.fl||(h>=5.3?2:1)}
  stat[k]=(stat[k]||0)+1;const q=[k,Math.min(f,14),Math.floor(r*1000)];let x=0,y=0;for(const[u,v]of b.p){q.push(u-x,v-y);x=u;y=v}blds.push(q)}
blds.sort((a,b)=>a[3]-b[3]||a[4]-b[4]);
// ---------- grade separation. A bridge that really passes over something is lifted; its height then runs down every connected way as a ramp
const DRIVE=/^(motorway|trunk|primary|secondary|tertiary|residential|unclassified)/,items=[...roads.map(r=>({r,road:1})),...rail.map(r=>({r,road:0}))],cg=new Map(),CG=1000;
items.forEach((it,n)=>{const{r}=it;it.solid=!it.road||DRIVE.test(r.c);if(!it.solid&&r.b<=0)return;for(let i=0;i<r.p.length-1;i++){const[a,b]=r.p[i],[c,d]=r.p[i+1];for(let x=Math.floor(Math.min(a,c)/CG);x<=Math.floor(Math.max(a,c)/CG);x++)for(let y=Math.floor(Math.min(b,d)/CG);y<=Math.floor(Math.max(b,d)/CG);y++){const k=x+','+y;cg.has(k)?cg.get(k).push([n,a,b,c,d]):cg.set(k,[[n,a,b,c,d]])}}});
for(const l of cg.values())for(const A of l){const up=items[A[0]];if(up.r.b<=0||up.lift)continue;for(const B of l){const lo=items[B[0]];if(lo===up||lo.r.b!==0||!lo.solid)continue;const D=(A[3]-A[1])*(B[4]-B[2])-(A[4]-A[2])*(B[3]-B[1]);if(!D)continue;const t=((B[1]-A[1])*(B[4]-B[2])-(B[2]-A[2])*(B[3]-B[1]))/D,u=((B[1]-A[1])*(A[4]-A[2])-(B[2]-A[2])*(A[3]-A[1]))/D;if(t>.001&&t<.999&&u>.001&&u<.999){up.lift=1;break}}}
const TOP=64,lifted=items.filter(i=>i.lift),drop=it=>it.road?(/footway|path/.test(it.r.c)?.12:/motorway/.test(it.r.c)?.045:.055):.018; // decimetres; metres per metre
const at=new Map();for(const it of items)it.r.ids.forEach((id,i)=>{const q=(it.road?'r':'t')+id;at.has(q)?at.get(q).push([it,i]):at.set(q,[[it,i]])});
const height=new Map(),heap=[];for(const it of lifted)for(const id of it.r.ids){const q=(it.road?'r':'t')+id;height.set(q,TOP);heap.push([TOP,q])}
while(heap.length){heap.sort((a,b)=>a[0]-b[0]);const[h,q]=heap.pop();if(height.get(q)>h)continue;for(const[it,i]of at.get(q)){if(it.r.b<0||it.road&&/service|track/.test(it.r.c)&&h<8)continue;for(const j of[i-1,i+1]){if(j<0||j>=it.r.p.length)continue;const n=h-drop(it)*Math.hypot(it.r.p[i][0]-it.r.p[j][0],it.r.p[i][1]-it.r.p[j][1]),k=(it.road?'r':'t')+it.r.ids[j];if(n>1&&n>(height.get(k)||0)){height.set(k,n);heap.push([n,k])}}}}
let raised=0;for(const it of items){const{r}=it,pre=it.road?'r':'t',H=r.ids.map(id=>height.get(pre+id)||0);if(!H.some(h=>h))continue;raised++;const p=[],hs=[],ids=[],m=drop(it);r.p.forEach((q,i)=>{p.push(q);hs.push(Math.round(H[i]));ids.push(r.ids[i]);const n=r.p[i+1];if(!n||!H[i]&&!H[i+1])return;const L=Math.hypot(n[0]-q[0],n[1]-q[1]),k=Math.ceil(L/150);for(let c=1;c<k;c++){const d=L*c/k;p.push([Math.round(q[0]+(n[0]-q[0])*c/k),Math.round(q[1]+(n[1]-q[1])*c/k)]);hs.push(Math.max(0,Math.round(it.lift?TOP:Math.max(H[i]-m*d,H[i+1]-m*(L-d)))));ids.push(null)}});r.p=p;r.ids=ids;r.h=hs;if(it.lift)r.up=1}
// node ids shared by drivable ways become junctions
const use=new Map();for(const r of roads)if(!/footway|path|track/.test(r.c))r.ids.forEach((id,i)=>id&&use.set(id,(use.get(id)||0)+(i&&i<r.ids.length-1?2:1)));
const idx=new Map();let ni=0;for(const r of roads){r.j=[];r.ids.forEach((id,i)=>{if(!id)return;const end=!i||i===r.ids.length-1;if((use.get(id)||0)>=3||end){if(!idx.has(id))idx.set(id,ni++);r.j.push(i,idx.get(id),use.get(id)||0)}});delete r.ids;r.p=r.p.flat()}
for(const r of [...rail,...streams,...zones]){r.p=r.p.flat();delete r.ids}
const out={origin:[LAT0,LON0],terrain,signals,roads,rails:rail,streams,water:water.map(w=>w.flat()),isles:isles.map(w=>w.flat()),zones,blds,places};
const s=JSON.stringify(out);fs.writeFileSync(file('site/city.json'),s);
const zc={};for(const z of zones)zc[z.k]=(zc[z.k]||0)+1;
console.log({lifted:lifted.length,liftedRoads:lifted.filter(i=>i.road).length,raised,roads:roads.length,rails:rail.length,signals:signals.length/2,water:water.length,streams:streams.length,read:all.length,cleared:all.length-all.filter(b=>!b.gone).length,blds:blds.length,verts:blds.reduce((s,b)=>s+(b.length-3)/2,0),kinds:stat,zones:zc,places:places.length,MB:+(s.length/1e6).toFixed(1),gzKB:zlib.gzipSync(s).length>>10});
