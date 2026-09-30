import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
async function load(file){const code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);}
const {HORDE_SIZE,REINFORCEMENT_SPREAD,ENEMY_HEALTH,ENEMY_ATTACK,enemyPose,nearestTarget,visibleFighters,fighterPost,fighterWeapon,patrolUnit,patrolWaypoint,patrolFormation,patrolSpawn,patrolCombatPost,PATROL_WAYPOINTS,stepToward,PATROL_RADIUS_MIN}=await load('../lib/horde.ts');

test('enemy reinforcement lanes advance once and remain at the perimeter until defeated',()=>{
 const previous=Array.from({length:HORDE_SIZE},(_,i)=>enemyPose(i,0));
 for(let t=0;t<REINFORCEMENT_SPREAD+200;t+=.5){
  const poses=Array.from({length:HORDE_SIZE},(_,i)=>enemyPose(i,t));
  poses.forEach((p,i)=>{
   assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.z));
   assert.ok(p.radius>=9.05-1e-9&&p.radius<=32);
   assert.ok(p.radius<=previous[i].radius+1e-9,'surviving enemy cannot restart its journey');
   assert.equal(p.falling,false);
   assert.equal(p.cycle,0);
   previous[i]=p;
  });
  if(t>REINFORCEMENT_SPREAD+120)assert.ok(poses.every(p=>p.spawned&&p.attacking&&Math.abs(p.radius-9.05)<1e-9));
 }
});
test('a ninety-enemy invasion deploys gradually rather than exposing every hostile on the first frame',()=>{
 const count=90;
 assert.equal(Array.from({length:count},(_,i)=>enemyPose(i,0,count)).filter(p=>p.spawned).length,1);
 for(let i=1;i<count;i++){
  const pose=enemyPose(i,0,count);
  assert.equal(pose.spawned,false);
  assert.equal(pose.age,0);
  assert.equal(enemyPose(i,pose.delay-.001,count).spawned,false);
  assert.equal(enemyPose(i,pose.delay,count).spawned,true);
  assert.equal(enemyPose(i,pose.delay+pose.travel,count).attacking,true);
 }
 const halfway=Array.from({length:count},(_,i)=>enemyPose(i,REINFORCEMENT_SPREAD/2,count));
 assert.equal(halfway.filter(p=>p.spawned).length,46);
});
test('distant lanes approach more slowly and arrivals do not expire on a timer',()=>{
 assert.ok(enemyPose(2,0).travel>enemyPose(0,0).travel);
 assert.ok(enemyPose(0,10).radius<enemyPose(0,0).radius);
 assert.equal(enemyPose(0,69).attacking,false);
 assert.equal(enemyPose(0,70).attacking,true);
 assert.equal(enemyPose(0,10000).attacking,true);
 assert.equal(enemyPose(0,10000).radius,9.05);
 assert.equal(enemyPose(0,10000).falling,false);
 assert.ok(Number.isFinite(enemyPose(0,10,0).x));
});
test('fighters choose a living enemy in weapon range',()=>{
 const targets=[{index:0,x:1,z:1,alive:false},{index:1,x:2,z:0,alive:true},{index:2,x:8,z:0,alive:true}];
 assert.equal(nearestTarget(0,0,targets,9)?.index,1);
 assert.equal(nearestTarget(0,0,targets,1),undefined);
 targets[1].alive=false;
 assert.equal(nearestTarget(0,0,targets,9)?.index,2);
});
test('every battle bot is represented individually, without a display cap',()=>{
 for(const count of [0,25,99,1000])assert.equal(visibleFighters(count),count);
});
test('unengaged fighters stage across the surrounding field',()=>{
 for(let i=0;i<24;i++){
  assert.ok(Math.hypot(...Object.values(fighterPost(i)))>PATROL_RADIUS_MIN);
 }
});
test('fighters approach enemies with weapon standoff anywhere on the planet',()=>{
 const target={index:0,x:18,z:0,alive:true};
 assert.ok(fighterPost(0,target,true).x>fighterPost(0,target,false).x);
 for(const melee of [true,false]){
  const enemy={...target,x:2,z:1},post=fighterPost(0,enemy,melee);
  assert.ok(Math.hypot(post.x,post.z)<PATROL_RADIUS_MIN);
  assert.ok(Math.hypot(post.x-enemy.x,post.z-enemy.z)<fighterWeapon(melee).reach);
 }
});
test('a squad needs sustained attacks to defeat an enemy',()=>{
 const weapons=[fighterWeapon(true),fighterWeapon(false),fighterWeapon(false)];
 let hp=ENEMY_HEALTH,killAt;
 const nextAttack=weapons.map(()=>0);
 for(let t=0;t<30;t+=.05){
  weapons.forEach((weapon,i)=>{if(t>=nextAttack[i]){hp-=weapon.damage;nextAttack[i]=t+weapon.cooldown;}});
  if(hp<=0){killAt=t;break;}
 }
 assert.ok(killAt>=7&&killAt<15,`squad killed at ${killAt}s`);
 assert.ok(fighterWeapon(true).cooldown>2);
 assert.ok(fighterWeapon(false).cooldown>3);
 assert.deepEqual(ENEMY_ATTACK,{damage:1,reach:1.35,cooldown:8});
});
test('patrols combine three-bot squads with independent scouts',()=>{
 for(let block=0;block<6;block++){
  const first=block*4,unit=patrolUnit(first);
  assert.equal(patrolUnit(first+1),unit);assert.equal(patrolUnit(first+2),unit);
  assert.notEqual(patrolUnit(first+3),unit);
  const spawn=[0,1,2].map(slot=>patrolSpawn(first+slot));
  assert.ok(Math.hypot(spawn[1].x-spawn[2].x,spawn[1].z-spawn[2].z)>1);
  assert.ok(spawn.every(p=>Math.hypot(p.x-spawn[0].x,p.z-spawn[0].z)<1.5));
 }
});
test('complete patrol loops reach the outer planet and keep squads together',()=>{
 for(let unit=0;unit<12;unit++){
  const first=Math.floor(unit/2)*4+(unit%2?3:0),count=unit%2?1:3;
  let positions=Array.from({length:count},(_,slot)=>patrolSpawn(first+slot)),outer=0;
  for(let waypoint=0;waypoint<PATROL_WAYPOINTS+1;waypoint++){
   const destinations=positions.map((_,slot)=>patrolFormation(first+slot,patrolWaypoint(unit,waypoint)));
   for(let tick=0;tick<800;tick++){
    positions=positions.map((p,slot)=>stepToward(p,destinations[slot],.07));
    positions.forEach(p=>{const radius=Math.hypot(p.x,p.z);outer=Math.max(outer,radius);assert.ok(radius>=PATROL_RADIUS_MIN-1e-9&&radius<30);});
    if(positions.every((p,slot)=>Math.hypot(p.x-destinations[slot].x,p.z-destinations[slot].z)<.1))break;
   }
   assert.ok(positions.every((p,slot)=>Math.hypot(p.x-destinations[slot].x,p.z-destinations[slot].z)<.1),'patrol completes each leg');
   assert.ok(positions.every(p=>Math.hypot(p.x-positions[0].x,p.z-positions[0].z)<1.5),'squad regroups at each waypoint');
  }
  assert.ok(outer>24,'patrol leaves the base perimeter');
 }
});
test('squad combat positions stay spaced and in weapon reach, including the ship and exact standoff radii',()=>{
 for(const radius of [0,.1,.85,4.6,9.05,18,32]){
  for(const angle of [0,.7,Math.PI]){
   const target={index:0,x:Math.cos(angle)*radius,z:Math.sin(angle)*radius,alive:true};
   for(const melee of [true,false]){
    const posts=[0,1,2].map(i=>patrolCombatPost(i,target,melee));
    posts.forEach(p=>{assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.z));assert.ok(Math.hypot(p.x-target.x,p.z-target.z)<fighterWeapon(melee).reach);});
    assert.ok(Math.hypot(posts[1].x-posts[2].x,posts[1].z-posts[2].z)>1);
   }
  }
 }
});


test('direct pursuit crosses the landing zone without a gate or perimeter detour',()=>{
 const from={x:16,z:16},to={x:-16,z:-16};
 const middle=stepToward(from,to,Math.hypot(from.x,from.z));
 assert.ok(Math.hypot(middle.x,middle.z)<.01);
 for(const [start,destination] of [[from,to],[to,from],[from,{x:0,z:0}],[{x:0,z:0},from]]){
  let position=start;
  for(let tick=0;tick<1000;tick++){
   const before=Math.hypot(position.x-destination.x,position.z-destination.z);
   position=stepToward(position,destination,.1);
   const remaining=Math.hypot(position.x-destination.x,position.z-destination.z);
   assert.ok(remaining<=before+1e-9);
   if(remaining<.01)break;
  }
  assert.ok(Math.hypot(position.x-destination.x,position.z-destination.z)<.01);
 }
});
test('zero movement remains still and direct movement does not overshoot',()=>{
 const from={x:0,z:0},to={x:1,z:1};
 assert.deepEqual(stepToward(from,to,0),from);
 assert.deepEqual(stepToward(from,to,-1),from);
 assert.deepEqual(stepToward(from,to,100),to);
 assert.deepEqual(stepToward(to,to,100),to);
});
