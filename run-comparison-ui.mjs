import { compareRuns } from './run-comparison-core.mjs?v=0.3.6';
export { compareRuns };

const svgNS='http://www.w3.org/2000/svg';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const roundPct=n=>`${Math.min(n<0.999?99:100,Math.round(n*100))}%`;
const fmtTime=n=>{const s=Math.max(0,Math.round(n));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
const svgEl=(parent,name,attrs={},text)=>{
  const el=document.createElementNS(svgNS,name);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  if(text!==undefined)el.textContent=text;
  parent.append(el);return el;
};
function createSVG(container,height,label){
  const w=Math.max(275,Math.round(container.clientWidth||350));
  container.replaceChildren();
  return {w,h:height,svg:svgEl(container,'svg',{class:'compare-svg',viewBox:`0 0 ${w} ${height}`,role:'img','aria-label':label})};
}
function findIndex(list,n,select){
  let a=0,b=list.length-1;
  while(a<b){const i=(a+b)>>1;if(select(list[i])<n)a=i+1;else b=i;}
  return a;
}
function atDistance(result,m){
  const set=result.chartGroups.find(g=>g[0].m<=m&&g.at(-1).m>=m);
  if(!set)return null;
  const i=findIndex(set,m,p=>p.m), b=set[i], a=set[Math.max(0,i-1)];
  const f=b.m>a.m?(m-a.m)/(b.m-a.m):0;
  const track=result.reference;
  const j=findIndex(track,m,p=>p[0]), p=track[Math.max(0,j-1)], q=track[j];
  const g=q[0]>p[0]?(m-p[0])/(q[0]-p[0]):0;
  return {gap:a.gap+(b.gap-a.gap)*f, coord:[p[1]+g*(q[1]-p[1]),p[2]+g*(q[2]-p[2])]};
}
function distanceTicks(max,w){
  const raw=max/(w<400?3.6:5.5), order=10**Math.floor(Math.log10(raw));
  const step=([1,2,2.5,5,10].find(k=>k>=raw/order)||10)*order;
  const t=[];for(let i=0;i*step<=max+1e-7;i++)t.push(Number((i*step).toPrecision(7)));return t;
}
const linePath=(points,proj)=>points.map((p,i)=>{const [x,y]=proj(p);return `${i?'L':'M'}${x.toFixed(2)},${y.toFixed(2)}`;}).join('');

function plot(container,result,divisor,unit,onPick){
  const {svg,w,h}=createSVG(container,248,'Time gap at shared GPS checkpoints. Positive means Run B was ahead.');
  const left=54,right=w-13,top=22,bottom=h-44,max=result.runA.distanceM;
  let lo=0,hi=0;
  for(const group of result.chartGroups)for(const p of group){lo=Math.min(lo,p.gap);hi=Math.max(hi,p.gap);}
  const rough=Math.max(2,(hi-lo)/4), power=10**Math.floor(Math.log10(rough));
  const tick=([1,2,5,10].find(v=>v>=rough/power)||10)*power;
  lo=Math.min(-tick,Math.floor(lo/tick)*tick);hi=Math.max(tick,Math.ceil(hi/tick)*tick);
  const X=m=>left+4+(right-left-8)*m/max;
  const Y=s=>bottom-4-(bottom-top-8)*(s-lo)/(hi-lo);
  const txt=(x,y,s,attrs={})=>svgEl(svg,'text',{x,y,...attrs},s);
  for(const g of result.unmatched)if(g.endM-g.startM>0.5)
    svgEl(svg,'rect',{x:X(g.startM),y:top,width:X(g.endM)-X(g.startM),height:bottom-top,class:'compare-gap-band'});
  svgEl(svg,'rect',{x:left,y:top,width:right-left,height:bottom-top,class:'compare-frame'});
  for(let s=lo;s<=hi;s+=tick){
    svgEl(svg,'line',{x1:left,x2:right,y1:Y(s),y2:Y(s),class:s===0?'compare-zero':'compare-gridline'});
    txt(left-7,Y(s)+4,s>0?`+${s}`:String(s),{'text-anchor':'end'});
  }
  for(const k of distanceTicks(max/divisor,w))txt(X(k*divisor),bottom+17,String(k),{'text-anchor':'middle'});
  txt((left+right)/2,h-5,`Run A course distance (${unit})`,{'text-anchor':'middle'});
  txt(left,13,'Run B advantage (seconds)');
  for(const g of result.chartGroups)svgEl(svg,'path',{d:linePath(g,(p)=>[X(p.m),Y(p.gap)]),class:'compare-time-line'});
  const guide=svgEl(svg,'line',{y1:top,y2:bottom,class:'compare-guide'});
  const dot=svgEl(svg,'circle',{r:4.5,class:'compare-pin'});
  const hit=svgEl(svg,'rect',{x:left,y:top,width:right-left,height:bottom-top,class:'compare-chart-hit'});
  function move(event,commit){
    const r=svg.getBoundingClientRect(),x=(event.clientX-r.left)*w/r.width;
    onPick(clamp(max*(x-left-4)/(right-left-8),0,max),commit);
  }
  hit.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')move(e,false);});
  hit.addEventListener('click',e=>move(e,true));
  return (m,value)=>{
    guide.setAttribute('x1',X(m));guide.setAttribute('x2',X(m));
    dot.setAttribute('visibility',value?'visible':'hidden');
    if(value){dot.setAttribute('cx',X(m));dot.setAttribute('cy',Y(value.gap));}
  };
}

function map(container,groups,close,gapAction){
  const {svg,w,h}=createSVG(container,close?210:248,close?'Close-up of the unmatched recorded paths':'North-up map of the recorded paths');
  // Local north-up projection; the geometry supplied by the matcher already unwraps longitude.
  let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
  for(const group of groups)for(const path of group.paths)for(const [lat,lon] of path){
    loX=Math.min(loX,lon);hiX=Math.max(hiX,lon);loY=Math.min(loY,lat);hiY=Math.max(hiY,lat);
  }
  if(!Number.isFinite(loX))return ()=>{};
  const midX=(loX+hiX)/2,midY=(loY+hiY)/2;
  const xPerDeg=111194.93*Math.cos(midY*Math.PI/180),yPerDeg=111194.93;
  const scale=Math.min((w-43)/Math.max(6,(hiX-loX)*xPerDeg),(h-54)/Math.max(6,(hiY-loY)*yPerDeg));
  const project=([lat,lon])=>[w/2+(lon-midX)*xPerDeg*scale,h/2-(lat-midY)*yPerDeg*scale];
  svgEl(svg,'rect',{x:1,y:1,width:w-2,height:h-2,class:'compare-frame'});
  const requested=64/scale, order=10**Math.floor(Math.log10(requested));
  const metres=([1,2,5,10].filter(k=>k*order<=requested).at(-1)||1)*order;
  const grid=metres*scale;
  if(grid>12){
    for(let x=1+grid;x<w-1;x+=grid)svgEl(svg,'line',{x1:x,x2:x,y1:1,y2:h-1,class:'compare-gridline'});
    for(let y=1+grid;y<h-1;y+=grid)svgEl(svg,'line',{x1:1,x2:w-1,y1:y,y2:y,class:'compare-gridline'});
  }
  svgEl(svg,'path',{d:`M${w-28},33 L${w-23},25 L${w-18},33 M${w-23},25 L${w-23},42`,class:'compare-north'});
  svgEl(svg,'text',{x:w-23,y:19,'text-anchor':'middle',class:'compare-map-label'},'N');
  const base=h-14;
  svgEl(svg,'path',{d:`M10,${base-3}v6 M10,${base}h${grid} M${10+grid},${base-3}v6`,class:'compare-north'});
  svgEl(svg,'text',{x:10,y:base-7,class:'compare-map-label'},metres>=1000?`${metres/1000} km`:`${metres} m`);
  const marks=[];
  for(const group of groups){
    for(const path of group.paths){
      const stride=Math.max(1,Math.ceil(path.length/5000));
      const shown=stride===1?path:[...path.filter((_,i)=>i%stride===0),path.at(-1)];
      const route=svgEl(svg,'path',{d:linePath(shown,project),class:`compare-map-path ${group.css}`});
      if(group.gap){
        marks.push([group.gap,route]);
        if(!close&&gapAction&&group.gap.endM-group.gap.startM>=10){
          const hit=svgEl(svg,'path',{d:linePath(shown,project),class:'compare-map-hit'});
          hit.addEventListener('click',()=>gapAction((group.gap.startM+group.gap.endM)/2));
        }
      }
    }
  }
  const marker=svgEl(svg,'circle',{r:5,class:'compare-pin',visibility:'hidden'});
  return (value,gap)=>{
    marker.setAttribute('visibility',value?'visible':'hidden');
    if(value){const [x,y]=project(value.coord);marker.setAttribute('cx',x);marker.setAttribute('cy',y);}
    for(const [g,el] of marks)el.classList.toggle('compare-path-selected',g===gap);
  };
}

export function renderComparison(root,result,names,unit='km'){
  const $=s=>root.querySelector(s);
  const summary=$('#compareSummary'), notice=$('#compareNotice'), gapPanel=$('#compareGapPanel');
  const slider=$('#compareDistance'), reading=$('#compareReading'), announce=$('#compareAnnouncement');
  const close=$('#compareGapDetail'), max=result.runA.distanceM;
  const large=result.comparable?[...result.unmatched].filter(g=>g.a.length&&g.b.length&&g.endM-g.startM>=result.stepM)
    .sort((x,y)=>(y.endM-y.startM)-(x.endM-x.startM))[0]:null;
  let m=large?(large.startM+large.endM)/2:(result.commonStartM??0), currentUnit=unit;
  let chartPick=()=>{},mapPick=()=>{};
  const hooks=new AbortController();
  const listen={signal:hooks.signal};
  const groups=[{paths:result.sharedPaths,css:'compare-shared'},
    ...result.unmatched.flatMap(g=>[{paths:g.a,css:'compare-a',gap:g},{paths:g.b,css:'compare-b',gap:g}])];
  slider.max=String(max);slider.step='any';
  gapPanel.hidden=!result.comparable;$('#compareSelection').hidden=!result.comparable;
  root.classList.toggle('compare-low-overlap',!result.comparable);
  close.hidden=!large;close.open=!!large;
  $('#compareLegend').replaceChildren();
  for(const [css,label] of (result.comparable?[
    ['compare-shared','Shared course'],['compare-a','Run A · unmatched'],['compare-b','Run B · unmatched']
  ]:[['compare-a','Run A'],['compare-b','Run B']])){
    const item=document.createElement('span'), swatch=document.createElement('i');
    swatch.className=css;swatch.setAttribute('aria-hidden','true');item.append(swatch,document.createTextNode(label));$('#compareLegend').append(item);
  }
  function format(m,dp=2){return `${(m/(currentUnit==='mile'?1609.344:1000)).toFixed(dp)} ${currentUnit==='mile'?'mi':'km'}`;}
  function numbers(){
    summary.replaceChildren();
    for(const [i,r] of [result.runA,result.runB].entries()){
      const item=document.createElement('div'), title=document.createElement('strong'), file=document.createElement('span'), total=document.createElement('span');
      title.textContent=i===0?'Run A · reference':'Run B · comparison';file.className='compare-filename';file.textContent=names[i];
      total.textContent=`${fmtTime(r.elapsedS)} GPS elapsed · ${format(r.distanceM)} (${r.distanceSource})`;
      item.append(title,file,total);summary.append(item);
    }
    notice.textContent=result.comparable?`Matched ${format(result.matchedM)} of Run A (${roundPct(result.coverageA)} of A, ${roundPct(result.coverageB)} of B). Time gap starts at the first shared checkpoint; unmatched stretches are not scored.`:
      'Too little of both routes matched to show a reliable time gap. The map shows both recorded tracks.';
    if(result.runA.recordingGaps||result.runB.recordingGaps) notice.textContent+=' GPS recording gaps were excluded from matching.';
  }
  function select(distance,commit=false){
    m=clamp(distance,0,max);slider.value=String(m);
    const value=atDistance(result,m);
    const gap=value?null:result.unmatched.find(g=>g.startM<=m&&g.endM>=m);
    chartPick(m,value);mapPick(value,gap);
    const s=Math.round(value?.gap||0);
    const label=value?`${format(m)} · ${s===0?'Level':`Run B ${Math.abs(s)} s ${s>0?'ahead':'behind'}`}`:
      gap?`${format(gap.startM)}–${format(gap.endM)} · Unmatched · No like-for-like split`:`${format(m)} · No reliable matchup`;
    reading.textContent=label;slider.setAttribute('aria-valuetext',label);
    if(commit)announce.textContent=label;
  }
  function refresh(){
    if(root.hidden)return;
    if(result.comparable)chartPick=plot($('#comparePlot'),result,currentUnit==='mile'?1609.344:1000,currentUnit==='mile'?'mi':'km',select);
    mapPick=map($('#compareMap'),groups,false,result.comparable?m=>select(m,true):null);
    if(large&&close.open)map($('#compareInset'),[{paths:large.a,css:'compare-a'},{paths:large.b,css:'compare-b'}],true);
    if(result.comparable)select(m);
  }
  slider.addEventListener('input',()=>select(Number(slider.value)),listen);
  slider.addEventListener('change',()=>select(Number(slider.value),true),listen);
  slider.addEventListener('keydown',e=>{
    const next={ArrowLeft:m-50,ArrowDown:m-50,ArrowRight:m+50,ArrowUp:m+50,Home:0,End:max}[e.key];
    if(next!==undefined){e.preventDefault();select(next,true);}
  },listen);
  close.addEventListener('toggle',refresh,listen);
  const observer=new ResizeObserver(refresh);
  root.hidden=false;numbers();refresh();observer.observe(root);
  return {refresh,setUnit(next){currentUnit=next;numbers();refresh();},dispose(){observer.disconnect();hooks.abort();}};
}
