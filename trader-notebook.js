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
let undoAction = null, editorId = null, colorFilter = '', markFilter = '', moveMode=false, recordsOpen=false, legendOpen=false, deliveryGroup=null, drag=null, suppressClickUntil=0, landingUntil=0, dragRaf=0;
let resetOpen=false, resetTab='period', resetPeriod='day', resetStart='', resetEnd='', resetSelected=new Set(), resetColor='', resetMark='', resetMode='marks', resetConfirm=null, resetDone=null, resetUndo=null;
const colorKey = i => i.markColor === 'orange' ? 'yellow' : i.markColor === 'blue' ? 'gray' : (i.markColor || 'gray');
let db = {version:1, days:{}}, disk = null, locked = false, tab = 'candidates', date = today(), selected = null, query = '', sort = 'number';
try {
  disk = localStorage.getItem(KEY);
  if (disk) { const value = JSON.parse(disk); validate(value); db = value; date=resumeDate(); }
} catch { locked = true; }
function validate(value) {
  if (!value || value.version !== 1 || !value.days || typeof value.days !== 'object' || Array.isArray(value.days)) throw Error('형식');
  if(value.legend!=null){
    if(typeof value.legend!=='object'||Array.isArray(value.legend))throw Error('기호 뜻');
    for(const [kind,allowed] of [['colors',COLORS],['marks',MARKS]]){
      const map=value.legend[kind];if(map!=null&&(typeof map!=='object'||Array.isArray(map)))throw Error('기호 뜻');
      for(const [key,text] of Object.entries(map||{}))if(!Object.hasOwn(allowed,key)||typeof text!=='string'||text.length>160)throw Error('기호 뜻');
    }
  }
  const ids = new Set();
  for (const [day, data] of Object.entries(value.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !data || !Array.isArray(data.orders) || !Array.isArray(data.items)||(data.trash!=null&&!Array.isArray(data.trash))) throw Error('일자');
    if (data.manualOrder != null && (!Array.isArray(data.manualOrder) || data.manualOrder.some(v => typeof v !== 'string'))) throw Error('순서');
    /* V5.8.79: 자유 위치(빈 칸) 슬롯 — 아이디별 0 이상 정수 격자 칸 번호 */
    if (data.slots != null) {
      if (typeof data.slots !== 'object' || Array.isArray(data.slots)) throw Error('배치');
      for (const [slotId, slotIndex] of Object.entries(data.slots)) if (!slotId || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 5000) throw Error('배치');
    }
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
function daySlotMap(data=day()){const slots=data&&data.slots;if(!slots||typeof slots!=='object'||Array.isArray(slots))return null;const items=data.items||[];const out={};let any=false;for(const it of items)if(Number.isInteger(slots[it.id])&&slots[it.id]>=0){out[it.id]=slots[it.id];any=true;}return any?out:null;}
function dayManualOrder(data=day()){
  const items=data.items||[];if(!items.length)return null;
  const map=new Map(items.map(i=>[i.id,i])),seen=new Set(),out=[];
  const slots=daySlotMap(data);
  if(slots){const assigned=items.filter(i=>Number.isInteger(slots[i.id])).sort((a,b)=>slots[a.id]-slots[b.id]);for(const it of assigned){if(!seen.has(it.id)){seen.add(it.id);out.push(it);}}}
  if(!out.length){
    if(!Array.isArray(data.manualOrder)||!data.manualOrder.length)return null;
    for(const id of data.manualOrder){const it=map.get(id);if(it&&!seen.has(id)){seen.add(id);out.push(it);}}
  }
  for(const it of items)if(!seen.has(it.id))out.push(it);
  return out;
}
function daySort(d=date){const dd=db.days[d];return dd&&((Array.isArray(dd.manualOrder)&&dd.manualOrder.length)||daySlotMap(dd))?'manual':'number';}
/* V5.8.79: 번호판·경매 중 자유 위치 격자 — 저장된 slots가 없으면(기존 데이터) manualOrder 순서를 0,1,2… 빈틈없이 채워 이어받는다 */
function manualLayout(items,data=day()){
  const slots=daySlotMap(data),layout=[],used=new Set();
  if(slots){
    const assigned=items.filter(it=>Number.isInteger(slots[it.id])).sort((a,b)=>slots[a.id]-slots[b.id]||items.indexOf(a)-items.indexOf(b));
    for(const it of assigned){let slot=slots[it.id];while(used.has(slot))slot++;used.add(slot);layout.push({item:it,slot});}
  }
  if(!layout.length&&Array.isArray(data&&data.manualOrder)&&data.manualOrder.length){
    const map=new Map(items.map(i=>[i.id,i])),seen=new Set();let slot=0;
    for(const id of data.manualOrder){const it=map.get(id);if(it&&!seen.has(id)){seen.add(id);layout.push({item:it,slot:slot++});}}
    for(const it of items)if(!seen.has(it.id))layout.push({item:it,slot:slot++});
    return layout;
  }
  let next=layout.length?Math.max(...layout.map(e=>e.slot))+1:0;
  for(const it of items){if(layout.some(e=>e.item===it))continue;while(used.has(next))next++;used.add(next);layout.push({item:it,slot:next});}
  return layout.sort((a,b)=>a.slot-b.slot);
}
function boardLayout(items,data=day()){
  if(sort==='manual')return manualLayout(items,data);
  return items.map((item,slot)=>({item,slot}));
}
function resumeDate() {
  if(db.lastDate&&db.days[db.lastDate]&&(db.days[db.lastDate].items.length||(db.days[db.lastDate].trash||[]).length))return db.lastDate;
  return Object.keys(db.days).sort().reverse().find(k=>db.days[k].items.length||(db.days[k].trash||[]).length)||today();
}
function clearView() { deliveryGroup=null;legendOpen=false;query='';colorFilter='';markFilter='';editorId=null;selected=null;moveMode=false;resetOpen=false;resetConfirm=null;resetDone=null; }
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
body[data-hp-page="홈"] #hnEntry{display:block}#hnEntry strong{font-size:22px;display:block;white-space:nowrap;margin:0!important}#hnEntry strong span{display:inline!important;font-size:inherit!important;line-height:1!important;margin:0!important}#hnEntry small{display:block;margin:5px 0 0!important;font-size:13px!important;color:#52695d}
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
/* V5.8.79: 자유 위치 격자 — 빈 칸은 평소 완전히 투명(테두리 없음), 끌어 놓는 동안 목표 칸에 연세이지 민트 점선 표시 */
#hnDialog #hnNumberBoard>.hnSlot{min-width:0;min-height:0;border-radius:6px;pointer-events:none}
#hnDialog #hnNumberBoard>.hnSlot.hnDropSlot{border:2px dashed #86c3a8;background:#eaf6ef;box-sizing:border-box}
#hnDialog #hnNumberBoard>.hnTile.hnDropTile{outline:2px dashed #86c3a8;outline-offset:-2px}
#hnFilters{flex:none;border-top:1px solid #d7e2db;padding-top:4px;display:flex;flex-direction:column;gap:4px}#hnDialog .hnFilterLine{display:flex;gap:4px;align-items:center;justify-content:center}#hnDialog .hnFilterLine button{flex:1;max-width:48px;height:32px;min-height:32px;padding:0;font-size:21px;border-radius:7px}#hnDialog .hnSwatch span{color:var(--hn-color);font-size:27px;line-height:1;text-shadow:0 0 1px #777}#hnDialog .hnSwatch[aria-pressed="true"]{background:#eef1ef;color:inherit;outline:2px solid #263e30;outline-offset:-2px}#hnDialog .hnSymbol[data-mark="small"]{font-size:9px}#hnDialog .hnSymbol[data-mark="large"]{font-size:22px}#hnDialog .hnSymbol[data-mark="star"]{font-size:23px}
#hnDialog .hnFoot{display:flex;align-items:center;justify-content:space-between;flex:none;font-size:10px;min-height:20px}#hnDialog .hnFoot small{font-size:10px}#hnDialog #hnMore>summary{cursor:pointer;font-size:11px}#hnDialog .hnExtra{position:absolute;left:8px;right:8px;bottom:32px;max-height:55dvh;overflow:auto;background:#fff;z-index:3;border:1px solid #c7d8ce;border-radius:12px;padding:10px}
#hnDialog .hnEditor{position:absolute;bottom:max(7px,env(safe-area-inset-bottom));left:7px;right:7px;background:#fff;border:1px solid #a5bfae;border-radius:16px;padding:10px;z-index:5;box-shadow:0 -6px 32px #143b263b;max-height:70dvh;overflow:auto}#hnDialog .hnEditTop{display:flex;align-items:center;gap:10px;margin-bottom:6px}#hnDialog .hnEditTop strong{font-size:25px}#hnDialog .hnEditTop button{margin-left:auto;width:38px;min-height:36px;padding:0;font-size:22px}
/* V5.8.83: 편집 시트 우상단 저장/닫기 ✓ → '선택완료' 텍스트 버튼(약간 진한 세이지-진녹 톤). 기호 줄 ✓·번호판 저장 ✓ 표시는 그대로 */#hnDialog .hnEditTop button.hnEditDone{margin-left:auto;width:auto;min-width:0;flex:none;height:38px;min-height:38px;padding:0 13px;font-size:14px;font-weight:700;line-height:1;letter-spacing:-.02em;white-space:nowrap;border-radius:11px;background:#D2E9DC;border-color:#8DBFA4;color:#0B5D47}#hnDialog .hnEditTop button.hnEditDone:active{background:#C4E0D0;border-color:#7DB298}#hnDialog .hnEditColors,#hnDialog .hnEditMarks{display:flex;gap:5px;margin:6px 0}#hnDialog .hnEditColors button{flex:1;height:42px;min-height:42px;padding:0}#hnDialog .hnEditMarks button{flex:1;min-width:0;height:40px;min-height:40px;padding:0;font-size:23px}#hnDialog .hnEditActions{display:grid;grid-template-columns:2fr 2fr 1fr 1fr;gap:5px;margin-top:8px}#hnDialog .hnEditActions button{min-height:38px;padding:3px;font-size:14px}

#hnDialog .hnHeadRow .hnRecordsButton{font-size:11px;width:38px;min-height:32px;font-weight:800}#hnDialog .hnHeadRow #hnDate{width:116px}#hnDialog .hnHeadRow h2{font-size:16px}#hnDialog .hnBoardTools{flex-wrap:wrap;gap:4px}#hnDialog .hnBoardTools input{width:53px}#hnDialog .hnBoardTools select{width:80px}#hnDialog .hnBoardTools button{min-height:30px;padding:3px 6px;font-size:11px}#hnDialog #hnAll{background:#e5f3e9;border-color:#72a182;font-weight:850}#hnCount{font-size:10px;margin-left:auto}#hnDialog .hnNote{display:flex;gap:3px;font-size:12px;margin-top:6px}#hnDialog .hnNote textarea{min-height:54px;max-height:110px;padding:6px;font-size:14px}#hnDialog .hnTileMemo{position:absolute;bottom:0;left:2px;font-size:11px;color:#263c30}#hnDialog.hnMoveMode .hnTile{touch-action:none;cursor:grab}#hnDialog.hnDragging{user-select:none;-webkit-user-select:none}#hnDialog .hnTile.hnDragSource{background:#eff8f2!important;border:2px dashed #93c6ab!important;box-shadow:inset 0 0 0 3px #f7fbf8!important}#hnDialog .hnTile.hnDragSource>*{visibility:hidden}#hnDialog .hnSavedBoards{display:grid;gap:6px;margin-bottom:10px}#hnDialog .hnSavedBoards button{text-align:left;font-size:13px}#hnRecordsHost{z-index:7!important}#hnDialog .hnEmpty button{margin-top:10px;background:#e5f3e9;font-size:14px}

#hnDialog.hnHasRecall .hnTile[data-match="true"]{outline:2px solid #152e21;outline-offset:0;box-shadow:inset 0 0 0 1px #152e21}#hnDialog.hnHasRecall .hnTile[data-match="false"]{opacity:.65}#hnDialog.hnHasRecall .hnTile[data-match="true"] .hnTileNumber{font-weight:950}
#hnDialog .hnSummaryStats{min-height:40px;flex:none;background:#e7f1eb;border-radius:9px;padding:5px 8px;display:flex;flex-direction:column;justify-content:center;gap:3px;font-size:12px}#hnDialog .hnSummaryStats small{font-size:10px;line-height:1.3}#hnDialog .hnDeliveryForm{border:1px solid #d5e2d9;border-radius:10px;padding:8px;margin-bottom:7px}#hnDialog .hnDeliveryForm label{font-size:12px;gap:3px}#hnDialog .hnDeliveryForm input{min-height:34px;font-size:15px;padding:5px 7px}#hnDialog .hnDeliveryForm textarea{min-height:52px;font-size:14px;padding:5px 7px}#hnDialog .hnDeliveryForm summary,#hnDialog .hnSummaryOptions summary{font-size:12px;cursor:pointer;padding:4px 0}#hnDialog .hnDeliverySuggestions{display:flex;gap:5px;overflow:auto;padding:5px 1px;margin:2px 0}#hnDialog .hnDeliverySuggestions button{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;font-size:12px;padding:5px 7px;min-height:38px;max-width:180px;overflow-wrap:anywhere}#hnDialog .hnDeliverySuggestions small{font-size:9px}#hnDialog .hnCopyMemo{font-size:11px;min-height:28px;margin-top:5px;padding:3px 7px}#hnDialog .hnDeliveryLabel{position:absolute;bottom:1px;left:1px;right:1px;font-size:10px;line-height:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#344a3d}#hnDialog .hnTile[data-delivery="true"] .hnTileNumber{display:inline-block;transform:translateY(-3px)}#hnDialog .hnTile[data-delivery="true"] .hnTileStatus{bottom:auto;top:0;left:1px;right:auto;font-size:8px}#hnDialog .hnDeliveryFinish{display:grid;grid-template-columns:2fr 1fr;gap:6px}#hnDialog .hnDeliveryFinish button{min-height:36px;font-size:13px}#hnDialog .hnImportLabel{font-size:12px}#hnDialog .hnImportLabel input{font-size:11px}

#hnDeliveryGroups{display:flex;gap:5px;overflow:auto;flex:none;padding:1px 1px 4px}#hnDialog .hnGroupTabs button{flex:none;min-height:30px;padding:4px 9px;font-size:12px;white-space:nowrap}#hnDialog #hnNumberBoard.hnGroupedBoard{display:block}#hnDialog .hnDeliveryGroup{margin-bottom:8px}#hnDialog .hnDeliveryGroup h3{font-size:13px;line-height:28px;height:28px;margin:0;color:#27533d;border-bottom:1px solid #d6e3da}#hnDialog .hnDeliveryGroup h3 small{font-size:11px;color:#65796c}#hnDialog .hnDeliveryGrid{display:grid;grid-template-columns:repeat(var(--hn-cols,6),minmax(0,1fr));grid-auto-rows:var(--hn-cell-height,40px);gap:4px;margin-top:4px}#hnDialog .hnTile{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}#hnDialog .hnTile.hnDragGhost{position:fixed!important;left:0!important;top:0!important;margin:0!important;z-index:2147483000!important;pointer-events:none!important;opacity:.94!important;will-change:transform;transform-origin:center center;box-shadow:0 12px 24px #143b2640,0 2px 6px #143b2626!important;border-radius:7px;transition:none!important}#hnDialog .hnLegendOpen{font-size:12px;min-height:28px;padding:3px 7px;margin-left:auto;line-height:1.2;white-space:nowrap}#hnLegendHost{z-index:8!important}#hnDialog .hnLegendRow{display:flex;flex-direction:row;align-items:center;gap:8px;margin:5px 0}#hnDialog .hnLegendRow>span{width:30px;flex:none;text-align:center;font-size:24px}#hnDialog .hnLegendRow input{flex:1;min-height:34px;padding:5px;font-size:13px}#hnDialog .hnLegendHint{display:block;font-size:8px;line-height:10px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:inherit;padding:0 2px}#hnDialog .hnFilterLine button:has(.hnLegendHint){height:43px;min-height:43px}#hnDialog .hnEditColors button:has(.hnLegendHint),#hnDialog .hnEditMarks button:has(.hnLegendHint){height:50px;min-height:50px}

/* Compact recipient rows; keep the auction board's tile scale. */
#hnDialog #hnNumberBoard.hnGroupedBoard{display:block}
#hnDialog #hnNumberBoard .hnDeliveryGroup{display:grid;grid-template-columns:92px minmax(0,1fr);gap:6px;align-items:start;width:100%;min-width:0;min-height:0;max-width:none;margin:0;padding:6px 0;border:0;border-bottom:1px solid #d6e3da;border-radius:0;background:transparent;box-shadow:none}
#hnDialog #hnNumberBoard .hnDeliveryGroup h3{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:2px;min-width:0;min-height:var(--hn-cell-height,40px);height:auto;margin:0;padding:2px 4px;border:0;font-size:13px;line-height:1.25;overflow-wrap:anywhere}
#hnDialog #hnNumberBoard .hnDeliveryGroup h3 small{font-size:10px;line-height:1.2}
#hnDialog #hnNumberBoard .hnDeliveryGrid{display:grid;min-width:0;margin:0;padding:0;grid-template-columns:repeat(var(--hn-cols,6),minmax(0,1fr));grid-auto-rows:var(--hn-cell-height,40px);gap:4px;align-content:start}
#hnDialog .hnGroupedBoard .hnDeliveryLabel{display:none}
#hnDialog .hnGroupedBoard .hnTile[data-delivery="true"] .hnTileNumber{transform:none}
@media(max-width:380px){#hnDialog #hnNumberBoard .hnDeliveryGroup{grid-template-columns:78px minmax(0,1fr)}}

#hnDialog .hnTabs{grid-template-columns:repeat(3,minmax(0,1fr)) 100px!important;align-items:start}#hnDialog .hnResetWrap{display:flex;flex-direction:column;align-items:stretch;gap:2px;min-width:0}#hnDialog .hnResetWrap button.hnResetButton{min-height:32px;height:32px;padding:0 2px;font-size:13px;border-radius:10px}#hnDialog .hnResetWrap small{font-size:10px;line-height:1.1;color:#8B95A1;font-weight:600;letter-spacing:-.04em;white-space:nowrap;text-align:center;overflow:hidden}
#hnResetHost{z-index:9!important}
#hnDialog #hnResetHost .hnResetTabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin:4px 0 8px}
#hnDialog #hnResetHost .hnResetTabs button{min-height:36px;font-size:13px;padding:4px}
#hnDialog #hnResetHost h4{font-size:12px;margin:8px 0 4px;color:#536b5e;font-weight:750}
#hnDialog .hnResetHint{font-size:11px;color:#536b5e;line-height:1.4;margin:4px 0}
#hnDialog .hnResetWarn{font-size:11.5px;color:#9d3824;background:#fff3ed;padding:6px 8px;border-radius:8px;margin:6px 0;line-height:1.35}
#hnDialog .hnResetChips{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0}
#hnDialog .hnResetChips button{min-height:36px;padding:4px 9px;font-size:12.5px;border-radius:9px;display:inline-flex;align-items:center;gap:4px}
#hnDialog .hnResetChips button[aria-pressed="true"]{background:#14543d;color:#fff;border-color:#14543d}
#hnDialog .hnResetChips button small{font-size:10px;font-weight:600;color:inherit;opacity:.85}
#hnDialog .hnResetChips button .hnCnt{font-size:10.5px;font-weight:800;background:#edf3ee;color:#14543d;border-radius:7px;padding:1px 5px}
#hnDialog .hnResetChips button[aria-pressed="true"] .hnCnt{background:#ffffff38;color:#fff}
#hnDialog .hnResetPreview{font-size:13px;font-weight:750;background:#eef5f1;border-radius:9px;padding:7px 9px;margin:6px 0;line-height:1.35}
#hnDialog .hnResetDates{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:4px 0}
#hnDialog .hnResetDates label{font-size:11px;gap:2px}
#hnDialog .hnResetDates input{min-height:34px;font-size:12px;padding:4px}
#hnDialog .hnResetActions{display:grid;grid-template-columns:1fr;gap:6px;margin-top:8px}
#hnDialog button.hnDanger{background:#b3261e;border-color:#b3261e;color:#fff}
#hnDialog button.hnDanger:disabled{opacity:.42}
#hnDialog .hnResetItemList{display:flex;flex-wrap:wrap;gap:5px;max-height:170px;overflow:auto;padding:5px;border:1px solid #dbe6df;border-radius:10px;margin:4px 0}
#hnDialog .hnResetItemList button{min-height:38px;min-width:48px;padding:3px 8px;font-size:15px;font-weight:800;display:inline-flex;align-items:center;gap:4px;justify-content:center}
#hnDialog .hnResetItemList button[aria-pressed="true"]{background:#14543d;color:#fff;border-color:#14543d}
#hnDialog .hnResetItemList .hnRstMark{font-size:11px;line-height:1}
#hnDialog .hnResetConfirm{background:#fff7f3;border:1px solid #efc9bb;border-radius:12px;padding:10px;margin-top:6px}
#hnDialog .hnResetConfirm strong{display:block;font-size:15px;color:#8a241b;margin-bottom:4px}
#hnDialog .hnResetConfirm p{font-size:12.5px;margin:4px 0;line-height:1.4;overflow-wrap:anywhere}
#hnDialog .hnResetConfirm .hnResetActions{grid-template-columns:1fr 1fr}
#hnDialog .hnResetDone{background:#eef7f1;border:1px solid #c9e2d4;border-radius:12px;padding:10px;margin-top:6px}
#hnDialog .hnResetDone strong{display:block;font-size:15px;color:#0b5d47;margin-bottom:4px}
#hnDialog .hnResetDone p{font-size:12.5px;margin:4px 0 8px;line-height:1.4;color:#40584c}
#hnDialog .hnResetDoneBtns{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#hnDialog .hnResetDoneBtns button{min-height:40px;height:40px;padding:0 10px;font-size:13.5px;font-weight:800;white-space:nowrap;border-radius:10px;background:#fff;border-color:#bacdc2;color:#14543d}
#hnDialog .hnResetDoneBtns button.hnResetUndoBtn{background:#D2E9DC;border-color:#8DBFA4;color:#0B5D47}
#hnToast{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(374px,calc(100vw - 12px));box-sizing:border-box;display:flex;flex-direction:column;gap:8px;background:#17382b;color:#fff;padding:10px 12px;border-radius:14px;box-shadow:0 8px 22px #143b2655;z-index:60;font-size:13px;font-weight:700}
#hnToast[hidden]{display:none!important}#hnToast .hnToastTop{display:flex;align-items:center;gap:8px}#hnToast #hnToastText{flex:1;min-width:0;line-height:1.3}
#hnToast .hnToastClose{flex:none;width:30px;height:30px;min-height:30px;padding:0;font-size:19px;line-height:1;border:0;border-radius:8px;background:#ffffff1a;color:#fff;margin:0}
#hnToast .hnToastBtns{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#hnDialog #hnToast .hnToastBtns button{min-height:38px;height:38px;padding:0 10px;font-size:13.5px;font-weight:800;white-space:nowrap;border:0;border-radius:10px;margin:0;box-sizing:border-box}
#hnDialog #hnToastUndo{background:#fff;color:#14543d}
#hnDialog #hnToastBoard{background:#D2E9DC;color:#0B5D47}

`;
document.head.append(style);
const dlg = document.createElement('dialog'); dlg.id = 'hnDialog'; dlg.setAttribute('aria-labelledby','hnTitle');
dlg.innerHTML = `<header><div class="hnHeadRow"><h2 id="hnTitle">매입수첩</h2><button type="button" data-action="records" class="hnRecordsButton" aria-label="저장한 수첩 다시 보기">기록</button><input id="hnDate" aria-label="경매일" type="date" value="${date}"><button type="button" data-action="close" aria-label="매입수첩 닫기">×</button></div><nav class="hnTabs" aria-label="매입수첩 메뉴"><button data-tab="candidates">번호판</button><button data-tab="auction">경매 중</button><button data-tab="summary">매입 정리</button><span class="hnResetWrap"><button type="button" data-action="resetOpen" class="hnResetButton" aria-label="번호 기록 삭제">삭제</button><small>기간·개별·기호별</small></span></nav><div id="hnStatus" role="status" aria-live="polite"></div></header><div id="hnContent"></div><section id="hnLegendHost" class="hnEditor" role="group" aria-label="색과 기호의 뜻 메모" hidden></section><section id="hnRecordsHost" class="hnEditor" role="group" aria-label="저장한 수첩" hidden></section><section id="hnEditorHost" class="hnEditor" role="group" aria-label="번호 표시 설정" hidden></section><section id="hnResetHost" class="hnEditor" role="dialog" aria-label="번호 기록 삭제" hidden></section><div id="hnToast" role="status" aria-live="polite" hidden><div class="hnToastTop"><span id="hnToastText"></span><button type="button" class="hnToastClose" data-action="resetBarClose" aria-label="삭제 안내 닫기">×</button></div><div class="hnToastBtns"><button type="button" id="hnToastUndo" data-action="resetUndo">되돌리기</button><button type="button" id="hnToastBoard" data-action="resetBoard">돌아가기</button></div></div>`;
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
const recipientKey=name=>name.trim().replace(/\s+/g,' ').toLocaleLowerCase('ko-KR');
function deliveryGroups(items=day().items.filter(i=>i.status==='bought')) {
  const groups=new Map();for(const item of items){const name=deliveryName(item),key=recipientKey(name);if(!groups.has(key))groups.set(key,{key,name:name||'미지정',items:[]});groups.get(key).items.push(item);}
  const all=[...groups.values()];return [...all.filter(g=>g.key),...all.filter(g=>!g.key)];
}
function boardItems() {const items=tab==='summary'?day().items.filter(i=>i.status==='bought'):day().items;return tab==='summary'&&deliveryGroup!==null?items.filter(i=>recipientKey(deliveryName(i))===deliveryGroup):items;}
function renderDeliveryGroups() {
  const host=dlg.querySelector('#hnDeliveryGroups');if(!host)return;const groups=deliveryGroups(),total=groups.reduce((sum,g)=>sum+g.items.length,0),missing=groups.find(g=>!g.key);
  host.innerHTML=`<button type="button" data-action="deliveryGroupAll" aria-pressed="${deliveryGroup===null}">전체 ${total}</button><button type="button" data-action="deliveryGroup" data-group="" aria-pressed="${deliveryGroup===''}">미지정 ${missing?.items.length||0}</button>${groups.filter(g=>g.key).map(g=>`<button type="button" data-action="deliveryGroup" data-group="${esc(g.key)}" aria-pressed="${deliveryGroup===g.key}">${esc(g.name)} ${g.items.length}두</button>`).join('')}`;
}
function groupedBoard(items) {
  return `<div id="hnNumberBoard" class="hnGroupedBoard" role="group" aria-label="납품처별 낙찰 번호">${deliveryGroups(items).map(g=>`<section class="hnDeliveryGroup" data-group="${esc(g.key)}"><h3>${esc(g.name)} <small>${g.items.length}두</small></h3><div class="hnDeliveryGrid">${g.items.map(i=>tile(i)).join('')}</div></section>`).join('')}</div>`;
}
function summaryStats() {
  const items=day().items.filter(i=>i.status==='bought');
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
  if(tab==='summary'){const item=day().items.find(i=>i.id===id);if(deliveryGroup!==null)deliveryGroup=recipientKey(deliveryName(item));renderList(true);return;}
  const node=dlg.querySelector(`[data-item="${id}"]`),item=day().items.find(i=>i.id===id);if(node&&item){const holder=document.createElement('div');holder.innerHTML=tile(item);node.replaceWith(holder.firstElementChild);}refreshBoardCounts();
}
function render() {
  const savedScroll=dlg.querySelector('#hnList')?.scrollTop||0;
  dlg.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  const boardMode=!selected;
  dlg.classList.toggle('hnBoardMode',boardMode);content.classList.toggle('hnBoardContent',boardMode);
  if (locked) message('기존 기록을 안전하게 읽지 못했거나 다른 화면에서 변경됐습니다. 백업 후 다시 열어 주세요.',true);
  if (selected) { editorId=null;renderEditor();renderDetail();renderRecords();renderLegend();renderReset();return; }
  content.innerHTML=`${tab==='summary'?`<div id="hnSummaryStats" class="hnSummaryStats">${summaryStats()}</div><div id="hnDeliveryGroups" class="hnGroupTabs" role="group" aria-label="납품처별 보기"></div>`:`<form id="hnAddForm" class="hnQuickAdd"><input name="number" aria-label="살 소 번호" placeholder="번호" required inputmode="numeric" enterkeyhint="enter" pattern="[0-9]{1,8}" maxlength="8" autocomplete="off"><button type="submit" class="hnPrimary" aria-label="번호 추가" title="번호 추가 · Enter">↵</button></form>`}
  <div class="hnBoardTools"><input id="hnSearch" aria-label="도체번호 검색" placeholder="${tab==='summary'?'번호·납품처':'찾기'}" inputmode="${tab==='summary'?'text':'numeric'}" value="${esc(query)}"><select id="hnSort" aria-label="후보 정렬"><option value="number" ${sort==='number'?'selected':''}>번호순</option><option value="added" ${sort==='added'?'selected':''}>등록순</option><option value="manual" ${sort==='manual'?'selected':''}>직접순</option></select><button type="button" id="hnMove" data-action="moveMode" aria-pressed="${moveMode}" title="손가락으로 번호 순서 이동">이동</button><button type="button" id="hnAll" data-action="clearFilters">전체</button><span id="hnCount"></span><button type="button" data-action="undo" id="hnUndo" aria-label="방금 표시 취소" title="방금 표시 취소" hidden>↶</button></div>
  <div id="hnList"></div><div id="hnFilters"></div><div class="hnFoot"><small>${tab==='summary'?'납품처·메모 자동 저장':'길게 눌러 이동'}</small><button type="button" class="hnLegendOpen" data-action="legendOpen">기호 뜻</button>${tab==='summary'?'':`<details id="hnMore"><summary>기타 기록</summary><div class="hnExtra">${orderPanel()}</div></details>`}</div>`;
  renderList();renderRecords();renderLegend();renderReset();requestAnimationFrame(()=>{const list=dlg.querySelector('#hnList');if(list)list.scrollTop=savedScroll;});
}
function tile(i, slot) {
  const color=colorKey(i),mark=i.mark||'small',tints={red:'#fff0f0',yellow:'#fff9d6',green:'#e7f7ef',gray:'#fff'};
  const statusGlyph={candidate:'',bought:'낙',other:'↗',skip:'↷'}[i.status];
  const label=`도체 ${i.number} · ${COLORS[color][0]} · ${MARKS[mark][0]} · ${statuses[i.status]}${i.memo?' · 메모 있음':''}${tab==='summary'?' · 납품처 '+(deliveryName(i)||'미지정'):''}`;
  return `<button type="button" class="hnTile" data-action="choose" data-item="${i.id}" data-id="${i.id}" data-status="${i.status}"${slot!=null&&tab!=='summary'?` data-slot="${slot}"`:''} data-match="${matchesRecall(i)}" data-delivery="${tab==='summary'}" style="--hn-color:${COLORS[color][1]};--hn-bg:${tints[color]};--hn-font:${Math.max(9,17-Math.max(0,i.number.length-3)*1.6)}px" aria-label="${esc(label)}" aria-pressed="${editorId===i.id}"><span class="hnTileNumber">${esc(i.number)}</span>${mark!=='none'?`<span class="hnTileMark" data-mark="${mark}" aria-hidden="true">${MARKS[mark][1]}</span>`:''}${i.memo&&tab!=='summary'?'<span class="hnTileMemo" aria-hidden="true">✎</span>':''}${tab==='summary'?`<span class="hnDeliveryLabel" title="${esc(deliveryName(i))}">${esc(deliveryName(i)||'미지정')}</span>`:''}<span class="hnTileStatus" aria-hidden="true">${statusGlyph}</span></button>`;
}
function matchesRecall(i) {const haystack=tab==='summary'?[i.number,deliveryName(i),i.deliveryMemo||'',i.memo||''].join(' ').toLocaleLowerCase('ko-KR'):i.number;return haystack.includes(query.toLocaleLowerCase('ko-KR'))&&(!colorFilter||colorKey(i)===colorFilter)&&(!markFilter||(i.mark||'small')===markFilter);}
function filteredItems() {
  let items=[...boardItems()];
  if(sort==='number')items.sort((a,b)=>Number(a.number)-Number(b.number));
  else if(sort==='manual'){const mo=dayManualOrder();if(mo){const set=new Set(items.map(i=>i.id));items=mo.filter(i=>set.has(i.id));}}
  return items;
}
function numberBoardHtml(items){
  const layout=boardLayout(items),maxSlot=layout.length?Math.max(...layout.map(e=>e.slot)):0,bySlot=new Map(layout.map(e=>[e.slot,e.item]));
  let html='';
  for(let slot=0;slot<=maxSlot;slot++){const item=bySlot.get(slot);html+=item?tile(item,slot):'<div class="hnSlot" aria-hidden="true"></div>';}
  return `<div id="hnNumberBoard" role="group" aria-label="도체번호 보드판">${html}</div>`;
}
function renderList(keepEditor=false) {
  const list=dlg.querySelector('#hnList');if(!list)return;const scroll=list.scrollTop;
  if(tab==='summary'&&deliveryGroup&& !deliveryGroups().some(g=>g.key===deliveryGroup))deliveryGroup=null;
  const items=filteredItems(),matchCount=items.filter(matchesRecall).length,hasRecall=!!(colorFilter||markFilter||query);dlg.classList.toggle('hnHasRecall',hasRecall);
  list.innerHTML=items.length?(tab==='summary'?groupedBoard(items):numberBoardHtml(items)):`<div class="hnEmpty">${tab==='summary'?(deliveryGroup!==null?'이 납품처에 해당하는 번호가 없습니다. 전체 버튼으로 돌아가세요.':'낙찰한 번호가 없습니다. 번호판이나 경매 중에서 낙찰을 표시하세요.'):day().items.length?`저장된 ${day().items.length}개 번호가 조건에 가려져 있습니다.<br><button type="button" data-action="clearFilters">전체 번호 보기</button>`:'이 날짜의 번호판이 비어 있습니다.<br>번호를 추가하거나 <button type="button" data-action="records">저장한 수첩 보기</button>'}</div>`;
  refreshBoardCounts();dlg.classList.toggle('hnMoveMode',moveMode);
  dlg.querySelector('#hnUndo').hidden=!(undoAction&&undoAction.date===date);
  renderFilters();renderDeliveryGroups();if(!keepEditor)renderEditor();requestAnimationFrame(()=>{fitBoard();list.scrollTop=scroll;});
}
function refreshBoardCounts() {
  const items=boardItems(),hasRecall=!!(colorFilter||markFilter||query),count=items.filter(matchesRecall).length,bought=day().items.filter(i=>i.status==='bought').length;
  const label=dlg.querySelector('#hnCount');if(label)label.textContent=`${hasRecall?'강조 '+count:items.length}/${tab==='summary'?bought:items.length} · 낙찰 ${bought}`;
  const all=dlg.querySelector('#hnAll');if(all)all.textContent=`${tab==='summary'?'낙찰':'전체'} ${items.length}`;
  const stats=dlg.querySelector('#hnSummaryStats');if(stats)stats.innerHTML=summaryStats();
}
function legendText(kind,key){return db.legend?.[kind]?.[key]||'';}
function legendHint(kind,key){const text=legendText(kind,key);return text?`<small class="hnLegendHint" title="${esc(text)}">${esc(text)}</small>`:'';}
function renderLegend(){
  const host=dlg.querySelector('#hnLegendHost');host.hidden=!legendOpen;if(!legendOpen){host.replaceChildren();return;}
  host.innerHTML=`<div class="hnEditTop"><strong>색·기호 뜻 메모</strong><button type="button" data-action="legendClose" aria-label="기호 뜻 닫기">✓</button></div><p class="hnMuted">뜻은 자유롭게 정하세요. 수첩 전체에 적용되며 자동 저장됩니다.</p>${[['colors','색',['red','yellow','green','gray']],['marks','기호',Object.keys(MARKS)]].map(([kind,label,keys])=>`<h3>${label}</h3>${keys.map(key=>`<label class="hnLegendRow"><span class="hnSymbol" data-mark="${kind==='marks'?key:''}" style="color:${kind==='colors'?COLORS[key][1]:'#233d30'}" aria-hidden="true">${kind==='colors'?'●':MARKS[key][1]}</span><input data-legend-kind="${kind}" data-legend-key="${key}" aria-label="${kind==='colors'?COLORS[key][0]:MARKS[key][0]} 뜻 메모" value="${esc(legendText(kind,key))}" maxlength="160" placeholder="자유롭게 메모"></label>`).join('')}`).join('')}`;
}
function renderFilters() {
  dlg.querySelector('#hnFilters').innerHTML=`<div class="hnFilterLine" role="group" aria-label="색상별 번호 강조"><button type="button" data-action="clearFilters" aria-label="전체 번호 보기" aria-pressed="${!colorFilter&&!markFilter}" title="전체 번호 보기">⊞</button>${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="filterColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 번호 강조" aria-pressed="${colorFilter===key}" title="${COLORS[key][0]} 번호 ${esc(legendText('colors',key))}"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span>${legendHint('colors',key)}</button>`).join('')}</div>
  <div class="hnFilterLine" role="group" aria-label="부호별 번호 강조">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="filterMark" data-mark="${key}" aria-label="${label} 번호 강조" aria-pressed="${markFilter===key}" title="${label} 번호"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span>${legendHint('marks',key)}</button>`).join('')}</div>`;
}
function renderEditor() {
  const i=day().items.find(i=>i.id===editorId),host=dlg.querySelector('#hnEditorHost');
  if(!i||selected||(tab==='summary'&&i.status!=='bought')){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  if(tab==='summary'){
    host.innerHTML=`<div class="hnEditTop"><strong>${esc(i.number)}</strong><span class="hnMuted">납품처 · 메모</span><button type="button" class="hnEditDone" data-action="editClose" aria-label="선택완료" title="선택완료">선택완료</button></div>${deliverySection(i,true)}<div class="hnDeliveryFinish"><button type="button" class="hnPrimary" data-action="editClose">완료</button><button type="button" data-action="boardStatus" data-status="candidate">낙찰 취소</button></div>`;return;
  }
  host.innerHTML=`<div class="hnEditTop"><strong>${esc(i.number)}</strong><span class="hnMuted">${statuses[i.status]}</span><button type="button" class="hnEditDone" data-action="editClose" aria-label="선택완료" title="선택완료">선택완료</button></div>
  <div class="hnEditColors" role="group" aria-label="번호 색상 선택">${['red','yellow','green','gray'].map(key=>`<button type="button" class="hnSwatch" data-action="setColor" data-color="${key}" style="--hn-color:${COLORS[key][1]}" aria-label="${COLORS[key][0]} 선택" aria-pressed="${colorKey(i)===key}"><span aria-hidden="true">${key==='gray'?'⊘':'●'}</span>${legendHint('colors',key)}</button>`).join('')}</div>
  <div class="hnEditMarks" role="group" aria-label="번호 부호 선택">${Object.entries(MARKS).map(([key,[label,glyph]])=>`<button type="button" data-action="setMark" data-mark="${key}" aria-label="${label} 선택" aria-pressed="${(i.mark||'small')===key}"><span class="hnSymbol" data-mark="${key}" aria-hidden="true">${glyph}</span>${legendHint('marks',key)}</button>`).join('')}</div>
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
  const items=filteredItems(),n=items.length,width=list.clientWidth-4,height=list.clientHeight-4;if(width<1||height<1)return;
  if(tab==='summary'){
    if(!n)return;
    const longest=Math.max(...items.map(i=>i.number.length)),minWidth=longest>5?48:36,maxCols=Math.max(1,Math.floor((width+4)/(minWidth+4)));
    const grid=board.querySelector('.hnDeliveryGrid');if(!grid)return;
    const gridWidth=grid.clientWidth,cellWidth=(width-(maxCols-1)*4)/maxCols;
    const cols=Math.max(1,Math.floor((gridWidth+4)/(cellWidth+4)));
    board.style.setProperty('--hn-cols',cols);board.style.setProperty('--hn-cell-height','40px');return;
  }
  /* V5.8.79: 자유 위치 격자 — 항목 수와 상관없이 화면에 들어가는 최대 열 수(390px에서 9열)로 고정해야 슬롯 위치가 흔들리지 않는다 */
  const longest=Math.max(1,...items.map(i=>i.number.length)),minWidth=longest>5?48:36,maxCols=Math.max(1,Math.floor((width+4)/(minWidth+4)));
  const cols=maxCols;
  let rows=1;
  if(n){const layout=boardLayout(items);rows=Math.floor(Math.max(...layout.map(e=>e.slot))/cols)+1;}
  const overhead=Math.max(0,rows-1)*4,rowHeight=Math.max(32,Math.min(46,Math.floor((height-overhead)/rows)));
  board.style.setProperty('--hn-cols',cols);board.style.setProperty('--hn-cell-height',rowHeight+'px');
}
function resetScopeDays(){
  const keys=Object.keys(db.days);
  if(resetPeriod==='all')return keys;
  if(resetPeriod==='day')return [date];
  if(resetPeriod==='month')return keys.filter(k=>k.slice(0,7)===date.slice(0,7));
  if(resetPeriod==='year')return keys.filter(k=>k.slice(0,4)===date.slice(0,4));
  if(resetPeriod==='range'){const a=resetStart||date,b=resetEnd||date,[lo,hi]=a<=b?[a,b]:[b,a];return keys.filter(k=>k>=lo&&k<=hi);}
  return [];
}
function resetScopeCount(){return resetScopeDays().reduce((s,k)=>s+((db.days[k]?.items)||[]).length,0);}
function resetScopeDaysWithItems(){return resetScopeDays().filter(k=>((db.days[k]?.items)||[]).length>0);}
function resetPeriodLabel(){
  if(resetPeriod==='day')return '오늘(일) '+date;
  if(resetPeriod==='month')return '이번 달(월) '+date.slice(0,7);
  if(resetPeriod==='year')return '올해(년) '+date.slice(0,4);
  if(resetPeriod==='range'){const a=resetStart||date,b=resetEnd||date,[lo,hi]=a<=b?[a,b]:[b,a];return '기간 지정 '+lo+' ~ '+hi;}
  return '전체 삭제';
}
function resetMatches(i){return (!resetColor||colorKey(i)===resetColor)&&(!resetMark||(i.mark||'small')===resetMark);}
function resetListItems(){let items=[...day().items];if(sort==='number')items.sort((a,b)=>Number(a.number)-Number(b.number));else if(sort==='manual'){const mo=dayManualOrder();if(mo)items=mo;}return items;}
function resetColorName(k){return {red:'빨강',yellow:'노랑',green:'초록',gray:'무색/제외'}[k]||k;}
function renderReset(){
  const host=dlg.querySelector('#hnResetHost');if(!host)return;host.hidden=!resetOpen;if(!resetOpen){host.replaceChildren();return;}
  const head=`<div class="hnEditTop"><strong>번호 기록 삭제</strong><button type="button" data-action="resetClose" aria-label="삭제 닫기">✓</button></div>`;
  if(resetDone){
    host.innerHTML=head+`<div class="hnResetDone" role="status"><strong>${resetDone.count}건을 삭제했습니다</strong><p>방금 삭제한 내용은 <b>되돌리기</b>로 바로 복구할 수 있습니다.</p><div class="hnResetDoneBtns"><button type="button" class="hnResetUndoBtn" data-action="resetUndo">되돌리기</button><button type="button" data-action="resetBoard">돌아가기</button></div></div>`;
    return;
  }
  if(resetConfirm){
    host.innerHTML=head+`<div class="hnResetConfirm" role="alertdialog" aria-label="삭제 확인"><strong>${esc(resetConfirm.title)}</strong><p>${esc(resetConfirm.detail)}</p>${resetConfirm.warning?`<div class="hnResetWarn">${esc(resetConfirm.warning)}</div>`:''}<div class="hnResetActions"><button type="button" data-action="resetCancel">취소</button><button type="button" class="hnDanger" data-action="resetConfirmGo">${resetConfirm.count}건 삭제</button></div></div>`;
    return;
  }
  const tabs=`<div class="hnResetTabs" role="group" aria-label="삭제 방법"><button type="button" data-action="resetTab" data-rtab="period" aria-pressed="${resetTab==='period'}">기간별</button><button type="button" data-action="resetTab" data-rtab="individual" aria-pressed="${resetTab==='individual'}">개별</button><button type="button" data-action="resetTab" data-rtab="attr" aria-pressed="${resetTab==='attr'}">기호·색상별</button></div>`;
  let body='';
  if(resetTab==='period'){
    const n=resetScopeCount(),dcount=resetScopeDaysWithItems().length;
    const warn=['month','year','all'].includes(resetPeriod)?'삭제 직후 안내 바의 되돌리기로 복구할 수 있으며, 이 기기 저장 데이터에서 삭제됩니다.':'';
    body=`<p class="hnResetHint">고른 기간의 번호를 한 번에 비워요. 현재 보는 날짜 <strong>${esc(date)}</strong> 기준입니다.</p><div class="hnResetChips" role="group" aria-label="삭제 기간"><button type="button" data-action="resetPeriod" data-period="day" aria-pressed="${resetPeriod==='day'}">오늘(일)</button><button type="button" data-action="resetPeriod" data-period="month" aria-pressed="${resetPeriod==='month'}">이번 달(월)</button><button type="button" data-action="resetPeriod" data-period="year" aria-pressed="${resetPeriod==='year'}">올해(년)</button><button type="button" data-action="resetPeriod" data-period="range" aria-pressed="${resetPeriod==='range'}">기간 지정</button><button type="button" data-action="resetPeriod" data-period="all" aria-pressed="${resetPeriod==='all'}">전체 삭제</button></div>${resetPeriod==='range'?`<div class="hnResetDates"><label>시작일<input type="date" id="hnResetStart" value="${esc(resetStart||date)}"></label><label>종료일<input type="date" id="hnResetEnd" value="${esc(resetEnd||date)}"></label></div>`:''}<div class="hnResetPreview">대상: ${esc(resetPeriodLabel())} · ${dcount}일 · 번호 ${n}개</div>${warn?`<div class="hnResetWarn">${warn}</div>`:''}<p class="hnResetHint">기호 뜻 라벨과 거래처 주문은 보존됩니다.</p><div class="hnResetActions"><button type="button" class="hnDanger" data-action="resetAsk" ${n?'':'disabled'}>${n}건 삭제</button></div>`;
  } else if(resetTab==='individual'){
    const items=resetListItems();const live=[...resetSelected].filter(id=>items.some(i=>i.id===id));resetSelected=new Set(live);
    const chips=items.map(i=>{const mk=(i.mark||'small'),col=colorKey(i);return `<button type="button" data-action="resetPick" data-id="${i.id}" aria-pressed="${resetSelected.has(i.id)}" aria-label="번호 ${esc(i.number)} ${esc(COLORS[col][0])} ${esc(MARKS[mk][0])}"><span class="hnRstMark" data-mark="${mk}" style="color:${COLORS[col][1]}">${mk==='none'?'':MARKS[mk][1]}</span>${esc(i.number)}</button>`;}).join('');
    body=`<p class="hnResetHint">체크한 번호만 삭제해요. 현재 날짜(${esc(date)})의 등록 번호 ${items.length}개 중에서 고르세요.</p>${items.length?`<div class="hnResetChips"><button type="button" data-action="resetPickAll">전체 선택</button><button type="button" data-action="resetPickNone">선택 해제</button></div><div class="hnResetItemList" role="group" aria-label="삭제할 번호 선택">${chips}</div>`:'<div class="hnResetPreview">이 날짜에 등록된 번호가 없습니다.</div>'}<div class="hnResetPreview">선택 ${resetSelected.size}건 삭제</div><div class="hnResetActions"><button type="button" class="hnDanger" data-action="resetAsk" ${resetSelected.size?'':'disabled'}>선택 ${resetSelected.size}건 삭제</button></div>`;
  } else {
    const items=day().items;
    const cCount=k=>items.filter(i=>colorKey(i)===k).length,mCount=k=>items.filter(i=>(i.mark||'small')===k).length;
    const cc=['red','yellow','green','gray'].map(k=>{const lab=legendText('colors',k),nm=resetColorName(k);return `<button type="button" data-action="resetColor" data-color="${k}" aria-pressed="${resetColor===k}" style="--hn-color:${COLORS[k][1]}" aria-label="${esc(nm)}${lab?' '+esc(lab):''} ${cCount(k)}개"><span aria-hidden="true" style="color:${COLORS[k][1]}">${k==='gray'?'⊘':'●'}</span>${esc(nm)}${lab?`<small>${esc(lab)}</small>`:''}<span class="hnCnt">${cCount(k)}</span></button>`;}).join('');
    const mc=Object.entries(MARKS).map(([k,[label,glyph]])=>`<button type="button" data-action="resetMark" data-mark="${k}" aria-pressed="${resetMark===k}" aria-label="${esc(label)} ${mCount(k)}개"><span class="hnSymbol" data-mark="${k}" aria-hidden="true">${glyph}</span><span class="hnCnt">${mCount(k)}</span></button>`).join('');
    const match=items.filter(resetMatches).length,cond=resetColor||resetMark;
    body=`<p class="hnResetHint">현재 날짜(${esc(date)})의 번호 ${items.length}개 기준. 색상·기호를 고르면 조건에 맞는 번호만 정리합니다.</p><h4>색상</h4><div class="hnResetChips" role="group" aria-label="색상별 삭제">${cc}</div><h4>기호</h4><div class="hnResetChips" role="group" aria-label="기호별 삭제">${mc}</div><h4>처리 방식</h4><div class="hnResetChips" role="group" aria-label="기호·색상 삭제 방식"><button type="button" data-action="resetMode" data-mode="marks" aria-pressed="${resetMode==='marks'}">기호·색만 지우기</button><button type="button" data-action="resetMode" data-mode="numbers" aria-pressed="${resetMode==='numbers'}">번호 자체 삭제</button></div><p class="hnResetHint">${resetMode==='marks'?'표시한 기호·색만 지워요 (번호·메모는 유지).':'번호 기록 자체를 지워요 (되돌리기로 복구 가능).'}</p><div class="hnResetPreview">${cond?`${match}건 ${resetMode==='marks'?'기호·색만 지움':'번호 삭제'}`:'색상이나 기호를 선택하세요'}</div><div class="hnResetActions"><button type="button" class="hnDanger" data-action="resetAsk" ${cond&&match?'':'disabled'}>${cond?match:0}건 삭제</button></div>`;
  }
  host.innerHTML=head+tabs+body;
}
function askReset(){
  let c=null;
  if(resetTab==='period'){
    const n=resetScopeCount();if(!n)return;
    c={type:'period',title:'기간별 번호를 삭제할까요?',detail:'대상: '+resetPeriodLabel()+' · 번호 '+n+'개',count:n,warning:['month','year','all'].includes(resetPeriod)?'삭제 직후 안내 바의 되돌리기로 복구할 수 있으며, 이 기기 저장 데이터에서 삭제됩니다.':''};
  } else if(resetTab==='individual'){
    const items=day().items.filter(i=>resetSelected.has(i.id));if(!items.length)return;
    const names=items.slice(0,8).map(i=>i.number).join(', ')+(items.length>8?' 외 '+(items.length-8)+'개':'');
    c={type:'individual',title:'선택한 번호를 삭제할까요?',detail:'대상: '+date+' · '+names,count:items.length,warning:''};
  } else {
    const items=day().items.filter(resetMatches);if(!items.length)return;
    const parts=[];if(resetColor)parts.push(resetColorName(resetColor));if(resetMark)parts.push(MARKS[resetMark][0]);
    c={type:'attr',title:resetMode==='marks'?'기호·색만 지울까요?':'조건에 맞는 번호를 삭제할까요?',detail:'대상: '+date+' · '+parts.join(' + ')+' · '+items.length+'건',count:items.length,warning:''};
  }
  resetConfirm=c;renderReset();
}
function renderUndoBar(){
  const t=dlg.querySelector('#hnToast');if(!t)return;
  if(!resetUndo||resetOpen){t.hidden=true;return;}
  const txt=t.querySelector('#hnToastText');if(txt)txt.textContent=resetUndo.text||'';
  t.hidden=false;
}
function showResetToast(text,snap){resetUndo={snap,text};resetDone=null;renderUndoBar();}
function hideResetToast(){resetUndo=null;resetDone=null;const t=dlg.querySelector('#hnToast');if(t)t.hidden=true;}
function clearUndoOnEdit(){if(!resetUndo)return;resetUndo=null;resetDone=null;renderUndoBar();}
function runReset(){
  const c=resetConfirm;if(!c)return;resetConfirm=null;
  const snap=JSON.parse(JSON.stringify(db));let ok=false;
  if(c.type==='period'){
    const keys=new Set(resetScopeDays());
    ok=commit((d,n)=>{for(const k of keys){const dd=n.days[k];if(!dd)continue;dd.items=[];delete dd.manualOrder;delete dd.slots;if(k!==date&&!dd.orders.length&&!(dd.trash||[]).length)delete n.days[k];}},true);
  } else if(c.type==='individual'){
    const sel=new Set(resetSelected);
    ok=commit(dd=>{dd.items=dd.items.filter(i=>!sel.has(i.id));if(Array.isArray(dd.manualOrder))dd.manualOrder=dd.manualOrder.filter(id=>!sel.has(id));if(dd.slots)for(const id of sel)delete dd.slots[id];},true);
    if(ok)resetSelected.clear();
  } else if(c.type==='attr'){
    const filter=resetMatches,byBlank=resetMode==='marks';
    ok=commit(dd=>{if(byBlank)dd.items.forEach(i=>{if(filter(i)){i.markColor='gray';i.mark='none';}});else{const kill=new Set(dd.items.filter(filter).map(i=>i.id));dd.items=dd.items.filter(i=>!kill.has(i.id));if(Array.isArray(dd.manualOrder))dd.manualOrder=dd.manualOrder.filter(id=>!kill.has(id));if(dd.slots)for(const id of kill)delete dd.slots[id];}},true);
  }
  if(ok){resetDone={count:c.count};renderList();renderReset();showResetToast(c.count+'건을 삭제했습니다',snap);}else{renderReset();}
}
function undoReset(){
  if(!resetUndo)return;const snap=resetUndo.snap;
  if(commit((d,n)=>{n.days=JSON.parse(JSON.stringify(snap.days));if(snap.legend!==undefined)n.legend=JSON.parse(JSON.stringify(snap.legend));if(!n.days[date])n.days[date]={orders:[],items:[]};},true)){
    resetUndo=null;resetDone=null;resetOpen=false;resetConfirm=null;renderUndoBar();render();message('삭제를 되돌렸습니다');
  }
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
    if(commit(d=>d.items.push({id:uid(),number,orderId:'',mark:'none',markColor:'gray',status:'candidate',quality:'',yieldEval:'',seenSex:'',seenGrade:'',seenYield:'',area:'',cap:'',memo:'',sex:'',grade:'',detail:'',yieldGrade:'',weight:'',defect:'',price:'',winner:''}))) { clearUndoOnEdit();query='';colorFilter='';markFilter='';editorId=null;f.elements.number.value='';dlg.querySelector('#hnSearch').value='';renderList();f.elements.number.focus({preventScroll:true}); }
  } else if(f.id==='hnOrderForm') {
    if(!data.name.trim()){message('거래처를 입력해 주세요.',true);return;}
    if(commit(d=>{const order={name:data.name.trim(),count:Number(data.count),conditions:data.conditions.trim()};if(f.dataset.edit){Object.assign(d.orders.find(o=>o.id===f.dataset.edit),order);}else d.orders.push({id:uid(),...order});})){clearUndoOnEdit();render();dlg.querySelector('#hnOrders').open=true;}
  }
});
dlg.addEventListener('input',e=>{
  if(e.target.dataset.legendKind){const kind=e.target.dataset.legendKind,key=e.target.dataset.legendKey,text=e.target.value;if(commit((d,n)=>{n.legend||={};n.legend[kind]||={};n.legend[kind][key]=text;})){clearUndoOnEdit();if(dlg.querySelector('#hnFilters'))renderFilters();}return;}
  if(e.target.id==='hnSearch'){query=e.target.value.trim();renderList();return;}
  if(e.target.id==='hnDeliveryName'||e.target.id==='hnDeliveryMemo'){
    const value=e.target.value;if(!editorId)return;
    if(commit(d=>{const item=d.items.find(i=>i.id===editorId);if(e.target.id==='hnDeliveryName')updateDeliveryName(item,value,d);else item.deliveryMemo=value;})){clearUndoOnEdit();refreshDeliveryTile(editorId);}return;
  }
  if(e.target.id==='hnQuickMemo'){const value=e.target.value;if(editorId&&commit(d=>{d.items.find(i=>i.id===editorId).memo=value;})){clearUndoOnEdit();const tile=dlg.querySelector(`[data-item="${editorId}"]`);if(tile){let marker=tile.querySelector('.hnTileMemo');if(value&&!marker){marker=document.createElement('span');marker.className='hnTileMemo';marker.textContent='✎';marker.setAttribute('aria-hidden','true');tile.append(marker);}else if(!value&&marker)marker.remove();}}return;}
  const f=e.target.closest('#hnDetailForm');if(!f)return;
  if(!e.target.checkValidity()){message('입력값을 확인해 주세요.',true);return;}
  const key=e.target.name,value=e.target.value;
  const ok=commit(d=>{const i=d.items.find(i=>i.id===selected);i[key]=value;if(key==='orderId')i.deliveryName=d.orders.find(o=>o.id===value)?.name||'';if(key==='grade'&&value!=='1++')i.detail='';});
  if(ok)clearUndoOnEdit();
  if(ok&&key==='grade') {const el=f.elements.detail;el.disabled=value!=='1++';if(el.disabled)el.value='';}
});
dlg.addEventListener('change',async e=>{
  if(e.target.id==='hnResetStart'){resetStart=e.target.value||date;renderReset();return;}
  if(e.target.id==='hnResetEnd'){resetEnd=e.target.value||date;renderReset();return;}
  if(e.target.id==='hnDate'){if(!e.target.value)return;date=e.target.value;clearView();undoAction=null;if(db.days[date])commit(()=>{});sort=daySort(date);render();}
  if(e.target.id==='hnSort'){sort=e.target.value;moveMode=false;renderList();}
  if(e.target.id==='hnImport'){
    const file=e.target.files[0]; if(!file)return;
    try{
      if(file.size>10*1024*1024)throw Error('파일이 너무 큽니다.');
      const imported=JSON.parse(await file.text());validate(imported);
      if(!confirm('백업의 모든 날짜 기록으로 현재 수첩 전체를 교체할까요? 현재 기록은 먼저 백업해 주세요.'))return;
      if(commit((d,n)=>{n.days=imported.days;n.legend=imported.legend||{};n.days[date]||={orders:[],items:[]};},true)){hideResetToast();selected=null;editorId=null;recordsOpen=false;undoAction=null;colorFilter='';markFilter='';query='';render();message('백업 복원 완료');}
    }catch(err){message('복원 실패: '+err.message,true);}
  }
});
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tab){tab=b.dataset.tab;clearView();render();content.scrollTop=0;return;}
  const id=b.dataset.id,action=b.dataset.action;
  if(action==='resetOpen'){resetOpen=true;recordsOpen=false;legendOpen=false;editorId=null;resetTab='period';resetPeriod='day';resetStart=date;resetEnd=date;resetSelected.clear();resetColor='';resetMark='';resetMode='marks';resetConfirm=null;resetDone=null;renderEditor();renderRecords();renderLegend();renderReset();renderUndoBar();return;}
  if(action==='resetClose'){resetOpen=false;resetConfirm=null;resetDone=null;renderReset();renderUndoBar();return;}
  if(action==='resetTab'){resetTab=b.dataset.rtab;resetConfirm=null;renderReset();return;}
  if(action==='resetPeriod'){resetPeriod=b.dataset.period;if(resetPeriod==='range'){if(!resetStart)resetStart=date;if(!resetEnd)resetEnd=date;}resetConfirm=null;renderReset();return;}
  if(action==='resetPick'){const pid=b.dataset.id;if(resetSelected.has(pid))resetSelected.delete(pid);else resetSelected.add(pid);renderReset();return;}
  if(action==='resetPickAll'){day().items.forEach(i=>resetSelected.add(i.id));renderReset();return;}
  if(action==='resetPickNone'){resetSelected.clear();renderReset();return;}
  if(action==='resetColor'){const k=b.dataset.color;resetColor=resetColor===k?'':k;resetConfirm=null;renderReset();return;}
  if(action==='resetMark'){const k=b.dataset.mark;resetMark=resetMark===k?'':k;resetConfirm=null;renderReset();return;}
  if(action==='resetMode'){resetMode=b.dataset.mode;resetConfirm=null;renderReset();return;}
  if(action==='resetAsk'){askReset();return;}
  if(action==='resetCancel'){resetConfirm=null;renderReset();return;}
  if(action==='resetConfirmGo'){runReset();return;}
  if(action==='resetUndo'){undoReset();return;}
  if(action==='resetBarClose'){hideResetToast();return;}
  if(action==='resetBoard'){
    const fromModal=resetOpen;
    if(fromModal){resetOpen=false;resetConfirm=null;resetDone=null;}
    if(fromModal||tab!=='candidates'){
      tab='candidates';clearView();render();renderUndoBar();
      requestAnimationFrame(()=>{const l=dlg.querySelector('#hnList');if(l)l.scrollTop=0;const c=dlg.querySelector('#hnContent');if(c)c.scrollTop=0;dlg.scrollTop=0;});
    } else {
      hideResetToast();
      const l=dlg.querySelector('#hnList'),c=dlg.querySelector('#hnContent');
      if(l&&l.scrollTo)l.scrollTo({top:0,behavior:'smooth'});if(c&&c.scrollTo)c.scrollTo({top:0,behavior:'smooth'});if(dlg.scrollTo)dlg.scrollTo({top:0,behavior:'smooth'});
    }
    return;
  }
  if(action==='close')dlg.close();
  if(action==='detail'){editorId=null;selected=id;render();dlg.scrollTop=0;}
  if(action==='back'){selected=null;render();}
  if(action==='choose'&&(moveMode||Date.now()<suppressClickUntil))return;
  if(action==='choose'){editorId=id;dlg.querySelector('#hnAddForm input')?.blur();renderList();}
  if(action==='editClose'){const previous=editorId;editorId=null;renderList();dlg.querySelector(`[data-item="${previous}"]`)?.focus({preventScroll:true});}
  if(action==='setColor'||action==='setMark'){
    if(editorId&&commit(d=>{const i=d.items.find(i=>i.id===editorId);if(action==='setColor')i.markColor=b.dataset.color;else i.mark=b.dataset.mark;})){clearUndoOnEdit();renderList();}
  }
  if(action==='deliveryCandidate'&&editorId){
    const name=b.dataset.name;if(!name||name.length>120)return;
    if(commit(d=>updateDeliveryName(d.items.find(i=>i.id===editorId),name,d))){clearUndoOnEdit();if(deliveryGroup!==null)deliveryGroup=recipientKey(name);renderList();}
  }
  if(action==='copyDeliveryMemo'&&editorId){
    const item=day().items.find(i=>i.id===editorId),memo=String(item.memo||'');let value=String(item.deliveryMemo||'');
    if(memo&&!value.includes(memo))value=value?value+'\n'+memo:memo;
    if(value.length>1200){message('납품 메모 공간이 부족합니다. 기존 내용은 유지됩니다.',true);return;}
    if(commit(d=>{d.items.find(i=>i.id===editorId).deliveryMemo=value;})){clearUndoOnEdit();renderList();}
  }
  if(action==='deliveryGroupAll'){deliveryGroup=null;editorId=null;renderList();}
  if(action==='deliveryGroup'){deliveryGroup=b.dataset.group;editorId=null;renderList();}
  if(action==='filterColor'){colorFilter=colorFilter===b.dataset.color?'':b.dataset.color;editorId=null;renderList();}
  if(action==='filterMark'){markFilter=markFilter===b.dataset.mark?'':b.dataset.mark;editorId=null;renderList();}
  if(action==='clearFilters'){clearView();dlg.querySelector('#hnSearch').value='';renderList();renderLegend();message(tab==='summary'?'낙찰한 번호를 모두 표시합니다.':'전체 번호를 표시합니다.');}
  if(action==='boardStatus'&&editorId){
    const i=day().items.find(i=>i.id===editorId),previous=i.status,next=b.dataset.status;
    if(commit(d=>{const row=d.items.find(i=>i.id===editorId);row.status=next;if(next==='bought')row.wonAt=new Date().toISOString();else delete row.wonAt;})){
      clearUndoOnEdit();undoAction={id:editorId,date,number:i.number,previous,next,previousWonAt:i.wonAt||''};editorId=null;renderList();if(next==='bought')message(i.number+' 낙찰 저장됨');
    }
  }
  if(action==='undo'&&undoAction&&undoAction.date===date){
    const undo=undoAction;
    if(commit(d=>{const i=d.items.find(i=>i.id===undo.id);if(i){i.status=undo.previous;if(undo.previousWonAt)i.wonAt=undo.previousWonAt;else delete i.wonAt;}})){clearUndoOnEdit();undoAction=null;renderList();}
  }
  if(action==='status'||action==='reset'){
    if(commit(d=>{const row=d.items.find(i=>i.id===id);row.status=action==='reset'?'candidate':b.dataset.status;if(row.status==='bought')row.wonAt||=new Date().toISOString();else delete row.wonAt;})){
      clearUndoOnEdit();render();
    }
  }
  if(action==='delete'&&confirm('이 번호를 보관함으로 옮길까요? 기록에서 다시 복구할 수 있습니다.')){if(commit(d=>{const index=d.items.findIndex(i=>i.id===id);if(index<0)return;const row=d.items.splice(index,1)[0];row.removedIndex=index;row.deletedAt=new Date().toISOString();if(d.slots&&Number.isInteger(d.slots[id])){row.removedSlot=d.slots[id];delete d.slots[id];}(d.trash||=[]).push(row);if(Array.isArray(d.manualOrder))d.manualOrder=d.manualOrder.filter(x=>x!==id);},true)){clearUndoOnEdit();selected=null;editorId=null;render();message('번호를 보관했습니다. 기록에서 복구할 수 있습니다.');}}
  if(action==='date'){date=b.dataset.date;dlg.querySelector('#hnDate').value=date;clearView();recordsOpen=false;undoAction=null;commit(()=>{});sort=daySort(date);render();message(date+' 수첩을 열었습니다.');}
  if(action==='legendOpen'){legendOpen=true;recordsOpen=false;editorId=null;renderEditor();renderRecords();renderLegend();}
  if(action==='legendClose'){legendOpen=false;renderLegend();}
  if(action==='records'){legendOpen=false;renderLegend();recordsOpen=true;editorId=null;renderEditor();renderRecords();}
  if(action==='recordsClose'){recordsOpen=false;renderRecords();}
  if(action==='moveMode'){moveMode=!moveMode;editorId=null;renderList();message(moveMode?'번호를 손가락으로 끌어 이동하세요. 이동을 다시 누르면 종료합니다.':'이동 종료');}
  if(action==='restoreItem'){
    const row=(day().trash||[]).find(i=>i.id===id);if(!row)return;
    if(day().items.some(i=>Number(i.number)===Number(row.number))){message('같은 번호가 이미 있습니다. 보관한 기록은 유지됩니다.',true);return;}
    if(commit(d=>{const at=d.trash.findIndex(i=>i.id===id),item=d.trash.splice(at,1)[0],index=Math.min(item.removedIndex??d.items.length,d.items.length);delete item.deletedAt;delete item.removedIndex;d.items.splice(index,0,item);if(Array.isArray(d.manualOrder)){const nextId=d.items[index+1]?.id,prevId=d.items[index-1]?.id;let at=nextId?d.manualOrder.indexOf(nextId):-1;if(at<0&&prevId)at=d.manualOrder.indexOf(prevId)+1;if(at<0||at>d.manualOrder.length)at=d.manualOrder.length;d.manualOrder.splice(at,0,item.id);}if(d.slots&&typeof d.slots==='object'&&!Array.isArray(d.slots)){const taken=new Set(Object.values(d.slots));let slot=item.removedSlot;if(!Number.isInteger(slot)||taken.has(slot)){slot=Object.values(d.slots).reduce((a,b)=>Math.max(a,b),-1)+1;while(taken.has(slot))slot++;}d.slots[item.id]=slot;}delete item.removedSlot;})){clearUndoOnEdit();clearView();render();message('보관한 번호를 복구했습니다.');}
  }
  if(action==='restoreProtected'){
    try{const previous=JSON.parse(localStorage.getItem(PROTECTED));validate(previous);if(!confirm('이전 보호본으로 복구할까요? 현재 내용도 보호본으로 보관합니다.'))return;if(commit((d,n)=>{n.days=previous.days;n.legend=previous.legend||{};n.days[date]||={orders:[],items:[]};},true)){hideResetToast();clearView();recordsOpen=false;undoAction=null;render();message('이전 보호본을 복구했습니다.');}}catch{message('보호본을 확인할 수 없습니다.',true);}
  }
  if(action==='editOrder'){
    const o=day().orders.find(o=>o.id===id),f=dlg.querySelector('#hnOrderForm');f.dataset.edit=id;
    for(const k of ['name','count','conditions'])f.elements[k].value=o[k];f.querySelector('button').textContent='주문 수정 저장';f.elements.name.focus();
  }
  if(action==='export'){
    const blob=new Blob([locked&&disk?disk:JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='한플_매입수첩_'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
});
function dragGridOf(el){return tab==='summary'?el.closest('.hnDeliveryGrid'):el.closest('#hnNumberBoard');}
function gridMetrics(grid){
  const cs=getComputedStyle(grid),cols=cs.gridTemplateColumns.split(' ').filter(Boolean),n=grid.querySelectorAll('.hnTile').length;
  const colW=parseFloat(cols[0])||grid.clientWidth||40,rowH=parseFloat(cs.gridAutoRows)||parseFloat(cs.getPropertyValue('--hn-cell-height'))||40;
  const gx=parseFloat(cs.columnGap)||0,gy=parseFloat(cs.rowGap)||0,r=grid.getBoundingClientRect();
  return {cols:Math.max(1,cols.length),colW,rowH,gx,gy,left:r.left,top:r.top,n};
}
function slotAt(grid,x,y){
  const g=gridMetrics(grid);if(!g.n)return -1;
  const rows=Math.ceil(g.n/g.cols);
  let col=Math.round((x-g.left-g.colW/2)/(g.colW+g.gx)),row=Math.round((y-g.top-g.rowH/2)/(g.rowH+g.gy));
  col=Math.max(0,Math.min(g.cols-1,col));row=Math.max(0,Math.min(rows-1,row));
  return Math.max(0,Math.min(g.n-1,row*g.cols+col));
}
function moveSourceToSlot(grid,source,slot){
  const tiles=[...grid.querySelectorAll('.hnTile')],cur=tiles.indexOf(source);if(slot<0||slot===cur)return false;
  tiles.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
  const before=new Map(tiles.map(el=>[el,el.getBoundingClientRect()]));
  const ref=tiles[slot];grid.insertBefore(source,slot>cur?ref.nextSibling:ref);
  for(const el of tiles){if(el===source)continue;const a=before.get(el),b=el.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(Math.abs(dx)>.5||Math.abs(dy)>.5)el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0px,0px)'}],{duration:160,easing:'cubic-bezier(0.2,0.8,0.2,1)'});}
  return true;
}
/* V5.8.79: 번호판·경매 중 자유 위치 격자 — 칸(slot) 단위 계산. 칸 번호 = 행*열 + 열(0부터). */
function freeGridMetrics(grid){
  const cs=getComputedStyle(grid),cols=cs.gridTemplateColumns.split(' ').filter(Boolean);
  const colW=parseFloat(cols[0])||(grid.clientWidth/Math.max(1,cols.length))||40,rowH=parseFloat(cs.gridAutoRows)||parseFloat(cs.getPropertyValue('--hn-cell-height'))||40;
  const gx=parseFloat(cs.columnGap)||0,gy=parseFloat(cs.rowGap)||0,r=grid.getBoundingClientRect();
  return {cols:Math.max(1,cols.length),colW,rowH,gx,gy,left:r.left,top:r.top,cells:grid.children.length};
}
function freeSlotAt(grid,x,y){
  const g=freeGridMetrics(grid);if(!g.cells)return -1;
  let col=Math.floor((x-g.left)/(g.colW+g.gx)),row=Math.floor((y-g.top)/(g.rowH+g.gy));
  col=Math.max(0,Math.min(g.cols-1,col));row=Math.max(0,row);
  return Math.max(0,Math.min(g.cells-1,row*g.cols+col));
}
function ensureCells(grid,count){
  while(grid.children.length<count&&grid.children.length<5000){const c=document.createElement('div');c.className='hnSlot';c.setAttribute('aria-hidden','true');grid.appendChild(c);}
}
function ensureDragCells(st){
  if(!st||!st.free||!st.grid)return;
  const list=dlg.querySelector('#hnList');if(!list)return;
  const g=freeGridMetrics(st.grid),bottom=list.getBoundingClientRect().bottom;
  const rows=Math.max(1,Math.ceil((bottom-g.top)/(g.rowH+g.gy)));
  ensureCells(st.grid,Math.max(st.baseCells,rows*g.cols));
}
function positionGhost(x,y){const g=drag?.ghost;if(!g)return;g.style.transform=`translate3d(${x-drag.offsetX}px,${y-drag.offsetY}px,0) scale(1.06)`;}
function startDrag(){
  if(!drag||drag.phase!=='pending')return;drag.phase='drag';drag.baseSort=sort;drag.summary=tab==='summary';drag.grid=dragGridOf(drag.source);
  if(!drag.grid){drag=null;return;}
  drag.originOrder=[...drag.grid.querySelectorAll('.hnTile')].map(el=>el.dataset.id);drag.moved=false;
  editorId=null;renderEditor();
  const box=drag.source.getBoundingClientRect(),ghost=drag.source.cloneNode(true);ghost.removeAttribute('data-item');ghost.removeAttribute('data-action');ghost.removeAttribute('data-id');ghost.removeAttribute('aria-pressed');ghost.setAttribute('aria-hidden','true');ghost.classList.remove('hnDragSource');ghost.classList.add('hnDragGhost');ghost.style.width=box.width+'px';ghost.style.height=box.height+'px';ghost.style.minHeight='0';ghost.style.maxHeight='none';
  dlg.append(ghost);drag.ghost=ghost;drag.source.classList.add('hnDragSource');drag.source.setAttribute('aria-hidden','true');dlg.classList.add('hnDragging');dragRaf=requestAnimationFrame(dragScrollLoop);
  try{drag.source.setPointerCapture(drag.pointerId);}catch{}
  try{navigator.vibrate?.(12);}catch{}
  if(!drag.summary){
    drag.free=true;drag.sourceId=drag.source.dataset.id;drag.sourceSlot=Number(drag.source.dataset.slot);drag.targetSlot=drag.sourceSlot;
    drag.cells=new Map([...drag.grid.querySelectorAll('.hnTile')].map(el=>[el.dataset.id,Number(el.dataset.slot)]));
    drag.baseCells=drag.grid.children.length;
    ensureDragCells(drag);
  }
  positionGhost(drag.x,drag.y);
}
function clearFreeTarget(st){
  if(!st||!st.free||!st.grid||st.targetSlot==null)return;
  const el=st.grid.children[st.targetSlot];if(el)el.classList.remove('hnDropSlot','hnDropTile');
}
function setFreeTarget(slot){
  if(!drag||!drag.free||!drag.grid)return;
  if(drag.targetSlot===slot)return;
  clearFreeTarget(drag);
  drag.targetSlot=slot;drag.moved=slot!==drag.sourceSlot;
  if(slot===drag.sourceSlot||slot<0)return;
  const el=drag.grid.children[slot];if(!el)return;
  if(el.classList.contains('hnTile'))el.classList.add('hnDropTile');else el.classList.add('hnDropSlot');
}
function updateDragTarget(){
  if(!drag||drag.phase!=='drag'||!drag.grid)return;
  if(drag.free){setFreeTarget(freeSlotAt(drag.grid,drag.x,drag.y));return;}
  const slot=slotAt(drag.grid,drag.x,drag.y);drag.targetSlot=slot;
  if(moveSourceToSlot(drag.grid,drag.source,slot)){drag.moved=true;try{drag.source.setPointerCapture(drag.pointerId);}catch{}}
}
function dragScrollLoop(){
  if(!drag||drag.phase!=='drag'){dragRaf=0;return;}
  const list=dlg.querySelector('#hnList');
  if(list){const box=list.getBoundingClientRect(),edge=46;let v=0;
    if(drag.y<box.top+edge)v=-Math.min(18,Math.ceil((box.top+edge-drag.y)/2.5));else if(drag.y>box.bottom-edge)v=Math.min(18,Math.ceil((drag.y-(box.bottom-edge))/2.5));
    /* V5.8.79: 자유 위치 격자 — 끌고 있는 동안 아래쪽 끝에 닿으면 빈 칸을 더 늘려 더 먼 아래 행까지 스크롤 이동 */
    if(drag.free&&v>0&&list.scrollTop+list.clientHeight>=list.scrollHeight-1){const g=freeGridMetrics(drag.grid);ensureCells(drag.grid,drag.grid.children.length+g.cols*2);}
    if(v){const before=list.scrollTop;list.scrollTop=Math.max(0,Math.min(list.scrollHeight-list.clientHeight,before+v));if(list.scrollTop!==before){if(drag.free)ensureDragCells(drag);updateDragTarget();}}}
  dragRaf=requestAnimationFrame(dragScrollLoop);
}
function finishFreeDrag(st,cancel){
  clearFreeTarget(st);
  const targetSlot=st.targetSlot,sourceSlot=st.sourceSlot,sourceId=st.sourceId;
  const cell=targetSlot>=0?st.grid.children[targetSlot]:null,targetRect=cell?cell.getBoundingClientRect():null;
  const cleanup=()=>{while(st.grid&&st.grid.children.length>st.baseCells)st.grid.lastElementChild.remove();};
  if(cancel||targetSlot===sourceSlot||!targetRect){if(st.ghost)st.ghost.remove();cleanup();return;}
  const cells=new Map(st.cells),occupant=[...cells.entries()].find(([id,s])=>s===targetSlot&&id!==sourceId);
  if(!occupant)cells.set(sourceId,targetSlot);
  else{
    /* 다른 번호 위에 놓았을 때: 빈칸 없이 촘촘한 판은 끼워 넣기(주변 카드가 자리를 비켜줌 · V5.8.75와 같은 느낌),
       빈칸이 있는 자유 배치 판은 둘만 자리를 맞바꿈(swap) */
    const ordered=[...cells.entries()].sort((a,b)=>a[1]-b[1]),ids=ordered.map(e=>e[0]),slots=ordered.map(e=>e[1]);
    const hasGaps=slots.some((s,i)=>s!==i);
    if(hasGaps){cells.set(sourceId,targetSlot);cells.set(occupant[0],sourceSlot);}
    else{const fromIdx=ids.indexOf(sourceId),toIdx=ids.indexOf(occupant[0]);ids.splice(fromIdx,1);ids.splice(toIdx,0,sourceId);ids.forEach((id,i)=>cells.set(id,slots[i]));}
  }
  landingUntil=Date.now()+600;
  const finish=()=>{
    landingUntil=0;
    if(commit(dd=>{
      if(dd.items.length!==cells.size||[...cells.keys()].some(id=>!dd.items.some(i=>i.id===id)))throw Error('배치');
      const order=[...cells.entries()].sort((a,b)=>a[1]-b[1]).map(e=>e[0]);
      dd.slots=Object.fromEntries(order.map(id=>[id,cells.get(id)]));
      dd.manualOrder=order;
    })){
      sort='manual';const sel=dlg.querySelector('#hnSort');if(sel)sel.value='manual';
      renderList();message('직접 배치 저장됨');
    } else {cleanup();renderList();}
  };
  const g=st.ghost;if(!g){finish();return;}
  const from=g.style.transform||'translate3d(0px,0px,0)';
  const anim=g.animate([{transform:from},{transform:`translate3d(${targetRect.left}px,${targetRect.top}px,0) scale(1)`}],{duration:140,easing:'cubic-bezier(0.2,0.8,0.2,1)',fill:'forwards'});
  let done=false;const land=()=>{if(done)return;done=true;g.remove();finish();};
  anim.finished.then(land,land);setTimeout(land,260);
}
function finishDrag(cancel=false){
  if(!drag)return;const st=drag;drag=null;clearTimeout(st.timer);cancelAnimationFrame(dragRaf);dragRaf=0;
  dlg.classList.remove('hnDragging');st.source.classList.remove('hnDragSource');st.source.removeAttribute('aria-hidden');
  try{st.source.releasePointerCapture(st.pointerId);}catch{}
  if(st.phase!=='pending')suppressClickUntil=Date.now()+160;
  if(st.phase!=='drag')return;
  if(st.free){finishFreeDrag(st,cancel);return;}
  const ids=st.grid?[...st.grid.querySelectorAll('.hnTile')].map(el=>el.dataset.id):[];
  const moved=ids.join('|')!==st.originOrder.join('|');
  if(cancel||!moved){
    if(st.ghost)st.ghost.remove();
    if(moved)renderList();
    return;
  }
  landingUntil=Date.now()+600;
  const finish=()=>{
    landingUntil=0;
    if(commit(dd=>{
      const map=new Map(dd.items.map(i=>[i.id,i])),set=new Set(ids);
      if(ids.some(id=>!map.has(id)))throw Error('순서');
      let order;
      if(st.summary){
        const base=st.baseSort==='manual'?(dayManualOrder(dd)||dd.items).map(i=>i.id):st.baseSort==='number'?dd.items.slice().sort((a,b)=>Number(a.number)-Number(b.number)).map(i=>i.id):dd.items.map(i=>i.id);
        let k=0;order=base.map(id=>set.has(id)?ids[k++]:id);while(k<ids.length)order.push(ids[k++]);
      } else order=ids.slice();
      dd.manualOrder=order;
      /* V5.8.79: 매입정리(납품처별 판)에서 끌어 옮긴 순서도 빈칸 배치를 깨지 않도록 — 지금 쓰고 있는 칸 자리에 새 순서를 차례로 앉힌다 */
      if(st.summary){
        const cur=daySlotMap(dd)||{};
        const pool=[...new Set(Object.values(cur))].sort((a,b)=>a-b);
        const next={};let cursor=pool.length?pool[pool.length-1]+1:0,pi=0;
        const taken=new Set();
        for(const id of order){let slot;if(pi<pool.length&&!taken.has(pool[pi])){slot=pool[pi++];}else{while(taken.has(cursor)||pool.includes(cursor))cursor++;slot=cursor++;}taken.add(slot);next[id]=slot;}
        dd.slots=next;
      }
    })){
      clearUndoOnEdit();sort='manual';const sel=dlg.querySelector('#hnSort');if(sel)sel.value='manual';
      renderList();message('번호 순서 저장됨');
    } else renderList();
  };
  const g=st.ghost;if(!g){finish();return;}
  const r=st.source.getBoundingClientRect(),from=g.style.transform||'translate3d(0px,0px,0)';
  const anim=g.animate([{transform:from},{transform:`translate3d(${r.left}px,${r.top}px,0) scale(1)`}],{duration:140,easing:'cubic-bezier(0.2,0.8,0.2,1)',fill:'forwards'});
  let done=false;const land=()=>{if(done)return;done=true;g.remove();finish();};
  anim.finished.then(land,land);setTimeout(land,260);
}
dlg.addEventListener('pointerdown',e=>{
  const source=e.target.closest('.hnTile');if(!source||e.button!==0||drag||Date.now()<landingUntil)return;
  const box=source.getBoundingClientRect();
  drag={id:source.dataset.id,pointerId:e.pointerId,source,phase:'pending',x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,offsetX:e.clientX-box.left,offsetY:e.clientY-box.top};
  if(moveMode){startDrag();e.preventDefault();}else drag.timer=setTimeout(startDrag,240);
});
dlg.addEventListener('pointermove',e=>{
  if(!drag||drag.pointerId!==e.pointerId)return;drag.x=e.clientX;drag.y=e.clientY;
  if(drag.phase==='pending'){if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>9){clearTimeout(drag.timer);drag=null;}return;}
  if(drag.phase!=='drag')return;
  e.preventDefault();positionGhost(e.clientX,e.clientY);updateDragTarget();
});
dlg.addEventListener('touchmove',e=>{if(drag&&drag.phase==='drag')e.preventDefault();},{passive:false});
dlg.addEventListener('pointerup',e=>{if(drag&&drag.pointerId===e.pointerId)finishDrag();});
dlg.addEventListener('pointercancel',e=>{if(drag&&drag.pointerId===e.pointerId)finishDrag(true);});
dlg.addEventListener('contextmenu',e=>{if(e.target.closest('.hnTile'))e.preventDefault();});
dlg.addEventListener('close',()=>{finishDrag(true);moveMode=false;recordsOpen=false;legendOpen=false;resetOpen=false;resetConfirm=null;hideResetToast();});
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){locked=true;message('다른 화면에서 기록이 변경됐습니다. 다시 열어 주세요.',true);}});
function placeEntry(){
  const entry=document.getElementById('hnEntry');if(!entry)return;
  const cards=document.querySelector('#v5dash .v52cards'),launch=document.getElementById('hp648Launch');
  if(cards&&launch&&launch.parentElement===cards){
    /* V5.8.77: '오전 브리핑'(#hp713BriefLine)이 메뉴 카드와 매입수첩 사이에 있으면 그 바로 아래에 둔다 */
    const briefLine=document.getElementById('hp713BriefLine');
    const prev=(briefLine&&briefLine.parentElement===cards&&briefLine.previousElementSibling===launch)?briefLine:launch;
    if(entry.parentElement!==cards||entry.previousElementSibling!==prev)cards.insertBefore(entry,prev.nextSibling);
    return;
  }
  const menu=document.getElementById('v5menu');if(menu&&entry.nextElementSibling!==menu)menu.before(entry);
}
function mount() {
  if(document.getElementById('hnEntry')){placeEntry();return;}
  const menu=document.getElementById('v5menu');if(!menu)return;
  const button=document.createElement('button');button.type='button';button.id='hnEntry';
  button.innerHTML='<strong>매입수첩 <span aria-hidden="true">›</span></strong><small>중도매인 · 매참인 전용</small>';
  button.onclick=()=>{date=resumeDate();dlg.querySelector('#hnDate').value=date;clearView();sort=daySort(date);tab='candidates';recordsOpen=false;render();message(locked?'기록 확인이 필요합니다. 전체 백업 후 다시 열어 주세요.':'이 기기에 개인 저장 · 날짜별 기록',locked);dlg.showModal();requestAnimationFrame(fitBoard);};
  menu.before(button);placeEntry();
  document.addEventListener('DOMContentLoaded',placeEntry);
  window.addEventListener('load',placeEntry);
  [120,400,900,1800,3000].forEach(ms=>setTimeout(placeEntry,ms));
  const dash=document.getElementById('v5dash');if(dash)new MutationObserver(placeEntry).observe(dash,{childList:true});
  setInterval(()=>{if(document.body.getAttribute('data-hp-page')==='홈')placeEntry();},1500);
}
new ResizeObserver(fitBoard).observe(content);
window.addEventListener('resize',fitBoard);
mount();
})();
