#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""한우플러스 '농가 · 소비' 카테고리별 추천 영상 자동 갱신 (2026-12-29, hp677).

매일 아침(KST) GitHub Actions(`Hanwoo Curated Videos`)에서 실행되어 data/curated-videos.json 을 갱신한다.
- 카테고리(탭별 3갈래)
  - 농가(farm): 번식·개량·사양(breed) / 시황·경영(market) / 스마트축산·AI(smart)
  - 소비(consume): 부위·등급(cut) / 굽기·보관(cook) / 가성비·구매(value)
- 카테고리별 채널 풀에서 공개 최신 영상 목록을 YouTube 공개 Atom 피드(videos.xml)로 먼저 읽고,
  피드가 막히면(503 등) 채널 '동영상' 페이지의 공개 데이터(ytInitialData)로 대체한다.
- 제목 키워드(카테고리 허용어)로 거르고, 금지어(품질평가·축산물품질평가원·축평원 등 기관명/약칭)가
  제목·채널·설명(oEmbed) 어디에라도 있으면 제외한다. 한국어 제목만 허용.
- oEmbed(HTTP 200)로 실제 공개 영상임을 확인하고 공식 썸네일(i.ytimg.com, HTTP 200)도 확인한다.
- 카테고리별 채널당 최신 통과 영상 1개 → 최신순 상위 MAX_PER_CAT(4)개 → 탭별 최대 12개.
- 통과 영상이 너무 적거나 네트워크 오류면 기존 JSON을 덮어쓰지 않고 0으로 종료한다(앱은 기본값 유지).
"""
from __future__ import annotations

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
UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36"
)
MAX_PER_CAT = 4
MIN_PER_CAT = 2
MIN_TAB = 6
CANDIDATES = 20  # 채널당 살펴볼 최신 영상 수

# 금지어: 품질평가·축산물품질평가원·축평원 등 기관명/약칭 — 제목·채널·설명에 있으면 제외
BANNED = re.compile(
    r"품질평가|축산물품질평가원|축평원|축과원|국립축산과학원|농촌진흥청|농사로|농림축산식품부|"
    r"한국농촌경제연구원|KREI|종축개량협회|한우자조금|축산자조금|농협|축산물공판장|"
    r"가축위생|동물위생|농업기술센터|공공기관|지원센터|특별자치도|시청|군청|구청|도청|"
    r"축산물품질|등급판정사|평가사",
    re.I,
)

# 카테고리별 제목 허용어 (제목에 이 중 하나라도 있어야 한다)
ALLOW = {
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
NON_CATTLE = re.compile(r"돼지|삼겹살|한돈|닭|양계|계란|염소|흑염소|양고기|오리|젖소|낙농|우유", re.I)
CATTLE = re.compile(r"한우|소고기|쇠고기|비육우|거세우|암소|송아지|번식우", re.I)
BEEFISH = re.compile(
    r"한우|소고기|쇠고기|소\s?고기|등심|채끝|안심|설도|우둔|양지|사태|갈비|부채살|살치살|제비추리|"
    r"토시살|치마살|업진살|앞다리|뒷다리|특수부위|원육|등급|마블링|육질|정육|고기|스테이크|육회|"
    r"수육|국거리|곰탕|안창살|꽃등심",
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
PLANT = re.compile(r"무\s?스테이크|두부|버섯|양배추|연어|참치|콩|채소|샐러드|감자|고구마", re.I)
TAB_CATS = {
    "farm": ("breed", "market", "smart"),
    "consume": ("cut", "cook", "value"),
}
CAT_TAB = {c: t for t, cs in TAB_CATS.items() for c in cs}

# 카테고리별 채널 풀: (표시 이름, channel_id) — 공익기관·방송사 채널은 넣지 않는다.
POOLS = {
    "breed": [
        ("슬기로운 한우생활", "UCSur9_F3v3k3mOKDAv8jxVw"),
        ("소앤소", "UCcs7DIFpID9RNDRcKiOcAmg"),
        ("늘찬목장", "UCiQsnYW3WaasLXnBpiSCylg"),
        ("오종열 축산TV", "UCmiM_JX2mTX0J6G7Ocr1zDQ"),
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
    ],
}

TABS = {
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
    blob = " ".join([title, author or "", description or ""])
    if BANNED.search(blob):
        return False
    if JUNK.search(title) or EXTRA_BLOCK.search(title):
        return False
    tab = CAT_TAB[cat]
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
        if cat == "cut" and not BEEF_CUTS.search(title):
            return False
        if cat == "cook" and not (BEEF_CUTS.search(title) or re.search(r"스테이크|고기|구이", title)):
            return False
        if cat == "value" and not (BEEF_CUTS.search(title) or re.search(r"고기|정육", title)):
            return False
    scores = {c: len(ALLOW[c].findall(title)) for c in TAB_CATS[tab]}
    if scores[cat] == 0:
        return False
    # 다른 카테고리 키워드가 더 많이 맞으면 그 카테고리로 보낸다
    return scores[cat] >= max(scores.values())


def load_existing() -> dict:
    if not OUT.exists():
        return {}
    try:
        return json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        return {}


def main() -> int:
    existing = load_existing()
    old_by_cat: dict[str, list[dict]] = {}
    old_by_ch: dict[str, list[dict]] = {}
    for tab_key, tab in (existing.get("tabs") or {}).items():
        for it in (tab.get("items") or []):
            if isinstance(it, dict) and it.get("cat") and it.get("id") and it.get("url"):
                old_by_cat.setdefault(str(it["cat"]), []).append(it)
                if it.get("chId"):
                    old_by_ch.setdefault(str(it["chId"]), []).append(it)

    channel_cache: dict[str, list[dict] | None] = {}
    channel_errors: dict[str, str] = {}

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

    now = dt.datetime.now(KST).replace(microsecond=0)
    new_by_cat: dict[str, list[dict]] = {}
    used_in_tab: dict[str, set[str]] = {}
    for tab_key, tab in TABS.items():
        used = used_in_tab.setdefault(tab_key, set())
        for catdef in tab["categories"]:
            cat = catdef["key"]
            pool = POOLS.get(cat, [])
            picked: list[dict] = []
            seen_ids: set[str] = set()
            seen_titles: set[str] = set()
            for ch_name, ch_id in pool:
                vids = videos_for(ch_id)
                found = False
                if vids:
                    vids_sorted = sorted(
                        vids,
                        key=lambda v: (v.get("age") is None, v.get("age") if v.get("age") is not None else 9e9),
                    )
                    for v in vids_sorted[:CANDIDATES]:
                        vid = v.get("id")
                        if not vid or vid in seen_ids or vid in used:
                            continue
                        if not acceptable(cat, v.get("title", "")):
                            continue
                        oe = oembed(vid)
                        if not oe:
                            continue
                        real_title = unicodedata.normalize("NFC", str(oe.get("title") or v.get("title") or "")).strip()
                        author = str(oe.get("author_name") or ch_name or "").strip()
                        if not acceptable(cat, real_title, author):
                            continue
                        if not thumbnail_ok(vid):
                            continue
                        if real_title in seen_titles:
                            continue
                        age = v.get("age")
                        published = (
                            (now - dt.timedelta(hours=float(age))).date().isoformat()
                            if age is not None
                            else now.date().isoformat()
                        )
                        picked.append(
                            {
                                "id": vid,
                                "cat": cat,
                                "chId": ch_id,
                                "title": real_title,
                                "ch": author or ch_name,
                                "url": "https://www.youtube.com/watch?v=" + vid,
                                "thumb": "https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg",
                                "published": published,
                                "age": age,
                            }
                        )
                        seen_ids.add(vid)
                        seen_titles.add(real_title)
                        found = True
                        break  # 채널당 최신 통과 영상 1개
                    time.sleep(0.2)
                if not found:
                    # 피드 일시 오류·새 통과 영상 없음 → 이 채널이 지난번에 내보낸 항목을 그대로 유지
                    prev = [x for x in old_by_ch.get(ch_id, []) if x.get("cat") == cat and x.get("id") not in used and x.get("id") not in seen_ids]
                    if prev:
                        keep = dict(prev[0])
                        keep["cat"] = cat
                        keep["chId"] = ch_id
                        pd = str(keep.get("published") or "")
                        try:
                            when = dt.datetime.strptime(pd, "%Y-%m-%d").replace(tzinfo=KST)
                            keep["age"] = max(0.0, (now - when).total_seconds() / 3600.0)
                        except Exception:
                            keep["age"] = None
                        picked.append(keep)
                        seen_ids.add(keep.get("id"))
                        seen_titles.add(keep.get("title", ""))
            picked.sort(key=lambda x: (x.get("age") is None, x.get("age") if x.get("age") is not None else 9e9))
            items = picked[:MAX_PER_CAT]
            if len(items) < MIN_PER_CAT:
                old = [x for x in old_by_cat.get(cat, []) if x.get("id") not in used]
                if old:
                    log(f"[warn] {cat}: 통과 영상 {len(items)}개(<{MIN_PER_CAT}) → 기존 항목 {len(old)}개 유지")
                    items = old
            for it in items:
                if it.get("id"):
                    used.add(it["id"])
            new_by_cat[cat] = items

    tabs_out: dict[str, dict] = {}
    total = 0
    for tab_key, tab in TABS.items():
        items: list[dict] = []
        for cat in tab["categories"]:
            items.extend(new_by_cat.get(cat["key"], []))
        total += len(items)
        tabs_out[tab_key] = {
            "key": tab_key,
            "label": tab["label"],
            "categories": tab["categories"],
            "items": items,
        }

    if total < MIN_TAB:
        log(f"[warn] 통과 영상 {total}개(<{MIN_TAB}) → 기존 curated-videos.json 유지")
        for cid, err in list(channel_errors.items())[:10]:
            log(f"  - {cid}: {err}")
        return 0

    for tab in tabs_out.values():
        for it in tab["items"]:
            it.pop("age", None)
            if not it.get("published"):
                it["published"] = now.date().isoformat()

    payload = {
        "schemaVersion": 1,
        "updatedAt": now.isoformat(),
        "source": "YouTube 공개 피드 자동 갱신 (videos.xml/채널 페이지 · oEmbed 200 · 썸네일 200 확인)",
        "rule": "카테고리 키워드 통과 · 금지어(품질평가·축산물품질평가원·축평원 등 기관명/약칭) 제외 · 한국어 영상만",
        "count": total,
        "tabs": tabs_out,
    }
    old_text = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
    new_text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    # updatedAt 말고 내용이 바뀐 게 없으면 파일을 그대로 둔다(불필요한 커밋 방지)
    if old_text and _same_items(old_text, payload):
        log("변경 없음: 기존 curated-videos.json 유지")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(new_text, encoding="utf-8")
    try:
        OUT_PUBLIC.parent.mkdir(parents=True, exist_ok=True)
        OUT_PUBLIC.write_text(new_text, encoding="utf-8")
    except Exception as e:
        log(f"[warn] public 사본 쓰기 실패: {e}")
    log(f"SUCCESS: {total} videos → {OUT}")
    for tab_key, tab in tabs_out.items():
        for it in tab["items"]:
            log(f"  - [{tab_key}/{it['cat']}] [{it['ch']}] {it['title'][:64]} ({it['id']})")
    if channel_errors:
        log(f"warn: {len(channel_errors)} channel errors")
        for cid, err in list(channel_errors.items())[:8]:
            log(f"  - {cid}: {err}")
    return 0


def _same_items(old_text: str, payload: dict) -> bool:
    try:
        old = json.loads(old_text)
    except Exception:
        return False
    if old.get("schemaVersion") != payload.get("schemaVersion"):
        return False
    ot, nt = old.get("tabs") or {}, payload.get("tabs") or {}
    if set(ot.keys()) != set(nt.keys()):
        return False
    for k in nt:
        oi = [(x.get("id"), x.get("cat"), x.get("title"), x.get("ch"), x.get("chId")) for x in (ot[k].get("items") or [])]
        ni = [(x.get("id"), x.get("cat"), x.get("title"), x.get("ch"), x.get("chId")) for x in (nt[k].get("items") or [])]
        if oi != ni:
            return False
        if (ot[k].get("categories") or []) != (nt[k].get("categories") or []):
            return False
    return True


if __name__ == "__main__":
    sys.exit(main())
