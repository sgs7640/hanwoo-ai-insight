/* HanwooPlus: single-user auction notebook. Records never leave this browser. */
(() => {
'use strict';
const KEY = 'hanwoo.trader-notebook.v1';
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
const uid = () => crypto.randomUUID();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => Number(v).toLocaleString('ko-KR');
let db = {version:1, days:{}}, disk = null, locked = false, tab = 'candidates', date = today(), selected = null, query = '', sort = 'number';
try {
  disk = localStorage.getItem(KEY);
  if (disk) { const value = JSON.parse(disk); validate(value); db = value; }
} catch { locked = true; }
function validate(value) {
  if (!value || value.version !== 1 || !value.days || typeof value.days !== 'object' || Array.isArray(value.days)) throw Error('형식');
  const ids = new Set();
  for (const [day, data] of Object.entries(value.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !data || !Array.isArray(data.orders) || !Array.isArray(data.items)) throw Error('일자');
    for (const row of [...data.orders,...data.items]) {
      if (!row || typeof row.id !== 'string' || ids.has(row.id)) throw Error('번호');
      ids.add(row.id);
      for (const v of Object.values(row)) if (v !== null && !['string','number','boolean'].includes(typeof v)) throw Error('항목');
    }
    const numbers = new Set();
    for (const row of data.orders) if (typeof row.name !== 'string' || !Number.isInteger(row.count) || row.count < 1) throw Error('주문');
    for (const row of data.items) {
      if (!/^\d{1,8}$/.test(row.number) || numbers.has(String(Number(row.number))) || !['candidate','bought','other','skip'].includes(row.status)) throw Error('후보');
      numbers.add(String(Number(row.number)));
      if (row.orderId && !data.orders.some(o => o.id === row.orderId)) throw Error('배정');
      for (const k of ['weight','price','cap','area']) if (row[k] !== '' && row[k] != null && (!Number.isFinite(Number(row[k])) || Number(row[k]) <= 0)) throw Error('금액');
    }
  }
}
const day = () => db.days[date] || {orders:[],items:[]};
function commit(fn) {
  if (locked) { message('저장을 중단했습니다. 백업 후 다시 열어 주세요.',true); return false; }
  try {
    if (localStorage.getItem(KEY) !== disk) { locked = true; throw Error('다른 화면에서 기록이 변경됐습니다. 다시 열어 주세요.'); }
    const next = JSON.parse(JSON.stringify(db));
    next.days[date] ||= {orders:[],items:[]}; fn(next.days[date],next); validate(next);
    const raw = JSON.stringify(next); localStorage.setItem(KEY,raw); disk = raw; db = next;
    message('이 기기에 저장됨'); return true;
  } catch(e) { message(e.name === 'QuotaExceededError' ? '저장 공간이 부족합니다. 백업 후 공간을 확보해 주세요.' : '저장 실패: '+e.message,true); return false; }
}
const style = document.createElement('style');
style.textContent = `
#hnEntry{display:none;margin:5px 0;border:1px solid #cce1d8;border-radius:16px;background:#fff;width:100%;padding:16px;text-align:left;color:#14543d;cursor:pointer;box-sizing:border-box}
body:is([data-hp-page="홈"],[data-hp-page="유통"]) #hnEntry{display:block}#hnEntry strong{font-size:20px;display:block}#hnEntry small{display:block;margin-top:5px;font-size:13px;color:#52695d}
#hnDialog{box-sizing:border-box;width:min(700px,100vw);max-width:100vw;height:100dvh;max-height:100dvh;margin:0 auto;padding:0;border:0;border-radius:0;background:#f3f6f4;color:#1c3026;overflow:auto;overscroll-behavior:contain;font-family:inherit}
#hnDialog::backdrop{background:#12251dcc}#hnDialog *{box-sizing:border-box}#hnDialog [hidden]{display:none!important}
#hnDialog button,#hnDialog input,#hnDialog select,#hnDialog textarea{font:inherit;min-height:46px;border-radius:10px;border:1px solid #bacdc2;padding:10px;margin:0;max-width:100%;color:#183d2c;background:white}
#hnDialog button{cursor:pointer;font-weight:750}#hnDialog button:focus-visible,#hnDialog input:focus-visible,#hnDialog select:focus-visible,#hnDialog textarea:focus-visible{outline:3px solid #d79719;outline-offset:2px}
#hnDialog .hnPrimary,#hnDialog button[aria-pressed="true"]{background:#14543d;color:#fff;border-color:#14543d}
#hnDialog>header{display:block!important;width:100%!important;height:auto!important;max-height:none!important;transform:none!important;position:sticky;top:0;z-index:2;background:#f3f6f4;padding:12px 14px 8px;border-bottom:1px solid #dce5df}
#hnDialog h2{font-size:21px;margin:0}#hnDialog h3{font-size:18px;margin:0 0 10px}#hnDialog p{line-height:1.5;margin:8px 0}#hnDialog small,.hnMuted{font-size:13px;color:#536b5e}
#hnDialog .hnRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#hnDialog .hnRow>*{min-width:0}#hnDialog .hnBetween{justify-content:space-between}
#hnDialog .hnTabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:10px}#hnContent{padding:12px 14px 32px}#hnDialog .hnCard{border:1px solid #d7e2db;border-radius:14px;background:#fff;padding:14px;margin:0 0 10px;overflow-wrap:anywhere}
#hnDialog .hnGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#hnDialog label{display:flex;flex-direction:column;gap:5px;font-size:14px;font-weight:650}#hnDialog label input,#hnDialog label select,#hnDialog label textarea{width:100%;font-weight:400}#hnDialog .hnWide{grid-column:1/-1}
#hnDialog .hnNumber{font-size:32px;font-weight:850;color:#14543d;line-height:1.2}#hnDialog .hnBadge{font-size:13px;border-radius:6px;background:#edf3ee;padding:4px 7px}#hnDialog .hnActions{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
#hnStatus{font-size:12px;min-height:19px;margin-top:6px}#hnStatus[data-error="true"]{color:#a32920;font-weight:bold}#hnDialog .hnWarn{color:#9d3824;background:#fff3ed;padding:10px;border-radius:8px}#hnDialog .hnTools{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap}#hnDialog .hnEmpty{padding:24px 12px;text-align:center;color:#536b5e}#hnDialog .hnSummary{background:#e6f0e9;padding:12px;border-radius:12px;margin-bottom:12px}
@media(max-width:380px){#hnDialog .hnActions{grid-template-columns:1fr}#hnDialog .hnGrid{grid-template-columns:1fr}#hnDialog .hnWide{grid-column:auto}}
`;
document.head.append(style);
const dlg = document.createElement('dialog'); dlg.id = 'hnDialog'; dlg.setAttribute('aria-labelledby','hnTitle');
dlg.innerHTML = `<header><div class="hnRow hnBetween"><h2 id="hnTitle">오늘 매입수첩</h2><button type="button" data-action="close" aria-label="매입수첩 닫기">닫기</button></div><div class="hnRow" style="margin-top:8px"><label>경매일<input id="hnDate" type="date" value="${date}"></label><span class="hnMuted">개인 기록 · 전광판 정보 직접 입력</span></div><nav class="hnTabs" aria-label="매입수첩 메뉴"><button data-tab="candidates">오늘 후보</button><button data-tab="auction">경매 중</button><button data-tab="summary">매입 정리</button></nav><div id="hnStatus" role="status" aria-live="polite"></div></header><div id="hnContent"></div>`;
document.body.append(dlg);
const content = dlg.querySelector('#hnContent');
function message(text,error=false) { const n=dlg.querySelector('#hnStatus'); n.textContent=text; n.dataset.error=String(error); }
function field(name,label,type='text',value='',extra='') { return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`; }
function select(name,label,values,value='') { return `<label>${label}<select name="${name}">${values.map(v=>{const [val,title]=Array.isArray(v)?v:[v,v||'미입력'];return `<option value="${esc(val)}" ${val===value?'selected':''}>${esc(title)}</option>`}).join('')}</select></label>`; }
function orders(value='') { return select('orderId','주문처·납품 배정',[['','미배정 / 선매입'],...day().orders.map(o=>[o.id,o.name])],value); }
const statuses = {candidate:'후보',bought:'내 매입',other:'타인 낙찰',skip:'넘김'};
function stateForm(item) {
  return `<div class="hnActions">${[['bought','내 매입'],['other','타인 낙찰'],['skip','넘김']].map(([s,t])=>`<button type="button" data-action="status" data-id="${item.id}" data-status="${s}" aria-pressed="${item.status===s}">${t}</button>`).join('')}</div>${item.status!=='candidate'?`<button type="button" data-action="reset" data-id="${item.id}" style="margin-top:8px">후보로 되돌리기</button>`:''}`;
}
function render() {
  dlg.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  if (locked) message('기존 기록을 안전하게 읽지 못했거나 다른 화면에서 변경됐습니다. 백업 후 다시 열어 주세요.',true);
  if (selected) { renderDetail(); return; }
  if (tab==='summary') { renderSummary(); return; }
  const d=day();
  content.innerHTML = tab==='candidates' ? `
  <details class="hnCard" id="hnOrders"><summary>거래처 주문조건 · ${d.orders.length}건</summary><p class="hnMuted">조건은 참고용으로 저장합니다. 최종 적합성은 직접 판단하세요.</p>
  <form id="hnOrderForm" class="hnGrid">${field('name','거래처','text','','required maxlength="60"')}${field('count','필요 두수','number','1','required min="1" max="9999" step="1"')}<label class="hnWide">주문조건<textarea name="conditions" maxlength="1200" placeholder="성별·등급·체중·육색·상품성·결함 등"></textarea></label><button class="hnPrimary hnWide">주문 저장</button></form>
  ${d.orders.map(o=>`<div class="hnCard" style="margin-top:10px"><strong>${esc(o.name)} · ${o.count}두</strong><p>${esc(o.conditions)}</p><button data-action="editOrder" data-id="${o.id}">주문 수정</button></div>`).join('')}</details>
  <form id="hnAddForm" class="hnCard"><h3>예냉실 후보 빠른 등록</h3><div class="hnGrid">${field('number','도체번호','text','','required inputmode="numeric" pattern="[0-9]{1,8}" maxlength="8" autocomplete="off"')}${orders()}<button class="hnPrimary hnWide">후보 저장 · 계속 입력</button></div><p class="hnMuted">번호만 저장해도 됩니다. 현장 평가·등급·상한가는 후보를 눌러 추가하세요.</p></form>` : `<div class="hnSummary"><strong>확보 ${d.items.filter(i=>i.status==='bought').length}두 · 남은 후보 ${d.items.filter(i=>i.status==='candidate').length}두</strong><p class="hnMuted">현장 평가와 전광판 정보를 대조하세요. 자동 응찰·실시간 연동은 제공하지 않습니다.</p></div>`;
  content.insertAdjacentHTML('beforeend',`<div class="hnRow" style="margin-bottom:10px"><input id="hnSearch" aria-label="도체번호 검색" placeholder="도체번호 검색" inputmode="numeric" value="${esc(query)}"><select id="hnSort" aria-label="후보 정렬"><option value="number" ${sort==='number'?'selected':''}>도체번호순</option><option value="added" ${sort==='added'?'selected':''}>등록순</option></select></div><p class="hnMuted">번호순은 실제 경매순서가 아닙니다. 확정 순서는 현장에서 확인하세요.</p><div id="hnList"></div>`);
  renderList();
}
function renderList() {
  const items=day().items.filter(i=>i.number.includes(query));
  if(sort==='number')items.sort((a,b)=>Number(a.number)-Number(b.number));
  dlg.querySelector('#hnList').innerHTML=items.length?items.map(i=>`<article class="hnCard"><div class="hnRow hnBetween"><button data-action="detail" data-id="${i.id}" aria-label="도체 ${esc(i.number)} 상세"><span class="hnNumber">${esc(i.number)}</span></button><span class="hnBadge">${statuses[i.status]}</span></div><p><strong>${esc(day().orders.find(o=>o.id===i.orderId)?.name||'미배정 / 선매입')}</strong></p><p class="hnMuted">현장: 육질 ${esc(i.quality||'미평가')} · 육량 ${esc(i.yieldEval||'미평가')} ${i.cap?'· 상한 '+fmt(i.cap)+'원/kg':''}</p>${i.memo?`<p>${esc(i.memo)}</p>`:''}${i.grade||i.detail?`<p>전광판: ${esc(i.grade||'등급 미입력')} ${i.detail?'· '+esc(i.detail)+'번':''}</p>`:''}${i.price?`<p>경락 ${fmt(i.price)}원/kg</p>`:''}${tab==='auction'?stateForm(i):''}</article>`).join(''):'<div class="hnEmpty">'+(day().items.length?'검색 결과가 없습니다.':'등록된 후보가 없습니다. 오늘 후보에서 도체번호를 저장하세요.')+'</div>';
}
function renderDetail() {
  const i=day().items.find(i=>i.id===selected); if(!i){selected=null;render();return;}
  const evals=['','우수','보통','아쉬움'];
  content.innerHTML=`<button data-action="back">‹ 목록으로</button><div class="hnCard" style="margin-top:10px"><div class="hnRow hnBetween"><strong class="hnNumber">${esc(i.number)}</strong><span class="hnBadge">${statuses[i.status]}</span></div><p class="hnMuted">항목 변경 시 이 기기에 자동 저장됩니다.</p><form id="hnDetailForm" class="hnGrid">
  <h3 class="hnWide">경매 전 · 직접 본 현장 평가</h3>${select('quality','등급 대비 육질',evals,i.quality)}${select('yieldEval','등급 대비 육량',evals,i.yieldEval)}${select('seenSex','현장 성별',['','암','수','거세'],i.seenSex)}${select('seenGrade','현장 확인 육질등급',['','1++','1+','1','2','3','등외'],i.seenGrade)}${select('seenYield','현장 확인 육량등급',['','A','B','C'],i.seenYield)}${field('area','등심단면적 (cm²)','number',i.area,'min="1" step="1"')}${field('cap','내 매입 상한가 (원/kg)','number',i.cap,'min="1" step="1"')}${orders(i.orderId)}<label class="hnWide">상품성·육색·결함·주문 적합성 메모<textarea name="memo" maxlength="1200">${esc(i.memo)}</textarea></label>
  <h3 class="hnWide">경매 중 · 전광판 확인 정보</h3>${select('sex','성별',['','암','수','거세'],i.sex)}${select('grade','육질등급',['','1++','1+','1','2','3','등외'],i.grade)}${select('detail','1++ 세부번호',[['','미입력'],'7','8','9'],i.detail)}${select('yieldGrade','육량등급',['','A','B','C'],i.yieldGrade)}${field('weight','도체중 (kg)','number',i.weight,'min="0.1" step="0.1"')}${field('defect','공식 결함 내역','text',i.defect,'maxlength="200"')}${field('price','경락단가 (원/kg)','number',i.price,'min="1" step="1"')}${field('winner','낙찰 중도매인','text',i.winner,'maxlength="60"')}
  </form><p class="hnMuted">세부번호 안의 상품성 차이는 현장 메모에 남기세요. 미입력은 결함 없음이나 등급 확정을 뜻하지 않습니다.</p>${stateForm(i)}<button data-action="delete" data-id="${i.id}" style="margin-top:16px">후보 삭제</button></div>`;
  const form=dlg.querySelector('#hnDetailForm');
  form.elements.detail.disabled=i.grade!=='1++';
}
function renderSummary() {
  const d=day(), bought=d.items.filter(i=>i.status==='bought'), known=bought.filter(i=>i.weight&&i.price);
  const total=known.reduce((s,i)=>s+Number(i.weight)*Number(i.price),0);
  content.innerHTML=`<div class="hnSummary"><strong>내 매입 ${bought.length}두 · 경락대금 합계 ${fmt(Math.round(total))}원</strong><p class="hnMuted">체중·단가 입력 ${known.length}/${bought.length}두 기준 · 수수료·운송비 제외</p></div>${d.orders.map(o=>{const n=bought.filter(i=>i.orderId===o.id).length;return `<div class="hnCard"><strong>${esc(o.name)}</strong><p>필요 ${o.count}두 · 확보 ${n}두 · 부족 ${Math.max(0,o.count-n)}두${n>o.count?' · 초과 '+(n-o.count)+'두':''}</p><small>${esc(o.conditions)}</small></div>`;}).join('')}<h3>미배정 / 선매입 ${bought.filter(i=>!i.orderId).length}두</h3>${bought.map(i=>`<div class="hnCard"><button data-action="detail" data-id="${i.id}"><span class="hnNumber">${esc(i.number)}</span> · 배정·정보 수정</button><p>${esc(d.orders.find(o=>o.id===i.orderId)?.name||'미배정 / 선매입')} · ${i.price?fmt(i.price)+'원/kg':'단가 미입력'} · ${i.weight?esc(i.weight)+'kg':'체중 미입력'}</p></div>`).join('')||'<p class="hnEmpty">아직 내 매입으로 기록한 소가 없습니다.</p>'}
  <details class="hnCard"><summary>지난 기록 · 백업 및 복원</summary><p class="hnMuted">기록은 이 브라우저에만 저장됩니다. 기기 변경·브라우저 데이터 삭제 전 백업하세요. 백업에는 거래처와 매입정보가 포함됩니다.</p><div class="hnTools">${Object.keys(db.days).sort().reverse().map(d=>`<button data-action="date" data-date="${d}">${d}</button>`).join('')}</div><div class="hnTools"><button data-action="export">전체 기록 백업</button><label>백업 복원<input id="hnImport" type="file" accept="application/json,.json"></label></div></details>`;
}
dlg.addEventListener('submit',e=>{
  e.preventDefault(); const f=e.target, data=Object.fromEntries(new FormData(f));
  if(f.id==='hnAddForm') {
    const number=data.number.trim();
    if(day().items.some(i=>Number(i.number)===Number(number))){message('이미 등록한 도체번호입니다.',true);return;}
    if(commit(d=>d.items.push({id:uid(),number,orderId:data.orderId,status:'candidate',quality:'',yieldEval:'',seenSex:'',seenGrade:'',seenYield:'',area:'',cap:'',memo:'',sex:'',grade:'',detail:'',yieldGrade:'',weight:'',defect:'',price:'',winner:''}))) { render(); dlg.querySelector('#hnAddForm [name="number"]').focus(); }
  } else if(f.id==='hnOrderForm') {
    if(!data.name.trim()){message('거래처를 입력해 주세요.',true);return;}
    if(commit(d=>{const order={name:data.name.trim(),count:Number(data.count),conditions:data.conditions.trim()};if(f.dataset.edit){Object.assign(d.orders.find(o=>o.id===f.dataset.edit),order);}else d.orders.push({id:uid(),...order});})){render();dlg.querySelector('#hnOrders').open=true;}
  }
});
dlg.addEventListener('input',e=>{
  if(e.target.id==='hnSearch'){query=e.target.value.trim();renderList();return;}
  const f=e.target.closest('#hnDetailForm');if(!f)return;
  if(!e.target.checkValidity()){message('입력값을 확인해 주세요.',true);return;}
  const key=e.target.name,value=e.target.value;
  const ok=commit(d=>{const i=d.items.find(i=>i.id===selected);i[key]=value;if(key==='grade'&&value!=='1++')i.detail='';});
  if(ok&&key==='grade') {const el=f.elements.detail;el.disabled=value!=='1++';if(el.disabled)el.value='';}
});
dlg.addEventListener('change',async e=>{
  if(e.target.id==='hnDate'){if(!e.target.value)return;date=e.target.value;selected=null;query='';render();}
  if(e.target.id==='hnSort'){sort=e.target.value;renderList();}
  if(e.target.id==='hnImport'){
    const file=e.target.files[0]; if(!file)return;
    try{
      if(file.size>10*1024*1024)throw Error('파일이 너무 큽니다.');
      const imported=JSON.parse(await file.text());validate(imported);
      if(!confirm('백업의 모든 날짜 기록으로 현재 수첩 전체를 교체할까요? 현재 기록은 먼저 백업해 주세요.'))return;
      if(commit((d,n)=>{n.days=imported.days;})){selected=null;render();message('백업 복원 완료');}
    }catch(err){message('복원 실패: '+err.message,true);}
  }
});
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tab){tab=b.dataset.tab;selected=null;query='';render();content.scrollTop=0;return;}
  const id=b.dataset.id,action=b.dataset.action;
  if(action==='close')dlg.close();
  if(action==='detail'){selected=id;render();dlg.scrollTop=0;}
  if(action==='back'){selected=null;render();}
  if(action==='status'||action==='reset'){
    if(commit(d=>{d.items.find(i=>i.id===id).status=action==='reset'?'candidate':b.dataset.status;})){
      if(!selected&&b.dataset.status==='bought')selected=id;
      render();
      if(selected&&b.dataset.status==='bought')dlg.querySelector('[name="price"]').focus();
    }
  }
  if(action==='delete'&&confirm('이 후보와 기록을 삭제할까요?')){if(commit(d=>{d.items=d.items.filter(i=>i.id!==id);})){selected=null;render();}}
  if(action==='date'){date=b.dataset.date;dlg.querySelector('#hnDate').value=date;selected=null;render();}
  if(action==='editOrder'){
    const o=day().orders.find(o=>o.id===id),f=dlg.querySelector('#hnOrderForm');f.dataset.edit=id;
    for(const k of ['name','count','conditions'])f.elements[k].value=o[k];f.querySelector('button').textContent='주문 수정 저장';f.elements.name.focus();
  }
  if(action==='export'){
    const blob=new Blob([locked&&disk?disk:JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='한플_매입수첩_'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
});
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){locked=true;message('다른 화면에서 기록이 변경됐습니다. 다시 열어 주세요.',true);}});
function mount() {
  const menu=document.getElementById('v5menu');if(!menu||document.getElementById('hnEntry'))return;
  const button=document.createElement('button');button.type='button';button.id='hnEntry';
  button.innerHTML='<strong>오늘 매입수첩 <span aria-hidden="true">›</span></strong><small>예냉실 후보 기록 · 경매 중 확인 · 거래처 배정</small>';
  button.onclick=()=>{render();message(locked?'기록 확인이 필요합니다. 전체 백업 후 다시 열어 주세요.':'이 기기에 개인 저장 · 날짜별 기록',locked);dlg.showModal();};
  menu.before(button);
}
mount();
})();
