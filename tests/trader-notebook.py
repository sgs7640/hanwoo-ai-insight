"""Use the real page to verify fast entry, board layout, choices, recall and saved records."""
import json, os, threading
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',8765),SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
KEY='hanwoo.trader-notebook.v1'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('HANWOO_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:8765') or r.request.url.startswith('data:') else r.abort())
    def open_book():
        if page.locator('#hpWelcome').is_visible():page.locator('#hpwStart').click()
        page.evaluate("v5Select('홈')")
        page.locator('#hnEntry').click()
    def backups():
        if not page.locator('#hnRecordsHost').is_visible():page.get_by_role('button',name='저장한 수첩 다시 보기',exact=True).click()
    def numbers():return page.locator('#hnNumberBoard .hnTileNumber').all_text_contents()
    def highlighted():return page.locator('#hnNumberBoard button[data-match=true] .hnTileNumber').all_text_contents()
    def tile(number):return page.locator('#hnNumberBoard button').filter(has=page.get_by_text(number,exact=True))
    def edit(number,color=None,mark=None):
        tile(number).click()
        if color:page.locator(f'#hnEditorHost [data-action=setColor][data-color={color}]').click()
        if mark:page.locator(f'#hnEditorHost [data-action=setMark][data-mark={mark}]').click()
        page.get_by_role('button',name='선택 완료',exact=True).click()
    page.goto('http://127.0.0.1:8765',wait_until='domcontentloaded');open_book()
    inp=page.locator('#hnAddForm input')
    assert page.locator('#hnAddForm button').inner_text()=='↵'
    assert page.locator('#hnAddForm input').count()==1
    assert page.locator('#hnSort').input_value()=='number'
    for n in ['19','11','12']:
        inp.fill(n);inp.press('Enter')
        assert inp.input_value()==''
        assert inp.evaluate('(e)=>document.activeElement===e')
        assert page.locator('#hnEditorHost').is_hidden()
    assert numbers()==['11','12','19']
    # Default sort is 번호순 (numeric ascending). Drag moves a tile across slots, saves 직접순 and persists.
    page.locator('#hnMove').click();page.wait_for_timeout(150)
    start=tile('19').bounding_box();end=tile('12').bounding_box()
    touch=page.context.new_cdp_session(page)
    touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':start['x']+start['width']/2,'y':start['y']+start['height']/2}]})
    page.wait_for_timeout(60)
    touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':end['x']+end['width']/2,'y':end['y']+end['height']/2}]})
    page.wait_for_timeout(80)
    touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    page.wait_for_function("!document.querySelector('.hnDragGhost')");page.wait_for_timeout(120)
    assert numbers()==['11','19','12']
    assert page.locator('#hnSort').input_value()=='manual'
    assert page.locator('#hnEditorHost').is_hidden()
    # Cancellation must not persist an incomplete move.
    start=tile('11').bounding_box();end=tile('12').bounding_box()
    touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':start['x']+start['width']/2,'y':start['y']+start['height']/2}]})
    page.wait_for_timeout(60)
    touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':end['x']+end['width']/2,'y':end['y']+end['height']/2}]})
    page.wait_for_timeout(80)
    touch.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
    assert numbers()==['11','19','12']
    page.locator('#hnMove').click();page.wait_for_timeout(450)
    def long_move(source,target):
        a=tile(source).bounding_box();b=tile(target).bounding_box()
        touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':a['x']+a['width']/2,'y':a['y']+a['height']/2}]})
        page.wait_for_timeout(300)
        assert page.locator('.hnDragGhost').count()==1
        assert page.locator('.hnDragSource').count()==1
        touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':b['x']+b['width']/2,'y':b['y']+b['height']/2}]})
        page.wait_for_timeout(120)
        assert page.locator('.hnDragSource').count()==1
        touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        page.wait_for_function("!document.querySelector('.hnDragGhost')");page.wait_for_timeout(100)
    long_move('19','11');assert numbers()==['19','11','12']
    assert page.locator('#hnEditorHost').is_hidden()
    long_move('19','12');assert numbers()==['11','12','19']
    tile('11').click()
    memo=page.locator('#hnQuickMemo');memo.fill('거래처 A · 육색 확인');memo.press_sequentially(' 완료')
    assert memo.evaluate('(e)=>document.activeElement===e')
    assert memo.input_value()=='거래처 A · 육색 확인 완료'
    page.get_by_role('button',name='선택 완료',exact=True).click()
    assert tile('11').locator('.hnTileMemo').inner_text()=='✎'
    tile('11').click();assert page.locator('#hnQuickMemo').input_value()=='거래처 A · 육색 확인 완료'
    page.get_by_role('button',name='선택 완료',exact=True).click()
    inp.fill('011');page.locator('#hnAddForm button').click()
    assert '이미 등록' in page.locator('#hnStatus').inner_text()
    inp.fill('')
    edit('11','red','star');edit('12','yellow','triangle');edit('19','red','triangle')
    assert '빨강' in tile('11').get_attribute('aria-label') and '별표' in tile('11').get_attribute('aria-label')
    assert tile('12').locator('.hnTileMark').inner_text()=='△'
    tile('11').click()
    assert page.locator('#hnEditorHost [data-action=setColor]').all_text_contents()==['●','●','●','⊘']
    assert page.locator('#hnEditorHost [data-action=setMark]').count()==8
    page.get_by_role('button',name='선택 완료',exact=True).click()
    # Bottom recall supports color, symbol, their intersection, toggling and full reset.
    page.locator('[data-action=filterColor][data-color=red]').click();assert highlighted()==['11','19'] and numbers()==['11','12','19']
    page.locator('[data-action=filterMark][data-mark=triangle]').click();assert highlighted()==['19'] and numbers()==['11','12','19']
    page.locator('[data-action=filterColor][data-color=red]').click();assert highlighted()==['12','19'] and numbers()==['11','12','19']
    page.locator('[data-action=filterMark][data-mark=star]').click();assert highlighted()==['11'] and numbers()==['11','12','19']
    page.locator('[data-action=filterColor][data-color=green]').click();assert not highlighted() and numbers()==['11','12','19']
    page.locator('#hnAll').click();assert numbers()==['11','12','19']
    page.locator('[data-action=filterColor][data-color=red]').click()
    inp.fill('20');inp.press('Enter');assert numbers()==['11','12','19','20']
    page.locator('[data-action=filterMark][data-mark=cross]').click()
    assert not highlighted() and len(numbers())==4
    page.locator('[data-action=close]').click();page.locator('#hnEntry').click()
    assert highlighted()==numbers() and page.locator('#hnSort').input_value()=='manual'
    # 100 candidates fit in a single 390px phone board, without hiding or pagination.
    for n in range(200,296):inp.fill(str(n));inp.press('Enter')
    assert len(numbers())==100
    page.wait_for_function("document.querySelector('#hnNumberBoard').style.getPropertyValue('--hn-cols')!==''")
    metrics=page.locator('#hnList').evaluate('(e)=>({h:e.clientHeight,s:e.scrollHeight,w:e.clientWidth,sw:e.scrollWidth})')
    assert metrics['s']<=metrics['h']+1,metrics
    assert metrics['sw']<=metrics['w']+1,metrics
    assert len(page.locator('#hnNumberBoard').evaluate('(e)=>getComputedStyle(e).gridTemplateColumns').split())>=7
    page.locator('#hnDialog').screenshot(path='/tmp/hanwoo-number-board.png')
    # Quick swipes scroll rather than reorder; holding is required outside move mode.
    page.set_viewport_size({'width':390,'height':500})
    page.wait_for_function("document.querySelector('#hnList').scrollHeight>document.querySelector('#hnList').clientHeight")
    order_before_swipe=numbers();a=tile('11').bounding_box()
    touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':a['x']+a['width']/2,'y':a['y']+a['height']/2}]})
    touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':a['x']+a['width']/2,'y':a['y']+a['height']/2-70}]})
    touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    assert page.locator('#hnList').evaluate('(e)=>e.scrollTop')>0
    assert numbers()==order_before_swipe and page.locator('.hnDragGhost').count()==0
    page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(400)
    # Long numbers remain complete; count remains exact even when scrolling is necessary.
    inp.fill('99999999');inp.press('Enter');assert '99999999' in numbers() and len(numbers())==101
    board_box=page.locator('#hnNumberBoard').bounding_box();before_order=numbers()
    page.locator('[data-tab=auction]').click()
    assert numbers()==before_order
    assert abs(page.locator('#hnNumberBoard').bounding_box()['y']-board_box['y'])<1
    tile('11').click()
    page.locator('[data-action=boardStatus][data-status=skip]').click()
    assert tile('11').get_attribute('data-status')=='skip' and len(numbers())==101
    assert page.locator('#hnDetailForm').count()==0
    page.locator('[data-action=undo]').click();assert tile('11').get_attribute('data-status')=='candidate'
    tile('11').click();page.locator('[data-action=boardStatus][data-status=bought]').click()
    assert tile('11').get_attribute('data-status')=='bought' and numbers()==before_order
    assert tile('11').locator('.hnTileStatus').inner_text()=='낙'
    stored=page.evaluate("JSON.parse(localStorage.getItem('hanwoo.trader-notebook.v1'))")
    assert next(i for i in stored['days'][page.locator('#hnDate').input_value()]['items'] if i['number']=='11')['wonAt']
    # Accidental removal goes to recoverable storage with its memo intact.
    tile('11').click();page.get_by_role('button',name='상세 기록',exact=True).click()
    page.once('dialog',lambda d:d.accept());page.locator('[data-action=delete]').click()
    assert '11' not in numbers() and len(numbers())==100
    assert page.evaluate("!!localStorage.getItem('hanwoo.trader-notebook.v1.protected')")
    page.get_by_role('button',name='저장한 수첩 다시 보기',exact=True).click()
    page.locator('#hnRecordsHost details summary').click()
    page.locator('#hnRecordsHost [data-action=restoreItem]').click()
    page.locator('[data-action=recordsClose]').click()
    assert numbers()==before_order
    tile('11').click();assert page.locator('#hnQuickMemo').input_value()=='거래처 A · 육색 확인 완료'
    page.get_by_role('button',name='선택 완료',exact=True).click()
    # Purchase summary is a won-only board, and recipient suggestions never assign themselves.
    page.locator('#hnMore > summary').click()
    page.locator('#hnOrders > summary').click()
    page.locator('#hnOrderForm [name=name]').fill('A정육점')
    page.locator('#hnOrderForm [name=count]').fill('2')
    page.locator('#hnOrderForm [name=conditions]').fill('거세 · 육질 우수')
    page.locator('#hnOrderForm button').click()
    tile('11').click();page.locator('#hnQuickMemo').fill('납품처: A정육점 / 오후 납품')
    page.get_by_role('button',name='선택 완료',exact=True).click()
    tile('12').click();page.locator('[data-action=boardStatus][data-status=bought]').click()
    page.locator('[data-tab=summary]').click()
    assert numbers()==['11','12']
    assert page.locator('#hnAddForm').count()==0
    assert page.locator('#hnNumberBoard').is_visible()
    tile('12').click();name=page.locator('#hnDeliveryName');name.fill('B식당')
    page.locator('#hnDeliveryMemo').fill('국거리용 · 내일 오전')
    assert name.evaluate('(e)=>document.activeElement===e') is False
    page.get_by_role('button',name='선택 완료',exact=True).click()
    assert tile('12').locator('.hnDeliveryLabel').inner_text()=='B식당'
    # A displayed candidate remains the clicked name even after manual typing changes history.
    tile('12').click();page.locator('#hnDeliveryName').fill('임시납품처')
    page.locator('[data-action=deliveryCandidate]').filter(has_text='B식당').first.click()
    assert page.locator('#hnDeliveryName').input_value()=='B식당'
    page.get_by_role('button',name='선택 완료',exact=True).click()
    tile('11').click();assert page.locator('#hnDeliveryName').input_value()==''
    assert page.locator('#hnEditorHost input, #hnEditorHost textarea').count()==2
    assert page.locator('#hnEditorHost [data-action=detail]').count()==0
    assert page.locator('#hnEditorHost [name=weight],#hnEditorHost [name=grade],#hnEditorHost [name=price]').count()==0
    assert 'B식당' in page.locator('.hnDeliverySuggestions').inner_text()
    assert '메모에서' in page.locator('.hnDeliverySuggestions').inner_text()
    page.locator('[data-action=deliveryCandidate]').filter(has_text='A정육점').first.click()
    assert page.locator('#hnDeliveryName').input_value()=='A정육점'
    note=page.locator('#hnDeliveryMemo');note.fill('오후 3시 · 육질 우수');note.press_sequentially(' 확인')
    assert note.evaluate('(e)=>document.activeElement===e')
    page.locator('[data-action=copyDeliveryMemo]').click()
    assert '오후 3시 · 육질 우수 확인' in page.locator('#hnDeliveryMemo').input_value()
    assert '납품처: A정육점 / 오후 납품' in page.locator('#hnDeliveryMemo').input_value()
    page.get_by_role('button',name='선택 완료',exact=True).click()
    assert tile('11').locator('.hnDeliveryLabel').inner_text()=='A정육점'
    assert '미지정 0두' in page.locator('#hnSummaryStats').inner_text()
    # Default overview separates recipient headings; chips scope only this summary.
    page.locator('[data-tab=candidates]').click();tile('19').click()
    page.locator('[data-action=boardStatus][data-status=bought]').click()
    page.locator('[data-tab=summary]').click()
    assert page.locator('.hnDeliveryGroup').count()==3
    assert page.locator('#hnDeliveryGroups [data-action=deliveryGroupAll]').inner_text()=='전체 3'
    page.locator('#hnDeliveryGroups [data-group=""]').click();assert numbers()==['19']
    tile('19').click();name=page.locator('#hnDeliveryName');name.fill(' a정육점 ')
    assert name.evaluate('(e)=>document.activeElement===e')
    assert numbers()==['11','19']
    page.get_by_role('button',name='선택 완료',exact=True).click()
    page.locator('#hnDeliveryGroups [data-group="b식당"]').click();assert numbers()==['12']
    page.locator('[data-action=filterMark][data-mark=star]').click()
    assert numbers()==['12'] and not highlighted()
    page.locator('[data-action=filterMark][data-mark=star]').click()
    page.locator('#hnDeliveryGroups [data-action=deliveryGroupAll]').click()
    assert page.locator('.hnDeliveryGroup').count()==2 and numbers()==['11','19','12']
    page.locator('#hnDialog').screenshot(path='/tmp/hanwoo-recipient-groups.png')
    page.locator('#hnDeliveryGroups [data-group=""]').click();assert not numbers()
    page.locator('#hnAll').click();assert numbers()==['11','19','12']
    tile('19').click();page.locator('[data-action=boardStatus][data-status=candidate]').click()
    assert numbers()==['11','12']
    page.locator('#hnSearch').fill('A정육점');assert highlighted()==['11'] and numbers()==['11','12']
    page.locator('#hnAll').click()
    tile('12').click();page.locator('[data-action=boardStatus][data-status=candidate]').click()
    assert numbers()==['11']
    page.locator('[data-action=undo]').click();assert numbers()==['11','12']
    tile('12').click();page.locator('[data-action=boardStatus][data-status=candidate]').click()
    page.locator('#hnDialog').screenshot(path='/tmp/hanwoo-delivery-board.png')
    page.locator('[data-tab=candidates]').click();assert numbers()==before_order
    # Personal meanings remain optional, are shown by the icons and persist in backups.
    page.locator('[data-action=legendOpen]').click()
    red_note=page.get_by_role('textbox',name='빨강 뜻 메모',exact=True)
    red_note.fill('꼭 확인');red_note.press_sequentially(' 대상')
    assert red_note.evaluate('(e)=>document.activeElement===e')
    page.get_by_role('textbox',name='별표 뜻 메모',exact=True).fill('거래처 A')
    page.get_by_role('button',name='기호 뜻 닫기',exact=True).click()
    assert page.locator('[data-action=filterColor][data-color=red] .hnLegendHint').inner_text()=='꼭 확인 대상'
    assert page.locator('[data-action=filterMark][data-mark=star] .hnLegendHint').inner_text()=='거래처 A'
    # Optional detailed data still works and remains separate from fast marks.
    tile('11').click();page.get_by_role('button',name='상세 기록',exact=True).click()
    page.locator('[name=grade]').select_option('1++');page.locator('[name=detail]').select_option('9')
    page.locator('[name=weight]').fill('500');page.locator('[name=price]').fill('25000')
    page.locator('[name=memo]').fill('<script>test</script>')
    assert page.locator('#hnContent script').count()==0
    page.locator('[data-tab=summary]').click();assert numbers()==['11']
    raw=page.evaluate("JSON.parse(localStorage.getItem('hanwoo.trader-notebook.v1'))")
    old=next(i for i in raw['days'][page.locator('#hnDate').input_value()]['items'] if i['number']=='11')
    assert old['weight']=='500' and old['price']=='25000'
    backups()
    with page.expect_download() as result:page.locator('[data-action=export]').click()
    result.value.save_as('/tmp/hanwoo-number-board-backup.json')
    saved=json.loads(Path('/tmp/hanwoo-number-board-backup.json').read_text());assert saved['version']==1
    assert saved['legend']['colors']['red']=='꼭 확인 대상' and saved['legend']['marks']['star']=='거래처 A'
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    # The prominent record list reopens the saved date without relying on hidden summary controls.
    date=page.locator('#hnDate').input_value();page.locator('#hnDate').fill('2026-01-01')
    page.locator('[data-tab=candidates]').click();assert numbers()==[]
    page.get_by_role('button',name='저장한 수첩 다시 보기',exact=True).click()
    page.locator(f'#hnRecordsHost [data-action=date][data-date="{date}"]').click()
    assert len(numbers())==101
    # Recovery before destructive import retains the current board, including new entries.
    inp.fill('777');inp.press('Enter')
    page.locator('[data-tab=summary]').click();backups()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.get_by_role('button',name='저장한 수첩 다시 보기',exact=True).click()
    page.once('dialog',lambda d:d.accept());page.locator('[data-action=restoreProtected]').click()
    page.locator('[data-tab=candidates]').click();assert '777' in numbers() and len(numbers())==102
    page.locator('[data-tab=summary]').click();backups()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    # Older backups without marks remain readable without dropping detailed records.
    legacy=json.loads(json.dumps(saved));legacy.pop('legend',None)
    for d in legacy['days'].values():
        for i in d['items']:i.pop('mark',None);i.pop('markColor',None)
    page.locator('[data-tab=summary]').click();backups()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(legacy).encode()})
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('[data-tab=candidates]').click();assert len(numbers())==101
    page.locator('[data-tab=summary]').click();backups()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('[data-action=close]').click();page.reload(wait_until='domcontentloaded');open_book()
    assert numbers()==before_order and '별표' in tile('11').get_attribute('aria-label')
    assert tile('12').get_attribute('aria-label').find('노랑')>=0
    assert page.locator('[data-action=filterColor][data-color=red] .hnLegendHint').inner_text()=='꼭 확인 대상'
    page.locator('[data-tab=summary]').click();assert numbers()==['11']
    tile('11').click();assert page.locator('#hnDeliveryName').input_value()=='A정육점'
    assert '육질 우수 확인' in page.locator('#hnDeliveryMemo').input_value()
    page.get_by_role('button',name='선택 완료',exact=True).click();page.locator('[data-tab=candidates]').click()
    page.context.set_offline(True);edit('12','green','check');page.context.set_offline(False)
    assert '초록' in tile('12').get_attribute('aria-label')
    # Storage errors must leave the old committed value intact.
    page.evaluate("()=>{Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}}")
    tile('12').click();page.locator('[data-action=setColor][data-color=red]').click()
    assert '저장 공간이 부족' in page.locator('#hnStatus').inner_text()
    assert '초록' in tile('12').get_attribute('aria-label')
    browser.close()
print('PASS: recipient grouping/counts/scoping/rename, same-board symbol emphasis, hold-to-drag with ghost/drop marker, quick swipe scrolling, personal color/symbol legends and backup persistence, won-only summary board, delivery free text and memo autosave, explicit local memo/order/history recommendations, memo copy preserving existing text, recipient labels/search, won status removal/undo, delivery persistence/backups, no-hidden in-place symbol/color emphasis, close/reopen reset, registration default, touch drag persistence/cancel, inline memo/caret, soft-delete recovery, protected backup recovery, identical auction board, saved-date picker, winning timestamp, Enter rapid add, stable input focus, duplicate prevention, dense 100-number phone board, complete long numbers, icon-only traffic colors and 8 symbols, bottom color/symbol/intersection recall, reset, immediate tile updates, status/undo, optional details, totals, date separation, backups, legacy compatibility, reload, offline edits, storage failure')
