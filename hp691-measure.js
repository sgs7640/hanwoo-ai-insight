/* HanwooPlus V5.8.86 · 사진 측정 실습 — 면적자(등심단면적) 격자에 실물 축산물품질평가원 면적자와 같은 굵은 기준선(1열 왼쪽·7열 오른쪽·10열 왼쪽(1~10행)·10열 오른쪽 · 1행 하단·10행 상단·15행 상단·11~15행 가로 구분) · 면적자 ↻ 손잡이 유지 · 등지방자는 녹색 ↻ 삭제, 오른손 그립·왼쪽 0~40mm 돋보기(2.35x) */
(()=>{
'use strict';
const D=document, $=s=>D.getElementById(s), field=$('hp654field'), bar=$('hp670ProfBar');
if(!field||!bar||$('hp691Measure'))return;
const css=D.createElement('style');css.textContent=
'#hp691Measure{box-sizing:border-box;width:100%;max-width:1200px;height:100dvh;max-height:100dvh;margin:auto;padding:12px;border:0;border-radius:14px;color:#18352a;background:#f5f8f6;overflow:auto;overscroll-behavior:contain;font:14px/1.4 system-ui,sans-serif}#hp691Measure[open]{display:flex;flex-direction:column;gap:8px}#hp691Measure::backdrop{background:#0009}#hp691Measure *{box-sizing:border-box}#hp691Measure [hidden]{display:none!important}#hp691Measure h2{margin:0;font-size:20px;line-height:1.2}#hp691Measure p{margin:0;font-size:12px;color:#53665a}#hp691Measure button,#hp691Measure select,#hp691Measure input:not([type=range]){font:inherit;min-height:36px;margin:0;border:1px solid #c8d8cc;border-radius:8px;background:#fff;color:#174c36;padding:6px 8px}#hp691Measure button{font-weight:700;cursor:pointer;font-size:13px;padding:6px 6px}#hp691Measure button[aria-pressed=true],#hp691Measure button.hp691primary{background:#176147;color:white;border-color:#176147}#hp691Measure button:disabled{opacity:.45;cursor:default}#hp691Measure .hp691row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;flex:none}#hp691Measure .hp691row>*{min-width:0}#hp691Measure .hp691head{justify-content:space-between}#hp691Measure .hp691stage{position:relative;flex:none;width:100%;min-height:0;height:auto;aspect-ratio:1;border:1px solid #cbd9ce;background:#e9eee9;border-radius:10px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}#hp691Measure .hp691stage svg{width:100%;height:100%;display:block;touch-action:none;max-width:none;max-height:none}#hp691Measure strong{font-variant-numeric:tabular-nums}#hp691Measure .hp691status{color:#3f5d4d;background:#eaf3ee;border-radius:8px;padding:6px 8px;font-size:11.5px;line-height:1.35}#hp691Measure .hp691result{background:#fff;border-radius:9px;padding:7px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}#hp691Measure .hp691result strong{font-size:27px;font-weight:800;color:#176147;min-width:64px;min-height:42px;border:2px solid #b8cfc1;border-radius:8px;padding:2px 8px;text-align:center}#hp691Measure #hp691Label,#hp691Measure #hp691Unit{font-size:21px;font-weight:800}#hp691Measure #hp691ResultNote{flex-basis:100%;font-size:11px;color:#53665a}#hp691Measure .hp691fill{flex:1}#hp691Measure .hp691small{font-size:12px}#hp691Measure .hp691file{max-width:100%;width:100%;font-size:12px}#hp691Measure .hp691stage .hp691tool{cursor:grab}#hp691Measure .hp691stage .hp691tool:active{cursor:grabbing}#hp691Measure #hp691Handle{cursor:grab}#hp691Measure #hp691Handle:active{cursor:grabbing}@media(min-width:760px){#hp691Measure{height:94dvh;max-height:94dvh;}#hp691Measure .hp691stage{min-height:0}}';
css.textContent+='#hp691Measure #hp691Loupe,#hp691Measure #hp691Loupe *{pointer-events:none!important}#hp691Measure #hp691Loupe [data-loupe-close],#hp691Measure #hp691Loupe [data-loupe-close] *{pointer-events:all!important;cursor:pointer}';D.head.append(css);
const dlg=D.createElement('dialog');dlg.id='hp691Measure';dlg.dataset.swipeIgnore='true';dlg.setAttribute('aria-label','사진 측정 실습');dlg.innerHTML='<div class="hp691row hp691head"><h2>사진 측정 실습</h2><button type="button" id="hp691Archive">보관함</button><button type="button" id="hp691Close">닫기</button></div>'+
'<div class="hp691row"><button type="button" id="hp691Area" aria-pressed="true">등심단면적</button><button type="button" id="hp691Fat" aria-pressed="false">등지방두께</button><label class="hp691fill hp691small">등심 사진<input class="hp691file" id="hp691File" type="file" accept="image/*" aria-label="등심 사진 선택"></label></div>'+
'<div class="hp691row" id="hp691Samples"><label class="hp691fill hp691small">기본 실습 사진 <select id="hp691Sample" aria-label="기본 실습 사진 7장" style="width:100%"><option value="">사진 선택 (7장)</option></select></label><button type="button" id="hp691Prev" aria-label="이전 실습 사진">‹ 이전</button><button type="button" id="hp691Next" aria-label="다음 실습 사진">다음 ›</button><button type="button" id="hp691Random">무작위</button></div>'+
'<p id="hp691Status" class="hp691status" role="status">면적자를 손가락으로 끌어 옮기고, 위쪽 ↻ 손잡이·두 손가락으로 돌려 맞추세요. 격자 칸을 누르면 선택됩니다.</p>'+
'<div class="hp691stage" id="hp691Stage"><svg id="hp691Svg" role="img" aria-label="측정 사진 및 디지털 장비" viewBox="0 0 220 220" preserveAspectRatio="xMidYMid meet"><defs><clipPath id="hp691LoupeClip" clipPathUnits="userSpaceOnUse"><rect id="hp691LoupeClipRect" x="0" y="0" width="10" height="10" rx="0"/></clipPath><filter id="hp691LoupeShadow" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow id="hp691LoupeShadowEl" dx="0" dy="6" stdDeviation="8" flood-color="#123a2b" flood-opacity=".3"/></filter></defs><rect id="hp691Bg" fill="#e9eee9" width="220" height="220"/><image id="hp691Photo" visibility="hidden" x="0" y="0"/><g id="hp691Tool" class="hp691tool"></g><g id="hp691Points" pointer-events="none"></g><g id="hp691Loupe" pointer-events="none"></g><g id="hp691Handle"></g></svg></div>'+
'<div class="hp691row"><button type="button" id="hp691Reset">장비 원위치</button><button type="button" id="hp691Clear">선택 지우기</button><button type="button" id="hp691DeleteLine" hidden>라인 삭제</button></div>'+
'<div class="hp691result"><span id="hp691Label">등심단면적</span><strong id="hp691Value">—</strong><span id="hp691Unit">cm²</span><span id="hp691ResultNote"></span><label class="hp691small">판정값 <input id="hp691Manual" type="number" min="1" max="999" placeholder="직접 입력" style="width:90px" inputmode="numeric"></label></div>'+
'<div class="hp691row"><label>기록표 <select id="hp691Row" aria-label="기록표 두수"></select></label><button type="button" id="hp691Apply" class="hp691primary" disabled>저장 + 기록표 반영</button><button type="button" id="hp691Save" disabled>별도 저장</button><p id="hp691ApplyMsg" role="status"></p></div><div class="hp691row"><label class="hp691fill">실습 메모 <input id="hp691Memo" type="text" maxlength="100" placeholder="예: 1차 실습" style="width:100%"></label></div>'+
'<p>사진·보관함은 현재 기기 브라우저에 저장됩니다. 다른 기기로 자동 동기화되지 않으며, 브라우저 데이터를 삭제하면 사라질 수 있습니다. 원근 왜곡은 보정되지 않으며 실습용입니다. 모의 격자 수는 연습용이며 실제 등급 판정값은 판정값에 직접 입력하세요.</p>';
D.body.append(dlg);
const launch=D.createElement('button');launch.id='hp691Launch';launch.type='button';launch.textContent='사진 측정';launch.style.background='#fff3cc';launch.style.color='#765407';bar.append(launch);
const svg=$('hp691Svg'), tool=$('hp691Tool'), points=$('hp691Points'), photo=$('hp691Photo'), bg=$('hp691Bg'), status=$('hp691Status'), NS='http://www.w3.org/2000/svg';
const handleG=$('hp691Handle'), loupeG=$('hp691Loupe'), loupeClipRect=$('hp691LoupeClipRect'),loupeShadow=$('hp691LoupeShadowEl');
const rowSel=$('hp691Row');const noRow=D.createElement('option');noRow.value='';noRow.textContent='미연결';rowSel.append(noRow);for(let i=0;i<20;i++){const op=D.createElement('option');op.value=i;op.textContent=(i+1)+'두';rowSel.append(op)}
const S={blob:null,fileName:'',sampleId:'',savedId:null,kind:'area',mode:'move',photo:false,w:220,h:220,pxmm:1,cal:false,x:110,y:110,angle:0,opacity:.55,zoom:1,viewX:0,viewY:0,cells:new Set(),marks:[],calPoints:[],url:null,drag:null,mm:100,loupeActive:false,fatTouched:false,loupeDismissed:false,rotating:false,pinch:null};
// Initial visual practice geometry in the 1536×1536 supplied samples; not a physical calibration or grading answer.
const sampleGeometry={"0457":[828,683,7.76],"0464":[740,768,8.17],"0460":[781,610,7.54],"0463":[756,842,8.18],"0462":[816,748,7.47],"0461":[851,837,6.68],"0458":[780,724,7.95]};
const samples=['0457','0464','0460','0463','0462','0461','0458'].map((id,i)=>({id,label:'실습 '+String(i+1).padStart(2,'0')+' · '+id,file:'assets/practice/20240904-'+id+'.webp'}));
function isPreview(){return S.photo&&!S.cal&&S.kind==='area'&&Object.prototype.hasOwnProperty.call(sampleGeometry,S.sampleId)}
function hint(){return S.kind==='area'?'면적자를 손가락으로 끌어 옮기고, 위쪽 ↻ 손잡이·두 손가락으로 돌려 맞추세요. 격자 칸을 누르면 선택됩니다.':'자가 왼쪽 끝을 축으로 오른쪽 끝을 잡아 돌리고, 몸통을 끌어 옮기세요. 자를 움직이면 왼쪽 0~40mm가 돋보기로 확대됩니다. 두 지점을 누르면 두께를 잽니다.'}
function sampleInstruction(){const item=samples.find(i=>i.id===S.sampleId);return (item?item.label+' · ':'')+hint()}
const sampleSel=$('hp691Sample');
for(const item of samples){const op=D.createElement('option');op.value=item.id;op.textContent=item.label;sampleSel.append(op)}
let loadRequest=0;
function photoPending(pending){for(const id of ['hp691Sample','hp691Prev','hp691Next','hp691Random','hp691File'])$(id).disabled=pending;}
function cancelPhotoLoad(){loadRequest++;photoPending(false);sampleSel.value=S.sampleId;}
const el=(name,attrs,parent=tool)=>{const n=D.createElementNS(NS,name);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));parent.append(n);return n};
const line=(x1,y1,x2,y2,width=.18,stroke='#17252a',parent=tool)=>el('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-linecap':'square'},parent);
const txt=(x,y,t,size=4,fill='#17252a',parent=tool)=>{const n=el('text',{x,y,'font-size':size,fill,'text-anchor':'middle','dominant-baseline':'middle','font-family':'Georgia, serif',stroke:'none','stroke-width':'0'},parent);n.textContent=t;return n};
function areaShape(){
  // Clear acrylic: retain the actual ruler shape and orientation, with thin black hairlines.
  // V5.8.86: 실물 축산물품질평가원 면적자(굵은 기준선)처럼 — 일반 1cm 격자선 .62px 대비 2.58배(1.6px) 굵고 진한 기준선.
  // 굵은 선: 세로 1열 왼쪽(x10) · 7열 오른쪽(x80) · 10열 왼쪽(x100, 10~1행만) · 10열 오른쪽(x110) / 가로 15행 상단(y10) · 11~14행 구분(y20~50) · 10행 상단(y60) · 1행 하단(y160)
  const GRID_W=.62,MAJOR_W=1.6;
  const aLine=(x1,y1,x2,y2,major=false)=>{const n=el('line',{x1,y1,x2,y2,stroke:'#000','stroke-width':major?MAJOR_W:GRID_W,'vector-effect':'non-scaling-stroke','stroke-linecap':'square'});if(major)n.setAttribute('data-major','1');return n};
  const aText=(x,y,t,size=4)=>{const n=txt(x,y,t,size,'#000');n.setAttribute('stroke','none');n.setAttribute('stroke-width','0');return n};
  el('path',{d:'M-3 -2 H123 V161 L110 173 H10 L-3 161 Z',fill:'transparent',stroke:'#000','stroke-width':'.65','vector-effect':'non-scaling-stroke'});
  for(let i=0;i<=12;i++){const x=i*10;aLine(x,10,x,(i===0||i===12)?160:170)}
  for(let j=0;j<=16;j++){const y=10+j*10;aLine(j===16?10:0,y,j===16?110:120,y)}
  aLine(0,160,10,170);aLine(120,160,110,170);
  aLine(10,10,10,160,true);aLine(80,10,80,160,true);aLine(110,10,110,160,true);
  aLine(100,60,100,160,true);aLine(10,10,110,10,true);aLine(10,160,110,160,true);
  for(let j=1;j<=5;j++)aLine(10,10+j*10,110,10+j*10,true);
  for(let i=0;i<=120;i++){aLine(i,0,i,i%10===0?6.0:i%5===0?4.7:3.1);if(i%10===0)aText(i,8.2,i/10,2.6)}
  for(let r=0;r<16;r++)for(let c=0;c<12;c++){
    if(r===15&&(c===0||c>=8))continue;
    const k=r*12+c,x=5+c*10,y=15+r*10;let label='';
    if(c===1&&r<15)label=String(15-r);
    else if(r===14&&c>=2&&c<=10)label=String(c);
    else if(r<=5&&c===7)label=String((15-r)*7);
    else if(r<=5&&c===10)label=String((15-r)*10);
    else if(r===5&&c===8)label='80';
    else if(r===5&&c===9)label='90';
    if(S.cells.has(k))el('rect',{x:x-4.7,y:y-4.7,width:9.4,height:9.4,fill:'#10a963','fill-opacity':'.48',stroke:'#06703f','stroke-width':'.3','pointer-events':'none'});
    if(label)aText(x,y,label,4.2);
    else el('circle',{cx:x,cy:y,r:.20,fill:'#000',stroke:'none'});
    // Transparent hit target must never inherit the app's general SVG outline.
    el('rect',{x:x-5,y:y-5,width:10,height:10,fill:'transparent',stroke:'none','stroke-width':'0','data-cell':k});
  }
  aText(94.5,165,'축산물품질평가원',3.4);
}
// Keep tick spacing unchanged: shorten the original 182 mm drawing by 60%.
const FAT_LENGTH=72.8,FAT_CENTER=FAT_LENGTH/2;
// Loupe window on the ruler's left 0~40 mm: local ruler units are mm (ticks 0..60), 3 mm margin left/right, 5 mm above/below the 15 mm-tall ruler body, centred on 20 mm at 2.35x.
const FAT_LOUPE={x0:-3,x1:43,y0:-5,y1:20,fx:20,fy:7.5,mag:2.35};
// Right-hand grip: the ruler body up to 38 mm is dragged to move; the rounded right end from 38 mm on is held to turn around the left 0 mm tip.
const FAT_GRIP_X=38;
function fatShape(){
 el('path',{d:'M0 0 H65.3 Q72.8 0 72.8 7.5 Q72.8 15 65.3 15 H0 Z',fill:'#d1dce3','fill-opacity':'.7',stroke:'#263846','stroke-width':'.4'});
 for(let i=0;i<=60;i++){
  line(i,0,i,i%10===0?5.4:i%5===0?4.2:2.9,i%10===0?.38:.25,'#000');
  line(i,15,i,i%10===0?9.6:i%5===0?10.8:12.1,i%10===0?.38:.25,'#000');
  if(i%10===0){const n=txt(i||1.2,7.5,i,3.3,'#000');n.setAttribute('font-weight','800');}
 }
 txt(66,7.5,'mm',2.5,'#000');
 // Very faint grip grooves on the rounded right end — shows where the right hand holds to turn; no loud green circle.
 [[68.4,1.7,13.3],[69.8,2.3,12.7],[71.2,3.8,11.2]].forEach(([gx,y1,y2])=>el('line',{x1:gx,y1,x2:gx,y2,stroke:'#1f3b52','stroke-width':'.55','stroke-opacity':'.34','stroke-linecap':'round'}));
 // Generous invisible hit area for grabbing the right end (38 mm ~ tip, 7 mm above/below the ruler).
 el('rect',{x:FAT_GRIP_X,y:-7,width:73.6-FAT_GRIP_X,height:29,fill:'transparent',stroke:'none','stroke-width':'0','data-grip':'1'});
}
function count(){return S.cells.size}
function value(){
 if(!S.photo||!S.cal)return null;
 if(S.kind==='area')return count()>0?count():null;
 if(S.marks.length!==2)return null;
 return Math.round(Math.hypot(S.marks[1].x-S.marks[0].x,S.marks[1].y-S.marks[0].y)/S.pxmm);
}
function mockValue(){
 if(S.kind==='area')return count()?count():null;
 if(S.marks.length!==2)return null;
 return Math.round(Math.hypot(S.marks[1].x-S.marks[0].x,S.marks[1].y-S.marks[0].y)/S.pxmm);
}
function refresh(){
 const v=value(),manual=$('hp691Manual'),n=manual.value===''?NaN:Number(manual.value),max=S.kind==='area'?999:99;
 const shown=S.cal?v:mockValue();
 $('hp691Value').textContent=shown===null?'—':String(shown);
 $('hp691Label').textContent=S.kind==='area'?'등심단면적':'등지방두께';
 $('hp691Unit').textContent=S.kind==='area'?'cm²':'mm';
 $('hp691ResultNote').textContent=S.cal?'':(S.kind==='area'?'실습 추정 · 격자 1칸을 1cm²로 가정합니다.':'실습 추정 · 사진의 실제 길이 보정 전입니다.');
 $('hp691DeleteLine').hidden=S.kind!=='fat';
 $('hp691DeleteLine').disabled=!S.marks.length;
 $('hp691Manual').max=max;
 $('hp691Save').disabled=!S.photo||!S.blob;
 const okManual=Number.isInteger(n)&&n>=1&&n<=max;
 const okAuto=manual.value===''&&v!==null&&v>=1&&v<=max;
 $('hp691Apply').disabled=rowSel.value===''||!S.photo||!(okManual||okAuto);
 $('hp691Area').setAttribute('aria-pressed',String(S.kind==='area'));
 $('hp691Fat').setAttribute('aria-pressed',String(S.kind==='fat'));
}
function drawMarks(){
 points.replaceChildren();
 const a=S.kind==='fat'?S.marks:[];
 const u=userUnit();
 if(a.length===2)line(a[0].x,a[0].y,a[1].x,a[1].y,2.2*u,'#f4bb16',points);
 a.forEach(p=>{el('circle',{cx:p.x,cy:p.y,r:5*u,fill:'#f4bb16',stroke:'#202629','stroke-width':1.2*u},points)});
}
function userUnit(){const m=svg.getScreenCTM();return m?1/Math.hypot(m.a,m.b):S.w/S.zoom/360}
function drawHandle(){
 handleG.replaceChildren();
 // Backfat ruler has no green ↻ handle: it is held and turned by its right end. Only the ribeye area ruler keeps the handle.
 if(!S.photo||S.kind!=='area'){return}
 const u=userUnit(),vw=S.w,vh=S.h;
 const center=S.kind==='area'?[60,85]:[FAT_CENTER,7.5],topY=S.kind==='area'?-2:0;
 const rad=S.angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
 const dy=(topY-center[1])*S.pxmm;
 const tx=S.x-dy*sin,ty=S.y+dy*cos;
 const ox=sin,oy=-cos;
 const R=17*u,gap=22*u;
 let hx=tx+ox*(R+gap),hy=ty+oy*(R+gap);
 hx=Math.max(S.viewX+R+3*u,Math.min(S.viewX+vw-R-3*u,hx));
 hy=Math.max(S.viewY+R+3*u,Math.min(S.viewY+vh-R-3*u,hy));
 el('line',{x1:tx,y1:ty,x2:hx,y2:hy,stroke:'#176147','stroke-width':1.6*u,'stroke-linecap':'round'},handleG);
 el('circle',{cx:hx,cy:hy,r:R*1.55,fill:'rgba(0,0,0,0)',stroke:'none','data-handle':'1','pointer-events':'all'},handleG);
 el('circle',{cx:hx,cy:hy,r:R,fill:'#176147',stroke:'#fff','stroke-width':2*u,'data-handle':'1'},handleG);
 const t=el('text',{x:hx,y:hy,'font-size':20*u,fill:'#fff','text-anchor':'middle','dominant-baseline':'central','font-family':'system-ui,sans-serif','pointer-events':'none'},handleG);t.textContent='↻';
 if(S.rotating){
  const ty2=(hy-R-12*u>S.viewY+12*u)?hy-R-10*u:hy+R+15*u;
  const tip=el('text',{x:hx,y:ty2,'font-size':12*u,fill:'#174c36','text-anchor':'middle','dominant-baseline':'central','font-family':'system-ui,sans-serif','font-weight':'700','stroke':'#fff','stroke-width':3*u,'paint-order':'stroke','pointer-events':'none'},handleG);
  tip.textContent=Math.round(S.angle)+'°';
 }
}
function loupeUser(lx,ly){
 // Ruler local mm -> photo user coords (same transform chain as #hp691Tool).
 const r=S.angle*Math.PI/180,dx=(lx-FAT_CENTER)*S.pxmm,dy=(ly-7.5)*S.pxmm;
 return {x:S.x+dx*Math.cos(r)-dy*Math.sin(r),y:S.y+dx*Math.sin(r)+dy*Math.cos(r)};
}
function fatPivotUser(){
 // Left 0 mm measuring tip (ruler local 0, 7.5) in photo coordinates — the fixed axis while the right grip is turned.
 const r=S.angle*Math.PI/180,dx=-FAT_CENTER*S.pxmm;
 return {x:S.x+dx*Math.cos(r),y:S.y+dx*Math.sin(r)};
}
function fatLoupeVisible(){
 // Stays after the finger lifts while the ruler has been taken out of its rest position and its 0 mm tip is on/next to the photo measurement area.
 // Hidden only in the 장비 원위치 state, outside the photo, or when the small × on the lens was pressed (moving the ruler again brings it back).
 if(S.kind!=='fat'||!S.photo||!S.url||S.loupeDismissed||!S.fatTouched)return false;
 const p=fatPivotUser(),m=Math.min(S.w,S.h)*0.04;
 return p.x>=-m&&p.y>=-m&&p.x<=S.w+m&&p.y<=S.h+m;
}
function rectGap(px,py,rx,ry,w,h){const dx=Math.max(rx-px,0,px-(rx+w)),dy=Math.max(ry-py,0,py-(ry+h));return Math.hypot(dx,dy)}
function drawLoupe(){
 loupeG.replaceChildren();
 if(!fatLoupeVisible())return;
 const u=userUnit(),sw=S.w,sh=S.h;
 // Source window (0~40 mm + margin) shown at ~2.35x of the 1x view; lens shrinks only if it cannot fit the canvas.
 const spanW=(FAT_LOUPE.x1-FAT_LOUPE.x0)*S.pxmm*FAT_LOUPE.mag,spanH=(FAT_LOUPE.y1-FAT_LOUPE.y0)*S.pxmm*FAT_LOUPE.mag;
 const k=Math.min(1,(sw-20*u)/spanW,(sh-20*u)/spanH),lw=spanW*k,lh=spanH*k,m=FAT_LOUPE.mag*k,margin=10*u;
 const focus=loupeUser(FAT_LOUPE.fx,FAT_LOUPE.fy),left=loupeUser(0,7.5),right=loupeUser(40,7.5),grip=loupeUser(60,7.5);
 const fingers=[...pts.values()];
 // Auto corner: farthest from the finger and from the ruler's 0~40 mm span (and the right grip), so the lens hides neither the reading nor the hand.
 const cand=[[margin,margin],[sw-lw-margin,margin],[margin,sh-lh-margin],[sw-lw-margin,sh-lh-margin]];
 let best=null;
 for(const [cx,cy] of cand){
  const dRegion=Math.min(rectGap(focus.x,focus.y,cx,cy,lw,lh),rectGap(left.x,left.y,cx,cy,lw,lh),rectGap(right.x,right.y,cx,cy,lw,lh),rectGap(grip.x,grip.y,cx,cy,lw,lh));
  let dFinger=Infinity;
  for(const f of fingers)dFinger=Math.min(dFinger,rectGap(f.x,f.y,cx,cy,lw,lh));
  if(!isFinite(dFinger))dFinger=Math.hypot(cx+lw/2-S.x,cy+lh/2-S.y);
  const score=2*Math.min(dFinger,dRegion)+.35*(dFinger+dRegion)+.001*(Math.abs(cx+lw/2-focus.x)+Math.abs(cy+lh/2-focus.y));
  if(!best||score>best.score)best={x:cx,y:cy,score};
 }
 const lx=best.x,ly=best.y,cx=lx+lw/2,cy=ly+lh/2,rx=Math.min(14*u,lh/4);
 ['x','y','width','height','rx'].forEach((a,idx)=>loupeClipRect.setAttribute(a,String([lx,ly,lw,lh,rx][idx])));
 if(loupeShadow){loupeShadow.setAttribute('dy',(1.5*u).toFixed(2));loupeShadow.setAttribute('stdDeviation',(2.4*u).toFixed(2));}
 el('rect',{x:lx,y:ly,width:lw,height:lh,rx,fill:'#e9eee9',filter:'url(#hp691LoupeShadow)'},loupeG);
 const g=el('g',{'clip-path':'url(#hp691LoupeClip)'},loupeG);
 el('rect',{x:lx,y:ly,width:lw,height:lh,fill:'#e9eee9'},g);
 // Same coordinate system as the main canvas: photo + ruler + marks, scaled m around the 0~40 mm centre (ruler drawn level inside the lens).
 const detail=el('g',{transform:'translate('+cx+' '+cy+') rotate('+(-S.angle)+') scale('+m+') translate('+(-focus.x)+' '+(-focus.y)+')'},g);
 el('image',{href:S.url,x:0,y:0,width:S.w,height:S.h,preserveAspectRatio:'xMidYMid meet'},detail);
 el('use',{href:'#hp691Tool'},detail);
 el('use',{href:'#hp691Points'},detail);
 el('line',{x1:cx-6*u,y1:cy,x2:cx+6*u,y2:cy,stroke:'#0B6B53','stroke-width':1*u,'stroke-opacity':'.5','stroke-linecap':'round'},loupeG);
 el('line',{x1:cx,y1:cy-6*u,x2:cx,y2:cy+6*u,stroke:'#0B6B53','stroke-width':1*u,'stroke-opacity':'.5','stroke-linecap':'round'},loupeG);
 el('rect',{x:lx,y:ly,width:lw,height:lh,rx,fill:'none',stroke:'#0B6B53','stroke-width':1.4*u},loupeG);
 const tagY=ly+lh+15*u<sh-2*u?ly+lh+15*u:ly-11*u;
 const tag=el('text',{x:cx,y:tagY,'font-size':11*u,fill:'#0B4F3C','text-anchor':'middle','dominant-baseline':'central','font-family':'system-ui,sans-serif','font-weight':'800',stroke:'#fff','stroke-width':3*u,'paint-order':'stroke'},loupeG);
 tag.textContent='0~40mm 돋보기';
 // Tiny × at the lens top-right: closes the loupe until the ruler is touched again.
 const bx=lx+lw-11.5*u,by=ly+11.5*u,rb=7.5*u;
 const cg=el('g',{'data-loupe-close':'1'},loupeG);
 el('circle',{cx:bx,cy:by,r:rb*1.7,fill:'rgba(255,255,255,0)','pointer-events':'all'},cg);
 el('circle',{cx:bx,cy:by,r:rb,fill:'#fff','fill-opacity':'.9',stroke:'#0B6B53','stroke-width':1*u,'stroke-opacity':'.45'},cg);
 el('line',{x1:bx-rb*.36,y1:by-rb*.36,x2:bx+rb*.36,y2:by+rb*.36,stroke:'#0B4F3C','stroke-width':1.2*u,'stroke-linecap':'round','stroke-opacity':'.8'},cg);
 el('line',{x1:bx+rb*.36,y1:by-rb*.36,x2:bx-rb*.36,y2:by+rb*.36,stroke:'#0B4F3C','stroke-width':1.2*u,'stroke-linecap':'round','stroke-opacity':'.8'},cg);
}
function draw(){
 $('hp691Stage').style.aspectRatio=S.w+' / '+S.h;
 tool.replaceChildren(); if(S.kind==='area')areaShape();else fatShape();
 const center=S.kind==='area'?[60,85]:[FAT_CENTER,7.5];
 tool.setAttribute('transform','translate('+S.x+' '+S.y+') rotate('+S.angle+') scale('+S.pxmm+') translate('+(-center[0])+' '+(-center[1])+')');
 tool.setAttribute('opacity',S.opacity);
 tool.style.pointerEvents='auto';
 svg.setAttribute('viewBox','0 0 '+S.w+' '+S.h);
 bg.setAttribute('width',S.w);bg.setAttribute('height',S.h);
 drawMarks();drawHandle();drawLoupe();refresh();
}
function resetTool(){
 S.x=S.w/2;S.y=S.h/2;S.angle=0;S.opacity=S.kind==='area'?.55:1;
 if(S.photo&&!S.cal){
  if(isPreview()){const [cx,cy,scale]=sampleGeometry[S.sampleId];S.x=cx*S.w/1536;S.y=cy*S.h/1536;S.pxmm=scale*Math.min(S.w,S.h)/1536}
  else S.pxmm=Math.min(S.w,S.h)/200;
 }
 S.zoom=1;S.viewX=0;S.viewY=0;S.fatTouched=false;S.loupeDismissed=false;S.loupeActive=false;S.rotating=false;
}
function message(t){status.textContent=t}
function switchTool(kind){S.kind=kind;S.mode='move';S.cells.clear();S.marks=[];S.calPoints=[];S.drag=null;S.pinch=null;S.loupeActive=false;S.fatTouched=false;S.loupeDismissed=false;S.rotating=false;pts.clear();$('hp691Manual').value='';$('hp691ApplyMsg').textContent='';resetTool();
 if(S.photo)message(hint());
 draw();}
