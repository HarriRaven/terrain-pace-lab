// Browser-local same-course GPS matching. No model, terrain or network access.
const DEG = Math.PI / 180;
const METRES = 6371000 * DEG;
const CELL = 50;
const RADIUS = 20;
const MAX_CHECKPOINTS = 3500;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const lerp = (a, b, f) => a + (b - a) * f;
const longitudeOffset = (a, b) => ((a - b + 540) % 360) - 180;

function valid(r) {
  return Number.isFinite(r.latitude) && Math.abs(r.latitude) < 89 &&
    Number.isFinite(r.longitude) && Math.abs(r.longitude) <= 180 &&
    (r.latitude !== 0 || r.longitude !== 0) && Number.isFinite(r.timestamp?.getTime?.());
}

function interpolate(a, b, f) {
  return {
    x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f),
    lat: lerp(a.lat, b.lat, f), lon: lerp(a.lon, b.lon, f),
    m: lerp(a.m, b.m, f), s: lerp(a.s, b.s, f),
  };
}

function track(records, origin) {
  const usable = records.filter(valid).sort((a, b) => a.timestamp - b.timestamp);
  if (usable.length < 6) throw new Error('Not enough GPS points with timestamps. Use an outdoor activity FIT file.');
  const xScale = METRES * Math.cos(origin.latitude * DEG);
  const t0 = usable[0].timestamp.getTime();
  const distance0 = usable[0].rawDistanceM;
  let useFitDistance = Number.isFinite(distance0);
  const points = [];
  let previousFit = distance0;
  let gpsM = 0;
  let breaks = 0;
  for (const r of usable) {
    const lon = origin.longitude + longitudeOffset(r.longitude, origin.longitude);
    const p = {lat:r.latitude, lon, x:(lon-origin.longitude)*xScale, y:(r.latitude-origin.latitude)*METRES,
      s:(r.timestamp.getTime()-t0)/1000, fit:r.rawDistanceM-distance0};
    const prev = points.at(-1);
    if (prev && p.s <= prev.s) continue;
    const step = prev ? Math.hypot(p.x-prev.x, p.y-prev.y) : 0;
    const dt = prev ? p.s-prev.s : 0;
    p.broken = !!prev && (step > Math.max(28, dt * 13) || (dt > 25 && step > 15) || step > 130);
    if (p.broken) breaks++;
    // A split in the recording is not a traversable edge on the map.
    gpsM += p.broken ? Math.min(step, 100) : step;
    p.gpsM = gpsM;
    if (!Number.isFinite(r.rawDistanceM) || r.rawDistanceM < previousFit - 0.5 ||
        (prev && p.fit-prev.fit > Math.max(200,dt*15))) useFitDistance = false;
    previousFit = r.rawDistanceM;
    points.push(p);
  }
  const recordedDistanceM = points.at(-1)?.fit;
  if (!(recordedDistanceM > 0.6*gpsM && recordedDistanceM < 1.5*gpsM)) useFitDistance = false;
  let last = 0;
  for (const p of points) { p.m = Math.max(last, useFitDistance ? p.fit : p.gpsM); last = p.m; }
  if (points.length < 6 || last < 200) throw new Error('Comparison needs a GPS track at least 200 m long in each file.');
  const prefix = [0];
  for (let i=1; i<points.length; i++) prefix[i] = prefix[i-1]+Number(points[i].broken);
  return {points, prefix, length:last, elapsed:points.at(-1).s, useFitDistance, breaks};
}

function upperIndex(points, m) {
  let lo=0, hi=points.length-1;
  while (lo<hi) { const mid=(lo+hi)>>1; if (points[mid].m<m) lo=mid+1; else hi=mid; }
  return lo;
}

function sample(route, m) {
  const points=route.points, k=upperIndex(points,m), a=points[Math.max(0,k-1)], b=points[k];
  const f=b.m>a.m ? clamp((m-a.m)/(b.m-a.m),0,1) : 0;
  const first=points[upperIndex(points,Math.max(0,m-12))];
  const last=points[upperIndex(points,Math.min(route.length,m+12))];
  const dx=last.x-first.x, dy=last.y-first.y, mag=Math.hypot(dx,dy);
  return {...interpolate(a,b,f),m,k,valid:!b.broken||f>=0.999||f<=0.001,ux:mag>=4?dx/mag:0,uy:mag>=4?dy/mag:0};
}

