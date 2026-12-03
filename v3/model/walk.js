import {Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Color, Vector3, Raycaster, MathUtils, ACESFilmicToneMapping, SRGBColorSpace, GLTFLoader, OrbitControls} from './three-tools.js';

import {MeshoptDecoder} from './meshopt-decoder.js';
import {finishOptions, applyFinish} from './finishes.js';

const $ = id => document.getElementById(id);
const room = $('room');
const offline = window.embeddedAssets;
const localFile = location.protocol === 'file:';
const embedded = window.parent !== window;
const query = new URLSearchParams(location.search);
const views = [
  ['exterior','正立面与入口','house'],
  ['kitchen','首层 L 形共厨','house'],
  ['tea-detail','茶席细部','house'],
  ['living','首层茶席','house'],
  ['suite','二层甲套','house'],
  ['dining','首层餐厅','house'],
  ['bedroom','后置卧室','house'],
  ['bath','独卫','house'],
  ['roof','上人天台','roof'],
  ['roof-cut','屋顶鸟瞰','roof'],
  ['upper-cut','二层剖切','upper'],
  ['ground-cut','首层剖切','ground']
];
const places = {
  living:{eye:[2.33,4.37,1.58],at:[.88,6.77,1.03],label:'首层 · 茶席',photo:'living'},
  kitchen:{eye:[5.20,.51,1.61],at:[7.04,1.22,1.02],label:'首层 · 共厨',photo:'kitchen'},
  entry:{eye:[4,-2.85,1.56],at:[4,2.15,1.40],label:'前院 · 入口',photo:'exterior'},
  dining:{eye:[5.68,4.33,1.56],at:[6.55,6.00,.98],label:'首层 · 餐厅',photo:'dining'},
  suite:{eye:[3.46,1.56,4.87],at:[1.10,-.72,4.17],label:'二层 · 甲套前厅',photo:'suite'},
  east:{eye:[4.54,1.56,4.87],at:[6.90,-.72,4.17],label:'二层 · 乙套前厅',photo:'suite'},
  bedroom:{eye:[2.23,4.46,4.86],at:[1.16,6.85,4.30],label:'二层 · 甲套后卧室',photo:'bedroom'},
  bedEast:{eye:[5.77,4.46,4.86],at:[6.84,6.85,4.30],label:'二层 · 乙套后卧室',photo:'bedroom'},
  bath:{eye:[1.17,2.43,4.85],at:[.72,3.75,4.14],label:'二层 · 中段独卫',photo:'bath'},
  stair:{eye:[4.65,3.46,4.86],at:[4.70,2.35,4.65],label:'二层 · 共用平台',photo:'upper-cut'},
  roof:{eye:[6.83,-.83,8.16],at:[3.80,4.95,7.25],label:'屋顶 · 上人天台',photo:'roof'}
};
const world = (x,y,z) => new Vector3(x,z,-y);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map(), keys = new Set(), lookHeld = new Set();
const ray = new Raycaster(), direction = new Vector3(), origin = new Vector3();
const eyeHeight = 1.56, storey = 3.30;
const currentPlace = Object.prototype.hasOwnProperty.call(places,query.get('place')) ? query.get('place') : 'entry';
let finish = finishOptions.find(x=>x.id===query.get('finish'))?.id || finishOptions[0].id;
let scene, camera, renderer, controls, current, blockers=[];
let mode='loading', still='exterior', serial=0, yaw=0, pitch=0, feet=0;
let previous=0, frame=0, statusTimer, lookPointer=null, joyPointer=null, sideAxis=0, forwardAxis=0;
room.classList.toggle('embedded',embedded);
$('jump').value=currentPlace;

