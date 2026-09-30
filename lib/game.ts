export type AgentStatus = 'working' | 'waiting' | 'idle';
export type AgentSnapshot = { id:string; name:string; project:string; tool:string; status:AgentStatus; subagents:number; openUrl?:string };
export type Captain = { id:string; name:string; project:string; tool:string; role:'alpha'; active:boolean; subagents:number; minutes:number; recruited:number; source?:'live'; status?:AgentStatus; liveUntil?:number; openUrl?:string; hp?:number; subagentHealth?:number[] };
export type Fighter = { id:number; hp:number; factoryId?:string };
export type Factory = { id:string; ownerId:string; progress:number; hp:number; produced:number; x:number; z:number };
export const ALPHA_HEALTH = 3;
export const FIGHTER_HEALTH = 3;
export const FACTORY_HEALTH = 24;
export const CONSTRUCTION_COST = 12;
export const ALPHA_BUILD_RATE = 144;
export const BATTLE_BOT_RATE = 60;
export const WALL_SECTIONS = 12;
export const WALL_HEALTH = 24;
export type SiegeState = { walls:number[]; breached?:boolean[]; infiltrated?:boolean; population:number; elapsed:number; fighterCredit:number; wallCredit:number; residentCredit:number; fighterCursor:number; residentCursor:number; factoryCredit?:number; factoryCursor?:number };
type AlphaMemory = { hp:number; subagentHealth:number[]; status:AgentStatus; minutes:number; recruited:number };
export type Campaign = { day:number; hour:number; troops:number; defense:number; health:number; territory:number; capture:number; siege:number; recruited:number; worked:number; updatedAt:number; captains:Captain[]; fighters?:Fighter[]; fighterNext?:number; factories?:Factory[]; alphaMemory?:Record<string,AlphaMemory>; combatBatches?:string[]; combatUntil?:number; siegeState?:SiegeState; overrunAt?:number; runId?:string; town?:{built:number;progress:number}; liveMode?:boolean; manualCaptains?:Captain[]; log:{id:string; text:string; time:string}[]; report:null|{troopsLost:number; sectorsLost:number; healthLost:number; defense:number; day:number; defenseLost?:number} };

export function residentRoster(s:Campaign) {
 return s.captains.flatMap(c => [
  { id:c.id, captain:c.id, helper:-1, hp:c.hp ?? ALPHA_HEALTH, role:'alpha' as const, name:c.name },
  ...Array.from({length:c.subagents}, (_,j) => ({id:`${c.id}/sub/${j}`, captain:c.id, helper:j, hp:c.subagentHealth?.[j] ?? ALPHA_HEALTH, role:'alpha' as const, name:`${c.name}'s sub-agent` })),
 ]);
}

