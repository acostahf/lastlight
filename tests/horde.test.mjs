import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
async function load(file){const code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);}
const {HORDE_SIZE,zombiePose,nearestTarget,visibleFighters}=await load('../lib/horde.ts');
const {initialCampaign,rate,advance}=await load('../lib/game.ts');
test('smaller horde keeps a few attackers and distant reinforcements throughout staggered journeys',()=>{
 for(let t=0;t<1000;t+=.2){
  const poses=Array.from({length:HORDE_SIZE},(_,i)=>zombiePose(i,t));
  const attackers=poses.filter(p=>p.attacking).length;
  assert.ok(attackers>=2&&attackers<=7,`${attackers} attackers at ${t}`);
  assert.ok(poses.some(p=>p.radius>15));
  assert.ok(poses.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.radius>=9.05&&p.radius<=32));
 }
});
test('outer spawns take longer to advance, then attack and replenish',()=>{
 assert.ok(zombiePose(2,0).travel>zombiePose(0,0).travel);
 assert.ok(zombiePose(0,10).radius<zombiePose(0,0).radius);
 assert.equal(zombiePose(0,43).attacking,true);
 assert.equal(zombiePose(0,53).falling,true);
 assert.equal(zombiePose(0,54).radius,zombiePose(0,0).radius);
});
test('fighters choose a living enemy in weapon range, rather than firing into empty space',()=>{
 const targets=[{index:0,x:1,z:1,alive:false},{index:1,x:2,z:0,alive:true},{index:2,x:8,z:0,alive:true}];
 assert.equal(nearestTarget(0,0,targets,9)?.index,1);
 assert.equal(nearestTarget(0,0,targets,1),undefined);
 targets[1].alive=false;
 assert.equal(nearestTarget(0,0,targets,9)?.index,2);
});
test('recruits grow the visible force, including zero troops and renderer cap',()=>{
 assert.equal(visibleFighters(0),0);assert.equal(visibleFighters(25),12);assert.equal(visibleFighters(27),13);assert.equal(visibleFighters(1000),24);
});
test('frontline earns a fighter within 30 seconds while defense and capture retain their pace',()=>{
 const s=initialCampaign();s.captains=s.captains.slice(0,1);const c=s.captains[0];c.active=true;c.subagents=0;
 assert.equal(rate(c),120);advance(s,1/120);assert.ok(s.recruited>=1);assert.ok(s.capture<7.04);
 c.role='defense';c.minutes=0;assert.equal(rate(c),6);
});
test('faster recruitment still respects expired live sessions',()=>{
 const s=initialCampaign();s.captains=s.captains.slice(0,1);Object.assign(s.captains[0],{source:'live',active:true,liveUntil:s.updatedAt+10000,subagents:0});
 assert.equal(rate(s.captains[0],s.updatedAt+10001),0);advance(s,1/60);assert.ok(s.recruited>.33&&s.recruited<.34);
});
