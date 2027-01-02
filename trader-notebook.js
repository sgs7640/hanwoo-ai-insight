/* HanwooPlus: single-user auction notebook. Records never leave this browser. */
(() => {
'use strict';
const KEY = 'hanwoo.trader-notebook.v1';
const PROTECTED = KEY+'.protected';
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
const uid = () => crypto.randomUUID();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => Number(v).toLocaleString('ko-KR');
const COLORS = {gray:['회색','#596575'],red:['빨강','#bd252b'],orange:['주황','#a65b00'],blue:['파랑','#205bc0'],green:['초록','#087a52'],yellow:['노랑','#facc15']};
const MARKS = {none:['표시 없음','—'],small:['작은 점','●'],large:['큰 점','●'],star:['별표','★'],ring:['동그라미','○'],triangle:['세모','△'],check:['체크','✓'],cross:['가위표','×']};
let undoAction = null, editorId = null, colorFilter = '', markFilter = '', moveMode=false, recordsOpen=false, drag=null, suppressClickUntil=0;
const colorKey = i => i.markColor === 'orange' ? 'yellow' : i.markColor === 'blue' ? 'gray' : (i.markColor || 'gray');
let db = {version:1, days:{}}, disk = null, locked = false, tab = 'candidates', date = today(), selected = null, query = '', sort = 'added';
try {
  disk = localStorage.getItem(KEY);
  if (disk) { const value = JSON.parse(disk); validate(value); db = value; date=resumeDate(); }
} catch { locked = true; }
function validate(value) {
  if (!value || value.version !== 1 || !value.days || typeof value.days !== 'object' || Array.isArray(value.days)) throw Error('형식');
  const ids = new Set();
  for (const [day, data] of Object.entries(value.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !data || !Array.isArray(data.orders) || !Array.isArray(data.items)||(data.trash!=null&&!Array.isArray(data.trash))) throw Error('일자');
    for (const row of [...data.orders,...data.items,...(data.trash||[])]) {
      if (!row || typeof row.id !== 'string' || ids.has(row.id)) throw Error('번호');
      ids.add(row.id);
      for (const v of Object.values(row)) if (v !== null && !['string','number','boolean'].includes(typeof v)) throw Error('항목');
    }
    const numbers = new Set();
    for (const row of data.orders) if (typeof row.name !== 'string' || !Number.isInteger(row.count) || row.count < 1) throw Error('주문');
    for (const row of [...data.items,...(data.trash||[])]) {
      if (!/^\d{1,8}$/.test(row.number) || (data.items.includes(row)&&numbers.has(String(Number(row.number)))) || !['candidate','bought','other','skip'].includes(row.status)) throw Error('후보');
      if(data.items.includes(row))numbers.add(String(Number(row.number)));
      if (row.mark != null && !Object.hasOwn(MARKS,row.mark)) throw Error('표식');
      if (row.markColor != null && !Object.hasOwn(COLORS,row.markColor)) throw Error('색상');
      for(const [key,limit] of [['deliveryName',120],['deliveryMemo',1200]])if(row[key]!=null&&(typeof row[key]!=='string'||row[key].length>limit))throw Error('납품 정보');
      if (row.orderId && !data.orders.some(o => o.id === row.orderId)) throw Error('배정');
      for (const k of ['weight','price','cap','area']) if (row[k] !== '' && row[k] != null && (!Number.isFinite(Number(row[k])) || Number(row[k]) <= 0)) throw Error('금액');
    }
  }
}
const day = () => db.days[date] || {orders:[],items:[]};
function resumeDate() {
  if(db.lastDate&&db.days[db.lastDate]&&(db.days[db.lastDate].items.length||(db.days[db.lastDate].trash||[]).length))return db.lastDate;
  return Object.keys(db.days).sort().reverse().find(k=>db.days[k].items.length||(db.days[k].trash||[]).length)||today();
}
function clearView() { query='';colorFilter='';markFilter='';editorId=null;selected=null;moveMode=false; }
function commit(fn,protect=false) {
  if (locked) { message('저장을 중단했습니다. 백업 후 다시 열어 주세요.',true); return false; }
  try {
    if (localStorage.getItem(KEY) !== disk) { locked = true; throw Error('다른 화면에서 기록이 변경됐습니다. 다시 열어 주세요.'); }
    const next = JSON.parse(JSON.stringify(db));
    next.days[date] ||= {orders:[],items:[]}; fn(next.days[date],next);next.lastDate=date;next.days[date].updatedAt=new Date().toISOString();validate(next);
    const raw = JSON.stringify(next);if(protect&&disk)localStorage.setItem(PROTECTED,disk);localStorage.setItem(KEY,raw); disk = raw; db = next;
    message('이 기기에 저장됨'); return true;
  } catch(e) { message(e.name === 'QuotaExceededError' ? '저장 공간이 부족합니다. 백업 후 공간을 확보해 주세요.' : '저장 실패: '+e.message,true); return false; }
}
const style = document.createElement('style');
style.textContent = `
#hnEntry{display:none;margin:5px 0;border:1px solid #cce1d8;border-radius:16px;background:#edf7f0;width:100%;padding:17px 16px;text-align:center;color:#14543d;cursor:pointer;box-sizing:border-box}
body:is([data-hp-page="홈"],[data-hp-page="유통"]) #hnEntry{display:block}#hnEntry strong{font-size:22px;display:block}#hnEntry small{display:block;margin-top:5px;font-size:13px;color:#52695d}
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

#hnDialog .hnHeadRow .hnRecordsButton{font-size:11px;width:38px;min-height:32px;font-weight:800}#hnDialog .hnHeadRow #hnDate{width:116px}#hnDialog .hnHeadRow h2{font-size:16px}#hnDialog .hnBoardTools{flex-wrap:wrap;gap:4px}#hnDialog .hnBoardTools input{width:53px}#hnDialog .hnBoardTools select{width:80px}#hnDialog .hnBoardTools button{min-height:30px;padding:3px 6px;font-size:11px}#hnDialog #hnAll{background:#e5f3e9;border-color:#72a182;font-weight:850}#hnCount{font-size:10px;margin-left:auto}#hnDialog .hnNote{display:flex;gap:3px;font-size:12px;margin-top:6px}#hnDialog .hnNote textarea{min-height:54px;max-height:110px;padding:6px;font-size:14px}#hnDialog .hnTileMemo{position:absolute;bottom:0;left:2px;font-size:11px;color:#263c30}#hnDialog.hnMoveMode .hnTile{touch-action:none;cursor:grab}#hnDialog .hnDragSource{opacity:.45}#hnDialog .hnDropTarget{outline:3px dashed #202f27!important;outline-offset:0}#hnDialog.hnDragging{user-select:none}#hnDialog .hnSavedBoards{display:grid;gap:6px;margin-bottom:10px}#hnDialog .hnSavedBoards button{text-align:left;font-size:13px}#hnRecordsHost{z-index:7!important}#hnDialog .hnEmpty button{margin-top:10px;background:#e5f3e9;font-size:14px}

#hnDialog.hnHasRecall .hnTile[data-match="true"]{outline:2px solid #152e21;outline-offset:0;box-shadow:inset 0 0 0 1px #152e21}#hnDialog.hnHasRecall .hnTile[data-match="false"]{opacity:.65}#hnDialog.hnHasRecall .hnTile[data-match="true"] .hnTileNumber{font-weight:950}
#hnDialog .hnSummaryStats{min-height:40px;flex:none;background:#e7f1eb;border-radius:9px;padding:5px 8px;display:flex;flex-direction:column;justify-content:center;gap:3px;font-size:12px}#hnDialog .hnSummaryStats small{font-size:10px;line-height:1.3}#hnDialog .hnDeliveryForm{border:1px solid #d5e2d9;border-radius:10px;padding:8px;margin-bottom:7px}#hnDialog .hnDeliveryForm label{font-size:12px;gap:3px}#hnDialog .hnDeliveryForm input{min-height:34px;font-size:15px;padding:5px 7px}#hnDialog .hnDeliveryForm textarea{min-height:52px;font-size:14px;padding:5px 7px}#hnDialog .hnDeliveryForm summary,#hnDialog .hnSummaryOptions summary{font-size:12px;cursor:pointer;padding:4px 0}#hnDialog .hnDeliverySuggestions{display:flex;gap:5px;overflow:auto;padding:5px 1px;margin:2px 0}#hnDialog .hnDeliverySuggestions button{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;font-size:12px;padding:5px 7px;min-height:38px;max-width:180px;overflow-wrap:anywhere}#hnDialog .hnDeliverySuggestions small{font-size:9px}#hnDialog .hnCopyMemo{font-size:11px;min-height:28px;margin-top:5px;padding:3px 7px}#hnDialog .hnDeliveryLabel{position:absolute;bottom:1px;left:1px;right:1px;font-size:10px;line-height:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#344a3d}#hnDialog .hnTile[data-delivery="true"] .hnTileNumber{display:inline-block;transform:translateY(-3px)}#hnDialog .hnTile[data-delivery="true"] .hnTileStatus{bottom:auto;top:0;left:1px;right:auto;font-size:8px}#hnDialog .hnDeliveryFinish{display:grid;grid-template-columns:2fr 1fr;gap:6px}#hnDialog .hnDeliveryFinish button{min-height:36px;font-size:13px}#hnDialog .hnImportLabel{font-size:12px}#hnDialog .hnImportLabel input{font-size:11px}

`;
document.head.append(style);
const dlg = document.createElement('dialog'); dlg.id = 'hnDialog'; dlg.setAttribute('aria-labelledby','hnTitle');
dlg.innerHTML = `<header><div class="hnHeadRow"><h2 id="hnTitle">오늘 매입수첩</h2><button type="button" data-action="records" class="hnRecordsButton" aria-label="저장한 수첩 다시 보기">기록</button><input id="hnDate" aria-label="경매일" type="date" value="${date}"><button type="button" data-action="close" aria-label="매입수첩 닫기">×</button></div><nav class="hnTabs" aria-label="매입수첩 메뉴"><button data-tab="candidates">번호판</button><button data-tab="auction">경매 중</button><button data-tab="summary">매입 정리</button></nav><div id="hnStatus" role="status" aria-live="polite"></div></header><div id="hnContent"></div><section id="hnRecordsHost" class="hnEditor" role="group" aria-label="저장한 수첩" hidden></section><section id="hnEditorHost" class="hnEditor" role="group" aria-label="번호 표시 설정" hidden></section>`;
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
function deliveryName(item,data=day()) {return typeof item.deliveryName==='string'?item.deliveryName.trim():(data.orders.find(o=>o.id===item.orderId)?.name||'');}
function boardItems() {return tab==='summary'?day().items.filter(i=>i.status==='bought'):day().items;}
function summaryStats() {
  const items=boardItems();
  return `<strong>낙찰 ${items.length}두 · 납품처 미지정 ${items.filter(i=>!deliveryName(i)).length}두</strong><small>번호를 눌러 납품처·메모만 입력하세요. 자동 저장됩니다.</small>`;
}
function deliveryCandidates(item) {
  const pool=new Map(),normalize=name=>name.trim().replace(/\s+/g,' ').toLocaleLowerCase('ko-KR');
  function add(name,source,priority){if(typeof name!=='string')return;name=name.trim().slice(0,120);if(!name||!/[가-힣A-Za-z]/.test(name))return;const key=normalize(name),old=pool.get(key);if(!old||priority>old.priority)pool.set(key,{name,source,priority});}
  for(const o of day().orders)add(o.name,'기존 거래처',2);
  for(const data of Object.values(db.days)){
    for(const o of data.orders)add(o.name,'기존 거래처',1);
    for(const row of data.items)if(row.status==='bought')add(deliveryName(row,data),'이전 납품 기록',2);
  }
  const memo=String(item.memo||'');
  for(const entry of [...pool.values()])if(memo&&normalize(memo).includes(normalize(entry.name)))add(entry.name,'메모에서 확인',4);
  for(const match of memo.matchAll(/(?:납품처|거래처|상호)\s*[:：=]\s*([^\n,;|/·]{1,120})/g))add(match[1],'메모에서 추출',3);
  return [...pool.values()].sort((a,b)=>b.priority-a.priority).slice(0,8);
}
function deliverySection(item,open=false) {
  const candidates=deliveryCandidates(item),body=`<label>납품처<input id="hnDeliveryName" type="text" maxlength="120" autocomplete="off" value="${esc(deliveryName(item))}" placeholder="직접 입력하거나 아래 후보 선택"></label><div class="hnDeliverySuggestions" role="group" aria-label="납품처 추천 후보">${candidates.map(c=>`<button type="button" data-action="deliveryCandidate" data-name="${esc(c.name)}"><strong>${esc(c.name)}</strong><small>${c.source}</small></button>`).join('')}</div><label>납품 메모<textarea id="hnDeliveryMemo" rows="2" maxlength="1200" placeholder="납품 시간·요청 조건·특징 등">${esc(item.deliveryMemo||'')}</textarea></label>${item.memo?'<button type="button" class="hnCopyMemo" data-action="copyDeliveryMemo">현장 메모 가져오기</button>':''}`;
  return open?`<div class="hnDeliveryForm">${body}</div>`:`<details class="hnDeliveryForm"><summary>납품처 · ${esc(deliveryName(item)||'미지정')}</summary>${body}</details>`;
}
function updateDeliveryName(item,name,data) {const matches=data.orders.filter(o=>o.name.trim()===name.trim());item.deliveryName=name;item.orderId=matches.length===1?matches[0].id:'';}
function refreshDeliveryTile(id) {
  const node=dlg.querySelector(`[data-item="${id}"]`),item=day().items.find(i=>i.id===id);if(node&&item){const holder=document.createElement('div');holder.innerHTML=tile(item);node.replaceWith(holder.firstElementChild);}refreshBoardCounts();
}
function render() {
  const savedScroll=dlg.querySelector('#hnList')?.scrollTop||0;
  dlg.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  const boardMode=!selected;
  dlg.classList.toggle('hnBoardMode',boardMode);content.classList.toggle('hnBoardContent',boardMode);
  if (locked) message('기존 기록을 안전하게 읽지 못했거나 다른 화면에서 변경됐습니다. 백업 후 다시 열어 주세요.',true);
  if (selected) { editorId=null;renderEditor();renderDetail();renderRecords();return; }
  content.innerHTML=`${tab==='summary'?`<div id="hnSummaryStats" class="hnSummaryStats">${summaryStats()}</div>`:`<form id="hnAddForm" class="hnQuickAdd"><input name="number" aria-label="살 소 번호" placeholder="번호" required inputmode="numeric" enterkeyhint="enter" pattern="[0-9]{1,8}" maxlength="8" autocomplete="off"><button type="submit" class="hnPrimary" aria-label="번호 추가" title="번호 추가 · Enter">↵</button></form>`}
  <div class="hnBoardTools"><input id="hnSearch" aria-label="도체번호 검색" placeholder="${tab==='summary'?'번호·납품처':'찾기'}" inputmode="${tab==='summary'?'text':'numeric'}" value="${esc(query)}"><select id="hnSort" aria-label="후보 정렬"><option value="added" ${sort==='added'?'selected':''}>등록순</option><option value="number" ${sort==='number'?'selected':''}>번호순</option></select><button type="button" id="hnMove" data-action="moveMode" aria-pressed="${moveMode}" title="손가락으로 번호 순서 이동">이동</button><button type="button" id="hnAll" data-action="clearFilters">전체</button><span id="hnCount"></span><button type="button" data-action="undo" id="hnUndo" aria-label="방금 표시 취소" title="방금 표시 취소" hidden>↶</button></div>
  <div id="hnList"></div><div id="hnFilters"></div><div class="hnFoot"><small>${tab==='summary'?'납품처·메모 자동 저장':'번호순 ≠ 경매순서'}</small>${tab==='summary'?'':`<details id="hnMore"><summary>기타 기록</summary><div class="hnExtra">${orderPanel()}</div></details>`}</div>`;
  renderList();renderRecords();requestAnimationFrame(()=>{const list=dlg.querySelector('#hnList');if(list)list.scrollTop=savedScroll;});
}
function tile(i) {
  const color=colorKey(i),mark=i.mark||'small',tints={red:'#fff0f0',yellow:'#fff9d6',green:'#e7f7ef',gray:'#fff'};
  const statusGlyph={candidate:'',bought:'낙',other:'↗',skip:'↷'}[i.status];
  const label=`도체 ${i.number} · ${COLORS[color][0]} · ${MARKS[mark][0]} · ${statuses[i.status]}${i.memo?' · 메모 있음':''}${tab==='summary'?' · 납품처 '+(deliveryName(i)||'미지정'):''}`;
  return `<button type="button" class="hnTile" data-action="choose" data-item="${i.id}" data-id="${i.id}" data-status="${i.status}" data-match="${matchesRecall(i)}" data-delivery="${tab==='summary'}" style="--hn-color:${COLORS[color][1]};--hn-bg:${tints[color]};--hn-font:${Math.max(9,17-Math.max(0,i.number.length-3)*1.6)}px" aria-label="${esc(label)}" aria-pressed="${editorId===i.id}"><span class="hnTileNumber">${esc(i.number)}</span>${mark!=='none'?`<span class="hnTileMark" data-mark="${mark}" aria-hidden="true">${MARKS[mark][1]}</span>`:''}${i.memo&&tab!=='summary'?'<span class="hnTileMemo" aria-hidden="true">✎</span>':''}${tab==='summary'?`<span class="hnDeliveryLabel" title="${esc(deliveryName(i))}">${esc(deliveryName(i)||'미지정')}</span>`:''}<span class="hnTileStatus" aria-hidden="true">${statusGlyph}</span></button>`;
}
function matchesRecall(i) {const haystack=tab==='summary'?[i.number,deliveryName(i),i.deliveryMemo||'',i.memo||''].join(' ').toLocaleLowerCase('ko-KR'):i.number;return haystack.includes(query.toLocaleLowerCase('ko-KR'))&&(!colorFilter||colorKey(i)===colorFilter)&&(!markFilter||(i.mark||'small')===markFilter);}
function filteredItems() {
  const items=[...boardItems()];
  if(sort==='number')items.sort((a,b)=>Number(a.number)-Number(b.number));return items;
}
function renderList() {
  const list=dlg.querySelector('#hnList');if(!list)return;const scroll=list.scrollTop;
  const items=filteredItems(),matchCount=items.filter(matchesRecall).length,hasRecall=!!(colorFilter||markFilter||query);dlg.classList.toggle('hnHasRecall',hasRecall);
  list.innerHTML=items.length?`<div id="hnNumberBoard" role="group" aria-label="도체번호 보드판">${items.map(tile).join('')}</div>`:`<div class="hnEmpty">${tab==='summary'?'낙찰한 번호가 없습니다. 번호판이나 경매 중에서 낙찰을 표시하세요.':day().items.length?`저장된 ${day().items.length}개 번호가 조건에 가려져 있습니다.<br><button type="button" data-action="clearFilters">전체 번호 보기</button>`:'이 날짜의 번호판이 비어 있습니다.<br>번호를 추가하거나 <button type="button" data-action="records">저장한 수첩 보기</button>'}</div>`;
  refreshBoardCounts();dlg.classList.toggle('hnMoveMode',moveMode);
  dlg.querySelector('#hnUndo').hidden=!(undoAction&&undoAction.date===date);
  renderFilters();renderEditor();requestAnimationFrame(()=>{fitBoard();list.scrollTop=scroll;});
}
function refreshBoardCounts() {
  const items=boardItems(),hasRecall=!!(colorFilter||markFilter||query),count=items.filter(matchesRecall).length,bought=day().items.filter(i=>i.status==='bought').length;
  const label=dlg.querySelector('#hnCount');if(label)label.textContent=`${hasRecall?'강조 '+count:items.length}/${items.length} · 낙찰 ${bought}`;
  const all=dlg.querySelector('#hnAll');if(all)all.textContent=`${tab==='summary'?'낙찰':'전체'} ${items.length}`;
  const stats=dlg.querySelector('#hnSummaryStats');if(stats)stats.innerHTML=summaryStats();
}
function renderFilters() {
  dlg.querySelector('#hnFilters').innerHTML=`<div class="hnFilterLine" role="group" aria-label="색상별 번호 강조"><button type="button" data-action="clearFilters" aria-label="전체 번호 보기" aria-pressed="${!colorFilter&&!markFilter}" title="전체 번호 보기">⊞</button>${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="filterColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 번호 강조" aria-pressed="${colorFilter===key}" title="${COLORS[key][0]} 번호"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span></button>`).join('')}</div>
  <div class="hnFilterLine" role="group" aria-label="부호별 번호 강조">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="filterMark" data-mark="${key}" aria-label="${label} 번호 강조" aria-pressed="${markFilter===key}" title="${label} 번호"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span></button>`).join('')}</div>`;
}
function renderEditor() {
  const i=day().items.find(i=>i.id===editorId),host=dlg.querySelector('#hnEditorHost');
  if(!i||selected||(tab==='summary'&&i.status!=='bought')){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  if(tab==='summary'){
    host.innerHTML=`<div class="hnEditTop"><strong>${esc(i.number)}</strong><span class="hnMuted">납품처 · 메모</span><button type="button" data-action="editClose" aria-label="선택 완료" title="완료">✓</button></div>${deliverySection(i,true)}<div class="hnDeliveryFinish"><button type="button" class="hnPrimary" data-action="editClose">완료</button><button type="button" data-action="boardStatus" data-status="candidate">낙찰 취소</button></div>`;return;
  }
  host.innerHTML=`<div class="hnEditTop"><strong>${esc(i.number)}</strong><span class="hnMuted">${statuses[i.status]}</span><button type="button" data-action="editClose" aria-label="선택 완료" title="선택 완료">✓</button></div>
  <div class="hnEditColors" role="group" aria-label="번호 색상 선택">${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="setColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 선택" aria-pressed="${colorKey(i)===key}"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span></button>`).join('')}</div>
  <div class="hnEditMarks" role="group" aria-label="번호 부호 선택">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="setMark" data-mark="${key}" aria-label="${label} 선택" aria-pressed="${(i.mark||'small')===key}"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span></button>`).join('')}</div>
  <label class="hnNote">메모<textarea id="hnQuickMemo" rows="2" maxlength="1200" placeholder="짧게 메모 · 자동 저장">${esc(i.memo)}</textarea></label>${i.status==='bought'?deliverySection(i):''}<div class="hnEditActions"><button type="button" data-action="boardStatus" data-status="bought">낙찰</button><button type="button" data-action="boardStatus" data-status="skip">넘김</button><button type="button" data-action="boardStatus" data-status="candidate" aria-label="후보로 되돌리기">↶</button><button type="button" data-action="detail" data-id="${i.id}" aria-label="상세 기록">⋯</button></div>`;
}
function renderRecords() {
  const host=dlg.querySelector('#hnRecordsHost');host.hidden=!recordsOpen;if(!recordsOpen){host.replaceChildren();return;}
  const dates=Object.keys(db.days).sort().reverse();let protectedAvailable=false;
  try{protectedAvailable=!!localStorage.getItem(PROTECTED);}catch{}
  host.innerHTML=`<div class="hnEditTop"><strong>저장한 수첩</strong><button type="button" data-action="recordsClose" aria-label="기록 목록 닫기">×</button></div><div class="hnSavedBoards">${dates.map(k=>{const d=db.days[k];return `<button type="button" data-action="date" data-date="${k}"><strong>${k}</strong> · 번호 ${d.items.length} · 낙찰 ${d.items.filter(i=>i.status==='bought').length}${d.trash?.length?' · 보관 '+d.trash.length:''}</button>`;}).join('')||'<p>저장한 수첩이 없습니다.</p>'}</div><details><summary>지운 번호 보관함 · ${(day().trash||[]).length}개</summary>${(day().trash||[]).map(i=>`<button type="button" data-action="restoreItem" data-id="${i.id}">${esc(i.number)} 복구</button>`).join('')}</details><div class="hnTools"><button data-action="export">전체 백업</button><label class="hnImportLabel">백업 복원<input id="hnImport" type="file" accept="application/json,.json"></label>${protectedAvailable?'<button data-action="restoreProtected">이전 보호본 복구</button>':''}</div><p class="hnMuted">기록은 이 기기·브라우저에 저장됩니다. 기기 변경·브라우저 데이터 삭제 전 전체 백업을 보관하세요.</p>`;
}
function fitBoard() {
  const board=dlg.querySelector('#hnNumberBoard'),list=dlg.querySelector('#hnList');if(!board||!list)return;
  const n=board.children.length,width=list.clientWidth-4,height=list.clientHeight-4;if(!n||width<1||height<1)return;
  const longest=Math.max(...filteredItems().map(i=>i.number.length)),minWidth=tab==='summary'?54:(longest>5?48:36),maxCols=Math.max(1,Math.floor((width+4)/(minWidth+4)));
  const cols=tab==='summary'?maxCols:Math.min(maxCols,Math.max(1,n)),rows=Math.ceil(n/cols),rowHeight=Math.max(32,Math.min(46,Math.floor((height-4*(rows-1))/rows)));
  board.style.setProperty('--hn-cols',cols);board.style.setProperty('--hn-cell-height',rowHeight+'px');
}
function renderDetail() {
  const i=day().items.find(i=>i.id===selected); if(!i){selected=null;render();return;}
  const evals=['','우수','보통','아쉬움'];
  content.innerHTML=`<button data-action="back">‹ 목록으로</button><div class="hnCard" style="margin-top:10px"><div class="hnRow hnBetween"><strong class="hnNumber">${esc(i.number)}</strong><span class="hnBadge">${statuses[i.status]}</span></div><p class="hnMuted">추가 기록 · 필요할 때만 입력하세요. 변경 시 자동 저장됩니다.</p><form id="hnDetailForm" class="hnGrid">
  <h3 class="hnWide">경매 전 · 직접 본 현장 평가</h3>${select('quality','등급 대비 육질',evals,i.quality)}${select('yieldEval','등급 대비 육량',evals,i.yieldEval)}${select('seenSex','현장 성별',['','암','수','거세'],i.seenSex)}${select('seenGrade','현장 확인 육질등급',['','1++','1+','1','2','3','등외'],i.seenGrade)}${select('seenYield','현장 확인 육량등급',['','A','B','C'],i.seenYield)}${field('area','등심단면적 (cm²)','number',i.area,'min="1" step="1"')}${field('cap','내 매입 상한가 (원/kg)','number',i.cap,'min="1" step="1"')}${orders(i.orderId)}<label class="hnWide">상품성·육색·결함·주문 적합성 메모<textarea name="memo" maxlength="1200">${esc(i.memo)}</textarea></label>
  <h3 class="hnWide">경매 중 · 전광판 확인 정보</h3>${select('sex','성별',['','암','수','거세'],i.sex)}${select('grade','육질등급',['','1++','1+','1','2','3','등외'],i.grade)}${select('detail','1++ 세부번호',[['','미입력'],'7','8','9'],i.detail)}${select('yieldGrade','육량등급',['','A','B','C'],i.yieldGrade)}${field('weight','도체중 (kg)','number',i.weight,'min="0.1" step="0.1"')}${field('defect','공식 결함 내역','text',i.defect,'maxlength="200"')}${field('price','경락단가 (원/kg)','number',i.price,'min="1" step="1"')}${field('winner','낙찰 중도매인','text',i.winner,'maxlength="60"')}
  </form><p class="hnMuted">세부번호 안의 상품성 차이는 현장 메모에 남기세요. 미입력은 결함 없음이나 등급 확정을 뜻하지 않습니다.</p>${stateForm(i)}<button data-action="delete" data-id="${i.id}" style="margin-top:16px">번호 보관함으로 이동</button></div>`;
  const form=dlg.querySelector('#hnDetailForm');
  form.elements.detail.disabled=i.grade!=='1++';
}
dlg.addEventListener('submit',e=>{
  e.preventDefault(); const f=e.target, data=Object.fromEntries(new FormData(f));
  if(f.id==='hnAddForm') {
    const number=data.number.trim();
    if(day().items.some(i=>Number(i.number)===Number(number))){const existing=day().items.find(i=>Number(i.number)===Number(number));clearView();dlg.querySelector('#hnSearch').value='';renderList();message('이미 등록한 번호입니다. 전체 번호를 다시 표시했습니다.',true);requestAnimationFrame(()=>dlg.querySelector(`[data-item="${existing.id}"]`)?.scrollIntoView({block:'nearest'}));return;}
    if(commit(d=>d.items.push({id:uid(),number,orderId:'',mark:'none',markColor:'gray',status:'candidate',quality:'',yieldEval:'',seenSex:'',seenGrade:'',seenYield:'',area:'',cap:'',memo:'',sex:'',grade:'',detail:'',yieldGrade:'',weight:'',defect:'',price:'',winner:''}))) { query='';colorFilter='';markFilter='';editorId=null;f.elements.number.value='';dlg.querySelector('#hnSearch').value='';renderList();f.elements.number.focus({preventScroll:true}); }
  } else if(f.id==='hnOrderForm') {
    if(!data.name.trim()){message('거래처를 입력해 주세요.',true);return;}
    if(commit(d=>{const order={name:data.name.trim(),count:Number(data.count),conditions:data.conditions.trim()};if(f.dataset.edit){Object.assign(d.orders.find(o=>o.id===f.dataset.edit),order);}else d.orders.push({id:uid(),...order});})){render();dlg.querySelector('#hnOrders').open=true;}
  }
});
dlg.addEventListener('input',e=>{
  if(e.target.id==='hnSearch'){query=e.target.value.trim();renderList();return;}
  if(e.target.id==='hnDeliveryName'||e.target.id==='hnDeliveryMemo'){
    const value=e.target.value;if(!editorId)return;
    if(commit(d=>{const item=d.items.find(i=>i.id===editorId);if(e.target.id==='hnDeliveryName')updateDeliveryName(item,value,d);else item.deliveryMemo=value;}))refreshDeliveryTile(editorId);return;
  }
  if(e.target.id==='hnQuickMemo'){const value=e.target.value;if(editorId&&commit(d=>{d.items.find(i=>i.id===editorId).memo=value;})){const tile=dlg.querySelector(`[data-item="${editorId}"]`);if(tile){let marker=tile.querySelector('.hnTileMemo');if(value&&!marker){marker=document.createElement('span');marker.className='hnTileMemo';marker.textContent='✎';marker.setAttribute('aria-hidden','true');tile.append(marker);}else if(!value&&marker)marker.remove();}}return;}
  const f=e.target.closest('#hnDetailForm');if(!f)return;
  if(!e.target.checkValidity()){message('입력값을 확인해 주세요.',true);return;}
  const key=e.target.name,value=e.target.value;
  const ok=commit(d=>{const i=d.items.find(i=>i.id===selected);i[key]=value;if(key==='orderId')i.deliveryName=d.orders.find(o=>o.id===value)?.name||'';if(key==='grade'&&value!=='1++')i.detail='';});
  if(ok&&key==='grade') {const el=f.elements.detail;el.disabled=value!=='1++';if(el.disabled)el.value='';}
});
dlg.addEventListener('change',async e=>{
  if(e.target.id==='hnDate'){if(!e.target.value)return;date=e.target.value;clearView();undoAction=null;if(db.days[date])commit(()=>{});render();}
  if(e.target.id==='hnSort'){sort=e.target.value;moveMode=false;renderList();}
  if(e.target.id==='hnImport'){
    const file=e.target.files[0]; if(!file)return;
    try{
      if(file.size>10*1024*1024)throw Error('파일이 너무 큽니다.');
      const imported=JSON.parse(await file.text());validate(imported);
      if(!confirm('백업의 모든 날짜 기록으로 현재 수첩 전체를 교체할까요? 현재 기록은 먼저 백업해 주세요.'))return;
      if(commit((d,n)=>{n.days=imported.days;n.days[date]||={orders:[],items:[]};},true)){selected=null;editorId=null;recordsOpen=false;undoAction=null;colorFilter='';markFilter='';query='';render();message('백업 복원 완료');}
    }catch(err){message('복원 실패: '+err.message,true);}
  }
});
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tab){tab=b.dataset.tab;clearView();render();content.scrollTop=0;return;}
  const id=b.dataset.id,action=b.dataset.action;
  if(action==='close')dlg.close();
  if(action==='detail'){editorId=null;selected=id;render();dlg.scrollTop=0;}
  if(action==='back'){selected=null;render();}
  if(action==='choose'&&(moveMode||Date.now()<suppressClickUntil))return;
  if(action==='choose'){editorId=id;dlg.querySelector('#hnAddForm input')?.blur();renderList();}
  if(action==='editClose'){const previous=editorId;editorId=null;renderList();dlg.querySelector(`[data-item="${previous}"]`)?.focus({preventScroll:true});}
  if(action==='setColor'||action==='setMark'){
    if(editorId&&commit(d=>{const i=d.items.find(i=>i.id===editorId);if(action==='setColor')i.markColor=b.dataset.color;else i.mark=b.dataset.mark;}))renderList();
  }
  if(action==='deliveryCandidate'&&editorId){
    const name=b.dataset.name;if(!name||name.length>120)return;
    if(commit(d=>updateDeliveryName(d.items.find(i=>i.id===editorId),name,d)))renderList();
  }
  if(action==='copyDeliveryMemo'&&editorId){
    const item=day().items.find(i=>i.id===editorId),memo=String(item.memo||'');let value=String(item.deliveryMemo||'');
    if(memo&&!value.includes(memo))value=value?value+'\n'+memo:memo;
    if(value.length>1200){message('납품 메모 공간이 부족합니다. 기존 내용은 유지됩니다.',true);return;}
    if(commit(d=>{d.items.find(i=>i.id===editorId).deliveryMemo=value;}))renderList();
  }
  if(action==='filterColor'){colorFilter=colorFilter===b.dataset.color?'':b.dataset.color;editorId=null;renderList();}
  if(action==='filterMark'){markFilter=markFilter===b.dataset.mark?'':b.dataset.mark;editorId=null;renderList();}
  if(action==='clearFilters'){clearView();dlg.querySelector('#hnSearch').value='';renderList();message(tab==='summary'?'낙찰한 번호를 모두 표시합니다.':'전체 번호를 표시합니다.');}
  if(action==='boardStatus'&&editorId){
    const i=day().items.find(i=>i.id===editorId),previous=i.status,next=b.dataset.status;
    if(commit(d=>{const row=d.items.find(i=>i.id===editorId);row.status=next;if(next==='bought')row.wonAt=new Date().toISOString();else delete row.wonAt;})){
      undoAction={id:editorId,date,number:i.number,previous,next,previousWonAt:i.wonAt||''};editorId=null;renderList();if(next==='bought')message(i.number+' 낙찰 저장됨');
    }
  }
  if(action==='undo'&&undoAction&&undoAction.date===date){
    const undo=undoAction;
    if(commit(d=>{const i=d.items.find(i=>i.id===undo.id);if(i){i.status=undo.previous;if(undo.previousWonAt)i.wonAt=undo.previousWonAt;else delete i.wonAt;}})){undoAction=null;renderList();}
  }
  if(action==='status'||action==='reset'){
    if(commit(d=>{const row=d.items.find(i=>i.id===id);row.status=action==='reset'?'candidate':b.dataset.status;if(row.status==='bought')row.wonAt||=new Date().toISOString();else delete row.wonAt;})){
      render();
    }
  }
  if(action==='delete'&&confirm('이 번호를 보관함으로 옮길까요? 기록에서 다시 복구할 수 있습니다.')){if(commit(d=>{const index=d.items.findIndex(i=>i.id===id);if(index<0)return;const row=d.items.splice(index,1)[0];row.removedIndex=index;row.deletedAt=new Date().toISOString();(d.trash||=[]).push(row);},true)){selected=null;editorId=null;render();message('번호를 보관했습니다. 기록에서 복구할 수 있습니다.');}}
  if(action==='date'){date=b.dataset.date;dlg.querySelector('#hnDate').value=date;clearView();recordsOpen=false;undoAction=null;commit(()=>{});render();message(date+' 수첩을 열었습니다.');}
  if(action==='records'){recordsOpen=true;editorId=null;renderEditor();renderRecords();}
  if(action==='recordsClose'){recordsOpen=false;renderRecords();}
  if(action==='moveMode'){moveMode=!moveMode;sort='added';editorId=null;dlg.querySelector('#hnSort').value='added';renderList();message(moveMode?'번호를 손가락으로 끌어 이동하세요. 이동을 다시 누르면 종료합니다.':'이동 종료 · 순서 저장됨');}
  if(action==='restoreItem'){
    const row=(day().trash||[]).find(i=>i.id===id);if(!row)return;
    if(day().items.some(i=>Number(i.number)===Number(row.number))){message('같은 번호가 이미 있습니다. 보관한 기록은 유지됩니다.',true);return;}
    if(commit(d=>{const at=d.trash.findIndex(i=>i.id===id),item=d.trash.splice(at,1)[0],index=Math.min(item.removedIndex??d.items.length,d.items.length);delete item.deletedAt;delete item.removedIndex;d.items.splice(index,0,item);})){clearView();render();message('보관한 번호를 복구했습니다.');}
  }
  if(action==='restoreProtected'){
    try{const previous=JSON.parse(localStorage.getItem(PROTECTED));validate(previous);if(!confirm('이전 보호본으로 복구할까요? 현재 내용도 보호본으로 보관합니다.'))return;if(commit((d,n)=>{n.days=previous.days;n.days[date]||={orders:[],items:[]};},true)){clearView();recordsOpen=false;undoAction=null;render();message('이전 보호본을 복구했습니다.');}}catch{message('보호본을 확인할 수 없습니다.',true);}
  }
  if(action==='editOrder'){
    const o=day().orders.find(o=>o.id===id),f=dlg.querySelector('#hnOrderForm');f.dataset.edit=id;
    for(const k of ['name','count','conditions'])f.elements[k].value=o[k];f.querySelector('button').textContent='주문 수정 저장';f.elements.name.focus();
  }
  if(action==='export'){
    const blob=new Blob([locked&&disk?disk:JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='한플_매입수첩_'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
});
function finishDrag(cancel=false) {
  if(!drag)return;const state=drag;drag=null;dlg.classList.remove('hnDragging');dlg.querySelectorAll('.hnDragSource,.hnDropTarget').forEach(e=>e.classList.remove('hnDragSource','hnDropTarget'));
  try{state.source.releasePointerCapture(state.pointerId);}catch{}
  suppressClickUntil=Date.now()+400;
  if(cancel||!state.target||state.target===state.id)return;
  if(commit(d=>{const from=d.items.findIndex(i=>i.id===state.id),to=d.items.findIndex(i=>i.id===state.target);if(from<0||to<0)return;d.items.splice(to,0,d.items.splice(from,1)[0]);})){renderList();message('번호 순서 저장됨');}
}
dlg.addEventListener('pointerdown',e=>{
  const source=e.target.closest('.hnTile');if(!moveMode||!source||e.button!==0)return;
  drag={id:source.dataset.id,target:null,pointerId:e.pointerId,source};source.setPointerCapture(e.pointerId);source.classList.add('hnDragSource');dlg.classList.add('hnDragging');e.preventDefault();
});
dlg.addEventListener('pointermove',e=>{
  if(!drag||drag.pointerId!==e.pointerId)return;e.preventDefault();const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.hnTile');
  dlg.querySelectorAll('.hnDropTarget').forEach(el=>el.classList.remove('hnDropTarget'));if(target){drag.target=target.dataset.id;target.classList.add('hnDropTarget');}
  const list=dlg.querySelector('#hnList'),box=list.getBoundingClientRect();if(e.clientY<box.top+24)list.scrollTop-=12;else if(e.clientY>box.bottom-24)list.scrollTop+=12;
});
dlg.addEventListener('pointerup',e=>{if(drag&&drag.pointerId===e.pointerId)finishDrag();});
dlg.addEventListener('pointercancel',()=>finishDrag(true));
dlg.addEventListener('close',()=>{finishDrag(true);moveMode=false;recordsOpen=false;});
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){locked=true;message('다른 화면에서 기록이 변경됐습니다. 다시 열어 주세요.',true);}});
function mount() {
  const menu=document.getElementById('v5menu');if(!menu||document.getElementById('hnEntry'))return;
  const button=document.createElement('button');button.type='button';button.id='hnEntry';
  button.innerHTML='<strong>오늘 매입수첩 <span aria-hidden="true">›</span></strong><small>번호 적기 · 점·별·색 표시 · 빠른 매입·넘김</small>';
  button.onclick=()=>{date=resumeDate();dlg.querySelector('#hnDate').value=date;clearView();sort='added';tab='candidates';recordsOpen=false;render();message(locked?'기록 확인이 필요합니다. 전체 백업 후 다시 열어 주세요.':'이 기기에 개인 저장 · 날짜별 기록',locked);dlg.showModal();requestAnimationFrame(fitBoard);};
  menu.before(button);
}
new ResizeObserver(fitBoard).observe(content);
window.addEventListener('resize',fitBoard);
mount();
})();
