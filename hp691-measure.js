/* HanwooPlus V5.8.52 · 사진 측정 실습 */
(()=>{
'use strict';
const D=document, $=s=>D.getElementById(s), field=$('hp654field'), bar=$('hp670ProfBar');
if(!field||!bar||$('hp691Measure'))return;
const css=D.createElement('style');css.textContent=
'#hp691Measure{box-sizing:border-box;width:100%;max-width:900px;height:100dvh;max-height:100dvh;margin:auto;padding:12px;border:0;border-radius:14px;color:#18352a;background:#f5f8f6;overflow:auto;overscroll-behavior:contain;font:14px/1.4 system-ui,sans-serif}#hp691Measure[open]{display:flex;flex-direction:column;gap:8px}#hp691Measure::backdrop{background:#0009}#hp691Measure *{box-sizing:border-box}#hp691Measure [hidden]{display:none!important}#hp691Measure h2{margin:0;font-size:20px;line-height:1.2}#hp691Measure p{margin:0;font-size:12px;color:#53665a}#hp691Measure button,#hp691Measure select,#hp691Measure input:not([type=range]){font:inherit;min-height:36px;margin:0;border:1px solid #c8d8cc;border-radius:8px;background:#fff;color:#174c36;padding:6px 8px}#hp691Measure button{font-weight:700;cursor:pointer}#hp691Measure button[aria-pressed=true],#hp691Measure button.hp691primary{background:#176147;color:white;border-color:#176147}#hp691Measure button:disabled{opacity:.45;cursor:default}#hp691Measure .hp691row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;flex:none}#hp691Measure .hp691row>*{min-width:0}#hp691Measure .hp691head{justify-content:space-between}#hp691Measure .hp691stage{position:relative;flex:1 1 320px;min-height:260px;height:48dvh;border:1px solid #cbd9ce;background:#e9eee9;border-radius:10px;overflow:hidden;touch-action:none;user-select:none}#hp691Measure .hp691stage svg{width:100%;height:100%;display:block;touch-action:none;max-width:none;max-height:none}#hp691Measure .hp691ctrl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}#hp691Measure label.hp691slide{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:5px;font-size:12px}#hp691Measure input[type=range]{min-width:0;width:100%;padding:0;accent-color:#176147}#hp691Measure strong{font-variant-numeric:tabular-nums}#hp691Measure .hp691status{color:#765407;background:#fff8e1;border-radius:8px;padding:6px 8px}#hp691Measure .hp691result{background:#fff;border-radius:9px;padding:7px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}#hp691Measure .hp691result strong{font-size:18px;color:#176147}#hp691Measure .hp691fill{flex:1}#hp691Measure .hp691small{font-size:12px}#hp691Measure .hp691file{max-width:100%;width:100%;font-size:12px}#hp691Measure .hp691stage .hp691tool{cursor:grab}#hp691Measure .hp691stage .hp691tool:active{cursor:grabbing}@media(min-width:760px){#hp691Measure{height:94dvh;max-height:94dvh;}#hp691Measure .hp691stage{min-height:300px}}';
D.head.append(css);
const dlg=D.createElement('dialog');dlg.id='hp691Measure';dlg.dataset.swipeIgnore='true';dlg.setAttribute('aria-label','사진 측정 실습');dlg.innerHTML='<div class="hp691row hp691head"><h2>사진 측정 실습</h2><button type="button" id="hp691Close">기록표로</button></div>'+
'<div class="hp691row"><button type="button" id="hp691Area" aria-pressed="true">등심단면적</button><button type="button" id="hp691Fat" aria-pressed="false">등지방두께</button><label class="hp691fill hp691small">등심 사진<input class="hp691file" id="hp691File" type="file" accept="image/*" aria-label="등심 사진 선택"></label></div>'+
'<p id="hp691Status" class="hp691status" role="status">등심 사진 준비 중 · 사진을 선택하면 실제 길이 기준으로 축척을 맞출 수 있습니다. 지금은 실물 장비 미리보기입니다.</p>'+
'<div class="hp691row"><button type="button" id="hp691Cal">축척 보정</button><label class="hp691small">기준 길이 <input id="hp691Mm" type="number" min="1" max="1000" value="100" style="width:76px" inputmode="decimal"> mm</label><button type="button" id="hp691Move" aria-pressed="true">장비 이동</button><button type="button" id="hp691Mark" aria-pressed="false">격자 선택</button></div>'+
'<div class="hp691stage" id="hp691Stage"><svg id="hp691Svg" role="img" aria-label="측정 사진 및 디지털 장비" viewBox="0 0 220 220" preserveAspectRatio="xMidYMid meet"><rect id="hp691Bg" fill="#e9eee9" width="220" height="220"/><image id="hp691Photo" visibility="hidden" x="0" y="0"/><g id="hp691Tool" class="hp691tool"></g><g id="hp691Points" pointer-events="none"></g></svg></div>'+
'<div class="hp691ctrl"><label class="hp691slide">회전<input id="hp691Angle" type="range" min="-180" max="180" value="0"><output id="hp691AngleOut">0°</output></label><label class="hp691slide">투명도<input id="hp691Opacity" type="range" min="20" max="100" value="85"><output id="hp691OpacityOut">85%</output></label></div>'+
'<div class="hp691row"><button type="button" id="hp691ZoomOut">− 축소</button><button type="button" id="hp691ZoomIn">＋ 확대</button><button type="button" id="hp691Reset">장비 원위치</button><button type="button" id="hp691Clear">선택 지우기</button></div>'+
'<div class="hp691result"><span id="hp691Label">선택 면적</span><strong id="hp691Value">—</strong><label class="hp691small">판정값 <input id="hp691Manual" type="number" min="1" max="999" placeholder="직접 입력" style="width:90px" inputmode="numeric"></label></div>'+
'<div class="hp691row"><label>기록표 <select id="hp691Row" aria-label="기록표 두수"></select></label><button type="button" id="hp691Apply" class="hp691primary" disabled>입력값 반영</button><p id="hp691ApplyMsg" role="status"></p></div>'+
'<p>사진은 기기에서만 열립니다. 사진과 같은 평면의 실제 길이 두 점으로 보정하세요. 원근 왜곡은 보정되지 않으며 실습용입니다.</p>';
D.body.append(dlg);
const launch=D.createElement('button');launch.id='hp691Launch';launch.type='button';launch.textContent='사진 측정';launch.style.background='#fff3cc';launch.style.color='#765407';bar.append(launch);
const svg=$('hp691Svg'), tool=$('hp691Tool'), points=$('hp691Points'), photo=$('hp691Photo'), bg=$('hp691Bg'), status=$('hp691Status'), NS='http://www.w3.org/2000/svg';
const rowSel=$('hp691Row');for(let i=0;i<20;i++){const op=D.createElement('option');op.value=i;op.textContent=(i+1)+'두';rowSel.append(op)}
const S={kind:'area',mode:'move',photo:false,w:220,h:220,pxmm:1,cal:false,x:110,y:110,angle:0,opacity:.85,zoom:1,viewX:0,viewY:0,cells:new Set(),marks:[],calPoints:[],url:null,drag:null};
const el=(name,attrs,parent=tool)=>{const n=D.createElementNS(NS,name);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));parent.append(n);return n};
const line=(x1,y1,x2,y2,width=.18,stroke='#17252a',parent=tool)=>el('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-linecap':'square'},parent);
const txt=(x,y,t,size=4,fill='#17252a',parent=tool)=>{const n=el('text',{x,y,'font-size':size,fill,'text-anchor':'middle','dominant-baseline':'middle','font-family':'Georgia, serif'},parent);n.textContent=t;return n};
function areaShape(){
  // Real reference: 0–12 cm scale at top; 12x16 grid, 10x15 bold interior; clipped lower corners.
  el('path',{d:'M-3 -2 H123 V161 L110 173 H10 L-3 161 Z',fill:'#dce8e9','fill-opacity':'.17',stroke:'#a3b9bd','stroke-width':'.35'});
  for(let i=0;i<=12;i++){const x=i*10;line(x,10,x,(i===0||i===12)?160:170,.2)}
  for(let j=0;j<=16;j++){const y=10+j*10;line(j===16?10:0,y,j===16?110:120,y,.2)}
  line(0,160,10,170,.2);line(120,160,110,170,.2);
  line(10,10,10,160,.5);line(80,10,80,160,.55);line(110,10,110,160,.5);
  line(100,60,100,160,.5);line(10,10,110,10,.55);line(10,160,110,160,.55);
  for(let j=1;j<=5;j++)line(10,10+j*10,110,10+j*10,.48);
  for(let i=0;i<=120;i++){line(i,0,i,i%10===0?6.0:i%5===0?4.7:3.1,.15);if(i%10===0)txt(i,8.2,i/10,2.6)}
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
    if(label)txt(x,y,label,4.5);
    else el('circle',{cx:x,cy:y,r:.25,fill:'#17252a'});
    el('rect',{x:x-5,y:y-5,width:10,height:10,fill:'transparent','data-cell':k});
  }
  txt(94.5,165,'축산물품질평가원',3.4);
}
function fatShape(){
  el('path',{d:'M0 0 H175 Q182 0 182 7.5 Q182 15 175 15 H0 Z',fill:'#b8cbd7','fill-opacity':'.85',stroke:'#556978','stroke-width':'.28'});
  for(let i=0;i<=150;i++){
    line(i,0,i,i%10===0?5.0:i%5===0?3.8:2.6,.16);
    line(i,15,i,i%10===0?10.6:i%5===0?11.5:12.5,.13);
    if(i&&i%10===0)txt(i,7.5,i,i%50===0?4.1:2.7,i%50===0?'#873b39':'#17252a');
  }
  txt(160,4.7,'150 mm',2.5);txt(160,11.2,'스테인리스',2.4);
  el('circle',{cx:172,cy:7.5,r:3.5,fill:'#e9eee9','fill-opacity':'.4',stroke:'#526676','stroke-width':'.3'});
}
function count(){return S.cells.size}
function value(){
 if(!S.photo||!S.cal)return null;
 if(S.kind==='area')return count()>0?count():null;
 if(S.marks.length!==2)return null;
 return Math.round(Math.hypot(S.marks[1].x-S.marks[0].x,S.marks[1].y-S.marks[0].y)/S.pxmm);
}
function refresh(){
 const v=value(),manual=$('hp691Manual'),n=manual.value===''?NaN:Number(manual.value),max=S.kind==='area'?999:99;
 $('hp691Value').textContent=v===null?'—':v+(S.kind==='area'?' ㎠':' mm');
 $('hp691Label').textContent=S.kind==='area'?'선택 면적':'두 점 거리';
 $('hp691Manual').max=max;
 $('hp691Apply').disabled=!S.photo||!S.cal||!(Number.isInteger(n)&&n>=1&&n<=max||manual.value===''&&Number.isInteger(v)&&v>=1&&v<=max);
 $('hp691Mark').textContent=S.kind==='area'?'격자 선택':'두 점 측정';
 $('hp691Area').setAttribute('aria-pressed',S.kind==='area');
 $('hp691Fat').setAttribute('aria-pressed',S.kind==='fat');
 $('hp691Move').setAttribute('aria-pressed',S.mode==='move');
 $('hp691Mark').setAttribute('aria-pressed',S.mode==='mark');
 $('hp691Cal').setAttribute('aria-pressed',S.mode==='cal');
 $('hp691AngleOut').textContent=S.angle+'°';
 $('hp691OpacityOut').textContent=Math.round(S.opacity*100)+'%';
}
function drawMarks(){
 points.replaceChildren();
 const a=S.mode==='cal'?S.calPoints:S.kind==='fat'?S.marks:[];
 const unit=Math.max(S.w,S.h)/180/S.zoom;
 if(a.length===2)line(a[0].x,a[0].y,a[1].x,a[1].y,unit*.6,'#f4bb16',points);
 a.forEach(p=>{el('circle',{cx:p.x,cy:p.y,r:unit,fill:'#f4bb16',stroke:'#202629','stroke-width':unit*.25},points)});
}
function draw(){
 tool.replaceChildren(); if(S.kind==='area')areaShape();else fatShape();
 const center=S.kind==='area'?[60,85]:[91,7.5];
 tool.setAttribute('transform','translate('+S.x+' '+S.y+') rotate('+S.angle+') scale('+S.pxmm+') translate('+(-center[0])+' '+(-center[1])+')');
 tool.setAttribute('opacity',S.mode==='cal'?'.12':S.opacity);
 tool.style.pointerEvents=S.mode==='cal'||(S.mode==='mark'&&S.kind==='fat')?'none':'auto';
 svg.setAttribute('viewBox',[S.viewX,S.viewY,S.w/S.zoom,S.h/S.zoom].join(' '));
 bg.setAttribute('width',S.w);bg.setAttribute('height',S.h);
 drawMarks();refresh();
}
function resetTool(){
 S.x=S.w/2;S.y=S.h/2;S.angle=0;S.opacity=.85;
 $('hp691Angle').value=0;$('hp691Opacity').value=85;
 S.zoom=1;S.viewX=0;S.viewY=0;
}
function message(t){status.textContent=t}
function switchTool(kind){S.kind=kind;S.mode='move';S.cells.clear();S.marks=[];S.calPoints=[];S.drag=null;$('hp691Manual').value='';$('hp691ApplyMsg').textContent='';resetTool();draw()}
function photoPoint(e){const m=svg.getScreenCTM();if(!m)return null;const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(m.inverse())}
function onPhoto(p){return p&&p.x>=0&&p.x<=S.w&&p.y>=0&&p.y<=S.h}
$('hp691File').addEventListener('change',()=>{
 const f=$('hp691File').files[0];if(!f)return;
 if(!f.type.startsWith('image/')||f.size>35*1024*1024){message('이미지 파일(35MB 이하)을 선택해 주세요.');return}
 const url=URL.createObjectURL(f),im=new Image();
 im.onload=()=>{
  if(S.url)URL.revokeObjectURL(S.url);
  S.url=url;S.w=im.naturalWidth;S.h=im.naturalHeight;S.photo=true;S.cal=false;S.pxmm=Math.min(S.w,S.h)/200;
  photo.setAttribute('href',url);photo.setAttribute('visibility','visible');photo.setAttribute('width',S.w);photo.setAttribute('height',S.h);
  switchTool(S.kind);message('사진 선택 완료 · 축척 보정 후 측정하세요. 기준 길이와 동일 평면의 두 점을 선택해야 합니다.');
 };
 im.onerror=()=>{URL.revokeObjectURL(url);message('사진을 열 수 없습니다. JPG 또는 PNG로 다시 선택해 주세요.')};
 im.src=url;
});
$('hp691Cal').onclick=()=>{if(!S.photo){message('먼저 등심 사진을 선택하세요.');return}const mm=Number($('hp691Mm').value);if(!(mm>0&&mm<=1000)){message('실제 기준 길이(mm)를 올바르게 입력하세요.');return}
 S.cal=false;S.mode='cal';S.calPoints=[];S.cells.clear();S.marks=[];$('hp691Manual').value='';message('사진에서 실제 '+mm+'mm 떨어진 기준점 2개를 차례로 누르세요.');draw()};
