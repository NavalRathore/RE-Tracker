const $=id=>document.getElementById(id);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
let data=load('entries',[]),cfg=load('cfg',{}),editing=null,shown=[];
const store=()=>localStorage.setItem('entries',JSON.stringify(data));
const rs=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const status=t=>$('status').textContent=t;
const pending=()=>status(data.some(e=>e.p)?data.filter(e=>e.p).length+' change(s) on this phone. Tap Update to send.':'');
const change=(e,o)=>Object.assign(e,o,{u:Date.now(),p:1});

function form(){const t=$('type').value==='trip';$('km').hidden=$('rate').hidden=!t;
 $('what').placeholder=t?'From – to, purpose':$('type').value==='recd'?'Received from':'What did you buy?'}
function reset(){editing=null;['what','amt','km'].forEach(i=>$(i).value='');$('date').value=today();$('formTitle').textContent='Add entry';form()}
function render(){
 const all=data.filter(e=>!e.x),m=$('view').value==='m';
 const years=[...new Set([today().slice(0,4),...all.map(e=>e.date.slice(0,4))])].sort().reverse();
 const y=$('year').value||years[0];$('year').innerHTML=years.map(v=>`<option>${v}</option>`).join('');$('year').value=y;
 $('month').hidden=!m;$('year').hidden=m;
 const key=m?$('month').value:$('year').value;
 shown=all.filter(e=>e.date.startsWith(key)).sort((a,b)=>b.date.localeCompare(a.date));
 const sum=a=>a.reduce((s,e)=>s+(e.type==='recd'?0:e.amt),0),got=a=>a.reduce((s,e)=>s+(e.type==='recd'?e.amt:0),0),trips=shown.filter(e=>e.type==='trip');
 const net=sum(shown)-got(shown);$('label').textContent=(net<0?'Received more than spent in ':'Balance (spent minus received) in ')+key;$('total').textContent=rs(Math.abs(net));
 $('split').textContent=`Spent ${rs(sum(shown))}. Purchases ${rs(sum(shown)-sum(trips))}, travel ${rs(sum(trips))} (${trips.reduce((s,e)=>s+(e.km||0),0)} km)`;
 $('due').textContent=`Received in period ${rs(got(shown))}. Company owes you (all time): ${rs(sum(all)-got(all))}`;
 let c='';if(!m){const t=[...Array(12)].map((_,i)=>sum(shown.filter(e=>+e.date.slice(5,7)===i+1))),max=Math.max(1,...t);
  c=t.map((v,i)=>`<p style="margin:8px 0">${new Date(2000,i).toLocaleString('en',{month:'short'})} ${rs(v)}<span class="bar" style="display:block;width:${v/max*100}%"></span></p>`).join('')}
 $('chart').innerHTML=c;
 $('list').innerHTML=shown.map(e=>`<div class="item"><div>${esc(e.what)}<small>${e.date}, ${esc(e.pay)}${e.km?', '+e.km+' km':''}${e.type==='recd'?', received':''}</small></div><div><b>${e.type==='recd'?'−':''}${rs(e.amt)}</b><br><button class="sm" data-e="${e.id}">Edit</button> <button class="sm" data-d="${e.id}">Delete</button></div></div>`).join('')||'<p>No entries for this period. Add one above with its purchase date.</p>';
}
$('list').onclick=v=>{const {e,d}=v.target.dataset,r=data.find(x=>x.id===(e||d));if(!r)return;
 if(d){if(confirm('Delete '+r.what+'?')){change(r,{x:1});store();render();pending()}return}
 editing=r.id;$('type').value=r.type;$('date').value=r.date;$('what').value=r.what;$('amt').value=r.amt;$('km').value=r.km||'';$('pay').value=r.pay;
 $('formTitle').textContent='Edit entry';form();scrollTo(0,0)};
$('km').oninput=$('rate').oninput=()=>{if(+$('km').value&&+$('rate').value)$('amt').value=(+$('km').value*+$('rate').value).toFixed(2);localStorage.setItem('rate',$('rate').value)};
$('save').onclick=()=>{const amt=+$('amt').value,what=$('what').value.trim();
 if(!$('date').value||!what||!(amt>0))return alert('Fill in date, description and amount.');
 let r=data.find(x=>x.id===editing);if(!r){r={id:uid(),paid:false};data.push(r)}
 change(r,{type:$('type').value,date:$('date').value,what,amt,pay:$('pay').value,km:$('type').value==='trip'?+$('km').value||0:0});
 store();$('month').value=r.date.slice(0,7);reset();render();pending()};