function photoPoint(e){const m=svg.getScreenCTM();if(!m)return null;const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(m.inverse())}
function onPhoto(p){return p&&p.x>=0&&p.x<=S.w&&p.y>=0&&p.y<=S.h}
function hasPracticeChanges(){return S.photo&&(S.cal||S.cells.size||S.marks.length||$('hp691Manual').value||$('hp691Memo').value)}
function confirmPhotoChange(){return !hasPracticeChanges()||window.confirm('다른 사진으로 바꾸면 현재 측정 화면이 초기화됩니다. 저장한 보관함 기록과 20두 기록표는 유지됩니다. 사진을 바꿀까요?')}
function loadPhoto(blob,name,sampleId,request){
 return new Promise((resolve,reject)=>{
 const url=URL.createObjectURL(blob),im=new Image();
 im.onload=()=>{
  if(request!==loadRequest){URL.revokeObjectURL(url);resolve(false);return}
  if(S.url)URL.revokeObjectURL(S.url);
  S.url=url;S.blob=blob;S.fileName=name;S.sampleId=sampleId||'';S.savedId=null;$('hp691Memo').value='';S.w=im.naturalWidth;S.h=im.naturalHeight;S.photo=true;S.cal=false;S.pxmm=Math.min(S.w,S.h)/200;
  sampleSel.value=S.sampleId;
  photo.setAttribute('href',url);photo.setAttribute('visibility','visible');photo.setAttribute('width',S.w);photo.setAttribute('height',S.h);
  switchTool(S.kind);
  message(sampleInstruction());
  resolve(true);
 };
 im.onerror=()=>{URL.revokeObjectURL(url);reject(Error('사진을 열 수 없습니다.'))};
 im.src=url;
 });
}
async function chooseSample(id,ask=true){
 const item=samples.find(i=>i.id===id);if(!item){sampleSel.value=S.sampleId;return}
 if(ask&&!confirmPhotoChange()){sampleSel.value=S.sampleId;return}
 const request=++loadRequest;photoPending(true);sampleSel.value=id;message(item.label+' 사진 불러오는 중…');
 try{
  const res=await fetch(item.file);if(!res.ok)throw Error('사진 불러오기 실패');
  const blob=await res.blob();if(!blob.type.startsWith('image/'))throw Error('사진 형식 오류');
  if(request!==loadRequest)return;
  if(await loadPhoto(blob,'0513_20240904_'+id+'.webp',id,request)){$('hp691File').value='';rowSel.value='';refresh()}
 }catch(e){if(request===loadRequest){sampleSel.value=S.sampleId;message('기본 사진을 불러오지 못했습니다. 연결 상태를 확인하고 다시 선택하세요. 직접 사진 선택도 가능합니다.')}}
 finally{if(request===loadRequest)photoPending(false)}
}
sampleSel.onchange=()=>chooseSample(sampleSel.value);
function moveSample(step){const current=samples.findIndex(x=>x.id===S.sampleId),next=current<0?(step>0?0:samples.length-1):(current+step+samples.length)%samples.length;chooseSample(samples[next].id)}
$('hp691Prev').onclick=()=>moveSample(-1);$('hp691Next').onclick=()=>moveSample(1);
$('hp691Random').onclick=()=>{const available=samples.filter(x=>x.id!==S.sampleId);chooseSample(available[Math.floor(Math.random()*available.length)].id)};
$('hp691File').addEventListener('change',async()=>{
 const f=$('hp691File').files[0];if(!f)return;
 if(!f.type.startsWith('image/')||f.size>35*1024*1024){message('이미지 파일(35MB 이하)을 선택해 주세요.');$('hp691File').value='';return}
 if(!confirmPhotoChange()){$('hp691File').value='';return}
 const request=++loadRequest;photoPending(true);
 try{await loadPhoto(f,f.name,'',request)}
 catch(e){if(request===loadRequest)message('사진을 열 수 없습니다. 이미지 파일로 다시 선택해 주세요.')}
 finally{if(request===loadRequest)photoPending(false)}
});
$('hp691Area').onclick=()=>switchTool('area');$('hp691Fat').onclick=()=>switchTool('fat');
$('hp691Manual').oninput=refresh;rowSel.onchange=refresh;
$('hp691Reset').onclick=()=>{S.cells.clear();S.marks=[];$('hp691Manual').value='';resetTool();message(hint());draw()};
$('hp691Clear').onclick=()=>{S.cells.clear();S.marks=[];$('hp691Manual').value='';draw()};
$('hp691DeleteLine').onclick=()=>{S.marks=[];draw()};
const pts=new Map();
function normAngle(a){a=((a+180)%360+360)%360-180;return a===-180?180:a}
function toolLocal(p){
 // Photo user coords -> ruler local mm (same chain as #hp691Tool transform).
 const r=S.angle*Math.PI/180,dx=p.x-S.x,dy=p.y-S.y,cx=S.kind==='area'?60:FAT_CENTER,cy=S.kind==='area'?85:7.5;
 return {x:(dx*Math.cos(r)+dy*Math.sin(r))/S.pxmm+cx,y:(-dx*Math.sin(r)+dy*Math.cos(r))/S.pxmm+cy};
}
svg.addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.pointerType==='mouse')return;const p=photoPoint(e);if(!p)return;
 // Tiny × on the loupe: dismiss it; touching the ruler again brings it back.
 const closer=e.target&&e.target.closest?e.target.closest('[data-loupe-close]'):null;
 if(closer&&S.kind==='fat'){S.loupeDismissed=true;S.loupeActive=false;e.preventDefault();draw();return}
 try{svg.setPointerCapture(e.pointerId)}catch(_){}
 pts.set(e.pointerId,{x:p.x,y:p.y,cx:e.clientX,cy:e.clientY});
 if(pts.size===1){
  const t=e.target,onHandle=!!(t&&t.closest&&t.closest('[data-handle]'));
  if(onHandle){S.drag={type:'rotate',id:e.pointerId,a0:Math.atan2(p.y-S.y,p.x-S.x),angle0:S.angle,moved:false};}
  else{
   const onTool=!!(t&&tool.contains&&tool.contains(t));
   const local=onTool&&S.kind==='fat'?toolLocal(p):null;
   if(local&&local.x>=FAT_GRIP_X){
    // Right hand holds the rounded right end and turns the ruler around its fixed left 0 mm tip.
    const pv=fatPivotUser();
    S.drag={type:'rotate',id:e.pointerId,a0:Math.atan2(p.y-pv.y,p.x-pv.x),angle0:S.angle,moved:false,pivot:pv};
   }else{
    S.drag={type:onTool?'move':'pan',id:e.pointerId,x:p.x,y:p.y,sx:S.x,sy:S.y,cx:e.clientX,cy:e.clientY,cx0:e.clientX,cy0:e.clientY,moved:false,target:t};
   }
  }
  // Backfat loupe shows as soon as the ruler is taken by its body (move) or right end (turn) and then stays while the 0 mm tip is on the photo.
  if(S.kind==='fat'&&(S.drag.type==='move'||S.drag.type==='rotate')){S.fatTouched=true;S.loupeDismissed=false;S.loupeActive=true}
  S.rotating=onHandle;e.preventDefault();draw();return;
 }
 if(pts.size===2){
  S.drag=null;S.rotating=false;if(S.kind==='fat'){S.fatTouched=true;S.loupeDismissed=false;S.loupeActive=true}
  const a=[...pts.values()];
  S.pinch={a0:Math.atan2(a[1].cy-a[0].cy,a[1].cx-a[0].cx),angle0:S.angle};
  e.preventDefault();draw();
 }
});
svg.addEventListener('pointermove',e=>{
 if(!pts.has(e.pointerId))return;const p=photoPoint(e);if(!p)return;
 pts.set(e.pointerId,{x:p.x,y:p.y,cx:e.clientX,cy:e.clientY});
 if(S.pinch&&pts.size>=2){
  const a=[...pts.values()],ang=Math.atan2(a[1].cy-a[0].cy,a[1].cx-a[0].cx);
  const nextAngle=normAngle(S.pinch.angle0+normAngle((ang-S.pinch.a0)*180/Math.PI));
  if(Math.abs(nextAngle-S.angle)>0.01){S.angle=Math.round(nextAngle*10)/10;if(S.cells.size)S.cells.clear();}
  draw();return;
 }
 const d=S.drag;if(!d||d.id!==e.pointerId)return;
 if(d.type==='rotate'){
  if(d.pivot){
   // Right-hand grip turn: the left 0 mm tip stays exactly where it is and the ruler swings around it.
   const ang=Math.atan2(p.y-d.pivot.y,p.x-d.pivot.x),rounded=Math.round(normAngle(d.angle0+(ang-d.a0)*180/Math.PI)*10)/10;
   if(rounded!==S.angle){S.angle=rounded;const rr=rounded*Math.PI/180;S.x=d.pivot.x+FAT_CENTER*S.pxmm*Math.cos(rr);S.y=d.pivot.y+FAT_CENTER*S.pxmm*Math.sin(rr);if(S.cells.size)S.cells.clear();d.moved=true;}
   S.rotating=true;draw();return;
  }
  const ang=Math.atan2(p.y-S.y,p.x-S.x);const rounded=Math.round(normAngle(d.angle0+(ang-d.a0)*180/Math.PI)*10)/10;
  if(rounded!==S.angle){S.angle=rounded;if(S.cells.size)S.cells.clear();d.moved=true;}
  S.rotating=true;draw();return;
 }
 if(d.type==='move'){
  if(!d.moved&&Math.hypot(e.clientX-d.cx0,e.clientY-d.cy0)>6)d.moved=true;
  if(d.moved){S.x=d.sx+(p.x-d.x);S.y=d.sy+(p.y-d.y);if(S.cells.size)S.cells.clear();}
  draw();return;
 }
 if(d.type==='pan'){
  if(!d.moved&&Math.hypot(e.clientX-d.cx0,e.clientY-d.cy0)>6)d.moved=true;
  d.cx=e.clientX;d.cy=e.clientY;draw();
 }
});
function endPointer(e,cancelled){
 if(!pts.has(e.pointerId))return;
 const p=photoPoint(e)||{x:0,y:0};
 pts.delete(e.pointerId);
 if(S.pinch){if(pts.size<2){S.pinch=null;S.drag=null;S.rotating=false;S.loupeActive=false;draw();}return;}
 const d=S.drag;if(!d||d.id!==e.pointerId)return;
 S.drag=null;S.rotating=false;S.loupeActive=false;
 if(!cancelled&&!d.moved&&(d.type==='move'||(S.kind==='fat'&&d.type==='pan'))&&onPhoto(p)){
  if(S.kind==='area'){
   const cellEl=d.target&&d.target.closest?d.target.closest('[data-cell]'):null;
   if(cellEl){const k=Number(cellEl.getAttribute('data-cell'));if(S.cells.has(k))S.cells.delete(k);else S.cells.add(k);}
  }else{
   if(S.marks.length>=2)S.marks=[];
   S.marks.push({x:p.x,y:p.y});
  }
 }
 draw();
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(ev,e=>endPointer(e,ev==='pointercancel'));


/* Separate, local IndexedDB snapshots: original image Blob + exact measurement geometry. */
const archive=D.createElement('dialog');archive.id='hp691ArchiveDialog';archive.setAttribute('aria-label','사진 실습 보관함');archive.dataset.swipeIgnore='true';
archive.innerHTML='<div class="hp691archHead"><h2>사진 실습 보관함</h2><button type="button" id="hp691ArchiveClose">닫기</button></div><p id="hp691ArchiveStatus" role="status">현재 기기에 저장한 반복 실습 기록</p><div id="hp691ArchiveList"></div>';
D.body.append(archive);
const acss=D.createElement('style');acss.textContent='#hp691ArchiveDialog{box-sizing:border-box;width:min(94vw,660px);max-height:88dvh;border:0;border-radius:15px;padding:14px;background:#f4f8f5;color:#173c2a;font:14px/1.4 system-ui,sans-serif;overflow:auto}#hp691ArchiveDialog::backdrop{background:#0009}#hp691ArchiveDialog .hp691archHead{display:flex;align-items:center;justify-content:space-between;gap:8px}#hp691ArchiveDialog h2{font-size:20px;margin:0}#hp691ArchiveDialog p{font-size:12px;color:#53665a}#hp691ArchiveDialog button{font:inherit;font-weight:700;margin:0;min-height:36px;border:1px solid #ceded2;background:white;color:#17573d;border-radius:8px;padding:6px 9px}#hp691ArchiveDialog .hp691archItem{padding:10px;margin:7px 0;background:#fff;border:1px solid #e1e9e3;border-radius:10px;display:grid;gap:5px}#hp691ArchiveDialog .hp691archItem p{margin:0;overflow-wrap:anywhere}#hp691ArchiveDialog .hp691archBtns{display:flex;gap:6px;flex-wrap:wrap}#hp691ArchiveDialog .hp691archBtns button:first-child{background:#176147;color:white}#hp691ArchiveDialog strong{overflow-wrap:anywhere}';D.head.append(acss);
let dbPromise=null, busy=false;
function getDb(){if(dbPromise)return dbPromise;dbPromise=new Promise((resolve,reject)=>{
 const req=indexedDB.open('HanwooPlusPhotoPractice',1);
 req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('practice'))db.createObjectStore('practice',{keyPath:'id'})};
 req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null};resolve(db)};
 req.onerror=()=>{dbPromise=null;reject(req.error||Error('보관함 열기 실패'))};
 req.onblocked=()=>{dbPromise=null;reject(Error('다른 탭에서 보관함 사용 중'))};
 });return dbPromise;}
