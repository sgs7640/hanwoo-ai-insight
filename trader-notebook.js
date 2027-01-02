/* HanwooPlus: single-user auction notebook. Records never leave this browser. */
(() => {
'use strict';
const KEY = 'hanwoo.trader-notebook.v1';
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
const uid = () => crypto.randomUUID();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => Number(v).toLocaleString('ko-KR');
const COLORS = {gray:['회색','#596575'],red:['빨강','#bd252b'],orange:['주황','#a65b00'],blue:['파랑','#205bc0'],green:['초록','#087a52'],yellow:['노랑','#facc15']};
const MARKS = {none:['표시 없음','—'],small:['작은 점','●'],large:['큰 점','●'],star:['별표','★'],ring:['동그라미','○'],triangle:['세모','△'],check:['체크','✓'],cross:['가위표','×']};
let undoAction = null, editorId = null, colorFilter = '', markFilter = '';
const colorKey = i => i.markColor === 'orange' ? 'yellow' : i.markColor === 'blue' ? 'gray' : (i.markColor || 'gray');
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
      if (row.mark != null && !Object.hasOwn(MARKS,row.mark)) throw Error('표식');
      if (row.markColor != null && !Object.hasOwn(COLORS,row.markColor)) throw Error('색상');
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
#hnDialog h2{font-size:21px;margin:0}#hnDialog h3{font-size:18px;margin:0 0 10px}#hnDialog p{line-height:1.5;margin:8px 0}#hnDialog small,#hnDialog .hnMuted{font-size:13px;color:#536b5e}
#hnDialog .hnRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#hnDialog .hnRow>*{min-width:0}#hnDialog .hnBetween{justify-content:space-between}
#hnDialog .hnTabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:10px}#hnContent{padding:12px 14px 32px}#hnDialog .hnCard{border:1px solid #d7e2db;border-radius:14px;background:#fff;padding:14px;margin:0 0 10px;overflow-wrap:anywhere}
#hnDialog .hnGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#hnDialog label{display:flex;flex-direction:column;gap:5px;font-size:14px;font-weight:650}#hnDialog label input,#hnDialog label select,#hnDialog label textarea{width:100%;font-weight:400}#hnDialog .hnWide{grid-column:1/-1}
#hnDialog .hnNumber{font-size:32px;font-weight:850;color:#14543d;line-height:1.2}#hnDialog .hnBadge{font-size:13px;border-radius:6px;background:#edf3ee;padding:4px 7px}#hnDialog .hnActions{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
#hnStatus{font-size:12px;min-height:19px;margin-top:6px}#hnStatus[data-error="true"]{color:#a32920;font-weight:bold}#hnDialog .hnWarn{color:#9d3824;background:#fff3ed;padding:10px;border-radius:8px}#hnDialog .hnTools{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap}#hnDialog .hnEmpty{padding:24px 12px;text-align:center;color:#536b5e}#hnDialog .hnSummary{background:#e6f0e9;padding:12px;border-radius:12px;margin-bottom:12px}
@media(max-width:380px){#hnDialog .hnActions{grid-template-columns:repeat(2,minmax(0,1fr))}#hnDialog .hnGrid{grid-template-columns:1fr}#hnDialog .hnWide{grid-column:auto}}
#hnDialog .hnQuickActions{grid-template-columns:repeat(2,minmax(0,1fr))}#hnDialog .hnQuickAdd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}#hnDialog .hnQuickAdd input{font-size:26px;font-weight:800}#hnDialog .hnCompact{padding:10px 12px;border-left:5px solid var(--hn-color);margin-bottom:7px;scroll-margin-top:240px}
#hnDialog .hnLine{display:flex;align-items:center;gap:8px}#hnDialog .hnLine .hnNumberButton{padding:2px 8px;flex:1;text-align:left;border:0;min-width:0}#hnDialog .hnLine .hnNumber{font-size:38px;color:#1c3026}
#hnDialog .hnMark{width:50px;padding:0;border-color:var(--hn-color);color:var(--hn-color)}#hnDialog .hnSymbol{display:inline-block;line-height:1}#hnDialog .hnSymbol[data-mark="small"]{font-size:16px}#hnDialog .hnSymbol[data-mark="large"]{font-size:32px}#hnDialog .hnSymbol[data-mark="star"]{font-size:32px}
#hnDialog .hnColorButton{padding:4px 10px;color:var(--hn-color);font-size:13px}#hnDialog .hnPalette{display:flex;gap:5px;flex-wrap:wrap;padding-top:10px}#hnDialog .hnPalette button{font-size:13px;padding:5px 8px;color:var(--hn-color);background:white}#hnDialog .hnPalette button[aria-pressed="true"]{outline:2px solid var(--hn-color);outline-offset:1px;border-color:var(--hn-color)}#hnDialog .hnUndo{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:9px;font-size:13px}#hnDialog .hnUndo button{font-size:13px;padding:5px 9px}

#hnDialog[open].hnBoardMode{display:flex!important;flex-direction:column;overflow:hidden}
#hnDialog>header{padding:6px 8px 3px;flex:none}#hnDialog .hnHeadRow{display:flex;align-items:center;gap:6px}#hnDialog .hnHeadRow h2{font-size:17px;flex:1;white-space:nowrap}#hnDialog .hnHeadRow #hnDate{width:126px;min-height:32px;font-size:12px;padding:3px;border-radius:7px}#hnDialog .hnHeadRow button{min-height:32px;width:32px;padding:0;font-size:24px}#hnDialog .hnTabs{margin-top:4px;gap:4px}#hnDialog .hnTabs button{min-height:32px;padding:4px;font-size:13px}#hnStatus{font-size:10px;line-height:1.3;min-height:13px;margin-top:2px}
#hnDialog .hnBoardContent{display:flex;flex-direction:column;gap:5px;padding:5px 8px;flex:1;min-height:0;overflow:hidden}#hnDialog .hnBoardContent .hnQuickAdd{grid-template-columns:minmax(0,1fr) 44px;gap:5px;flex:none}#hnDialog .hnQuickAdd input{min-height:40px;height:40px;font-size:20px;padding:4px 9px}#hnDialog .hnQuickAdd button{height:40px;min-height:40px;font-size:26px;padding:0}
#hnDialog .hnBoardTools{display:flex;gap:5px;align-items:center;flex:none;font-size:11px}#hnDialog .hnBoardTools input{width:76px;min-height:30px;height:30px;padding:3px 6px;font-size:12px}#hnDialog .hnBoardTools select{width:74px;min-height:30px;height:30px;padding:3px;font-size:12px}#hnCount{margin-left:auto;white-space:nowrap;font-size:11px}#hnUndo{min-height:28px!important;padding:1px 6px!important;font-size:20px!important}
#hnDialog #hnList{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px}#hnNumberBoard{display:grid;grid-template-columns:repeat(var(--hn-cols,8),minmax(0,1fr));grid-auto-rows:var(--hn-cell-height,40px);gap:4px;align-content:start}
#hnDialog button.hnTile{position:relative;min-width:0;width:100%;height:100%;min-height:0;padding:4px 1px;border:2px solid var(--hn-color);border-radius:6px;background:var(--hn-bg);color:#18261f;line-height:1;overflow:hidden}#hnDialog .hnTileNumber{font-size:var(--hn-font,16px);font-weight:800;font-variant-numeric:tabular-nums}#hnDialog .hnTile[aria-pressed="true"]{outline:2px solid #1c3026;outline-offset:1px;background:var(--hn-bg);color:#18261f}#hnDialog .hnTileMark{position:absolute;right:1px;top:0;font-size:12px;color:var(--hn-color);text-shadow:0 0 1px #584b24;line-height:1}#hnDialog .hnTileMark[data-mark="small"]{font-size:7px}#hnDialog .hnTileMark[data-mark="large"]{font-size:13px}#hnDialog .hnTileStatus{position:absolute;right:1px;bottom:0;font-size:11px;font-weight:900;color:#22382c}#hnDialog .hnTile[data-status="skip"] .hnTileNumber,#hnDialog .hnTile[data-status="other"] .hnTileNumber{text-decoration:line-through;opacity:.6}
#hnFilters{flex:none;border-top:1px solid #d7e2db;padding-top:4px;display:flex;flex-direction:column;gap:4px}#hnDialog .hnFilterLine{display:flex;gap:4px;align-items:center;justify-content:center}#hnDialog .hnFilterLine button{flex:1;max-width:48px;height:32px;min-height:32px;padding:0;font-size:21px;border-radius:7px}#hnDialog .hnSwatch span{color:var(--hn-color);font-size:27px;line-height:1;text-shadow:0 0 1px #777}#hnDialog .hnSwatch[aria-pressed="true"]{background:#eef1ef;color:inherit;outline:2px solid #263e30;outline-offset:-2px}#hnDialog .hnSymbol[data-mark="small"]{font-size:9px}#hnDialog .hnSymbol[data-mark="large"]{font-size:22px}#hnDialog .hnSymbol[data-mark="star"]{font-size:23px}
#hnDialog .hnFoot{display:flex;align-items:center;justify-content:space-between;flex:none;font-size:10px;min-height:20px}#hnDialog .hnFoot small{font-size:10px}#hnDialog #hnMore>summary{cursor:pointer;font-size:11px}#hnDialog .hnExtra{position:absolute;left:8px;right:8px;bottom:32px;max-height:55dvh;overflow:auto;background:#fff;z-index:3;border:1px solid #c7d8ce;border-radius:12px;padding:10px}
#hnDialog .hnEditor{position:absolute;bottom:max(7px,env(safe-area-inset-bottom));left:7px;right:7px;background:#fff;border:1px solid #a5bfae;border-radius:16px;padding:10px;z-index:5;box-shadow:0 -6px 32px #143b263b;max-height:70dvh;overflow:auto}#hnDialog .hnEditTop{display:flex;align-items:center;gap:10px;margin-bottom:6px}#hnDialog .hnEditTop strong{font-size:25px}#hnDialog .hnEditTop button{margin-left:auto;width:38px;min-height:36px;padding:0;font-size:22px}#hnDialog .hnEditColors,#hnDialog .hnEditMarks{display:flex;gap:5px;margin:6px 0}#hnDialog .hnEditColors button{flex:1;height:42px;min-height:42px;padding:0}#hnDialog .hnEditMarks button{flex:1;min-width:0;height:40px;min-height:40px;padding:0;font-size:23px}#hnDialog .hnEditActions{display:grid;grid-template-columns:2fr 2fr 1fr 1fr;gap:5px;margin-top:8px}#hnDialog .hnEditActions button{min-height:38px;padding:3px;font-size:14px}

`;
document.head.append(style);
const dlg = document.createElement('dialog'); dlg.id = 'hnDialog'; dlg.setAttribute('aria-labelledby','hnTitle');
dlg.innerHTML = `<header><div class="hnHeadRow"><h2 id="hnTitle">오늘 매입수첩</h2><input id="hnDate" aria-label="경매일" type="date" value="${date}"><button type="button" data-action="close" aria-label="매입수첩 닫기">×</button></div><nav class="hnTabs" aria-label="매입수첩 메뉴"><button data-tab="candidates">번호판</button><button data-tab="auction">경매 중</button><button data-tab="summary">매입 정리</button></nav><div id="hnStatus" role="status" aria-live="polite"></div></header><div id="hnContent"></div><section id="hnEditorHost" class="hnEditor" role="group" aria-label="번호 표시 설정" hidden></section>`;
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
function orderPanel() { const d=day(); return `  <details class="hnCard" id="hnOrders"><summary>거래처 주문조건 · ${d.orders.length}건</summary><p class="hnMuted">조건은 참고용으로 저장합니다. 최종 적합성은 직접 판단하세요.</p>
  <form id="hnOrderForm" class="hnGrid">${field('name','거래처','text','','required maxlength="60"')}${field('count','필요 두수','number','1','required min="1" max="9999" step="1"')}<label class="hnWide">주문조건<textarea name="conditions" maxlength="1200" placeholder="성별·등급·체중·육색·상품성·결함 등"></textarea></label><button class="hnPrimary hnWide">주문 저장</button></form>
  ${d.orders.map(o=>`<div class="hnCard" style="margin-top:10px"><strong>${esc(o.name)} · ${o.count}두</strong><p>${esc(o.conditions)}</p><button data-action="editOrder" data-id="${o.id}">주문 수정</button></div>`).join('')}</details>`; }
function render() {
  dlg.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  const boardMode=!selected&&tab!=='summary';
  dlg.classList.toggle('hnBoardMode',boardMode);content.classList.toggle('hnBoardContent',boardMode);
  if (locked) message('기존 기록을 안전하게 읽지 못했거나 다른 화면에서 변경됐습니다. 백업 후 다시 열어 주세요.',true);
  if (selected) { editorId=null;renderEditor();renderDetail();return; }
  if (tab==='summary') { editorId=null;renderEditor();renderSummary();return; }
  content.innerHTML=`${tab==='candidates'?`<form id="hnAddForm" class="hnQuickAdd"><input name="number" aria-label="살 소 번호" placeholder="번호" required inputmode="numeric" enterkeyhint="enter" pattern="[0-9]{1,8}" maxlength="8" autocomplete="off"><button type="submit" class="hnPrimary" aria-label="번호 추가" title="번호 추가 · Enter">↵</button></form>`:''}
  <div class="hnBoardTools"><input id="hnSearch" aria-label="도체번호 검색" placeholder="찾기" inputmode="numeric" value="${esc(query)}"><select id="hnSort" aria-label="후보 정렬"><option value="number" ${sort==='number'?'selected':''}>번호순</option><option value="added" ${sort==='added'?'selected':''}>등록순</option></select><span id="hnCount"></span><button type="button" data-action="undo" id="hnUndo" aria-label="방금 표시 취소" title="방금 표시 취소" hidden>↶</button></div>
  <div id="hnList"></div><div id="hnFilters"></div><div class="hnFoot"><small>번호순 ≠ 경매순서</small><details id="hnMore"><summary>기타 기록</summary><div class="hnExtra">${orderPanel()}</div></details></div>`;
  renderList();
}
function tile(i) {
  const color=colorKey(i),mark=i.mark||'small',tints={red:'#fff0f0',yellow:'#fff9d6',green:'#e7f7ef',gray:'#fff'};
  const statusGlyph={candidate:'',bought:'✓',other:'↗',skip:'↷'}[i.status];
  const label=`도체 ${i.number} · ${COLORS[color][0]} · ${MARKS[mark][0]} · ${statuses[i.status]}`;
  return `<button type="button" class="hnTile" data-action="choose" data-item="${i.id}" data-id="${i.id}" data-status="${i.status}" style="--hn-color:${COLORS[color][1]};--hn-bg:${tints[color]};--hn-font:${Math.max(9,17-Math.max(0,i.number.length-3)*1.6)}px" aria-label="${esc(label)}" aria-pressed="${editorId===i.id}"><span class="hnTileNumber">${esc(i.number)}</span>${mark!=='none'?`<span class="hnTileMark" data-mark="${mark}" aria-hidden="true">${MARKS[mark][1]}</span>`:''}<span class="hnTileStatus" aria-hidden="true">${statusGlyph}</span></button>`;
}
function filteredItems() {
  const items=day().items.filter(i=>i.number.includes(query)&&(!colorFilter||colorKey(i)===colorFilter)&&(!markFilter||(i.mark||'small')===markFilter));
  if(sort==='number')items.sort((a,b)=>Number(a.number)-Number(b.number));return items;
}
function renderList() {
  const list=dlg.querySelector('#hnList');if(!list)return;
  const items=filteredItems();
  list.innerHTML=items.length?`<div id="hnNumberBoard" role="group" aria-label="도체번호 보드판">${items.map(tile).join('')}</div>`:`<div class="hnEmpty">${day().items.length?'조건에 맞는 번호가 없습니다.':'번호를 입력하고 ↵를 누르세요.'}</div>`;
  const bought=day().items.filter(i=>i.status==='bought').length;
  dlg.querySelector('#hnCount').textContent=`${items.length}/${day().items.length} · 매입 ${bought}`;
  dlg.querySelector('#hnUndo').hidden=!(undoAction&&undoAction.date===date);
  renderFilters();renderEditor();requestAnimationFrame(fitBoard);
}
function renderFilters() {
  dlg.querySelector('#hnFilters').innerHTML=`<div class="hnFilterLine" role="group" aria-label="색상별 번호 모아보기"><button type="button" data-action="clearFilters" aria-label="전체 번호 보기" aria-pressed="${!colorFilter&&!markFilter}" title="전체 번호 보기">⊞</button>${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="filterColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 번호 모아보기" aria-pressed="${colorFilter===key}" title="${COLORS[key][0]} 번호"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span></button>`).join('')}</div>
  <div class="hnFilterLine" role="group" aria-label="부호별 번호 모아보기">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="filterMark" data-mark="${key}" aria-label="${label} 번호 모아보기" aria-pressed="${markFilter===key}" title="${label} 번호"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span></button>`).join('')}</div>`;
}
function renderEditor() {
  const i=day().items.find(i=>i.id===editorId),host=dlg.querySelector('#hnEditorHost');
  if(!i||selected||tab==='summary'){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  host.innerHTML=`<div class="hnEditTop"><strong>${esc(i.number)}</strong><span class="hnMuted">${statuses[i.status]}</span><button type="button" data-action="editClose" aria-label="선택 완료" title="선택 완료">✓</button></div>
  <div class="hnEditColors" role="group" aria-label="번호 색상 선택">${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="setColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 선택" aria-pressed="${colorKey(i)===key}"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span></button>`).join('')}</div>
  <div class="hnEditMarks" role="group" aria-label="번호 부호 선택">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="setMark" data-mark="${key}" aria-label="${label} 선택" aria-pressed="${(i.mark||'small')===key}"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span></button>`).join('')}</div>
  <div class="hnEditActions"><button type="button" data-action="boardStatus" data-status="bought">매입</button><button type="button" data-action="boardStatus" data-status="skip">넘김</button><button type="button" data-action="boardStatus" data-status="candidate" aria-label="후보로 되돌리기">↶</button><button type="button" data-action="detail" data-id="${i.id}" aria-label="상세 기록">⋯</button></div>`;
}
function fitBoard() {
  const board=dlg.querySelector('#hnNumberBoard'),list=dlg.querySelector('#hnList');if(!board||!list)return;
  const n=board.children.length,width=list.clientWidth-4,height=list.clientHeight-4;if(!n||width<1||height<1)return;
  const longest=Math.max(...filteredItems().map(i=>i.number.length)),minWidth=longest>5?48:36,maxCols=Math.max(1,Math.floor((width+4)/(minWidth+4)));
  const cols=Math.min(maxCols,Math.max(1,n)),rows=Math.ceil(n/cols),rowHeight=Math.max(32,Math.min(46,Math.floor((height-4*(rows-1))/rows)));
  board.style.setProperty('--hn-cols',cols);board.style.setProperty('--hn-cell-height',rowHeight+'px');
}
function renderDetail() {
  const i=day().items.find(i=>i.id===selected); if(!i){selected=null;render();return;}
  const evals=['','우수','보통','아쉬움'];
  content.innerHTML=`<button data-action="back">‹ 목록으로</button><div class="hnCard" style="margin-top:10px"><div class="hnRow hnBetween"><strong class="hnNumber">${esc(i.number)}</strong><span class="hnBadge">${statuses[i.status]}</span></div><p class="hnMuted">추가 기록 · 필요할 때만 입력하세요. 변경 시 자동 저장됩니다.</p><form id="hnDetailForm" class="hnGrid">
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
    if(commit(d=>d.items.push({id:uid(),number,orderId:'',mark:'none',markColor:'gray',status:'candidate',quality:'',yieldEval:'',seenSex:'',seenGrade:'',seenYield:'',area:'',cap:'',memo:'',sex:'',grade:'',detail:'',yieldGrade:'',weight:'',defect:'',price:'',winner:''}))) { query='';colorFilter='';markFilter='';editorId=null;f.elements.number.value='';dlg.querySelector('#hnSearch').value='';renderList();f.elements.number.focus({preventScroll:true}); }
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
  if(e.target.id==='hnDate'){if(!e.target.value)return;date=e.target.value;selected=null;editorId=null;undoAction=null;query='';colorFilter='';markFilter='';render();}
  if(e.target.id==='hnSort'){sort=e.target.value;renderList();}
  if(e.target.id==='hnImport'){
    const file=e.target.files[0]; if(!file)return;
    try{
      if(file.size>10*1024*1024)throw Error('파일이 너무 큽니다.');
      const imported=JSON.parse(await file.text());validate(imported);
      if(!confirm('백업의 모든 날짜 기록으로 현재 수첩 전체를 교체할까요? 현재 기록은 먼저 백업해 주세요.'))return;
      if(commit((d,n)=>{n.days=imported.days;})){selected=null;editorId=null;undoAction=null;colorFilter='';markFilter='';render();message('백업 복원 완료');}
    }catch(err){message('복원 실패: '+err.message,true);}
  }
});
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tab){tab=b.dataset.tab;selected=null;editorId=null;query='';render();content.scrollTop=0;return;}
  const id=b.dataset.id,action=b.dataset.action;
  if(action==='close')dlg.close();
  if(action==='detail'){editorId=null;selected=id;render();dlg.scrollTop=0;}
  if(action==='back'){selected=null;render();}
  if(action==='choose'){editorId=id;dlg.querySelector('#hnAddForm input')?.blur();renderList();}
  if(action==='editClose'){const previous=editorId;editorId=null;renderList();dlg.querySelector(`[data-item="${previous}"]`)?.focus({preventScroll:true});}
  if(action==='setColor'||action==='setMark'){
    if(editorId&&commit(d=>{const i=d.items.find(i=>i.id===editorId);if(action==='setColor')i.markColor=b.dataset.color;else i.mark=b.dataset.mark;}))renderList();
  }
  if(action==='filterColor'){colorFilter=colorFilter===b.dataset.color?'':b.dataset.color;editorId=null;renderList();}
  if(action==='filterMark'){markFilter=markFilter===b.dataset.mark?'':b.dataset.mark;editorId=null;renderList();}
  if(action==='clearFilters'){colorFilter='';markFilter='';query='';editorId=null;dlg.querySelector('#hnSearch').value='';renderList();}
  if(action==='boardStatus'&&editorId){
    const i=day().items.find(i=>i.id===editorId),previous=i.status,next=b.dataset.status;
    if(commit(d=>{d.items.find(i=>i.id===editorId).status=next;})){
      undoAction={id:editorId,date,number:i.number,previous,next};editorId=null;renderList();
    }
  }
  if(action==='undo'&&undoAction&&undoAction.date===date){
    const undo=undoAction;
    if(commit(d=>{const i=d.items.find(i=>i.id===undo.id);if(i)i.status=undo.previous;})){undoAction=null;renderList();}
  }
  if(action==='status'||action==='reset'){
    if(commit(d=>{d.items.find(i=>i.id===id).status=action==='reset'?'candidate':b.dataset.status;})){
      render();
    }
  }
  if(action==='delete'&&confirm('이 후보와 기록을 삭제할까요?')){if(commit(d=>{d.items=d.items.filter(i=>i.id!==id);})){selected=null;render();}}
  if(action==='date'){date=b.dataset.date;dlg.querySelector('#hnDate').value=date;selected=null;editorId=null;undoAction=null;query='';colorFilter='';markFilter='';render();}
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
  button.innerHTML='<strong>오늘 매입수첩 <span aria-hidden="true">›</span></strong><small>번호 적기 · 점·별·색 표시 · 빠른 매입·넘김</small>';
  button.onclick=()=>{editorId=null;render();message(locked?'기록 확인이 필요합니다. 전체 백업 후 다시 열어 주세요.':'이 기기에 개인 저장 · 날짜별 기록',locked);dlg.showModal();requestAnimationFrame(fitBoard);};
  menu.before(button);
}
new ResizeObserver(fitBoard).observe(content);
window.addEventListener('resize',fitBoard);
mount();
})();
