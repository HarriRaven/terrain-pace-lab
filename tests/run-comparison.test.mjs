import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {compareRuns} from '../run-comparison-core.mjs';
import {parseFitActivityBytes} from '../tpl-shared-processor.browser.mjs';

const originLat=51,originLon=-1;
const xUnit=111194.93*Math.cos(originLat*Math.PI/180);
const list=(coordinates,{speed=4,distanceFactor=1,pauseAt=Infinity,pauseS=0}={})=>{
  let dist=0;
  return coordinates.map(([x,y],i)=>{
    if(i)dist+=Math.hypot(x-coordinates[i-1][0],y-coordinates[i-1][1]);
    return {latitude:originLat+y/111194.93,longitude:originLon+x/xUnit,
      rawDistanceM:dist*distanceFactor,timestamp:new Date(1700000000000+1000*(dist/speed+(dist>=pauseAt?pauseS:0)))};
  });
};
const straight=(start=0,end=1200,y=0)=>Array.from({length:(end-start)/5+1},(_,i)=>[start+i*5,y]);
const checkpoint=(result,m)=>result.chartGroups.flat().find(p=>Math.abs(p.m-m)<0.001);

test('identical routes have full coverage and zero time gap',()=>{
  const r=compareRuns(list(straight()),list(straight()));
  assert.equal(r.comparable,true);assert.equal(r.coverageA,1);assert.equal(r.coverageB,1);
  assert.equal(r.unmatched.length,0);assert.equal(r.chartGroups.length,1);
  assert.ok(r.chartGroups.flat().every(p=>Math.abs(p.gap)<1e-6));
});

test('checkpoints use GPS locations, not equal watch distance',()=>{
  const r=compareRuns(list(straight()),list(straight(),{speed:5,distanceFactor:1.04}));
  assert.ok(Math.abs(checkpoint(r,1000).gap-50)<0.1);
  assert.equal(r.runB.distanceM,1248);
});

test('a reroute creates a break and the gap resumes without resetting',()=>{
  const a=straight();
  const b=a.map(([x])=>[x,(x>=400&&x<=700)?Math.min(70,(x-400)*0.8,(700-x)*0.8):0]);
  const r=compareRuns(list(a),list(b));
  assert.equal(r.comparable,true);assert.equal(r.chartGroups.length,2);
  const detour=r.unmatched.find(g=>g.startM<525&&g.endM>575);
  assert.ok(detour?.a.length&&detour.b.length);assert.equal(checkpoint(r,550),undefined);
  assert.ok(checkpoint(r,1000).gap<-10);
});

test('no shared or forward route displays tracks only',()=>{
  for(const b of [straight(0,1200,3000),straight().reverse()]){
    const r=compareRuns(list(straight()),list(b));
    assert.equal(r.comparable,false);assert.deepEqual(r.chartGroups,[]);
    assert.ok(r.unmatched[0].a.length&&r.unmatched[0].b.length);
  }
});

test('a recording pause remains in cumulative elapsed time',()=>{
  const r=compareRuns(list(straight()),list(straight(),{pauseAt:600,pauseS:30}));
  assert.ok(Math.abs(checkpoint(r,400).gap)<0.01);
  assert.ok(Math.abs(checkpoint(r,900).gap+30)<0.01);
});

test('common-start clock excludes a warm-up in only one recording',()=>{
  const r=compareRuns(list(straight()),list(straight(-150,1200)));
  assert.ok(Math.abs(checkpoint(r,800).gap)<0.01);
  assert.ok(r.coverageA>0.98&&r.coverageB<0.93);
  assert.ok(r.runB.elapsedS>r.runA.elapsedS);
});

test('two laps follow course order rather than the nearest lap',()=>{
  const lap=Array.from({length:201},(_,i)=>{const t=i*2*Math.PI/200;return [100*Math.sin(t),100*(1-Math.cos(t))];});
  const coords=[...lap,...lap.slice(1)];
  const r=compareRuns(list(coords),list(coords,{speed:5}));
  assert.equal(r.comparable,true);assert.ok(r.coverageA>0.99);assert.equal(r.chartGroups.length,1);
  assert.ok(Math.abs(checkpoint(r,1100).gap-55)<0.2);
});

test('GPS dropouts are not drawn as common straight connectors',()=>{
  const a=straight();const b=a.filter(([x])=>x<450||x>750);
  const r=compareRuns(list(a),list(b));
  assert.ok(r.runB.recordingGaps>0);assert.equal(checkpoint(r,600),undefined);
  assert.ok(r.unmatched.some(g=>g.startM<600&&g.endM>600));
});

test('bad outdoor coverage receives an actionable input error',()=>{
  assert.throws(()=>compareRuns([],list(straight())),/outdoor GPS/);
  assert.throws(()=>compareRuns(list(straight(0,65)),list(straight())),/200 m/);
});

test('packaged shared FIT reader works for both FIT and FIT.GZ in comparison',async()=>{
  const fit=await readFile(new URL('./fixtures/native_static_terrain_synthetic.fit',import.meta.url));
  const [a,b]=await Promise.all([parseFitActivityBytes(fit),parseFitActivityBytes(gzipSync(fit))]);
  assert.deepEqual(a.records,b.records);
  const r=compareRuns(a.records,b.records);
  // The existing terrain fixture deliberately jumps between distant tile coordinates.
  assert.equal(r.comparable,false);assert.deepEqual(r.runA,r.runB);assert.ok(r.runA.recordingGaps>0);
});

test('comparison modules have no network, storage or contribution calls',async()=>{
  for(const f of ['run-comparison-core.mjs','run-comparison-ui.mjs']){
    const src=await readFile(new URL(`../${f}`,import.meta.url),'utf8');
    assert.doesNotMatch(src,/\b(fetch|sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|supabase|tileLayer)\b/);
  }
});
