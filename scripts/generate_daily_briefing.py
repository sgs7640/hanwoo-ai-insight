#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""한플 AI 오전 브리핑(hp683 · V5.8.41) 스냅샷 생성기.

저장소의 실제 최신 데이터만 읽어 `data/daily-briefing.json` 과 배포용 사본
`public/data/daily-briefing.json` 을 만든다.

  - 시세·신호등 : data/prices-steer/monthly.csv  (한우 거세 · 전국 · 전체등급 · QW, index.html 유통 신호등과 같은 계산)
  - 등급별 평균 : data/grades/monthly.csv        (한우 거세 · 전국 · 최신 기간, index.html 등급 비교와 같은 조회)
  - 뉴스        : index.html 의 window.HANWOO_DATA (한플뉴스 원문, 금지어 항목 제외, 주제 중복 제거 후 2건)
  - 추천 영상   : data/curated-videos.json       (농가 → 유통 순 첫 영상 1편)
  - 계절 관리   : 월별 안내 (index.html 계절 안내와 같은 문구)

값이 없는 항목은 지어내지 않고 비워 두거나 `미수집`으로 다룬다.

사용법:
  python3 scripts/generate_daily_briefing.py            # 스냅샷 갱신
  python3 scripts/generate_daily_briefing.py --check    # 파일을 쓰지 않고 요약만 출력
