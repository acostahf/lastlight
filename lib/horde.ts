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
type Position={x:number;z:number};
export function stepToward(from:Position,to:Position,step:number){const d=Math.hypot(to.x-from.x,to.z-from.z),fraction=d?Math.min(1,Math.max(0,step)/d):0;return {x:from.x+(to.x-from.x)*fraction,z:from.z+(to.z-from.z)*fraction};}
export const WALL_RADIUS=8.8;
const INNER_GATE_RADIUS=7.7;
function clearSegment(from:Position,to:Position,walls:number[]){
 if(!walls.length)return true;
 const dx=to.x-from.x,dz=to.z-from.z,a=dx*dx+dz*dz;
 if(a<1e-12)return true;
 const b=2*(from.x*dx+from.z*dz),c=from.x**2+from.z**2-WALL_RADIUS**2,discriminant=b*b-4*a*c;
 if(discriminant<0)return true;
 const section=(x:number,z:number)=>Math.floor(((Math.atan2(z,x)+Math.PI*2)%(Math.PI*2))/(Math.PI*2)*walls.length)%walls.length;
 return [(-b-Math.sqrt(discriminant))/(2*a),(-b+Math.sqrt(discriminant))/(2*a)]
  .filter(t=>t>=-1e-9&&t<=1+1e-9)
  .every(t=>walls[section(from.x+dx*t,from.z+dz*t)]<=0);
}
// Enter or leave the perimeter through a destroyed section. Stage on each side
// of its center before crossing so an oblique target cannot trap a unit at a gate.
export function stepThroughBreaches(from:Position,to:Position,step:number,walls:number[]){
 if(step<=0)return {...from};
 if(clearSegment(from,to,walls))return stepToward(from,to,step);
 const outside=Math.hypot(from.x,from.z)>=WALL_RADIUS,endOutside=Math.hypot(to.x,to.z)>=WALL_RADIUS;
 if(outside&&endOutside)return stepOutside(from,to,step);
 let gate:{inside:Position;outside:Position}|undefined,cost=Infinity;
 walls.forEach((hp,i)=>{
  if(hp>0)return;
  const angle=(i+.5)/walls.length*Math.PI*2,direction={x:Math.cos(angle),z:Math.sin(angle)};
  const inside={x:direction.x*INNER_GATE_RADIUS,z:direction.z*INNER_GATE_RADIUS},outer={x:direction.x*WALL_CLEARANCE,z:direction.z*WALL_CLEARANCE};
  const d=Math.hypot(outer.x-from.x,outer.z-from.z)+Math.hypot(inside.x-to.x,inside.z-to.z);
  if(d<cost){cost=d;gate={inside,outside:outer};}
 });
 if(!gate)return outside?stepOutside(from,to,step):{...from};
 const crossing=outside?gate.inside:gate.outside;
 if(clearSegment(from,crossing,walls))return stepToward(from,crossing,step);
 return outside?stepOutside(from,gate.outside,step):stepToward(from,gate.inside,step);
}
