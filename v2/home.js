const portal=document.getElementById('portal');
const frame=document.getElementById('walk');
const localFile = location.protocol === 'file:';
const targetOrigin = localFile ? '*' : location.origin;
function acceptsOrigin(origin) {
  return localFile ? ['null', 'file://', 'file:'].includes(origin) : origin === location.origin;
}
const button=document.getElementById('engage');
function setControl(enable,notify=true){
  portal.classList.toggle('interacting',enable);frame.tabIndex=enable?0:-1;
  button.setAttribute('aria-pressed',String(enable));button.innerHTML=enable?'退出漫游操作 <span aria-hidden="true">×</span>':'进入漫游 <span aria-hidden="true">↗</span>';
  if(notify)frame.contentWindow.postMessage({kind:'twin-home',type:enable?'start':'stop'},targetOrigin);
  if(enable)frame.focus({preventScroll:true});
}
button.addEventListener('click',()=>setControl(button.getAttribute('aria-pressed')!=='true'));
window.addEventListener('message',e=>{
  if(e.source!==frame.contentWindow||!acceptsOrigin(e.origin)||e.data?.kind!=='twin-home')return;
  if(e.data.type==='ready')portal.classList.add('ready');
  if(e.data.type==='idle')setControl(false,false);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setControl(false)});
