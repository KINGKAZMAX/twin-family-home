(() => {
 const fields=[...document.querySelectorAll('[data-key]')], id=document.body.dataset.form, key='twin-house:v3:'+id, status=document.querySelector('[role=status]');
 const text=t=>{status.textContent=t;};
 const values=()=>Object.fromEntries(fields.map(f=>[f.dataset.key,f.value]));
 function restore(v){if(!v||typeof v!=='object'||Array.isArray(v))throw Error();for(const f of fields){const x=v[f.dataset.key];if(typeof x==='string')f.value=x;}sync();}
 function sync(){for(const f of fields)f.parentNode.querySelector('.printval').textContent=f.value;}
 function read(){let raw;try{raw=localStorage.getItem(key);}catch{} if(raw){try{restore(JSON.parse(raw));text('已恢复此设备上保存的草稿。');}catch{text('此设备的草稿暂时无法读取，可导入此前导出的文件。');}}}
 if(fields.length){
  read();sync();document.addEventListener('input',()=>{sync();text('已修改，请保存草稿或导出。');});
  document.querySelector('#save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(values()));text('草稿只保存在当前浏览器。更换设备前请导出。');}catch{text('此浏览器禁用本地存储，请导出草稿。');}};
  document.querySelector('#export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({id,values:values()},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=id+'-家庭草稿.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);text('已导出草稿。文件含填写内容，请自行保管。');};
  document.querySelector('#import').onchange=async function(){try{const f=this.files[0];if(!f)return;if(f.size>1024*1024)throw Error();const data=JSON.parse(await f.text());if(data.id!==id)throw Error();if(fields.some(el=>el.value)&&!confirm('用文件内容替换当前表单？'))return;restore(data.values);text('已导入，请保存草稿。');}catch{text('请选择本份协议此前导出的 JSON 草稿。');}finally{this.value='';}};
 }
 const b=document.querySelector('#print');if(b)b.onclick=()=>{sync();window.print();};window.addEventListener('beforeprint',sync);
})();