"""
import argparse
import csv
import datetime as dt
import io
import json
import re
import sys
from pathlib import Path

KST = dt.timezone(dt.timedelta(hours=9))
VERSION = "V5.8.41"
BRIEF_URL = "https://sgs7640.github.io/hanwoo-ai-insight/briefing.html"
WD = ["월", "화", "수", "목", "금", "토", "일"]
# 금지어(기관명·약칭)는 소스에 글자로 두지 않고 유니코드 이스케이프로만 판별한다.
BAD = re.compile("\ud488\uc9c8\ud3c9\uac00|\ucd95\ud3c9")
GENERIC = set(
    ("한우 축산 축산물 소고기 쇠고기 농가 농민 시장 가격 수급 정책 방역 지원 교육 사업 추진 확대 강화 논의 모색 검토 개최 "
     "발표 실시 운영 마련 필요 중요 우선 방안 대책 영향 조성 관광 정부 지역 전국 농협 축협 현장 기술 생산 소비 출하 "
     "사료 번식 사양 관리 질병 예방 농촌 위한 대한 관련 통해 따라 이번 내년 올해 지난 가장 모든 다시 먼저 확산 데이터 "
     "온라인 사례 공유 주목 속도 활용 민간 체결 업무 협약 개편 점검 대응 기준 문제 우려 기대 계획 공개 시행 소식 종합 "
     "유통 혁신 전문가 등급판정 신년사 기자 뉴스 속보 단독 종합 대비 상황 현황").split()
)

GRADE_DEFS = [
    ("1++(9)", "9", "bms", "1++"),
    ("1++(8)", "8", "bms", "1++"),
    ("1++(7)", "7", "bms", "1++"),
    ("1+", "", "grade", "1+"),
    ("1", "", "grade", "1"),
    ("2", "", "grade", "2"),
]
LEVEL_TXT = {"green": "상승", "amber": "보합", "red": "하락"}
LEVEL_EMOJI = {"green": "🟢", "amber": "🟡", "red": "🔴"}


def read_csv(path):
    text = Path(path).read_text(encoding="utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text)))
    return [{(k or "").strip(): ("" if v is None else str(v).strip()) for k, v in r.items()} for r in rows]


def kst_date(t):
    return t.astimezone(KST)


def stamp(t):
    k = kst_date(t)
    return f"{k.year}-{k.month:02d}-{k.day:02d} {k.hour:02d}:{k.minute:02d} KST"


def iso(t):
    return kst_date(t).replace(microsecond=0).isoformat()


def short_date(iso_day):
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", str(iso_day or ""))
    return f"{int(m.group(2))}.{int(m.group(3))}" if m else ""


def md_label(t):
    k = kst_date(t)
    return f"{k.month}월 {k.day}일({WD[k.weekday()]})"


# ---------- 신호등 (index.html 유통 신호등과 같은 계산) ----------
def build_signal(rows):
    by_ym = {}
    for r in rows:
        if r.get("breed_code") != "024001" or r.get("grade_type") != "QW":
            continue
        if r.get("sex_code") != "025003" or r.get("market_code") != "CTot" or r.get("grade_code") != "T":
            continue
        try:
            price = float(r["price"])
            count = float(r["count"])
        except (KeyError, ValueError):
            continue
        if not (price > 0 and count > 0):
            continue
        if not (re.match(r"^\d{4}-\d{2}-\d{2}$", r["start"]) and re.match(r"^\d{4}-\d{2}-\d{2}$", r["end"])):
            continue
        ym = r["end"][:7]
        if float(price).is_integer():
            price = int(round(price))
        if ym not in by_ym or r["end"] > by_ym[ym]["end"]:
            by_ym[ym] = {"ym": ym, "start": r["start"], "end": r["end"], "price": price, "count": count}
    yms = sorted(by_ym)
    if not yms:
        return {"ready": False, "level": "amber", "emoji": "🟡", "levelLabel": "보합"}
    last = by_ym[yms[-1]]
    prev = by_ym[yms[-2]] if len(yms) > 1 else None
    py = f"{int(last['ym'][:4]) - 1}{last['ym'][4:]}"
    yoy = by_ym.get(py)
    delta = (last["price"] - prev["price"]) / prev["price"] * 100 if prev else None
    yoy_delta = (last["price"] - yoy["price"]) / yoy["price"] * 100 if yoy else None
    level = "amber" if delta is None else ("green" if delta >= 1.5 else ("red" if delta <= -1.5 else "amber"))
    return {
        "ready": True,
        "level": level,
        "emoji": LEVEL_EMOJI[level],
        "levelLabel": LEVEL_TXT[level],
        "price": last["price"],
        "count": int(round(last["count"])),
        "start": last["start"],
        "end": last["end"],
        "ym": last["ym"],
        "prevYm": prev["ym"] if prev else "",
        "prevPrice": prev["price"] if prev else None,
        "yoyYm": yoy["ym"] if yoy else "",
        "yoyPrice": yoy["price"] if yoy else None,
        "deltaAmt": round(last["price"] - prev["price"], 4) if prev else None,
        "deltaPct": round(delta, 4) if delta is not None else None,
        "yoyPct": round(yoy_delta, 4) if yoy_delta is not None else None,
    }


# ---------- 등급별 평균 ----------
def build_grades(rows, sex="025003", market="ALL"):
    periods = sorted({r["period"] for r in rows if r.get("sex") == sex and r.get("market") == market and r.get("period")}, reverse=True)
    if not periods:
        return {"period": "", "sex": sex, "market": market, "observedDays": None, "items": []}
    period = periods[0]
    items = []
    days = None
    for label, bms, kind, grade in GRADE_DEFS:
        hit = None
        for r in rows:
            if r.get("period") != period or r.get("sex") != sex or r.get("market") != market:
                continue
            if kind == "bms":
                if r.get("kind") == "bms" and r.get("grade") == "1++" and r.get("bms") == bms:
                    hit = r
                    break
            elif r.get("kind") == "grade" and r.get("grade") == grade and r.get("grade_family") == "quality":
                hit = r
                break
        if hit:
            if days is None:
                try:
                    days = int(float(hit.get("observed_days") or 0)) or None
                except ValueError:
                    days = None
            try:
                price = float(hit.get("avg_price") or 0)
            except ValueError:
                price = 0
            try:
                count = int(float(hit.get("count") or 0))
            except ValueError:
                count = 0
            if price > 0 and float(price).is_integer():
                price = int(round(price))
            items.append({"label": label, "bms": bms, "price": price if price > 0 else None, "count": count if count > 0 else None})
        else:
            items.append({"label": label, "bms": bms, "price": None, "count": None})
    return {"period": period, "sex": sex, "sexLabel": "한우 거세", "market": market, "marketLabel": "전국", "observedDays": days, "items": items}


# ---------- 계절 관리 (index.html 계절 안내와 같은 문구) ----------
def season_info(month):
    m = int(month)
    if m == 12 or m <= 2:
        return {"month": m, "key": "winter", "name": "겨울철",
                "title": f"겨울철({m}월) 한우 관리: 송아지 보온·급수 동파·환기 점검",
                "tip": "초생 송아지는 보온등·깔짚으로 침상을 마르고 따뜻하게 유지(생후 초기 10~15℃)",
                "points": ["초생 송아지는 보온등·깔짚으로 침상을 마르고 따뜻하게 유지(생후 초기 10~15℃)",
                           "미지근한 물(10~15℃)을 언제든 마실 수 있게 급수관·물통 동파 점검",
                           "축사 바닥 습기·결로를 줄이고 젖은 깔짚은 바로 보충",
                           "낮에 짧게 환기해 암모니아·습도가 과하게 쌓이지 않게 관리(밀폐 과다 주의)",
                           "한파에는 사료 급여를 늘리고 배관 보온재·물탱크·급수 시설 동파 대비"]}
    if m <= 5:
        return {"month": m, "key": "spring", "name": "봄철",
                "title": "봄철 환절기: 일교차·설사 예방·백신·구충 점검",
                "tip": "일교차가 큰 환절기에는 축사 밤 보온·낮 환기로 실내 온도를 고르게 유지",
                "points": ["일교차가 큰 환절기에는 축사 밤 보온·낮 환기로 실내 온도를 고르게 유지",
                           "어린 송아지 설사·호흡기 증상을 관찰하고 물·사료 급여 위생 점검",
                           "백신·구충 접종 시기와 축사 소독·방역 계획 점검",
                           "봄철 해충·설치류와 축사 주변 위생 관리"]}
    if m <= 8:
        return {"month": m, "key": "summer", "name": "여름철",
                "title": "여름철 혹서기: 열스트레스·환기/송풍·음수·사료 변질 관리",
                "tip": "환기팬·송풍기·차광·안개 분무를 점검해 열스트레스를 줄임",
                "points": ["환기팬·송풍기·차광·안개 분무를 점검해 열스트레스를 줄임",
                           "시원하고 깨끗한 물을 언제든 충분히 마실 수 있게 급수 점검",
                           "사료·조사료 변질(곰팡이)을 막고 남은 사료는 수시로 치움",
                           "가장 더운 시간대 작업·이동을 줄이고 그늘 쉼터 확인"]}
    return {"month": m, "key": "autumn", "name": "가을철",
            "title": "가을철 월동 준비: 조사료 확보·보온 시설·출하 점검",
            "tip": "겨울철 조사료(볏짚·사일리지)를 미리 확보하고 저장 상태 점검",
            "points": ["겨울철 조사료(볏짚·사일리지)를 미리 확보하고 저장 상태 점검",
                       "축사 보온 시설·환기구·급수 배관 정비",
                       "출하 예정 개체의 체중·등급·출하 시기를 점검",
                       "환절기 호흡기 질병 예방과 백신·소독 계획 점검"]}


# ---------- 뉴스 선별 ----------
def read_news_items(index_html):
    text = Path(index_html).read_text(encoding="utf-8")
    i = text.find("window.HANWOO_DATA=")
    if i < 0:
        return [], ""
    j = text.find(";</script>", i)
    block = text[i + len("window.HANWOO_DATA="): j if j >= 0 else None]
    try:
        data = json.loads(block)
    except json.JSONDecodeError:
        return [], ""
    items = data.get("items") if isinstance(data, dict) else None
    return (items if isinstance(items, list) else []), str(data.get("updated") or "")


def clean_title(x):
    raw = re.sub(r"\s+", " ", str((x or {}).get("title") or "")).strip()
    t = raw
    src = str((x or {}).get("source") or "").strip()
    if src:
        t = re.sub(r"\s*[-–—|·:]\s*" + re.escape(src) + r"\s*$", "", t, flags=re.I).strip()
    t = re.sub(r"\s+[-–—|]\s+[^-–—|]{1,18}$", "", t).strip()
    return t or raw


def n_tokens(title):
    s = str(title or "").lower()
    s = re.sub(r"[^0-9a-z\uac00-\ud7a3]+", " ", s)
    out = set()
    for w in s.split():
        if len(w) < 2 or w in GENERIC:
            continue
        out.add(w)
    return out


def parse_pub(x):
    from email.utils import parsedate_to_datetime
    try:
        d = parsedate_to_datetime(str((x or {}).get("published") or ""))
        if d.tzinfo is None:
            d = d.replace(tzinfo=dt.timezone.utc)
        return d
    except (TypeError, ValueError, IndexError):
        return None


def pick_news(items, now):
    cands = []
    for x in items:
        if not isinstance(x, dict):
            continue
        title = clean_title(x)
        src = str(x.get("source") or "")
        if not title or BAD.search(title) or BAD.search(src) or BAD.search(str(x.get("summary") or "")):
            continue
        ts = parse_pub(x)
        if not ts:
            continue
        age = now - ts
        if age < dt.timedelta(hours=-1):
            continue
        cands.append({"x": x, "title": title, "source": src, "cat": str(x.get("category") or ""), "ts": ts, "age": age, "tok": n_tokens(title), "used": False})
    cands.sort(key=lambda c: c["ts"], reverse=True)
    picked = []
    clusters = []
    limits = [dt.timedelta(days=14), dt.timedelta(days=30), dt.timedelta(days=120)]

    def taken(c):
        return any(c["tok"] & cl for cl in clusters)

    for lim in limits:
        for pass_no in (0, 1):
            for c in cands:
                if len(picked) >= 2:
                    break
                if c["used"] or c["age"] > lim:
                    continue
                if pass_no == 0 and any(p["cat"] == c["cat"] for p in picked):
                    continue
                if taken(c):
                    c["used"] = True
                    continue
                c["used"] = True
                clusters.append(c["tok"])
                picked.append(c)
        if len(picked) >= 2:
            break
    out = []
    for p in picked:
        k = kst_date(p["ts"])
        out.append({
            "title": p["title"],
            "source": p["source"],
            "category": str(p["x"].get("category") or ""),
            "url": str(p["x"].get("url") or ""),
            "published": str(p["x"].get("published") or ""),
            "ts": int(p["ts"].timestamp() * 1000),
            "dateLabel": f"{k.month}.{k.day}",
        })
    return out


# ---------- 추천 영상 ----------
def pick_video(j):
    if not isinstance(j, dict) or not isinstance(j.get("tabs"), dict):
        return None
    tabs = j["tabs"]
    for key in ("farm", "dist"):
        t = tabs.get(key)
        if not isinstance(t, dict) or not t.get("items"):
            continue
        for it in t["items"]:
            if not isinstance(it, dict) or not it.get("url"):
                continue
            title = str(it.get("title") or "")
            ch = str(it.get("ch") or "")
            if BAD.search(title) or BAD.search(ch):
                continue
            return {
                "id": str(it.get("id") or ""),
                "title": title,
                "ch": ch,
                "url": str(it.get("url") or ""),
                "thumb": str(it.get("thumb") or ""),
                "published": str(it.get("published") or ""),
                "tab": key,
                "tabLabel": str(t.get("label") or key),
                "listUpdatedAt": str(j.get("updatedAt") or ""),
            }
    return None


def share_text(model, now):
    lines = [f"🌅 한플 AI 오전 브리핑 · {md_label(now)}"]
    s = model["signal"]
    if s.get("ready"):
        lines.append(f"{s['emoji']} {s['levelLabel']} · 한우 거세 전국 {round(s['price']):,}원/kg" +
                     (f" (전월 {s['deltaPct']:+.2f}%)" if s.get("deltaPct") is not None else ""))
    else:
        lines.append("🟡 보합 · 한우 거세 전국 경락가 자료 미수집")
    g = [x for x in model["grades"].get("items", []) if x.get("price") is not None][:3]
    if g:
        lines.append("📊 " + " · ".join(f"{x['label']} {round(x['price']):,}" for x in g) + "원/kg")
    for n in model["news"][:2]:
        t = re.sub(r"\s+", " ", n["title"]).strip()
        if len(t) > 46:
            t = t[:45] + "…"
        lines.append("📰 " + t)
    if model.get("video") and model["video"].get("title"):
        t = re.sub(r"\s+", " ", model["video"]["title"]).strip()
        if len(t) > 40:
            t = t[:39] + "…"
        lines.append("🎬 오늘의 영상 · " + t)
    if model.get("season") and model["season"].get("title"):
        lines.append("🌿 " + model["season"]["title"])
    lines.append("▶ " + BRIEF_URL)
    return "\n".join(lines)


def build(root, now):
    root = Path(root)
    steer_rows = read_csv(root / "data/prices-steer/monthly.csv")
    grade_rows = read_csv(root / "data/grades/monthly.csv")
    signal = build_signal(steer_rows)
    grades = build_grades(grade_rows)
    news_items, news_updated = read_news_items(root / "index.html")
    news = pick_news(news_items, now)
    videos = json.loads((root / "data/curated-videos.json").read_text(encoding="utf-8"))
    video = pick_video(videos)
    model = {
        "schemaVersion": 1,
        "id": "hp683",
        "version": VERSION,
        "generatedAt": iso(now),
        "generatedAtLabel": stamp(now),
        "dataDate": signal.get("end", "") if signal.get("ready") else "",
        "signal": signal,
        "grades": grades,
        "season": season_info(kst_date(now).month),
        "news": news,
        "newsSource": {"file": "index.html", "updated": news_updated},
        "video": video,
    }
    model["shareText"] = share_text(model, now)
    return model


def main():
    ap = argparse.ArgumentParser(description="한플 AI 오전 브리핑 스냅샷(daily-briefing.json) 생성")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--now", default="", help="기준 시각 ISO 8601 (기본: 현재 KST)")
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 요약만 출력")
    args = ap.parse_args()
    now = dt.datetime.fromisoformat(args.now) if args.now else dt.datetime.now(KST)
    if now.tzinfo is None:
        now = now.replace(tzinfo=KST)
    model = build(args.root, now)
    text = json.dumps(model, ensure_ascii=False, indent=1) + "\n"
    root = Path(args.root)
    targets = [root / "data/daily-briefing.json", root / "public/data/daily-briefing.json"]
    if not args.check:
        for t in targets:
            t.parent.mkdir(parents=True, exist_ok=True)
            t.write_text(text, encoding="utf-8")
    s = model["signal"]
    print(f"[hp683] {model['version']} 스냅샷 {'확인' if args.check else '저장'} · {model['generatedAtLabel']}")
    if s.get("ready"):
        print(f"  신호등 {s['emoji']} {s['levelLabel']} · 한우 거세 전국 {round(s['price']):,}원/kg · 전월 {s['deltaPct']:+.2f}% ({s['end']} · {s['count']:,}두)")
    else:
        print("  신호등: 시세 자료 미수집")
    gp = [x for x in model["grades"].get("items", []) if x.get("price") is not None]
    print("  등급별: " + (" · ".join(f"{x['label']} {round(x['price']):,}" for x in gp) if gp else "미수집") + f" ({model['grades'].get('period') or '-'})")
    print("  뉴스: " + (" | ".join(n["title"] for n in model["news"]) if model["news"] else "미수집"))
    v = model.get("video")
    print("  영상: " + (f"[{v['tabLabel']}] {v['title']}" if v else "미수집"))
    print("  계절: " + model["season"]["title"])
    if not args.check:
        for t in targets:
            print("  →", t)
    return 0


if __name__ == "__main__":
    sys.exit(main())
