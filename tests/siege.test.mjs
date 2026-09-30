import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync(new URL('../lib/game.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {initialCampaign,advance,apply,hordeSize,townPopulation,siegeState,residentRoster,fighterRoster,FACTORY_HEALTH,ENEMY_ARRIVAL_GRACE}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const combat=(s,batchId,extra)=>apply(s,{type:'combat',runId:s.runId,batchId,hits:[],...extra});
test('roughly three enemies per fighter and builder, with limited visible reinforcements',()=>{
 const s=initialCampaign();assert.equal(hordeSize(s),3*townPopulation(s));advance(s,0);
 s.troops=99;advance(s,0);assert.equal(hordeSize(s),315);
 siegeState(s).elapsed=7200;assert.ok(hordeSize(s)>315&&hordeSize(s)<=347);
 siegeState(s).elapsed=720000;assert.equal(hordeSize(s),347);
 combat(s,'loss',{hits:[{id:fighterRoster(s)[0].id,damage:3}]});assert.equal(hordeSize(s),347);
});
test('direct ALPHA, factory and ship damage persists and retries do not double damage',()=>{
 let s=initialCampaign();advance(s,0);const builder=s.captains[0],factory=s.factories[0],health=s.health;
 const extra={residents:[{id:builder.id,damage:1}],factories:[{id:factory.id,damage:2}],townDamage:5};combat(s,'direct',extra);combat(s,'direct',extra);
 assert.equal(builder.hp,2);assert.equal(s.health,health-5);assert.equal(s.factories[0].hp,FACTORY_HEALTH-2);assert.deepEqual(siegeState(s).walls,[]);
 s=JSON.parse(JSON.stringify(s));combat(s,'builder-falls',{residents:[{id:builder.id,damage:2}]});assert.equal(s.captains[0].hp,0);assert.deepEqual(siegeState(s).walls,[]);
});
test('fresh and migrated landings have no hidden walls or defense mitigation',()=>{
 const fresh=initialCampaign();assert.deepEqual(siegeState(fresh).walls,[]);advance(fresh,0);const old=structuredClone(fresh);
 old.siegeState.walls=Array(12).fill(24);old.siegeState.breached=Array(12).fill(false);old.siegeState.infiltrated=false;old.defense=100;
 const fighters=fighterRoster(old).map(f=>({...f})),factories=old.factories.map(f=>({...f})),residents=residentRoster(old),health=old.health;
 advance(old,0);assert.deepEqual(siegeState(old).walls,[]);assert.equal(old.defense,0);assert.equal(old.health,health);assert.deepEqual(fighterRoster(old),fighters);assert.deepEqual(old.factories,factories);assert.deepEqual(residentRoster(old),residents);
 advance(fresh,1);advance(old,1);assert.deepEqual(fighterRoster(old),fighterRoster(fresh));assert.equal(old.health,fresh.health);assert.deepEqual(residentRoster(old).map(r=>r.hp),residentRoster(fresh).map(r=>r.hp));
});
test('arrival grace prevents instant offline losses and surviving battle bots intercept enemies',()=>{
 const covered=initialCampaign();advance(covered,ENEMY_ARRIVAL_GRACE/3600);assert.equal(covered.troops,24);assert.equal(covered.health,100);assert.ok(residentRoster(covered).every(r=>r.hp===3));
 const exposed=initialCampaign();exposed.troops=0;advance(exposed,0);siegeState(exposed).population=siegeState(covered).population;
 advance(covered,.5);advance(exposed,.5);assert.ok(covered.health>exposed.health);assert.ok(residentRoster(covered).reduce((n,r)=>n+r.hp,0)>residentRoster(exposed).reduce((n,r)=>n+r.hp,0));
});
test('an unattended landing is eventually overrun, including persisted offline time',()=>{
 const s=initialCampaign();advance(s,24);assert.equal(s.health,0);assert.ok(s.overrunAt);assert.deepEqual(siegeState(s).walls,[]);assert.ok(residentRoster(s).some(r=>r.hp===0));assert.ok(s.factories.some(f=>f.hp===0));
 const troops=s.troops,recruited=s.recruited;advance(s,4);assert.equal(s.troops,troops);assert.equal(s.recruited,recruited);
 const saved=JSON.parse(JSON.stringify(s));assert.ok(saved.overrunAt);const fresh=apply(saved,{type:'restart'});assert.equal(fresh.overrunAt,undefined);assert.ok(fresh.health>0);assert.ok(fresh.troops>0);assert.deepEqual(siegeState(fresh).walls,[]);assert.notEqual(fresh.runId,s.runId);
 combat(fresh,'old-run',{runId:s.runId,hits:[{id:0,damage:3}]});assert.equal(fighterRoster(fresh)[0].hp,3);
});
