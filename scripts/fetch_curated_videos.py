#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""한우플러스 '유통 · 농가 · 소비' 추천 영상 자동 갱신 + 누적 DB 순차 로테이션 (2026-12-29, hp679).

매일 아침(KST) GitHub/예약 작업에서 실행되어 오늘 노출할 탭별 5편(총 15편)을 고른다.
- 탭: 유통(dist) · 농가(farm) · 소비(consume)
  - 유통(dist): 시황·경매·부분육·유통 뉴스 채널 풀(DIST_POOL) — 공익기관·방송사 채널 제외
  - 농가(farm): 번식·개량·사양(breed) / 시황·경영(market) / 스마트축산·AI(smart)
  - 소비(consume): 부위·등급(cut) / 굽기·보관(cook) / 가성비·구매(value)
- 채널 풀에서 공개 최신 영상 목록을 YouTube 공개 Atom 피드(videos.xml)로 먼저 읽고,
  피드가 막히면(503 등) 채널 '동영상' 페이지의 공개 데이터(ytInitialData)로 대체한다.
- 제목 키워드(카테고리 허용어)로 거르고, 금지어(품질평가·축산물품질평가원·축평원·축평 등 기관명/약칭)가
  제목·채널·설명(oEmbed) 어디에라도 있으면 제외한다. 한국어 제목만 허용.
- 소비(consume) 탭은 제목에 소고기 단서(한우·소고기·등심·갈비·스테이크 등)가 없으면 제외하고,
  돼지·닭 영상(삼겹살·돼지·돈육·제육·치킨·닭 등)도 제외한다(정육왕처럼 돼지·치킨 영상이 섞인 채널 대비).
- 사용자가 직접 추가를 확정한 채널(한우자조금 @lovehanwoo)은 작성자명이 금지어와 겹쳐도 허용한다.
- oEmbed(HTTP 200)로 실제 공개 영상임을 확인하고 공식 썸네일(i.ytimg.com, HTTP 200)도 확인한다.
- 검증을 통과한 영상은 data/video-archive.json(탭별 누적 DB, 삭제하지 않음)에 upsert한다.
- 오늘 노출 5편 선정(순차 로테이션):
    1) 신규 미노출 영상(showCount == 0)을 최신 publishedAt 순으로 먼저!
    2) 남은 자리는 lastShownDate 가 가장 오래된 순(None 먼저 → 오래된 날짜순 → 동률이면 최신 publishedAt).
    3) 선정된 5편은 lastShownDate = 오늘, showCount += 1 로 갱신.
- data/curated-videos.json · public/data/curated-videos.json · data/video-archive.json ·
  public/data/video-archive.json 4파일을 함께 동기화 저장한다.
