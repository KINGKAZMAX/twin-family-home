import {Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Color, Vector3, Raycaster, MathUtils, ACESFilmicToneMapping, SRGBColorSpace, GLTFLoader, OrbitControls} from './three-tools.js';

const $ = id => document.getElementById(id);
const room = $('room');
const localFile = location.protocol === 'file:';
const targetOrigin = localFile ? '*' : location.origin;
function acceptsOrigin(origin) {
  return localFile ? ['null', 'file://', 'file:'].includes(origin) : origin === location.origin;
}
const embedded = window.parent !== window;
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
const loader = new GLTFLoader();
const cache = new Map();
const ray = new Raycaster();
const keys = new Set();
const eyeHeight=1.56, storey=3.30;
let scene, camera, renderer, controls, current, blockers=[];
let mode='photo', active=false, still='exterior', serial=0, yaw=0, pitch=0, feet=0, previous=0;
let mouse=null, turning=0, statusTimer=0, frame=0;
const msg = type => { if(embedded) window.parent.postMessage({kind:'twin-home',type},targetOrigin); };
room.classList.toggle('embedded',embedded);
function status(text,temporary=false){
  clearTimeout(statusTimer);$('status').textContent=text;
  if(temporary) statusTimer=setTimeout(()=>{$('status').textContent=''},3500);
}
function selectStill(key){
  const view=views.find(v=>v[0]===key) || views[0]; still=view[0];
  $('still').src=still+'.jpg'; $('still').alt=view[1]+'模型效果图'; $('place').textContent=view[1];
  for(const b of $('photoStrip').children)b.setAttribute('aria-pressed',String(b.dataset.photo===still));
}
function changeActive(value){
  active=value;keys.clear();mouse=null;turning=0;
  room.classList.toggle('active',value);
  $('leave').hidden=!value;$('immersive').hidden=!(value && mode==='walk');
  $('start').hidden=value && mode==='walk';
  if(!value && embedded)msg('idle');
  if(controls)controls.enabled=mode==='orbit' && (!embedded||value);
}
function photoMode(key=still,notice=''){
  serial++;mode='photo';changeActive(false);
  if(renderer)renderer.domElement.hidden=true;
  $('still').hidden=false;$('photoStrip').hidden=false;selectStill(key);
  if(controls)controls.enabled=false;
  status(notice);msg('ready');
}
for(const [key,label,model] of views){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.photo=key;
  b.addEventListener('click',()=>photoMode(key));$('photoStrip').append(b);
}
function setPose(name){
  const pt=places[name] || places.living;
  const p=world(...pt.eye),t=world(...pt.at).sub(p).normalize(); camera.position.copy(p);
  yaw=Math.atan2(-t.x,-t.z);pitch=Math.asin(t.y);feet=p.y-eyeHeight;
  camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);
  $('place').textContent=pt.label;$('jump').value=name;
}
function init(){
  if(renderer)return;
  renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.09;
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;
  renderer.domElement.setAttribute('aria-label','可步行和环顾的住宅模型');
  room.prepend(renderer.domElement);
  scene=new Scene();scene.background=new Color('#e0dfd1');
  camera=new PerspectiveCamera(64,1,.035,120);
  scene.add(new HemisphereLight(0xfff5df,0xb4b7a7,2.1));
  const sun=new DirectionalLight(0xffefd1,2.5);sun.position.set(12,16,8);sun.target.position.set(4,2,-3);scene.add(sun,sun.target);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:45});sun.shadow.normalBias=.018;sun.shadow.bias=-.0002;
  const fill=new DirectionalLight(0xe3edff,.75);fill.position.set(-6,8,-4);scene.add(fill);
  controls=new OrbitControls(camera,renderer.domElement);controls.enabled=false;controls.enableDamping=true;
  controls.minDistance=3;controls.maxDistance=38;controls.maxPolarAngle=Math.PI*.485;
  // OrbitControls sets touch-action to none. Keep vertical scrolling available while the stage is idle.
  renderer.domElement.style.touchAction='';
  const resize=()=>{const w=room.clientWidth,h=room.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();requestFrame()};
  new ResizeObserver(resize).observe(room);resize();
  const canvas=renderer.domElement;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();photoMode(places[$('jump').value].photo,'当前设备图形资源不足，已切换效果图。')});
  canvas.addEventListener('pointerdown',e=>{
    if(!active||mode!=='walk'||mouse)return;
    mouse={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!mouse||e.pointerId!==mouse.id||mode!=='walk')return;
    yaw-=(e.clientX-mouse.x)*.004;pitch=MathUtils.clamp(pitch-(e.clientY-mouse.y)*.004,-1.16,1.16);
    mouse.x=e.clientX;mouse.y=e.clientY;
  });
  const end=e=>{if(mouse?.id===e.pointerId)mouse=null};
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
}
function getScene(key){
  if(!cache.has(key))cache.set(key,loader.loadAsync(key+'.glb').then(g=>{g.scene.traverse(n=>{const materials=Array.isArray(n.material)?n.material:[n.material];let glass=false;for(const m of materials){if(m&&/glass|玻璃/i.test(m.name)){m.transparent=true;m.opacity=.3;m.depthWrite=false;m.roughness=.15;glass=true}}if(n.isMesh){n.castShadow=!glass;n.receiveShadow=!glass}});return g.scene}).catch(e=>{cache.delete(key);throw e}));
  return cache.get(key);
}
async function show3d(kind,engage){
  const token=++serial;const name=$('jump').value;
  if(kind==='walk')selectStill(places[name].photo);
  const model=kind==='walk'?'house':views.find(v=>v[0]===still)[2];
  status('载入三维模型…');
  try{
    init();const object=await getScene(model);if(token!==serial)return;
    if(current!==object){
      if(current)scene.remove(current);current=object;scene.add(object);object.updateMatrixWorld(true);
      blockers=[];object.traverse(n=>{if(n.isMesh && (/_Lime$|_Brick[0-3]$|_Glass$/.test(n.name)||/^(F[12]_(Wood|Light_oak|Linen|Bedding)|G_Clay|R_Frame)$/.test(n.name)))blockers.push(n)});renderer.shadowMap.needsUpdate=true;
    }
    mode=kind;renderer.domElement.hidden=false;$('still').hidden=true;$('photoStrip').hidden=true;
    if(kind==='walk'){setPose(name)}else{
      const cut=['upper','ground','roof'].includes(model);
      const lookAt=model==='upper'?4.1:model==='roof'?6.8:model==='ground'?1.1:3.4;
      controls.target.set(4,lookAt,-3.6);
      camera.position.copy(cut?world(11.8,-9.4,lookAt+12):world(15,-18,11));camera.lookAt(controls.target);controls.update();
      $('place').textContent=views.find(v=>v[0]===still)[1]+' · 旋转模型';
    }
    changeActive(engage);status(engage?(kind==='walk'?'拖动画面环顾，使用方向按钮或 WASD 步行。':'拖动旋转，双指缩放。'):'',true);
    if(engage)room.focus({preventScroll:true});requestFrame();msg('ready');
  }catch{
    if(token===serial)photoMode(kind==='walk'?places[name].photo:still,'当前设备或网络暂时无法载入三维，已显示效果图。');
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
  if(!dx&&!dz)return;
  const p=camera.position,x=p.x+dx,y=-(p.z+dz);
  if(x < (feet>0.20?.18:-3) || x > (feet>0.20?7.82:11) || y<(feet>0.20?-1.32:-4.3)||y>(feet>0.20?7.82:9.5))return;
  if(y>3.96&&y<6.42&&Math.min(x,p.x)<4&&Math.max(x,p.x)>=4)return;
  const delta=new Vector3(dx,0,dz),dist=delta.length();
  const h=nextHeight(x,y,feet);if(Math.abs(h-feet)>.38)return;
  if(blockers.length){
    delta.normalize();ray.far=dist+.13;
    for(const level of [.42,.94]){ray.set(new Vector3(p.x,feet+level,p.z),delta);if(ray.intersectObjects(blockers,false).length)return}
  }
  p.x=x;p.z=-y;feet=h;p.y=feet+eyeHeight;
}
function requestFrame(){if(!frame&&!document.hidden)frame=requestAnimationFrame(draw)}
function draw(time){
  frame=0;
  if(!renderer||document.hidden||mode==='photo')return;
  const dt=Math.min(.055,Math.max(0,(time-previous)/1000));previous=time;
  if(mode==='walk'){
    if(active){
      yaw-=turning*dt*1.35;
      let f=Number(keys.has('forward'))-Number(keys.has('back'));
      let side=Number(keys.has('right'))-Number(keys.has('left'));
      const mag=Math.hypot(f,side);
      if(mag){f/=mag;side/=mag;const step=dt*1.72;tryMove((-Math.sin(yaw)*f+Math.cos(yaw)*side)*step,0);tryMove(0,(-Math.cos(yaw)*f-Math.sin(yaw)*side)*step)}
    }
    camera.rotation.set(pitch,yaw,0);
  }else if(controls.enabled)controls.update();
  renderer.render(scene,camera);
  if(active||mode==='orbit'&&!embedded)requestFrame();
}
for(const b of document.querySelectorAll('[data-step],[data-turn]')){
  const stop=()=>{if(b.dataset.step)keys.delete(b.dataset.step);else turning=0};
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(b.dataset.step)keys.add(b.dataset.step);else turning=Number(b.dataset.turn)});
  b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',stop);b.addEventListener('lostpointercapture',stop);
}
const movement={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'){changeActive(false);return}if(!active||mode!=='walk'||e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return;
  if(movement[e.code]){e.preventDefault();keys.add(movement[e.code])}
});
window.addEventListener('keyup',e=>keys.delete(movement[e.code]));
window.addEventListener('blur',()=>{keys.clear();mouse=null;turning=0});
document.addEventListener('visibilitychange',()=>{keys.clear();turning=0;if(!document.hidden)requestFrame()});
$('jump').addEventListener('change',()=>show3d('walk',true));
$('leave').addEventListener('click',()=>{changeActive(false);status('已结束操作。',true)});
$('start').addEventListener('click',()=>show3d('walk',true));
$('photos').addEventListener('click',()=>photoMode(still));
$('orbit').addEventListener('click',()=>show3d('orbit',true));
window.addEventListener('message',e=>{
  if(!embedded||e.source!==window.parent||!acceptsOrigin(e.origin)||e.data?.kind!=='twin-home')return;
  if(e.data.type==='start')show3d('walk',true);
  if(e.data.type==='stop')changeActive(false);
});
if(document.body.dataset.start==='walk')show3d('walk',false);else photoMode('exterior');
