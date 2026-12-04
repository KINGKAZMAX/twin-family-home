import {Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Color, Vector3, GLTFLoader, OrbitControls, SRGBColorSpace, ACESFilmicToneMapping} from '../../v3/model/three-tools.js';

import {MeshoptDecoder} from '../../v3/model/meshopt-decoder.js';

const by = id => document.getElementById(id);
const stage=by('stage'), select=by('scheme'), locationSelect=by('place'), joy=by('joy'), still=by('still');
const params=new URLSearchParams(window.location.search);
select.value=params.get('scheme')==='three'?'three':'two';
let mode=['cut','eye'].includes(params.get('mode'))?params.get('mode'):'all';
let view=params.get('place')||'',level=Number(params.get('level'))||1,model,data,world,camera,renderer,orbit;
let frame=0,last=0,drag,stick,ax=0,ay=0,yaw=0,pitch=0,serial=0,isLoading=false;
const keys=new Set(),cache=new Map(),startTarget=new Vector3();
const pos=(x,y,h)=>new Vector3(x,h,-y);
const option=(key,text)=>new Option(text,String(key));
const tip=by('tip');
// 同一实体的表面参数切换，三种方案共用一份几何。
const finishes={
  sand:{},
  stone:{wall:['#d1d2ce',.88],partition:['#ece9e0',.81],rim:['#b6b8b3',.74],tile:['#a7a6a0',.49],seam:['#8b8b83',.76],wood:['#705142',.62],lightwood:['#90705b',.64],glaze:['#dddcd3',.38]},
  clay:{wall:['#c99378',.94],partition:['#eee1d1',.87],rim:['#b78971',.83],tile:['#c9a88f',.71],seam:['#a88a72',.80],wood:['#996d4d',.71],lightwood:['#c29668',.72],glaze:['#efe5d1',.42]}
};
const finishSelect=by('finish'),originals=new WeakMap();
function applyFinish(){
 if(!model)return;
 const seen=new Set(),preset=finishes[finishSelect.value]||finishes.sand;
 model.traverse(o=>{
   if(!o.isMesh)return;
   for(const m of (Array.isArray(o.material)?o.material:[o.material])){
     if(seen.has(m)||!m.color)continue;
     seen.add(m);
     if(!originals.has(m))originals.set(m,{color:m.color.clone(),roughness:m.roughness});
     const entry=preset[m.name],orig=originals.get(m);
     if(entry){m.color.set(entry[0]);m.roughness=entry[1];}
     else{m.color.copy(orig.color);m.roughness=orig.roughness;}
   }
 });
 nextFrame();
}
finishSelect.addEventListener('change',applyFinish);
function setControls() {
  const label=mode==='all'?'拖动旋转，双指缩放。手机横过来看更宽。':mode==='cut'?'从上方看房间和公共楼梯，墙身已切低。拖动可转向。':'左摇杆步行，右侧拖动环顾。键盘 W A S D 可移动，换层选位置。';
  tip.textContent=label;
  for(const el of document.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',String(el.dataset.mode===mode));
  stage.classList.toggle('eye',mode==='eye');joy.hidden=mode!=='eye'; 
  locationSelect.hidden=mode==='all';locationSelect.replaceChildren();
  if(!data)return;
  if(mode==='cut'){ data.floors.forEach(f=>locationSelect.add(option(f.level,f.title)));locationSelect.value=String(level); }
  if(mode==='eye'){data.places.forEach(v=>locationSelect.add(option(v.id,v.title)));locationSelect.value=view;}
}
function nextFrame(){if(!frame)frame=requestAnimationFrame(draw)}
function resetMove(){keys.clear();ax=ay=0;drag=stick=null;joy.firstElementChild.style.transform='';}
function resized(){if(!renderer)return;const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();if(mode!=='eye'&&data)pose();nextFrame();}
function init(){
  world=new Scene();world.background=new Color('#e8e4da');camera=new PerspectiveCamera(45,1,.05,180);
  renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));stage.prepend(renderer.domElement);
  world.add(new HemisphereLight(0xfff7e8,0xb7aaa0,1.52));const sun=new DirectionalLight(0xffe6be,2.3);sun.position.set(14,23,9);sun.target.position.set(4,3,-3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:12,bottom:-12,near:.2,far:50});
  sun.shadow.bias=-.0003;sun.shadow.normalBias=.014;world.add(sun,sun.target);
  const fill=new DirectionalLight(0xf2f5ff,.83);fill.position.set(-6,7,-8);world.add(fill);
  orbit=new OrbitControls(camera,renderer.domElement);orbit.enablePan=false;orbit.maxPolarAngle=Math.PI*.485;orbit.enableDamping=false;orbit.addEventListener('change',nextFrame);
  renderer.domElement.addEventListener('pointerdown',e=>{if(mode!=='eye'||drag||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);e.preventDefault();});
  renderer.domElement.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;yaw-=(e.clientX-drag.x)*.005;pitch=Math.max(-1.3,Math.min(1.3,pitch-(e.clientY-drag.y)*.005));drag.x=e.clientX;drag.y=e.clientY;nextFrame()});
  for(const ev of ['pointercancel','pointerup','lostpointercapture'])renderer.domElement.addEventListener(ev,e=>{if(drag?.id===e.pointerId)drag=null;});
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();still.hidden=false;by('status').textContent='图形资源暂时不足，先看轴测图。';resetMove();});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{still.hidden=true;by('status').textContent='';nextFrame()});
  if(window.ResizeObserver)new ResizeObserver(resized).observe(stage);else window.addEventListener('resize',resized);
  resized();
}
function pose(){
 if(!model||!data)return;
 resetMove();
 const floor=data.floors.find(f=>f.level===level)||data.floors[0];
 let place=data.places.find(p=>p.id===view)||data.places[0];view=place.id;
 for(const child of model.children){
   const [tag,layer,part]=child.name.split('_');const layerNum=Number(layer);
   child.visible=(mode!=='cut') || (tag==='level' && layerNum===floor.level && part!=='high' && part!=='glasshigh' && part!=='cap');
 }
 orbit.enabled=mode!=='eye';camera.fov=mode==='eye'?72:40;
 if(mode==='eye'){
   camera.position.copy(pos(...place.eye));const f=pos(...place.target).sub(camera.position).normalize();
   yaw=Math.atan2(-f.x,-f.z);pitch=Math.asin(f.y);
   camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);
 }else{
   const full=mode==='all',height=data.floors.at(-1).h;
   const target=pos(4,3.2,full?height*.48+.7:floor.h+.7);
   orbit.target.copy(target);let dir=full?new Vector3(1.04,.85,1.38):new Vector3(.30,1.65,1.03);
   const vFov=camera.fov*Math.PI/180;let width=full?14.4:11.8;
   const distance=Math.max((full?18.0:14.0)*.5/Math.tan(vFov/2),width*.5/(Math.tan(vFov/2)*Math.max(.25,camera.aspect)));
   camera.position.copy(target).addScaledVector(dir.normalize(),distance);camera.lookAt(target);orbit.minDistance=5;orbit.maxDistance=85;orbit.update();
 }
 renderer.shadowMap.needsUpdate=true;camera.updateProjectionMatrix();setControls();nextFrame();
}
function distanceToWall(x,y,w){const [u,v,a,b]=w,dx=a-u,dy=b-v,s=dx*dx+dy*dy;const t=s?Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/s)):0;return Math.hypot(x-u-t*dx,y-v-t*dy);}
function canWalk(x,y){
 const p=data.places.find(p=>p.id===view),f=data.floors.find(f=>f.level===p.level);
 if(!f)return false;
 if(p.level===1?(x<-.65||x>8.65||y< -4.3||y>8.4):(x<.15||x>7.85||y< -1.35||y>7.85))return false;
 if(f.level>1 && x>.1 && x<2.54 && y>1.42 && y<4.84)return false;
 if(f.blockers.some(w=>distanceToWall(x,y,w)<.16))return false;
 return !(f.furniture||[]).some(s=>{
   if(s.length===3)return Math.hypot(x-s[0],y-s[1])<s[2]+.14;
   return Math.hypot(Math.max(s[0]-x,0,x-s[2]),Math.max(s[1]-y,0,y-s[3]))<.14;
 });
}
function draw(t){
 frame=0;let dt=last?Math.min(.06,(t-last)/1000):.016;last=t;
 if(mode==='eye'&&model){
   let sx=ax+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
   let sy=ay+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
   const scale=1.55*dt/Math.max(1,Math.hypot(sx,sy));
   let dx=(sx*Math.cos(yaw)-sy*Math.sin(yaw))*scale,dz=(-sx*Math.sin(yaw)-sy*Math.cos(yaw))*scale;
   let p=camera.position;if((dx||dz)&&canWalk(p.x+dx,-p.z))p.x+=dx;if((dx||dz)&&canWalk(p.x,-(p.z+dz)))p.z+=dz;
   camera.rotation.set(pitch,yaw,0,'YXZ');if(sx||sy)nextFrame();
 }
 if(renderer&&world)renderer.render(world,camera);
}
async function loadScheme(){
 const token=++serial,scheme=select.value;isLoading=true;finishSelect.disabled=true;data=undefined;setControls();still.src=scheme+'.webp';still.hidden=false;by('status').textContent='正在打开三维住宅…';
 try{
  if(!renderer)init();
  if(!cache.has(scheme)){
   const load=Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(scheme+'.glb'),fetch(scheme+'.json').then(r=>{if(!r.ok)throw Error('read');return r.json();})]);cache.set(scheme,load);load.catch(()=>cache.delete(scheme));
  }
  const [glb,meta]=await cache.get(scheme);if(token!==serial)return;
  if(model)world.remove(model);model=glb.scene;model.traverse(o=>{if(o.isMesh){o.castShadow=!o.material.transparent;o.receiveShadow=true;}});world.add(model);data=meta;isLoading=false;finishSelect.disabled=false;applyFinish();
  if(!data.floors.some(f=>f.level===level))level=1;if(!data.places.some(p=>p.id===view))view=data.places[0].id;
  pose();renderer.render(world,camera);still.hidden=true;by('status').textContent='';
 }catch(err){if(token!==serial)return;isLoading=false;by('status').textContent='当前显示轴测图，可返回方案逐层看平面。';console.warn(err);}
}
for(const b of document.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>{if(isLoading||!data)return;mode=b.dataset.mode;pose();});
locationSelect.addEventListener('change',()=>{if(mode==='cut')level=Number(locationSelect.value);else view=locationSelect.value;pose();});
select.addEventListener('change',()=>{const url=new URL(location.href);url.searchParams.set('scheme',select.value);history.replaceState(null,'',url);level=1;view='';loadScheme();});
function joyMove(e){const r=joy.getBoundingClientRect(),x=e.clientX-(r.x+r.width*.5),y=e.clientY-(r.y+r.height*.5),limit=r.width*.33;const n=Math.max(1,Math.hypot(x,y)/limit);ax=x/n/limit;ay=-y/n/limit;joy.firstElementChild.style.transform='translate('+ax*limit+'px,'+-ay*limit+'px)';nextFrame();}
joy.addEventListener('pointerdown',e=>{if(stick!==null&&stick!==undefined)return;stick=e.pointerId;joy.setPointerCapture(e.pointerId);e.preventDefault();joyMove(e)});
joy.addEventListener('pointermove',e=>{if(stick===e.pointerId)joyMove(e)});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(ev,e=>{if(stick===e.pointerId){ax=ay=0;stick=null;joy.firstElementChild.style.transform=''}})
window.addEventListener('keydown',e=>{if(mode!=='eye'||e.target.tagName==='SELECT'||!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;keys.add(e.code);e.preventDefault();nextFrame()});window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',resetMove);window.addEventListener('pagehide',resetMove);
loadScheme();
