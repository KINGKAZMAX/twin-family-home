// Finish samples share the same physical scale in the interior, full model and cutaways.
export const finishOptions = [
  {id:'oak',title:'暖白 · 浅橡木',description:'暖白灰泥、浅橡木茶桌与米色哑光地砖。'},
  {id:'mineral',title:'浅灰 · 水磨石',description:'雾灰墙面、细粒水磨石地坪与烟熏木作。'},
  {id:'clay',title:'陶红 · 烧结砖',description:'沙色灰泥、棕红错缝砖地坪与深色木作。'}
];

const palettes = {
  oak:{wall:'#e9dfce',floor:'#c4ad8b',wood:'#bc905f',trim:'#836144',cloth:'#c8b59d',back:'#917154',metal:'#524d48',stone:'#ac9f8d',brick:'#b57c5b'},
  mineral:{wall:'#d8d8d2',floor:'#9a9d98',wood:'#8c8278',trim:'#544f49',cloth:'#b3b1ad',back:'#72777b',metal:'#45484a',stone:'#999b99',brick:'#997b6d'},
  clay:{wall:'#e2c9ae',floor:'#ad654c',wood:'#8b5f42',trim:'#654432',cloth:'#cfb7a2',back:'#a25d47',metal:'#584a42',stone:'#ad9582',brick:'#ab6347'}
};

