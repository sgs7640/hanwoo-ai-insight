"""Collect public Hanwoo monitoring and aggregate auction counts; never invent or replace good data on errors."""
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from html.parser import HTMLParser
import json, os, re, subprocess, sys, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET

BOARD='https://www.hanwooboard.or.kr/pages/main/main.html'
API='http://data.ekape.or.kr/openapi-data/service/user/grade/auct/cattle'
KST=timezone(timedelta(hours=9))
FIELDS={
 'four_markets':(r'농협\s*4대\s*공판장\s*경락\s*마릿수',r'마리|두'),
 'inventory':(r'식육\s*포장\s*처리\s*업체\s*재고량\s*\(\s*추정치\s*\)',r'톤'),
 'retail_sales':(r'대형마트\s*판매량',r'kg'),
 'retail_price':(r'대형마트\s*1\s*\+\s*등심\s*판매가격\s*\(\s*100\s*g\s*\)',r'원')
}
class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts=[]; self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript'): self.skip+=1
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript') and self.skip: self.skip-=1
    def handle_data(self,data):
        if not self.skip: self.parts.append(data)
def parse_board(html,today):
    p=VisibleText(); p.feed(html)
    t=re.sub(r'\s+',' ',' '.join(p.parts))
    pattern=r'(20\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[~～–−-]\s*(?:(20\d{2})\s*[.\-/]\s*)?(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*(?:/\s*)?전년\s*대비\s*%'
    anchors=list(re.finditer(pattern,t))
    found=[]
    for i,m in enumerate(anchors):
        y,mo,d,y2,mo2,d2=m.groups()
        try: start=date(int(y),int(mo),int(d)); end=date(int(y2 or y),int(mo2),int(d2))
        except ValueError: continue
        if not start<=end<=today or (end-start).days>40: continue
        segment=t[m.end():min(m.end()+2000, anchors[i+1].start() if i+1<len(anchors) else len(t))]
        metrics={}
        for name,(label,unit) in FIELDS.items():
            rx=label+r'\s*([0-9][0-9,]*(?:\.\d+)?)\s*(?:'+unit+r')\s*(?:([▲▼△▽↑↓+−-])\s*([0-9]+(?:\.\d+)?)|보합\s*(0(?:\.0+)?))\s*%'
            vals=[]
            for x in re.finditer(rx,segment,re.I):
                amount=float(x[1].replace(',',''))
                delta=float(x[3] or x[4])*(-1 if x[2] in '▼▽↓−-' else 1) if x[2] else 0
                if amount<0 or amount>1e10 or abs(delta)>10000: continue
                if name!='inventory' and not amount.is_integer(): continue
                vals.append((int(amount) if amount.is_integer() else amount,delta))
            if len(set(vals))==1:
                amount,delta=vals[0]; metrics[name]={'value':amount,'yoy':delta}
        if len(metrics)==len(FIELDS):
            found.append({'start':start.isoformat(),'end':end.isoformat(),'metrics':metrics})
    if not found: raise ValueError('official monitoring period or 4 indicators not found')
    newest=max(x['end'] for x in found)
    candidates=[x for x in found if x['end']==newest]
    if any(x!=candidates[0] for x in candidates): raise ValueError('conflicting monitoring values')
    return candidates[0]

class SecureRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        u=urllib.parse.urlsplit(newurl)
        if u.scheme!='https' or u.hostname!=urllib.parse.urlsplit(req.full_url).hostname:
            raise ValueError('unsafe redirect refused')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
OPENER=urllib.request.build_opener(SecureRedirect())
def get(url):
    with OPENER.open(urllib.request.Request(url,headers={'User-Agent':'HanwooPlus monitoring/1.0'}),timeout=25) as r:
        raw=r.read(4_000_001)
        if len(raw)>4_000_000: raise ValueError('response too large')
        return raw,r.headers.get_content_charset() or 'utf-8'

def get_ekape(url):
    # data.ekape.or.kr stalls on HTTPS and on urllib connections from Actions; the working price
    # collectors call its HTTP endpoint via curl -4 --http1.1 with retries. Never log URL or key.
    for attempt in range(3):
        p=subprocess.run(['curl','-4','--http1.1','-s','--fail','--connect-timeout','10','--max-time','30',url],capture_output=True)
        if p.returncode==0:
            if len(p.stdout)>4_000_000: raise ValueError('response too large')
            return p.stdout
        print('EKAPE connection attempt '+str(attempt+1)+'/3 failed: curl exit '+str(p.returncode))
        if attempt<2: time.sleep(3*(attempt+1))
    raise ConnectionError('EKAPE network failure: curl exit '+str(p.returncode))

def error_summary(exc):
    detail=re.sub(r'(?i)(servicekey|certkey)=[^&\s]+',r'\1=***',str(exc)).strip()
    return type(exc).__name__+((': '+detail[:160]) if detail else '')

def count_value(value):
    s=str(value or '').replace(',','').strip()
    if not re.fullmatch(r'\d+',s): raise ValueError('count unavailable')
    n=int(s)
    if n>10_000_000: raise ValueError('invalid count')
    return n