- 같은 날 재실행하면 오늘 선정(archive['today'])을 그대로 재사용한다(로테이션 중복 진행 방지).
- 아직 탭별 5편이 채워지지 않으면(예: 첫 실행인데 네트워크 전체 실패) 기존 JSON을 그대로 두고 0으로 끝난다.
"""
from __future__ import annotations

import copy
import datetime as dt
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

KST = dt.timezone(dt.timedelta(hours=9))
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "curated-videos.json"
# GitHub Pages 배포 산출물(public/)에도 같은 사본을 둔다 — 배포 워크플로가 data/curated-videos.json 을 따로 복사하지 않아도 서비스된다.
OUT_PUBLIC = ROOT / "public" / "data" / "curated-videos.json"
ARCHIVE = ROOT / "data" / "video-archive.json"
ARCHIVE_PUBLIC = ROOT / "public" / "data" / "video-archive.json"
UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36"
)
DAILY_PER_TAB = 5      # 탭별 오늘 노출 개수 (총 15편)
MAX_NEW_PER_CHANNEL = 4  # 한 번 실행에서 채널당 DB에 새로 넣을 최대 영상 수
CANDIDATES = 20        # 채널당 살펴볼 최신 영상 수

# 금지어: 품질평가·축산물품질평가원·축평원·축평 등 기관명/약칭 — 제목·채널·설명에 있으면 제외
BANNED = re.compile(
    r"품질평가|축산물품질평가원|축평원|축평|축과원|국립축산과학원|농촌진흥청|농사로|농림축산식품부|"
    r"한국농촌경제연구원|KREI|종축개량협회|한우자조금|축산자조금|농협|축산물공판장|"
    r"가축위생|동물위생|농업기술센터|공공기관|지원센터|특별자치도|시청|군청|구청|도청|"
    r"축산물품질|등급판정사|평가사",
    re.I,
)
# 사용자가 직접 추가를 확정한 채널 — 작성자명이 금지어(한우자조금)와 겹쳐도 이 채널 영상은 허용한다.
TRUSTED_AUTHORS = re.compile(r"^(한우자조금)$")

# 카테고리별 제목 허용어 (제목에 이 중 하나라도 있어야 한다)
ALLOW = {
    "dist": re.compile(
        r"소값|한우값|송아지값|축산물|경락|낙찰|경매|시세|시황|가격|값|도매|소매|유통|부분육|정형|발골|"
        r"손질|해체|분리|원육|도체|지육|등급|마블링|수급|전망|동향|수출|수입|판로|직거래|정육|부위|"
        r"부채살|살치살|제비추리|토시살|치마살|업진살|앞치마살|특수부위|꽃등심|안창살|홍두깨|보섭|"
        r"새우살|삼각살|꾸리살|도가니살|마구리살|늑간살|"
        r"리테일팩|선물세트|마장|시장|판매|구매|소비|납품|거래|단가|마진|원가|수익|소득|경영|뉴스|정책|"
        r"브랜드|가공|포장|냉장|냉동|숙성|상장|공급|물량|도축|출하|소비자|마트|거품|산지|작업|육회|"
        r"고르는|고를까|진열|컷팅|포작업",
        re.I,
    ),
    "breed": re.compile(
        r"번식|개량|사양|수정|수태|분만|육성|비육|발정|사료|정액|교배|난산|포육|이유|입식|"
        r"TMR|TMF|구충|설사|호흡기|혈통|출하|초음파|체중|증체|급여|사육|암소|거세우|거세|마블링|송아지",
        re.I,
    ),
    "market": re.compile(
        r"시세|가격|값|전망|시장|경영|수익|소득|세금|세무|상속|증여|매출|원가|사료값|사료비|"
        r"송아지값|한우값|소값|정책|지원금|관측|수급|낙찰|경락|도매|소매|한우산업|축산법|경제|"
        r"장부|적자|흑자|판매|판로|유통|직거래|축협|계산|단가|손익",
        re.I,
    ),
    "smart": re.compile(
        r"AI|A\.I|인공지능|스마트|ICT|CCTV|카메라|발정탐지|자동급이|자동급여|급이기|급여기|로봇|"
        r"디지털|데이터|센서|빅데이터|무인|자동화|첨단|정밀|알고리즘|플랫폼|테크|피드체크|착유기|"
        r"자동사료|사료정리|발정관리|분만알림",
        re.I,
    ),
    "cut": re.compile(
        r"부위|등급|1\+\+|마블링|등심|채끝|안심|설도|우둔|양지|사태|갈비|부채살|살치살|제비추리|"
        r"토시살|치마살|업진살|앞다리|뒷다리|특수부위|원육|해체|근내|육질|육색|정육|꽃등심|안창살|"
        r"홍두깨|보섭|업진|삼각살|갈비살|차돌|양지머리",
        re.I,
    ),
    "cook": re.compile(
        r"굽는|굽기|구워|구이|스테이크|숯불|프라이팬|팬|보관|냉동|냉장|해동|레시피|요리|곰탕|"
        r"국물|국거리|찌개|불고기|육회|수육|조리|양념|밑간|레스팅|미디엄|웰던|바베큐|맛있게|"
        r"부드럽|무르게|연하게|삶는|끓이|볶음|육전|육수|전골|구이용",
        re.I,
    ),
    "value": re.compile(
        r"가성비|할인|가격|구매|선물세트|명절|이력번호|이력제|소매|마트|코스트코|트레이더스|"
        r"온라인|쿠팡|정육점|고르는|싸게|반값|세일|특가|가격비교|소비|저렴|떨이|타임세일|창고|"
        r"대용량|비교|꿀팁|꿀부위|호구|손해|특수부위|가성비|추천",
        re.I,
    ),
}

# 소·한우 외 품목(돼지·닭·염소·낙농 등)과 잡음(노래·뮤직·해외 맛집 등) 제외
NON_CATTLE = re.compile(
    r"돼지|삼겹|오겹살|한돈|돈육|제육|보쌈|족발|돈까스|베이컨|소시지|프랑크|닭|양계|계란|치킨|통닭|가라아게|"
    r"염소|흑염소|양고기|오리|젖소|낙농|우유",
    re.I,
)
CATTLE = re.compile(r"한우|소고기|쇠고기|비육우|거세우|암소|송아지|번식우", re.I)
BEEFISH = re.compile(
    r"한우|소고기|쇠고기|소\s?고기|등심|채끝|안심|설도|설깃|우둔|양지|사태|갈비|부채살|살치살|제비추리|"
    r"토시살|치마살|업진살|앞다리|뒷다리|특수부위|원육|등급|마블링|육질|정육|고기|스테이크|육회|"
    r"수육|국거리|곰탕|안창살|꽃등심|새우살|보섭|앞치마살|삼각살|꾸리살|도가니살",
    re.I,
)
JUNK = re.compile(r"#EDM|풍년기원가|풍년가|뮤직|노래|플레이리스트|ASMR|MV", re.I)
OFF_FOOD = re.compile(
    r"상해|도쿄|일본|해외|맛집|먹방|여행|브이로그|vlog|딤섬|라멘|치킨|피자|스시|초밥|고깃집|"
    r"야키니쿠|훠궈|호텔|리조트|공항|면세점",
    re.I,
)
EXTRA_BLOCK = re.compile(
    r"세무사\s*고르는|좋은\s*세무사|세무사\s*시험|부정행위|합격\s*전략|수석\s*점수|합격\s*수기",
    re.I,
)
# 유통(dist) 전용 잡음 — 비소·조리·체험 영상 제외
DIST_BLOCK = re.compile(
    r"영양\s*비교|랭킹|레시피|요리|집밥|안주|한끼|캠핑|브이로그|vlog|맛집|ASMR|펜션|삼남매|구워먹|먹방",
    re.I,
)
MARKET_LIKE = re.compile(r"값|시세|가격|전망|수입|수익|매출|소득|세금", re.I)
BREED_STRONG = re.compile(
    r"번식|개량|사양|수정|수태|분만|발정|사료|정액|교배|난산|포육|입식|초음파|구충|호흡기|이유기|이유 전|젖\s?떼", re.I
)
BEEF_CUTS = re.compile(
    r"한우|소고기|쇠고기|소\s?고기|등심|채끝|안심|설도|우둔|양지|사태|갈비|부채살|살치살|제비추리|"
    r"토시살|치마살|업진살|앞다리|뒷다리|특수부위|원육|안창살|꽃등심|홍두깨|보섭|갈비살|차돌|"
    r"양지머리|육회|수육|국거리|곰탕|불고기|육전|곱창|대창|등급|마블링",
    re.I,
)
# 소비(consume) 탭 필수 소고기 단서 — '고기·구이' 같은 범용 단어만으로는 통과하지 못한다.
# 수육·등급처럼 돼지고기에도 쓰는 모호한 단어는 빼고, 한우·소고기·부위·스테이크처럼 소고기 확실한 단서만 둔다.
BEEF_CUE = re.compile(
    r"한우|소고기|쇠고기|소\s?고기|비육우|거세우|등심|채끝|안심|설도|설깃|우둔|양지|사태|갈비|부채살|살치살|제비추리|"
    r"토시살|치마살|업진살|앞다리|뒷다리|특수부위|원육|안창살|꽃등심|홍두깨|보섭|갈비살|차돌|양지머리|"
    r"스테이크|육회|국거리|곰탕|불고기|육전|곱창|대창|마블링",
    re.I,
)
PLANT = re.compile(r"무\s?스테이크|두부|버섯|양배추|연어|참치|콩|채소|샐러드|감자|고구마", re.I)

# 카테고리별 채널 풀: (표시 이름, channel_id) — 공익기관·방송사 채널은 넣지 않는다.
POOLS = {
    "breed": [
        ("슬기로운 한우생활", "UCSur9_F3v3k3mOKDAv8jxVw"),
        ("소앤소", "UCcs7DIFpID9RNDRcKiOcAmg"),
        ("늘찬목장", "UCiQsnYW3WaasLXnBpiSCylg"),
        ("오종열 축산TV", "UCmiM_JX2mTX0J6G7Ocr1zDQ"),
        ("한우자조금", "UC7J5_YX7A-cm_kQYPlKRLvA"),
        ("한우티비", "UC6YR7raKD-6fNvjxKJPR8EA"),
    ],
    "market": [
        ("늘찬목장", "UCiQsnYW3WaasLXnBpiSCylg"),
        ("세무사 전영혁", "UC7bfaCm1LEFzqFXcBTZebDw"),
        ("thankscow", "UC47A5CbeKEQYQD9Bi5g0ajA"),
        ("금송목장", "UCexUzTCJwhHI_n5ek2KbCXg"),
    ],
    "smart": [
        ("늘찬목장", "UCiQsnYW3WaasLXnBpiSCylg"),
        ("thankscow", "UC47A5CbeKEQYQD9Bi5g0ajA"),
        ("해용PD[축산TV]", "UCr94g08I_sgKboE9ypvZOvA"),
        ("카우프리 (무인 자동급이기)", "UCeF6FhopQZhgANJI4FhI5Xg"),
    ],
    "cut": [
        ("정육왕 MeatCreator", "UC1oXmhvYHVI2bApphh3IzuQ"),
        ("고기수저", "UC4JBHfPymNE6zSsJwX0ceLw"),
        ("고기 해체 분석기", "UClF_l3Gdw_nS2fai-4-eylg"),
        ("마시소스", "UCZLwPgi4UbwWXe28VcX9rCw"),
    ],
    "cook": [
        ("정육왕 MeatCreator", "UC1oXmhvYHVI2bApphh3IzuQ"),
        ("로빈의밥상", "UCMSz_yah88yZMC6js2p149A"),
        ("육식 너구리", "UC_2k6QOhViwSlB9uNuvrpKA"),
        ("고기수저", "UC4JBHfPymNE6zSsJwX0ceLw"),
    ],
    "value": [
        ("정육왕 MeatCreator", "UC1oXmhvYHVI2bApphh3IzuQ"),
        ("고기수저", "UC4JBHfPymNE6zSsJwX0ceLw"),
        ("고기 해체 분석기", "UClF_l3Gdw_nS2fai-4-eylg"),
        ("음성댁의 정직한 한우", "UCaK4enwPxQPxnOdit4w4lJg"),
        ("한우자조금", "UC7J5_YX7A-cm_kQYPlKRLvA"),
    ],
}

# 유통(dist) 탭 채널 풀 — 축산물 시황·경매·부분육·유통 뉴스 (민간 채널만, 공익기관·방송사 제외)
DIST_POOL = [
    ("미트박스TV - All about Meat", "UCBsRC2BjY5V7_tP9U5FXrxA"),
    ("마장동 한우 소오는 날", "UC_54L1cfP2FJhr_pSu8a-Pw"),
    ("축산정보통", "UCkWOJPcu5usBerumwqhz5mA"),
    ("뉴소 NEWSO", "UCpbxBh4RFQCPzrduHkcpAUg"),
    ("정형왕 Meat Maestro", "UCn_3Gi4FmwKyrBdP0aOMyLA"),
    ("키다리 아저씨", "UC7-HCK3Z4ZcmDmIRgs_8xPg"),
    ("육자재", "UC_gKQWaaFfqb0t_WsZrenug"),
    ("시골정육점 재군tv", "UC0fiMMFuAzZRAVMACi8g7aw"),
]

TABS = {
    "dist": {
        "label": "유통",
        "categories": [
            {"key": "dist", "chip": "유통", "label": "시황·경매·부분육·유통"},
        ],
    },
    "farm": {
        "label": "농가",
        "categories": [
            {"key": "breed", "chip": "번식", "label": "번식·개량·사양"},
            {"key": "market", "chip": "시황", "label": "시황·경영"},
            {"key": "smart", "chip": "스마트", "label": "스마트축산·AI"},
        ],
    },
    "consume": {
        "label": "소비",
        "categories": [
            {"key": "cut", "chip": "부위", "label": "부위·등급"},
            {"key": "cook", "chip": "굽기", "label": "굽기·보관"},
            {"key": "value", "chip": "가성비", "label": "가성비·구매"},
        ],
    },
}
TAB_CATS = {t: tuple(c["key"] for c in v["categories"]) for t, v in TABS.items()}
CAT_TAB = {c: t for t, cs in TAB_CATS.items() for c in cs}
CAT_POOLS = {
    "dist": DIST_POOL,
    **{cat: POOLS[cat] for cat in ("breed", "market", "smart", "cut", "cook", "value")},
}


def log(msg: str) -> None:
    print(msg, flush=True)


def fetch(url: str, timeout: int = 25, accept_lang: bool = False) -> bytes:
    headers = {"User-Agent": UA, "Accept": "*/*"}
    if accept_lang:
        headers["Accept-Language"] = "ko-KR,ko;q=0.9"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def parse_relative_age(text: str) -> float | None:
    """'19시간 전' / '1일 전' / '2주 전' / '1개월 전' → 시간(시간 단위)."""
    if not text:
        return None
    m = re.search(r"(\d+)\s*(분|시간|일|주|개월|달|년)\s*전", text)
    if not m:
        if "방금" in text or "초 전" in text:
            return 0.0
        return None
    n = int(m.group(1))
    mult = {"분": 1 / 60, "시간": 1, "일": 24, "주": 24 * 7, "개월": 24 * 30, "달": 24 * 30, "년": 24 * 365}[m.group(2)]
    return n * mult


def fetch_atom(channel_id: str) -> list[dict]:
    """YouTube 공개 Atom 피드(videos.xml)에서 최신 영상 목록."""
    url = "https://www.youtube.com/feeds/videos.xml?channel_id=" + urllib.parse.quote(channel_id)
    raw = fetch(url)
    if b"<feed" not in raw[:400]:
        raise ValueError("not atom feed")
    ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
    root = ET.fromstring(raw)
    now = dt.datetime.now(dt.timezone.utc)
    out: list[dict] = []
    for e in root.findall("a:entry", ns):
        vid = (e.findtext("yt:videoId", default="", namespaces=ns) or "").strip()
        title = (e.findtext("a:title", default="", namespaces=ns) or "").strip()
        pub = (e.findtext("a:published", default="", namespaces=ns) or "").strip()
        age = None
        if pub:
            try:
                t = dt.datetime.fromisoformat(pub.replace("Z", "+00:00"))
                age = max(0.0, (now - t).total_seconds() / 3600.0)
            except Exception:
                age = None
        if vid and title:
            out.append({"id": vid, "title": title, "age": age})
    if not out:
        raise ValueError("empty atom feed")
    return out


def _walk_videos(node, out: list[dict]) -> None:
    if isinstance(node, dict):
        if "lockupViewModel" in node and isinstance(node["lockupViewModel"], dict):
            lv = node["lockupViewModel"]
            cid = lv.get("contentId")
            md = (lv.get("metadata") or {}).get("lockupMetadataViewModel") or {}
            title = ((md.get("title") or {}).get("content")) or ""
            rows = ((md.get("metadata") or {}).get("contentMetadataViewModel") or {}).get("metadataRows") or []
            parts: list[str] = []
            for r in rows:
                for p in (r.get("metadataParts") or []):
                    t = ((p.get("text") or {}).get("content"))
                    if t:
                        parts.append(str(t))
            age = None
            for t in reversed(parts):
                age = parse_relative_age(t)
                if age is not None:
                    break
            if cid and title:
                out.append({"id": str(cid), "title": str(title), "age": age})
        elif "videoRenderer" in node and isinstance(node["videoRenderer"], dict):
            v = node["videoRenderer"]
            cid = v.get("videoId")
            try:
                title = v["title"]["runs"][0]["text"]
            except Exception:
                title = (v.get("title") or {}).get("simpleText", "") or ""
            pub = ((v.get("publishedTimeText") or {}).get("simpleText")) or ""
            if cid and title:
                out.append({"id": str(cid), "title": str(title), "age": parse_relative_age(pub)})
        for x in node.values():
            _walk_videos(x, out)
    elif isinstance(node, list):
        for x in node:
            _walk_videos(x, out)


def fetch_channel_page(channel_id: str) -> list[dict]:
    """채널 '동영상' 페이지 HTML의 공개 초기 데이터에서 최신 영상 목록."""
    url = "https://www.youtube.com/channel/" + urllib.parse.quote(channel_id) + "/videos"
    html = fetch(url, timeout=30, accept_lang=True).decode("utf-8", "ignore")
    m = re.search(r"var ytInitialData\s*=\s*(\{.*?\});</script>", html, re.S)
    if not m:
        raise ValueError("ytInitialData not found")
    data = json.loads(m.group(1))
    out: list[dict] = []
    _walk_videos(data, out)
    if not out:
        raise ValueError("no videos parsed")
    return out


def oembed(video_id: str) -> dict | None:
    url = "https://www.youtube.com/oembed?url=" + urllib.parse.quote(
        "https://www.youtube.com/watch?v=" + video_id, safe=""
    ) + "&format=json"
    try:
        raw = fetch(url, timeout=20)
        d = json.loads(raw.decode("utf-8", "ignore"))
        if isinstance(d, dict) and d.get("title"):
            return d
    except Exception:
        return None
    return None


def thumbnail_ok(video_id: str) -> bool:
    url = "https://i.ytimg.com/vi/" + urllib.parse.quote(video_id) + "/hqdefault.jpg"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as r:
            if r.status != 200:
                return False
            head = r.read(64)
            return len(head) > 0
    except Exception:
        return False


def has_hangul(text: str) -> bool:
    return bool(re.search(r"[가-힣]", text or ""))


def acceptable(cat: str, title: str, author: str = "", description: str = "") -> bool:
    if not title or not has_hangul(title):
        return False
    blob = " ".join([title, description or ""])
    if BANNED.search(blob):
        return False
    if author and not TRUSTED_AUTHORS.search(author.strip()) and BANNED.search(author):
        return False
    if JUNK.search(title) or EXTRA_BLOCK.search(title):
        return False
    tab = CAT_TAB[cat]
    if tab == "dist":
        if NON_CATTLE.search(title) and not CATTLE.search(title):
            return False
        if PLANT.search(title) or DIST_BLOCK.search(title):
            return False
        if not (BEEFISH.search(title) or "축산" in title or "농가" in title):
            return False
        return bool(ALLOW["dist"].search(title))
    if tab == "farm":
        if NON_CATTLE.search(title) and not CATTLE.search(title):
            return False
        if cat == "breed" and MARKET_LIKE.search(title) and not BREED_STRONG.search(title):
            return False
    else:
        if OFF_FOOD.search(title) or PLANT.search(title):
            return False
        if NON_CATTLE.search(title):
            return False
        # 소비 탭은 제목에 소고기 단서가 있어야 통과 — 돼지고기·치킨 영상이 섞이지 않게 한다
        if not BEEF_CUE.search(title):
            return False
        if cat == "cut" and not BEEF_CUTS.search(title):
            return False
    scores = {c: len(ALLOW[c].findall(title)) for c in TAB_CATS[tab]}
    if scores[cat] == 0:
        return False
    # 다른 카테고리 키워드가 더 많이 맞으면 그 카테고리로 보낸다
    return scores[cat] >= max(scores.values())


def load_json(path: pathlib.Path) -> dict | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def new_archive_item(video_id: str, cat: str, ch_id: str, title: str, channel: str, published: str, now: dt.datetime) -> dict:
    return {
        "videoId": video_id,
        "cat": cat,
        "chId": ch_id,
        "title": title,
        "channel": channel,
        "publishedAt": published,
        "addedAt": now.isoformat(),
        "thumb": "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg",
        "url": "https://www.youtube.com/watch?v=" + video_id,
        "lastShownDate": None,
        "showCount": 0,
    }


def empty_archive(now: dt.datetime) -> dict:
    tabs: dict[str, dict] = {}
    for tab_key, tab in TABS.items():
        tabs[tab_key] = {
            "key": tab_key,
            "label": tab["label"],
            "categories": tab["categories"],
            "items": [],
        }
    return {
        "schemaVersion": 1,
        "updatedAt": now.isoformat(),
        "source": "YouTube 공개 피드 자동 갱신 (videos.xml/채널 페이지 · oEmbed 200 · 썸네일 200 확인)",
        "rule": "카테고리 키워드 통과 · 금지어(품질평가·축산물품질평가원·축평원·축평 등 기관명/약칭) 제외 · 한국어 영상만 · 탭별 누적 DB · 일 5편 순차 로테이션",
        "dailyPerTab": DAILY_PER_TAB,
        "lastSelectedDate": None,
        "today": {},
        "tabs": tabs,
    }


def seed_archive_from_curated(archive: dict, curated: dict | None, now: dt.datetime) -> int:
    """첫 실행: 기존 curated-videos.json 의 검증된 항목을 누적 DB로 이관한다."""
    if not curated or not isinstance(curated.get("tabs"), dict):
        return 0
    seeded = 0
    for tab_key, tab in (curated.get("tabs") or {}).items():
        if tab_key not in archive["tabs"] or tab_key == "dist":
            continue
        target = archive["tabs"][tab_key]
        have = {it.get("videoId") for it in target["items"]}
        keys = {c["key"] for c in TABS[tab_key]["categories"]}
        for it in (tab.get("items") or []):
            if not isinstance(it, dict):
                continue
            vid = str(it.get("id") or "").strip()
            title = str(it.get("title") or "").strip()
            ch = str(it.get("ch") or "").strip()
            url = str(it.get("url") or "")
            cat = str(it.get("cat") or "")
            if not vid or not title or not ch or vid in have or cat not in keys:
                continue
            if url != "https://www.youtube.com/watch?v=" + vid:
                continue
            if BANNED.search(title) or (not TRUSTED_AUTHORS.search(ch.strip()) and BANNED.search(ch)):
                continue
            target["items"].append(
                {
                    "videoId": vid,
                    "cat": cat,
                    "chId": str(it.get("chId") or ""),
                    "title": unicodedata.normalize("NFC", title),
                    "channel": unicodedata.normalize("NFC", ch),
                    "publishedAt": str(it.get("published") or now.date().isoformat()),
                    "addedAt": now.isoformat(),
                    "thumb": "https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg",
                    "url": url,
                    "lastShownDate": None,
                    "showCount": 0,
                }
            )
            have.add(vid)
            seeded += 1
    return seeded


def select_daily(items: list[dict], n: int, today: str) -> list[dict]:
    """오늘 노출 n편 선정 — ① 신규(showCount==0) 최신순 ② lastShownDate 오래된 순(동률이면 최신 publishedAt)."""
    fresh = [v for v in items if int(v.get("showCount") or 0) == 0]
    fresh.sort(key=lambda v: (str(v.get("publishedAt") or ""), str(v.get("addedAt") or "")), reverse=True)
    picked = fresh[:n]
    if len(picked) < n:
        taken = {id(x) for x in picked}
        rest = [v for v in items if id(v) not in taken]
        # 최신 publishedAt 먼저 정렬한 뒤, 안정 정렬로 (None 먼저 → 오래된 lastShownDate) 순
        rest.sort(key=lambda v: (str(v.get("publishedAt") or ""), str(v.get("addedAt") or "")), reverse=True)
        rest.sort(key=lambda v: (v.get("lastShownDate") is not None, str(v.get("lastShownDate") or "")))
        picked.extend(rest[: n - len(picked)])
    for v in picked:
        v["lastShownDate"] = today
        v["showCount"] = int(v.get("showCount") or 0) + 1
    return picked


def short_title(title: str) -> str:
    """V5.8.70: 영상 카드(썸) 1줄 표시용 간결 제목 — #shorts 꼬리표·긴 대괄호 말머리·파이프 부연·긴 괄호 설명을 덜어낸다."""
    raw = unicodedata.normalize("NFC", str(title or "")).strip()
    t = re.sub(r"\s*#shorts\s*$", "", raw, flags=re.I).strip()
    t = re.sub(r"^\s*[\[【［][^\]】］]{4,}[\]】］]\s*", "", t).strip()
    p = re.sub(r"\s*[|｜]\s*[^|｜]*$", "", t).strip()
    if len(p) >= 6 and len(p) < len(t):
        t = p
    q = re.sub(r"\s*[\(（][^\)）]*[\)）]\s*", " ", t)
    q = re.sub(r"\s+", " ", q).strip()
    if len(q) >= 6:
        t = q
    return t or raw