const categories = {
  Floor:['floor','tile'], Lime:['wall','plaster'], Wood:['trim','wood'], Light_oak:['wood','wood'],
  Linen:['cloth','cloth'], Sage:['back','cloth'], Frame:['metal','metal'], Stone:['stone','stone'],
  Paver:['stone','paver'], Weave:['cloth','woven'], Piping:['back','cloth']
};
const roughness = {woven:.96,tile:.77,plaster:.94,wood:.57,cloth:.98,metal:.44,stone:.78,paver:.90,brick:.93};
const treatments=new WeakMap();
const surfaceGLSL = `
varying vec3 vFinishPoint;
varying vec3 vFinishNormal;
uniform float finishIndex;
float houseHash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float houseNoise(vec2 p){
  vec2 cell=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(houseHash(cell),houseHash(cell+vec2(1,0)),f.x),
             mix(houseHash(cell+vec2(0,1)),houseHash(cell+vec2(1,1)),f.x),f.y);
}
float houseGrout(vec2 uv, vec2 tile, float offset) {
  vec2 q=uv/tile;
  q.x+=mod(floor(q.y),2.)*offset;
  vec2 edge=(.5-abs(fract(q)-.5))*tile;
  vec2 aa=max(fwidth(uv)*.7,vec2(.0006));
  vec2 interior=smoothstep(vec2(.002)-aa,vec2(.002)+aa,edge);
  return min(interior.x,interior.y);
}
float softFoot(vec2 p,vec2 c,vec2 halfSize,float blur){
  vec2 d=abs(p-c)-halfSize;
  float gap=length(max(d,0.))+min(max(d.x,d.y),0.);
  return 1.-smoothstep(-blur*.65,blur,gap);
}
float floorContact(vec3 world){
  vec2 p=vec2(world.x,-world.z);float shadow=0.;
  if(world.y<.12){
    shadow+=.33*softFoot(p,vec2(.71,6.16),vec2(.41,.95),.19);
    shadow+=.15*softFoot(p,vec2(1.395,6.09),vec2(.26,.47),.18);
    vec2 leg=abs(p-vec2(1.3975,6.09))-vec2(.215,.425);
    shadow+=.30*(1.-smoothstep(.025,.10,length(leg)));
    shadow+=.28*(1.-smoothstep(.10,.54,length(p-vec2(6.55,6.00))));
  }
  float edges=max(max(1.-smoothstep(.16,.52,p.x),1.-smoothstep(.17,.52,8.-p.x)),1.-smoothstep(.14,.68,8.-p.y));
  return 1.-clamp(shadow+.25*edges,0.,.62);
}
vec2 houseUV(){
  vec3 n=abs(normalize(vFinishNormal));
  return n.y>=n.x && n.y>=n.z ? vFinishPoint.xz : n.x>n.z ? vFinishPoint.zy : vFinishPoint.xy;
}
`;
const patterns={
  tile:`if(finishIndex<.5){
    vec2 tile=vec2(.60);float value=.09*(houseHash(floor(uv/tile))-.5)+.07*(houseNoise(uv*25.)-.5);
    diffuseColor.rgb*=mix(.64,1.+value,houseGrout(uv,tile,0.));
  }else if(finishIndex<1.5){
    float variation=0.;
    for(int i=0;i<2;i++){
      vec2 p=uv*(i==0?87.:155.);vec2 cell=floor(p);
      float rnd=houseHash(cell+1.27);
      vec2 center=.25+.5*vec2(houseHash(cell+.16),houseHash(cell+.83));
      vec2 d=abs(fract(p)-center);
      float dist=d.x+d.y*(.65+rnd);
      float aa=max(max(fwidth(p).x,fwidth(p).y)*.7,.035);
      float chip=1.-smoothstep(.15-aa,.23+aa,dist);
      variation+=chip*(rnd>.46?.58:-.56)*clamp(1.-aa,0.,1.);
    }
    diffuseColor.rgb*=mix(.7,1.+variation+.06*(houseNoise(uv*14.)-.5),houseGrout(uv,vec2(1.2),0.));
  }else{
    vec2 tile=vec2(.30,.15);vec2 index=floor(vec2(uv.x/tile.x+.5*mod(floor(uv.y/tile.y),2.),uv.y/tile.y));
    float tone=.22*(houseHash(index)-.5)+.08*(houseNoise(uv*50.)-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb*1.5+vec3(.045),diffuseColor.rgb*(1.+tone),houseGrout(uv,tile,.5));
  }
  if(abs(vFinishNormal.y)>abs(vFinishNormal.x)+abs(vFinishNormal.z)) diffuseColor.rgb*=floorContact(vFinishPoint);`,
  plaster:`float grain=.045*(houseNoise(uv*37.)-.5)+.04*(houseNoise(uv*3.)-.5);
    float floorLine=mod(max(vFinishPoint.y,0.),3.30);
    float foot=1.-smoothstep(0.,.35,floorLine);
    float nearCeiling=smoothstep(2.68,3.1,floorLine);
    float corner=1.-smoothstep(.16,.8,min(min(vFinishPoint.x,8.-vFinishPoint.x),8.+vFinishPoint.z));
    diffuseColor.rgb*=(1.+grain)*(1.-.12*foot-.055*nearCeiling-.095*clamp(corner,0.,1.));`,
  wood:`vec2 grainUV=vec2(uv.y,uv.x);
    float drift=houseNoise(vec2(grainUV.x*1.8,grainUV.y*3.1));
    float band=houseNoise(vec2(grainUV.x*3.6,(grainUV.y+.014*drift)*200.));
    float ring=sin(grainUV.y*303.+14.*drift);
    float strength=1.-smoothstep(.12,.7,fwidth(grainUV.y)*130.);
    diffuseColor.rgb*=1.+.17*(band-.5)*strength+.08*ring*strength+.07*(drift-.5);`,
  woven:`vec2 thread=uv*128.;
    float threadAA=max(fwidth(thread).x,fwidth(thread).y);
    float weave=.10*(cos(thread.x*6.2831)+.65*cos(thread.y*6.2831))*clamp(1.-threadAA,0.,1.);
    float dye=.1*(houseNoise(uv*35.)-.5);
    diffuseColor.rgb*=.93+weave+dye;
    if(vFinishPoint.y<.055){
      vec2 p=vec2(vFinishPoint.x,-vFinishPoint.z);
      float edge=min(min(p.x-.85,2.13-p.x),min(p.y-5.29,6.92-p.y));
      float border=1.-smoothstep(.002,.006,abs(edge-.032));
      diffuseColor.rgb*=floorContact(vFinishPoint)*(1.-.25*border);
    }`,
  cloth:`vec2 fabric=uv*285.;float fade=1.-smoothstep(.15,.9,max(fwidth(fabric).x,fwidth(fabric).y));
    diffuseColor.rgb*=1.+.04*fade*(sin(fabric.x*6.283)+sin(fabric.y*6.283));`,
  stone:`diffuseColor.rgb*=1.+.11*(houseNoise(uv*22.)-.5)+.06*(houseNoise(uv*4.)-.5);`,
  paver:`diffuseColor.rgb*=mix(.67,1.+.09*(houseNoise(uv*33.)-.5),houseGrout(uv,vec2(.45),0.));`,
  brick:`diffuseColor.rgb*=.99+.16*(houseNoise(uv*63.)-.5);`
};

