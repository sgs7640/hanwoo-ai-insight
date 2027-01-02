"""V5.8.86 사진 측정 실습 — 등지방두께: 녹색 ↻ 손잡이 삭제, 오른손 그립(몸통 0~38mm 이동 · 오른쪽 38mm~ 끝을 잡고 왼쪽 0mm 축 회전, 넉넉한 히트영역),
왼쪽 0~40mm 돋보기(2.35x·이동/회전 중 + 손 뗀 뒤에도 측정 영역 안에서 유지·× 닫기·장비 원위치/영역 밖에서 숨김),
등심단면적 ↻ 손잡이·격자·이동·회전 유지 + V5.8.86 실물 면적자 굵은 기준선(1열 왼쪽·7열 오른쪽·10열 왼쪽(10~1행)·10열 오른쪽 · 15행 상단·11~14행 구분·10행 상단·1행 하단, 일반 격자선의 2.58배 = 1.6px vs 0.62px),
홈 V5.8.86: 썸 위아래 여백 제거(카드 82px·패딩 0·썸네일 카드 경계에 꽉·위 0px·아래 6px·배경 #E9F4ED·제목 대비 14.7:1) · 오전 브리핑 72px(메뉴 3행과 같은 높이) · 매입수첩 75.3px(-10%) 가운데 맞춤."""
import os, threading, json, math, tempfile, re
os.environ['LD_LIBRARY_PATH'] = '/workspace/tmp/debroot/usr/lib/x86_64-linux-gnu:' + os.environ.get('LD_LIBRARY_PATH', '')
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Q(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webp': 'image/webp'}
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self, *a): pass
port=8826
srv = ThreadingHTTPServer(('127.0.0.1', port), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
OUT='/workspace/tmp/hp691-v5886'; os.makedirs(OUT,exist_ok=True)
CHROME=os.environ.get('HANWOO_CHROMIUM')

def parse_transform(tr):
    # "translate(x y) rotate(a) scale(s) translate(cx cy)"
    nums = re.findall(r'-?\d+\.?\d*(?:e-?\d+)?', tr)
    return [float(n) for n in nums]

LOUPE_JS = """() => {
  const svg=document.getElementById('hp691Svg'), g=document.getElementById('hp691Loupe');
  const clip=document.getElementById('hp691LoupeClipRect');
  const detail=g.querySelector('g[clip-path] > g');
  const tool=document.getElementById('hp691Tool');
  const r=g.querySelector('rect[stroke=\"#0B6B53\"]');
  const out={children:g.children.length, texts:[...g.querySelectorAll('text')].map(t=>t.textContent), detail: detail?detail.getAttribute('transform'):null};
  if(!clip||!r) return out;
  const cl={x:+clip.getAttribute('x'),y:+clip.getAttribute('y'),w:+clip.getAttribute('width'),h:+clip.getAttribute('height'),rx:+clip.getAttribute('rx')};
  out.clip=cl; out.border={stroke:r.getAttribute('stroke'),sw:+r.getAttribute('stroke-width')};
  out.viewBox=svg.getAttribute('viewBox');
  const sctm=svg.getScreenCTM();
  const toScreen=(ux,uy)=>{const s=svg.createSVGPoint();s.x=ux;s.y=uy;return s.matrixTransform(sctm)};
  const lensTL=toScreen(cl.x,cl.y), lensBR=toScreen(cl.x+cl.w,cl.y+cl.h);
  out.lensScreen={x:lensTL.x,y:lensTL.y,w:lensBR.x-lensTL.x,h:lensBR.y-lensTL.y};
  const toolScreen=(lx,ly)=>{const p=svg.createSVGPoint();p.x=lx;p.y=ly;const scr=p.matrixTransform(tool.getScreenCTM());return {x:scr.x,y:scr.y}};
  const inLensScreen=(pt)=>pt.x>=lensTL.x-0.5&&pt.x<=lensBR.x+0.5&&pt.y>=lensTL.y-0.5&&pt.y<=lensBR.y+0.5;
  const Mt=tool.transform.baseVal.consolidate().matrix, Md=detail.transform.baseVal.consolidate().matrix;
  const mk=(lx)=>{const p=toolScreen(lx,7.5);const q=svg.createSVGPoint();q.x=lx;q.y=7.5;let u=q.matrixTransform(Mt);u=u.matrixTransform(Md);return {mainScreen:p,lensX:u.x,lensY:u.y,inside:u.x>=cl.x-0.01&&u.x<=cl.x+cl.w+0.01&&u.y>=cl.y-0.01&&u.y<=cl.y+cl.h+0.01,mainScreenInsideLens:inLensScreen(p)}};
  out.map0=mk(0); out.map20=mk(20); out.map40=mk(40);
  out.focusScreen=toolScreen(20,7.5); out.leftScreen=toolScreen(0,7.5); out.rightScreen=toolScreen(40,7.5);
  out.toolTransform=tool.getAttribute('transform');
  const stage=svg.getBoundingClientRect(); out.stage={x:stage.x,y:stage.y,w:stage.width,h:stage.height};
  out.lensInsideStage=cl.x>=0&&cl.y>=0&&cl.x+cl.w<=1536.01&&cl.y+cl.h<=1536.01;
  const cg=g.querySelector('[data-loupe-close]');
  if(cg){const b=cg.getBoundingClientRect();out.close={x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height,pe:getComputedStyle(cg).pointerEvents,cursor:getComputedStyle(cg).cursor,insideLens:(b.x+b.width/2)>=lensBR.x-24&&(b.y+b.height/2)>=lensTL.y+2&&(b.y+b.height/2)<=lensTL.y+24&&(b.x+b.width/2)<=lensBR.x-2}}
  return out;
}"""

HOME_JS = """()=>{
 const e=document.getElementById('hnEntry'); if(!e) return {found:false};
 const cs=getComputedStyle(e), r=e.getBoundingClientRect();
 const st=e.querySelector('strong'), sm=e.querySelector('small');
 const sr=st.getBoundingClientRect(), mr=sm.getBoundingClientRect();
 const pl=parseFloat(cs.paddingLeft), bl=parseFloat(cs.borderLeftWidth);
 const cols=cs.gridTemplateColumns.split(' ').map(x=>parseFloat(x)), gap=parseFloat(cs.columnGap);
 const textCenter=sr.left+sr.width/2, col2w=cols[1], col2left=textCenter-col2w/2;
 const iconCenter=col2left-gap-cols[0]/2, groupColsMid=(col2left-gap-cols[0]+col2left+col2w)/2;
 const sCS=getComputedStyle(st), mCS=getComputedStyle(sm);
 return {found:true,w:r.width,h:r.height,left:r.left,center:r.left+r.width/2,justify:cs.justifyContent,items:cs.justifyItems,cols:cs.gridTemplateColumns,gap,display:cs.display,radius:cs.borderRadius,bg:cs.backgroundColor,strong:st.textContent.trim(),small:sm.textContent.trim(),strongCenter:textCenter,smallCenter:mr.left+mr.width/2,strongJustify:sCS.justifySelf,smallJustify:mCS.justifySelf,strongAlign:sCS.textAlign,smallAlign:mCS.textAlign,iconCenter,groupMid:groupColsMid,leftGap:iconCenter-cols[0]/2-r.left,rightGap:r.right-(col2left+col2w),entrySW:e.scrollWidth,entryCW:e.clientWidth,docSW:document.documentElement.scrollWidth,innerW:innerWidth}
}"""

def run(w,h,tag):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']) if CHROME else p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width':w,'height':h}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('pageerror:'+str(e)))
        pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' and '404' not in m.text and 'Failed to load resource' not in m.text else None)
        pg.add_init_script("try{localStorage.setItem('hpWelcomeSeenV1','1')}catch(e){}")
        pg.goto(f'http://127.0.0.1:{port}/index.html?v=v5886', wait_until='domcontentloaded', timeout=60000)
        pg.wait_for_timeout(2500)
        ver = pg.evaluate("document.querySelector('.sh-version')?.textContent")
        assert ver and ver.strip()=='V5.8.86', ver
        # ---------- HOME: 매입수첩 카드 가운데 맞춤 (진녹 수첩+연필 아이콘·연민트 배경 유지) ----------
        pg.wait_for_timeout(600)
        home = pg.evaluate(HOME_JS)
        print(tag,'HOME hnEntry', json.dumps(home,ensure_ascii=False))
        assert home['found'], 'hnEntry missing on home'
        assert home['justify']=='center', home['justify']
        assert home['display']=='grid'
        assert home['radius']=='20px' and home['bg']=='rgb(221, 239, 228)', (home['radius'],home['bg'])
        assert home['strong'].startswith('매입수첩') and home['small']=='중도매인 · 매참인 전용', (home['strong'],home['small'])
        assert 74<=home['h']<=76, home['h']
        assert abs(home['groupMid']-home['center'])<=1.5, ('group not centered',home['groupMid'],home['center'])
        assert abs(home['leftGap']-home['rightGap'])<=2.0, ('left/right gap uneven',home['leftGap'],home['rightGap'])
        assert abs(home['strongCenter']-home['smallCenter'])<=1.0, ('text centers differ',home['strongCenter'],home['smallCenter'])
        assert home['strongAlign']=='center' and home['smallAlign']=='center'
        assert home['entrySW']<=home['entryCW'] and home['docSW']<=home['innerW'], home
        pg.screenshot(path=f'{OUT}/local-home-{tag}.png')

        # ---------- V5.8.86 HOME: 썸 위아래 여백 제거 · 오전 브리핑 72px(메뉴 3행과 같은 높이) · 매입수첩 75.3px(-10%) ----------
        h86 = pg.evaluate("""()=>{const R=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}};
          const rows=[...document.querySelectorAll('#hp648Launch .hp648row')].map(e=>e.getBoundingClientRect().height);
          const brief=document.getElementById('hp713BriefLine'), bcs=getComputedStyle(brief), br=R(brief), launch=R(document.getElementById('hp648Launch'));
          const entry=document.getElementById('hnEntry'), er=R(entry), ecs=getComputedStyle(entry);
          const card=document.getElementById('hp600HomeCard'), cr=R(card), ccs=getComputedStyle(card);
          const th=card.querySelector('.hp600thumb'), tr=R(th), tcs=getComputedStyle(th);
          const tn=document.getElementById('topnews'), tnr=R(tn), rh=R(document.querySelector('#topnews .railhead'));
          const kids=[...brief.children].map(e=>{const r=R(e),cs=getComputedStyle(e);return {cls:e.className,fs:cs.fontSize,w:r.w,h:r.h,r:r.right}});
          return {rows,briefH:br.h,bg:bcs.backgroundColor,radius:bcs.borderRadius,kids,briefSW:brief.scrollWidth,briefCW:brief.clientWidth,
                  briefGapAbove:br.y-launch.bottom,briefGapBelow:er.y-br.bottom,
                  entryH:er.h,entryPad:ecs.padding,entryRadius:ecs.borderRadius,entryBg:ecs.backgroundColor,entryJustify:ecs.justifyContent,entrySW:entry.scrollWidth,entryCW:entry.clientWidth,
                  cardY:cr.y,cardH:cr.h,cardPad:ccs.padding,cardBottom:cr.bottom,cardLeft:cr.x,cardBg:ccs.backgroundColor,titleColor:getComputedStyle(card.querySelector('.hp600title')).color,titleFS:getComputedStyle(card.querySelector('.hp600title')).fontSize,thumbX:tr.x,thumbY:tr.y,thumbW:tr.w,thumbH:tr.h,thumbRight:tr.right,thumbBottom:tr.bottom,thumbRadius:tcs.borderRadius,
                  gapAbove:cr.y-er.bottom,gapToNews:tnr.y-cr.bottom,gapToNewsHead:rh.y-cr.bottom,docSW:document.documentElement.scrollWidth,innerW:innerWidth,bodySW:document.body.scrollWidth}}""")
        print(tag,'HOME5886', json.dumps(h86,ensure_ascii=False))
        assert all(abs(x-72)<=1 for x in h86['rows']), h86['rows']
        assert abs(h86['briefH']-72)<=1, h86['briefH']
        assert h86['bg']=='rgb(244, 250, 247)', h86['bg']
        assert abs(h86['briefGapAbove']-6)<=0.6 and abs(h86['briefGapBelow']-4)<=0.6, (h86['briefGapAbove'],h86['briefGapBelow'])
        assert h86['briefSW']<=h86['briefCW']+1, (h86['briefSW'],h86['briefCW'])
        bk={k['cls']:k for k in h86['kids']}
        assert bk['hp713BriefIco']['w']==39 and bk['hp713BriefIco']['h']==39, bk['hp713BriefIco']
        assert bk['hp713BriefName']['fs']=='17.25px' and bk['hp713BriefSub']['fs']=='12px' and bk['hp713BriefSub']['h']<=16, bk
        assert bk['hp713BriefSub']['h']<=16 and bk['hp713BriefName']['h']<=22, (bk['hp713BriefName']['h'],bk['hp713BriefSub']['h'])
        assert 74<=h86['entryH']<=76, h86['entryH']
        assert h86['entryRadius']=='20px' and h86['entryBg']=='rgb(221, 239, 228)' and h86['entryJustify']=='center', (h86['entryRadius'],h86['entryBg'],h86['entryJustify'])
        assert h86['entrySW']<=h86['entryCW'], (h86['entrySW'],h86['entryCW'])
        assert h86['cardPad']=='0px 12px 0px 0px' and abs(h86['cardH']-h86['thumbH'])<=0.05, (h86['cardPad'],h86['cardH'],h86['thumbH'])
        assert abs(h86['thumbY']-h86['cardY'])<=0.05 and abs(h86['thumbBottom']-h86['cardBottom'])<=0.05 and abs(h86['thumbX']-h86['cardLeft'])<=0.05, h86
        assert h86['thumbRadius']=='0px'
        # V5.8.86(2): 썸 카드 배경 #FFFFFF → #E9F4ED (오전 브리핑 #F4FAF7 ↔ 매입수첩 #DDEFE4 중간톤) · 제목 #191F28 대비 14.7:1 (>=4.5)
        def _lum(rgb): 
            v=[c/255 for c in rgb]; f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
            return 0.2126*f(v[0])+0.7152*f(v[1])+0.0722*f(v[2])
        import re as _re
        rgb=lambda s:[int(x) for x in _re.findall(r'\d+',s)[:3]]
        assert h86['cardBg']=='rgb(233, 244, 237)', h86['cardBg']
        la,lb=_lum(rgb(h86['titleColor'])),_lum(rgb(h86['cardBg']))
        ratio=(max(la,lb)+0.05)/(min(la,lb)+0.05)
        print(tag,'HOME5886 shum title contrast', round(ratio,2), h86['titleColor'],'on',h86['cardBg'], h86['titleFS'])
        assert ratio>=4.5, ratio
        assert h86['gapAbove']<=0.5, h86['gapAbove']          # 매입수첩 ↔ 썸 0px
        assert h86['gapToNews']<=0.5 and h86['gapToNewsHead']<=7, (h86['gapToNews'],h86['gapToNewsHead'])   # 썸 ↔ 한플뉴스 0px·머리줄 6px
        assert h86['docSW']<=w and h86['bodySW']<=w, (h86['docSW'],h86['bodySW'])
        pg.screenshot(path=f'{OUT}/local-home-v5886-{tag}.png')

        pg.evaluate("document.getElementById('hp691Launch').click()")
        pg.wait_for_selector('#hp691Measure[open]', timeout=5000)
        pg.wait_for_function("document.getElementById('hp691Photo').getAttribute('visibility')==='visible' && document.getElementById('hp691Status').textContent.includes('실습 01')", timeout=15000)
        pg.wait_for_timeout(300)

        # ---- common: no zoom controls anywhere in dialog ----
        info = pg.evaluate("""()=>{const d=document.getElementById('hp691Measure');const btns=[...d.querySelectorAll('button')].map(b=>b.textContent.trim());return {btns,zoomIn:!!document.getElementById('hp691ZoomIn'),zoomOut:!!document.getElementById('hp691ZoomOut'),loupeBtn:!!document.getElementById('hp691LoupeBtn'),status:document.getElementById('hp691Status').textContent,docSW:document.documentElement.scrollWidth,innerW:innerWidth,dialogOverflow:d.scrollWidth>d.clientWidth,dialogOpen:d.open}}""")
        print(tag,'COMMON',json.dumps(info,ensure_ascii=False))
        assert not info['zoomIn'] and not info['zoomOut'] and not info['loupeBtn']
        assert not any(('축소' in t or '확대' in t) for t in info['btns']), info['btns']
        assert info['docSW']<=w, info
        assert not info['dialogOverflow']

        # ============ AREA MODE (unchanged: ↻ handle, move, rotate, pinch, grid cell, clear, reset) ============
        a0 = pg.evaluate("()=>({vb:document.getElementById('hp691Svg').getAttribute('viewBox'),tr:document.getElementById('hp691Tool').getAttribute('transform'),loupe:document.getElementById('hp691Loupe').children.length,cellFill:document.querySelectorAll('#hp691Tool rect[fill=\\\"#10a963\\\"]').length,handle:document.getElementById('hp691Handle').children.length,label:document.getElementById('hp691Label').textContent,unit:document.getElementById('hp691Unit').textContent})")
        print(tag,'AREA init',json.dumps(a0,ensure_ascii=False))
        assert a0['vb']=='0 0 1536 1536' and a0['loupe']==0 and a0['label']=='등심단면적' and a0['unit']=='cm²'
        assert a0['handle']>0, 'area rotate handle must stay'
        # ---- V5.8.86: 실물 면적자와 같은 굵은 기준선 (1.6px = 일반 격자선 0.62px의 2.58배, non-scaling-stroke·#000) ----
        bold = pg.evaluate("""()=>{const tool=document.getElementById('hp691Tool');const ls=[...tool.querySelectorAll('line')].map(l=>({maj:l.getAttribute('data-major')==='1',x1:+l.getAttribute('x1'),y1:+l.getAttribute('y1'),x2:+l.getAttribute('x2'),y2:+l.getAttribute('y2'),sw:l.getAttribute('stroke-width'),cs:parseFloat(getComputedStyle(l).strokeWidth),ve:getComputedStyle(l).vectorEffect,stroke:getComputedStyle(l).stroke}));const mj=ls.filter(l=>l.maj),th=ls.filter(l=>!l.maj);return {major:mj,thin:[...new Set(th.map(l=>l.cs))],thinCount:th.length}}""")
        V=sorted((l['x1'],l['y1'],l['y2']) for l in bold['major'] if l['x1']==l['x2'])
        H=sorted((l['y1'],l['x1'],l['x2']) for l in bold['major'] if l['y1']==l['y2'])
        print(tag,'AREA bold', json.dumps({'V':V,'H':H,'thin':bold['thin']}))
        assert V==[(10,10,160),(80,10,160),(100,60,160),(110,10,160)], V   # 1열 왼쪽 · 7열 오른쪽 · 10열 왼쪽(10~1행, 실물과 동일) · 10열 오른쪽
        assert H==[(10,10,110),(20,10,110),(30,10,110),(40,10,110),(50,10,110),(60,10,110),(160,10,110)], H  # 15행 상단 · 11~14행 구분 · 10행 상단 · 1행 하단
        assert bold['thin']==[0.62], bold['thin']
        for l in bold['major']:
            assert 2.2<=l['cs']/0.62<=2.8, l
            assert l['ve']=='non-scaling-stroke' and l['stroke']=='rgb(0, 0, 0)', l
        svg_box = pg.locator('#hp691Svg').bounding_box()
        pg.mouse.move(svg_box['x']+svg_box['width']*0.5, svg_box['y']+svg_box['height']*0.5)
        pg.mouse.wheel(0,-500); pg.wait_for_timeout(250)
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536', 'wheel zoomed'
        tb = pg.locator('#hp691Tool').bounding_box()
        cx, cy = tb['x']+tb['width']*0.5, tb['y']+tb['height']*0.5
        pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+25,cy+18,steps=5); pg.wait_for_timeout(80)
        mid = pg.evaluate("()=>({tr:document.getElementById('hp691Tool').getAttribute('transform'),loupe:document.getElementById('hp691Loupe').children.length,vb:document.getElementById('hp691Svg').getAttribute('viewBox')})")
        pg.mouse.up(); pg.wait_for_timeout(80)
        t1 = parse_transform(mid['tr']); t0=parse_transform(a0['tr'])
        print(tag,'AREA move',json.dumps({'dx':round(t1[0]-t0[0],1),'dy':round(t1[1]-t0[1],1),'loupe':mid['loupe'],'vb':mid['vb']}))
        assert abs(t1[0]-t0[0])>10 and abs(t1[1]-t0[1])>8 and mid['loupe']==0 and mid['vb']=='0 0 1536 1536'
        hb = pg.locator('#hp691Handle circle[data-handle]').last.bounding_box()
        hx,hy = hb['x']+hb['width']/2, hb['y']+hb['height']/2
        tbx = pg.locator('#hp691Tool').bounding_box(); ccx,ccy = tbx['x']+tbx['width']/2, tbx['y']+tbx['height']/2
        pg.mouse.move(hx,hy); pg.mouse.down()
        rx,ry = hx-ccx, hy-ccy; ang=0.35
        nx,ny = ccx+rx*math.cos(ang)-ry*math.sin(ang), ccy+rx*math.sin(ang)+ry*math.cos(ang)
        pg.mouse.move(nx,ny,steps=6); pg.wait_for_timeout(80)
        ang_txt = pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')")
        pg.mouse.up(); pg.wait_for_timeout(80)
        rot = parse_transform(ang_txt)[2]
        print(tag,'AREA rotate',rot)
        assert abs(rot)>5 and abs(rot)<60
        pinch_js = """()=>{
          const svg=document.getElementById('hp691Svg');const r=svg.getBoundingClientRect();
          const cx=r.x+r.width/2, cy=r.y+r.height/2;
          const before=document.getElementById('hp691Tool').getAttribute('transform');
          const vb0=svg.getAttribute('viewBox');
          const ev=(type,id,x,y)=>svg.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,pointerType:'touch',button:0,isPrimary:id===41}));
          ev('pointerdown',41,cx-40,cy-20); ev('pointerdown',42,cx+40,cy+20);
          const a=Math.PI/4;
          const rot=(px,py)=>[cx+(px-cx)*Math.cos(a)-(py-cy)*Math.sin(a),cy+(px-cx)*Math.sin(a)+(py-cy)*Math.cos(a)];
          let p1=rot(cx-40,cy-20),p2=rot(cx+40,cy+20);
          ev('pointermove',41,p1[0],p1[1]); ev('pointermove',42,p2[0],p2[1]);
          const during={tr:document.getElementById('hp691Tool').getAttribute('transform'),vb:svg.getAttribute('viewBox'),loupe:document.getElementById('hp691Loupe').children.length};
          ev('pointerup',41,p1[0],p1[1]); ev('pointerup',42,p2[0],p2[1]);
          return {before,during,after:document.getElementById('hp691Tool').getAttribute('transform'),vbAfter:svg.getAttribute('viewBox'),vb0};
        }"""
        pz = pg.evaluate(pinch_js)
        a_before=parse_transform(pz['before']); a_during=parse_transform(pz['during']['tr']); a_after=parse_transform(pz['after'])
        print(tag,'AREA pinch',json.dumps({'dAngle':round(a_after[2]-a_before[2],1),'vbDuring':pz['during']['vb'],'vbAfter':pz['vbAfter'],'loupe':pz['during']['loupe']}))
        assert abs(a_after[2]-a_before[2])>10 and pz['during']['vb']==pz['vb0'] and pz['vbAfter']==pz['vb0'] and pz['during']['loupe']==0
        btn = lambda i: pg.evaluate("(id)=>{const r=document.getElementById(id).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", i)
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        tr_reset = pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')")
        print(tag,'AREA reset ->',tr_reset==a0['tr'], tr_reset)
        assert tr_reset==a0['tr'], (tr_reset, a0['tr'])
        cell = pg.locator('#hp691Tool rect[data-cell="100"]')
        cb = cell.bounding_box()
        pg.mouse.click(cb['x']+cb['width']/2, cb['y']+cb['height']/2); pg.wait_for_timeout(150)
        val1 = pg.evaluate("()=>({v:document.getElementById('hp691Value').textContent, filled:document.querySelectorAll('#hp691Tool rect[fill=\\\"#10a963\\\"]').length, tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        print(tag,'AREA cell tap',json.dumps(val1,ensure_ascii=False))
        assert val1['v']=='1' and val1['filled']==1
        x,y = btn('hp691Clear'); pg.mouse.click(x,y); pg.wait_for_timeout(150)
        val2 = pg.evaluate("()=>({v:document.getElementById('hp691Value').textContent, filled:document.querySelectorAll('#hp691Tool rect[fill=\\\"#10a963\\\"]').length})")
        print(tag,'AREA clear',json.dumps(val2))
        assert val2['v']=='—' and val2['filled']==0
        pg.mouse.click(cb['x']+cb['width']/2, cb['y']+cb['height']/2); pg.wait_for_timeout(150)
        pg.screenshot(path=f'{OUT}/local-ribeye-{tag}.png')

        # ============ FAT MODE ============
        x,y = btn('hp691Fat'); pg.mouse.click(x,y); pg.wait_for_timeout(300)
        f0 = pg.evaluate("""()=>{const g=document.getElementById('hp691Loupe');const tool=document.getElementById('hp691Tool');const path=tool.querySelector('path');const grip=tool.querySelector('rect[data-grip]');const grooves=[...tool.querySelectorAll('line')].filter(l=>l.getAttribute('stroke')==='#1f3b52');const h=document.getElementById('hp691Handle');return {loupe:g.children.length,tr:tool.getAttribute('transform'),hint:document.getElementById('hp691Status').textContent,label:document.getElementById('hp691Label').textContent,unit:document.getElementById('hp691Unit').textContent,opacity:tool.getAttribute('opacity'),pathD:path?path.getAttribute('d'):null,ticks:tool.querySelectorAll('line').length,handleKids:h.children.length,handleData:document.querySelectorAll('#hp691Handle [data-handle]').length,handleHtml:h.innerHTML.length,grip:grip?{x:+grip.getAttribute('x'),y:+grip.getAttribute('y'),w:+grip.getAttribute('width'),h:+grip.getAttribute('height')}:null,grooves:grooves.length,grooveOps:grooves.map(l=>l.getAttribute('stroke-opacity')),allHandles:document.querySelectorAll('[data-handle]').length}}""")
        print(tag,'FAT idle',json.dumps(f0,ensure_ascii=False))
        assert f0['loupe']==0 and f0['label']=='등지방두께' and f0['unit']=='mm' and f0['opacity']=='1' and f0['pathD'] and f0['ticks']>100
        assert '0~40mm' in f0['hint'] and '축소' not in f0['hint'] and '↻' not in f0['hint'], f0['hint']
        # green ↻ handle must be completely gone in backfat mode (no circle, no line, no data-handle)
        assert f0['handleKids']==0 and f0['handleHtml']==0 and f0['allHandles']==0, ('green handle still present', f0['handleKids'], f0['handleHtml'], f0['allHandles'])
        # right-hand grip: hit area starts 38 mm, grooves very faint on the rounded end
        assert f0['grip'] and abs(f0['grip']['x']-38)<0.01 and f0['grip']['w']>=34 and f0['grip']['y']<=-5 and f0['grip']['h']>=26, f0['grip']
        assert f0['grooves']==3 and all(float(o)<=0.4 for o in f0['grooveOps']), f0['grooveOps']
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536'
        pg.screenshot(path=f'{OUT}/local-backfat-idle-{tag}.png')

        # wheel in fat must not zoom and must not show loupe
        pg.mouse.move(svg_box['x']+svg_box['width']*0.5, svg_box['y']+svg_box['height']*0.5); pg.mouse.wheel(0,-400); pg.wait_for_timeout(200)
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536'
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0

        localClient = lambda lx,ly: pg.evaluate("""([lx,ly])=>{const tool=document.getElementById('hp691Tool');const svg=document.getElementById('hp691Svg');const p=svg.createSVGPoint();p.x=lx;p.y=ly;const c=p.matrixTransform(tool.getScreenCTM());return {x:c.x,y:c.y}}""",[lx,ly])

        # --- (1) BODY drag (0~38 mm): whole ruler translates in parallel, loupe appears during drag and STAYS after release ---
        g20 = localClient(20,7.5)
        pg.mouse.move(g20['x'],g20['y']); pg.mouse.down()
        pg.mouse.move(g20['x']+22, g20['y']+10, steps=4); pg.wait_for_timeout(120)
        L = pg.evaluate(LOUPE_JS)
        finger = {'x': g20['x']+22, 'y': g20['y']+10}
        print(tag,'FAT MOVE loupe', json.dumps({k:L.get(k) for k in ['children','texts','clip','border','detail','map0','map20','map40','lensScreen','focusScreen','leftScreen','rightScreen','stage','lensInsideStage','close']}, ensure_ascii=False))
        assert L['children']>0 and '0~40mm 돋보기' in L['texts'] and '0~3cm 돋보기' not in L['texts']
        assert L['border']['stroke']=='#0B6B53'
        assert L['map0']['inside'] and L['map20']['inside'] and L['map40']['inside'], 'ruler 0~40mm not inside lens'
        m = float(re.search(r'scale\(([-0-9.]+)\)', L['detail']).group(1))
        pxmm = parse_transform(L['toolTransform'])[3]
        print(tag,'FAT move mag', round(m,3), 'lensW(units)', round(L['clip']['w'],1), 'expected', round(46*pxmm*2.35,1), 'pxmm', round(pxmm,3), 'lensW(css px)', round(L['lensScreen']['w'],1))
        assert 2.15<=m<=2.4, m
        assert abs(L['clip']['w']-46*pxmm*2.35)<1.5, L['clip']['w']
        assert L['lensInsideStage']
        lo,hi=(192,224) if w==390 else (175,212)
        assert lo<=L['lensScreen']['w']<=hi, L['lensScreen']
        ls=L['lensScreen']
        def inside_lens(pt): return ls['x']-2<=pt['x']<=ls['x']+ls['w']+2 and ls['y']-2<=pt['y']<=ls['y']+ls['h']+2
        assert not inside_lens(L['focusScreen']) and not inside_lens(L['leftScreen']) and not inside_lens(L['rightScreen']) and not inside_lens(finger), (ls,L['focusScreen'],finger)
        # close × sits in the lens top-right corner and is tappable
        assert L['close'] and L['close']['pe']=='all' and L['close']['cursor']=='pointer' and L['close']['insideLens'] and 14<=L['close']['w']<=34, L['close']
        ctr_move = parse_transform(pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')"))
        pg.mouse.up(); pg.wait_for_timeout(200)
        after = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,texts:[...document.querySelectorAll('#hp691Loupe text')].map(t=>t.textContent),tr:document.getElementById('hp691Tool').getAttribute('transform'),angle:+document.getElementById('hp691Tool').getAttribute('transform').match(/rotate\\(([-0-9.]+)/)[1]})")
        print(tag,'FAT after body drag (finger lifted)', json.dumps(after))
        assert after['loupe']>0 and '0~40mm 돋보기' in after['texts'], 'loupe must persist after release'
        assert abs(after['angle'])<1e-6, ('body drag must translate, not rotate', after['angle'])
        tr_m = parse_transform(after['tr'])
        assert abs(tr_m[0]-ctr_move[0])<0.01 and abs(tr_m[1]-ctr_move[1])<0.01
        assert abs(tr_m[0]-parse_transform(f0['tr'])[0])>10, ('body drag did not translate', tr_m[0], f0['tr'])

        # --- (2) tiny × closes the loupe; moving the ruler again brings it back; 장비 원위치 hides it ---
        La = pg.evaluate(LOUPE_JS)
        assert La['children']>0 and '0~40mm 돋보기' in La['texts'] and La['close'] and La['close']['pe']=='all'
        lsA=La['lensScreen']
        def inside_lensA(pt): return lsA['x']-2<=pt['x']<=lsA['x']+lsA['w']+2 and lsA['y']-2<=pt['y']<=lsA['y']+lsA['h']+2
        assert not inside_lensA(La['focusScreen']) and not inside_lensA(La['leftScreen']) and not inside_lensA(La['rightScreen']), ('lens covers 0~40mm after release', lsA, La['leftScreen'], La['rightScreen'])
        pg.screenshot(path=f'{OUT}/local-backfat-loupe-after-release-{tag}.png')
        cxy = La['close']
        pg.mouse.click(cxy['x'], cxy['y']); pg.wait_for_timeout(200)
        closed = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        print(tag,'FAT × close', json.dumps(closed))
        assert closed['loupe']==0, 'loupe not dismissed by ×'
        assert closed['tr']==after['tr'], '× must not move the ruler'
        g30 = localClient(30,7.5)
        pg.mouse.move(g30['x'],g30['y']); pg.mouse.down(); pg.mouse.move(g30['x']-6,g30['y']+3,steps=2); pg.wait_for_timeout(100)
        # 30 mm is still body zone -> translate
        re_l = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        pg.mouse.up(); pg.wait_for_timeout(150)
        re_after = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,angle:+document.getElementById('hp691Tool').getAttribute('transform').match(/rotate\\(([-0-9.]+)/)[1]})")
        print(tag,'FAT re-show after touch', json.dumps({'during':re_l['loupe'],'after':re_after}))
        assert re_l['loupe']>0 and re_after['loupe']>0 and abs(re_after['angle'])<1e-6, re_after
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        rst = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        print(tag,'FAT reset', json.dumps(rst))
        assert rst['loupe']==0 and rst['tr']==f0['tr'], rst

        # --- (3) RIGHT END grip (38 mm ~ tip): rotates around the fixed left 0 mm tip ---
        pivot0 = localClient(0,7.5); g50 = localClient(50,7.5)
        pg.mouse.move(g50['x'],g50['y']); pg.mouse.down()
        ang=math.radians(22.0)
        def rot_about(pt, c, a):
            dx,dy=pt['x']-c['x'],pt['y']-c['y']
            return {'x':c['x']+dx*math.cos(a)-dy*math.sin(a), 'y':c['y']+dx*math.sin(a)+dy*math.cos(a)}
        mv=rot_about(g50,pivot0,ang)
        pg.mouse.move(mv['x'],mv['y'],steps=6); pg.wait_for_timeout(120)
        Lr=pg.evaluate(LOUPE_JS); tr_during=parse_transform(Lr['toolTransform'])
        pivot_during=localClient(0,7.5)
        print(tag,'FAT ROTATE during', json.dumps({'angle':round(tr_during[2],1),'pivotShift':round(math.hypot(pivot_during['x']-pivot0['x'],pivot_during['y']-pivot0['y']),3),'loupe':Lr['children'],'texts':Lr['texts'],'map0':Lr['map0']['inside'],'map40':Lr['map40']['inside']}))
        assert Lr['children']>0 and '0~40mm 돋보기' in Lr['texts']
        assert 18<=tr_during[2]<=26, tr_during[2]
        assert math.hypot(pivot_during['x']-pivot0['x'],pivot_during['y']-pivot0['y'])<0.75, 'left 0mm pivot moved during right-hand turn'
        assert Lr['map0']['inside'] and Lr['map40']['inside']
        pg.screenshot(path=f'{OUT}/local-backfat-grip-rotate-{tag}.png')
        pg.mouse.up(); pg.wait_for_timeout(200)
        rot_after = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        pivot_after=localClient(0,7.5)
        tr_after=parse_transform(rot_after['tr'])
        print(tag,'FAT ROTATE after release', json.dumps({'angle':round(tr_after[2],1),'pivotShift':round(math.hypot(pivot_after['x']-pivot0['x'],pivot_after['y']-pivot0['y']),3),'loupe':rot_after['loupe'],'centerShift':round(math.hypot(tr_after[0]-tr_during[0],tr_after[1]-tr_during[1]),2)}))
        assert rot_after['loupe']>0, 'loupe must persist after turning'
        assert abs(tr_after[2]-tr_during[2])<0.05 and math.hypot(pivot_after['x']-pivot0['x'],pivot_after['y']-pivot0['y'])<0.75
        # center S.x,S.y must have swung around the fixed 0mm tip (not stay put like a center-anchored turn)
        t0f=parse_transform(f0['tr']); piv0u=(t0f[0]-36.4*t0f[3], t0f[1])
        ra=math.radians(tr_after[2]); pivAfterU=(tr_after[0]-36.4*t0f[3]*math.cos(ra), tr_after[1]-36.4*t0f[3]*math.sin(ra))
        print(tag,'FAT rotate pivot(user) shift', json.dumps({'before':[round(v,2) for v in piv0u],'after':[round(v,2) for v in pivAfterU],'centerSwing':round(math.hypot(tr_after[0]-t0f[0],tr_after[1]-t0f[1]),1)}))
        assert math.hypot(pivAfterU[0]-piv0u[0],pivAfterU[1]-piv0u[1])<0.3, ('0 mm tip moved in photo coords', piv0u, pivAfterU)
        assert math.hypot(tr_after[0]-t0f[0],tr_after[1]-t0f[1])>80, ('center did not swing around the 0 mm pivot', tr_after)

        # --- (4) generous grip hit area: touching slightly above the right end (local y=-4) still turns the ruler ---
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0
        pivot0b = localClient(0,7.5); g50b = localClient(50,-4)
        pg.mouse.move(g50b['x'],g50b['y']); pg.mouse.down()
        mv2=rot_about(g50b,pivot0b,math.radians(-14.0))
        pg.mouse.move(mv2['x'],mv2['y'],steps=5); pg.wait_for_timeout(120)
        tr_g=parse_transform(pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')"))
        piv_g=localClient(0,7.5)
        pg.mouse.up(); pg.wait_for_timeout(150)
        print(tag,'FAT grip hit y=-4', json.dumps({'angle':round(tr_g[2],1),'pivotShift':round(math.hypot(piv_g['x']-pivot0b['x'],piv_g['y']-pivot0b['y']),3),'loupeAfter':pg.evaluate("document.getElementById('hp691Loupe').children.length")}))
        assert -18<=tr_g[2]<=-10, tr_g[2]
        assert math.hypot(piv_g['x']-pivot0b['x'],piv_g['y']-pivot0b['y'])<0.75
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")>0

        # --- (5) two-finger rotation still works: loupe during and stays after, no zoom ---
        pinch_fat = """()=>{
          const svg=document.getElementById('hp691Svg');const r=svg.getBoundingClientRect();
          const cx=r.x+r.width*0.45, cy=r.y+r.height*0.47;
          const tr0=document.getElementById('hp691Tool').getAttribute('transform');const vb0=svg.getAttribute('viewBox');
          const ev=(type,id,x,y)=>svg.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,pointerType:'touch',button:0,isPrimary:id===51}));
          ev('pointerdown',51,cx-35,cy-15); ev('pointerdown',52,cx+35,cy+15);
          const a=Math.PI/3;
          const rot=(px,py)=>[cx+(px-cx)*Math.cos(a)-(py-cy)*Math.sin(a),cy+(px-cx)*Math.sin(a)+(py-cy)*Math.cos(a)];
          let p1=rot(cx-35,cy-15),p2=rot(cx+35,cy+15);
          ev('pointermove',51,p1[0],p1[1]); ev('pointermove',52,p2[0],p2[1]);
          const during={tr:document.getElementById('hp691Tool').getAttribute('transform'),vb:svg.getAttribute('viewBox'),loupe:document.getElementById('hp691Loupe').children.length,texts:[...document.querySelectorAll('#hp691Loupe text')].map(t=>t.textContent)};
          ev('pointerup',51,p1[0],p1[1]); ev('pointerup',52,p2[0],p2[1]);
          return {tr0,during,after:document.getElementById('hp691Tool').getAttribute('transform'),loupeAfter:document.getElementById('hp691Loupe').children.length,vb0,vbAfter:svg.getAttribute('viewBox')};
        }"""
        pf=pg.evaluate(pinch_fat)
        print(tag,'FAT pinch', json.dumps({'angleBefore':parse_transform(pf['tr0'])[2],'angleDuring':parse_transform(pf['during']['tr'])[2],'duringLoupe':pf['during']['loupe'],'texts':pf['during']['texts'],'loupeAfter':pf['loupeAfter'],'vb':pf['vbAfter']}))
        assert pf['during']['loupe']>0 and '0~40mm 돋보기' in pf['during']['texts']
        assert pf['loupeAfter']>0, 'loupe must persist after pinch'
        assert pf['vbAfter']=='0 0 1536 1536' and pf['during']['vb']=='0 0 1536 1536'
        assert abs(parse_transform(pf['during']['tr'])[2]-parse_transform(pf['tr0'])[2])>15
        # reset while loupe is visible -> hidden (장비 원위치 state)
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0

        # --- (6) tap two points on photo to measure (in reset state): loupe stays hidden, marks appear ---
        sb = pg.locator('#hp691Svg').bounding_box()
        p1=(sb['x']+sb['width']*0.12, sb['y']+sb['height']*0.10)
        p2=(sb['x']+sb['width']*0.12, sb['y']+sb['height']*0.30)
        pg.mouse.click(*p1); pg.wait_for_timeout(120)
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0
        pg.mouse.click(*p2); pg.wait_for_timeout(150)
        mk=pg.evaluate("()=>({circles:document.querySelectorAll('#hp691Points circle').length,lines:document.querySelectorAll('#hp691Points line').length,v:document.getElementById('hp691Value').textContent,loupe:document.getElementById('hp691Loupe').children.length})")
        print(tag,'FAT marks', json.dumps(mk))
        assert mk['circles']==2 and mk['lines']==1 and mk['v'] not in ('—','0') and mk['loupe']==0

        # --- (7) ruler dragged outside the photo: loupe hides even though the ruler was touched ---
        out_js = """()=>{
          const svg=document.getElementById('hp691Svg'), tool=document.getElementById('hp691Tool');
          const p=svg.createSVGPoint(); p.x=20; p.y=7.5; const c=p.matrixTransform(tool.getScreenCTM());
          const ev=(type,x,y,el)=>(el||svg).dispatchEvent(new PointerEvent(type,{pointerId:61,clientX:x,clientY:y,bubbles:true,pointerType:'touch',button:0,isPrimary:true}));
          ev('pointerdown',c.x,c.y,tool);
          const during0=document.getElementById('hp691Loupe').children.length;
          ev('pointermove',c.x-900,c.y);
          const duringOut=document.getElementById('hp691Loupe').children.length;
          ev('pointerup',c.x-900,c.y);
          return {during0,duringOut,after:document.getElementById('hp691Loupe').children.length,tr:tool.getAttribute('transform')};
        }"""
        oo=pg.evaluate(out_js)
        print(tag,'FAT out-of-photo', json.dumps({'duringIn':oo['during0'],'duringOut':oo['duringOut'],'afterOut':oo['after']}))
        assert oo['during0']>0 and oo['duringOut']==0 and oo['after']==0, oo
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        assert pg.evaluate("()=>({l:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")=={'l':0,'tr':f0['tr']}
        pg.screenshot(path=f'{OUT}/local-backfat-final-idle-{tag}.png')

        # final page errors / overflow
        print(tag,'errors',errs)
        assert not errs, errs
        ov=pg.evaluate("()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,dsw:document.getElementById('hp691Measure').scrollWidth,dcw:document.getElementById('hp691Measure').clientWidth})")
        print(tag,'overflow', json.dumps(ov))
        assert ov['sw']<=ov['iw'] and ov['dsw']<=ov['dcw']
        ctx.close(); b.close()

run(390,844,'390x844')
run(360,780,'360x780')
srv.shutdown()
print('PASS: V5.8.86 사진 측정 — 등지방 녹색 ↻ 삭제·오른손 그립(몸통 0~38mm 평행 이동·오른쪽 38mm~ 끝 잡고 왼쪽 0mm 축 회전·위아래 넉넉한 히트영역·연한 그립 홈 3개), 0~40mm 돋보기 2.35x·이동/회전 중 및 손 뗀 뒤 유지·× 닫기·재터치 재표시·장비 원위치/사진 밖 숨김, 두 손가락 회전, 두 지점 두께 측정, 등심단면적 ↻·격자·이동·회전 유지 + 실물 면적자 굵은 기준선 11개(세로 1열 왼쪽·7열 오른쪽·10열 왼쪽(10~1행)·10열 오른쪽 / 가로 15행 상단·11~14행 구분·10행 상단·1행 하단 · 1.6px = 0.62px의 2.58배), 홈 V5.8.86(썸 카드 82px·패딩 0·썸네일 카드 경계에 꽉·위 0px·아래 6px · 오전 브리핑 72px · 매입수첩 75.3px -10% 가운데 맞춤), 390·360 pageerror 0·가로 넘침 0')
