#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""한우플러스 AI 전문보고서 · 농가 진단 리포트(farm-report.html, V5.8.82) 실시간 시세 스냅샷 생성기.

저장소의 실제 최신 자료만 읽어 `data/farm-report-live.json` 과 배포용 사본
`public/data/farm-report-live.json` 을 만든다. 값이 없으면 지어내지 않고 비운다.

  - 최신 일별 경락단가 : data/prices-steer/daily.csv (한우 거세 · 전국 · 평균 T · QW, start==end)
                         + 전주 같은 요일(기준일-7일) 대비 %
  - 이번 달 월평균      : data/prices-steer/monthly.csv (같은 조건, 월별 마지막 누적행)
  - 연평균              : 위 월별 마지막 행을 거래두수로 가중평균 (전년 같은 기간과 비교)
  - 한우 전체 참고      : data/prices/monthly.csv (암소) + 거세 월평균 → 거래두수 가중평균
  - 배합사료 가격       : data/prices/feed-prices.json (다봄 공식 월별)
  - 2027년 전망         : 한육우 관측 2026년 12월호 (index.html 한우 시황 카드와 같은 값 · 전망치)

계산식은 index.html 의 시세온도계(dayPriceMap · ytdPctOf)와 scripts/generate_daily_briefing.py 의
신호등 계산과 같다.

사용법:
  python3 scripts/build_farm_report_live.py           # 스냅샷 갱신 (data/ + public/data/)
  python3 scripts/build_farm_report_live.py --check   # 파일을 쓰지 않고 요약만 출력
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import math
import sys
from pathlib import Path

KST = dt.timezone(dt.timedelta(hours=9))
VERSION = "V5.8.82"
ROOT = Path(__file__).resolve().parent.parent
OUT_LOCAL = ROOT / "data" / "farm-report-live.json"
OUT_PUBLIC = ROOT / "public" / "data" / "farm-report-live.json"

STEER_DAILY = "data/prices-steer/daily.csv"
STEER_MONTHLY = "data/prices-steer/monthly.csv"
COW_MONTHLY = "data/prices/monthly.csv"
FEED = "data/prices/feed-prices.json"

# 한육우 관측 2026년 12월호 (KREI · index.html 한우 시황 카드와 동일값). 전망치이며 확정값이 아니다.
OUTLOOK = {
    "year": "2027",
    "price": 24500,
    "quarter3": 26000,
    "slaughterHead": 829000,
    "slaughterChangePct": -4.1,
    "source": "한육우 관측 2026년 12월호 (한국농촌경제연구원)",
    "forecast": True,
    "note": "전망치 · 확정된 값 아님",
}


def read_csv(rel: str) -> list[dict[str, str]]:
    path = ROOT / rel
    if not path.is_file():
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def fnum(v) -> float | None:
    try:
        x = float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def day_num(d: str) -> dt.date | None:
    try:
        return dt.date.fromisoformat(d)
    except (TypeError, ValueError):
        return None


def pct(cur: float | None, prev: float | None) -> float | None:
    if cur is None or prev in (None, 0):
        return None
    return round((cur / prev - 1) * 100, 2)


def build_daily(rows: list[dict[str, str]]) -> dict:
    acc: dict[str, list[float]] = {}
    for r in rows:
        if r.get("breed_code") != "024001" or r.get("grade_type") != "QW":
            continue
        if r.get("sex_code") != "025003" or r.get("market_code") != "CTot" or r.get("grade_code") != "T":
            continue
        if not r.get("start") or r.get("start") != r.get("end"):
            continue
        price, count = fnum(r.get("price")), fnum(r.get("count"))
        if not (price and price > 0 and count and count > 0):
            continue
        if not day_num(r["end"]):
            continue
        a = acc.setdefault(r["end"], [0.0, 0.0])
        a[0] += price * count
        a[1] += count
    if not acc:
        return {"ready": False}
    prices = {d: (s / c if c else None) for d, (s, c) in acc.items()}
    latest = max(prices)
    cur = prices[latest]
    prev_day = (dt.date.fromisoformat(latest) - dt.timedelta(days=7)).isoformat()
    prev = prices.get(prev_day)
    return {
        "ready": cur is not None,
        "date": latest,
        "price": int(round(cur)) if cur is not None else None,
        "count": int(round(acc[latest][1])),
        "prevDate": prev_day,
        "prevPrice": int(round(prev)) if prev is not None else None,
        "pct": pct(cur, prev),
        "label": "한우 거세 전국 평균",
    }


def monthly_series(rows: list[dict[str, str]], sex: str = "025003") -> list[dict]:
    by_ym: dict[str, dict] = {}
    for r in rows:
        if r.get("breed_code") != "024001" or r.get("grade_type") != "QW":
            continue
        if r.get("sex_code") != sex or r.get("market_code") != "CTot" or r.get("grade_code") != "T":
            continue
        price, count = fnum(r.get("price")), fnum(r.get("count"))
        if not (price and price > 0 and count and count > 0):
            continue
        start, end = r.get("start", ""), r.get("end", "")
        if len(start) != 10 or len(end) != 10:
            continue
        ym = start[:7]
        if ym not in by_ym or end > by_ym[ym]["end"]:
            by_ym[ym] = {"ym": ym, "start": start, "end": end, "price": price, "count": count}
    return [by_ym[k] for k in sorted(by_ym)]


