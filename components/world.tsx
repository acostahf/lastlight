'use client';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createRobotKit,type RobotRig} from '@/lib/robot-model';
import {type Campaign,type Fighter,factoryRoster,fighterRoster,residentRoster,hordeSize,rate,FACTORY_HEALTH,ALPHA_HEALTH,FIGHTER_HEALTH,CONSTRUCTION_COST} from '@/lib/game';
import {ENEMY_HEALTH,ENEMY_ATTACK,enemyPose,nearestTarget,fighterWeapon,patrolUnit,patrolWaypoint,patrolFormation,patrolSpawn,patrolCombatPost,PATROL_WAYPOINTS,stepToward,type CombatTarget} from '@/lib/horde';

type Props={campaign:Campaign;selected:number;onBuilding:(i:number)=>void;onCaptain:(id:string)=>void;resetKey:number;night:boolean;focusedCaptain:string;onFighterHit:(id:number)=>void;combatReady:boolean;onResidentHit:(id:string)=>void;onFactoryHit:(id:string)=>void;onShipHit:(damage:number)=>void};
type HealthMemory={saved:number;hp:number};
const palette=['#6c91ef','#efae70','#b597eb','#6bd8bd'];

// Keep optimistic wounds across scene rebuilds until saved damage arrives.
function healthValue(memory:Map<string,HealthMemory>,id:string,saved:number,max:number){
 let record=memory.get(id);
 if(!record){record={saved,hp:saved};memory.set(id,record);}
 else if(saved!==record.saved){record.hp=saved>record.saved?Math.min(max,record.hp+saved-record.saved):Math.min(record.hp,saved);record.saved=saved;}
 return record.hp;
}
function damageLocal(memory:Map<string,HealthMemory>,id:string){const record=memory.get(id);if(record)record.hp=Math.max(0,record.hp-1);}