def to_curated_item(v: dict, short: str = "") -> dict:
    st = unicodedata.normalize("NFC", str(short or "")).strip() or short_title(v["title"])
    item = {
        "id": v["videoId"],
        "cat": v.get("cat") or "dist",
        "chId": v.get("chId") or "",
        "title": v["title"],
    }
    if st and st != v["title"]:
        item["shortTitle"] = st
    item.update({
        "ch": v["channel"],
        "url": v["url"],
        "thumb": v["thumb"],
        "published": v.get("publishedAt") or "",
    })
    return item


def json_changed(old: dict | None, new: dict) -> bool:
    """updatedAt 만 다른 경우는 변경 없음으로 본다(불필요한 커밋 방지)."""
    if not isinstance(old, dict):
        return True
    a = copy.deepcopy(old)
    b = copy.deepcopy(new)
    a.pop("updatedAt", None)
    b.pop("updatedAt", None)
    return a != b


def write_paired(path: pathlib.Path, public_path: pathlib.Path, payload: dict, old: dict | None) -> bool:
    if not json_changed(old, payload):
        return False
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    try:
        public_path.parent.mkdir(parents=True, exist_ok=True)
        public_path.write_text(text, encoding="utf-8")
    except Exception as e:
        log(f"[warn] public 사본 쓰기 실패({public_path.name}): {e}")
    return True


