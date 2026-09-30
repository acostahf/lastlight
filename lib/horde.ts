// Enemy reinforcements approach from distributed lanes across the planet.
export const HORDE_SIZE = 24;
export const ASSAULT_CYCLE = 72;
export const REINFORCEMENT_SPREAD = 1800;
export const ENEMY_HEALTH = 8;
export const ENEMY_ATTACK={damage:1,reach:1.35,cooldown:8};
// Retained for existing world imports while the campaign changes terminology.
export const ZOMBIE_HEALTH=ENEMY_HEALTH;
export const ZOMBIE_ATTACK=ENEMY_ATTACK;
const sword={damage:1,reach:1.9,cooldown:2.6};
const rifle={damage:1,reach:6,cooldown:3.8};
export function fighterWeapon(melee:boolean){return melee?sword:rifle;}
export function enemyPose(index:number,seconds:number,count=HORDE_SIZE){
 const lanes=Math.max(1,Math.floor(count));
 const delay=(index%lanes)/lanes*REINFORCEMENT_SPREAD;
 const travel=70+(index%3)*25,age=Math.max(0,seconds-delay);
 const angle=index*Math.PI*(3-Math.sqrt(5)),spawnRadius=24+(index%3)*4;
 const radius=spawnRadius-(spawnRadius-9.05)*Math.min(1,age/travel);
 return {age,delay,spawned:seconds>=delay,cycle:0,travel,angle,radius,attacking:age+1e-9>=travel,falling:false,x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
}
export const zombiePose=enemyPose;
export type CombatTarget={index:number;x:number;z:number;alive:boolean};
export function nearestTarget(x:number,z:number,targets:CombatTarget[],range:number){
 let best:CombatTarget|undefined,distance=range*range;
 for(const target of targets){const d=(target.x-x)**2+(target.z-z)**2;if(target.alive&&d<=distance){best=target;distance=d;}}
 return best;
}
export function visibleFighters(troops:number){return Math.max(0,Math.floor(troops));}
// Patrols spread across the surrounding field; combat can reach the landing zone.
export const FIELD_RADIUS=11.8;
export const PATROL_RADIUS_MIN=10.6;
export function outsidePosition(x:number,z:number){
 const radius=Math.hypot(x,z);
 if(radius>=PATROL_RADIUS_MIN)return {x,z};
 if(radius<.001)return {x:PATROL_RADIUS_MIN,z:0};
 return {x:x/radius*PATROL_RADIUS_MIN,z:z/radius*PATROL_RADIUS_MIN};
}
export function fighterPost(index:number,target?:CombatTarget,melee=false){
 const angle=target?Math.atan2(target.z,target.x):index/24*Math.PI*2;
 const radius=target?Math.hypot(target.x,target.z)-(melee?.85:4.6):FIELD_RADIUS;
 return {x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
}
// Three fighters share a route; every fourth fighter scouts independently.
export function patrolUnit(index:number){return Math.floor(index/4)*2+(index%4===3?1:0);}
export const PATROL_WAYPOINTS=4;
export function patrolWaypoint(unit:number,waypoint:number){
 const leg=((waypoint%PATROL_WAYPOINTS)+PATROL_WAYPOINTS)%PATROL_WAYPOINTS;
 const angle=unit*Math.PI*(3-Math.sqrt(5))+[-.22,.25,.52,-.05][leg];
 const radius=[16,25+(unit%3)*1.4,22,14][leg];
 return {x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
}
export function patrolFormation(index:number,post:{x:number;z:number}){
 const slot=index%4,angle=Math.atan2(post.z,post.x);
 const side=slot===1?-.9:slot===2?.9:0,behind=slot===1||slot===2?-.7:0;
 return outsidePosition(post.x+Math.cos(angle)*behind-Math.sin(angle)*side,post.z+Math.sin(angle)*behind+Math.cos(angle)*side);
}
export function patrolSpawn(index:number){
 const post=patrolWaypoint(patrolUnit(index),0),angle=Math.atan2(post.z,post.x);
 return patrolFormation(index,{x:Math.cos(angle)*FIELD_RADIUS,z:Math.sin(angle)*FIELD_RADIUS});
}
export function patrolCombatPost(index:number,target:CombatTarget,melee:boolean){
 const post=fighterPost(index,target,melee),angle=Math.atan2(target.z,target.x);
 // Tangent offsets preserve weapon reach even when the target is at the origin.
 const slot=index%4,side=slot===1?-.6:slot===2?.6:0;
 return {x:post.x-Math.sin(angle)*side,z:post.z+Math.cos(angle)*side};
}
type Position={x:number;z:number};
export function stepToward(from:Position,to:Position,step:number){const d=Math.hypot(to.x-from.x,to.z-from.z),fraction=d?Math.min(1,Math.max(0,step)/d):0;return {x:from.x+(to.x-from.x)*fraction,z:from.z+(to.z-from.z)*fraction};}
