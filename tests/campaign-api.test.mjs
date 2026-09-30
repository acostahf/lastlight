import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const moduleUrl=source=>`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const gameUrl=moduleUrl(compile(readFileSync(new URL('../lib/game.ts',import.meta.url),'utf8')));
const {initialCampaign,factoryRoster,CONSTRUCTION_COST}=await import(gameUrl);
const dbUrl=moduleUrl(`import {advance} from '${gameUrl}';let state,revision=0;
export function seed(s){state=structuredClone(s);revision=0;}
export function saved(){return {campaign:structuredClone(state),revision};}
export async function loadCampaign(){return saved();}
export async function saveCampaign(s,r){if(r!==revision)return false;state=JSON.parse(JSON.stringify(s));revision++;return true;}
export function catchUp(s){return advance(s,0);}`);
const db=await import(dbUrl);
const routeSource=readFileSync(new URL('../app/api/campaign/route.ts',import.meta.url),'utf8').replace('@/db/campaign',dbUrl).replace('@/lib/game',gameUrl);
const {POST}=await import(moduleUrl(compile(routeSource)));
const post=(action,revision=0)=>POST(new Request('http://localhost/api/campaign',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost'},body:JSON.stringify({revision,action})}));

test('new landing persists the replacement run rather than the defeated campaign',async()=>{
 const old=initialCampaign();old.health=0;old.overrunAt=Date.now();old.factories[0].progress=CONSTRUCTION_COST;old.factories[0].hp=0;db.seed(old);
 const response=await post({type:'restart'}),body=await response.json(),saved=db.saved();
 assert.equal(response.status,200);assert.equal(body.campaign.health,100);assert.notEqual(body.campaign.runId,old.runId);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.campaign)),body.campaign);assert.equal(saved.revision,1);assert.equal(saved.campaign.overrunAt,undefined);
 assert.ok(factoryRoster(saved.campaign).every(f=>f.progress===0&&f.hp>0));
});
test('delayed combat from a previous run cannot damage the saved new landing',async()=>{
 const campaign=initialCampaign();db.seed(campaign);
 const response=await post({type:'combat',batchId:'old-battle',runId:'previous-run',hits:[{id:0,damage:3}],shipDamage:100,visual:true});
 assert.equal(response.status,200);assert.equal(db.saved().campaign.health,100);assert.equal(db.saved().campaign.troops,24);assert.equal(db.saved().campaign.combatUntil,undefined);
});
test('optimistic revision conflicts return current state without applying another command',async()=>{
 const campaign=initialCampaign();db.seed(campaign);
 assert.equal((await post({type:'toggle',id:'alpha'})).status,200);
 const response=await post({type:'toggle',id:'alpha'},0),body=await response.json();
 assert.equal(response.status,409);assert.equal(body.revision,1);assert.equal(body.campaign.captains[0].active,true);assert.equal(db.saved().revision,1);
});
