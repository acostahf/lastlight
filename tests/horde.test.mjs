import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
async function load(file){const code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);}
const {HORDE_SIZE,ZOMBIE_HEALTH,zombiePose,nearestTarget,visibleFighters,fighterPost,fighterWeapon,patrolUnit,patrolWaypoint,patrolFormation,patrolSpawn,patrolCombatPost,PATROL_WAYPOINTS,frontlinePost,outsidePosition,stepOutside,WALL_CLEARANCE}=await load('../lib/horde.ts');
const {initialCampaign,rate,advance,apply,fighterRoster,FIGHTER_HEALTH,townState,townPlans,CONSTRUCTION_COST}=await load('../lib/game.ts');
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
test('every recruited fighter is represented individually, without a display cap',()=>{
 assert.equal(visibleFighters(0),0);assert.equal(visibleFighters(25),25);assert.equal(visibleFighters(99),99);assert.equal(visibleFighters(1000),1000);
});
test('frontline earns a fighter within 30 seconds while defense retains its pace',()=>{
 const s=initialCampaign();s.captains=s.captains.slice(0,1);const c=s.captains[0];c.active=true;c.subagents=0;
 assert.equal(rate(c),120);advance(s,1/120);assert.ok(s.recruited>=1);assert.equal(townState(s).progress,0);
 c.role='defense';c.minutes=0;assert.equal(rate(c),6);
});
test('faster recruitment still respects expired live sessions',()=>{
 const s=initialCampaign();s.captains=s.captains.slice(0,1);Object.assign(s.captains[0],{source:'live',active:true,liveUntil:s.updatedAt+10000,subagents:0});
 assert.equal(rate(s.captains[0],s.updatedAt+10001),0);advance(s,1/60);assert.ok(s.recruited>.33&&s.recruited<.34);
});

test('fighters and frontline captains stage beyond walls and towers',()=>{
 for(let i=0;i<24;i++){assert.ok(Math.hypot(...Object.values(fighterPost(i)))>WALL_CLEARANCE);assert.ok(Math.hypot(...Object.values(frontlinePost(i,24)))>WALL_CLEARANCE);}
});
test('fighters approach zombies with weapon standoff while staying outside',()=>{
 const target={index:0,x:18,z:0,alive:true};
 assert.ok(fighterPost(0,target,true).x>fighterPost(0,target,false).x);
 for(const melee of [true,false])assert.ok(Math.hypot(...Object.values(fighterPost(0,{...target,x:9.05},melee)))>=WALL_CLEARANCE);
});
test('diagonal pursuit and return paths cannot cut through the base',()=>{
 let p=fighterPost(0);const destination=fighterPost(12);
 for(let i=0;i<400;i++){p=stepOutside(p,destination,.1);assert.ok(Math.hypot(p.x,p.z)>=WALL_CLEARANCE-1e-9);}
 assert.ok(Math.hypot(p.x-destination.x,p.z-destination.z)<.01);
 assert.ok(Math.hypot(...Object.values(outsidePosition(0,0)))>=WALL_CLEARANCE);
});
test('a squad needs sustained attacks to bring down a zombie',()=>{
 const weapons=[fighterWeapon(true),fighterWeapon(false),fighterWeapon(false)];
 let hp=ZOMBIE_HEALTH,killAt;
 const nextAttack=weapons.map(()=>0);
 for(let t=0;t<30;t+=.05){
  weapons.forEach((weapon,i)=>{if(t>=nextAttack[i]){hp-=weapon.damage;nextAttack[i]=t+weapon.cooldown;}});
  if(hp<=0){killAt=t;break;}
 }
 assert.ok(killAt>=7&&killAt<15,`squad killed at ${killAt}s`);
 assert.ok(fighterWeapon(true).cooldown>2);
 assert.ok(fighterWeapon(false).cooldown>3);
});
test('patrols combine three-person squads with independent scouts',()=>{
 for(let block=0;block<6;block++){
  const first=block*4,unit=patrolUnit(first);
  assert.equal(patrolUnit(first+1),unit);assert.equal(patrolUnit(first+2),unit);
  assert.notEqual(patrolUnit(first+3),unit);
  const spawn=[0,1,2].map(slot=>patrolSpawn(first+slot));
  assert.ok(Math.hypot(spawn[1].x-spawn[2].x,spawn[1].z-spawn[2].z)>1);
  assert.ok(spawn.every(p=>Math.hypot(p.x-spawn[0].x,p.z-spawn[0].z)<1.5));
 }
});
test('complete patrol loops reach the outer woods and keep squads outside the walls',()=>{
 for(let unit=0;unit<12;unit++){
  const first=Math.floor(unit/2)*4+(unit%2?3:0),count=unit%2?1:3;
  let positions=Array.from({length:count},(_,slot)=>patrolSpawn(first+slot)),outer=0;
  for(let waypoint=0;waypoint<PATROL_WAYPOINTS+1;waypoint++){
   const destinations=positions.map((_,slot)=>patrolFormation(first+slot,patrolWaypoint(unit,waypoint)));
   for(let tick=0;tick<800;tick++){
    positions=positions.map((p,slot)=>stepOutside(p,destinations[slot],.07));
    positions.forEach(p=>{const radius=Math.hypot(p.x,p.z);outer=Math.max(outer,radius);assert.ok(radius>=WALL_CLEARANCE-1e-9&&radius<30);});
    if(positions.every((p,slot)=>Math.hypot(p.x-destinations[slot].x,p.z-destinations[slot].z)<.1))break;
   }
   assert.ok(positions.every((p,slot)=>Math.hypot(p.x-destinations[slot].x,p.z-destinations[slot].z)<.1),'patrol completes each leg');
   assert.ok(positions.every(p=>Math.hypot(p.x-positions[0].x,p.z-positions[0].z)<1.5),'squad regroups at each waypoint');
  }
  assert.ok(outer>24,'patrol leaves the base perimeter');
 }
});
test('squad combat positions stay spaced and swords reach both distant and wall-side zombies',()=>{
 for(const radius of [9.05,18,32]){
  const target={index:0,x:radius,z:0,alive:true};
  const posts=[0,1,2].map(i=>patrolCombatPost(i,target,true));
  posts.forEach(p=>{assert.ok(Math.hypot(p.x,p.z)>=WALL_CLEARANCE-1e-9);assert.ok(Math.hypot(p.x-target.x,p.z-target.z)<fighterWeapon(true).reach);});
  assert.ok(Math.hypot(posts[1].x-posts[2].x,posts[1].z-posts[2].z)>1);
 }
});