def build_monthly(series: list[dict]) -> dict:
    if not series:
        return {"ready": False}
    last = series[-1]
    prev = series[-2] if len(series) > 1 else None
    return {
        "ready": True,
        "ym": last["ym"],
        "start": last["start"],
        "end": last["end"],
        "price": int(round(last["price"])),
        "count": int(round(last["count"])),
        "prevYm": prev["ym"] if prev else None,
        "prevPrice": int(round(prev["price"])) if prev else None,
        "pct": pct(last["price"], prev["price"] if prev else None),
    }


def build_yearly(series: list[dict]) -> dict:
    if not series:
        return {"ready": False}
    cur_y = series[-1]["ym"][:4]
    cur = [r for r in series if r["ym"].startswith(cur_y)]
    prev_y = str(int(cur_y) - 1)
    prev_all = [r for r in series if r["ym"].startswith(prev_y)]
    months = {r["ym"][5:7] for r in cur}
    prev = [r for r in prev_all if r["ym"][5:7] in months]

    def wavg(items: list[dict]) -> float | None:
        s = sum(r["price"] * r["count"] for r in items)
        c = sum(r["count"] for r in items)
        return s / c if c > 0 else None

    a, b = wavg(cur), wavg(prev)
    return {
        "ready": a is not None,
        "year": cur_y,
        "months": len(cur),
        "price": int(round(a)) if a is not None else None,
        "count": int(round(sum(r["count"] for r in cur))),
        "prevYear": prev_y,
        "prevMonths": len(prev),
        "prevPrice": int(round(b)) if b is not None else None,
        "pct": pct(a, b) if len(prev) == len(cur) and len(prev) > 0 else None,
    }


def build_combined(steer: list[dict], cow: list[dict]) -> dict:
    if not steer:
        return {"ready": False}
    ym = steer[-1]["ym"]
    sr = steer[-1]
    cr = next((r for r in reversed(cow) if r["ym"] == ym), None)
    if not cr:
        return {"ready": False}
    won = sr["price"] * sr["count"] + cr["price"] * cr["count"]
    cnt = sr["count"] + cr["count"]
    return {
        "ready": cnt > 0,
        "ym": ym,
        "price": int(round(won / cnt)) if cnt else None,
        "count": int(round(cnt)),
        "steerPrice": int(round(sr["price"])),
        "cowPrice": int(round(cr["price"])),
        "steerCount": int(round(sr["count"])),
        "cowCount": int(round(cr["count"])),
    }


def build_feed() -> dict:
    path = ROOT / FEED
    if not path.is_file():
        return {"ready": False}
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"ready": False}
    months = [m for m in (d.get("monthly") or []) if isinstance(m, dict) and m.get("ym") and fnum(m.get("price"))]
    if not months:
        return {"ready": False}
    months.sort(key=lambda m: str(m["ym"]))
    last = months[-1]
    prev = months[-2] if len(months) > 1 else None
    return {
        "ready": True,
        "ym": str(last["ym"]),
        "price": fnum(last["price"]),
        "unit": d.get("unit") or "원/kg",
        "item": d.get("item") or "소 배합사료 사료가격(금액)",
        "source": "축산유통정보 다봄 공식",
        "prevYm": str(prev["ym"]) if prev else None,
        "prevPrice": fnum(prev["price"]) if prev else None,
        "pct": pct(fnum(last["price"]), fnum(prev["price"]) if prev else None),
        "fetchedAt": d.get("fetchedAt"),
    }


def build() -> dict:
    steer_daily = build_daily(read_csv(STEER_DAILY))
    steer_series = monthly_series(read_csv(STEER_MONTHLY), "025003")
    cow_series = monthly_series(read_csv(COW_MONTHLY), "025001")
    data = {
        "schema": 1,
        "version": VERSION,
        "generatedAt": dt.datetime.now(KST).replace(microsecond=0).isoformat(),
        "sources": {
            "daily": STEER_DAILY,
            "monthly": STEER_MONTHLY,
            "cowMonthly": COW_MONTHLY,
            "feed": FEED,
        },
        "daily": steer_daily,
        "monthly": build_monthly(steer_series),
        "yearly": build_yearly(steer_series),
        "combined": build_combined(steer_series, cow_series),
        "feed": build_feed(),
        "outlook": OUTLOOK,
    }
    return data


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 요약만 출력")
    args = ap.parse_args()
    data = build()
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if args.check:
        print(text)
        return 0
    for out in (OUT_LOCAL, OUT_PUBLIC):
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
    d, m, y, c, f = data["daily"], data["monthly"], data["yearly"], data["combined"], data["feed"]
    print(
        f"farm-report-live.json: daily {d.get('price')} ({d.get('date')}, {d.get('pct')}%) · "
        f"monthly {m.get('price')} ({m.get('ym')}, {m.get('pct')}%) · "
        f"yearly {y.get('price')} ({y.get('year')}, {y.get('pct')}%) · "
        f"combined {c.get('price')} ({c.get('count')}두) · feed {f.get('price')} ({f.get('ym')})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
