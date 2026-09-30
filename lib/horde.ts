// Smaller groups arrive over different journeys through the surrounding woods.
export const HORDE_SIZE = 24;
export const ASSAULT_CYCLE = 72;
export const ZOMBIE_HEALTH = 8;
export const ZOMBIE_ATTACK={damage:1,reach:1.35,cooldown:2};
const sword={damage:1,reach:1.9,cooldown:2.6};
const rifle={damage:1,reach:6,cooldown:3.8};
export function fighterWeapon(melee:boolean){return melee?sword:rifle;}
export function zombiePose(index:number,seconds:number){
 const travel=42+(index%3)*9,cycle=travel+12;
 const elapsed=seconds+index*ASSAULT_CYCLE/HORDE_SIZE;
 const age=((elapsed%cycle)+cycle)%cycle;
 const angle=index/HORDE_SIZE*Math.PI*2;
 const spawnRadius=18+(index%3)*7;
 const attacking=age>=travel&&age<travel+10;
 const radius=age<travel?spawnRadius-(spawnRadius-9.05)*age/travel:9.05;
 return {age,cycle:Math.floor(elapsed/cycle),travel,angle,radius,attacking,falling:age>=travel+10,x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
}
export type CombatTarget={index:number;x:number;z:number;alive:boolean};
export function nearestTarget(x:number,z:number,targets:CombatTarget[],range:number){
 let best:CombatTarget|undefined,distance=range*range;
 for(const target of targets){const d=(target.x-x)**2+(target.z-z)**2;if(target.alive&&d<=distance){best=target;distance=d;}}
 return best;
}
export function visibleFighters(troops:number){return Math.max(0,Math.floor(troops));}
// Keep movement outside the walls and corner towers, including diagonal routes.
export const FIELD_RADIUS=11.8;
export const WALL_CLEARANCE=10.6;
export function outsidePosition(x:number,z:number){
 const radius=Math.hypot(x,z);
 if(radius>=WALL_CLEARANCE)return {x,z};
 if(radius<.001)return {x:WALL_CLEARANCE,z:0};
 return {x:x/radius*WALL_CLEARANCE,z:z/radius*WALL_CLEARANCE};
}
export function fighterPost(index:number,target?:CombatTarget,melee=false){
 const angle=target?Math.atan2(target.z,target.x):index/24*Math.PI*2;
 const radius=target?Math.max(WALL_CLEARANCE,Math.hypot(target.x,target.z)-(melee?.85:4.6)):FIELD_RADIUS;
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
 const post=fighterPost(index,target,melee),radius=Math.hypot(post.x,post.z);
 // Spread the squad along the engagement arc without pushing swords out of reach.
 const slot=index%4,side=slot===1?-.6:slot===2?.6:0;
 const angle=Math.atan2(post.z,post.x)+side/radius;
 return {x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
}
export function frontlinePost(index:number,count:number){
 const angle=(index+.5)/Math.max(1,count)*Math.PI*2;
 return {x:Math.cos(angle)*11.2,z:Math.sin(angle)*11.2};
}
export function stepOutside(from:{x:number;z:number},to:{x:number;z:number},step:number){
 const start=outsidePosition(from.x,from.z),end=outsidePosition(to.x,to.z);
 const radius=Math.hypot(start.x,start.z),endRadius=Math.hypot(end.x,end.z);
 const angle=Math.atan2(start.z,start.x),endAngle=Math.atan2(end.z,end.x);
 const turn=Math.atan2(Math.sin(endAngle-angle),Math.cos(endAngle-angle));
 const nextAngle=angle+Math.sign(turn)*Math.min(Math.abs(turn),step/radius);
 const nextRadius=radius+Math.sign(endRadius-radius)*Math.min(Math.abs(endRadius-radius),step);
 return {x:Math.cos(nextAngle)*nextRadius,z:Math.sin(nextAngle)*nextRadius};
}