/** A pure migration view, also usable before an old save has been advanced. */
export function factoryRoster(s:Campaign):Factory[] {
 const factories=(s.factories || []).map(f => ({...f}));
 const owners=new Set(factories.map(f => f.ownerId));
 for (const resident of residentRoster(s)) {
  if (owners.has(resident.id)) continue;
  const index=factories.length, angle=index*2.399963229728653+.35, radius=4.1+(index%3)*1.1;
  factories.push({id:`factory:${resident.id}`,ownerId:resident.id,progress:0,hp:FACTORY_HEALTH,produced:0,x:Math.cos(angle)*radius,z:Math.sin(angle)*radius});
  owners.add(resident.id);
 }
 return factories;
}
export function factoryRate(s:Campaign,f:Factory) { return !s.overrunAt && s.health>0 && f.hp>0 && f.progress>=CONSTRUCTION_COST ? BATTLE_BOT_RATE : 0; }
export function townPopulation(s:Campaign) { return Math.max(0,Math.floor(s.troops)) + residentRoster(s).filter(r => r.hp>0).length; }
export function siegeState(s:Campaign):SiegeState { return s.siegeState || {walls:Array(WALL_SECTIONS).fill(WALL_HEALTH),population:townPopulation(s),elapsed:0,fighterCredit:0,wallCredit:0,residentCredit:0,fighterCursor:0,residentCursor:0,factoryCredit:0,factoryCursor:0}; }
function ensureSiege(s:Campaign) { s.siegeState ??= siegeState(s); s.siegeState.breached ??= s.siegeState.walls.map(hp=>hp<=0); s.siegeState.infiltrated ??= s.siegeState.breached.some(Boolean); s.siegeState.population=Math.max(s.siegeState.population,townPopulation(s)); return s.siegeState; }
export function barricadeHealth(s:Campaign) { const siege=siegeState(s);return siege.walls.map((hp,i)=>siege.breached?.[i]&&hp<WALL_HEALTH/4?0:hp); }
// Reinforcements never run out. The remembered population prevents casualties from shrinking the invasion.
export function hordeSize(s:Campaign) { return Math.max(3,Math.ceil(3*Math.max(townPopulation(s),siegeState(s).population)*(1+Math.min(.1,siegeState(s).elapsed/72000)))); }
export function wallSection(x:number,z:number) { const angle=(Math.atan2(z,x)+Math.PI*2)%(Math.PI*2); return Math.floor(angle/(Math.PI*2)*WALL_SECTIONS)%WALL_SECTIONS; }
export function wallPosition(section:number,radius=9.05) { const a=(section+.5)/WALL_SECTIONS*Math.PI*2; return {x:Math.cos(a)*radius,z:Math.sin(a)*radius}; }
export function fighterRoster(s:Campaign):Fighter[] { return s.fighters || Array.from({length:Math.max(0,Math.floor(s.troops))},(_,id) => ({id,hp:FIGHTER_HEALTH})); }
function ensureFighters(s:Campaign) {
 if (!s.fighters) { s.fighters=fighterRoster(s); s.fighterNext=s.fighters.length; }
 const count=Math.max(0,Math.floor(s.troops));
 s.fighterNext=s.fighters.reduce((next,f) => Math.max(next,f.id+1),s.fighterNext || 0);
 if (s.fighters.length>count) s.fighters=s.fighters.slice(0,count);
 while (s.fighters.length<count) s.fighters.push({id:s.fighterNext++,hp:FIGHTER_HEALTH});
 return s.fighters;
}
function ensureCampaign(s:Campaign) {
 s.captains.forEach(c => { c.role='alpha'; c.hp ??= ALPHA_HEALTH; c.subagentHealth ??= Array(c.subagents).fill(ALPHA_HEALTH); });
 s.manualCaptains?.forEach(c => {c.role='alpha';});
 s.runId ??= crypto.randomUUID(); s.factories=factoryRoster(s); ensureFighters(s); ensureSiege(s); checkOverrun(s);
}
export function timeLabel(s:Campaign) { const h=Math.floor(s.hour)%24,m=Math.floor((s.hour%1)*60); return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`; }
export function event(s:Campaign,text:string) { s.log.unshift({id:crypto.randomUUID(),text,time:timeLabel(s)}); s.log=s.log.slice(0,30); }
function checkOverrun(s:Campaign,at=Date.now()) {
 if (s.health<=0 && !s.overrunAt) { s.health=0; s.overrunAt=at; s.captains.forEach(c => c.active=false); event(s,'The ALPHA ship was destroyed. The invasion is over.'); }
}
function hurtResident(s:Campaign,id:string,damage:number) {
 const resident=residentRoster(s).find(r => r.id===id); if (!resident || resident.hp<=0) return;
 const c=s.captains.find(c => c.id===resident.captain)!; const hp=Math.max(0,resident.hp-damage);
 if (resident.helper<0) { c.hp=hp; if (!hp) c.active=false; }
 else { c.subagentHealth ??= Array(c.subagents).fill(ALPHA_HEALTH); c.subagentHealth[resident.helper]=hp; }
 if (!hp) event(s,`${resident.name} ALPHA destroyed. Resume its chat to deploy it again.`);
}
function hurtFighters(s:Campaign,hits:Map<number,number>) {
 let dead=0;
 s.fighters=s.fighters!.filter(f => {f.hp=Math.max(0,f.hp-(hits.get(f.id)||0)); if (!f.hp) {dead++;return false;} return true;});
 s.troops=Math.max(0,s.troops-dead); if (dead) event(s,`${dead} battle bot${dead===1?'':'s'} destroyed.`);
}
function hurtWall(s:Campaign,id:number,damage:number) {
 const siege=ensureSiege(s),old=siege.walls[id]; siege.walls[id]=Math.max(0,old-damage);
 if (!siege.walls[id]) {
  siege.infiltrated=true;
  if (old>0 && !siege.breached![id]) {s.defense=Math.max(0,s.defense-3);event(s,`Shield section ${id+1} breached. Enemies can reach the factories.`);}
  siege.breached![id]=true;
 }
}
function hurtFactory(s:Campaign,id:string,damage:number) {
 const factory=s.factories!.find(f => f.id===id); if (!factory || factory.hp<=0) return;
 factory.hp=Math.max(0,factory.hp-damage);
 if (!factory.hp) {factory.progress=0;event(s,'A battle bot factory was destroyed. Its ALPHA must rebuild it.');}
}
function repairBarricades(s:Campaign,amount:number) {
 const siege=ensureSiege(s),walls=siege.walls;
 while (amount>0) { const weakest=walls.indexOf(Math.min(...walls)); if (walls[weakest]>=WALL_HEALTH) break; const repair=Math.min(amount,WALL_HEALTH-walls[weakest]); walls[weakest]+=repair;amount-=repair;if(siege.breached![weakest]&&walls[weakest]>=WALL_HEALTH/4){siege.breached![weakest]=false;event(s,`Shield section ${weakest+1} repaired. The breach is closed.`);} }
}
function workRate(s:Campaign,ownerId:string,at:number) {
 if (s.overrunAt) return 0;
 const resident=residentRoster(s).find(r => r.id===ownerId); if (!resident || resident.hp<=0) return 0;
 const c=s.captains.find(c => c.id===resident.captain)!;
 const working=c.source==='live' ? c.status==='working' && (c.liveUntil || 0)>at : c.active;
 return working ? ALPHA_BUILD_RATE*(1+Math.min(c.minutes/120,.5)) : 0;
}
export function alphaWorking(s:Campaign,residentId:string,at=Date.now()) { return workRate(s,residentId,at)>0; }
export function rate(c:Captain,at=Date.now()) { return (c.hp ?? ALPHA_HEALTH)>0 && c.active && (c.source!=='live' || (c.liveUntil||0)>at) ? ALPHA_BUILD_RATE*(1+Math.min(c.minutes/120,.5)) : 0; }
function manufacture(s:Campaign,f:Factory,hours:number) {
 const amount=factoryRate(s,f)*hours; if (!amount) return;
 f.produced+=amount; s.recruited+=amount; s.troops+=amount;
 const captain=s.captains.find(c => f.ownerId===c.id || f.ownerId.startsWith(`${c.id}/sub/`)); if (captain) captain.recruited+=amount;
 while (s.fighters!.length<Math.floor(s.troops)) s.fighters!.push({id:s.fighterNext!++,hp:FIGHTER_HEALTH,factoryId:f.id});
}
function advanceFactories(s:Campaign,hours:number,at:number) {
 let workers=0;
 for (const factory of s.factories!) {
  const build=workRate(s,factory.ownerId,at),before=factory.progress;
  let productionHours=hours;
  if (build>0) {
   workers++;
   if (factory.hp<=0) {factory.progress=0;factory.hp=FACTORY_HEALTH/4;event(s,'An ALPHA started rebuilding its battle bot factory.');}
   if (factory.progress<CONSTRUCTION_COST) {
    productionHours=Math.max(0,hours-(CONSTRUCTION_COST-factory.progress)/build);
    factory.progress=Math.min(CONSTRUCTION_COST,factory.progress+build*hours);
    factory.hp=Math.min(FACTORY_HEALTH,Math.max(factory.hp,FACTORY_HEALTH/4+FACTORY_HEALTH*.75*factory.progress/CONSTRUCTION_COST));
    if (factory.progress>=CONSTRUCTION_COST && before<CONSTRUCTION_COST) event(s,'Battle bot factory online. Autonomous production started.');
   } else factory.hp=Math.min(FACTORY_HEALTH,factory.hp+build*.5*hours);
  }
  manufacture(s,factory,productionHours);
 }
 repairBarricades(s,workers*ALPHA_BUILD_RATE*.5*hours);
 s.health=Math.min(100,s.health+workers*3*hours);
 s.defense=Math.min(100,s.defense+workers*.5*hours);
 s.worked+=workers*hours*60;
 s.captains.forEach(c => {if (workRate(s,c.id,at)>0) c.minutes+=hours*60;});
}
// Saved simulations keep fighting after a visual-combat lease expires, including time spent offline.
function advanceSiege(s:Campaign,hours:number,at:number) {
 const siege=ensureSiege(s); siege.elapsed+=hours*3600;
 if (at<(s.combatUntil || 0) || siege.elapsed<60) return;
 const minutes=hours*60,horde=hordeSize(s),coverage=Math.min(1,s.troops/Math.max(1,siege.population));
 siege.fighterCredit+=horde*.012*(1-s.defense/200)*minutes;
 let attacks=Math.floor(siege.fighterCredit); siege.fighterCredit-=attacks;
 const hits=new Map<number,number>(); attacks=Math.min(attacks,s.fighters!.reduce((n,f) => n+f.hp,0));
 while (attacks>0 && s.fighters!.length) {
  const f=s.fighters![siege.fighterCursor++%s.fighters!.length],damage=Math.min(attacks,f.hp-(hits.get(f.id)||0));
  if (damage>0) {hits.set(f.id,(hits.get(f.id)||0)+damage);attacks-=damage;}
 }
 hurtFighters(s,hits);
 siege.wallCredit+=horde*(.025*(1-coverage)**2+.0008*(siege.elapsed/7200))*minutes;
 const wallHits=Math.floor(siege.wallCredit); siege.wallCredit-=wallHits;
 if (wallHits) {const section=Math.floor(siege.elapsed/240)%WALL_SECTIONS;hurtWall(s,section,wallHits);}
 const breaches=barricadeHealth(s).filter(hp => hp<=0).length;
 if (breaches) {
  siege.factoryCredit=(siege.factoryCredit || 0)+horde*.008*breaches/WALL_SECTIONS*minutes;
  let factoryHits=Math.floor(siege.factoryCredit); siege.factoryCredit-=factoryHits;
  while (factoryHits-->0) {const factories=s.factories!.filter(f => f.hp>0);if (!factories.length) break;const f=factories[(siege.factoryCursor || 0)%factories.length];siege.factoryCursor=(siege.factoryCursor || 0)+1;hurtFactory(s,f.id,1);}
  siege.residentCredit+=horde*.003*breaches/WALL_SECTIONS*minutes;
  let residentHits=Math.floor(siege.residentCredit);siege.residentCredit-=residentHits;
  while (residentHits-->0) {const residents=residentRoster(s).filter(r => r.hp>0);if (!residents.length) break;hurtResident(s,residents[siege.residentCursor++%residents.length].id,1);}
  s.health=Math.max(0,s.health-horde*.005*breaches/WALL_SECTIONS*(.25+1-coverage)*minutes);
 }
 checkOverrun(s,at);
}

// Retained as a migration view for older saved campaigns; ALPHAs now build their own factories.
export const townPlans = [{name:'ALPHA ship',kind:'ship',x:0,z:0,benefit:'Deploys ALPHAs while its hull survives.'}] as const;
export function townState(s:Campaign) { return s.town || {built:1,progress:0}; }
export function initialCampaign(now=Date.now()):Campaign {
 const s:Campaign={day:1,hour:9,troops:24,defense:28,health:100,territory:0,capture:0,siege:0,recruited:0,worked:0,updatedAt:now,report:null,runId:crypto.randomUUID(),captains:[
  {id:'alpha',name:'Atlas',project:'Work · API refactor',tool:'Claude Code',role:'alpha',active:false,subagents:2,minutes:0,recruited:0,hp:ALPHA_HEALTH},
  {id:'bravo',name:'Ember',project:'Personal · Portfolio',tool:'Codex',role:'alpha',active:false,subagents:0,minutes:0,recruited:0,hp:ALPHA_HEALTH},
  {id:'charlie',name:'Scout',project:'Work · Test coverage',tool:'Codex',role:'alpha',active:false,subagents:1,minutes:0,recruited:0,hp:ALPHA_HEALTH},
 ],log:[{id:'welcome',text:'ALPHA ship landed. Start working to build factories and defend the planet.',time:'09:00'}]};
 s.factories=factoryRoster(s);return s;
}
export function advance(s:Campaign,hours:number) {
 if (!Number.isFinite(hours) || hours<0) throw new Error('Invalid simulation duration.');
 ensureCampaign(s); const startAt=s.updatedAt;
 if (s.overrunAt) {s.updatedAt=Date.now();return s;}
 for (let h=0;h<hours;) {
  const at=Math.round(startAt+h*3600000),leases=s.captains.filter(c => c.source==='live' && (c.liveUntil || 0)>at).map(c => (c.liveUntil!-at)/3600000);
  const dt=Math.min(1/60,hours-h,...leases,...((s.combatUntil || 0)>at ? [(s.combatUntil!-at)/3600000] : []));
  advanceFactories(s,dt,at);advanceSiege(s,dt,at);
  s.hour+=dt; if (s.hour>=24) {s.hour-=24;s.day++;} h+=dt;if (s.overrunAt) break;
 }
 ensureFighters(s);s.updatedAt=Date.now();s.captains.forEach(c => {if (c.source==='live' && (c.liveUntil || 0)<=s.updatedAt) c.active=false;});return s;
}
export type Action = {type:'toggle';id:string} | {type:'subagents';id:string;count:number} | {type:'add';name:string;project:string;tool:string} | {type:'advance'} | {type:'night'} | {type:'dismiss'} | {type:'sync';agents:AgentSnapshot[]} | {type:'demo'} | {type:'restart'} | {type:'combat';batchId:string;runId?:string;hits:{id:number;damage:number}[];walls?:{id:number;damage:number}[];residents?:{id:string;damage:number}[];factories?:{id:string;damage:number}[];shipDamage?:number;townDamage?:number;visual?:boolean};
function revive(c:Captain) {c.hp=ALPHA_HEALTH;c.subagentHealth=Array(Math.max(c.subagents,c.subagentHealth?.length || 0)).fill(ALPHA_HEALTH);}
function remember(s:Campaign,c:Captain,status=c.status || 'idle') {s.alphaMemory ??= {};s.alphaMemory[c.id]={hp:c.hp ?? ALPHA_HEALTH,subagentHealth:c.subagentHealth?.slice() || [],status,minutes:c.minutes,recruited:c.recruited};}
export function apply(s:Campaign,a:Action):Campaign {
 ensureCampaign(s);
 if (a.type==='restart') {
  const fresh=initialCampaign();fresh.captains=s.captains.map(c => ({...c,role:'alpha',hp:ALPHA_HEALTH,subagentHealth:Array(c.subagents).fill(ALPHA_HEALTH),active:false,status:'idle',minutes:0,recruited:0,liveUntil:0}));
  fresh.factories=factoryRoster({...fresh,factories:[]});fresh.liveMode=s.liveMode;
  fresh.manualCaptains=s.manualCaptains?.map(c => ({...c,role:'alpha',hp:ALPHA_HEALTH,subagentHealth:Array(c.subagents).fill(ALPHA_HEALTH),active:false,minutes:0,recruited:0}));return fresh;
 }
 if (s.overrunAt && !['sync','combat','dismiss'].includes(a.type)) throw new Error('The ALPHA ship was destroyed. Restart the invasion to continue.');
 const c='id' in a ? s.captains.find(c => c.id===a.id) : undefined;
 if ('id' in a && !c) throw new Error('ALPHA not found.');
 switch (a.type) {
 case 'combat': {
  if (a.runId!==undefined && a.runId!==s.runId) break;
  if (typeof a.batchId!=='string' || !a.batchId.length || a.batchId.length>80) throw new Error('Invalid combat batch.');
  if (s.combatBatches?.includes(a.batchId)) break;
  if (!Array.isArray(a.hits) || a.hits.length>2000 || a.hits.some(h => !h || !Number.isInteger(h.id) || h.id<0 || !Number.isInteger(h.damage) || h.damage<1 || h.damage>FIGHTER_HEALTH) || new Set(a.hits.map(h => h.id)).size!==a.hits.length) throw new Error('Invalid combat damage.');
  const walls=a.walls || [],residents=a.residents || [],factories=a.factories || [],shipDamage=a.shipDamage ?? a.townDamage ?? 0;
  if (!Array.isArray(walls) || walls.length>WALL_SECTIONS || walls.some(h => !h || !Number.isInteger(h.id) || h.id<0 || h.id>=WALL_SECTIONS || !Number.isInteger(h.damage) || h.damage<1 || h.damage>WALL_HEALTH) || new Set(walls.map(h => h.id)).size!==walls.length) throw new Error('Invalid shield damage.');
  if (!Array.isArray(residents) || residents.length>216 || residents.some(h => !h || typeof h.id!=='string' || !Number.isInteger(h.damage) || h.damage<1 || h.damage>ALPHA_HEALTH) || new Set(residents.map(h => h.id)).size!==residents.length) throw new Error('Invalid ALPHA damage.');
  if (!Array.isArray(factories) || factories.length>1000 || factories.some(h => !h || typeof h.id!=='string' || !Number.isInteger(h.damage) || h.damage<1 || h.damage>FACTORY_HEALTH) || new Set(factories.map(h => h.id)).size!==factories.length) throw new Error('Invalid factory damage.');
  if (!Number.isFinite(shipDamage) || shipDamage<0 || shipDamage>100) throw new Error('Invalid ship damage.');
  s.combatBatches=[...(s.combatBatches || []),a.batchId].slice(-100);
  if (s.overrunAt) break;
  if (a.visual===true) s.combatUntil=Date.now()+5000;
  hurtFighters(s,new Map(a.hits.map(h => [h.id,h.damage])));walls.forEach(h => hurtWall(s,h.id,h.damage));
  if (ensureSiege(s).infiltrated || barricadeHealth(s).some(hp => hp<=0)) {
   residents.forEach(h => hurtResident(s,h.id,h.damage));factories.forEach(h => hurtFactory(s,h.id,h.damage));s.health=Math.max(0,s.health-shipDamage);
  }
  checkOverrun(s);break;
 }
 case 'toggle':
  if (c!.source==='live') throw new Error('Live ALPHAs follow their coding session.');
  c!.active=!c!.active;if (c!.active) revive(c!);event(s,`${c!.name} ${c!.active?'is working. Its ALPHAs are building and repairing factories.':'is paused. Completed factories keep producing battle bots.'}`);break;
 case 'subagents':
  if (c!.source==='live') throw new Error('Sub-agents are detected from the coding session.');
  if (!Number.isInteger(a.count) || a.count<0 || a.count>8) throw new Error('Use 0–8 sub-agents.');c!.subagents=a.count;break;
 case 'add':
  if (s.liveMode) throw new Error('Use demo mode to add manual ALPHAs.');
  if (!a.name?.trim() || a.name.length>40 || !a.project?.trim() || a.project.length>90 || !['Codex','Claude Code','Other'].includes(a.tool) || s.captains.length>=12) throw new Error('Enter an ALPHA and project (maximum 12 chats).');
  s.captains.push({id:crypto.randomUUID(),name:a.name.trim(),project:a.project.trim(),tool:a.tool,role:'alpha',active:true,hp:ALPHA_HEALTH,subagents:0,minutes:0,recruited:0});event(s,`${a.name.trim()} ALPHA deployed from the ship.`);break;
 case 'advance':
  if (s.liveMode) throw new Error('Live agents earn progress in real time.');s.combatUntil=0;advance(s,1);event(s,'One simulated hour elapsed.');break;
 case 'night': {
  s.captains.forEach(c => {c.active=false;c.status='idle';});const troops=s.troops,health=s.health,defense=s.defense;s.combatUntil=0;advance(s,8);
  s.report={troopsLost:Math.max(0,Math.round(troops-s.troops)),sectorsLost:0,healthLost:Math.round(health-s.health),defense:Math.round(s.defense),defenseLost:Math.round(defense-s.defense),day:s.day};event(s,s.overrunAt?'The overnight invasion destroyed the ALPHA ship.':'Night watch complete. Resume work to repair and rebuild factories.');break;
 }
 case 'dismiss':s.report=null;break;
 case 'sync': {
  if (!Array.isArray(a.agents) || a.agents.length>24) throw new Error('Invalid agent snapshot.');
  const seen=new Set<string>();
  const agents=a.agents.map(agent => {
   if (!agent || typeof agent.id!=='string' || !agent.id.length || agent.id.length>150 || seen.has(agent.id) || typeof agent.name!=='string' || !agent.name.trim() || agent.name.length>120 || typeof agent.project!=='string' || agent.project.length>90 || !['Codex','Claude Code'].includes(agent.tool) || !['working','waiting','idle'].includes(agent.status) || !Number.isInteger(agent.subagents) || agent.subagents<0 || agent.subagents>8) throw new Error('Invalid agent metadata.');
   seen.add(agent.id);const openUrl=agent.openUrl || '';
   if (openUrl && !/^codex:\/\/threads\/[a-f0-9-]{36}$/i.test(openUrl) && !/^claude:\/\/claude\.ai\/epitaxy\/local_[a-f0-9-]+$/i.test(openUrl)) throw new Error('Invalid conversation link.');return {...agent,openUrl};
  });
  if (!s.liveMode) {s.manualCaptains=s.captains.map(c => ({...c,active:false}));event(s,'Local coding chats connected. Each agent deploys an ALPHA.');}
  const old=new Map(s.captains.map(c => [c.id,c]));
  s.captains.forEach(c => remember(s,c,seen.has(c.id) ? c.status || 'idle' : 'idle'));s.liveMode=true;
  s.captains=agents.map(agent => {
   const previous=old.get(agent.id),memory=s.alphaMemory?.[agent.id];
   const captain:Captain={id:agent.id,name:agent.name.trim(),project:agent.project,tool:agent.tool,role:'alpha',minutes:previous?.minutes ?? memory?.minutes ?? 0,recruited:previous?.recruited ?? memory?.recruited ?? 0,hp:previous?.hp ?? memory?.hp ?? ALPHA_HEALTH,subagentHealth:previous?.subagentHealth?.slice() ?? memory?.subagentHealth.slice(),source:'live',status:agent.status,active:!s.overrunAt && agent.status==='working',subagents:agent.subagents,openUrl:agent.openUrl,liveUntil:Date.now()+25000};
   const previousStatus=previous?.status ?? memory?.status;
   if (!s.overrunAt && agent.status==='working' && previousStatus!=='working') revive(captain);
   if (captain.hp===0) captain.active=false;
   if (s.overrunAt && !previous && !memory) {captain.hp=0;captain.subagentHealth=Array(captain.subagents).fill(0);}
   remember(s,captain);return captain;
  });break;
 }
 case 'demo':s.captains=s.manualCaptains || initialCampaign().captains;s.manualCaptains=undefined;s.liveMode=false;event(s,'Demo mode enabled. Start or pause ALPHA chats manually.');break;
 default:throw new Error('Unknown command.');
 }
 ensureCampaign(s);return s;
}
