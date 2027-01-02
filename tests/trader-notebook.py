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
    page=browser.new_page(viewport={'width':390,'height':844})
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:8765') or r.request.url.startswith('data:') else r.abort())
    def open_book():
        if page.locator('#hpWelcome').is_visible():page.locator('#hpwStart').click()
        page.evaluate("v5Select('홈')")
        page.locator('#hnEntry').click()
    def numbers():return page.locator('#hnNumberBoard .hnTileNumber').all_text_contents()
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
    for n in ['11','12','19']:
        inp.fill(n);inp.press('Enter')
        assert inp.input_value()==''
        assert inp.evaluate('(e)=>document.activeElement===e')
        assert page.locator('#hnEditorHost').is_hidden()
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
    page.locator('[data-action=filterColor][data-color=red]').click();assert numbers()==['11','19']
    page.locator('[data-action=filterMark][data-mark=triangle]').click();assert numbers()==['19']
    page.locator('[data-action=filterColor][data-color=red]').click();assert numbers()==['12','19']
    page.locator('[data-action=filterMark][data-mark=star]').click();assert numbers()==['11']
    page.locator('[data-action=filterColor][data-color=green]').click();assert not numbers()
    page.locator('[data-action=clearFilters]').click();assert numbers()==['11','12','19']
    page.locator('[data-action=filterColor][data-color=red]').click()
    inp.fill('20');inp.press('Enter');assert numbers()==['11','12','19','20']
    # 100 candidates fit in a single 390px phone board, without hiding or pagination.
    for n in range(200,296):inp.fill(str(n));inp.press('Enter')
    assert len(numbers())==100
    page.wait_for_function("document.querySelector('#hnNumberBoard').style.getPropertyValue('--hn-cols')!==''")
    metrics=page.locator('#hnList').evaluate('(e)=>({h:e.clientHeight,s:e.scrollHeight,w:e.clientWidth,sw:e.scrollWidth})')
    assert metrics['s']<=metrics['h']+1,metrics
    assert metrics['sw']<=metrics['w']+1,metrics
    assert len(page.locator('#hnNumberBoard').evaluate('(e)=>getComputedStyle(e).gridTemplateColumns').split())>=7
    page.locator('#hnDialog').screenshot(path='/tmp/hanwoo-number-board.png')
    # Long numbers remain complete; count remains exact even when scrolling is necessary.
    inp.fill('99999999');inp.press('Enter');assert '99999999' in numbers() and len(numbers())==101
    page.locator('[data-tab=auction]').click();tile('11').click()
    page.locator('[data-action=boardStatus][data-status=skip]').click()
    assert tile('11').get_attribute('data-status')=='skip' and len(numbers())==101
    assert page.locator('#hnDetailForm').count()==0
    page.locator('[data-action=undo]').click();assert tile('11').get_attribute('data-status')=='candidate'
    tile('11').click();page.locator('[data-action=boardStatus][data-status=bought]').click()
    assert tile('11').get_attribute('data-status')=='bought'
    # Optional detailed data still works and remains separate from fast marks.
    tile('11').click();page.get_by_role('button',name='상세 기록',exact=True).click()
    page.locator('[name=grade]').select_option('1++');page.locator('[name=detail]').select_option('9')
    page.locator('[name=weight]').fill('500');page.locator('[name=price]').fill('25000')
    page.locator('[name=memo]').fill('<script>test</script>')
    assert page.locator('#hnContent script').count()==0
    page.locator('[data-tab=summary]').click();assert '12,500,000원' in page.locator('#hnContent').inner_text()
    page.locator('#hnContent details summary').click()
    with page.expect_download() as result:page.locator('[data-action=export]').click()
    result.value.save_as('/tmp/hanwoo-number-board-backup.json')
    saved=json.loads(Path('/tmp/hanwoo-number-board-backup.json').read_text());assert saved['version']==1
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    date=page.locator('#hnDate').input_value();page.locator('#hnDate').fill('2026-01-01')
    page.locator('[data-tab=candidates]').click();assert numbers()==[]
    page.locator('#hnDate').fill(date);assert len(numbers())==101
    # Older backups without marks remain readable without dropping detailed records.
    legacy=json.loads(json.dumps(saved))
    for d in legacy['days'].values():
        for i in d['items']:i.pop('mark',None);i.pop('markColor',None)
    page.locator('[data-tab=summary]').click();page.locator('#hnContent details summary').click()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(legacy).encode()})
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('[data-tab=candidates]').click();assert len(numbers())==101
    page.locator('[data-tab=summary]').click();page.locator('#hnContent details summary').click()
    page.once('dialog',lambda d:d.accept());page.locator('#hnImport').set_input_files('/tmp/hanwoo-number-board-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('[data-action=close]').click();page.reload(wait_until='domcontentloaded');open_book()
    assert len(numbers())==101 and '별표' in tile('11').get_attribute('aria-label')
    assert tile('12').get_attribute('aria-label').find('노랑')>=0
    page.context.set_offline(True);edit('12','green','check');page.context.set_offline(False)
    assert '초록' in tile('12').get_attribute('aria-label')
    # Storage errors must leave the old committed value intact.
    page.evaluate("()=>{Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}}")
    tile('12').click();page.locator('[data-action=setColor][data-color=red]').click()
    assert '저장 공간이 부족' in page.locator('#hnStatus').inner_text()
    assert '초록' in tile('12').get_attribute('aria-label')
    browser.close()
print('PASS: Enter rapid add, stable input focus, duplicate prevention, dense 100-number phone board, complete long numbers, icon-only traffic colors and 8 symbols, bottom color/symbol/intersection recall, reset, immediate tile updates, status/undo, optional details, totals, date separation, backups, legacy compatibility, reload, offline edits, storage failure')
