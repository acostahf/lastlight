'use client';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneRig} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {type Campaign,sectors} from '@/lib/game';
import {HORDE_SIZE,zombiePose,nearestTarget,visibleFighters} from '@/lib/horde';
type Props={campaign:Campaign;selected:number;onSector:(i:number)=>void;onCaptain:(id:string)=>void;resetKey:number;night:boolean;focusedCaptain:string};
const palette=['#617ef0','#db9071','#b18ce2','#4baba0'];
export default function World({campaign,selected,onSector,onCaptain,resetKey,night,focusedCaptain}:Props){
 const host=useRef<HTMLDivElement>(null),state=useRef(campaign),handlers=useRef({onSector,onCaptain}),reset=useRef<()=>void>(()=>{}),focused=useRef(focusedCaptain),selection=useRef(selected),cameraMemory=useRef<{position:THREE.Vector3;target:THREE.Vector3;zoom:number}|null>(null),selectionRing=useRef<THREE.Mesh|null>(null),[loading,setLoading]=useState(true),[failed,setFailed]=useState('');state.current=campaign;handlers.current={onSector,onCaptain};selection.current=selected;focused.current=focusedCaptain;
 const signature=campaign.captains.map(c=>`${c.id}:${c.active}:${c.role}:${c.subagents}:${c.status}`).join('|');
 useEffect(()=>{reset.current();},[resetKey]);
 useEffect(()=>{const mesh=selectionRing.current;if(mesh){const [q,r]=sectors[selected];mesh.position.set(q*3.22,.53,(r+q/2)*3.72);}},[selected]);
 useEffect(()=>{
 if(!host.current)return;const mount=host.current;let disposed=false,frame=0;setLoading(true);setFailed('');
 let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setFailed('This browser cannot render the 3D world. Your campaign controls still work.');setLoading(false);return;}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=night?1:1.35;renderer.domElement.setAttribute('aria-label','3D outpost. Drag to orbit, scroll to zoom, click a captain or sector.');renderer.domElement.tabIndex=0;mount.appendChild(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(night?'#293855':'#c4dbcc');scene.fog=new THREE.Fog(night?'#293855':'#c4dbcc',35,85);
 const camera=new THREE.OrthographicCamera(-20,20,14,-14,.1,200);camera.position.set(23,28,30);const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.06;controls.minZoom=.35;controls.maxZoom=3.5;controls.maxPolarAngle=Math.PI/2.6;controls.minPolarAngle=.25;controls.maxDistance=80;controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE;controls.mouseButtons.RIGHT=THREE.MOUSE.PAN;controls.touches.ONE=THREE.TOUCH.ROTATE;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;if(cameraMemory.current){camera.position.copy(cameraMemory.current.position);camera.zoom=cameraMemory.current.zoom;camera.updateProjectionMatrix();controls.target.copy(cameraMemory.current.target);}controls.update();reset.current=()=>{camera.position.set(23,28,30);camera.zoom=1;camera.updateProjectionMatrix();controls.target.set(0,0,0);controls.update();};
 scene.add(new THREE.HemisphereLight(night?'#8ea7e2':'#e7f5ff',night?'#415342':'#717d48',night?2.2:2.8));const sun=new THREE.DirectionalLight(night?'#a1b9ff':'#fff0d3',night?2:3.6);sun.position.set(-12,25,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;sun.shadow.normalBias=.08;sun.shadow.bias=-.00015;scene.add(sun);
 const materials:THREE.Material[]=[],geometries:THREE.BufferGeometry[]=[],textures:THREE.Texture[]=[];const mat=(color:string)=>{const m=new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true});materials.push(m);return m;};const mesh=(g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0)=>{geometries.push(g);const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;};
 const earth=mat(night?'#455657':'#9bad80'),grass=mat('#8ba675'),stone=mat('#526260'),sand=mat('#ccbba0'),trail=mat('#b8b99a'),wall=mat('#d1d8cf'),accent=mat('#738790'),water=mat('#75b8c5');
 mesh(new THREE.PlaneGeometry(200,200),mat(night?'#293e4a':'#acd0bf'),0,-1.2,0).rotation.x=-Math.PI/2;
 const island=mesh(new THREE.CylinderGeometry(36,34,1.2,16),earth,0,-.58,0);island.rotation.y=.1;const bank=mesh(new THREE.CylinderGeometry(36.7,34.5,.6,16),sand,0,-1.15,0);bank.rotation.y=.1;
 mesh(new THREE.BoxGeometry(1.15,.025,67),trail,-.5,.015,0);mesh(new THREE.BoxGeometry(65,.025,1.05),trail,0,.02,2);
 const tiles:THREE.Mesh[]=[];const held=mat('#a4c4a4'),front=mat('#c6baa4'),enemy=mat('#8c9c83'),tileSide=mat('#637b69');
 const floorHex=new THREE.CylinderGeometry(2.08,2.08,.43,6);floorHex.rotateY(Math.PI/6);geometries.push(floorHex);
 const addTile=(x:number,z:number,m:THREE.Material,i:number)=>{const o=new THREE.Mesh(floorHex,[tileSide,m,tileSide]);o.position.set(x,.25,z);o.receiveShadow=true;o.castShadow=true;o.userData.sector=i;scene.add(o);tiles.push(o);return o;};addTile(0,0,held,-1);
 sectors.forEach(([q,r],i)=>{const x=q*3.22,z=(r+q/2)*3.72;addTile(x,z,i<campaign.territory?held:i===campaign.territory?front:enemy,i);const ring=new THREE.Mesh(new THREE.RingGeometry(1.81,1.89,6),new THREE.MeshBasicMaterial({color:i<campaign.territory?'#e1eee2':i===campaign.territory?'#f5ca83':'#617c65',side:THREE.DoubleSide,transparent:true,opacity:.7}));geometries.push(ring.geometry);materials.push(ring.material);ring.rotation.x=-Math.PI/2;ring.rotation.z=0;ring.position.set(x,.475,z);scene.add(ring);});
 const highlight=mesh(new THREE.RingGeometry(1.88,1.98,6),new THREE.MeshBasicMaterial({color:'#faf4a3',side:THREE.DoubleSide}),0,.52,0);materials.push(highlight.material);highlight.rotation.x=-Math.PI/2;highlight.rotation.z=0;selectionRing.current=highlight;const [sq,sr]=sectors[selection.current];highlight.position.set(sq*3.22,.52,(sr+sq/2)*3.72);
 // A functional perimeter that becomes taller as defense improves.
 const wallHeight=.45+Math.floor(campaign.defense/20)*.17;
 for(let side=0;side<6;side++){const angle=side*Math.PI/3;for(let k=-3;k<=3;k++){if(side===0&&Math.abs(k)<=1)continue;const x=Math.cos(angle)*8.7-Math.sin(angle)*k*.94,z=Math.sin(angle)*8.7+Math.cos(angle)*k*.94;const b=mesh(new THREE.BoxGeometry(.84,wallHeight,.42),wall,x,wallHeight/2,z);b.rotation.y=-angle+Math.PI/2;}}
 for(let i=0;i<6;i++){const a=i*Math.PI/3+Math.PI/6;const x=Math.cos(a)*9.7,z=Math.sin(a)*9.7;mesh(new THREE.BoxGeometry(.95,1.35,.95),accent,x,.65,z);mesh(new THREE.BoxGeometry(1.25,.2,1.25),wall,x,1.38,z);}
 // Distinct infected silhouettes, visible even while the model packs load.
 const zombies:{body:THREE.Group;arms:THREE.Group[];legs:THREE.Group[];index:number;hp:number;cycle:number;deadAt:number;hitAt:number}[]=[];
 const infectedSkin=mat('#83a849'),infectedClothes=[mat('#655047'),mat('#76623f'),mat('#494b48')],infectedEyes=new THREE.MeshBasicMaterial({color:'#ff4535'});materials.push(infectedEyes);
 const cube=new THREE.BoxGeometry(1,1,1);geometries.push(cube);
 function bodyPart(parent:THREE.Object3D,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){const part=new THREE.Mesh(cube,material);part.position.set(x,y,z);part.scale.set(w,h,d);part.castShadow=true;part.receiveShadow=true;parent.add(part);return part;}
 for(let i=0;i<HORDE_SIZE;i++){
  const body=new THREE.Group(),pose=zombiePose(i,0);body.position.set(pose.x,.06,pose.z);body.rotation.y=-pose.angle-Math.PI/2;scene.add(body);
  bodyPart(body,infectedClothes[i%3],0,.65,0,.38,.48,.25);
  bodyPart(body,infectedSkin,0,1.02,.035,.3,.31,.29);
  for(const side of [-1,1])bodyPart(body,infectedEyes,side*.075,1.055,.185,.06,.045,.025);
  const arms:THREE.Group[]=[],legs:THREE.Group[]=[];
  for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.25,.83,0);body.add(arm);bodyPart(arm,infectedSkin,0,-.23,0,.12,.46,.13);arms.push(arm);const leg=new THREE.Group();leg.position.set(side*.11,.43,0);body.add(leg);bodyPart(leg,infectedClothes[i%3],0,-.2,0,.14,.4,.17);legs.push(leg);}
  zombies.push({body,arms,legs,index:i,hp:3,cycle:pose.cycle,deadAt:-1,hitAt:-10});
 }
 // Armed defenders target actual infected instead of firing at empty lanes.
 const uniform=mat('#4164a1'),helmet=mat('#344765'),steel=mat('#d1e0e5'),gunmetal=mat('#303b44'),boots=mat('#4e4240');
 const shotMaterial=new THREE.MeshBasicMaterial({color:'#ffe89c'});materials.push(shotMaterial);
 const fighters:{body:THREE.Group;arm:THREE.Group;legs:THREE.Group[];shot:THREE.Mesh;flash:THREE.Mesh;melee:boolean;deployed:boolean;lastAttack:number;target?:number;shotAt:number;from:THREE.Vector3;to:THREE.Vector3}[]=[];
 for(let i=0;i<24;i++){
  const body=new THREE.Group(),angle=i/24*Math.PI*2,melee=i%3===0;body.position.set(Math.cos(angle)*7.7,.08,Math.sin(angle)*7.7);scene.add(body);
  bodyPart(body,uniform,0,.63,0,.38,.45,.26);bodyPart(body,steel,0,.96,0,.25,.28,.25);bodyPart(body,helmet,0,1.1,0,.32,.12,.3);
  const legs:THREE.Group[]=[];for(const side of [-1,1]){const leg=new THREE.Group();leg.position.set(side*.11,.42,0);body.add(leg);bodyPart(leg,boots,0,-.2,0,.14,.4,.18);legs.push(leg);}
  const arm=new THREE.Group();arm.position.set(.25,.8,0);body.add(arm);bodyPart(arm,uniform,0,-.14,0,.13,.3,.14);
  if(melee){bodyPart(arm,boots,0,-.3,.06,.08,.15,.08);bodyPart(arm,steel,0,-.49,.06,.09,.45,.05);bodyPart(arm,gunmetal,0,-.35,.06,.23,.05,.08);}else{arm.rotation.x=-Math.PI/2;bodyPart(arm,gunmetal,0,-.35,0,.13,.55,.14);bodyPart(arm,boots,0,-.12,.1,.18,.22,.13);}
  const shot=new THREE.Mesh(cube,shotMaterial);shot.scale.set(.045,.045,.32);shot.visible=false;scene.add(shot);const flash=new THREE.Mesh(cube,shotMaterial);flash.scale.set(.16,.16,.16);flash.visible=false;scene.add(flash);
  fighters.push({body,arm,legs,shot,flash,melee,deployed:i<visibleFighters(campaign.troops),lastAttack:-i*.13,target:undefined,shotAt:-10,from:new THREE.Vector3(),to:new THREE.Vector3()});
 }
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),clickables:THREE.Object3D[]=[];let down={x:0,y:0};function pointerDown(e:PointerEvent){down={x:e.clientX,y:e.clientY};}function pointerUp(e:PointerEvent){if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects([...clickables,...tiles],true);if(!hits[0])return;let obj:THREE.Object3D|null=hits[0].object;while(obj){if(obj.userData.captain){handlers.current.onCaptain(obj.userData.captain);return;}if(typeof obj.userData.sector==='number'){if(obj.userData.sector>=0)handlers.current.onSector(obj.userData.sector);return;}obj=obj.parent;}}
 renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
 const animated:{object:THREE.Object3D;mixer:THREE.AnimationMixer;type:string;baseX:number;baseZ:number;phase:number;active:boolean}[]=[],labels:{node:HTMLButtonElement;object:THREE.Object3D}[]=[];const loader=new GLTFLoader();
 async function populate(){try{
 const [base,forest,nature,crew]=await Promise.all(['spacebase','forest','nature','crew'].map(n=>loader.loadAsync(`/models/${n}.glb`)));if(disposed)return;
 function asset(root:THREE.Object3D,name:string,x:number,z:number,height:number,rotation=0){const src=root.getObjectByName(name);if(!src)throw new Error(`World asset ${name} unavailable`);const model=src.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.set(1,1,1);const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());model.scale.setScalar(height/(size.y||1));model.position.set(-center.x*model.scale.x,-box.min.y*model.scale.y,-center.z*model.scale.z);const group=new THREE.Group();group.add(model);group.position.set(x,.475,z);group.rotation.y=rotation;group.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(group);return group;}
 asset(base.scene,'basemodule_A',-.3,-.2,1.75,Math.PI);asset(base.scene,'roofmodule_solarpanels',-.3,-.2,.38).position.y=2.16;asset(base.scene,'lights',1.1,1.2,1.2);asset(base.scene,'cargo_A',-.9,1.3,.45);asset(base.scene,'cargo_B',-.5,1.5,.6);
 sectors.forEach(([q,r],i)=>{if(i>=campaign.territory)return;const x=q*3.22,z=(r+q/2)*3.72;const defense=campaign.captains[i%campaign.captains.length]?.role==='defense';asset(base.scene,defense?'cargodepot_A':i%3===0?'basemodule_B':'basemodule_C',x-.15,z-.25,1.2+(i%2)*.25,i*.65);asset(base.scene,'cargo_A',x+1,z+.9,.4,i);if(campaign.defense>=40&&i%2===0)asset(base.scene,'solarpanel',x+.85,z-.85,.8);});
 let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<120;i++){const a=random()*Math.PI*2,r=15+random()*19;const x=Math.cos(a)*r,z=Math.sin(a)*r;if(x>9&&z>-6&&z<5)continue;const tree=asset(forest.scene,i%2?'Tree_1_A_Color1':'Tree_3_A_Color1',x,z,1.5+random()*2,random()*6.28);tree.position.y=0;}for(let i=0;i<35;i++){const a=random()*Math.PI*2,r=12+random()*21;asset(forest.scene,'Rock_1_D_Color1',Math.cos(a)*r,Math.sin(a)*r,.25+random()*.65,random()*6).position.y=.04;}
 asset(nature.scene,'campfire_stones',-2,2.5,.2).position.y=.08;const firelight=new THREE.PointLight('#ffc568',night?8:1,6);firelight.position.set(-2,.6,2.5);scene.add(firelight);
 function person(x:number,z:number,color:string,type:string,height:number,active:boolean,id?:string,phase=0,waiting=false){const model=cloneRig(crew.scene);model.position.set(0,0,0);model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.setScalar(height/(size.y||1));model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;const m=new THREE.MeshStandardMaterial({color,roughness:.75,flatShading:true});o.material=m;materials.push(m);}});const group=new THREE.Group();group.add(model);group.position.set(x,.47,z);scene.add(group);if(id){group.userData.captain=id;clickables.push(group);const label=document.createElement('button');label.className=`world-label ${waiting?'is-waiting':active?'is-working':''}`;const caption=document.createElement('span');const fullName=state.current.captains.find(c=>c.id===id)?.name||'Captain';caption.textContent=fullName.length>24?fullName.slice(0,23)+'…':fullName;label.title=fullName;label.dataset.captain=id;label.dataset.show=String(active||waiting);label.appendChild(caption);const dot=document.createElement('i');dot.style.backgroundColor=waiting?'#db9655':color;if(waiting){dot.textContent='?';}label.insertBefore(dot,caption);label.setAttribute('aria-label',`Select captain ${caption.textContent}`);label.onclick=()=>handlers.current.onCaptain(id);mount.appendChild(label);labels.push({node:label,object:group});}
 const mixer=new THREE.AnimationMixer(model);const clip=crew.animations.find(c=>c.name===(waiting?'Waving':active?(type==='defense'?'Hammering':'Walking_A'):'Idle_A'));if(clip)mixer.clipAction(clip).play();animated.push({object:group,mixer,type,baseX:x,baseZ:z,phase,active});return group;}
 campaign.captains.forEach((c,i)=>{const [q,r]=sectors[i%Math.max(1,campaign.territory)];const slot=Math.floor(i/Math.max(1,campaign.territory)),x=q*3.22+.8-Math.min(slot,3)*.5,z=(r+q/2)*3.72+.9+Math.floor(slot/4)*.35;person(x,z,palette[i%4],c.role,.9,c.active,c.id,i*2,c.status==='waiting');for(let j=0;j<c.subagents;j++)person(x-.5-j*.3,z+.5,palette[i%4],c.role,.5,c.active,undefined,i+j);});


 for(const gltf of [base,forest,nature,crew])gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.push(o.geometry);const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{materials.push(m);Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)textures.push(v);});});}});
 setLoading(false);
 }catch(e){if(!disposed){console.error(e);setFailed('Some world assets could not load. Refresh to try again.');setLoading(false);}}}
 populate();const clock=new THREE.Clock(),v=new THREE.Vector3();const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;let lastRender=0;
 const resize=()=>{const w=mount.clientWidth,h=mount.clientHeight;renderer.setSize(w,h);const ratio=w/h;camera.left=-13.8*ratio;camera.right=13.8*ratio;camera.top=13.8;camera.bottom=-13.8;camera.updateProjectionMatrix();};const ro=new ResizeObserver(resize);ro.observe(mount);resize();
 const animate=(now:number)=>{if(disposed)return;frame=requestAnimationFrame(animate);if(now-lastRender<30)return;lastRender=now;const dt=Math.min(clock.getDelta(),.08),t=clock.elapsedTime;animated.forEach(a=>{if(!reduced){a.mixer.update(dt);if(a.active&&a.type==='frontline'){a.object.position.x=a.baseX+Math.sin(t*.4+a.phase)*.5;a.object.rotation.y=Math.cos(t*.4+a.phase)>0?Math.PI/2:-Math.PI/2;}if(a.type==='fighter'){a.object.position.x=a.baseX+Math.sin(t*.5+a.phase)*.3;a.object.rotation.y=-Math.atan2(a.baseZ,a.baseX)-Math.PI/2;}} });
 zombies.forEach(z=>{const {body,arms,legs,index}=z,pose=zombiePose(index,reduced?0:t),stride=Math.sin(t*5+index);if(pose.cycle!==z.cycle){z.cycle=pose.cycle;z.hp=3;z.deadAt=-1;}
  body.visible=z.deadAt<0||t-z.deadAt<1.2;body.position.set(pose.x,.06+(reduced?0:Math.abs(stride)*.025),pose.z);body.rotation.x=z.deadAt>=0&&!reduced?-Math.min(1,(t-z.deadAt)/.8)*Math.PI/2:pose.falling&&!reduced?-(pose.age-pose.travel-10)*Math.PI/4:0;
  body.scale.setScalar(t-z.hitAt<.12?1.12:1);body.rotation.z=reduced?0:Math.sin(t*2+index)*.04;
  arms.forEach((arm,j)=>{arm.rotation.x=reduced?-1.1:pose.attacking?-1.25+Math.sin(t*7+index+j)*.5:-.85+stride*.16;});legs.forEach((leg,j)=>{leg.rotation.x=reduced||pose.attacking?0:stride*(j?-.3:.3);});});
 const targets=zombies.map(z=>({index:z.index,x:z.body.position.x,z:z.body.position.z,alive:z.hp>0&&!zombiePose(z.index,reduced?0:t).falling}));
 fighters.forEach((f,i)=>{
  f.body.visible=i<visibleFighters(state.current.troops);f.shot.visible=false;f.flash.visible=false;if(!f.body.visible){f.deployed=false;return;}if(!f.deployed){f.body.position.set(.7,.08,1.4);f.deployed=true;}
  const target=nearestTarget(f.body.position.x,f.body.position.z,targets,f.melee?4:9),homeAngle=i/24*Math.PI*2;
  const destination=new THREE.Vector3(Math.cos(homeAngle)*7.7,.08,Math.sin(homeAngle)*7.7);
  if(target&&f.melee){const angle=Math.atan2(target.z,target.x);destination.set(target.x-Math.cos(angle)*.65,.08,target.z-Math.sin(angle)*.65);}
  const moving=f.body.position.distanceTo(destination)>.08;
  if(!reduced){const distance=f.body.position.distanceTo(destination);f.body.position.lerp(destination,Math.min(1,dt*2.8/Math.max(distance,.001)));}
  if(target)f.body.rotation.y=Math.atan2(target.x-f.body.position.x,target.z-f.body.position.z);else f.body.rotation.y=-homeAngle+Math.PI/2;
  f.legs.forEach((leg,j)=>{leg.rotation.x=!reduced&&moving?Math.sin(t*8+i)*(j?-.4:.4):0;});
  const inReach=target&&Math.hypot(target.x-f.body.position.x,target.z-f.body.position.z)<(f.melee?1.15:9);
  if(!reduced&&inReach&&t-f.lastAttack>(f.melee?1.2:2.4)){
   f.lastAttack=t;f.target=target.index;f.shotAt=t;f.from.copy(f.body.position).y=.85;f.to.set(target.x,.85,target.z);
   const enemy=zombies[target.index];enemy.hp-=f.melee?2:1;enemy.hitAt=t;if(enemy.hp<=0){enemy.deadAt=t;target.alive=false;}
  }
  const since=t-f.lastAttack;f.arm.rotation.x=f.melee?(since<.5&&!reduced?-1.7+Math.sin(since/.5*Math.PI)*2.5:-.3):-Math.PI/2;
  if(!f.melee&&!reduced&&t-f.shotAt<.22){f.shot.visible=true;f.shot.position.lerpVectors(f.from,f.to,Math.min(1,(t-f.shotAt)/.22));f.shot.lookAt(f.to);f.flash.visible=t-f.shotAt<.07;f.flash.position.copy(f.from).addScaledVector(f.to.clone().sub(f.from).normalize(),.45);}
 });
 controls.update();labels.forEach(l=>{v.copy(l.object.position);v.y+=1.45;v.project(camera);l.node.style.transform=`translate(-50%,-100%) translate(${(v.x*.5+.5)*mount.clientWidth}px,${(-v.y*.5+.5)*mount.clientHeight}px)`;l.node.style.visibility=v.z>1||!(l.node.dataset.show==='true'||l.node.dataset.captain===focused.current)?'hidden':'visible';});renderer.render(scene,camera);};frame=requestAnimationFrame(animate);
 return()=>{cameraMemory.current={position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom};disposed=true;cancelAnimationFrame(frame);ro.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);labels.forEach(l=>l.node.remove());new Set(geometries).forEach(g=>g.dispose());new Set(materials).forEach(m=>m.dispose());new Set(textures).forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();selectionRing.current=null;};
 },[Math.floor(campaign.territory),Math.floor(campaign.defense/20),signature,night]);
 return <div className="world-container" ref={host}>{loading&&!failed&&<div className="world-loading"><span/>Arriving at your outpost…</div>}{failed&&<div className="world-error" role="alert">{failed}</div>}</div>;
}
