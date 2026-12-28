"""종목 화면(stocks.json)의 주가와, 주가로 계산되는 값을 새 종가로 바꿉니다.

- 바꾸는 것: 주가·등락, 시가총액·EV, 배수(PER·PSR·PBR·PEG·P/FCF), 종가 기준일.
- 그대로 두는 것: 컨센서스·실적·대차대조표·공매도·목표가·뉴스 등 사람이나 다른 수집이 넣은 값.
- 배수는 출처(StockAnalysis)가 낸 값을 '기준'으로 저장해 두고, 기준 주가 대비 새 종가 비율만큼 다시 계산합니다.
  (분모인 실적·장부가는 그대로이므로 배수는 주가에 비례합니다. 반올림이 쌓이지 않게 매번 기준에서 계산합니다.)
- 종가를 받지 못하거나 값이 이상하면 직전 값을 그대로 둡니다.
"""
import csv, datetime as dt, io, json, os, sys, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (macro-dashboard)", "Accept": "*/*"}
MULT_KEYS = ("pe_ttm", "pe_fwd", "ps", "ps_fwd", "pb", "peg", "p_fcf")
KST = dt.timezone(dt.timedelta(hours=9))


def get(url, headers=UA, timeout=30):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def stooq(sym):
    d2 = dt.date.today(); d1 = d2 - dt.timedelta(days=20)
    url = f"https://stooq.com/q/d/l/?s={sym.lower()}.us&i=d&d1={d1:%Y%m%d}&d2={d2:%Y%m%d}"
    rows = []
    for r in csv.DictReader(io.StringIO(get(url))):
        try:
            rows.append((r["Date"], float(r["Close"])))
        except (KeyError, ValueError, TypeError):
            continue
    return sorted(rows), "Stooq"


def nasdaq(sym):
    d2 = dt.date.today(); d1 = d2 - dt.timedelta(days=20)
    url = (f"https://api.nasdaq.com/api/quote/{sym.upper()}/historical?assetclass=stocks"
           f"&fromdate={d1:%Y-%m-%d}&todate={d2:%Y-%m-%d}&limit=30")
    h = dict(UA); h.update({"Accept": "application/json", "Origin": "https://www.nasdaq.com", "Referer": "https://www.nasdaq.com/"})
    j = json.loads(get(url, h))
    rows = []
    for r in ((j.get("data") or {}).get("tradesTable") or {}).get("rows") or []:
        try:
            m, d, y = r["date"].split("/")
            rows.append((f"{y}-{m}-{d}", float(str(r["close"]).replace("$", "").replace(",", ""))))
        except (KeyError, ValueError):
            continue
    return sorted(rows), "Nasdaq"


DIAG = {}  # 출처별 최신 종가 날짜 (로그용)


def closes(sym):
    """두 출처를 모두 물어 가장 최근 날짜까지 있는 쪽을 씁니다 (출처마다 반영 시각이 달라서)."""
    errs, best = [], None
    for fn in (stooq, nasdaq):
        try:
            rows, src = fn(sym)
            DIAG.setdefault(sym, []).append(f"{src} {rows[-1][0] if rows else '자료 없음'}")
            if len(rows) >= 2:
                if best is None or rows[-1][0] > best[0][-1][0]:
                    best = (rows, src)
                continue
            errs.append(f"{fn.__name__}: 자료 {len(rows)}건")
        except Exception as e:  # noqa: BLE001
            DIAG.setdefault(sym, []).append(f"{fn.__name__} 실패")
            errs.append(f"{fn.__name__}: {e}")
    if best:
        return best
    raise RuntimeError("; ".join(errs))


def note(date_s):
    d = dt.date.fromisoformat(date_s)
    return f"{d:%b} {d.day}, {d.year}"


def prev_date(t):
    """저장된 종가의 날짜 (close_date가 없으면 close_note에서 읽음)."""
    p = t.get("price") or {}
    if p.get("close_date"):
        return p["close_date"]
    try:
        return dt.datetime.strptime(" ".join(str(p.get("close_note", "")).replace(",", "").split()[:3]), "%b %d %Y").date().isoformat()
    except ValueError:
        return "0000-00-00"


def update(t, rows, src, log):
    sym = t.get("symbol")
    p = t.setdefault("price", {})
    last_d, last_c = rows[-1]
    prev_c = rows[-2][1]
    if last_d <= prev_date(t) and p.get("src"):
        return False  # 이미 반영한 종가
    if last_d < prev_date(t):
        log.append(f"{sym}: 받은 종가({last_d})가 저장된 것보다 오래돼 그대로 둠"); return False
    old = p.get("value")
    if not (last_c > 0 and prev_c > 0) or (old and abs(last_c / old - 1) > 0.6):
        log.append(f"{sym}: 값이 이상해 그대로 둠 ({old} → {last_c})"); return False
    base = t.get("price_base")
    if not base or base.get("price") is None:
        base = {"price": old, "close_note": p.get("close_note"),
                "market_cap": t.get("market_cap"), "enterprise_value": t.get("enterprise_value"),
                "multiples": {k: (t.get("multiples") or {}).get(k) for k in MULT_KEYS},
                "note": "출처가 낸 주가와 배수. 새 종가는 이 값 대비 비율로 다시 계산합니다."}
        t["price_base"] = base
    f = last_c / base["price"]
    m = t.setdefault("multiples", {})
    for k in MULT_KEYS:
        b = base["multiples"].get(k)
        if b is not None:
            m[k] = round(b * f, 2)
    if base.get("market_cap") is not None:
        t["market_cap"] = round(base["market_cap"] * f, -4)
        if base.get("enterprise_value") is not None:
            t["enterprise_value"] = round(base["enterprise_value"] + (t["market_cap"] - base["market_cap"]), -4)
    p.update({"value": round(last_c, 2), "change_abs": round(last_c - prev_c, 2),
              "change_pct": round((last_c / prev_c - 1) * 100, 2),
              "close_note": note(last_d), "close_date": last_d, "src": src})
    log.append(f"{sym}: {old} → {last_c} ({last_d}, {src})")
    return True


def main(path="stocks.json"):
    raw = open(path, encoding="utf-8").read()
    data = json.loads(raw)
    log, changed, dates = [], False, []
    for sym, t in (data.get("tickers") or {}).items():
        try:
            rows, src = closes(sym)
        except Exception as e:  # noqa: BLE001
            log.append(f"{sym} 실패: {e}"); continue
        if update(t, rows, src, log):
            changed = True
        if (t.get("price") or {}).get("close_date"):
            dates.append(t["price"]["close_date"])
    for line in log:
        print(line)
    for sym, parts in DIAG.items():
        print(f"{sym} 출처별 최신 종가: " + ", ".join(parts))
    if not changed:
        print("종목 종가: 바뀐 값이 없어 그대로 둡니다."); return 0
    now = dt.datetime.now(KST)
    data["generated_at"] = now.strftime("%Y-%m-%d %H:%M KST")
    data["generated_iso"] = now.isoformat(timespec="seconds")
    if dates:
        data["prices_as_of"] = max(dates)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(data, ensure_ascii=False, indent=1) + ("\n" if raw.endswith("\n") else ""))
    print("저장:", path)
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