function indexTrack(route) {
  const buckets=new Map();
  for(let j=1;j<route.points.length;j++){
    const a=route.points[j-1], b=route.points[j];
    const vx=b.x-a.x,vy=b.y-a.y,l2=vx*vx+vy*vy;
    if(b.broken||l2<0.1||b.m-a.m<0.05) continue;
    const mid=sample(route,(a.m+b.m)/2);
    const entry={a,b,vx,vy,l2,k:j,ux:mid.ux,uy:mid.uy};
    for(let ix=Math.floor((Math.min(a.x,b.x)-RADIUS)/CELL);ix<=Math.floor((Math.max(a.x,b.x)+RADIUS)/CELL);ix++){
      for(let iy=Math.floor((Math.min(a.y,b.y)-RADIUS)/CELL);iy<=Math.floor((Math.max(a.y,b.y)+RADIUS)/CELL);iy++){
        const key=ix+','+iy, bucket=buckets.get(key);
        if(bucket)bucket.push(entry);else buckets.set(key,[entry]);
      }
    }
  }
  return buckets;
}

function candidates(anchor, a, b, grid) {
  if(!anchor.valid)return [];
  const bucket=grid.get(Math.floor(anchor.x/CELL)+','+Math.floor(anchor.y/CELL))||[];
  const found=[];
  const end=anchor.m===0?b.points[0]:anchor.m===a.length?b.points.at(-1):null;
  if(end){
    const offset=Math.hypot(anchor.x-end.x,anchor.y-end.y);
    if(offset<=8)found.push({...end,offset,cost:-0.08+offset/160});
  }
  for(const e of bucket){
    const f=clamp(((anchor.x-e.a.x)*e.vx+(anchor.y-e.a.y)*e.vy)/e.l2,0,1);
    const pos=interpolate(e.a,e.b,f);
    const offset=Math.hypot(anchor.x-pos.x,anchor.y-pos.y);
    if(offset>RADIUS)continue;
    const cosine=anchor.ux*e.ux+anchor.uy*e.uy;
    if((anchor.ux||anchor.uy)&&(e.ux||e.uy)&&cosine<0.45)continue;
    const relative=Math.abs(anchor.m/a.length-pos.m/b.length);
    found.push({...pos,k:e.k,offset,cost:offset/64+0.10*(1-Math.max(0,cosine))+relative*0.09});
  }
  found.sort((x,y)=>x.cost-y.cost||x.m-y.m);
  const unique=[];
  for(const p of found){
    if(unique.every(q=>Math.abs(p.m-q.m)>12))unique.push(p);
    if(unique.length===20)break;
  }
  return unique;
}

const lower = (arr,n) => {
  let a=0,b=arr.length;
  while(a<b){const mid=(a+b)>>1;if(arr[mid]<n)a=mid+1;else b=mid;}
  return a;
};

function chooseOrdered(groups) {
  const ms=[...new Set(groups.flatMap(g=>g.map(p=>p.m)))].sort((a,b)=>a-b);
  const tree=new Array(ms.length+1).fill(null);
  const put=(k,c)=>{for(;k<tree.length;k+=k&-k)if(!tree[k]||c.score>tree[k].score)tree[k]=c;};
  const get=k=>{let v=null;for(;k>0;k-=k&-k)if(tree[k]&&(!v||tree[k].score>v.score))v=tree[k];return v;};
  let best=null;
  groups.forEach((group,i)=>{
    for(const c of group){
      const ranked=get(lower(ms,c.m-3));
      // Strongly prefer continuous distance progress, but allow a rejoin after a gap.
      let prior=ranked, score=ranked ? ranked.score-0.55 : 0;
      if(i>0)for(const p of groups[i-1]){
        const ratio=(c.m-p.m)/(c.anchor.m-p.anchor.m);
        if(ratio<0.45||ratio>1.85)continue;
        const value=p.score+0.23-0.26*Math.abs(Math.log(ratio));
        if(value>score){score=value;prior=p;}
      }
      c.score=score+1-c.cost;c.prior=prior;
      if(!best||c.score>best.score)best=c;
    }
    for(const c of group)put(lower(ms,c.m)+1,c);
  });
  const selected=new Map();
  for(let c=best;c;c=c.prior)selected.set(c.row,c);
  return selected;
}

function hasBreak(r,m0,m1) {
  const a=upperIndex(r.points,m0), b=upperIndex(r.points,m1);
  return r.prefix[b]>r.prefix[a] || (r.points[a].broken&&m0<r.points[a].m-0.01);
}

