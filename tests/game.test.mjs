import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync(new URL('../lib/game.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {initialCampaign,apply,advance,rate,alphaWorking,barricadeHealth,factoryRoster,factoryRate,residentRoster,fighterRoster,hordeSize,siegeState,ALPHA_HEALTH,FACTORY_HEALTH,FIGHTER_HEALTH,CONSTRUCTION_COST,ALPHA_BUILD_RATE,BATTLE_BOT_RATE,WALL_HEALTH}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
function peaceful(){const s=initialCampaign();s.combatUntil=s.updatedAt+24*3600000;return s;}
function single(){const s=peaceful();s.captains=s.captains.slice(0,1);s.captains[0].subagents=0;s.factories=[];return s;}
function snapshot(id='live',status='working',subagents=0){return {id,name:'Working chat',project:'Bot Invasion',tool:'Codex',status,subagents};}
function breach(s){apply(s,{type:'combat',batchId:crypto.randomUUID(),hits:[],walls:[{id:0,damage:WALL_HEALTH}]});}

test('main agents and each subagent are one ALPHA with their own stable factory',()=>{
 const s=initialCampaign(),residents=residentRoster(s),factories=factoryRoster(s);
 assert.equal(residents.length,6);assert.ok(residents.every(r=>r.role==='alpha'&&r.hp===ALPHA_HEALTH));
 assert.equal(new Set(factories.map(f=>f.ownerId)).size,6);assert.deepEqual(factories.map(f=>f.ownerId),residents.map(r=>r.id));
 assert.ok(factories.every(f=>f.progress===0&&f.hp===FACTORY_HEALTH&&Math.hypot(f.x,f.z)<7));
 const positions=factories.map(f=>[f.id,f.x,f.z]);apply(s,{type:'subagents',id:s.captains[0].id,count:0});
 assert.deepEqual(factoryRoster(s).slice(0,6).map(f=>[f.id,f.x,f.z]),positions,'removed helper leaves its factory in place');
 apply(s,{type:'subagents',id:s.captains[0].id,count:3});
 assert.equal(factoryRoster(s).length,7);assert.deepEqual(factoryRoster(s).slice(0,6).map(f=>[f.id,f.x,f.z]),positions);
});

test('legacy campaigns migrate roles, fighters, damage and resident identities without mutating the pure view',()=>{
 const s=initialCampaign();delete s.factories;delete s.runId;s.captains[0].role='frontline';s.captains[1].role='defense';s.captains[0].hp=1;s.captains[0].subagentHealth=[0,2];
 const before=structuredClone(s);const factories=factoryRoster(s);assert.equal(factories.length,6);assert.deepEqual(s,before);
 const ids=residentRoster(s).map(r=>r.id),troops=s.troops;advance(s,0);
 assert.equal(s.troops,troops);assert.deepEqual(residentRoster(s).map(r=>r.id),ids);assert.deepEqual(residentRoster(s).slice(0,3).map(r=>r.hp),[1,0,2]);
 assert.ok(s.captains.every(c=>c.role==='alpha'));assert.equal(fighterRoster(s).length,troops);assert.equal(s.factories.length,6);assert.ok(s.runId);
});

test('working ALPHAs construct independent factories and never directly recruit fighters',()=>{
 const s=peaceful(),troops=s.troops;s.captains[0].active=true;s.captains[1].active=true;
 assert.equal(rate(s.captains[0]),ALPHA_BUILD_RATE);
 advance(s,1/60);assert.equal(s.troops,troops);assert.equal(s.recruited,0);
 const residents=residentRoster(s),factories=factoryRoster(s);
 assert.ok(factories.filter(f=>residents.find(r=>r.id===f.ownerId)?.captain==='alpha').every(f=>f.progress>0&&f.progress<CONSTRUCTION_COST));
 assert.ok(factories.filter(f=>f.ownerId.startsWith('charlie')).every(f=>f.progress===0));
 advance(s,5/60);assert.equal(s.factories.filter(f=>f.progress===CONSTRUCTION_COST).length,4);assert.ok(s.recruited>3);
 assert.ok(fighterRoster(s).filter(f=>f.id>=troops).every(f=>f.factoryId&&s.factories.some(factory=>factory.id===f.factoryId&&factory.progress===CONSTRUCTION_COST)));
});

test('complete factories manufacture independently after their owner pauses or dies',()=>{
 const s=single();advance(s,0);const f=s.factories[0];f.progress=CONSTRUCTION_COST;
 assert.equal(factoryRate(s,f),BATTLE_BOT_RATE);advance(s,.5);assert.ok(Math.abs(s.factories[0].produced-30)<1e-8);assert.equal(s.troops,54);
 breach(s);apply(s,{type:'combat',batchId:'owner-death',hits:[],residents:[{id:s.captains[0].id,damage:ALPHA_HEALTH}]});
 assert.equal(s.captains[0].hp,0);const old=s.recruited;advance(s,.1);assert.ok(s.recruited>old);assert.equal(factoryRate(s,s.factories[0]),BATTLE_BOT_RATE);
});

test('factory damage persists, stops production on destruction, and only a working ALPHA rebuilds it',()=>{
 const s=single();advance(s,0);let f=s.factories[0];f.progress=CONSTRUCTION_COST;breach(s);
 apply(s,{type:'combat',batchId:'factory-hit',hits:[],factories:[{id:f.id,damage:5}]});assert.equal(s.factories[0].hp,FACTORY_HEALTH-5);
 apply(s,{type:'combat',batchId:'factory-death',hits:[],factories:[{id:f.id,damage:FACTORY_HEALTH}]});f=s.factories[0];assert.equal(f.hp,0);assert.equal(f.progress,0);assert.equal(factoryRate(s,f),0);
 const production=s.recruited;advance(s,1/60);assert.equal(s.recruited,production);assert.equal(s.factories[0].hp,0);
 apply(s,{type:'toggle',id:s.captains[0].id});advance(s,1/60);assert.ok(s.factories[0].hp>0);assert.ok(s.factories[0].progress>0&&s.factories[0].progress<CONSTRUCTION_COST);assert.equal(s.recruited,production);
 advance(s,5/60);assert.equal(s.factories[0].progress,CONSTRUCTION_COST);assert.ok(s.recruited>production);
});

test('working ALPHAs repair factory and shield damage without auto-reviving a dead ALPHA',()=>{
 const s=single();advance(s,0);s.captains[0].active=true;s.factories[0].progress=CONSTRUCTION_COST;s.factories[0].hp=10;s.siegeState.walls[0]=10;s.health=80;
 advance(s,1/60);assert.ok(s.factories[0].hp>10);assert.ok(s.siegeState.walls[0]>10);assert.ok(s.health>80);
 s.captains[0].hp=0;const hp=s.factories[0].hp;advance(s,1/60);assert.equal(s.captains[0].hp,0);assert.equal(s.factories[0].hp,hp);
});

test('live work stops exactly at the detection lease while an existing factory keeps producing',()=>{
 const s=single();apply(s,{type:'sync',agents:[snapshot()]});s.factories=s.factories.filter(f=>f.ownerId==='live');s.updatedAt=Date.now();s.captains[0].liveUntil=s.updatedAt+25000;
 assert.equal(rate(s.captains[0],s.updatedAt+25000),0);advance(s,1);assert.ok(Math.abs(s.factories[0].progress-1)<1e-6);assert.equal(s.recruited,0);
 s.factories[0].progress=CONSTRUCTION_COST;s.captains[0].liveUntil=s.updatedAt-1;advance(s,1);assert.ok(Math.abs(s.recruited-60)<1e-6);
});

test('a dead live ALPHA revives on a work-status transition, never on repeated working polls',()=>{
 const s=peaceful();apply(s,{type:'sync',agents:[snapshot('live','working',1)]});breach(s);
 apply(s,{type:'combat',batchId:'alphas-dead',hits:[],residents:[{id:'live',damage:ALPHA_HEALTH},{id:'live/sub/0',damage:ALPHA_HEALTH}]});
 for(let i=0;i<3;i++)apply(s,{type:'sync',agents:[snapshot('live','working',1)]});
 assert.deepEqual(residentRoster(s).map(r=>r.hp),[0,0]);
 apply(s,{type:'sync',agents:[snapshot('live','waiting',1)]});assert.deepEqual(residentRoster(s).map(r=>r.hp),[0,0]);
 apply(s,{type:'sync',agents:[snapshot('live','working',1)]});assert.deepEqual(residentRoster(s).map(r=>r.hp),[ALPHA_HEALTH,ALPHA_HEALTH]);
});

test('disappearing dead chats retain their health; a new working chat deploys a fresh ALPHA',()=>{
 const s=peaceful();apply(s,{type:'sync',agents:[snapshot()]});breach(s);apply(s,{type:'combat',batchId:'disappearing',hits:[],residents:[{id:'live',damage:ALPHA_HEALTH}]});
 const factory=s.factories.find(f=>f.ownerId==='live');factory.progress=CONSTRUCTION_COST;const position=[factory.x,factory.z];
 apply(s,{type:'sync',agents:[]});assert.equal(s.alphaMemory.live.hp,0);assert.ok(s.factories.some(f=>f.ownerId==='live'));
 apply(s,{type:'sync',agents:[snapshot('live','idle'),snapshot('new','working')]});assert.equal(s.captains.find(c=>c.id==='live').hp,0);assert.equal(s.captains.find(c=>c.id==='new').hp,ALPHA_HEALTH);
 assert.deepEqual(s.factories.find(f=>f.ownerId==='live')&&[s.factories.find(f=>f.ownerId==='live').x,s.factories.find(f=>f.ownerId==='live').z],position);
 apply(s,{type:'sync',agents:[snapshot('live','working')]});assert.equal(s.captains[0].hp,ALPHA_HEALTH);
});

test('demo work toggle redeploys dead ALPHAs; new chats require no role assignment',()=>{
 const s=single();advance(s,0);s.captains[0].hp=0;s.captains[0].subagents=1;s.captains[0].subagentHealth=[0];
 apply(s,{type:'toggle',id:s.captains[0].id});assert.deepEqual(residentRoster(s).map(r=>r.hp),[ALPHA_HEALTH,ALPHA_HEALTH]);
 apply(s,{type:'add',name:'New chat',project:'Factory work',tool:'Codex'});const newAlpha=s.captains.at(-1);assert.equal(newAlpha.role,'alpha');assert.equal(newAlpha.active,true);assert.ok(s.factories.some(f=>f.ownerId===newAlpha.id));
 assert.throws(()=>apply(s,{type:'role',id:newAlpha.id,role:'defense'}),/Unknown command/);
});

test('shield breaches gate damage to ALPHAs, factories and the ship',()=>{
 const s=single();advance(s,0);const f=s.factories[0];
 apply(s,{type:'combat',batchId:'protected',hits:[],residents:[{id:s.captains[0].id,damage:3}],factories:[{id:f.id,damage:24}],shipDamage:100});
 assert.equal(s.health,100);assert.equal(s.captains[0].hp,3);assert.equal(s.factories[0].hp,24);
 apply(s,{type:'combat',batchId:'breach-and-hit',hits:[],walls:[{id:0,damage:24}],residents:[{id:s.captains[0].id,damage:1}],factories:[{id:f.id,damage:2}],shipDamage:5});
 assert.equal(s.health,95);assert.equal(s.captains[0].hp,2);assert.equal(s.factories[0].hp,22);
});

test('destroying the ship is terminal and restart ignores delayed combat from the old run',()=>{
 let s=single();advance(s,0);const runId=s.runId;breach(s);apply(s,{type:'combat',runId,batchId:'ship-dead',hits:[],shipDamage:100});
 assert.equal(s.health,0);assert.ok(s.overrunAt);assert.throws(()=>apply(s,{type:'toggle',id:s.captains[0].id}),/Restart/);
 apply(s,{type:'sync',agents:[snapshot('new','working')]});assert.equal(s.captains[0].hp,0);assert.equal(s.captains[0].active,false);assert.equal(factoryRate(s,s.factories[0]),0);
 s=apply(s,{type:'restart'});assert.equal(s.health,100);assert.equal(s.overrunAt,undefined);assert.notEqual(s.runId,runId);assert.equal(s.captains[0].hp,ALPHA_HEALTH);assert.ok(s.factories.every(f=>f.progress===0));
 const before=s.troops;apply(s,{type:'combat',runId,batchId:'old-queued',hits:[{id:0,damage:3}],shipDamage:100});assert.equal(s.troops,before);assert.equal(s.health,100);assert.ok(!s.combatBatches?.includes('old-queued'));
});

test('combat retries are idempotent and new manufactured fighters never reuse killed IDs or heal survivors',()=>{
 const s=single();advance(s,0);const [dead,wounded]=fighterRoster(s);const batch={type:'combat',batchId:'retry',hits:[{id:dead.id,damage:FIGHTER_HEALTH},{id:wounded.id,damage:1}]};
 apply(s,batch);apply(s,batch);assert.equal(s.troops,23);assert.equal(fighterRoster(s).find(f=>f.id===wounded.id).hp,2);
 s.factories[0].progress=CONSTRUCTION_COST;advance(s,1/60);assert.equal(fighterRoster(s).length,24);assert.equal(fighterRoster(s).some(f=>f.id===dead.id),false);assert.equal(fighterRoster(s).find(f=>f.id===wounded.id).hp,2);assert.equal(fighterRoster(s).at(-1).hp,FIGHTER_HEALTH);
});

test('invalid combat reports are rejected atomically',()=>{
 const s=single();advance(s,0);const before=structuredClone(s);
 assert.throws(()=>apply(s,{type:'combat',batchId:'bad',hits:[{id:0,damage:1}],factories:[{id:s.factories[0].id,damage:FACTORY_HEALTH+1}]}),/factory damage/);
 assert.deepEqual(s,before);
 assert.throws(()=>apply(s,{type:'combat',batchId:'dupe',hits:[{id:0,damage:1},{id:0,damage:1}]}),/combat damage/);
});

test('offline catch-up persists invasion pressure and unattended factories eventually fail',()=>{
 const s=initialCampaign();s.captains.forEach(c=>c.active=true);advance(s,1);const factories=s.factories.filter(f=>f.progress===CONSTRUCTION_COST).length;assert.equal(factories,6);assert.equal(s.health,100);
 s.captains.forEach(c=>c.active=false);const firstHorde=hordeSize(s),produced=s.recruited;advance(s,1);assert.ok(s.recruited>produced);assert.ok(hordeSize(s)>firstHorde);assert.ok(!s.overrunAt);
 advance(s,8);assert.equal(s.health,0);assert.ok(s.overrunAt);assert.ok(s.factories.some(f=>f.hp===0));assert.ok(residentRoster(s).some(r=>r.hp===0));
 const peak=hordeSize(s);s.troops=0;assert.ok(hordeSize(s)>=peak,'battle bot losses do not make the enemy weaker');
});

test('a visual combat lease suppresses duplicate catch-up only until it expires',()=>{
 const s=initialCampaign();advance(s,0);s.siegeState.elapsed=3600;
 apply(s,{type:'combat',batchId:'visual',hits:[],visual:true});const at=Date.now();s.updatedAt=at;s.combatUntil=at+5000;
 const troops=s.troops;advance(s,5/3600);assert.equal(s.troops,troops);
 s.updatedAt=at+5000;advance(s,1);assert.ok(s.troops<troops);assert.ok(siegeState(s).elapsed>=7200);
});

test('continued work sustains defense longer but cannot end the escalating invasion',()=>{
 const working=initialCampaign(),idle=initialCampaign();working.captains.forEach(c=>c.active=true);advance(working,3);advance(idle,3);
 assert.equal(working.health,100);assert.ok(working.troops>idle.troops);assert.ok(working.health>idle.health);advance(working,16);assert.equal(working.health,0);assert.ok(working.overrunAt);
});

test('living live helpers keep working independently after their parent ALPHA dies',()=>{
 const s=peaceful();apply(s,{type:'sync',agents:[snapshot('live','working',1)]});breach(s);apply(s,{type:'combat',batchId:'parent-only',hits:[],residents:[{id:'live',damage:ALPHA_HEALTH}]});
 assert.equal(alphaWorking(s,'live'),false);assert.equal(alphaWorking(s,'live/sub/0'),true);
 const main=s.factories.find(f=>f.ownerId==='live').progress,helper=s.factories.find(f=>f.ownerId==='live/sub/0').progress;
 advance(s,10/3600);assert.equal(s.factories.find(f=>f.ownerId==='live').progress,main);assert.ok(s.factories.find(f=>f.ownerId==='live/sub/0').progress>helper);
});

test('a shield breach stays open through partial repairs and closes at six health',()=>{
 const s=single();advance(s,0);breach(s);s.captains[0].active=true;advance(s,1/60);
 assert.ok(s.siegeState.walls[0]>0&&s.siegeState.walls[0]<WALL_HEALTH/4);assert.equal(barricadeHealth(s)[0],0);
 advance(s,5/60);assert.ok(s.siegeState.walls[0]>=WALL_HEALTH/4);assert.ok(barricadeHealth(s)[0]>0);
});

test('enemies already inside can damage structures after the breached shield is repaired',()=>{
 const s=single();advance(s,0);breach(s);s.captains[0].active=true;advance(s,6/60);assert.ok(barricadeHealth(s).every(hp=>hp>0));
 const before=s.health;apply(s,{type:'combat',batchId:'inside-after-repair',hits:[],shipDamage:4,residents:[{id:s.captains[0].id,damage:1}],factories:[{id:s.factories[0].id,damage:2}]});
 assert.equal(s.health,before-4);assert.equal(s.captains[0].hp,ALPHA_HEALTH-1);assert.equal(s.factories[0].hp,FACTORY_HEALTH-2);
});

test('invasion reinforcements grow with time even without additional chats or bots',()=>{
 const s=peaceful();advance(s,0);const first=hordeSize(s);advance(s,1);assert.ok(hordeSize(s)>first);assert.equal(s.troops,24);
});