async function dbOp(mode,fn){
 const db=await getDb();return new Promise((resolve,reject)=>{const tr=db.transaction('practice',mode),store=tr.objectStore('practice');let result;const req=fn(store);
 req.onsuccess=()=>{result=req.result};req.onerror=()=>reject(req.error);tr.oncomplete=()=>resolve(result);tr.onerror=()=>reject(tr.error);tr.onabort=()=>reject(tr.error||Error('저장 중단'));});
}
function recordRow(){const raw=rowSel.value;if(raw==='')return {row:null,carcass:''};const i=Number(raw),n=field.querySelector('input[data-row="'+i+'"][data-key="id"]');return {row:i,carcass:n?.value||''}}
function chosenValue(){const manual=$('hp691Manual').value,max=S.kind==='area'?999:99;const v=manual===''?value():Number(manual);return Number.isInteger(v)&&v>=1&&v<=max?v:null}
function snapshot(applied=false){
 const r=recordRow();return {id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),time:Date.now(),blob:S.blob,fileName:S.fileName,sampleId:S.sampleId,kind:S.kind,toolVersion:2,w:S.w,h:S.h,pxmm:S.pxmm,cal:S.cal,x:S.x,y:S.y,angle:S.angle,opacity:S.opacity,zoom:1,viewX:0,viewY:0,cells:[...S.cells],marks:S.marks.map(p=>({x:p.x,y:p.y})),mm:String(S.mm),manual:$('hp691Manual').value,measure:chosenValue(),practiceCount:isPreview()?count():null,memo:$('hp691Memo').value.trim(),row:r.row,carcass:r.carcass,applied};
}
async function saveRecord(applied=false){
 if(busy||!S.photo||!S.blob)return false;
 busy=true;$('hp691Save').disabled=true;$('hp691Apply').disabled=true;
 try{const rec=snapshot(applied);await dbOp('readwrite',st=>st.add(rec));S.savedId=rec.id;$('hp691ApplyMsg').textContent='별도 보관함 저장 완료';return true}
 catch(e){$('hp691ApplyMsg').textContent='저장 실패 · 기기 저장공간 또는 브라우저 설정을 확인하세요.';return false}
 finally{busy=false;refresh()}
}
$('hp691Save').onclick=()=>saveRecord(false);
function reloadRows(){
 try{window.hp670FieldApi?.build?.()}catch(e){}
 const selected=rowSel.value;
 [...rowSel.options].forEach(op=>{if(op.value==='')return;const i=Number(op.value),n=field.querySelector('input[data-row="'+i+'"][data-key="id"]');op.textContent=(i+1)+'두'+(n&&n.value?' · '+n.value:'')});
 rowSel.value=selected;
}
function openMeasure(){if(!dlg.open){reloadRows();$('hp691ApplyMsg').textContent='';dlg.showModal();draw();if(!S.photo&&!sampleSel.disabled)chooseSample(samples[0].id,false)}}
function restore(r,repeat){
 if(!(r.blob instanceof Blob))throw Error('사진이 없는 기록입니다.');
 cancelPhotoLoad();S.sampleId=samples.some(x=>x.id===r.sampleId)?r.sampleId:'';sampleSel.value=S.sampleId;
 if(S.url)URL.revokeObjectURL(S.url);
 S.blob=r.blob;S.fileName=r.fileName||'저장된 사진';S.url=URL.createObjectURL(r.blob);S.photo=true;S.w=r.w;S.h=r.h;S.cal=r.cal;S.pxmm=r.pxmm;
 S.kind=r.kind;S.mode='move';S.x=r.x;S.y=r.y;S.angle=r.angle;if(r.kind==='fat'&&!r.toolVersion){const offset=(FAT_CENTER-91)*r.pxmm,rad=r.angle*Math.PI/180;S.x+=offset*Math.cos(rad);S.y+=offset*Math.sin(rad);}S.opacity=r.opacity;S.zoom=1;S.viewX=0;S.viewY=0;S.cells=new Set(repeat?[]:r.cells);S.marks=repeat?[]:r.marks;S.calPoints=[];S.savedId=r.id;
 S.mm=Number(r.mm)||100;S.loupeActive=false;S.fatTouched=false;S.loupeDismissed=false;S.rotating=false;S.drag=null;S.pinch=null;pts.clear();
 photo.setAttribute('href',S.url);photo.setAttribute('visibility','visible');photo.setAttribute('width',S.w);photo.setAttribute('height',S.h);
 $('hp691Manual').value=repeat?'':r.manual;$('hp691Memo').value=r.memo||'';$('hp691File').value='';
 reloadRows();rowSel.value='';
 if(r.row!==null){
   if(r.carcass){const match=[...field.querySelectorAll('input[data-key="id"]')].find(n=>n.value===r.carcass);if(match)rowSel.value=match.dataset.row}
   else if(field.querySelector('input[data-key="id"][data-row="'+r.row+'"]'))rowSel.value=String(r.row)
 }
 message((repeat?'반복 실습 · 기존 기록은 보존됩니다. ':'저장한 실습을 불러왔습니다. ')+hint());
 archive.close();openMeasure();draw();
}
async function showArchive(){
 if(!archive.open)archive.showModal();const list=$('hp691ArchiveList'),hintEl=$('hp691ArchiveStatus');list.replaceChildren();hintEl.textContent='보관함 불러오는 중…';
 try{
  const all=await dbOp('readonly',st=>st.getAll());all.sort((a,b)=>b.time-a.time);
  hintEl.textContent=all.length?all.length+'건 · 사진·측정값·도체번호를 기기에 저장합니다.':'저장한 실습이 없습니다. 사진 선택 후 별도 저장을 누르세요.';
  for(const r of all){
    const c=D.createElement('article');c.className='hp691archItem';
    const h=D.createElement('strong');h.textContent=(r.kind==='area'?'등심단면적':'등지방두께')+' · '+(r.measure==null?(r.practiceCount?'모의 '+r.practiceCount+'칸 · 실측 미보정':'미측정'):r.measure+(r.kind==='area'?' ㎠':' mm'))+(r.applied?' · 기록표 반영':'');c.append(h);
    const detail=D.createElement('p');detail.textContent=new Date(r.time).toLocaleString('ko-KR')+' · '+(r.carcass?'도체 '+r.carcass:r.row==null?'미연결':(r.row+1)+'두')+' · '+(r.memo||r.fileName||'');c.append(detail);
    const controls=D.createElement('div');controls.className='hp691archBtns';
    for(const [label,repeat] of [['다시 보기',false],['다시 측정',true]]){
      const b=D.createElement('button');b.textContent=label;b.onclick=()=>{try{if(S.photo&&!window.confirm('현재 화면을 저장된 실습으로 바꿀까요? 저장하지 않은 변경은 사라질 수 있습니다.'))return;restore(r,repeat)}catch(e){hintEl.textContent='사진을 불러오지 못했습니다.'}};controls.append(b);
    }
    const del=D.createElement('button');del.textContent='삭제';del.onclick=async()=>{if(!window.confirm('이 사진 실습 보관 기록만 삭제할까요? 20두 기록표 값은 유지됩니다.'))return;try{await dbOp('readwrite',s=>s.delete(r.id));showArchive()}catch(e){hintEl.textContent='삭제하지 못했습니다.'}};controls.append(del);c.append(controls);list.append(c);
  }
 }catch(e){hintEl.textContent='보관함을 열 수 없습니다. 브라우저 저장소 사용이 허용되어 있는지 확인하세요.'}
}
$('hp691Archive').onclick=showArchive;$('hp691ArchiveClose').onclick=()=>archive.close();
$('hp691Apply').onclick=async()=>{
 if(!S.photo||busy||rowSel.value==='')return;
 const val=chosenValue(),key=S.kind==='area'?'area':'bf',i=Number(rowSel.value);if(val==null)return;
 // Standalone entry can still open the existing table and use its current autosave/grade logic.
 if(!field.querySelector('input[data-row="'+i+'"][data-key="'+key+'"][data-side="mine"]')&&typeof window.hp670FieldApi?.build==='function')window.hp670FieldApi.build();
 const input=field.querySelector('input[data-row="'+i+'"][data-key="'+key+'"][data-side="mine"]');
 if(!input){$('hp691ApplyMsg').textContent='기록표 입력칸을 찾을 수 없습니다.';return}
 if(input.value&&Number(input.value)!==val&&!window.confirm((i+1)+'두 기존 입력값 '+input.value+'을 '+val+'로 변경할까요?'))return;
 // Snapshot first: failures leave existing table unmodified.
 if(!await saveRecord(true))return;
 input.value=String(val);input.dispatchEvent(new Event('input',{bubbles:true}));
 if(!field.open&&typeof window.hp654Open==='function')window.hp654Open();
 $('hp691ApplyMsg').textContent=(i+1)+'두 입력값 '+val+' 반영 완료';dlg.close();input.focus({preventScroll:true});
};
$('hp691Close').onclick=()=>{cancelPhotoLoad();dlg.close()};
dlg.addEventListener('cancel',cancelPhotoLoad);
launch.onclick=openMeasure;
const quality=$('hp588qualityView'),direct=D.createElement('button');direct.id='hp691Direct';direct.type='button';direct.textContent='사진 측정 · 실습 사진 7장 · 보관함';direct.style.cssText='display:block;width:100%;margin:8px 0;padding:12px;border:1px solid #dbc677;border-radius:12px;background:#fff4cf;color:#715108;font-weight:800';
if(quality){const existing=$('hp654OpenAll');if(existing&&existing.parentNode)existing.insertAdjacentElement('afterend',direct);else quality.append(direct);direct.onclick=openMeasure;}
draw();
})();