test('existing campaigns migrate into a town without losing fighters or captains',()=>{
 const s=initialCampaign();delete s.town;s.territory=6;const troops=s.troops,ids=s.captains.map(c=>c.id);advance(s,0);
 assert.equal(townState(s).built,6);assert.equal(s.troops,troops);assert.deepEqual(s.captains.map(c=>c.id),ids);
});
test('only working builders advance shared construction, and completing a facility improves survival',()=>{
 const s=initialCampaign();s.captains=[{...s.captains[1],active:true,subagents:0}];const defense=s.defense,health=s.health;
 advance(s,1/60);assert.ok(townState(s).progress>0&&townState(s).progress<CONSTRUCTION_COST);assert.equal(townState(s).built,4);
 advance(s,4.1/60);assert.equal(townState(s).built,5);assert.ok(s.defense>defense+3);assert.ok(s.health>health+4);
 s.captains[0].active=false;const progress=townState(s).progress;advance(s,1);assert.equal(townState(s).progress,progress);
});
test('night damage preserves finished town buildings and construction work',()=>{
 const s=initialCampaign();s.town={built:6,progress:3};apply(s,{type:'night'});
 assert.deepEqual(s.town,{built:6,progress:3});assert.equal(s.report.defenseLost,4);assert.equal(s.report.sectorsLost,0);
});
test('completed town stays bounded while builders keep repairing and fortifying',()=>{
 const s=initialCampaign();s.captains=[{...s.captains[1],active:true}];advance(s,3);
 assert.equal(townState(s).built,townPlans.length);assert.equal(townState(s).progress,0);assert.ok(s.defense<=100&&s.health<=100);
});

test('99 fighters produce 99 living individuals with three health each',()=>{
 const s=initialCampaign();s.troops=99;advance(s,0);assert.equal(fighterRoster(s).length,99);assert.ok(fighterRoster(s).every(f=>f.hp===FIGHTER_HEALTH));
});
test('one hit leaves two health, later hits accumulate across saved reloads, and third hit kills',()=>{
 let s=initialCampaign();advance(s,0);const id=fighterRoster(s)[0].id,count=s.troops;
 apply(s,{type:'combat',batchId:'first',hits:[{id,damage:1}]});assert.equal(fighterRoster(s).find(f=>f.id===id).hp,2);assert.equal(s.troops,count);
 s=JSON.parse(JSON.stringify(s));apply(s,{type:'combat',batchId:'second',hits:[{id,damage:1}]});assert.equal(fighterRoster(s).find(f=>f.id===id).hp,1);
 apply(s,{type:'combat',batchId:'third',hits:[{id,damage:1}]});assert.equal(fighterRoster(s).some(f=>f.id===id),false);assert.equal(s.troops,count-1);
});
test('three simultaneous zombie hits kill a healthy fighter exactly once',()=>{
 const s=initialCampaign();advance(s,0);const id=fighterRoster(s)[0].id;
 apply(s,{type:'combat',batchId:'surrounded',hits:[{id,damage:3}]});assert.equal(s.troops,47);assert.equal(fighterRoster(s).length,47);
 apply(s,{type:'combat',batchId:'late-hit',hits:[{id,damage:1}]});assert.equal(s.troops,47);
});
test('combat retries are idempotent and recruitment never resurrects dead IDs or heals survivors',()=>{
 const s=initialCampaign();advance(s,0);const [dead,wounded]=fighterRoster(s);const command={type:'combat',batchId:'retry',hits:[{id:dead.id,damage:3},{id:wounded.id,damage:1}]};
 apply(s,command);apply(s,command);assert.equal(s.troops,47);assert.equal(fighterRoster(s).find(f=>f.id===wounded.id).hp,2);
 s.captains=[{...s.captains[0],active:true,subagents:0}];advance(s,1/120);
 assert.equal(fighterRoster(s).length,48);assert.equal(fighterRoster(s).some(f=>f.id===dead.id),false);assert.equal(fighterRoster(s).find(f=>f.id===wounded.id).hp,2);assert.equal(fighterRoster(s).at(-1).hp,3);
});
test('ordinary catch-up does not remove fighters who have not taken three hits',()=>{
 const s=initialCampaign();advance(s,2);assert.equal(fighterRoster(s).length,48);assert.equal(s.troops,48);
});