function prepare(m,kind) {
  if(treatments.has(m)) return treatments.get(m);
  const index={value:0};
  if(patterns[kind]){
    m.onBeforeCompile=shader=>{
      shader.uniforms.finishIndex=index;
      shader.vertexShader='varying vec3 vFinishPoint;\nvarying vec3 vFinishNormal;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vFinishPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        vFinishNormal=mat3(modelMatrix)*objectNormal;`);
      shader.fragmentShader=surfaceGLSL+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n{vec2 uv=houseUV();'+patterns[kind]+'}');
    };
    m.customProgramCacheKey=()=>'huidong-finish-'+kind;
    m.needsUpdate=true;
  }
  treatments.set(m,index);
  return index;
}

export function applyFinish(root,id='oak') {
  if(!Object.hasOwn(palettes,id)) id='oak';
  const palette=palettes[id],index=finishOptions.findIndex(x=>x.id===id),seen=new Set();
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const m of materials){
      if(seen.has(m))continue;
      seen.add(m);
      if(m.name==='Glass'){
        m.transparent=true;m.depthWrite=false;m.color.set('#b4d3df');m.opacity=.115;m.roughness=.12;
        continue;
      }
      const brick=/^Brick([0-3])$/.exec(m.name);
      const treatment=brick?['brick','brick']:categories[m.name];
      if(!treatment)continue;
      const [swatch,kind]=treatment;
      m.color.set(palette[swatch]);
      if(brick)m.color.multiplyScalar([1.02,1.12,.89,.96][Number(brick[1])]);
      m.roughness=kind==='tile'?[.74,.55,.88][index]:roughness[kind];
      prepare(m,kind).value=index;
    }
  });
  installSky(root);
  return id;
}

// One unlit sky draw gives the glass a legible horizon without inventing neighbouring scenery.
const skies = new WeakMap();
function installSky(root){
  let scene=root;while(scene.parent)scene=scene.parent;
  if(!scene.isScene || skies.has(scene))return;
  let sample;root.traverse(o=>{if(!sample&&o.isMesh)sample=o;});
  if(!sample)return;
  const mesh=sample.clone(false);
  mesh.name='Daylight background';mesh.matrixAutoUpdate=true;mesh.position.set(0,0,0);mesh.scale.setScalar(1);mesh.quaternion.identity();mesh.updateMatrix();
  const xyz=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const faces=[[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[4,5,1,0],[3,2,6,7]];
  const pts=faces.flatMap(([a,b,c,d])=>[a,b,c,a,c,d].map(index=>{const [x,y,z]=xyz[index];return {x,y,z};}));
  mesh.geometry=new sample.geometry.constructor().setFromPoints(pts);
  const m=(Array.isArray(sample.material)?sample.material[0]:sample.material).clone();
  m.vertexColors=false;m.transparent=false;m.depthWrite=false;m.depthTest=false;m.side=2;m.toneMapped=false;
  m.customProgramCacheKey=()=>'rural-daylight';
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 direction; void main(){direction=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}';
    s.fragmentShader=`varying vec3 direction;
    void main(){vec3 v=normalize(direction);float y=v.y;
    vec3 sky=mix(vec3(.89,.89,.84),vec3(.37,.62,.83),smoothstep(-.06,.61,y));
    vec3 ground=mix(vec3(.55,.55,.48),vec3(.86,.85,.78),smoothstep(-.52,.04,y));
    gl_FragColor=vec4(mix(ground,sky,smoothstep(-.065,.015,y)),1.);
    #include <colorspace_fragment>
    }`;
  };
  mesh.material=m;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=-10000;mesh.raycast=()=>{};
  scene.add(mesh);skies.set(scene,mesh);
}
