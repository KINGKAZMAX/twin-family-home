(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const currency = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  function mountAtlas() {
    const reader = byId('atlas-inline');
    if (!reader) return;
    const first = Number(reader.dataset.first), last = Number(reader.dataset.last);
    const field = byId('atlas-page'), image = byId('atlas-image'), notice = byId('atlas-page-notice');
    const previous = byId('atlas-previous'), next = byId('atlas-next');
    let page = 188;
    field.min = first; field.max = last;
    function show(n) {
      if (!Number.isInteger(n) || n < first || n > last) {
        notice.textContent = '请输入 ' + first + ' 至 ' + last + ' 之间的整数页码。';
        return;
      }
      page = n; field.value = String(page);
      const src = 'reader/atlas/p' + String(page).padStart(3, '0') + '.webp';
      image.src = src; image.alt = '广东省农房工程设计图集，第 ' + page + ' 页';
      byId('atlas-original').href = src;
      byId('atlas-open').href = 'reader/atlas/index.html#p=' + page;
      previous.disabled = page <= first; next.disabled = page >= last;
      notice.textContent = '第 ' + page + ' 页，可翻阅第 ' + first + ' 至 ' + last + ' 页。';
    }
    byId('atlas-form').addEventListener('submit', e => { e.preventDefault(); show(field.value.trim() ? Number(field.value) : NaN); });
    previous.addEventListener('click', () => show(page - 1));
    next.addEventListener('click', () => show(page + 1));
    for (const b of reader.querySelectorAll('[data-atlas-page]')) b.addEventListener('click', () => show(Number(b.dataset.atlasPage)));
    show(page);
  }
  function mountSearch() {
    const input = byId('detail-find'), results = byId('find-results'), status = byId('find-status');
    if (!input || !results) return;
    const main = document.querySelector('main');
    const nodes = Array.from(main.querySelectorAll('h2,h3,h4,h5'));
    const entries = [];
    nodes.forEach((h,i) => {
      if (h.closest('#all-details') || !h.textContent.trim()) return;
      if (!h.id) h.id = 'topic-' + (i + 1);
      const range = document.createRange();
      range.setStartBefore(h);
      if (nodes[i+1]) range.setEndBefore(nodes[i+1]);
      else range.setEndAfter(main.lastElementChild);
      const content = range.cloneContents();
      for (const item of content.querySelectorAll('script,style,button,input,textarea,select')) item.remove();
      const text = (content.textContent||'').replace(/\s+/g,' ').trim();
      const title = h.textContent.trim();
      entries.push({ h, title, text, lower: text.toLowerCase(), section: h.closest('section.sect,section.cfm')?.querySelector('h2')?.textContent || '' });
    });
    input.addEventListener('input', () => {
      const query = input.value.toLowerCase().trim();
      results.replaceChildren();
      if (!query) { status.textContent = ''; return; }
      const tokens = query.split(/\s+/);
      const hits = entries.filter(x => tokens.every(t=>x.lower.includes(t))).sort((a,b)=>Number(b.title.toLowerCase().includes(query))-Number(a.title.toLowerCase().includes(query)));
      status.textContent = hits.length ? '找到 ' + hits.length + ' 处' + (hits.length > 12 ? '，先列出前 12 处。' : '。') : '没有匹配的段落，可试试“预备费”“三联”或“退出”。';
      for (const x of hits.slice(0,12)) {
        const start = Math.max(0,x.lower.indexOf(tokens[0])-19);
        const li = document.createElement('li'), a = document.createElement('a'), span = document.createElement('span');
        a.href = '#' + x.h.id; a.textContent = (x.section && x.section !== x.title ? x.section + ' · ' : '') + x.title;
        span.textContent = (start ? '…' : '') + x.text.slice(start,start+76) + (x.text.length>start+76?'…':'');
        li.append(a,span); results.append(li);
      }
    });
  }
  function mountQuotes() {
    const box = byId('compare-online'); if (!box) return;
    const inputs = Array.from(box.querySelectorAll('[data-quote-key]'));
    const prefix = 'huidong:quotes:r3:';
    let persistent=true;
    try {
      for (const input of inputs) {
        const val = localStorage.getItem(prefix+input.dataset.quoteKey);
        if (val!==null) input.value=val;
      }
    } catch { persistent=false; }
    function money(input, signed=false) {
      const raw=input.value.trim();
      if (raw === '') return null;
      const pattern = signed ? /^-?\d{1,8}(?:\.\d{1,2})?$/ : /^\d{1,8}(?:\.\d{1,2})?$/;
      if (!pattern.test(raw)) return NaN;
      return Math.round(Number(raw)*100);
    }
    const rows=Array.from(box.querySelectorAll('tr[data-quantity]'));
    function update() {
      const totals=[0,0,0], counts=[0,0,0], invalid=[false,false,false];
      for(const row of rows){
        const scaledQty=Math.round(Number(row.dataset.quantity)*100);
        row.querySelectorAll('[data-price]').forEach((input,i)=>{
          const cents=money(input), out=row.querySelectorAll('[data-line]')[i];
          const bad=Number.isNaN(cents); input.setAttribute('aria-invalid',String(bad));
          if(cents===null || bad){out.textContent=bad?'请核单价':'—';invalid[i] ||= bad;return;}
          const yuan=Math.floor((scaledQty*cents+5000)/10000);
          out.textContent=currency.format(yuan)+' 元';totals[i]+=yuan;counts[i]++;
        });
      }
      box.querySelectorAll('[data-extra]').forEach((input,i)=>{
        const extra=money(input,true), bad=Number.isNaN(extra);input.setAttribute('aria-invalid',String(bad));
        const out=byId('quote-total-'+i);
        out.textContent=(invalid[i]||bad)?'请修正金额':counts[i]!==rows.length?'已报 '+counts[i]+' / '+rows.length+' 项':currency.format(totals[i]+(extra??0)/100)+' 元';
      });
      byId('quote-save').textContent=persistent?'输入仅保存在当前浏览器。':'当前浏览器限制本机保存，关闭页面前请导出报价。';
    }
    box.addEventListener('input',e=>{
      const input=e.target;
      if(!input.matches('[data-quote-key]'))return;
      try {if(input.value==='')localStorage.removeItem(prefix+input.dataset.quoteKey);else localStorage.setItem(prefix+input.dataset.quoteKey,input.value);}
      catch{persistent=false;}
      update();
    });
    window.addEventListener('storage',e=>{
      if(!e.key?.startsWith(prefix))return;
      const target=inputs.find(i=>prefix+i.dataset.quoteKey===e.key);
      if(target&&target!==document.activeElement){target.value=e.newValue??'';update();}
    });
    byId('quote-export').addEventListener('click',()=>{
      const names=box.querySelectorAll('[data-company]');
      const records=[['项目','暂估量','单位',...Array.from(names).flatMap((n,i)=>[(n.value||'甲乙丙'[i])+'含税单价','该项合价']),'并项或缺项说明']];
      for(const row of rows){
        const values=[row.dataset.item,row.dataset.quantity,row.dataset.unit];
        row.querySelectorAll('[data-price]').forEach((el,i)=>values.push(el.value,row.querySelectorAll('[data-line]')[i].textContent));
        records.push([...values,row.querySelector('.quote-note input').value]);
      }
      records.push(['现场另项净增额','','',...Array.from(box.querySelectorAll('[data-extra]')).flatMap(i=>['',i.value]),'']);
      records.push(['合计','','',...[0,1,2].flatMap(i=>['',byId('quote-total-'+i).textContent]),'']);
      function cell(raw){let val=String(raw??'');if(/^[=+@\t\r]/.test(val)||(/^\s*[-+]/.test(val)&&!/^[-+]?\d+(\.\d+)?$/.test(val)))val="'"+val;return '"'+val.replaceAll('"','""')+'"';}
      const blob=new Blob(['\uFEFF'+records.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='同檐两户_三家实际询价.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
    });
    update();
  }
  mountAtlas();mountQuotes();mountSearch();
})();