function notifyParent(type){
  if(embedded)window.parent.postMessage({kind:'twin-home',type},localFile?'*':location.origin);
}
function status(text,temporary=false){
  clearTimeout(statusTimer);$('status').textContent=text;
  if(temporary) statusTimer=setTimeout(()=>{$('status').textContent=''},3200);
}
function setMode(value){
  clearInput();mode=value;
  room.classList.remove('loading','walk','orbit','photo');room.classList.add(value);
  if(renderer)renderer.domElement.hidden=value==='photo';
  $('still').hidden=value==='walk'||value==='orbit';
  $('immersive').hidden=value!=='walk';$('photoStrip').hidden=value!=='photo';
  if(controls)controls.enabled=value==='orbit';
}
function selectStill(key){
  const view=views.find(v=>v[0]===key)||views[0];still=view[0];
  const image=still==='exterior'?'walk-entry.webp':still+'.jpg';
  $('still').src=offline?.[image]||image;$('still').alt=view[1]+'模型效果图';$('place').textContent=view[1];
  for(const b of $('photoStrip').children)b.setAttribute('aria-pressed',String(b.dataset.photo===still));
}
function photoMode(key=still,notice=''){
  serial++;setMode('photo');selectStill(key);status(notice);notifyParent('ready');
}
for(const [key,label] of views){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.photo=key;
  b.addEventListener('click',()=>photoMode(key));$('photoStrip').append(b);
}
function setPose(name){
  const pt=places[name]||places.entry;
  const p=world(...pt.eye),t=world(...pt.at).sub(p).normalize();camera.position.copy(p);
  yaw=Math.atan2(-t.x,-t.z);pitch=Math.asin(t.y);feet=p.y-eyeHeight;
  camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);$('place').textContent=pt.label;
}
function init(){
  if(renderer)return;
  renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;
  const canvas=renderer.domElement;canvas.hidden=true;canvas.setAttribute('aria-label','第一人称住宅模型，拖动画面可以环顾');room.prepend(canvas);
  scene=new Scene();scene.background=new Color('#dedddc');
  camera=new PerspectiveCamera(69,1,.035,120);
  scene.add(new HemisphereLight(0xfff6e7,0xbbb3ad,1.90));
  const sun=new DirectionalLight(0xffedcf,2.65);sun.position.set(12,16,8);sun.target.position.set(4,2,-3);scene.add(sun,sun.target);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:45});
  sun.shadow.normalBias=.018;sun.shadow.bias=-.0002;
  const fill=new DirectionalLight(0xe4edff,.65);fill.position.set(-6,8,-4);scene.add(fill);
  controls=new OrbitControls(camera,canvas);controls.enabled=false;controls.enableDamping=true;
  controls.minDistance=1.9;controls.maxDistance=38;controls.maxPolarAngle=Math.PI*.485;
  controls.addEventListener('change',requestFrame);
  const resize=()=>{const w=room.clientWidth,h=room.clientHeight;
    renderer.setSize(w,h,false);camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();requestFrame()};
  if(window.ResizeObserver)new ResizeObserver(resize).observe(room);else window.addEventListener('resize',resize);
  resize();
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();photoMode(places[$('jump').value].photo,'图形资源不足，已切换到静态图。')});
  canvas.addEventListener('webglcontextrestored',()=>show3d('walk'));
  canvas.addEventListener('pointerdown',e=>{
    if(!panelClosed()){closePanels();return}
    if(mode!=='walk'||lookPointer||e.button!==0)return;
    lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==lookPointer?.id||mode!=='walk')return;
    const scale=Math.min(.0065,1.85/Math.max(280,Math.min(room.clientWidth,room.clientHeight)));
    yaw-=(e.clientX-lookPointer.x)*scale; pitch=MathUtils.clamp(pitch-(e.clientY-lookPointer.y)*scale,-1.40,1.40);
    lookPointer.x=e.clientX;lookPointer.y=e.clientY;requestFrame();
  });
  const end=e=>{if(lookPointer?.id===e.pointerId)lookPointer=null};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
}
function getScene(key){
  if(!cache.has(key)){
    const file=key+'-mobile.glb';
    const promise=offline?loader.parseAsync(Uint8Array.from(atob(offline[file]),c=>c.charCodeAt(0)).buffer,''):loader.loadAsync(file);
    cache.set(key,promise.then(({scene:object})=>{
      object.traverse(n=>{if(!n.isMesh)return;
        const materials=Array.isArray(n.material)?n.material:[n.material];
        const glass=materials.some(m=>/glass|玻璃/i.test(m.name));
        if(glass)for(const m of materials){m.transparent=true;m.opacity=.30;m.depthWrite=false;m.roughness=.15}
        n.castShadow=!glass;n.receiveShadow=!glass;
      });return object;
    }).catch(e=>{cache.delete(key);throw e}));
  }
  return cache.get(key);
}
async function show3d(kind){
  const token=++serial,name=$('jump').value;
  const model=kind==='walk'?'house':$('layer').value;
  status('正在载入三维住宅…');
  try{
    init();const object=await getScene(model);if(token!==serial)return;
    if(current!==object){
      if(current)scene.remove(current);current=object;scene.add(object);object.updateMatrixWorld(true);
      blockers=[];object.traverse(n=>{if(n.isMesh&&(/_Lime$|_Brick[0-3]$|_Glass$/.test(n.name)||/^(F[12]_(Wood|Light_oak|Linen|Bedding)|G_Clay|R_Frame)$/.test(n.name)))blockers.push(n)});
      renderer.shadowMap.needsUpdate=true;
    }
    applyFinish(current,finish);setMode(kind);
    if(kind==='walk')setPose(name);else{
      const h={house:3.4,ground:1.1,upper:4.1,roof:6.8}[model];
      controls.target.set(4,h,-3.6);camera.position.copy(model==='house'?world(15,-18,11):world(11.8,-9.4,h+12));
      camera.lookAt(controls.target);controls.update();$('place').textContent='旋转模型';
    }
    status(kind==='orbit'?'拖动旋转，双指缩放。':'',true);
    requestFrame();notifyParent('ready');
  }catch(e){
    if(token===serial){console.warn('Three.js 住宅模型加载失败',e);photoMode(places[name].photo,'三维暂时不可用。可先看静态图，或在右上角工具中重试步行视图。')}
  }
}
function nextHeight(x,y,currentFeet){
  const inside=x>=2.76&&x<=5.24&&y>=3.90&&y<=7.80;
  if(!inside)return MathUtils.clamp(Math.round(currentFeet/storey)*storey,0,2*storey);
  const run=MathUtils.clamp((y-3.95)/(6.47-3.95),0,1);
  const relief=y>=6.47?1.65:(x<4?1.65*run:storey-1.65*run);
  return MathUtils.clamp(Math.round((currentFeet-relief)/storey),0,1)*storey+relief;
}
function tryMove(dx,dz){
  if((!dx&&!dz)||!camera)return;
  const p=camera.position,x=p.x+dx,y=-(p.z+dz);
  if(x < (feet>0.20?.18:-3) || x > (feet>0.20?7.82:11) || y<(feet>0.20?-1.32:-4.3)||y>(feet>0.20?7.82:9.5))return;
  if(y>3.96&&y<6.42&&Math.min(x,p.x)<4&&Math.max(x,p.x)>=4)return;
  const delta=direction.set(dx,0,dz),dist=delta.length();
  const h=nextHeight(x,y,feet);if(Math.abs(h-feet)>.38)return;
  if(blockers.length){
    delta.normalize();ray.far=dist+.13;
    for(const level of [.42,.94]){ray.set(origin.set(p.x,feet+level,p.z),delta);if(ray.intersectObjects(blockers,false).length)return}
  }
  p.x=x;p.z=-y;feet=h;p.y=feet+eyeHeight;
}
function move(f,s,step){
  const length=Math.hypot(f,s);
  if(length>1){f/=length;s/=length}
  tryMove((-Math.sin(yaw)*f+Math.cos(yaw)*s)*step,0);
  tryMove(0,(-Math.cos(yaw)*f-Math.sin(yaw)*s)*step);
}
function requestFrame(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(draw);
}
function draw(time){
  frame=0;if(!renderer||document.hidden||(mode!=='walk'&&mode!=='orbit'))return;
  const dt=Math.min(.045,Math.max(0,(time-previous)/1000));previous=time;
  if(mode==='walk'){
    const h=Number(lookHeld.has('right'))-Number(lookHeld.has('left'));
    const v=Number(lookHeld.has('up'))-Number(lookHeld.has('down'));
    yaw-=h*dt*1.32;pitch=MathUtils.clamp(pitch+v*dt*1.12,-1.40,1.40);
    const f=forwardAxis+Number(keys.has('forward'))-Number(keys.has('back'));
    const s=sideAxis+Number(keys.has('right'))-Number(keys.has('left'));
    if(f||s)move(f,s,dt*1.62);
    camera.rotation.set(pitch,yaw,0);
    if(f||s||h||v)requestFrame();
  }else controls.update();
  renderer.render(scene,camera);
}
const pad=$('pad'), stick=$('stick');
function stopStick(){
  joyPointer=null;sideAxis=0;forwardAxis=0;stick.style.transform='';
}
function clearInput(){
  keys.clear();lookHeld.clear();lookPointer=null;stopStick();
}
function setStick(e){
  const rect=pad.getBoundingClientRect(),r=rect.width*.36;
  let x=(e.clientX-rect.left-rect.width/2)/r,y=(e.clientY-rect.top-rect.height/2)/r;
  const mag=Math.hypot(x,y);
  if(mag>1){x/=mag;y/=mag}
  const dead=.1;
  forwardAxis=mag<dead?0:-y;sideAxis=mag<dead?0:x;
  stick.style.transform='translate('+Math.round(x*r*.74)+'px,'+Math.round(y*r*.74)+'px)';
  requestFrame();
}
pad.addEventListener('pointerdown',e=>{
  if(mode!=='walk'||joyPointer!==null||!panelClosed()||e.button!==0)return;
  e.preventDefault();joyPointer=e.pointerId;pad.setPointerCapture(e.pointerId);setStick(e);
});
pad.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)setStick(e)});
for(const name of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(name,e=>{
  if(e.pointerId===joyPointer)stopStick();
});
const unit={forward:[1,0],back:[-1,0],left:[0,-1],right:[0,1]};
for(const b of pad.querySelectorAll('button')){
  b.addEventListener('click',e=>{if(e.detail===0&&mode==='walk'){move(...unit[b.dataset.step],.19);requestFrame()}});
}
for(const b of document.querySelectorAll('[data-look]')){
  let pressed=false,start=0;
  const label=b.dataset.look;
  function nudge(){
    yaw+=label==='left'?.12:label==='right'?-.12:0;
    pitch=MathUtils.clamp(pitch+(label==='up'?.12:label==='down'?-.12:0),-1.40,1.40);
    requestFrame();
  }
  b.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;e.preventDefault();pressed=true;start=performance.now();b.setPointerCapture(e.pointerId);
    lookHeld.add(label);requestFrame();
  });
  function release(e){
    if(pressed&&e.type==='pointerup'&&performance.now()-start<85)nudge();
    pressed=false;lookHeld.delete(label);
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,release);
  b.addEventListener('click',e=>{if(e.detail===0)nudge()});
}
const movement={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
const looking={KeyI:'up',KeyK:'down',KeyJ:'left',KeyL:'right'};
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'){closePanels();clearInput();return}
  if(mode!=='walk'||!panelClosed()||e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return;
  if(movement[e.code]){e.preventDefault();keys.add(movement[e.code]);requestFrame()}
  if(looking[e.code]){e.preventDefault();lookHeld.add(looking[e.code]);requestFrame()}
});
window.addEventListener('keyup',e=>{keys.delete(movement[e.code]);lookHeld.delete(looking[e.code])});
window.addEventListener('blur',clearInput);
window.addEventListener('pagehide',()=>{
  clearInput();closePanels();cancelAnimationFrame(frame);frame=0;
});
window.addEventListener('pageshow',()=>{
  clearInput();previous=performance.now();requestFrame();
});
document.addEventListener('visibilitychange',()=>{clearInput();if(!document.hidden)requestFrame()});
room.addEventListener('contextmenu',e=>{if(e.target.closest('#immersive')||e.target.tagName==='CANVAS')e.preventDefault()});
const panels=[[$('materials'),$('finishPanel')],[$('tools'),$('toolPanel')]];
function panelClosed(){return !room.classList.contains('panel-open')}
function closePanels(){
  room.classList.remove('panel-open');
  for(const [b,p] of panels){p.hidden=true;b.setAttribute('aria-expanded','false')}
}
for(const [b,p] of panels){
  b.addEventListener('click',()=>{const opening=p.hidden;closePanels();clearInput();
    if(opening){room.classList.add('panel-open');p.hidden=false;b.setAttribute('aria-expanded','true')}
  });
}
for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>{
  const caller=panels.find(([,p])=>p.contains(b))?.[0];closePanels();caller?.focus();
});
const swatches={oak:['#eee5d6','#bea080','#b3aba0'],mineral:['#d9d7d4','#64615d','#a29b8c'],clay:['#ecd8be','#b56e51','#8c6a53']};
function markFinish(){
  room.dataset.finish=finish;
  for(const b of $('finishList').children)b.setAttribute('aria-pressed',String(b.dataset.finish===finish));
  const cols=swatches[finish];if(cols)document.querySelector('.sample').style.background='linear-gradient(110deg,'+cols[0]+' 45%,'+cols[1]+' 46%)';
}
for(const style of finishOptions){
  const b=document.createElement('button');b.type='button';b.className='swatch';b.dataset.finish=style.id;
  const band=document.createElement('span');band.className='chips';band.setAttribute('aria-hidden','true');
  for(const hex of swatches[style.id]||[]){const chip=document.createElement('i');chip.style.background=hex;band.append(chip)}
  const info=document.createElement('span'),title=document.createElement('strong'),desc=document.createElement('small');
  title.textContent=style.title;desc.textContent=style.description;info.append(title,desc);b.append(band,info);
  b.addEventListener('click',()=>{
    finish=style.id;markFinish();closePanels();
    if(current&&mode!=='photo'){applyFinish(current,finish);requestFrame();status(style.title,true)}
    else show3d('walk');
  });$('finishList').append(b);
}
markFinish();
$('dismissRotate').addEventListener('click',()=>{$('rotateHint').hidden=true});
$('jump').addEventListener('change',()=>{closePanels();show3d('walk');room.focus({preventScroll:true})});
$('layer').addEventListener('change',()=>{closePanels();show3d('orbit')});
$('start').addEventListener('click',()=>{closePanels();show3d('walk')});
$('orbit').addEventListener('click',()=>{closePanels();show3d('orbit')});
$('photos').addEventListener('click',()=>{closePanels();photoMode(places[$('jump').value].photo)});
$('screen').addEventListener('click',async()=>{
  closePanels();
  if(document.fullscreenElement){
    try{await document.exitFullscreen()}catch{/* continue in viewport */}
    return;
  }
  try{
    if(!room.requestFullscreen)throw new Error('fullscreen unavailable');
    await room.requestFullscreen();
    if(innerHeight>innerWidth&&screen.orientation?.lock)await screen.orientation.lock('landscape');
  }catch{status(innerWidth>innerHeight?'已在横向视口中。':'请横过手机，并开启系统自动旋转。',true)}
});
document.addEventListener('fullscreenchange',()=>{
  $('screen').textContent=document.fullscreenElement?'退出全屏':'全屏横看';
  if(!document.fullscreenElement){try{screen.orientation?.unlock?.()}catch{/* unsupported */}}
  requestFrame();
});
window.addEventListener('message',e=>{
  if(!embedded||e.source!==window.parent||(!localFile&&e.origin!==location.origin)||e.data?.kind!=='twin-home')return;
  if(e.data.type==='start')show3d('walk');
  if(e.data.type==='stop'){clearInput();notifyParent('idle')}
});
show3d('walk');