export default function World(props:Props){
 const {campaign,resetKey,night}=props;const runId=campaign.runId;
 const host=useRef<HTMLDivElement>(null),state=useRef(campaign),handlers=useRef(props),memory=useRef(new Map<string,HealthMemory>()),reset=useRef<()=>void>(()=>{}),cameraMemory=useRef<{position:THREE.Vector3;target:THREE.Vector3;zoom:number}|null>(null),[failed,setFailed]=useState('');
 useEffect(()=>{state.current=campaign;handlers.current=props;},[campaign,props]);
 const timeline=useRef(0),enemyMemory=useRef(new Map<number,{x:number;z:number;hp:number;deadAt:number;hitAt:number;lastAttack:number;spawnAt:number;spawnCount:number}>());
 const signature=residentRoster(campaign).map(r=>r.id).join('|')+'::'+factoryRoster(campaign).map(f=>f.id).join('|');
 useEffect(()=>{reset.current();},[resetKey]);
 useEffect(()=>{memory.current.clear();enemyMemory.current.clear();timeline.current=0;},[campaign.runId]);
 useEffect(()=>{
  if(!host.current)return;
  const mount=host.current,startCampaign=state.current,retainedEnemies=enemyMemory.current;let frame=0,disposed=false;queueMicrotask(()=>{if(!disposed)setFailed('');});
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true});}catch{queueMicrotask(()=>setFailed('This browser cannot render the planet. Your campaign controls still work.'));return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=night?1.1:1.4;
  renderer.domElement.setAttribute('aria-label','Bot Invasion planet. Drag to orbit, scroll to zoom, click an ALPHA bot or factory.');renderer.domElement.tabIndex=0;mount.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),sky=night?'#1c2542':'#b6c2cd';scene.background=new THREE.Color(sky);scene.fog=new THREE.Fog(sky,40,90);
  const camera=new THREE.OrthographicCamera(-20,20,14,-14,.1,200);camera.position.set(23,28,30);
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.06;controls.minZoom=.35;controls.maxZoom=3.5;controls.maxPolarAngle=Math.PI/2.6;controls.minPolarAngle=.25;controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE;controls.mouseButtons.RIGHT=THREE.MOUSE.PAN;controls.touches.ONE=THREE.TOUCH.ROTATE;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
  if(cameraMemory.current){camera.position.copy(cameraMemory.current.position);camera.zoom=cameraMemory.current.zoom;camera.updateProjectionMatrix();controls.target.copy(cameraMemory.current.target);}
  controls.update();reset.current=()=>{camera.position.set(23,28,30);camera.zoom=1;camera.updateProjectionMatrix();controls.target.set(0,0,0);controls.update();};
  scene.add(new THREE.HemisphereLight(night?'#9baded':'#e5f1ff',night?'#42405d':'#817b82',night?2.1:2.8));
  const sun=new THREE.DirectionalLight(night?'#a9b9ff':'#ffe7d1',night?2:3.5);sun.position.set(-12,25,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-27;sun.shadow.camera.right=27;sun.shadow.camera.top=27;sun.shadow.camera.bottom=-27;sun.shadow.normalBias=.08;sun.shadow.bias=-.00015;scene.add(sun);
  const materials:THREE.Material[]=[],geometries:THREE.BufferGeometry[]=[];
  const mat=(color:string,glow=false,smooth=false)=>{const m=new THREE.MeshStandardMaterial({color,roughness:smooth?.45:.8,flatShading:!smooth,...(glow?{emissive:color,emissiveIntensity:.55}:{})});materials.push(m);return m;};
  const cube=new THREE.BoxGeometry(1,1,1);geometries.push(cube);
  const part=(parent:THREE.Object3D,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{const o=new THREE.Mesh(cube,material);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
  const mesh=(geometry:THREE.BufferGeometry,material:THREE.Material,x=0,y=0,z=0)=>{geometries.push(geometry);const o=new THREE.Mesh(geometry,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;};
  const ground=mat(night?'#565063':'#aaa095'),rock=mat('#777684'),steel=mat('#ccd7df'),dark=mat('#3d4c60'),trim=mat('#5c728c'),cyan=mat('#79e7e9',true),amber=mat('#f1b960',true),red=mat('#e97474',true),trail=mat('#a3adb6');
  mesh(new THREE.PlaneGeometry(200,200),mat(night?'#24243b':'#8f9da9'),0,-1.2,0).rotation.x=-Math.PI/2;
  mesh(new THREE.CylinderGeometry(36,34,1.2,20),ground,0,-.6,0);mesh(new THREE.CylinderGeometry(36.6,34.5,.5,20),rock,0,-1.15,0);
  // Alien mineral formations and impact craters surround the landing zone.
  let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const crystals=[mat('#77638c'),mat('#829c9c'),mat('#958cba')];
  for(let i=0;i<95;i++){const angle=random()*Math.PI*2,radius=15+random()*19,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,height=.4+random()*2;const spire=mesh(new THREE.ConeGeometry(.25+random()*.6,height,5),crystals[i%3],x,height/2,z);spire.rotation.y=random()*6;spire.rotation.z=(random()-.5)*.3;}
  for(let i=0;i<30;i++){const angle=random()*Math.PI*2,radius=12+random()*21;const boulder=mesh(new THREE.DodecahedronGeometry(.25+random()*.6,0),rock,Math.cos(angle)*radius,.15,Math.sin(angle)*radius);boulder.scale.y=.65;}
  for(let i=0;i<10;i++){const angle=random()*Math.PI*2,radius=17+random()*16;const crater=mesh(new THREE.RingGeometry(.6+random()*.6,1.8,12),trim,Math.cos(angle)*radius,.025,Math.sin(angle)*radius);crater.rotation.x=-Math.PI/2;}
  mesh(new THREE.BoxGeometry(10.5,.025,.65),trail,5.3,.03,0);
  const clickables:THREE.Object3D[]=[],buildingTargets:THREE.Object3D[]=[];
  const ringMaterial=new THREE.MeshBasicMaterial({color:'#adfff3',side:THREE.DoubleSide,transparent:true,opacity:.85});materials.push(ringMaterial);
  const highlight=mesh(new THREE.RingGeometry(1.15,1.23,48),ringMaterial,0,.07,0);highlight.rotation.x=-Math.PI/2;
  // Landed ship: the only source of ALPHA bots, with a central fabrication bay.
  const ship=new THREE.Group();scene.add(ship);const landingPad=mesh(new THREE.CylinderGeometry(2.7,2.7,.08,12),trim,0,.03,0);landingPad.receiveShadow=true;
  part(ship,steel,0,1.05,0,2.6,1.2,2.25);part(ship,dark,0,.75,1.18,1.2,.8,.08);part(ship,cyan,0,1.5,1.2,1.3,.13,.08);part(ship,trim,0,1.86,-.15,1.8,.42,1.5);part(ship,cyan,0,2.12,-.15,.8,.08,.75);
  for(const side of [-1,1]){part(ship,steel,side*1.85,.78,-.1,1.3,.35,2.6);part(ship,dark,side*1.9,.65,-1.35,.65,.65,.5);part(ship,cyan,side*1.9,.65,-1.63,.44,.35,.06);for(const z of [-.8,.85]){part(ship,dark,side*1.2,.3,z,.17,.6,.17);part(ship,trim,side*1.2,.09,z,.5,.14,.5);}}
  const ramp=part(ship,trim,0,.24,1.85,1.15,.12,1.5);ramp.rotation.x=.24;
  const shipBeacon=new THREE.PointLight('#6bdde9',night?6:1,7);shipBeacon.position.set(0,2,0);scene.add(shipBeacon);
  const shipSmoke=part(ship,rock,0,2.6,0,.65,.8,.65);shipSmoke.visible=false;
  type FactoryVisual={id:string;group:THREE.Group;shell:THREE.Group;frame:THREE.Group;light:THREE.Mesh;bar:THREE.Mesh;smoke:THREE.Mesh;rotor:THREE.Mesh};
  const factories:FactoryVisual[]=factoryRoster(startCampaign).map((factory,index)=>{
   const group=new THREE.Group();group.position.set(factory.x,.04,factory.z);group.userData.building=index;scene.add(group);buildingTargets.push(group);
   const shell=new THREE.Group(),frameGroup=new THREE.Group();group.add(shell,frameGroup);
   part(shell,steel,0,.62,0,1.45,1.2,1.3);part(shell,dark,0,.41,.67,.72,.8,.06);part(shell,trim,0,1.25,0,1.7,.16,1.55);part(shell,dark,-.58,1.55,-.38,.22,.5,.22);part(shell,trim,.92,.4,-.24,.36,.7,.6);
   const light=part(shell,cyan,0,1,.685,1.05,.12,.07),rotor=part(shell,amber,.92,.8,-.24,.35,.1,.32);
   for(const x of [-.8,.8])for(const z of [-.72,.72])part(frameGroup,amber,x,.62,z,.07,1.24,.07);
   part(frameGroup,trim,0,.04,0,1.7,.07,1.5);part(group,dark,0,1.95,0,1.25,.07,.08);
   const bar=part(group,cyan,-.625,1.95,0,1.25,.08,.09);bar.geometry=new THREE.BoxGeometry(1,1,1).translate(.5,0,0);geometries.push(bar.geometry);
   const smoke=part(group,rock,0,1.5,0,.5,.55,.5);smoke.visible=false;
   return {id:factory.id,group,shell,frame:frameGroup,light,bar,smoke,rotor};
  });
  // Mechanical ALPHAs, defenders and hostile creatures share inexpensive batches.
  const botParts:{part:THREE.Mesh;body:THREE.Group}[]=[],batches=new Map<string,THREE.InstancedMesh>();
  const robotKit=createRobotKit();geometries.push(...robotKit.geometries);materials.push(...robotKit.materials);
  const healthy=mat('#81dec2',true),wounded=mat('#f1aa67',true),emptyHealth=mat('#394555');
  const pips=(body:THREE.Group,max:number)=>Array.from({length:max},(_,i)=>part(body,healthy,(i-(max-1)/2)*.14,1.8,0,.11,.06,.08));
  const batchBody=(body:THREE.Group)=>body.traverse(o=>{if(o instanceof THREE.Mesh){botParts.push({part:o,body});o.visible=false;}});
  const labels:{node:HTMLButtonElement;id:string;object:THREE.Object3D}[]=[];
  const alphas=residentRoster(startCampaign).map((resident,i)=>{
   const factory=factoryRoster(startCampaign).find(f=>f.ownerId===resident.id),body=new THREE.Group();body.position.set((factory?.x??0)+1,.06,(factory?.z??0)-.5);body.userData.captain=resident.captain;scene.add(body);clickables.push(body);
   const color=mat(palette[startCampaign.captains.findIndex(c=>c.id===resident.captain)%palette.length]||palette[0],false,true),limbs=robotKit.create(body,color,'alpha');const healthPips=pips(body,ALPHA_HEALTH);batchBody(body);
   if(resident.helper>=0)body.scale.setScalar(.8);
   if(resident.helper<0){const label=document.createElement('button');label.className='world-label';const dot=document.createElement('i'),caption=document.createElement('span');dot.style.backgroundColor=palette[i%4];caption.textContent=resident.name.length>24?resident.name.slice(0,23)+'…':resident.name;label.title=resident.name;label.appendChild(dot);label.appendChild(caption);label.setAttribute('aria-label',`Select ALPHA ${resident.name}`);label.onclick=()=>handlers.current.onCaptain(resident.captain);mount.appendChild(label);labels.push({node:label,id:resident.id,object:body});}
   return {id:resident.id,captain:resident.captain,helper:resident.helper,body,...limbs,pips:healthPips,hp:healthValue(memory.current,'alpha/'+resident.id,resident.hp,ALPHA_HEALTH),deadAt:-1,baseX:body.position.x,baseZ:body.position.z};
  });
  const shotMaterial=new THREE.MeshBasicMaterial({color:'#b1faff'});materials.push(shotMaterial);
  type BattleBot=RobotRig&{id:number;hp:number;deadAt:number;hitAt:number;pips:THREE.Mesh[];body:THREE.Group;shot:THREE.Mesh;flash:THREE.Mesh;melee:boolean;lastAttack:number;shotAt:number;from:THREE.Vector3;to:THREE.Vector3};
  const fighters:BattleBot[]=[],patrols:{waypoint:number;target?:number;searchAfter:number}[]=[];
  function expression(rig:RobotRig,t:number,offset:number,status:'idle'|'working'|'waiting'|'hurt'|'offline'){
   const face=status==='offline'?dark:status==='hurt'?red:status==='waiting'?amber:cyan;
   const blink=!reduced&&((t+offset)%4.7+4.7)%4.7<.13;
   rig.eyes.forEach((eye,i)=>{eye.userData.restY??=eye.scale.y;eye.material=face;eye.scale.y=eye.userData.restY*(blink?.12:status==='hurt'?.65:1);eye.rotation.z=status==='waiting'?(i?-.12:.12):0;});
   rig.mouth.material=face;rig.mouth.scale.y=status==='hurt'?.35:1;
   rig.signal.material=status==='offline'?dark:status==='waiting'?amber:status==='hurt'?red:status==='working'?healthy:cyan;
  }
  const uniform=mat('#548fa3',false,true);
  function createFighter(record:Fighter,index:number,arriving=false){
   const body=new THREE.Group(),factory=record.factoryId?factoryRoster(state.current).find(f=>f.id===record.factoryId):undefined,post=arriving?(factory?{x:factory.x,z:factory.z+.95}:{x:0,z:2.6}):patrolSpawn(index);body.position.set(post.x,.06,post.z);body.scale.setScalar(.8);scene.add(body);
   const melee=index%3===0,limbs=robotKit.create(body,uniform,'fighter',melee);
   const healthPips=pips(body,FIGHTER_HEALTH);batchBody(body);
   const shot=new THREE.Mesh(cube,shotMaterial);shot.scale.set(.04,.04,.32);shot.visible=false;scene.add(shot);const flash=new THREE.Mesh(cube,shotMaterial);flash.scale.set(.14,.14,.14);flash.visible=false;scene.add(flash);
   const hp=healthValue(memory.current,'fighter/'+record.id,record.hp,FIGHTER_HEALTH),fighter={id:record.id,hp,deadAt:hp<=0?0:-1,hitAt:-10,pips:healthPips,body,...limbs,shot,flash,melee,lastAttack:-index*.13,shotAt:-10,from:new THREE.Vector3(),to:new THREE.Vector3()};fighters.push(fighter);while(patrols.length<=patrolUnit(index))patrols.push({waypoint:0,searchAfter:0});return fighter;
  }
  fighterRoster(startCampaign).forEach((record,index)=>createFighter(record,index));
  type Hostile={index:number;body:THREE.Group;arms:THREE.Group[];legs:THREE.Group[];hp:number;deadAt:number;hitAt:number;lastAttack:number;spawnAt:number;spawnCount:number;spawned:boolean};
  const enemies:Hostile[]=[],skin=mat('#976285'),carapace=mat('#5e4967'),eyes=mat('#ff8c7e',true);
  function createEnemy(index:number,seconds=0){
   const pose=enemyPose(index,0,enemyMemory.current.get(index)?.spawnCount??hordeSize(state.current)),body=new THREE.Group();body.position.set(pose.x,.06,pose.z);body.rotation.y=-pose.angle-Math.PI/2;scene.add(body);
   part(body,carapace,0,.57,0,.48,.46,.4);part(body,skin,0,.89,.07,.38,.25,.32);for(const side of [-1,1]){part(body,eyes,side*.1,.92,.24,.06,.06,.03);part(body,carapace,side*.2,1.08,-.02,.1,.28,.12);}
   const arms:THREE.Group[]=[],legs:THREE.Group[]=[];for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.33,.79,0);body.add(arm);part(arm,skin,0,-.25,0,.13,.5,.15);arms.push(arm);const leg=new THREE.Group();leg.position.set(side*.14,.37,0);body.add(leg);part(leg,carapace,0,-.16,0,.16,.32,.2);legs.push(leg);}batchBody(body);
   const saved=enemyMemory.current.get(index);if(saved)body.position.set(saved.x,.06,saved.z);
   const enemy={index,body,arms,legs,hp:saved?.hp??ENEMY_HEALTH,deadAt:saved?.deadAt??-1,hitAt:saved?.hitAt??-10,lastAttack:saved?.lastAttack??-10,spawnAt:saved?.spawnAt??seconds,spawnCount:saved?.spawnCount??hordeSize(state.current),spawned:pose.spawned};enemies.push(enemy);
  }
  for(let i=0;i<hordeSize(startCampaign);i++)createEnemy(i);
  function drawBots(){
   const groups=new Map<string,THREE.Mesh[]>();[...fighters.map(f=>f.body),...enemies.map(e=>e.body),...alphas.map(a=>a.body)].forEach(body=>body.updateMatrixWorld(true));
   // Geometry belongs in the key: rounded shells and joints cannot use the cube batch.
   for(const {part:p,body} of botParts){if(!body.visible||p.userData.draw===false)continue;const material=p.material as THREE.Material,key=`${p.geometry.uuid}/${material.uuid}`,list=groups.get(key)||[];list.push(p);groups.set(key,list);}
   for(const key of new Set([...groups.keys(),...batches.keys()])){const parts=groups.get(key)||[];let batch=batches.get(key);if(parts.length&&(!batch||batch.instanceMatrix.count<parts.length)){if(batch){scene.remove(batch);batch.dispose();}batch=new THREE.InstancedMesh(parts[0].geometry,parts[0].material,Math.max(16,2**Math.ceil(Math.log2(parts.length))));batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);batch.castShadow=true;batch.receiveShadow=true;batch.frustumCulled=false;scene.add(batch);batches.set(key,batch);}if(!batch)continue;batch.count=parts.length;parts.forEach((p,i)=>batch!.setMatrixAt(i,p.matrixWorld));batch.instanceMatrix.needsUpdate=true;}
  }
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down={x:0,y:0};
  function pointerDown(e:PointerEvent){down={x:e.clientX,y:e.clientY};}
  function pointerUp(e:PointerEvent){if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects([...clickables,...buildingTargets],true);if(!hits[0])return;let o:THREE.Object3D|null=hits[0].object;while(o){if(o.userData.captain){handlers.current.onCaptain(o.userData.captain);return;}if(typeof o.userData.building==='number'){handlers.current.onBuilding(o.userData.building);return;}o=o.parent;}}
  renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
  const resize=()=>{const w=mount.clientWidth,h=mount.clientHeight;renderer.setSize(w,h);const ratio=w/h;camera.left=-13.8*ratio;camera.right=13.8*ratio;camera.top=13.8;camera.bottom=-13.8;camera.updateProjectionMatrix();};const observer=new ResizeObserver(resize);observer.observe(mount);resize();
  const clock=new THREE.Clock(),projected=new THREE.Vector3(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;let lastRender=0;
  const animate=(now:number)=>{
   if(disposed)return;frame=requestAnimationFrame(animate);if(now-lastRender<30)return;lastRender=now;
   const dt=Math.min(clock.getDelta(),.08),t=clock.elapsedTime+timeline.current,s=state.current,canFight=handlers.current.combatReady&&!s.overrunAt;
   const residents=new Map(residentRoster(s).map(r=>[r.id,r])),factoryRecords=new Map(factoryRoster(s).map(f=>[f.id,f]));
   const shipHp=healthValue(memory.current,'ship',s.health,100);ship.rotation.z=shipHp<=0?.1:0;shipSmoke.visible=shipHp<30;shipBeacon.intensity=shipHp<=0?0:night?6:1;
   for(const alpha of alphas){const resident=residents.get(alpha.id);alpha.hp=healthValue(memory.current,'alpha/'+alpha.id,resident?.hp??0,ALPHA_HEALTH);const captain=s.captains.find(c=>c.id===alpha.captain),working=!!captain&&rate(captain)>0&&alpha.hp>0,waiting=captain?.status==='waiting';
    if(alpha.hp<=0){expression(alpha,t,alpha.baseX,'offline');if(alpha.deadAt<0)alpha.deadAt=t;alpha.body.rotation.x=-Math.min(1,(t-alpha.deadAt)/.8)*Math.PI/2;alpha.body.visible=t-alpha.deadAt<4;}
    else{alpha.deadAt=-1;alpha.body.visible=true;alpha.body.rotation.x=0;alpha.body.position.y=.06+(!reduced&&working?Math.abs(Math.sin(t*3))*.025:0);alpha.arm.rotation.x=reduced?-.2:working?-.8+Math.sin(t*7)*.6:waiting?-2.5+Math.sin(t*5)*.35:-.15;alpha.arms[0].rotation.x=reduced?0:Math.sin(t*2+alpha.baseX)*.06;alpha.head.rotation.x=working?.1:waiting?-.1:0;alpha.head.rotation.z=reduced?0:Math.sin(t*1.8+alpha.baseX)*.035;alpha.head.rotation.y=!reduced&&waiting?Math.sin(t*.7)*.16:0;expression(alpha,t,alpha.baseX,alpha.hp<ALPHA_HEALTH?'hurt':waiting?'waiting':working?'working':'idle');alpha.body.rotation.y=Math.atan2((factoryRoster(s).find(f=>f.ownerId===alpha.id)?.x??alpha.baseX-1)-alpha.baseX,(factoryRoster(s).find(f=>f.ownerId===alpha.id)?.z??alpha.baseZ+.5)-alpha.baseZ);}
    alpha.pips.forEach((pip,j)=>{pip.userData.draw=alpha.hp>0;pip.material=j<alpha.hp?healthy:emptyHealth;});
   }
   for(const visual of factories){const factory=factoryRecords.get(visual.id);if(!factory)continue;const hp=healthValue(memory.current,'factory/'+factory.id,factory.hp,FACTORY_HEALTH),completed=factory.progress>=CONSTRUCTION_COST;
    visual.shell.visible=hp>0;visual.shell.scale.y=completed?1:.15+.85*factory.progress/CONSTRUCTION_COST;visual.frame.visible=!completed&&hp>0;visual.smoke.visible=hp<=0;visual.light.material=hp<=0?red:completed?cyan:amber;visual.rotor.rotation.y=reduced?0:t*2;visual.bar.scale.x=1.25*(completed?hp/FACTORY_HEALTH:factory.progress/CONSTRUCTION_COST);visual.bar.material=completed?(hp<FACTORY_HEALTH/3?red:cyan):amber;
   }
   const selectedFactory=factoryRoster(s)[handlers.current.selected];highlight.visible=!!selectedFactory;if(selectedFactory)highlight.position.set(selectedFactory.x,.08,selectedFactory.z);
   const roster=fighterRoster(s),records=new Map(roster.map(f=>[f.id,f]));
   for(const record of roster){if(fighters.some(f=>f.id===record.id))continue;const slot=fighters.find(f=>!records.has(f.id)&&t-f.deadAt>1.2);if(slot){const factory=record.factoryId?factoryRecords.get(record.factoryId):undefined;slot.id=record.id;slot.hp=healthValue(memory.current,'fighter/'+record.id,record.hp,FIGHTER_HEALTH);slot.deadAt=-1;slot.body.rotation.x=0;slot.body.position.set(factory?.x??0,.06,factory?factory.z+.95:2.6);}else createFighter(record,fighters.length,true);}
   for(const fighter of fighters){const record=records.get(fighter.id);fighter.hp=record?healthValue(memory.current,'fighter/'+fighter.id,record.hp,FIGHTER_HEALTH):0;if(fighter.hp<=0&&fighter.deadAt<0)fighter.deadAt=t;fighter.body.visible=fighter.hp>0||t-fighter.deadAt<1.2;fighter.shot.visible=false;fighter.flash.visible=false;fighter.body.rotation.x=fighter.hp<=0?-Math.min(1,Math.max(0,t-fighter.deadAt)/.8)*Math.PI/2:0;expression(fighter,t,fighter.id*.37,fighter.hp<=0?'offline':t-fighter.hitAt<.6||fighter.hp===1?'hurt':'idle');fighter.pips.forEach((pip,j)=>{pip.userData.draw=fighter.hp>0;pip.material=j<fighter.hp?(fighter.hp===3?healthy:wounded):emptyHealth;});}
   while(enemies.length<hordeSize(s))createEnemy(enemies.length,t);
   for(const enemy of enemies){const {body,index}=enemy;let pose=enemyPose(index,t-enemy.spawnAt,enemy.spawnCount);
    if(enemy.hp<=0&&t-enemy.deadAt>8&&!s.overrunAt){enemy.hp=ENEMY_HEALTH;enemy.deadAt=-1;enemy.spawnAt=t;pose=enemyPose(index,0,enemy.spawnCount);body.position.set(pose.x,.06,pose.z);}
    enemy.spawned=pose.spawned;
    const victim=enemy.hp>0&&enemy.spawned?nearestTarget(body.position.x,body.position.z,fighters.map((f,i)=>({index:i,x:f.body.position.x,z:f.body.position.z,alive:f.hp>0&&records.has(f.id)})),5):undefined;
    // Open ground exposes construction sites, ALPHAs and the landing ship.
    const alpha=enemy.hp>0&&enemy.spawned?nearestTarget(body.position.x,body.position.z,alphas.map((a,i)=>({index:i,x:a.body.position.x,z:a.body.position.z,alive:a.hp>0})),4):undefined;
    const factory=enemy.hp>0&&enemy.spawned?nearestTarget(body.position.x,body.position.z,factories.map((f,i)=>({index:i,x:f.group.position.x,z:f.group.position.z,alive:(memory.current.get('factory/'+f.id)?.hp??0)>0})),8):undefined;
    const destination=victim?{x:victim.x,z:victim.z}:alpha?{x:alpha.x,z:alpha.z}:factory?{x:factory.x,z:factory.z}:pose.radius>10?{x:pose.x,z:pose.z}:{x:0,z:0};
    if(enemy.hp>0&&enemy.spawned&&canFight){const distance=Math.hypot(destination.x-body.position.x,destination.z-body.position.z);if(distance>.9){const next=stepToward({x:body.position.x,z:body.position.z},destination,dt*(victim||alpha?1.25:1.6));body.position.x=next.x;body.position.z=next.z;}body.rotation.y=Math.atan2(destination.x-body.position.x,destination.z-body.position.z);
     if(t-enemy.lastAttack>=ENEMY_ATTACK.cooldown){
      if(victim&&Math.hypot(victim.x-body.position.x,victim.z-body.position.z)<=ENEMY_ATTACK.reach){const f=fighters[victim.index];enemy.lastAttack=t;damageLocal(memory.current,'fighter/'+f.id);f.hp=Math.max(0,f.hp-1);f.hitAt=t;handlers.current.onFighterHit(f.id);if(!f.hp)f.deadAt=t;}
      else if(alpha&&Math.hypot(alpha.x-body.position.x,alpha.z-body.position.z)<=ENEMY_ATTACK.reach){const a=alphas[alpha.index];enemy.lastAttack=t;damageLocal(memory.current,'alpha/'+a.id);a.hp=Math.max(0,a.hp-1);handlers.current.onResidentHit(a.id);}
      else if(factory&&Math.hypot(factory.x-body.position.x,factory.z-body.position.z)<=1.75){const f=factories[factory.index];enemy.lastAttack=t;damageLocal(memory.current,'factory/'+f.id);handlers.current.onFactoryHit(f.id);}
      else if(Math.hypot(body.position.x,body.position.z)<2){enemy.lastAttack=t;damageLocal(memory.current,'ship');handlers.current.onShipHit(1);}
     }
    }
    const stride=Math.sin(t*5+index);body.visible=enemy.spawned&&(enemy.deadAt<0||t-enemy.deadAt<1.2);body.position.y=.06+(reduced?0:Math.abs(stride)*.025);body.rotation.x=enemy.deadAt>=0?-Math.min(1,(t-enemy.deadAt)/.8)*Math.PI/2:0;body.rotation.z=reduced?0:Math.sin(t*2+index)*.04;enemy.arms.forEach((arm,j)=>{arm.rotation.x=reduced?-.85:t-enemy.lastAttack<.5?-1.25+Math.sin((t-enemy.lastAttack)*7+j)*.5:-.85+stride*.16;});enemy.legs.forEach((leg,j)=>{leg.rotation.x=reduced?0:stride*(j?-.3:.3);});
   }
   const targets:CombatTarget[]=enemies.map(e=>({index:e.index,x:e.body.position.x,z:e.body.position.z,alive:e.hp>0&&e.spawned})),sightings=new Map<number,CombatTarget>();
   patrols.forEach((patrol,unit)=>{const members=fighters.map((f,i)=>({f,i})).filter(({f,i})=>patrolUnit(i)===unit&&f.hp>0&&records.has(f.id)).map(({i})=>i);if(!members.length){patrol.target=undefined;return;}const leader=fighters[members[0]].body.position;let target=patrol.target===undefined?undefined:targets[patrol.target];if(!target?.alive||Math.hypot(target.x-leader.x,target.z-leader.z)>10){if(patrol.target!==undefined)patrol.searchAfter=t+5;target=undefined;if(t>=patrol.searchAfter){const claimed=new Set([...sightings.values()].map(sighting=>sighting.index));target=nearestTarget(leader.x,leader.z,targets.filter(sighting=>!claimed.has(sighting.index)),7.5)??nearestTarget(leader.x,leader.z,targets,7.5);}}
    patrol.target=target?.index;if(target)sightings.set(unit,target);else{const post=patrolWaypoint(unit,patrol.waypoint);if(members.every(index=>{const p=fighters[index].body.position,d=patrolFormation(index,post);return Math.hypot(p.x-d.x,p.z-d.z)<.7;}))patrol.waypoint=(patrol.waypoint+1)%PATROL_WAYPOINTS;}
   });
   fighters.forEach((fighter,index)=>{fighter.shot.visible=false;fighter.flash.visible=false;if(fighter.hp<=0||!records.has(fighter.id))return;const unit=patrolUnit(index),sighting=sightings.get(unit),target=sighting?.alive?sighting:undefined;
    const post=target?patrolCombatPost(index,target,fighter.melee):patrolFormation(index,patrolWaypoint(unit,patrols[unit].waypoint));
    const oldX=fighter.body.position.x,oldZ=fighter.body.position.z,moving=Math.hypot(oldX-post.x,oldZ-post.z)>.08;if(canFight&&moving){const next=stepToward({x:oldX,z:oldZ},post,dt*(target?2.4:2.1));fighter.body.position.x=next.x;fighter.body.position.z=next.z;}
    if(target)fighter.body.rotation.y=Math.atan2(target.x-fighter.body.position.x,target.z-fighter.body.position.z);else if(moving)fighter.body.rotation.y=Math.atan2(fighter.body.position.x-oldX,fighter.body.position.z-oldZ);const stride=!reduced&&canFight&&moving?Math.sin(t*8+index):0;fighter.legs.forEach((leg,j)=>{leg.rotation.x=stride*(j?-.4:.4);});fighter.arms[0].rotation.x=stride*-.24;fighter.torso.rotation.z=stride*.025;fighter.head.rotation.y=!reduced&&!target?Math.sin(t*.8+index)*.09:0;fighter.head.rotation.x=target?.06:0;
    const weapon=fighterWeapon(fighter.melee),inReach=target&&Math.hypot(target.x-fighter.body.position.x,target.z-fighter.body.position.z)<weapon.reach;
    if(canFight&&inReach&&t-fighter.lastAttack>weapon.cooldown){fighter.lastAttack=t;fighter.shotAt=t;fighter.from.copy(fighter.body.position).y=.7;fighter.to.set(target.x,.7,target.z);const enemy=enemies[target.index];enemy.hp-=weapon.damage;enemy.hitAt=t;if(enemy.hp<=0){enemy.deadAt=t;target.alive=false;}}
    const since=t-fighter.lastAttack;fighter.arm.rotation.x=fighter.melee?(since<.5&&!reduced?-1.7+Math.sin(since/.5*Math.PI)*2.5:-.3):-Math.PI/2;if(!fighter.melee&&!reduced&&t-fighter.shotAt<.22){fighter.shot.visible=true;fighter.shot.position.lerpVectors(fighter.from,fighter.to,Math.min(1,(t-fighter.shotAt)/.22));fighter.shot.lookAt(fighter.to);fighter.flash.visible=t-fighter.shotAt<.07;fighter.flash.position.copy(fighter.from).addScaledVector(fighter.to.clone().sub(fighter.from).normalize(),.45);}
   });
   drawBots();controls.update();labels.forEach(label=>{const captain=s.captains.find(c=>c.id===label.id),hp=memory.current.get('alpha/'+label.id)?.hp??0,working=!!captain&&rate(captain)>0,waiting=captain?.status==='waiting';label.node.className=`world-label ${waiting?'is-waiting':working?'is-working':''}`;const dot=label.node.firstElementChild;if(dot)dot.textContent=waiting?'?':'';projected.copy(label.object.position);projected.y+=2;projected.project(camera);label.node.style.transform=`translate(-50%,-100%) translate(${(projected.x*.5+.5)*mount.clientWidth}px,${(-projected.y*.5+.5)*mount.clientHeight}px)`;label.node.style.visibility=hp<=0||projected.z>1||!(working||waiting||label.id===handlers.current.focusedCaptain)?'hidden':'visible';});renderer.render(scene,camera);
  };
  frame=requestAnimationFrame(animate);
  return()=>{timeline.current+=clock.elapsedTime;enemies.forEach(e=>retainedEnemies.set(e.index,{x:e.body.position.x,z:e.body.position.z,hp:e.hp,deadAt:e.deadAt,hitAt:e.hitAt,lastAttack:e.lastAttack,spawnAt:e.spawnAt,spawnCount:e.spawnCount}));cameraMemory.current={position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom};disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();batches.forEach(batch=>batch.dispose());renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);labels.forEach(label=>label.node.remove());new Set(geometries).forEach(geometry=>geometry.dispose());new Set(materials).forEach(material=>material.dispose());renderer.dispose();renderer.domElement.remove();};
 },[runId,signature,night]);
 return <div className="world-container" ref={host}>{failed&&<div className="world-error" role="alert">{failed}</div>}</div>;
}
