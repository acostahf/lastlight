import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync(new URL('../lib/game.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {initialCampaign,advance,apply,hordeSize,townPopulation,siegeState,barricadeHealth,residentRoster,fighterRoster,WALL_HEALTH}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const combat=(s,batchId,extra)=>apply(s,{type:'combat',runId:s.runId,batchId,hits:[],...extra});
test('roughly three enemies per fighter and builder, with limited time reinforcements',()=>{
 const s=initialCampaign();assert.equal(hordeSize(s),3*townPopulation(s));advance(s,0);
 s.troops=99;advance(s,0);assert.equal(hordeSize(s),315);
 siegeState(s).elapsed=7200;assert.ok(hordeSize(s)>315&&hordeSize(s)<=347);
 siegeState(s).elapsed=720000;assert.equal(hordeSize(s),347);
 combat(s,'loss',{hits:[{id:fighterRoster(s)[0].id,damage:3}]});assert.equal(hordeSize(s),347);
});
test('wall breaches, builder wounds and base damage persist and retries do not double damage',()=>{
 let s=initialCampaign();advance(s,0);const builder=s.captains[0],health=s.health;
 combat(s,'protected',{residents:[{id:builder.id,damage:3}],townDamage:10});assert.equal(builder.hp,3);assert.equal(s.health,health);
 const extra={walls:[{id:2,damage:WALL_HEALTH}],residents:[{id:builder.id,damage:1}],townDamage:5};combat(s,'breach',extra);combat(s,'breach',extra);
 assert.equal(barricadeHealth(s)[2],0);assert.equal(builder.hp,2);assert.equal(s.health,health-5);
 s=JSON.parse(JSON.stringify(s));combat(s,'builder-falls',{residents:[{id:builder.id,damage:2}]});assert.equal(s.captains[0].hp,0);assert.equal(barricadeHealth(s)[2],0);
});
test('a token repair cannot immediately close a destroyed wall',()=>{
 const s=initialCampaign();advance(s,0);combat(s,'break',{walls:[{id:1,damage:WALL_HEALTH}]});siegeState(s).walls[1]=1;
 assert.equal(barricadeHealth(s)[1],0);
 siegeState(s).walls[1]=WALL_HEALTH/4;assert.ok(barricadeHealth(s)[1]>0);
});
test('an unattended landing is eventually overrun, including persisted offline time',()=>{
 const s=initialCampaign();advance(s,24);assert.equal(s.health,0);assert.ok(s.overrunAt);assert.ok(barricadeHealth(s).some(hp=>hp<=0));assert.ok(residentRoster(s).some(r=>r.hp===0));
 const troops=s.troops,recruited=s.recruited;advance(s,4);assert.equal(s.troops,troops);assert.equal(s.recruited,recruited);
 const saved=JSON.parse(JSON.stringify(s));assert.ok(saved.overrunAt);const fresh=apply(saved,{type:'restart'});assert.equal(fresh.overrunAt,undefined);assert.ok(fresh.health>0);assert.ok(fresh.troops>0);assert.ok(barricadeHealth(fresh).every(hp=>hp===WALL_HEALTH));assert.notEqual(fresh.runId,s.runId);
 combat(fresh,'old-run',{runId:s.runId,hits:[{id:0,damage:3}]});assert.equal(fighterRoster(fresh)[0].hp,3);
});
