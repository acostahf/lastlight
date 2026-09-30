export type AgentStatus='working'|'waiting'|'idle';
export type AgentSnapshot={id:string;name:string;project:string;tool:string;status:AgentStatus;subagents:number;openUrl?:string};
export type Captain = { id:string; name:string; project:string; tool:string; role:'frontline'|'defense'; active:boolean; subagents:number; minutes:number; recruited:number; source?:'live'; status?:AgentStatus; liveUntil?:number; openUrl?:string };
export type Fighter={id:number;hp:number};
export const FIGHTER_HEALTH=3;
export type Campaign = { day:number; hour:number; troops:number; defense:number; health:number; territory:number; capture:number; siege:number; recruited:number; worked:number; updatedAt:number; captains:Captain[]; fighters?:Fighter[];fighterNext?:number;combatBatches?:string[]; town?:{built:number;progress:number}; liveMode?:boolean; manualCaptains?:Captain[]; log:{id:string; text:string; time:string}[]; report:null|{troopsLost:number; sectorsLost:number; healthLost:number; defense:number; day:number;defenseLost?:number} };
export function fighterRoster(s:Campaign):Fighter[]{return s.fighters||Array.from({length:Math.max(0,Math.floor(s.troops))},(_,id)=>({id,hp:FIGHTER_HEALTH}));}
function ensureFighters(s:Campaign){
 if(!s.fighters){s.fighters=fighterRoster(s);s.fighterNext=s.fighters.length;}
 const count=Math.max(0,Math.floor(s.troops));
 s.fighterNext=s.fighters.reduce((next,f)=>Math.max(next,f.id+1),s.fighterNext||0);
 if(s.fighters.length>count)s.fighters=s.fighters.slice(0,count);
 while(s.fighters.length<count)s.fighters.push({id:s.fighterNext++,hp:FIGHTER_HEALTH});
 return s.fighters;
}
export const townPlans=[
 {name:'Survivor shelter',kind:'shelter',x:-3.6,z:-2.7,benefit:'A safe place for the people holding the town.'},
 {name:'Supply store',kind:'store',x:3.3,z:-2.1,benefit:'Keep provisions and ammunition protected.'},
 {name:'Workshop',kind:'workshop',x:-3.8,z:2.1,benefit:'Repair weapons and reinforce the barricades.'},
 {name:'Water tower',kind:'water',x:2.7,z:2.6,benefit:'A protected clean-water reserve.'},
 {name:'Field clinic',kind:'clinic',x:-.7,z:-5.3,benefit:'A place to treat the injured and recover.'},
 {name:'Food garden',kind:'garden',x:5,z:-4.6,benefit:'Grow food within the protected perimeter.'},
 {name:'Community kitchen',kind:'kitchen',x:.6,z:5.2,benefit:'Feed the people defending the town.'},
 {name:'Barracks',kind:'barracks',x:-5.9,z:-.2,benefit:'Shelter and supplies for the fighting force.'},
 {name:'Watch post',kind:'watch',x:6,z:.2,benefit:'Spot incoming zombies before they reach home.'},
 {name:'Generator shed',kind:'generator',x:-4.8,z:-5.1,benefit:'Keep lights and essential equipment running.'},
 {name:'Second shelter',kind:'shelter',x:5.2,z:4.4,benefit:'More room for survivors to rest safely.'},
 {name:'Reserve depot',kind:'store',x:-3.7,z:5.3,benefit:'Build a reserve for the next siege.'},
] as const;
export const CONSTRUCTION_COST=12;
export function townState(s:Campaign){return s.town||{built:Math.max(4,Math.min(townPlans.length,Math.floor(s.territory))),progress:0};}
function ensureTown(s:Campaign){if(!s.town){s.town=townState(s);s.log=s.log.filter(l=>!/sector|reclaimed|perimeter is expanding/i.test(l.text));}return s.town;}
export function initialCampaign(now=Date.now()):Campaign {return {day:1,hour:9,troops:48,defense:28,health:86,territory:4,capture:7,siege:0,recruited:0,worked:0,updatedAt:now,report:null,town:{built:4,progress:0},captains:[{id:'alpha',name:'Atlas',project:'Work · API refactor',tool:'Claude Code',role:'frontline',active:false,subagents:2,minutes:0,recruited:0},{id:'bravo',name:'Ember',project:'Personal · Portfolio',tool:'Codex',role:'defense',active:false,subagents:0,minutes:0,recruited:0},{id:'charlie',name:'Scout',project:'Work · Test coverage',tool:'Codex',role:'frontline',active:false,subagents:1,minutes:0,recruited:0}],log:[{id:'welcome',text:'Command established. Start a captain to reinforce the perimeter.',time:'09:00'}]};}
export const FRONTLINE_RATE=120;
export const DEFENSE_RATE=6;
export function rate(c:Captain,at=Date.now()) {return c.active&&(c.source!=='live'||(c.liveUntil||0)>at)?(c.role==='frontline'?FRONTLINE_RATE:DEFENSE_RATE)*(1+Math.min(c.minutes/120,0.5))*(1+c.subagents*.25):0;}
export function timeLabel(s:Campaign){const h=Math.floor(s.hour)%24,m=Math.floor((s.hour%1)*60);return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;}
export function event(s:Campaign,text:string){s.log.unshift({id:crypto.randomUUID(),text,time:timeLabel(s)});s.log=s.log.slice(0,30);}
export function advance(s:Campaign,hours:number){
 ensureFighters(s);const town=ensureTown(s),startAt=s.updatedAt; for(let h=0;h<hours;){const now=Math.round(startAt+h*3600000),leases=s.captains.filter(c=>c.source==='live'&&(c.liveUntil||0)>now).map(c=>((c.liveUntil||0)-now)/3600000),dt=Math.min(1/60,hours-h,...leases),front=s.captains.filter(c=>c.role==='frontline').reduce((a,c)=>a+rate(c,now),0),build=s.captains.filter(c=>c.role==='defense').reduce((a,c)=>a+rate(c,now)*.8,0);const pressure=.8+town.built*.15;
 s.troops=Math.max(0,s.troops+front*dt);s.recruited+=front*dt;s.defense=Math.min(100,s.defense+build*dt);s.health=Math.max(20,Math.min(100,s.health+build*dt*.7-(s.troops<8?pressure*dt:0)));if(town.built<townPlans.length){town.progress+=build*dt*30;while(town.progress>=CONSTRUCTION_COST&&town.built<townPlans.length){town.progress-=CONSTRUCTION_COST;event(s,`${townPlans[town.built].name} completed. The town is better prepared for the siege.`);town.built++;s.defense=Math.min(100,s.defense+3);s.health=Math.min(100,s.health+4);}if(town.built===townPlans.length)town.progress=0;}
 s.siege=s.troops<5?s.siege+dt:Math.max(0,s.siege-dt); s.worked+=s.captains.filter(c=>rate(c,now)>0).length*dt*60;s.captains.forEach(c=>{if(rate(c,now)>0){c.recruited+=rate(c,now)*dt;c.minutes+=dt*60;}});s.hour+=dt;if(s.hour>=24){s.hour-=24;s.day++;}h+=dt;}
 ensureFighters(s);s.updatedAt=Date.now();s.captains.forEach(c=>{if(c.source==='live'&&(c.liveUntil||0)<=s.updatedAt)c.active=false;});return s;
}
export type Action={type:'toggle';id:string}|{type:'role';id:string;role:'frontline'|'defense'}|{type:'subagents';id:string;count:number}|{type:'add';name:string;project:string;tool:string;role:'frontline'|'defense'}|{type:'advance'}|{type:'night'}|{type:'dismiss'}|{type:'sync';agents:AgentSnapshot[]}|{type:'demo'}|{type:'combat';batchId:string;hits:{id:number;damage:number}[]};
export function apply(s:Campaign,a:Action):Campaign {ensureTown(s);ensureFighters(s);const c='id'in a?s.captains.find(c=>c.id===a.id):undefined;if('id'in a&&!c)throw new Error('Captain not found.');switch(a.type){case'combat':{
 if(typeof a.batchId!=='string'||!a.batchId.length||a.batchId.length>80)throw new Error('Invalid combat batch.');
 if(s.combatBatches?.includes(a.batchId))break;
 if(!Array.isArray(a.hits)||a.hits.length>2000||a.hits.some(h=>!h||!Number.isInteger(h.id)||h.id<0||!Number.isInteger(h.damage)||h.damage<1||h.damage>3)||new Set(a.hits.map(h=>h.id)).size!==a.hits.length)throw new Error('Invalid combat damage.');
 const hits=new Map(a.hits.map(h=>[h.id,h.damage]));let dead=0;
 s.fighters=s.fighters!.filter(f=>{f.hp=Math.max(0,f.hp-(hits.get(f.id)||0));if(f.hp===0){dead++;return false;}return true;});
 s.combatBatches=[...(s.combatBatches||[]),a.batchId].slice(-100);s.troops=Math.max(0,s.troops-dead);if(dead)event(s,`${dead} fighter${dead===1?'':'s'} fell in combat.`);break;
 }case'toggle':if(c!.source==='live')throw new Error('Live captains follow their coding session.');c!.active=!c!.active;event(s,`${c!.name} ${c!.active?'is working. Reinforcements are underway.':'is paused. Recruitment has stopped.'}`);break;case'role':if(!['frontline','defense'].includes(a.role))throw new Error('Choose a valid assignment.');c!.role=a.role;event(s,`${c!.name} assigned to ${a.role==='defense'?'home base defenses':'the frontline'}.`);break;case'subagents':if(c!.source==='live')throw new Error('Sub-agents are detected from the coding session.');if(!Number.isInteger(a.count)||a.count<0||a.count>8)throw new Error('Use 0–8 sub-agents.');c!.subagents=a.count;break;case'add':if(s.liveMode)throw new Error('Use demo mode to add manual captains.');if(!a.name?.trim()||a.name.length>40||!a.project?.trim()||a.project.length>90||!['Codex','Claude Code','Other'].includes(a.tool)||!['frontline','defense'].includes(a.role)||s.captains.length>=12)throw new Error('Enter a captain and project (maximum 12 captains).');s.captains.push({id:crypto.randomUUID(),name:a.name.trim(),project:a.project.trim(),tool:a.tool,role:a.role,active:true,subagents:0,minutes:0,recruited:0});event(s,`${a.name.trim()} has joined the command.`);break;case'advance':if(s.liveMode)throw new Error('Live agents earn progress in real time.');advance(s,1);event(s,'One simulated hour elapsed.');break;case'night':{s.captains.forEach(c=>c.active=false);const t=s.troops,h=s.health,d=s.defense;const loss=Math.ceil(16+townState(s).built*2-s.defense*.2);s.troops=Math.max(0,s.troops-Math.max(5,loss));s.health=Math.max(20,s.health-Math.max(2,18-s.defense*.15));s.defense=Math.max(0,s.defense-4);s.day++;s.hour=7;s.updatedAt=Date.now();s.report={troopsLost:Math.round(t-s.troops),sectorsLost:0,healthLost:Math.round(h-s.health),defense:Math.round(s.defense),defenseLost:Math.round(d-s.defense),day:s.day};event(s,'Night watch complete. Repair the barricades and keep building.');break;}case'dismiss':s.report=null;break;case'sync':{
 if(!Array.isArray(a.agents)||a.agents.length>24)throw new Error('Invalid agent snapshot.');
 const seen=new Set<string>();const agents=a.agents.map(agent=>{if(!agent||typeof agent.id!=='string'||!agent.id.length||agent.id.length>150||seen.has(agent.id)||typeof agent.name!=='string'||!agent.name.trim()||agent.name.length>120||typeof agent.project!=='string'||agent.project.length>90||!['Codex','Claude Code'].includes(agent.tool)||!['working','waiting','idle'].includes(agent.status)||!Number.isInteger(agent.subagents)||agent.subagents<0||agent.subagents>8)throw new Error('Invalid agent metadata.');seen.add(agent.id);const openUrl=agent.openUrl||'';if(openUrl&&!/^codex:\/\/threads\/[a-f0-9-]{36}$/i.test(openUrl)&&!/^claude:\/\/claude\.ai\/epitaxy\/local_[a-f0-9-]+$/i.test(openUrl))throw new Error('Invalid conversation link.');return {...agent,openUrl};});
 if(!s.liveMode){s.manualCaptains=s.captains.map(c=>({...c,active:false}));event(s,'Local coding sessions connected. Captains now follow your agents.');}
 const old=new Map(s.captains.map(c=>[c.id,c]));s.liveMode=true;s.captains=agents.map((agent,i)=>({id:agent.id,name:agent.name.trim(),project:agent.project,tool:agent.tool,role:old.get(agent.id)?.role||(i===1?'defense':'frontline'),minutes:old.get(agent.id)?.minutes||0,recruited:old.get(agent.id)?.recruited||0,source:'live',status:agent.status,active:agent.status==='working',subagents:agent.subagents,openUrl:agent.openUrl,liveUntil:Date.now()+25000}));
 break;}case'demo':s.captains=s.manualCaptains||initialCampaign().captains;s.manualCaptains=undefined;s.liveMode=false;event(s,'Demo mode enabled. Captains are manually controlled.');break;default:throw new Error('Unknown command.');}ensureFighters(s);return s;}