def parse_auction(raw,start,end):
    root=ET.fromstring(raw)
    code=(root.findtext('.//resultCode') or '').strip()
    if code not in ('00','0'): raise ValueError('API result error'+((': resultCode '+code) if re.fullmatch(r'[0-9]{1,4}',code) else ''))
    if root.findtext('.//totalCount') and root.findtext('.//numOfRows') and int(root.findtext('.//totalCount'))>int(root.findtext('.//numOfRows')): raise ValueError('incomplete API pagination')
    si=start.strftime('%Y%m%d'); ei=end.strftime('%Y%m%d')
    rows={}
    for item in root.findall('.//item'):
        def f(k): return (item.findtext(k) or '').strip()
        if f('gradeCd')!='T' or f('gradeType')!='QW': continue
        if f('judgeBreedCd')!='024001' or f('startYmd')!=si or f('endYmd')!=ei or f('defectIncludeYn')!='Y': continue
        code=f('judgeSexCd'); name=f('judgeSexNm').replace(' ','')
        if code in ('025001','025002','025003'): key=code
        elif name in ('전체','계','합계','전성별','전체성별','all','ALL','Total','TOTAL') or code.upper() in ('T','ALL','TOTAL'): key='all'
        else: continue
        n=count_value(f('CTotCnt'))
        if key in rows and rows[key]!=n: raise ValueError('conflicting national totals')
        rows[key]=n
    if 'all' in rows:
        if all(k in rows for k in ('025001','025002','025003')) and rows['all']!=sum(rows[k] for k in ('025001','025002','025003')): raise ValueError('all-sex totals inconsistent')
        return rows['all']
    if all(k in rows for k in ('025001','025002','025003')): return sum(rows.values())
    # Missing/mismatched rows are not zero. May be a non-trading day or changed response.
    return None

def fetch_count(start,end,key):
    # Omit optional sexCd for all sexes. Use documented total grade, include defects.
    # The endpoint has no working HTTPS from Actions, so the key is sent to the documented HTTP
    # endpoint exactly like the price collectors; never print the URL or exception content.
    params={'startYmd':start.strftime('%Y%m%d'),'endYmd':end.strftime('%Y%m%d'),
            'breedCd':'024001','qgradeYn':'N','defectIncludeYn':'Y','serviceKey':key,
            'numOfRows':'100','pageNo':'1'}
    raw=get_ekape(API+'?'+urllib.parse.urlencode(params))
    return parse_auction(raw,start,end)

def collect_daily(today,key,previous):
    # Yesterday is eligible only after 10:00 KST (workflow runs after 10).
    latest=[]
    for days in range(1,11):
        d=today-timedelta(days=days); n=fetch_count(d,d,key)
        if n is not None and n>0:
            latest.append((d,n))
            if len(latest)==2: break
    if not latest: raise ValueError('no verified nationwide daily count')
    start,n=latest[0]
    out={'start':start.isoformat(),'end':start.isoformat(),'value':n,'comparison':None}
    if len(latest)==2:
        p,v=latest[1];out['comparison']={'start':p.isoformat(),'end':p.isoformat(),'value':v,'basis':'previous_trade'}
    return out

def month_range(month):
    end=(month.replace(day=28)+timedelta(days=4)).replace(day=1)-timedelta(days=1)
    return month,end

def collect_monthly(today,key):
    month=(today.replace(day=1)-timedelta(days=1)).replace(day=1)
    start,end=month_range(month)
    n=fetch_count(start,end,key)
    if not n: raise ValueError('complete month unavailable')
    out={'start':start.isoformat(),'end':end.isoformat(),'value':n,'comparison':None}
    prevstart,prevend=month_range(start.replace(year=start.year-1))
    p=fetch_count(prevstart,prevend,key)
    if p and p>0: out['comparison']={'start':prevstart.isoformat(),'end':prevend.isoformat(),'value':p,'basis':'previous_year_month'}
    return out

def update_part(data,name,new,now):
    old=data.get(name)
    if old and new['end']<old['end']: raise ValueError('older period refused')
    if old and name in ('daily','monthly') and old['end']==new['end'] and not new.get('comparison') and old.get('comparison'): new['comparison']=old['comparison']
    if old and {k:v for k,v in old.items() if k!='checked'}==new: return False
    data[name]={**new,'checked':now.isoformat(timespec='seconds')};return True

def main(path):
    now=datetime.now(KST)
    today=now.date() if now.hour>=10 else now.date()-timedelta(days=1)
    data=json.loads(path.read_text(encoding='utf-8'))
    if data.get('schema')!=1: raise ValueError('invalid existing file schema')
    errors=[]
    try:
        raw,charset=get(BOARD)
        changed=update_part(data,'board',parse_board(raw.decode(charset),now.date()),now)
        print('Hanwoo Board: '+('updated' if changed else 'unchanged'))
    except Exception as e:
        errors.append('board');print('Hanwoo Board failed: '+error_summary(e)+'; existing valid values retained.')
    key=urllib.parse.unquote(os.environ.get('DATA_GO_KR_API_KEY','').strip())
    if not key: errors.append('api_key'); print('DATA_GO_KR_API_KEY missing; existing national data retained.')
    else:
        # Fail quickly if daily connection fails; do not repeatedly hammer unavailable host.
        try:
            changed=update_part(data,'daily',collect_daily(today,key,data.get('daily')),now)
            print('EKAPE daily: '+('updated' if changed else 'unchanged'))
        except Exception as e:
            errors.append('daily');print('EKAPE daily failed: '+error_summary(e)+'; existing valid values retained.')
        if 'daily' not in errors:
            try:
                changed=update_part(data,'monthly',collect_monthly(today,key),now)
                print('EKAPE monthly: '+('updated' if changed else 'unchanged'))
            except Exception as e:
                errors.append('monthly');print('EKAPE monthly failed: '+error_summary(e)+'; existing valid values retained.')
    encoded=json.dumps(data,ensure_ascii=False,indent=2)+'\n'
    if encoded!=path.read_text(encoding='utf-8'):
        tmp=path.with_suffix('.tmp');tmp.write_text(encoded,encoding='utf-8');tmp.replace(path)
    return bool(errors)
if __name__=='__main__':
    sys.exit(main(Path('hanwoo-monitor.json')))