function pathSection(route,start,end) {
  const i=upperIndex(route.points,start),j=upperIndex(route.points,end);
  const startPoint=sample(route,start),endPoint=sample(route,end);
  const asLL=p=>[p.lat,p.lon];
  const lines=[];let line=startPoint.valid?[asLL(startPoint)]:[];
  for(let k=i;k<=j;k++){
    const p=route.points[k];
    if(p.broken){if(line.length>1)lines.push(line);line=[];}
    if(p.m>start&&p.m<end)line.push(asLL(p));
  }
  if(endPoint.valid)line.push(asLL(endPoint));
  if(line.length>1)lines.push(line);
  return lines;
}

export function compareRuns(recordsA,recordsB) {
  const origin=recordsA.find(valid);
  if(!origin)throw new Error('Run A has no outdoor GPS track with timestamps.');
  const a=track(recordsA,origin), b=track(recordsB,origin);
  const step=Math.max(50,Math.ceil(a.length/MAX_CHECKPOINTS/10)*10);
  const anchors=[];
  for(let m=0;m<a.length-step/3;m+=step)anchors.push(sample(a,m));
  anchors.push(sample(a,a.length));
  const grid=indexTrack(b);
  const selected=chooseOrdered(anchors.map((anchor,row)=>candidates(anchor,a,b,grid).map(c=>({...c,anchor,row}))));
  const segments=[];
  for(let i=1;i<anchors.length;i++){
    const p=selected.get(i-1),q=selected.get(i);
    const dm=anchors[i].m-anchors[i-1].m;
    if(!p||!q||p.m>=q.m||hasBreak(a,p.anchor.m,q.anchor.m)||hasBreak(b,p.m,q.m))continue;
    const ratio=(q.m-p.m)/dm;
    if(ratio<0.55||ratio>1.55)continue;
    let plausible=true;
    for(const f of [0.25,0.5,0.75]){
      const u=sample(a,lerp(p.anchor.m,q.anchor.m,f)),v=sample(b,lerp(p.m,q.m,f));
      if(Math.hypot(u.x-v.x,u.y-v.y)>RADIUS+3){plausible=false;break;}
    }
    if(plausible)segments.push([p,q]);
  }
  const runs=[];
  for(const [p,q] of segments){const last=runs.at(-1);if(last&&last.at(-1)===p)last.push(q);else runs.push([p,q]);}
  const kept=runs.filter(g=>g.at(-1).anchor.m-g[0].anchor.m>=2*step-1);
  const matchedM=kept.reduce((s,g)=>s+g.at(-1).anchor.m-g[0].anchor.m,0);
  const matchedBM=kept.reduce((s,g)=>s+g.at(-1).m-g[0].m,0);
  const coverageA=clamp(matchedM/a.length,0,1),coverageB=clamp(matchedBM/b.length,0,1);
  const comparable=matchedM>=Math.min(300,Math.min(a.length,b.length)*0.65)&&Math.min(coverageA,coverageB)>=0.40;
  const first=kept[0]?.[0];
  // Common-start clock: removes pre-race recording/warm-up; never reset after a divergence.
  const baseline=first ? first.anchor.s-first.s : 0;
  const chartGroups=comparable?kept.map(g=>g.map(p=>({m:p.anchor.m,gap:p.anchor.s-p.s-baseline,
    a:[p.anchor.lat,p.anchor.lon],b:[p.lat,p.lon]}))):[];
  const sharedPaths=comparable?kept.flatMap(g=>pathSection(a,g[0].anchor.m,g.at(-1).anchor.m)):[];
  const unmatched=[];
  function add(startA,endA,startB,endB){
    if(endA-startA<0.5&&endB-startB<0.5)return;
    unmatched.push({startM:startA,endM:endA,startBM:startB,endBM:endB,
      a:pathSection(a,startA,endA),b:pathSection(b,startB,endB)});
  }
  if(comparable){
    let fromA=0,fromB=0;
    for(const g of kept){add(fromA,g[0].anchor.m,fromB,g[0].m);fromA=g.at(-1).anchor.m;fromB=g.at(-1).m;}
    add(fromA,a.length,fromB,b.length);
  }else add(0,a.length,0,b.length);
  const summary=r=>({distanceM:r.length,elapsedS:r.elapsed,distanceSource:r.useFitDistance?'FIT':'GPS',recordingGaps:r.breaks});
  return {comparable,runA:summary(a),runB:summary(b),coverageA,coverageB,matchedM,
    sharedPaths,unmatched,chartGroups,stepM:step,commonStartM:first?.anchor.m??null,
    reference:comparable?a.points.map(p=>[p.m,p.lat,p.lon]):[]};
}
