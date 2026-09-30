// Smaller groups arrive over different journeys through the surrounding woods.
export const HORDE_SIZE = 24;
export const ASSAULT_CYCLE = 72;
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
export function visibleFighters(troops:number){return Math.min(24,Math.max(0,Math.floor(troops/2)));}
