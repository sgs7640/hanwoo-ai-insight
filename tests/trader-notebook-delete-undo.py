"""V5.8.83 매입수첩 삭제(초기화→삭제) · 선택완료 · 삭제 후 되돌리기 / 돌아가기 — 390·360 레이아웃과 원복 확인."""
import json, os, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
port=8813
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',port),Handler); threading.Thread(target=server.serve_forever,daemon=True).start()
CHROME=os.environ.get('HANWOO_CHROMIUM','/usr/bin/chromium')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    for W,H in [(390,844),(360,780)]:
        page=browser.new_page(viewport={'width':W,'height':H},has_touch=True)
        errs=[]; page.on('pageerror',lambda e: errs.append(str(e)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(f'http://127.0.0.1:{port}') or r.request.url.startswith('data:') else r.abort())
        page.add_init_script("try{localStorage.setItem('hpWelcomeSeenV1','1')}catch(e){}")
        page.goto(f'http://127.0.0.1:{port}/index.html?v=test',wait_until='domcontentloaded'); page.wait_for_timeout(2200)
        page.evaluate("v5Select('홈')"); page.wait_for_timeout(500)
        # 홈 카드: 매입수첩 · 중도매인 · 매참인 전용, 높이 74~76px(V5.8.86 -10%), 모서리 20px
        card=page.evaluate("""()=>{const e=document.getElementById('hnEntry'),s=e.querySelector('strong'),m=e.querySelector('small'),r=e.getBoundingClientRect(),cs=getComputedStyle(e);return {title:s.textContent.trim(),sub:m.textContent.trim(),h:r.height,radius:parseFloat(cs.borderRadius),subLines:Math.round(m.getBoundingClientRect().height/parseFloat(getComputedStyle(m).lineHeight)),overflow:m.scrollWidth>m.clientWidth}}""")
        assert card['title'].startswith('매입수첩') and card['sub']=='중도매인 · 매참인 전용',card
        assert 74<=card['h']<=76 and 18<=card['radius']<=20 and card['subLines']==1 and not card['overflow'],card
        page.locator('#hnEntry').click(); page.wait_for_timeout(500)
        assert page.locator('#hnTitle').inner_text()=='매입수첩'
        inp=page.locator('#hnAddForm input')
        for n in ['19','55','88']:
            inp.fill(n); inp.press('Enter'); page.wait_for_timeout(100)
        # 번호판에 체크·빨강·메모가 저장된 19를 만들어 두고 삭제→되돌리기 시 100% 원복 확인
        page.locator('#hnNumberBoard button').filter(has=page.get_by_text('19',exact=True)).click(); page.wait_for_timeout(250)
        page.locator('#hnEditorHost [data-action=setColor][data-color=red]').click()
        page.locator('#hnEditorHost [data-action=setMark][data-mark=check]').click()
        page.locator('#hnQuickMemo').fill('거래처 A · 육색 확인')
        page.get_by_role('button',name='선택완료',exact=True).click(); page.wait_for_timeout(250)
        head=page.evaluate("""()=>{const b=document.querySelector('.hnResetButton'),s=b.parentElement.querySelector('small');return {text:b.textContent.trim(),aria:b.getAttribute('aria-label'),small:s.textContent.trim(),sw:s.scrollWidth,cw:s.clientWidth}}""")
        assert head['text']=='삭제' and head['aria']=='번호 기록 삭제' and head['small']=='기간·개별·기호별' and head['sw']<=head['cw']+1,head
        page.locator('.hnResetButton').click(); page.wait_for_timeout(350)
        modal=page.evaluate("""()=>{const h=document.querySelector('#hnResetHost');return {title:h.querySelector('.hnEditTop strong').textContent.trim(),closeAria:h.querySelector('[data-action=resetClose]').getAttribute('aria-label'),text:h.textContent.replace(/\\s+/g,' '),overflow:h.scrollWidth>h.clientWidth}}""")
        assert modal['title']=='번호 기록 삭제' and modal['closeAria']=='삭제 닫기' and '초기화' not in modal['text'] and not modal['overflow'],modal
        page.locator('#hnResetHost [data-action=resetAsk]').click(); page.wait_for_timeout(200)
        page.locator('#hnResetHost [data-action=resetConfirmGo]').click(); page.wait_for_timeout(350)
        done=page.evaluate("""()=>{const h=document.querySelector('#hnResetHost'),d=h.querySelector('.hnResetDone');return {msg:d&&d.querySelector('strong').textContent,btns:[...h.querySelectorAll('.hnResetDoneBtns button')].map(x=>{const r=x.getBoundingClientRect(),cs=getComputedStyle(x);return {t:x.textContent.trim(),x:r.x,right:r.right,h:r.height,ws:cs.whiteSpace,sw:x.scrollWidth,cw:x.clientWidth}}),overflow:h.scrollWidth>h.clientWidth,barHidden:document.querySelector('#hnToast').hidden,tiles:document.querySelectorAll('#hnNumberBoard .hnTile').length}}""")
        assert done['msg']=='3건을 삭제했습니다' and [b['t'] for b in done['btns']]==['되돌리기','돌아가기'] and done['tiles']==0 and done['barHidden'] and not done['overflow'],done
        for b in done['btns']: assert b['ws']=='nowrap' and b['h']>=36 and b['sw']<=b['cw']+1 and b['x']>=0 and b['right']<=W,b
        page.locator('#hnResetHost [data-action=resetUndo]').click(); page.wait_for_timeout(450)
        undo=page.evaluate("""()=>{const tiles=[...document.querySelectorAll('#hnNumberBoard .hnTile')].map(t=>({n:t.querySelector('.hnTileNumber').textContent,mark:t.querySelector('.hnTileMark')?.textContent||'',memo:t.querySelector('.hnTileMemo')?.textContent||'',label:t.getAttribute('aria-label')}));return {tiles,modalHidden:document.querySelector('#hnResetHost').hidden,barHidden:document.querySelector('#hnToast').hidden,status:document.querySelector('#hnStatus').textContent}}""")
        assert sorted(t['n'] for t in undo['tiles'])==['19','55','88'] and undo['modalHidden'] and undo['barHidden'] and undo['status']=='삭제를 되돌렸습니다',undo
        t19=next(t for t in undo['tiles'] if t['n']=='19'); assert t19['mark']=='✓' and t19['memo']=='✎' and '빨강' in t19['label'] and '체크' in t19['label'],t19
        # 삭제 후 모달에서 돌아가기 → 모달 닫힘·번호판 탭 복귀·하단 안내 바 유지(6초 뒤에도 유지)
        page.locator('.hnResetButton').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetAsk]').click(); page.wait_for_timeout(150)
        page.locator('#hnResetHost [data-action=resetConfirmGo]').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetBoard]').click(); page.wait_for_timeout(450)
        page.wait_for_timeout(6200)
        back=page.evaluate("""()=>{const bar=document.querySelector('#hnToast'),r=bar.getBoundingClientRect();const bs=[...bar.querySelectorAll('#hnToastUndo,#hnToastBoard')].map(x=>{const b=x.getBoundingClientRect(),cs=getComputedStyle(x);return {t:x.textContent.trim(),x:b.x,right:b.right,h:b.height,ws:cs.whiteSpace,sw:x.scrollWidth,cw:x.clientWidth}});return {modalHidden:document.querySelector('#hnResetHost').hidden,tab:document.querySelector('.hnTabs [aria-pressed=true]').textContent.trim(),barHidden:bar.hidden,text:bar.querySelector('#hnToastText').textContent,btns:bs,bar:{x:r.x,w:r.width,right:r.right},docSW:document.documentElement.scrollWidth}}""")
        assert back['modalHidden'] and back['tab']=='번호판' and not back['barHidden'] and back['text']=='3건을 삭제했습니다',back
        assert [b['t'] for b in back['btns']]==['되돌리기','돌아가기'] and back['bar']['x']>=0 and back['bar']['right']<=W and back['docSW']<=W,back
        for b in back['btns']: assert b['ws']=='nowrap' and b['h']>=36 and b['sw']<=b['cw']+1 and b['x']>=0 and b['right']<=W,b
        page.locator('#hnToastBoard').click(); page.wait_for_timeout(350)
        assert page.evaluate("document.querySelector('#hnToast').hidden")
        # 다시 되돌리기 → 3건 복구, 안내 바 닫힘 / 새 번호 입력(편집) 시 안내 바 자동 닫힘
        for n in ['19','55','88']:
            inp.fill(n); inp.press('Enter'); page.wait_for_timeout(100)
        page.locator('.hnResetButton').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetAsk]').click(); page.wait_for_timeout(150)
        page.locator('#hnResetHost [data-action=resetConfirmGo]').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetClose]').click(); page.wait_for_timeout(250)
        assert not page.evaluate("document.querySelector('#hnToast').hidden")
        page.locator('#hnToastUndo').click(); page.wait_for_timeout(450)
        assert len(page.locator('#hnNumberBoard .hnTile').all())==3
        page.locator('.hnResetButton').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetAsk]').click(); page.wait_for_timeout(150)
        page.locator('#hnResetHost [data-action=resetConfirmGo]').click(); page.wait_for_timeout(250)
        page.locator('#hnResetHost [data-action=resetBoard]').click(); page.wait_for_timeout(350)
        inp.fill('77'); inp.press('Enter'); page.wait_for_timeout(250)
        assert page.evaluate("document.querySelector('#hnToast').hidden")
        assert not errs,errs
        page.close()
    browser.close()
server.shutdown()
print('PASS: V5.8.83 선택완료 시트, 삭제 버튼/설명, 삭제 모달 제목·완료 상태(되돌리기·돌아가기), 삭제 후 6초 넘게 유지되는 되돌리기·돌아가기 안내 바, 100% 원복(기호·색·메모), 번호판 복귀, 편집 시 안내 바 닫힘, 홈 매입수첩 카드(매입수첩·중도매인 · 매참인 전용, 75.3px, 20px 둥글게), 390·360 넘침 0')
