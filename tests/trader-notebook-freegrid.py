"""V5.8.79 오늘 매입수첩 자유 위치 격자(번호판·경매 중) — 빈 칸 아래 아무 곳이나 이동, 새로고침·탭 공유, 번호순 재정렬, 겹침 없음."""
import json, os, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
port=8812
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',port),Handler); threading.Thread(target=server.serve_forever,daemon=True).start()
KEY='hanwoo.trader-notebook.v1'; DAY='2027-01-02'
NUMS=['11','12','19','99','111','151','166','665','1111','88','55']
def row(n): return {'id':'id-'+n,'number':n,'orderId':'','mark':'none','markColor':'gray','status':'candidate','quality':'','yieldEval':'','seenSex':'','seenGrade':'','seenYield':'','area':'','cap':'','memo':'','sex':'','grade':'','detail':'','yieldGrade':'','weight':'','defect':'','price':'','winner':''}
# 기존(V5.8.78) 저장 데이터: slots 없이 manualOrder만 있는 백업 — 0,1,2… 촘촘한 칸으로 이어받아야 한다.
legacy={'version':1,'days':{DAY:{'orders':[],'items':[row(n) for n in NUMS],'manualOrder':['id-'+n for n in NUMS]}}}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('HANWOO_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    errs=[]; page.on('pageerror',lambda e: errs.append(str(e)))
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(f'http://127.0.0.1:{port}') or r.request.url.startswith('data:') else r.abort())
    def open_book():
        if page.locator('#hpWelcome').is_visible():page.locator('#hpwStart').click()
        page.evaluate("v5Select('홈')"); page.wait_for_timeout(2200)
        page.locator('#hnEntry').click(); page.wait_for_timeout(350)
    def numbers(): return page.locator('#hnNumberBoard .hnTileNumber').all_text_contents()
    def tile(number): return page.locator('#hnNumberBoard button').filter(has=page.get_by_text(number,exact=True))
    def slots(): return page.evaluate("()=>Object.fromEntries([...document.querySelectorAll('#hnNumberBoard .hnTile')].map(el=>[el.querySelector('.hnTileNumber').textContent,Number(el.dataset.slot)]))")
    def cell_center(slot):
        return page.evaluate("""(slot)=>{const b=document.querySelector('#hnNumberBoard');const cs=getComputedStyle(b);const cols=cs.gridTemplateColumns.split(' ').filter(Boolean);const colW=parseFloat(cols[0]),rowH=parseFloat(cs.gridAutoRows),gx=parseFloat(cs.columnGap)||0,gy=parseFloat(cs.rowGap)||0;const r=b.getBoundingClientRect(),n=cols.length,row=Math.floor(slot/n),col=slot%n;return {x:r.left+col*(colW+gx)+colW/2,y:r.top+row*(rowH+gy)+rowH/2,cols:n,rowH,top:r.top,bottom:r.bottom}}""", slot)
    def grid_info(): return page.evaluate("""()=>{const b=document.querySelector('#hnNumberBoard'),l=document.querySelector('#hnList'),f=document.querySelector('#hnFilters');const r=b.getBoundingClientRect(),lr=l.getBoundingClientRect();return {children:b.children.length,slots:b.querySelectorAll('.hnSlot').length,tileCount:b.querySelectorAll('.hnTile').length,scrollW:l.scrollWidth,clientW:l.clientWidth,boardRight:r.right,listRight:lr.right,listBottom:lr.bottom,filterTop:f.getBoundingClientRect().top,sort:document.querySelector('#hnSort').value,status:document.querySelector('#hnStatus').textContent}}""")
    touch=page.context.new_cdp_session(page)
    def touch_start(pt): touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':pt['x'],'y':pt['y']}]})
    def touch_move(pt): touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':pt['x'],'y':pt['y']}]})
    def touch_end(kind='touchEnd'): touch.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[]})
    def center(number):
        b=tile(number).bounding_box(); return {'x':b['x']+b['width']/2,'y':b['y']+b['height']/2}
    def drag_to_slot(number,slot,mid=None):
        touch_start(center(number)); page.wait_for_timeout(80)
        t=cell_center(slot); touch_move(t); page.wait_for_timeout(160)
        if mid: mid()
        touch_end(); page.wait_for_function("!document.querySelector('.hnDragGhost')"); page.wait_for_timeout(260)
    page.goto(f'http://127.0.0.1:{port}/',wait_until='domcontentloaded')
    page.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))",[KEY,legacy])
    page.reload(wait_until='domcontentloaded'); page.wait_for_timeout(1200); open_book()
    # 1) 기존 manualOrder 백업 → slots 없이도 0..10 촘촘한 칸으로 이어받음
    assert page.locator('#hnSort').input_value()=='manual'
    assert numbers()==NUMS, numbers()
    assert slots()=={n:i for i,n in enumerate(NUMS)}
    assert grid_info()['children']==11 and grid_info()['slots']==0
    assert errs==[], errs
    # 2) Row 5(9열 기준 5번째 줄) 빈 칸으로 55 끌어 놓기 — 끌고 있는 동안 점선 빈칸 표시, 놓으면 빈 줄은 그대로 비어 있음
    page.locator('#hnMove').click(); page.wait_for_timeout(150)
    target=4*cell_center(0)['cols']+1
    seen={}
    def mid():
        seen.update(page.evaluate("""()=>{const b=document.querySelector('#hnNumberBoard');const d=document.querySelector('.hnDropSlot');return {ghost:document.querySelectorAll('.hnDragGhost').length,src:document.querySelectorAll('.hnDragSource').length,drop:document.querySelectorAll('.hnDropSlot').length,dropIndex: d?[...b.children].indexOf(d):-1,border:d?getComputedStyle(d).borderTopStyle:''}}"""))
    drag_to_slot('55',target,mid)
    assert seen=={'ghost':1,'src':1,'drop':1,'dropIndex':target,'border':'dashed'}, seen
    assert slots()['55']==target
    info=grid_info(); assert info['children']==target+1 and info['slots']==target+1-11, info
    assert info['sort']=='manual' and '직접 배치 저장됨' in info['status'], info
    # 위쪽 빈 줄(3~4번째 줄, 칸 18..35)은 비어 있고, 평소 빈 칸은 테두리·배경이 전혀 없다
    gap=page.evaluate("""()=>{const b=document.querySelector('#hnNumberBoard');const cells=[...b.children];const s=getComputedStyle(cells[18]);return {empty:cells.slice(18,36).every(c=>!c.classList.contains('hnTile')),border:s.borderTopWidth,bg:s.backgroundColor}}""")
    assert gap=={'empty':True,'border':'0px','bg':'rgba(0, 0, 0, 0)'}, gap
    box=tile('55').bounding_box(); assert box['y']>cell_center(0)['top']+3*(cell_center(0)['rowH']+4)
    assert box['y']+box['height']<=info['listBottom']<=info['filterTop'] and box['y']+box['height']<info['filterTop']
    # 3) 새로고침해도 저장된 자유 위치 유지
    page.locator('[data-action=close]').click(); page.reload(wait_until='domcontentloaded'); page.wait_for_timeout(1200); open_book()
    assert page.locator('#hnSort').input_value()=='manual' and slots()['55']==target and grid_info()['children']==target+1
    assert numbers()==NUMS, numbers()
    # 4) 경매 중 탭도 같은 빈칸 배치를 공유
    top_before=tile('55').bounding_box()['y']
    page.locator('[data-tab=auction]').click(); page.wait_for_timeout(250)
    assert slots()=={k:v for k,v in slots().items()} and slots()['55']==target and abs(tile('55').bounding_box()['y']-top_before)<1
    assert numbers()==NUMS and grid_info()['children']==target+1
    # 5) Row 7 빈 칸으로 88 이동 — 사이 빈 줄 유지
    page.locator('#hnMove').click(); page.wait_for_timeout(150)
    row7=6*cell_center(0)['cols']+8
    drag_to_slot('88',row7)
    s=slots(); assert s['88']==row7 and s['55']==target and grid_info()['children']==row7+1, s
    assert tile('88').bounding_box()['y']+tile('88').bounding_box()['height']<grid_info()['filterTop']
    # 6) 빈칸이 있는 판에서 다른 번호 위에 놓으면 둘만 자리를 맞바꿈(swap)
    drag_to_slot('11',s['12'])
    s2=slots(); assert s2['11']==s['12'] and s2['12']==s['11'] and s2['55']==target and s2['88']==row7, s2
    assert numbers()[0]=='12' and numbers()[1]=='11'
    page.locator('#hnMove').click(); page.wait_for_timeout(120)  # 이동 모드 끄기(짧은 탭으로 편집 열기)
    # 7) 새 번호 추가 → 마지막으로 쓰인 칸 다음 빈 칸에 차례로 붙고, 기존 배치는 그대로
    inp=page.locator('#hnAddForm input'); inp.fill('777'); inp.press('Enter'); page.wait_for_timeout(200)
    s3=slots(); assert s3['777']==row7+1 and s3['55']==target and s3['88']==row7 and s3['11']==1, s3
    assert numbers()[-1]=='777'
    # 8) 번호 삭제해도 다른 번호들의 자유 위치는 그대로
    tile('777').click(); page.wait_for_timeout(120)
    page.get_by_role('button',name='상세 기록',exact=True).click(); page.wait_for_timeout(120)
    page.once('dialog',lambda d:d.accept()); page.locator('[data-action=delete]').click(); page.wait_for_timeout(250)
    s4=slots(); assert '777' not in s4 and s4['55']==target and s4['88']==row7 and s4['11']==1 and len(s4)==11, s4
    # 9) 번호순 → 숫자 오름차순으로 빈틈없이 재정렬, 직접순 → 저장된 자유 위치 복원
    page.locator('#hnSort').select_option('number'); page.wait_for_timeout(250)
    assert numbers()==['11','12','19','55','88','99','111','151','166','665','1111'], numbers()
    g=grid_info(); assert g['children']==11 and g['slots']==0, g
    page.locator('#hnSort').select_option('manual'); page.wait_for_timeout(250)
    assert slots()==s4 and grid_info()['children']==row7+1
    # 10) 끌고 아래 끝에 닿으면 빈 줄을 늘려 더 아래로 스크롤, 취소하면 원래 판 그대로
    base=grid_info()['children']
    page.locator('#hnMove').click(); page.wait_for_timeout(150)
    touch_start(center('99')); page.wait_for_timeout(80)
    lb=page.evaluate("()=>document.querySelector('#hnList').getBoundingClientRect().bottom")
    touch_move({'x':center('99')['x'],'y':lb-6}); page.wait_for_timeout(700)
    grown=grid_info()
    assert grown['children']>base, (base,grown)
    touch_end('touchCancel'); page.wait_for_function("!document.querySelector('.hnDragGhost')"); page.wait_for_timeout(200)
    assert grid_info()['children']==base and slots()==s4
    page.locator('#hnMove').click(); page.wait_for_timeout(120)
    # 11) 360×780 좁은 화면 — 가로 넘침 없음, 판이 하단 도구줄과 겹치지 않음
    page.set_viewport_size({'width':360,'height':780}); page.wait_for_timeout(500)
    narrow=page.evaluate("""()=>{const b=document.querySelector('#hnNumberBoard'),l=document.querySelector('#hnList'),f=document.querySelector('#hnFilters');const cs=getComputedStyle(b);const tiles=[...b.querySelectorAll('.hnTile')].map(t=>t.getBoundingClientRect());const lr=l.getBoundingClientRect();return {cols:cs.gridTemplateColumns.split(' ').filter(Boolean).length,docW:document.documentElement.scrollWidth,innerW:innerWidth,listSW:l.scrollWidth,listCW:l.clientWidth,maxRight:Math.max(...tiles.map(r=>r.right)),listRight:lr.right,listBottom:lr.bottom,filterTop:f.getBoundingClientRect().top}}""")
    assert narrow['docW']<=narrow['innerW'] and narrow['listSW']<=narrow['listCW']+1, narrow
    assert narrow['cols']>=8 and narrow['maxRight']<=narrow['listRight']+1 and narrow['listBottom']<=narrow['filterTop']+1, narrow
    assert errs==[], errs
    browser.close()
server.shutdown()
print('PASS: free-position grid (legacy manualOrder migration, empty-cell drop at row5/row7, dashed drop slot while dragging, blank rows stay blank, clean rest cells, refresh persistence, auction tab sync, gap-board occupied drop swap, append after last used slot, delete keeps others, number sort repack, manual restore, drag auto-extend+cancel cleanup, 360px no overflow / no toolbar overlap, zero page errors)')