def main() -> int:
    now = dt.datetime.now(KST).replace(microsecond=0)
    today = now.date().isoformat()

    existing_curated = load_json(OUT)
    archive = load_json(ARCHIVE)
    archive_loaded = isinstance(archive, dict) and isinstance(archive.get("tabs"), dict)
    if not archive_loaded:
        archive = empty_archive(now)
        seeded = seed_archive_from_curated(archive, existing_curated, now)
        if seeded:
            log(f"기존 curated-videos.json → 누적 DB 초기 이관 {seeded}편")
    else:
        # 새 탭/카테고리 정의를 반영하되 기존 항목은 그대로 둔다(삭제하지 않음)
        for tab_key, tab in TABS.items():
            slot = archive["tabs"].setdefault(tab_key, {"key": tab_key, "label": tab["label"], "categories": tab["categories"], "items": []})
            slot["key"] = tab_key
            slot["label"] = tab["label"]
            slot["categories"] = tab["categories"]
            slot.setdefault("items", [])
        archive.setdefault("today", {})
        archive["dailyPerTab"] = DAILY_PER_TAB

    # 탭별 기존 videoId (중복 수집 방지)
    known: dict[str, set[str]] = {t: {str(it.get("videoId")) for it in archive["tabs"][t]["items"]} for t in TABS}
    all_known: set[str] = set().union(*known.values()) if known else set()

    channel_cache: dict[str, list[dict] | None] = {}
    channel_errors: dict[str, str] = {}
    oembed_cache: dict[str, dict | None] = {}

    def videos_for(channel_id: str) -> list[dict] | None:
        if channel_id in channel_cache:
            return channel_cache[channel_id]
        vids: list[dict] | None = None
        errs: list[str] = []
        for attempt in range(2):
            try:
                vids = fetch_atom(channel_id)
                break
            except Exception as e:
                errs.append(f"atom {type(e).__name__}: {e}")
                try:
                    time.sleep(0.6 + attempt)
                    vids = fetch_channel_page(channel_id)
                    break
                except Exception as e2:
                    errs.append(f"page {type(e2).__name__}: {e2}")
                    time.sleep(0.6 + attempt)
        if not vids:
            channel_errors[channel_id] = "; ".join(errs)[-200:]
            vids = None
        channel_cache[channel_id] = vids
        return vids

    def get_oembed(vid: str) -> dict | None:
        if vid not in oembed_cache:
            oembed_cache[vid] = oembed(vid)
        return oembed_cache[vid]

    new_counts: dict[str, int] = {}
    for tab_key, tab in TABS.items():
        tab_items: list[dict] = archive["tabs"][tab_key]["items"]
        used_in_tab = known[tab_key]
        for catdef in tab["categories"]:
            cat = catdef["key"]
            for ch_name, ch_id in CAT_POOLS[cat]:
                vids = videos_for(ch_id)
                if not vids:
                    continue  # 채널 일시 오류 — 누적 DB의 기존 항목을 그대로 유지한다
                vids_sorted = sorted(
                    vids,
                    key=lambda v: (v.get("age") is None, v.get("age") if v.get("age") is not None else 9e9),
                )
                added_here = 0
                for v in vids_sorted[:CANDIDATES]:
                    if added_here >= MAX_NEW_PER_CHANNEL:
                        break
                    vid = str(v.get("id") or "").strip()
                    if not vid or vid in used_in_tab or vid in all_known:
                        continue
                    feed_title = str(v.get("title") or "").strip()
                    if not acceptable(cat, feed_title):
                        continue
                    oe = get_oembed(vid)
                    if not oe:
                        continue
                    real_title = unicodedata.normalize("NFC", str(oe.get("title") or feed_title or "")).strip()
                    author = unicodedata.normalize("NFC", str(oe.get("author_name") or ch_name or "")).strip()
                    if not acceptable(cat, real_title, author):
                        continue
                    if not thumbnail_ok(vid):
                        continue
                    age = v.get("age")
                    published = (
                        (now - dt.timedelta(hours=float(age))).date().isoformat()
                        if age is not None
                        else today
                    )
                    item = new_archive_item(vid, cat, ch_id, real_title, author or ch_name, published, now)
                    tab_items.append(item)
                    used_in_tab.add(vid)
                    all_known.add(vid)
                    added_here += 1
                    new_counts[tab_key] = new_counts.get(tab_key, 0) + 1
                time.sleep(0.2)

    # ── 오늘 노출 5편 선정 (같은 날 재실행이면 기존 선정 재사용) ──
    today_ids: dict[str, list[str]] = archive.get("today") or {}
    same_day = archive.get("lastSelectedDate") == today
    picked_by_tab: dict[str, list[dict]] = {}
    for tab_key in TABS:
        items = archive["tabs"][tab_key]["items"]
        by_id = {it["videoId"]: it for it in items}
        if same_day and isinstance(today_ids.get(tab_key), list) and len(today_ids[tab_key]) == DAILY_PER_TAB and all(v in by_id for v in today_ids[tab_key]):
            picked_by_tab[tab_key] = [by_id[v] for v in today_ids[tab_key]]
            continue
        picked = select_daily(items, DAILY_PER_TAB, today)
        picked_by_tab[tab_key] = picked
        today_ids[tab_key] = [v["videoId"] for v in picked]

    short = [t for t in TABS if len(picked_by_tab[t]) < DAILY_PER_TAB]
    if short:
        log(f"[warn] 탭별 {DAILY_PER_TAB}편을 채우지 못한 탭: {', '.join(short)} → 기존 curated-videos.json 유지")
        for cid, err in list(channel_errors.items())[:10]:
            log(f"  - {cid}: {err}")
        return 0

    archive["today"] = today_ids
    archive["lastSelectedDate"] = today
    archive["updatedAt"] = now.isoformat()
    for tab_key in TABS:
        archive["tabs"][tab_key]["items"].sort(
            key=lambda v: (str(v.get("publishedAt") or ""), str(v.get("videoId") or "")), reverse=True
        )

    prev_short: dict[str, str] = {}
    if isinstance(existing_curated, dict):
        for _tab in (existing_curated.get("tabs") or {}).values():
            for _it in (_tab.get("items") or []):
                if isinstance(_it, dict) and _it.get("id") and _it.get("shortTitle"):
                    prev_short[str(_it["id"])] = str(_it["shortTitle"]).strip()

    tabs_out: dict[str, dict] = {}
    total = 0
    for tab_key, tab in TABS.items():
        picked = picked_by_tab[tab_key]
        items = [to_curated_item(v, prev_short.get(str(v.get("videoId") or ""), "")) for v in picked]
        total += len(items)
        tabs_out[tab_key] = {
            "key": tab_key,
            "label": tab["label"],
            "categories": tab["categories"],
            "items": items,
        }
    curated_payload = {
        "schemaVersion": 1,
        "updatedAt": now.isoformat(),
        "source": "YouTube 공개 피드 자동 갱신 (videos.xml/채널 페이지 · oEmbed 200 · 썸네일 200 확인)",
        "rule": "탭별 일 5편 노출 · 누적 DB(data/video-archive.json) 순차 로테이션 · 금지어(품질평가·축산물품질평가원·축평원·축평 등 기관명/약칭) 제외 · 한국어 영상만",
        "dailyPerTab": DAILY_PER_TAB,
        "count": total,
        "tabs": tabs_out,
    }

    changed_curated = write_paired(OUT, OUT_PUBLIC, curated_payload, existing_curated)
    old_archive = load_json(ARCHIVE) if archive_loaded else None
    changed_archive = write_paired(ARCHIVE, ARCHIVE_PUBLIC, archive, old_archive)

    if not changed_curated and not changed_archive:
        log("변경 없음: 오늘 선정과 누적 DB가 그대로입니다 (curated-videos.json · video-archive.json 유지)")
        return 0

    log(f"SUCCESS: 오늘 노출 {total}편 (탭별 {DAILY_PER_TAB}편)")
    for tab_key, tab in tabs_out.items():
        arch_n = len(archive["tabs"][tab_key]["items"])
        log(f"  [{tab['label']}] 오늘 {len(tab['items'])}편 · 누적 DB {arch_n}편 (신규 +{new_counts.get(tab_key, 0)})")
        for it in tab["items"]:
            log(f"    - [{it['cat']}] [{it['ch']}] {it['title'][:64]} ({it['id']}) · {it['published']}")
    if channel_errors:
        log(f"warn: {len(channel_errors)} channel errors")
        for cid, err in list(channel_errors.items())[:8]:
            log(f"  - {cid}: {err}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
