"""V5.8.84 사진 측정 실습 — 확대/축소 제거(등심단면적·등지방두께), 등지방자 이동·회전 중 왼쪽 0~3cm 돋보기(2.75x·자동 코너·손 떼면 숨김), 면적자 이동·회전·격자 선택·원위치·지우기 유지."""
import os, threading, json, math, tempfile
os.environ['LD_LIBRARY_PATH'] = '/workspace/tmp/debroot/usr/lib/x86_64-linux-gnu:' + os.environ.get('LD_LIBRARY_PATH', '')
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Q(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webp': 'image/webp'}
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self, *a): pass
port=8824
srv = ThreadingHTTPServer(('127.0.0.1', port), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
OUT=tempfile.mkdtemp(prefix='hp691-v5884-')
CHROME=os.environ.get('HANWOO_CHROMIUM')

def parse_transform(tr):
    # "translate(x y) rotate(a) scale(s) translate(cx cy)"
    import re
    nums = re.findall(r'-?\d+\.?\d*(?:e-?\d+)?', tr)
    return [float(n) for n in nums]

LOUPE_JS = """() => {
  const svg=document.getElementById('hp691Svg'), g=document.getElementById('hp691Loupe');
  const clip=document.getElementById('hp691LoupeClipRect');
  const detail=g.querySelector('g[clip-path] > g');
  const tool=document.getElementById('hp691Tool');
  const r=g.querySelector('rect[stroke="#0B6B53"]');
  const out={children:g.children.length, texts:[...g.querySelectorAll('text')].map(t=>t.textContent), detail: detail?detail.getAttribute('transform'):null};
  if(!clip||!r) return out;
  const cl={x:+clip.getAttribute('x'),y:+clip.getAttribute('y'),w:+clip.getAttribute('width'),h:+clip.getAttribute('height'),rx:+clip.getAttribute('rx')};
  out.clip=cl; out.border={stroke:r.getAttribute('stroke'),sw:+r.getAttribute('stroke-width')};
  out.viewBox=svg.getAttribute('viewBox');
  const sctm=svg.getScreenCTM();
  const toScreen=(ux,uy)=>{const s=svg.createSVGPoint();s.x=ux;s.y=uy;return s.matrixTransform(sctm)};
  const lensTL=toScreen(cl.x,cl.y), lensBR=toScreen(cl.x+cl.w,cl.y+cl.h);
  out.lensScreen={x:lensTL.x,y:lensTL.y,w:lensBR.x-lensTL.x,h:lensBR.y-lensTL.y};
  // where ruler local marks (mm) land on screen on the main canvas
  const toolScreen=(lx,ly)=>{const p=svg.createSVGPoint();p.x=lx;p.y=ly;const scr=p.matrixTransform(tool.getScreenCTM());return {x:scr.x,y:scr.y}};
  const inLensScreen=(pt)=>pt.x>=lensTL.x-0.5&&pt.x<=lensBR.x+0.5&&pt.y>=lensTL.y-0.5&&pt.y<=lensBR.y+0.5;
  const Mt=tool.transform.baseVal.consolidate().matrix, Md=detail.transform.baseVal.consolidate().matrix;
  const mk=(lx)=>{const p=toolScreen(lx,7.5);const q=svg.createSVGPoint();q.x=lx;q.y=7.5;let u=q.matrixTransform(Mt);u=u.matrixTransform(Md);return {mainScreen:p,lensX:u.x,lensY:u.y,inside:u.x>=cl.x-0.01&&u.x<=cl.x+cl.w+0.01&&u.y>=cl.y-0.01&&u.y<=cl.y+cl.h+0.01,mainScreenInsideLens:inLensScreen(p)}};
  out.map0=mk(0); out.map15=mk(15); out.map30=mk(30);
  out.focusScreen=toolScreen(15,7.5); out.leftScreen=toolScreen(0,7.5); out.rightScreen=toolScreen(30,7.5);
  // lens-local projection of ruler marks through the loupe detail transform (must land inside lens coords)
  const inLensDetail=(lx,ly)=>{const p=svg.createSVGPoint();p.x=lx;p.y=ly;const scr=p.matrixTransform(tool.getScreenCTM());const d=scr.matrixTransform(detail.getScreenCTM().inverse());return {x:d.x,y:d.y,inside:d.x>=cl.x-0.01&&d.x<=cl.x+cl.w+0.01&&d.y>=cl.y-0.01&&d.y<=cl.y+cl.h+0.01}};
  out.note='detail inverse gives main-canvas user coords';
  const tt=tool.getAttribute('transform');
  out.toolTransform=tt;
  const stage=svg.getBoundingClientRect(); out.stage={x:stage.x,y:stage.y,w:stage.width,h:stage.height};
  out.lensInsideStage=cl.x>=0&&cl.y>=0&&cl.x+cl.w<=1536.01&&cl.y+cl.h<=1536.01;
  return out;
}"""

def run(w,h,tag):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']) if CHROME else p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width':w,'height':h}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('pageerror:'+str(e)))
        pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' and '404' not in m.text and 'Failed to load resource' not in m.text else None)
        pg.add_init_script("try{localStorage.setItem('hpWelcomeSeenV1','1')}catch(e){}")
        pg.goto(f'http://127.0.0.1:{port}/index.html?v=v5884', wait_until='domcontentloaded', timeout=60000)
        pg.wait_for_timeout(2500)
        ver = pg.evaluate("document.querySelector('.sh-version')?.textContent")
        assert ver and ver.strip()=='V5.8.84', ver
        pg.evaluate("document.getElementById('hp691Launch').click()")
        pg.wait_for_selector('#hp691Measure[open]', timeout=5000)
        pg.wait_for_function("document.getElementById('hp691Photo').getAttribute('visibility')==='visible' && document.getElementById('hp691Status').textContent.includes('실습 01')", timeout=15000)
        pg.wait_for_timeout(300)

        # ---- common: no zoom/old loupe controls anywhere in dialog ----
        info = pg.evaluate("""()=>{const d=document.getElementById('hp691Measure');const btns=[...d.querySelectorAll('button')].map(b=>b.textContent.trim());return {btns,zoomIn:!!document.getElementById('hp691ZoomIn'),zoomOut:!!document.getElementById('hp691ZoomOut'),loupeBtn:!!document.getElementById('hp691LoupeBtn'),status:document.getElementById('hp691Status').textContent,docSW:document.documentElement.scrollWidth,innerW:innerWidth,dialogOverflow:d.scrollWidth>d.clientWidth,dialogOpen:d.open}}""")
        print(tag,'COMMON',json.dumps(info,ensure_ascii=False))
        assert not info['zoomIn'] and not info['zoomOut'] and not info['loupeBtn']
        assert not any(('축소' in t or '확대' in t) for t in info['btns']), info['btns']
        assert info['docSW']<=w, info
        assert not info['dialogOverflow']

        # ============ AREA MODE ============
        a0 = pg.evaluate("()=>({vb:document.getElementById('hp691Svg').getAttribute('viewBox'),tr:document.getElementById('hp691Tool').getAttribute('transform'),loupe:document.getElementById('hp691Loupe').children.length,cellFill:document.querySelectorAll('#hp691Tool rect[fill=\"#10a963\"]').length,label:document.getElementById('hp691Label').textContent,unit:document.getElementById('hp691Unit').textContent})")
        print(tag,'AREA init',json.dumps(a0,ensure_ascii=False))
        assert a0['vb']=='0 0 1536 1536' and a0['loupe']==0 and a0['label']=='등심단면적' and a0['unit']=='cm²'
        # wheel must not zoom
        svg_box = pg.locator('#hp691Svg').bounding_box()
        pg.mouse.move(svg_box['x']+svg_box['width']*0.5, svg_box['y']+svg_box['height']*0.5)
        pg.mouse.wheel(0,-500); pg.wait_for_timeout(250)
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536', 'wheel zoomed'
        # drag ruler (move)
        tb = pg.locator('#hp691Tool').bounding_box()
        cx, cy = tb['x']+tb['width']*0.5, tb['y']+tb['height']*0.5
        pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+25,cy+18,steps=5); pg.wait_for_timeout(80)
        mid = pg.evaluate("()=>({tr:document.getElementById('hp691Tool').getAttribute('transform'),loupe:document.getElementById('hp691Loupe').children.length,vb:document.getElementById('hp691Svg').getAttribute('viewBox')})")
        pg.mouse.up(); pg.wait_for_timeout(80)
        t1 = parse_transform(mid['tr']); t0=parse_transform(a0['tr'])
        print(tag,'AREA move',json.dumps({'dx':round(t1[0]-t0[0],1),'dy':round(t1[1]-t0[1],1),'loupe':mid['loupe'],'vb':mid['vb']}))
        assert abs(t1[0]-t0[0])>10 and abs(t1[1]-t0[1])>8 and mid['loupe']==0 and mid['vb']=='0 0 1536 1536'
        # rotate via handle
        hb = pg.locator('#hp691Handle circle[data-handle]').last.bounding_box()
        hx,hy = hb['x']+hb['width']/2, hb['y']+hb['height']/2
        tbx = pg.locator('#hp691Tool').bounding_box(); ccx,ccy = tbx['x']+tbx['width']/2, tbx['y']+tbx['height']/2
        pg.mouse.move(hx,hy); pg.mouse.down()
        # move handle by rotating +0.35 rad around tool center
        rx,ry = hx-ccx, hy-ccy; ang=0.35
        nx,ny = ccx+rx*math.cos(ang)-ry*math.sin(ang), ccy+rx*math.sin(ang)+ry*math.cos(ang)
        pg.mouse.move(nx,ny,steps=6); pg.wait_for_timeout(80)
        ang_txt = pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')")
        pg.mouse.up(); pg.wait_for_timeout(80)
        rot = parse_transform(ang_txt)[2]
        print(tag,'AREA rotate',rot)
        assert abs(rot)>5 and abs(rot)<60
        # pinch (two finger) in area: rotation only, no zoom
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
        # 장비 원위치 resets transform
        pg.mouse.click(pg.evaluate("(()=>{const r=document.getElementById('hp691Reset').getBoundingClientRect();return r.x+r.width/2})()"), pg.evaluate("(()=>{const r=document.getElementById('hp691Reset').getBoundingClientRect();return r.y+r.height/2})()"))
        pg.wait_for_timeout(200)
        tr_reset = pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')")
        print(tag,'AREA reset ->',tr_reset==a0['tr'], tr_reset)
        assert tr_reset==a0['tr'], (tr_reset, a0['tr'])
        # grid cell tap
        cell = pg.locator('#hp691Tool rect[data-cell="100"]')
        cb = cell.bounding_box()
        # make sure cell visible inside stage (scroll dialog if needed)
        pg.mouse.click(cb['x']+cb['width']/2, cb['y']+cb['height']/2); pg.wait_for_timeout(150)
        val1 = pg.evaluate("()=>({v:document.getElementById('hp691Value').textContent, filled:document.querySelectorAll('#hp691Tool rect[fill=\"#10a963\"]').length, tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        print(tag,'AREA cell tap',json.dumps(val1,ensure_ascii=False))
        assert val1['v']=='1' and val1['filled']==1
        # 선택 지우기
        btn = lambda i: pg.evaluate("(id)=>{const r=document.getElementById(id).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", i)
        x,y = btn('hp691Clear'); pg.mouse.click(x,y); pg.wait_for_timeout(150)
        val2 = pg.evaluate("()=>({v:document.getElementById('hp691Value').textContent, filled:document.querySelectorAll('#hp691Tool rect[fill=\"#10a963\"]').length})")
        print(tag,'AREA clear',json.dumps(val2))
        assert val2['v']=='—' and val2['filled']==0
        # re-select one cell for the area screenshot (more illustrative)
        pg.mouse.click(cb['x']+cb['width']/2, cb['y']+cb['height']/2); pg.wait_for_timeout(150)
        pg.screenshot(path=f'{OUT}/local-ribeye-{tag}.png')

        # ============ FAT MODE ============
        x,y = btn('hp691Fat'); pg.mouse.click(x,y); pg.wait_for_timeout(300)
        f0 = pg.evaluate("()=>{const g=document.getElementById('hp691Loupe');const tool=document.getElementById('hp691Tool');const path=tool.querySelector('path');return {loupe:g.children.length,tr:tool.getAttribute('transform'),hint:document.getElementById('hp691Status').textContent,label:document.getElementById('hp691Label').textContent,unit:document.getElementById('hp691Unit').textContent,opacity:tool.getAttribute('opacity'),pathD:path?path.getAttribute('d'):null,ticks:tool.querySelectorAll('line').length}}")
        print(tag,'FAT idle',json.dumps(f0,ensure_ascii=False))
        assert f0['loupe']==0 and f0['label']=='등지방두께' and f0['unit']=='mm' and f0['opacity']=='1' and f0['pathD'] and f0['ticks']>100
        assert '0~3cm' in f0['hint'] and '축소' not in f0['hint'] and '확대해 보여줍니다' not in f0['hint']
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536'
        pg.screenshot(path=f'{OUT}/local-backfat-idle-{tag}.png')

        # wheel in fat must not zoom and must not show loupe
        pg.mouse.move(svg_box['x']+svg_box['width']*0.5, svg_box['y']+svg_box['height']*0.5); pg.mouse.wheel(0,-400); pg.wait_for_timeout(200)
        assert pg.evaluate("document.getElementById('hp691Svg').getAttribute('viewBox')")=='0 0 1536 1536'
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0

        # --- drag the fat ruler and inspect the loupe during drag ---
        ftb = pg.locator('#hp691Tool').bounding_box()
        fcx, fcy = ftb['x']+ftb['width']*0.5, ftb['y']+ftb['height']*0.5
        pg.mouse.move(fcx,fcy); pg.mouse.down()
        pg.mouse.move(fcx+22, fcy+10, steps=4); pg.wait_for_timeout(120)
        L = pg.evaluate(LOUPE_JS)
        finger = {'x': fcx+22, 'y': fcy+10}
        print(tag,'FAT DRAG loupe', json.dumps({k:L[k] for k in ['children','texts','clip','border','detail','map0','map15','map30','lensScreen','focusScreen','leftScreen','rightScreen','stage','lensInsideStage']}, ensure_ascii=False))
        assert L['children']>0 and '0~3cm 돋보기' in L['texts']
        assert L['border']['stroke']=='#0B6B53'
        assert L['map0']['inside'] and L['map30']['inside'] and L['map15']['inside'], 'ruler 0~3cm not inside lens'
        # magnification ~2.75
        import re
        m = float(re.search(r'scale\(([-0-9.]+)\)', L['detail']).group(1))
        pxmm = parse_transform(L['toolTransform'])[3]
        print(tag,'FAT drag mag', round(m,3), 'lensW(units)', round(L['clip']['w'],1), 'expected', round(36*pxmm*2.75,1), 'pxmm', round(pxmm,3))
        assert 2.5<=m<=3.0, m
        assert abs(L['clip']['w']-36*pxmm*m)<1.0
        assert L['lensInsideStage']
        # lens must not cover focus / 0-3cm region / finger
        ls=L['lensScreen']
        def inside_lens(pt): return ls['x']-2<=pt['x']<=ls['x']+ls['w']+2 and ls['y']-2<=pt['y']<=ls['y']+ls['h']+2
        assert not inside_lens(L['focusScreen']) and not inside_lens(L['leftScreen']) and not inside_lens(L['rightScreen']) and not inside_lens(finger), (ls,L['focusScreen'],finger)
        pg.screenshot(path=f'{OUT}/local-backfat-loupe-{tag}.png')
        pg.mouse.up(); pg.wait_for_timeout(150)
        after = pg.evaluate("()=>({loupe:document.getElementById('hp691Loupe').children.length,tr:document.getElementById('hp691Tool').getAttribute('transform')})")
        print(tag,'FAT after drag', json.dumps(after))
        assert after['loupe']==0
        assert after['tr']!=f0['tr']

        # --- rotate via handle in fat mode ---
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        hb = pg.locator('#hp691Handle circle[data-handle]').last.bounding_box()
        hx,hy=hb['x']+hb['width']/2,hb['y']+hb['height']/2
        tbx=pg.locator('#hp691Tool').bounding_box(); ccx,ccy=tbx['x']+tbx['width']/2, tbx['y']+tbx['height']/2
        pg.mouse.move(hx,hy); pg.mouse.down()
        rx,ry=hx-ccx,hy-ccy; ang=-0.5
        nx,ny=ccx+rx*math.cos(ang)-ry*math.sin(ang), ccy+rx*math.sin(ang)+ry*math.cos(ang)
        pg.mouse.move(nx,ny,steps=5); pg.wait_for_timeout(120)
        Lr=pg.evaluate(LOUPE_JS)
        tr_rot=pg.evaluate("document.getElementById('hp691Tool').getAttribute('transform')")
        assert Lr['children']>0 and '0~3cm 돋보기' in Lr['texts'], 'loupe missing during handle rotate'
        assert Lr['map0']['inside'] and Lr['map30']['inside']
        pg.mouse.up(); pg.wait_for_timeout(150)
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0
        print(tag,'FAT rotate', round(parse_transform(tr_rot)[2],1), 'loupe during ok, hidden after')

        # --- two-finger rotation in fat mode: loupe during, hidden after, angle changes, no zoom ---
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
        dAng=parse_transform(pf['after'])[2]-parse_transform(pf['during']['tr'])[2]
        print(tag,'FAT pinch', json.dumps({'angleBefore':parse_transform(pf['tr0'])[2],'angleDuring':parse_transform(pf['during']['tr'])[2],'duringLoupe':pf['during']['loupe'],'texts':pf['during']['texts'],'loupeAfter':pf['loupeAfter'],'vb':pf['vbAfter']}))
        assert pf['during']['loupe']>0 and '0~3cm 돋보기' in pf['during']['texts']
        assert pf['loupeAfter']==0 and pf['vbAfter']=='0 0 1536 1536'
        assert abs(parse_transform(pf['during']['tr'])[2]-parse_transform(pf['tr0'])[2])>15

        # --- tap two points on photo to measure (fat): loupe stays hidden, marks appear ---
        pg.mouse.click(*btn('hp691Reset')); pg.wait_for_timeout(200)
        sb = pg.locator('#hp691Svg').bounding_box()
        # photo corners far from ruler (ruler across middle)
        p1=(sb['x']+sb['width']*0.12, sb['y']+sb['height']*0.10)
        p2=(sb['x']+sb['width']*0.12, sb['y']+sb['height']*0.30)
        pg.mouse.click(*p1); pg.wait_for_timeout(120)
        assert pg.evaluate("document.getElementById('hp691Loupe').children.length")==0
        pg.mouse.click(*p2); pg.wait_for_timeout(150)
        mk=pg.evaluate("()=>({circles:document.querySelectorAll('#hp691Points circle').length,lines:document.querySelectorAll('#hp691Points line').length,v:document.getElementById('hp691Value').textContent,loupe:document.getElementById('hp691Loupe').children.length})")
        print(tag,'FAT marks', json.dumps(mk))
        assert mk['circles']==2 and mk['lines']==1 and mk['v'] not in ('—','0') and mk['loupe']==0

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
print('PASS: V5.8.84 사진 측정 — 확대·축소 버튼/동작 제거(등심단면적·등지방두께), 면적자 이동·회전·두 손가락 회전·격자 선택·선택 지우기·장비 원위치, 등지방자 기본 표시, 이동·회전·두 손가락 회전 중 0~3cm 돋보기(2.75x·눈금 0/15/30mm 렌즈 안·손가락과 0~3cm 영역 비가림·자동 코너), 손 떼면 숨김, 두 지점 두께 측정, 390·360 pageerror 0·가로 넘침 0')