$('hp691Mm').oninput=()=>{if(S.photo&&(S.cal||S.mode==='cal')){S.cal=false;S.calPoints=[];S.mode='move';S.cells.clear();S.marks=[];$('hp691Manual').value='';message('기준 길이가 변경되었습니다. 다시 축척 보정하세요.');draw()}};
$('hp691Area').onclick=()=>switchTool('area');$('hp691Fat').onclick=()=>switchTool('fat');
$('hp691Move').onclick=()=>{S.mode='move';S.calPoints=[];draw()};
$('hp691Mark').onclick=()=>{if(!S.photo||!S.cal){message('사진을 선택하고 축척 보정을 먼저 완료하세요.');return}S.mode='mark';S.calPoints=[];message(S.kind==='area'?'등심 내부에 해당하는 격자 중심을 누르세요. 다시 누르면 해제됩니다.':'등지방 측정 시작·끝 지점을 누르세요. 세 번째 점부터 다시 측정합니다.');draw()};
$('hp691Angle').oninput=e=>{S.angle=Number(e.target.value);S.cells.clear();draw()};
$('hp691Opacity').oninput=e=>{S.opacity=Number(e.target.value)/100;draw()};
$('hp691Manual').oninput=refresh;
$('hp691Reset').onclick=()=>{S.cells.clear();S.marks=[];S.mode='move';resetTool();$('hp691Manual').value='';draw()};
$('hp691Clear').onclick=()=>{S.cells.clear();S.marks=[];$('hp691Manual').value='';draw()};
function zoom(f){
 const z=Math.min(6,Math.max(1,S.zoom*f));let cx=S.viewX+S.w/S.zoom/2,cy=S.viewY+S.h/S.zoom/2;
 S.zoom=z;S.viewX=Math.max(0,Math.min(S.w-S.w/z,cx-S.w/z/2));S.viewY=Math.max(0,Math.min(S.h-S.h/z,cy-S.h/z/2));draw();
}
$('hp691ZoomIn').onclick=()=>zoom(1.35);$('hp691ZoomOut').onclick=()=>zoom(1/1.35);
svg.addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.pointerType==='mouse')return;const p=photoPoint(e);if(!p)return;
 if(S.mode==='move'){S.drag={id:e.pointerId,x:p.x,y:p.y,sx:S.x,sy:S.y,tool:tool.contains(e.target),vx:S.viewX,vy:S.viewY,cx:e.clientX,cy:e.clientY};try{svg.setPointerCapture(e.pointerId)}catch(_){};e.preventDefault();return}
 if(!onPhoto(p))return;
 if(S.mode==='cal'){
  S.calPoints.push({x:p.x,y:p.y});
  if(S.calPoints.length===2){
   const [a,b]=S.calPoints,mm=Number($('hp691Mm').value),dist=Math.hypot(a.x-b.x,a.y-b.y);
   if(dist<3||!(mm>0&&mm<=1000)){S.calPoints=[];message('서로 다른 두 점과 유효한 기준 길이(mm)를 지정하세요.');draw();return}
   S.pxmm=dist/mm;S.cal=true;S.mode='move';S.calPoints=[];resetTool();message('축척 보정 완료 · 실제 기준 길이 '+mm+'mm. 장비 이동 또는 측정을 선택하세요.');
  }
  draw();return;
 }
 if(S.mode==='mark'&&S.kind==='area'){
  const c=e.target.getAttribute('data-cell');if(c!==null){const k=Number(c);if(S.cells.has(k))S.cells.delete(k);else S.cells.add(k);draw()}
 }else if(S.mode==='mark'&&S.kind==='fat'){
  if(S.marks.length===2)S.marks=[];S.marks.push({x:p.x,y:p.y});draw();
 }
});
svg.addEventListener('pointermove',e=>{
 if(!S.drag||S.drag.id!==e.pointerId)return;const p=photoPoint(e);if(!p)return;
 if(S.drag.tool){S.x=S.drag.sx+p.x-S.drag.x;S.y=S.drag.sy+p.y-S.drag.y;S.cells.clear()}
 else if(S.zoom>1){const m=svg.getScreenCTM(),dx=(e.clientX-S.drag.cx)/Math.abs(m.a||1),dy=(e.clientY-S.drag.cy)/Math.abs(m.d||1);S.drag.cx=e.clientX;S.drag.cy=e.clientY;S.viewX=Math.max(0,Math.min(S.w-S.w/S.zoom,S.viewX-dx));S.viewY=Math.max(0,Math.min(S.h-S.h/S.zoom,S.viewY-dy))}
 draw();
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(ev,()=>{S.drag=null});
svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.15:1/1.15)},{passive:false});
$('hp691Apply').onclick=()=>{
 if(!S.photo||!S.cal)return;
 const raw=$('hp691Manual').value,val=raw===''?value():Number(raw),key=S.kind==='area'?'area':'bf',max=key==='area'?999:99,i=Number(rowSel.value);
 if(!Number.isInteger(val)||val<1||val>max)return;
 const input=field.querySelector('input[data-row="'+i+'"][data-key="'+key+'"][data-side="mine"]');
 if(!input){$('hp691ApplyMsg').textContent='기록표 입력칸을 찾을 수 없습니다.';return}
 if(input.value&&Number(input.value)!==val&&!window.confirm((i+1)+'두 기존 입력값 '+input.value+'을 '+val+'로 변경할까요?'))return;
 input.value=String(val);input.dispatchEvent(new Event('input',{bubbles:true}));
 $('hp691ApplyMsg').textContent=(i+1)+'두 입력값 '+val+' 반영 완료';dlg.close();input.focus({preventScroll:true});
};
$('hp691Close').onclick=()=>dlg.close();
launch.onclick=()=>{if(!dlg.open){const options=[...rowSel.options];options.forEach((op,i)=>{const n=field.querySelector('input[data-row="'+i+'"][data-key="id"]');op.textContent=(i+1)+'두'+(n&&n.value?' · '+n.value:'')});$('hp691ApplyMsg').textContent='';dlg.showModal();draw()}};
draw();
})();