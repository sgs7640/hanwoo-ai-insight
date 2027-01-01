"""Exercise notebook on the real Hanwoo page, including reload and failed writes."""
import json
import os
import threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
server=ThreadingHTTPServer(('127.0.0.1',8765),SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('HANWOO_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith('http://127.0.0.1:8765') or route.request.url.startswith('data:') else route.abort())
    page.goto('http://127.0.0.1:8765',wait_until='domcontentloaded')
    if page.locator("#hpWelcome").is_visible(): page.locator("#hpwStart").click()
    page.evaluate("v5Select('홈')")
    page.locator('#hnEntry').click()
    # Single-field entry and a compact visual mark, with no detail form on auction taps.
    assert page.locator('#hnAddForm input').count()==1
    for number in ['101','102','103']:
        page.locator('#hnAddForm [name=number]').fill(number)
        page.locator('#hnAddForm button').click()
    row=page.locator('[data-item]').filter(has=page.get_by_role('button',name='도체 101 상세',exact=True))
    row.locator('[data-action=mark]').click()
    assert '큰 점' in row.locator('[data-action=mark]').get_attribute('aria-label')
    row.locator('[data-action=mark]').click()
    assert '별표' in row.locator('[data-action=mark]').get_attribute('aria-label')
    row.locator('[data-action=palette]').click()
    row.get_by_role('button',name='● 빨강',exact=True).click()
    assert '빨강' in row.locator('[data-action=palette]').get_attribute('aria-label')
    page.locator('[data-tab=auction]').click()
    row.locator('[data-action=quickStatus][data-status=skip]').click()
    assert page.locator('#hnDetailForm').count()==0
    assert page.locator('#hnList > article .hnNumber').all_text_contents()==['102','103']
    page.locator('[data-action=undo]').click()
    assert page.locator('#hnList > article .hnNumber').all_text_contents()==['101','102','103']
    row.locator('[data-action=quickStatus][data-status=bought]').click()
    assert page.locator('#hnDetailForm').count()==0
    assert page.locator('#hnList > article .hnNumber').all_text_contents()==['102','103']
    page.locator('[data-action=undo]').click()
    page.locator('[data-tab=candidates]').click()
    page.locator('#hnOrders summary').click()
    page.locator('#hnOrderForm [name=name]').fill('거래처 A')
    page.locator('#hnOrderForm [name=count]').fill('2')
    page.locator('#hnOrderForm [name=conditions]').fill('거세, 육질 우수, 1++ 선호')
    page.locator('#hnOrderForm button').click()
    order=page.evaluate("JSON.parse(localStorage.getItem('hanwoo.trader-notebook.v1')).days[document.querySelector('#hnDate').value].orders[0].id")
    page.locator('#hnAddForm [name=number]').fill('123')
    page.locator('#hnAddForm button').click()
    page.locator('#hnAddForm [name=number]').fill('0123')
    page.locator('#hnAddForm button').click()
    assert '이미 등록' in page.locator('#hnStatus').inner_text()
    page.get_by_role('button',name='도체 123 상세',exact=True).click()
    page.locator('#hnDetailForm [name=orderId]').select_option(order)
    page.locator('#hnDetailForm [name=quality]').select_option('우수')
    assert page.locator('[name=detail]').is_disabled()
    page.locator('#hnDetailForm [name=grade]').select_option('1++')
    page.locator('#hnDetailForm [name=detail]').select_option('9')
    page.locator('#hnDetailForm [name=weight]').fill('500')
    page.locator('#hnDetailForm [name=price]').fill('25000')
    page.locator('[data-action=status][data-status=bought]').click()
    page.locator('[data-tab=summary]').click()
    assert '12,500,000원' in page.locator('#hnContent').inner_text()
    assert '부족 1두' in page.locator('#hnContent').inner_text()
    page.get_by_role('button',name='123 · 배정·정보 수정').click()
    page.locator('[name=orderId]').select_option('')
    page.locator('[data-tab=summary]').click()
    assert '미배정 / 선매입 1두' in page.locator('#hnContent').inner_text()
    page.get_by_role('button',name='123 · 배정·정보 수정').click()
    page.locator('[data-action=reset]').click()
    page.locator('[data-tab=summary]').click()
    assert '내 매입 0두' in page.locator('#hnContent').inner_text()
    date=page.locator('#hnDate').input_value()
    page.locator('#hnDate').fill('2027-01-01')
    assert '내 매입 0두' in page.locator('#hnContent').inner_text()
    page.locator('#hnDate').fill(date)
    page.locator('[data-action=close]').click()
    page.reload(wait_until='domcontentloaded')
    if page.locator("#hpWelcome").is_visible(): page.locator("#hpwStart").click()
    page.evaluate("v5Select('유통')")
    page.locator('#hnEntry').click()
    assert page.get_by_role('button',name='도체 123 상세',exact=True).count()==1
    row=page.locator('[data-item]').filter(has=page.get_by_role('button',name='도체 101 상세',exact=True))
    assert '별표' in row.locator('[data-action=mark]').get_attribute('aria-label')
    assert '빨강' in row.locator('[data-action=palette]').get_attribute('aria-label')
    page.get_by_role('button',name='도체 123 상세',exact=True).click()
    assert page.locator('[name=quality]').input_value()=='우수'
    assert page.locator('[name=detail]').input_value()=='9'
    page.locator('[name=grade]').select_option('1+')
    assert page.locator('[name=detail]').input_value()==''
    page.locator('[data-tab=auction]').click()
    assert page.locator('#hnDialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    # Browser remains usable during a network interruption; records stay local.
    page.context.set_offline(True)
    page.get_by_role('button',name='도체 123 상세',exact=True).click()
    page.locator('[name=memo]').fill('육색 확인 완료 <script>alert(1)</script>')
    page.locator('[data-action=back]').click()
    page.get_by_role('button',name='도체 123 상세',exact=True).click()
    assert '<script>alert(1)</script>' in page.locator('[name=memo]').input_value()
    assert page.locator('#hnContent script').count()==0
    page.locator('[data-action=back]').click()
    page.context.set_offline(False)
    page.locator('[data-tab=summary]').click()
    page.locator('#hnContent details summary').click()
    with page.expect_download() as result:
        page.locator('[data-action=export]').click()
    backup=result.value
    backup.save_as('/tmp/hanwoo-notebook-backup.json')
    saved=json.loads(open('/tmp/hanwoo-notebook-backup.json').read())
    assert saved['version']==1
    page.once('dialog',lambda d:d.accept())
    page.locator('#hnImport').set_input_files('/tmp/hanwoo-notebook-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    # Prior backups have no mark fields: preserve their records and supply neutral defaults.
    legacy=json.loads(json.dumps(saved))
    for day_data in legacy['days'].values():
        for item in day_data['items']:
            item.pop('mark',None);item.pop('markColor',None)
    page.locator('#hnContent details summary').click()
    page.once('dialog',lambda d:d.accept())
    page.locator('#hnImport').set_input_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(legacy).encode()})
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('[data-tab=candidates]').click()
    row=page.locator('[data-item]').filter(has=page.get_by_role('button',name='도체 101 상세',exact=True))
    assert '작은 점' in row.locator('[data-action=mark]').get_attribute('aria-label')
    assert '회색' in row.locator('[data-action=palette]').get_attribute('aria-label')
    page.locator('[data-tab=summary]').click()
    page.locator('#hnContent details summary').click()
    page.once('dialog',lambda d:d.accept())
    page.locator('#hnImport').set_input_files('/tmp/hanwoo-notebook-backup.json')
    page.wait_for_function("document.querySelector('#hnStatus').textContent==='백업 복원 완료'")
    page.locator('#hnContent details summary').click()
    page.locator('#hnImport').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{"version":99}'})
    page.wait_for_function("document.querySelector('#hnStatus').textContent.includes('복원 실패')")
    page.locator('[data-tab=auction]').click()
    assert page.locator('#hnDialog>header').evaluate('(e)=>getComputedStyle(e).display')=='block'
    assert page.locator('#hnDialog .hnTabs').bounding_box()['width']>300
    page.locator('#hnDialog').screenshot(path='/tmp/hanwoo-notebook-mobile.png')
    # Failed persistence must be reported; previous committed record must survive.
    page.evaluate("() => { Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}; }")
    page.get_by_role('button',name='도체 123 상세',exact=True).click()
    page.locator('[name=memo]').fill('저장 실패 테스트')
    assert '저장 공간이 부족' in page.locator('#hnStatus').inner_text()
    assert '저장 실패 테스트' not in page.evaluate("localStorage.getItem('hanwoo.trader-notebook.v1')")
    browser.close()
print('PASS: colored marks, single-field entry, instant skip/buy without forms, undo, mark persistence, orders, duplicate IDs, field assessments, official details, allocation, totals, undo, date separation, persistence, mobile layout, offline edits, escaping, backup/restore, legacy backup compatibility, invalid import, storage failure')
