'use client';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneRig} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {type Campaign,townPlans,townState,CONSTRUCTION_COST,fighterRoster,FIGHTER_HEALTH,type Fighter} from '@/lib/game';
import {HORDE_SIZE,ZOMBIE_HEALTH,ZOMBIE_ATTACK,zombiePose,nearestTarget,fighterWeapon,patrolUnit,patrolWaypoint,patrolFormation,patrolSpawn,patrolCombatPost,PATROL_WAYPOINTS,frontlinePost,outsidePosition,stepOutside,type CombatTarget} from '@/lib/horde';
type Props={campaign:Campaign;selected:number;onBuilding:(i:number)=>void;onCaptain:(id:string)=>void;resetKey:number;night:boolean;focusedCaptain:string;onFighterHit:(id:number)=>void;combatReady:boolean};
const palette=['#617ef0','#db9071','#b18ce2','#4baba0'];
export default function World({campaign,selected,onBuilding,onCaptain,resetKey,night,focusedCaptain,onFighterHit,combatReady}:Props){
 const host=useRef<HTMLDivElement>(null),state=useRef(campaign),combat=useRef(combatReady),fighterMemory=useRef(new Map<number,number>()),handlers=useRef({onBuilding,onCaptain,onFighterHit}),reset=useRef<()=>void>(()=>{}),focused=useRef(focusedCaptain),selection=useRef(selected),cameraMemory=useRef<{position:THREE.Vector3;target:THREE.Vector3;zoom:number}|null>(null),selectionRing=useRef<THREE.Mesh|null>(null),[loading,setLoading]=useState(true),[failed,setFailed]=useState('');state.current=campaign;handlers.current={onBuilding,onCaptain,onFighterHit};combat.current=combatReady;selection.current=selected;focused.current=focusedCaptain;
 const signature=campaign.captains.map(c=>`${c.id}:${c.active}:${c.role}:${c.subagents}:${c.status}`).join('|');
 useEffect(()=>{reset.current();},[resetKey]);
 useEffect(()=>{const mesh=selectionRing.current;if(mesh){const plan=townPlans[selected];mesh.position.set(plan.x,.09,plan.z);}},[selected]);
 useEffect(()=>{
 if(!host.current)return;const mount=host.current;let disposed=false,frame=0;setLoading(true);setFailed('');
 let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setFailed('This browser cannot render the 3D world. Your campaign controls still work.');setLoading(false);return;}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=night?1:1.35;renderer.domElement.setAttribute('aria-label','3D outpost. Drag to orbit, scroll to zoom, click a captain or town building.');renderer.domElement.tabIndex=0;mount.appendChild(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(night?'#293855':'#c4dbcc');scene.fog=new THREE.Fog(night?'#293855':'#c4dbcc',35,85);
 const camera=new THREE.OrthographicCamera(-20,20,14,-14,.1,200);camera.position.set(23,28,30);const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.06;controls.minZoom=.35;controls.maxZoom=3.5;controls.maxPolarAngle=Math.PI/2.6;controls.minPolarAngle=.25;controls.maxDistance=80;controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE;controls.mouseButtons.RIGHT=THREE.MOUSE.PAN;controls.touches.ONE=THREE.TOUCH.ROTATE;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;if(cameraMemory.current){camera.position.copy(cameraMemory.current.position);camera.zoom=cameraMemory.current.zoom;camera.updateProjectionMatrix();controls.target.copy(cameraMemory.current.target);}controls.update();reset.current=()=>{camera.position.set(23,28,30);camera.zoom=1;camera.updateProjectionMatrix();controls.target.set(0,0,0);controls.update();};
 scene.add(new THREE.HemisphereLight(night?'#8ea7e2':'#e7f5ff',night?'#415342':'#717d48',night?2.2:2.8));const sun=new THREE.DirectionalLight(night?'#a1b9ff':'#fff0d3',night?2:3.6);sun.position.set(-12,25,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;sun.shadow.normalBias=.08;sun.shadow.bias=-.00015;scene.add(sun);
 const materials:THREE.Material[]=[],geometries:THREE.BufferGeometry[]=[],textures:THREE.Texture[]=[];const mat=(color:string)=>{const m=new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true});materials.push(m);return m;};const mesh=(g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0)=>{geometries.push(g);const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;};
 const earth=mat(night?'#455657':'#9bad80'),grass=mat('#8ba675'),stone=mat('#526260'),sand=mat('#ccbba0'),trail=mat('#b8b99a'),wall=mat('#d1d8cf'),accent=mat('#738790'),water=mat('#75b8c5');
 mesh(new THREE.PlaneGeometry(200,200),mat(night?'#293e4a':'#acd0bf'),0,-1.2,0).rotation.x=-Math.PI/2;
 const island=mesh(new THREE.CylinderGeometry(36,34,1.2,16),earth,0,-.58,0);island.rotation.y=.1;const bank=mesh(new THREE.CylinderGeometry(36.7,34.5,.6,16),sand,0,-1.15,0);bank.rotation.y=.1;
 mesh(new THREE.BoxGeometry(1.15,.025,67),trail,-.5,.015,0);mesh(new THREE.BoxGeometry(65,.025,1.05),trail,0,.02,2);
 const buildingTargets:THREE.Object3D[]=[];
 const highlight=mesh(new THREE.RingGeometry(1.35,1.42,48),new THREE.MeshBasicMaterial({color:'#faf4a3',side:THREE.DoubleSide,transparent:true,opacity:.8}),0,.09,0);materials.push(highlight.material);highlight.rotation.x=-Math.PI/2;selectionRing.current=highlight;const selectedPlan=townPlans[selection.current];highlight.position.set(selectedPlan.x,.09,selectedPlan.z);
 // A functional perimeter that becomes taller as defense improves.
 const wallHeight=.45+Math.floor(campaign.defense/20)*.17;
 for(let i=0;i<64;i++){const angle=i/64*Math.PI*2;if(Math.abs(angle)<.2||angle>Math.PI*2-.2)continue;const post=mesh(new THREE.BoxGeometry(.3,wallHeight+.3,.3),mat('#79694f'),Math.cos(angle)*8.8,(wallHeight+.3)/2,Math.sin(angle)*8.8);post.rotation.y=-angle;const rail=mesh(new THREE.BoxGeometry(.9,.18,.16),wall,Math.cos(angle)*8.8,wallHeight*.7,Math.sin(angle)*8.8);rail.rotation.y=-angle-Math.PI/2;}
 for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const x=Math.cos(a)*9.2,z=Math.sin(a)*9.2;mesh(new THREE.BoxGeometry(.7,1.2,.7),accent,x,.6,z);mesh(new THREE.BoxGeometry(1.15,.2,1.15),wall,x,1.25,z);}
 // Distinct infected silhouettes, visible even while the model packs load.
 const zombies:{body:THREE.Group;arms:THREE.Group[];legs:THREE.Group[];index:number;hp:number;cycle:number;deadAt:number;hitAt:number;lastAttack:number}[]=[];
 const infectedSkin=mat('#83a849'),infectedClothes=[mat('#655047'),mat('#76623f'),mat('#494b48')],infectedEyes=new THREE.MeshBasicMaterial({color:'#ff4535'});materials.push(infectedEyes);
 const cube=new THREE.BoxGeometry(1,1,1);geometries.push(cube);
 function bodyPart(parent:THREE.Object3D,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){const part=new THREE.Mesh(cube,material);part.position.set(x,y,z);part.scale.set(w,h,d);part.castShadow=true;part.receiveShadow=true;parent.add(part);return part;}
 const wood=mat('#987253'),plaster=mat('#d3c4a7'),roofMaterial=mat('#596f70'),red=mat('#bc6652'),glass=mat(night?'#edcb82':'#91b8bd'),soil=mat('#756146');
 const town=townState(campaign);let construction:THREE.Group|undefined;
 function hut(parent:THREE.Group,kind:string){
  bodyPart(parent,kind==='clinic'?wall:plaster,0,.7,0,1.8,1.4,1.65);
  const roofGeometry=new THREE.ConeGeometry(1.6,.8,4);geometries.push(roofGeometry);const roof=new THREE.Mesh(roofGeometry,roofMaterial);roof.rotation.y=Math.PI/4;roof.position.y=1.8;roof.scale.z=.9;roof.castShadow=true;parent.add(roof);
  bodyPart(parent,wood,0,.4,.84,.43,.8,.06);for(const side of [-1,1])bodyPart(parent,glass,side*.58,.85,.845,.35,.32,.035);
  if(kind==='clinic'){bodyPart(parent,red,0,1.25,.86,.1,.36,.03);bodyPart(parent,red,0,1.25,.86,.36,.1,.03);}
  if(kind==='workshop'||kind==='store'||kind==='generator'){bodyPart(parent,wood,1.15,.25,.25,.45,.5,.5);bodyPart(parent,accent,1.15,.18,-.45,.4,.36,.4);}
  if(kind==='kitchen'){bodyPart(parent,stone,-.5,1.95,-.2,.25,.65,.25);}
 }
 const command=new THREE.Group();command.position.set(0,.04,0);hut(command,'shelter');command.scale.set(1.2,1.2,1.2);scene.add(command);
 townPlans.forEach((plan,i)=>{
  const group=new THREE.Group();group.position.set(plan.x,.04,plan.z);group.rotation.y=(i%3-1)*.18;group.userData.building=i;scene.add(group);buildingTargets.push(group);
  if(i>town.built)return;
  // Paths follow the buildings rather than a placement grid.
  const length=Math.hypot(plan.x,plan.z),path=mesh(new THREE.BoxGeometry(.65,.02,length),trail,plan.x/2,.035,plan.z/2);path.rotation.y=Math.atan2(plan.x,plan.z);
  if(i===town.built){construction=group;for(const x of [-1.1,1.1])for(const z of [-1,1])bodyPart(group,wood,x,.55,z,.1,1.1,.1);bodyPart(group,wood,0,.08,0,2.3,.12,2.1);bodyPart(group,plaster,0,.36,0,1.8,.55,1.6);bodyPart(group,wood,1.3,.18,.6,.35,.36,.55);return;}
  if(plan.kind==='garden'){bodyPart(group,soil,0,.045,0,2.2,.08,1.8);for(let row=0;row<3;row++)for(let col=0;col<5;col++)bodyPart(group,grass,-.85+col*.42,.18,-.6+row*.6,.2,.26,.2);}
  else if(plan.kind==='water'){for(const x of [-.5,.5])for(const z of [-.5,.5])bodyPart(group,wood,x,.65,z,.12,1.3,.12);const geometry=new THREE.CylinderGeometry(.7,.7,1.05,12);geometries.push(geometry);const tank=new THREE.Mesh(geometry,accent);tank.position.y=1.65;tank.castShadow=true;group.add(tank);bodyPart(group,wood,.65,.5,0,.1,1,.15);}
  else if(plan.kind==='watch'){for(const x of [-.55,.55])for(const z of [-.55,.55])bodyPart(group,wood,x,1.1,z,.15,2.2,.15);bodyPart(group,wood,0,2.1,0,1.5,.18,1.5);bodyPart(group,roofMaterial,0,2.9,0,1.7,.16,1.7);bodyPart(group,wood,0,2.5,-.6,1.5,.6,.1);}
  else hut(group,plan.kind);
 });
 for(let i=0;i<HORDE_SIZE;i++){
  const body=new THREE.Group(),pose=zombiePose(i,0);body.position.set(pose.x,.06,pose.z);body.rotation.y=-pose.angle-Math.PI/2;scene.add(body);
  bodyPart(body,infectedClothes[i%3],0,.65,0,.38,.48,.25);
  bodyPart(body,infectedSkin,0,1.02,.035,.3,.31,.29);
  for(const side of [-1,1])bodyPart(body,infectedEyes,side*.075,1.055,.185,.06,.045,.025);
  const arms:THREE.Group[]=[],legs:THREE.Group[]=[];
  for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.25,.83,0);body.add(arm);bodyPart(arm,infectedSkin,0,-.23,0,.12,.46,.13);arms.push(arm);const leg=new THREE.Group();leg.position.set(side*.11,.43,0);body.add(leg);bodyPart(leg,infectedClothes[i%3],0,-.2,0,.14,.4,.17);legs.push(leg);}
  zombies.push({body,arms,legs,index:i,hp:ZOMBIE_HEALTH,cycle:pose.cycle,deadAt:-1,hitAt:-10,lastAttack:-10});
 }
 // Patrol squads and solo scouts search the woods, then engage nearby infected.
 const uniform=mat('#4164a1'),helmet=mat('#344765'),steel=mat('#d1e0e5'),gunmetal=mat('#303b44'),boots=mat('#4e4240');
 const shotMaterial=new THREE.MeshBasicMaterial({color:'#ffe89c'});materials.push(shotMaterial);
 // Batch fighter parts so one body per recruit stays inexpensive to draw.
 const fighterParts:{part:THREE.Mesh;body:THREE.Group}[]=[],batches=new Map<THREE.Material,THREE.InstancedMesh>();
 function drawFighters(){
  const groups=new Map<THREE.Material,THREE.Mesh[]>();
  fighters.forEach(f=>f.body.updateMatrixWorld(true));
  for(const {part,body} of fighterParts){if(!body.visible||part.userData.draw===false)continue;const material=part.material as THREE.Material;const list=groups.get(material)||[];list.push(part);groups.set(material,list);}
  for(const material of new Set([...groups.keys(),...batches.keys()])){const parts=groups.get(material)||[];let batch=batches.get(material);
   if(!batch||batch.instanceMatrix.count<parts.length){if(batch){scene.remove(batch);batch.dispose();}batch=new THREE.InstancedMesh(cube,material,Math.max(16,2**Math.ceil(Math.log2(Math.max(1,parts.length)))));batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);batch.castShadow=true;batch.receiveShadow=true;batch.frustumCulled=false;scene.add(batch);batches.set(material,batch);}
   batch.count=parts.length;parts.forEach((part,i)=>batch!.setMatrixAt(i,part.matrixWorld));batch.instanceMatrix.needsUpdate=true;
  }
 }
 const fighters:{id:number;hp:number;deadAt:number;hitAt:number;pips:THREE.Mesh[];body:THREE.Group;arm:THREE.Group;legs:THREE.Group[];shot:THREE.Mesh;flash:THREE.Mesh;melee:boolean;deployed:boolean;lastAttack:number;shotAt:number;from:THREE.Vector3;to:THREE.Vector3}[]=[];
 const patrols:{waypoint:number;target?:number;searchAfter:number}[]=[];
 const healthy=new THREE.MeshBasicMaterial({color:"#88cd7b"}),wounded=new THREE.MeshBasicMaterial({color:"#dc7c57"}),emptyHealth=new THREE.MeshBasicMaterial({color:"#3f4b49"});materials.push(healthy,wounded,emptyHealth);
 function createFighter(record:Fighter,i:number){
  const body=new THREE.Group(),melee=i%3===0;const post=patrolSpawn(i);body.position.set(post.x,.08,post.z);scene.add(body);
  bodyPart(body,uniform,0,.63,0,.38,.45,.26);bodyPart(body,steel,0,.96,0,.25,.28,.25);bodyPart(body,helmet,0,1.1,0,.32,.12,.3);
  const legs:THREE.Group[]=[];for(const side of [-1,1]){const leg=new THREE.Group();leg.position.set(side*.11,.42,0);body.add(leg);bodyPart(leg,boots,0,-.2,0,.14,.4,.18);legs.push(leg);}
  const arm=new THREE.Group();arm.position.set(.25,.8,0);body.add(arm);bodyPart(arm,uniform,0,-.14,0,.13,.3,.14);
  if(melee){bodyPart(arm,boots,0,-.3,.06,.08,.15,.08);bodyPart(arm,steel,0,-.49,.06,.09,.45,.05);bodyPart(arm,gunmetal,0,-.35,.06,.23,.05,.08);}else{arm.rotation.x=-Math.PI/2;bodyPart(arm,gunmetal,0,-.35,0,.13,.55,.14);bodyPart(arm,boots,0,-.12,.1,.18,.22,.13);}
  const shot=new THREE.Mesh(cube,shotMaterial);shot.scale.set(.045,.045,.32);shot.visible=false;scene.add(shot);const flash=new THREE.Mesh(cube,shotMaterial);flash.scale.set(.16,.16,.16);flash.visible=false;scene.add(flash);
  const pips=Array.from({length:FIGHTER_HEALTH},(_,j)=>{const pip=new THREE.Mesh(cube,healthy);pip.position.set((j-1)*.14,1.35,0);pip.scale.set(.11,.055,.08);body.add(pip);return pip;});
  body.traverse(o=>{if(o instanceof THREE.Mesh){fighterParts.push({part:o,body});o.visible=false;}});
  const hp=Math.min(record.hp,fighterMemory.current.get(record.id)??FIGHTER_HEALTH);fighterMemory.current.set(record.id,hp);
  const fighter={id:record.id,hp,deadAt:hp===0?0:-1,hitAt:-10,pips,body,arm,legs,shot,flash,melee,deployed:true,lastAttack:-i*.13,shotAt:-10,from:new THREE.Vector3(),to:new THREE.Vector3()};fighters.push(fighter);
  while(patrols.length<=patrolUnit(i))patrols.push({waypoint:0,searchAfter:0});return fighter;
 }
 fighterRoster(campaign).forEach(createFighter);
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),clickables:THREE.Object3D[]=[];let down={x:0,y:0};function pointerDown(e:PointerEvent){down={x:e.clientX,y:e.clientY};}function pointerUp(e:PointerEvent){if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects([...clickables,...buildingTargets],true);if(!hits[0])return;let obj:THREE.Object3D|null=hits[0].object;while(obj){if(obj.userData.captain){handlers.current.onCaptain(obj.userData.captain);return;}if(typeof obj.userData.building==='number'){if(obj.userData.building>=0)handlers.current.onBuilding(obj.userData.building);return;}obj=obj.parent;}}
 renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
 const animated:{object:THREE.Object3D;mixer:THREE.AnimationMixer;type:string;baseX:number;baseZ:number;phase:number;active:boolean}[]=[],labels:{node:HTMLButtonElement;object:THREE.Object3D}[]=[];const loader=new GLTFLoader();
 async function populate(){try{
 const [base,forest,nature,crew]=await Promise.all(['spacebase','forest','nature','crew'].map(n=>loader.loadAsync(`/models/${n}.glb`)));if(disposed)return;
 function asset(root:THREE.Object3D,name:string,x:number,z:number,height:number,rotation=0){const src=root.getObjectByName(name);if(!src)throw new Error(`World asset ${name} unavailable`);const model=src.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.set(1,1,1);const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());model.scale.setScalar(height/(size.y||1));model.position.set(-center.x*model.scale.x,-box.min.y*model.scale.y,-center.z*model.scale.z);const group=new THREE.Group();group.add(model);group.position.set(x,.04,z);group.rotation.y=rotation;group.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(group);return group;}
 asset(base.scene,'cargo_A',1.65,.8,.4);asset(base.scene,'lights',1.8,-1.1,1.2);
 let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<120;i++){const a=random()*Math.PI*2,r=15+random()*19;const x=Math.cos(a)*r,z=Math.sin(a)*r;if(x>9&&z>-6&&z<5)continue;const tree=asset(forest.scene,i%2?'Tree_1_A_Color1':'Tree_3_A_Color1',x,z,1.5+random()*2,random()*6.28);tree.position.y=0;}for(let i=0;i<35;i++){const a=random()*Math.PI*2,r=12+random()*21;asset(forest.scene,'Rock_1_D_Color1',Math.cos(a)*r,Math.sin(a)*r,.25+random()*.65,random()*6).position.y=.04;}
 asset(nature.scene,'campfire_stones',-2,2.5,.2).position.y=.08;const firelight=new THREE.PointLight('#ffc568',night?8:1,6);firelight.position.set(-2,.6,2.5);scene.add(firelight);
 function person(x:number,z:number,color:string,type:string,height:number,active:boolean,id?:string,phase=0,waiting=false,inField=false){const model=cloneRig(crew.scene);model.position.set(0,0,0);model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.setScalar(height/(size.y||1));model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;const m=new THREE.MeshStandardMaterial({color,roughness:.75,flatShading:true});o.material=m;materials.push(m);}});const group=new THREE.Group();group.add(model);group.position.set(x,.08,z);if(inField)group.rotation.y=-Math.atan2(z,x)+Math.PI/2;scene.add(group);if(id){group.userData.captain=id;clickables.push(group);const label=document.createElement('button');label.className=`world-label ${waiting?'is-waiting':active?'is-working':''}`;const caption=document.createElement('span');const fullName=state.current.captains.find(c=>c.id===id)?.name||'Captain';caption.textContent=fullName.length>24?fullName.slice(0,23)+'…':fullName;label.title=fullName;label.dataset.captain=id;label.dataset.show=String(active||waiting);label.appendChild(caption);const dot=document.createElement('i');dot.style.backgroundColor=waiting?'#db9655':color;if(waiting){dot.textContent='?';}label.insertBefore(dot,caption);label.setAttribute('aria-label',`Select captain ${caption.textContent}`);label.onclick=()=>handlers.current.onCaptain(id);mount.appendChild(label);labels.push({node:label,object:group});}
 const mixer=new THREE.AnimationMixer(model);const clip=crew.animations.find(c=>c.name===(waiting?'Waving':active?(type==='defense'?'Hammering':'Walking_A'):'Idle_A'));if(clip)mixer.clipAction(clip).play();animated.push({object:group,mixer,type,baseX:x,baseZ:z,phase,active});return group;}
 const frontline=campaign.captains.filter(c=>c.role==='frontline'&&c.active);
 campaign.captains.forEach((c,i)=>{const inField=c.role==='frontline'&&c.active,working=c.active&&c.role==='defense';const plan=townPlans[Math.min(town.built,townPlans.length-1)],idleAngle=i/Math.max(1,campaign.captains.length)*Math.PI*2;const post=inField?frontlinePost(frontline.indexOf(c),frontline.length):working?{x:plan.x+1.5,z:plan.z+.65+(i%3)*.35}:{x:Math.cos(idleAngle)*3,z:Math.sin(idleAngle)*3};person(post.x,post.z,palette[i%4],c.role,.9,c.active,c.id,i*2,c.status==='waiting',inField);for(let j=0;j<c.subagents;j++){const escort=inField?outsidePosition(post.x-.5-j*.3,post.z+.5):{x:post.x-.3-(j%3)*.3,z:post.z+.4+Math.floor(j/3)*.3};person(escort.x,escort.z,palette[i%4],c.role,.5,c.active,undefined,i+j,false,inField);}});


 for(const gltf of [base,forest,nature,crew])gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.push(o.geometry);const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{materials.push(m);Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)textures.push(v);});});}});
 setLoading(false);
 }catch(e){if(!disposed){console.error(e);setFailed('Some world assets could not load. Refresh to try again.');setLoading(false);}}}
 populate();const clock=new THREE.Clock(),v=new THREE.Vector3();const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;let lastRender=0;
 const resize=()=>{const w=mount.clientWidth,h=mount.clientHeight;renderer.setSize(w,h);const ratio=w/h;camera.left=-13.8*ratio;camera.right=13.8*ratio;camera.top=13.8;camera.bottom=-13.8;camera.updateProjectionMatrix();};const ro=new ResizeObserver(resize);ro.observe(mount);resize();
 const animate=(now:number)=>{if(disposed)return;frame=requestAnimationFrame(animate);if(now-lastRender<30)return;lastRender=now;const dt=Math.min(clock.getDelta(),.08),t=clock.elapsedTime;animated.forEach(a=>{if(!reduced){a.mixer.update(dt);if(a.active&&a.type==='frontline'){const angle=Math.atan2(a.baseZ,a.baseX),stride=Math.sin(t*.4+a.phase)*.45;a.object.position.x=a.baseX-Math.sin(angle)*stride;a.object.position.z=a.baseZ+Math.cos(angle)*stride;a.object.rotation.y=-angle+Math.PI/2;}if(a.type==='fighter'){a.object.position.x=a.baseX+Math.sin(t*.5+a.phase)*.3;a.object.rotation.y=-Math.atan2(a.baseZ,a.baseX)-Math.PI/2;}} });
 const roster=fighterRoster(state.current),records=new Map(roster.map(f=>[f.id,f]));
 for(const record of roster){if(!fighters.some(f=>f.id===record.id)){
  const slot=fighters.find(f=>!records.has(f.id)&&t-f.deadAt>1.2);
  if(slot){slot.id=record.id;slot.hp=record.hp;slot.deadAt=-1;slot.deployed=true;slot.body.rotation.x=0;slot.body.position.set(10.8,.08,0);fighterMemory.current.set(record.id,record.hp);}
  else createFighter(record,fighters.length);
 }}
 fighters.forEach(f=>{const record=records.get(f.id);if(record)f.hp=Math.min(f.hp,record.hp);else if(f.hp>0){f.hp=0;f.deadAt=t;}
  f.body.visible=f.hp>0||f.deadAt>=0&&t-f.deadAt<1.2;f.shot.visible=false;f.flash.visible=false;
  f.body.rotation.x=f.hp===0?-Math.min(1,Math.max(0,t-f.deadAt)/.8)*Math.PI/2:0;
  f.body.scale.setScalar(t-f.hitAt<.12?1.1:1);f.pips.forEach((pip,j)=>{pip.userData.draw=f.hp>0;pip.material=j<f.hp?(f.hp===3?healthy:wounded):emptyHealth;});
 });
 zombies.forEach(z=>{const {body,arms,legs,index}=z,pose=zombiePose(index,reduced?0:t),stride=Math.sin(t*5+index);if(pose.cycle!==z.cycle){z.cycle=pose.cycle;if(z.hp<=0){z.hp=ZOMBIE_HEALTH;z.deadAt=-1;body.position.set(pose.x,.06,pose.z);}}
  const victims=fighters.map((f,i)=>({index:i,x:f.body.position.x,z:f.body.position.z,alive:f.hp>0&&records.has(f.id)}));
  const victim=z.hp>0?nearestTarget(body.position.x,body.position.z,victims,7.5):undefined;
  if(z.hp>0&&!reduced){const destination=new THREE.Vector3(victim?.x??pose.x,.06,victim?.z??pose.z),distance=body.position.distanceTo(destination);if(distance>.9)body.position.lerp(destination,Math.min(1,dt*1.6/distance));body.rotation.y=Math.atan2(destination.x-body.position.x,destination.z-body.position.z);}
  if(victim&&z.hp>0&&!reduced&&combat.current&&t-z.lastAttack>=ZOMBIE_ATTACK.cooldown&&Math.hypot(victim.x-body.position.x,victim.z-body.position.z)<=ZOMBIE_ATTACK.reach){
   const fighter=fighters[victim.index];z.lastAttack=t;fighter.hp=Math.max(0,fighter.hp-ZOMBIE_ATTACK.damage);fighter.hitAt=t;fighterMemory.current.set(fighter.id,fighter.hp);handlers.current.onFighterHit(fighter.id);if(fighter.hp===0)fighter.deadAt=t;
  }
  body.visible=z.deadAt<0||t-z.deadAt<1.2;body.position.y=.06+(reduced?0:Math.abs(stride)*.025);body.rotation.x=z.deadAt>=0&&!reduced?-Math.min(1,(t-z.deadAt)/.8)*Math.PI/2:0;
  body.scale.setScalar(t-z.hitAt<.12?1.12:1);body.rotation.z=reduced?0:Math.sin(t*2+index)*.04;
  arms.forEach((arm,j)=>{arm.rotation.x=reduced?-1.1:t-z.lastAttack<.5?-1.25+Math.sin((t-z.lastAttack)*7+j)*.5:-.85+stride*.16;});legs.forEach((leg,j)=>{leg.rotation.x=reduced||victim&&Math.hypot(victim.x-body.position.x,victim.z-body.position.z)<1?0:stride*(j?-.3:.3);});});
 const targets=zombies.map(z=>({index:z.index,x:z.body.position.x,z:z.body.position.z,alive:z.hp>0}));
 // Only nearby sightings interrupt a patrol. Keep that enemy until it dies or escapes.
 const sightings=new Map<number,CombatTarget>();
 patrols.forEach((patrol,unit)=>{
  const memberIndices=fighters.map((f,i)=>({f,i})).filter(({f,i})=>patrolUnit(i)===unit&&f.hp>0&&records.has(f.id)).map(({i})=>i),leaderIndex=memberIndices[0];if(leaderIndex===undefined){patrol.target=undefined;return;}
  const leader=fighters[leaderIndex].body.position;
  let target=patrol.target===undefined?undefined:targets[patrol.target];
  if(!target?.alive||Math.hypot(target.x-leader.x,target.z-leader.z)>10){
   // Move on and regroup between fights instead of camping at the respawn lanes.
   if(patrol.target!==undefined)patrol.searchAfter=t+5;
   target=undefined;
   if(t>=patrol.searchAfter){
    const claimed=new Set([...sightings.values()].map(s=>s.index));
    target=nearestTarget(leader.x,leader.z,targets.filter(s=>!claimed.has(s.index)),7.5)??nearestTarget(leader.x,leader.z,targets,7.5);
   }
  }
  patrol.target=target?.index;
  if(target)sightings.set(unit,target);
  else if(!reduced){
   const post=patrolWaypoint(unit,patrol.waypoint);
   const arrived=memberIndices.map(index=>{const member=fighters[index].body.position,destination=patrolFormation(index,post);return Math.hypot(destination.x-member.x,destination.z-member.z)<.7;}).every(Boolean);
   if(arrived)patrol.waypoint=(patrol.waypoint+1)%PATROL_WAYPOINTS;
  }
 });
 fighters.forEach((f,i)=>{
  f.shot.visible=false;f.flash.visible=false;if(f.hp<=0||!records.has(f.id))return;
  const unit=patrolUnit(i),sighting=sightings.get(unit),target=sighting?.alive?sighting:undefined;
  const post=target?patrolCombatPost(i,target,f.melee):patrolFormation(i,patrolWaypoint(unit,patrols[unit].waypoint));
  const oldX=f.body.position.x,oldZ=f.body.position.z;
  const moving=Math.hypot(oldX-post.x,oldZ-post.z)>.08;
  if(!reduced&&moving){const next=stepOutside({x:oldX,z:oldZ},post,dt*(target?2.4:2.1));f.body.position.x=next.x;f.body.position.z=next.z;}
  if(target)f.body.rotation.y=Math.atan2(target.x-f.body.position.x,target.z-f.body.position.z);else if(!reduced&&moving)f.body.rotation.y=Math.atan2(f.body.position.x-oldX,f.body.position.z-oldZ);
  f.legs.forEach((leg,j)=>{leg.rotation.x=!reduced&&moving?Math.sin(t*8+i)*(j?-.4:.4):0;});
  const weapon=fighterWeapon(f.melee),inReach=target&&Math.hypot(target.x-f.body.position.x,target.z-f.body.position.z)<weapon.reach;
  if(!reduced&&combat.current&&inReach&&t-f.lastAttack>weapon.cooldown){
   f.lastAttack=t;f.shotAt=t;f.from.copy(f.body.position).y=.85;f.to.set(target.x,.85,target.z);
   const enemy=zombies[target.index];enemy.hp-=weapon.damage;enemy.hitAt=t;if(enemy.hp<=0){enemy.deadAt=t;target.alive=false;}
  }
  const since=t-f.lastAttack;f.arm.rotation.x=f.melee?(since<.5&&!reduced?-1.7+Math.sin(since/.5*Math.PI)*2.5:-.3):-Math.PI/2;
  if(!f.melee&&!reduced&&t-f.shotAt<.22){f.shot.visible=true;f.shot.position.lerpVectors(f.from,f.to,Math.min(1,(t-f.shotAt)/.22));f.shot.lookAt(f.to);f.flash.visible=t-f.shotAt<.07;f.flash.position.copy(f.from).addScaledVector(f.to.clone().sub(f.from).normalize(),.45);}
 });
 drawFighters();if(construction)construction.scale.y=.4+.6*Math.min(1,townState(state.current).progress/CONSTRUCTION_COST);controls.update();labels.forEach(l=>{v.copy(l.object.position);v.y+=1.45;v.project(camera);l.node.style.transform=`translate(-50%,-100%) translate(${(v.x*.5+.5)*mount.clientWidth}px,${(-v.y*.5+.5)*mount.clientHeight}px)`;l.node.style.visibility=v.z>1||!(l.node.dataset.show==='true'||l.node.dataset.captain===focused.current)?'hidden':'visible';});renderer.render(scene,camera);};frame=requestAnimationFrame(animate);
 return()=>{cameraMemory.current={position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom};disposed=true;cancelAnimationFrame(frame);ro.disconnect();controls.dispose();batches.forEach(batch=>batch.dispose());renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);labels.forEach(l=>l.node.remove());new Set(geometries).forEach(g=>g.dispose());new Set(materials).forEach(m=>m.dispose());new Set(textures).forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();selectionRing.current=null;};
 },[townState(campaign).built,Math.floor(campaign.defense/20),signature,night]);
 return <div className="world-container" ref={host}>{loading&&!failed&&<div className="world-loading"><span/>Arriving at your outpost…</div>}{failed&&<div className="world-error" role="alert">{failed}</div>}</div>;
}