$('sync').onclick=async()=>{
 if(!cfg.token){document.querySelector('details').open=true;return status('Add your GitHub settings first.')}
 $('sync').disabled=true;status('Updating…');
 try{const url=`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/data.json`,h={Authorization:'Bearer '+cfg.token,Accept:'application/vnd.github+json'};
  const g=await fetch(url,{headers:h,cache:'no-store'});let remote=[],sha;
  if(g.ok){const j=await g.json();sha=j.sha;remote=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g,'')),c=>c.charCodeAt(0)))||'[]')}
  else if(g.status!==404)throw Error('GitHub said '+g.status);
  const map=new Map(remote.map(e=>[e.id,e])),sent=data.filter(e=>e.p);
  sent.forEach(e=>{const o=map.get(e.id);if(!o||e.u>=o.u){const{p,...c}=e;map.set(e.id,c)}});
  const merged=[...map.values()];
  if(sent.length){const bytes=new TextEncoder().encode(JSON.stringify(merged,null,1));let s='';bytes.forEach(b=>s+=String.fromCharCode(b));
   const w=await fetch(url,{method:'PUT',headers:h,body:JSON.stringify({message:'Update expenses '+today(),content:btoa(s),sha})});
   if(!w.ok)throw Error('GitHub said '+w.status)}
  const newer=data.filter(e=>e.p&&!sent.includes(e));
  newer.forEach(e=>map.set(e.id,e));data=[...map.values()];store();render();status('Updated just now.')
 }catch(e){status('Not updated: '+e.message+'. Your entries are still on this phone.')}
 $('sync').disabled=false};

$('keep').onclick=()=>{cfg={owner:$('owner').value.trim(),repo:$('repo').value.trim(),token:$('token').value.trim()};localStorage.setItem('cfg',JSON.stringify(cfg));status('Settings saved. Tap Update.')};
const csv=t=>{const out=[[]];let f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];
 if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
 else if(c==='"')q=true;else if(c===','){out.at(-1).push(f);f=''}else if(c==='\n'){out.at(-1).push(f);f='';out.push([])}else if(c!=='\r')f+=c}
 out.at(-1).push(f);return out};
const iso=s=>{s=s.trim();const m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);if(m)s=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return /^\d{4}-\d\d-\d\d$/.test(s)?s:null};
$('file').onchange=async v=>{const f=v.target.files[0];if(!f)return;let n=0,bad=0;
 for(const r of csv(await f.text()).slice(1)){if(r.every(x=>!x.trim()))continue;
  const [d='',type='',what='',a='',pay='',km='',paid='']=r,date=iso(d),raw=+a.replace(/[₹,\s]/g,''),amt=Math.abs(raw);
  if(!date||!(amt>0)){bad++;continue}
  const e={type:raw<0||/receiv|recd/i.test(type)?'recd':/trip|petrol/i.test(type)?'trip':'buy',date,what:what.trim(),amt,pay:pay.trim()||'Cash',km:+km||0};
  const old=data.find(x=>!x.x&&x.date===date&&x.amt===amt&&x.what===e.what);
  if(old){if(e.type==='recd'&&old.type!=='recd'){change(old,{type:'recd',km:0});n++}else bad++;continue}
  data.push(change({id:uid()},{...e,paid:/^(yes|true|y)$/i.test(paid.trim())}));n++}
 store();render();status(`Imported ${n}, skipped ${bad}. Tap Update.`);v.target.value=''};
$('export').onclick=()=>{const q=s=>{const n=typeof s==='number';s=String(s);if(!n&&/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const t=['date,type,description,amount,payment,km,reimbursed',...shown.map(e=>[e.date,e.type,e.what,e.type==='recd'?-e.amt:e.amt,e.pay,e.km,e.paid?'yes':'no'].map(q).join(','))].join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));a.download='expenses.csv';a.click()};
$('type').onchange=form;['view','month','year'].forEach(i=>$(i).onchange=render);
['owner','repo','token'].forEach(i=>$(i).value=cfg[i]||'');$('rate').value=localStorage.getItem('rate')||'';

$('month').value=today().slice(0,7);reset();render();pending();
