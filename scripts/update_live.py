#!/usr/bin/env python3
"""index.html 안의 자동 갱신 자리 세 곳을 고칩니다.

1. AUTO-DATA 블록(const LIVE): 재무부 명목·실질 10년, 기대인플레(BEI), 실업수당 청구(FRED ICSA),
   달러 인덱스·원/달러(야후). ISM·NFIB는 사람이 넣는 값이라 건드리지 않습니다.
2. MARKET-AUTO 블록(const MKT): 시장·금리 카드에 쓰는 일별 종가(FRED, 야후).
3. 상단 "기준 … KST·수집" 시각.

받지 못한 항목은 직전 값을 그대로 둡니다. 숫자를 지어내지 않습니다.
사용법: python scripts/update_live.py [index.html]
"""
import csv, io, json, os, re, sys, urllib.request, urllib.parse, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fred_api

KST = dt.timezone(dt.timedelta(hours=9))
UA = {"User-Agent": "macro-dashboard-fetch/1.0"}
UA_YAHOO = {"User-Agent": "Mozilla/5.0"}

FRED_MKT = ["VIXCLS", "SP500", "NASDAQCOM", "DJIA", "DCOILWTICO", "DGS2", "DGS10", "DGS30", "DGS3MO",
            "T10Y2Y", "T10Y3M", "BAMLH0A0HYM2", "BAMLC0A0CM", "BAMLC0A4CBBB"]
YAHOO_MKT = ["HG=F", "ZC=F", "ZW=F", "GC=F"]
log = []


def get(url, headers=UA, timeout=30):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def fred(sid, start):
    api = fred_api.observations(sid, start)
    if api is not None:
        return api
    url = "https://fred.stlouisfed.org/graph/fredgraph.csv?" + urllib.parse.urlencode({"id": sid, "cosd": start})
    out = []
    for row in csv.reader(io.StringIO(get(url))):
        if len(row) < 2:
            continue
        try:
            out.append([row[0], float(row[1])])
        except ValueError:
            continue  # 머리글이나 "." (결측)
    return sorted(out)


def treasury_10y(kind, years):
    """재무부 일별 커브 CSV에서 10년 값을 {날짜: 값}으로 돌려줍니다."""
    vals = {}
    for y in years:
        url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
               f"{y}/all?type={kind}&field_tdr_date_value={y}&page&_format=csv")
        rows = list(csv.reader(io.StringIO(get(url))))
        if not rows:
            continue
        head = [h.strip().lower().replace(" ", "") for h in rows[0]]
        if "10yr" not in head:
            raise ValueError("10년 열이 없습니다: " + ",".join(rows[0]))
        i = head.index("10yr")
        for r in rows[1:]:
            try:
                d = dt.datetime.strptime(r[0].strip(), "%m/%d/%Y").date().isoformat()
                vals[d] = float(r[i])
            except (ValueError, IndexError):
                continue
    return vals


def yahoo(sym):
    url = ("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym)
           + "?interval=1d&range=3mo")
    res = json.loads(get(url, UA_YAHOO))["chart"]["result"][0]
    off = (res.get("meta") or {}).get("gmtoffset") or 0
    closes = res["indicators"]["quote"][0]["close"]
    out = {}
    for t, c in zip(res.get("timestamp") or [], closes):
        if c is not None:
            out[dt.datetime.utcfromtimestamp(t + off).date().isoformat()] = c
    return sorted([d, v] for d, v in out.items())


def safe(label, fn, *a):
    try:
        v = fn(*a)
        if not v:
            raise ValueError("빈 자료")
        return v
    except Exception as e:  # 한 항목이 실패해도 나머지는 계속합니다.
        log.append(f"{label} 실패: {e}")
        return None


def m1_of(obs):
    """마지막 날짜에서 28일 이상 앞선 마지막 관측치 (한 달 전 비교값)."""
    last = dt.date.fromisoformat(obs[-1][0])
    cut = (last - dt.timedelta(days=28)).isoformat()
    older = [p for p in obs if p[0] <= cut]
    return older[-1] if older else None


def entry(obs, nd, src, year_base=False):
    d, v = obs[-1]
    e = {"date": d, "value": round(v, nd), "prev": round(obs[-2][1], nd) if len(obs) >= 2 else None,
         "w1": round(obs[-6][1], nd) if len(obs) >= 6 else None, "src": src}
    if year_base:
        base = [p for p in obs if p[0] < d[:4] + "-01-01"]
        e["ytd_base"] = round(base[-1][1], nd) if base else None
    return e


def block(html, start, end):
    i, j = html.index(start), html.index(end)
    return i, j


def read_const(html, start, end, name):
    i, j = block(html, start, end)
    body = html[i + len(start):j]
    m = re.search(r"const " + name + r"\s*=\s*(\{.*\});", body, re.S)
    return json.loads(m.group(1)) if m else {}


def write_const(html, start, end, name, obj):
    i, j = block(html, start, end)
    text = start + "\nconst " + name + " = " + json.dumps(obj, ensure_ascii=False, indent=2) + ";\n"
    return html[:i] + text + html[j:]


def main(path="index.html"):
    html = open(path, encoding="utf-8").read()
    now = dt.datetime.now(KST)
    today = now.date()
    live = read_const(html, "/* AUTO-DATA-START */", "/* AUTO-DATA-END */", "LIVE")
    mkt = read_const(html, "/* MARKET-AUTO-START */", "/* MARKET-AUTO-END */", "MKT")
    changed = 0
    live_old, mkt_old = json.loads(json.dumps(live)), json.loads(json.dumps(mkt))

    # 1) 재무부 명목·실질 10년, BEI
    years = [today.year - 1, today.year]
    nom = safe("재무부 명목", treasury_10y, "daily_treasury_yield_curve", years)
    real = safe("재무부 실질", treasury_10y, "daily_treasury_real_yield_curve", years)
    src_t = "US Treasury 일별 명목·실질 커브 (실질 10Y, BEI=명목−실질)"
    if nom and real:
        common = sorted(d for d in real if d in nom)
        r_obs = [[d, real[d]] for d in common]
        b_obs = [[d, round(nom[d] - real[d], 2)] for d in common]
        for key, obs in (("real10", r_obs), ("bei", b_obs)):
            m1 = m1_of(obs)
            live[key] = {"date": obs[-1][0], "value": round(obs[-1][1], 2),
                         "prev": round(obs[-2][1], 2) if len(obs) >= 2 else None,
                         "m1": round(m1[1], 2) if m1 else None, "m1_date": m1[0] if m1 else None,
                         "src": src_t, "stale": None}
        nd = max(nom)
        live["nominal10"] = {"date": nd, "value": round(nom[nd], 2)}
        changed += 1
    else:
        for key in ("real10", "bei"):
            if isinstance(live.get(key), dict):
                live[key]["stale"] = "재무부 자료를 받지 못해 직전 값 유지"

    # 2) 실업수당 청구 (FRED ICSA, 날짜는 그 주의 토요일)
    start = (today - dt.timedelta(days=120)).isoformat()
    ic = safe("FRED ICSA", fred, "ICSA", start)
    if ic and len(ic) >= 4:
        wk = ic[-1][0]
        live["claims"] = {"week": wk, "value": int(ic[-1][1]), "prev": int(ic[-2][1]),
                          "ma4": round(sum(p[1] for p in ic[-4:]) / 4),
                          "release": (dt.date.fromisoformat(wk) + dt.timedelta(days=5)).isoformat(),
                          "src": "FRED ICSA (미 노동부 주간 실업수당)", "stale": None}
        changed += 1
    elif isinstance(live.get("claims"), dict):
        live["claims"]["stale"] = "실업수당 자료를 받지 못해 직전 값 유지"

    # 3) 달러 인덱스, 원/달러 (야후, 실패하면 직전 값 유지)
    for key, sym, nd in (("dxy", "DX-Y.NYB", 3), ("usdkrw", "KRW=X", 2)):
        obs = safe("야후 " + sym, yahoo, sym)
        if obs and len(obs) >= 2:
            live[key] = {"date": obs[-1][0], "value": round(obs[-1][1], nd),
                         "chg": round((obs[-1][1] / obs[-2][1] - 1) * 100, 2)}
            changed += 1

    # 4) 시장·금리 카드 값
    ystart = min(dt.date(today.year - 1, 12, 15), today - dt.timedelta(days=45)).isoformat()
    for sid in FRED_MKT:
        obs = safe("FRED " + sid, fred, sid, ystart)
        if obs and len(obs) >= 2:
            mkt[sid] = entry(obs, 2, "FRED " + sid, year_base=sid in ("SP500", "NASDAQCOM", "DJIA"))
            changed += 1
    for sym in YAHOO_MKT:
        obs = safe("야후 " + sym, yahoo, sym)
        if obs and len(obs) >= 2:
            mkt[sym] = entry(obs, 2, "Yahoo " + sym)
            changed += 1

    # 5) 판단·월간 발표 값: manual.json을 MANUAL 블록에 넣고, ISM·NFIB는 LIVE에도 복사
    man_path = os.path.join(os.path.dirname(os.path.abspath(path)), "manual.json")
    man_old = read_const(html, "/* MANUAL-START */", "/* MANUAL-END */", "MANUAL")
    man = man_old
    if os.path.exists(man_path):
        try:
            man = json.load(open(man_path, encoding="utf-8"))
        except Exception as e:
            log.append(f"manual.json을 읽지 못해 직전 값 유지: {e}")
    for k, v in (man.get("live") or {}).items():
        live[k] = v

    def core(d):  # 수집 시각과 '직전 값 유지' 표시는 비교에서 뺌
        return {k: ({a: b for a, b in v.items() if a != "stale"} if isinstance(v, dict) else v)
                for k, v in d.items() if k != "as_of"}
    same = (core(live) == core(live_old) and mkt == mkt_old and man == man_old)
    if same:
        print("바뀐 값이 없어 그대로 둡니다. (받은 항목", changed, ")", *log, sep="\n")
        return
    stamp = now.strftime("%Y-%m-%d %H:%M")
    live["as_of"] = stamp
    html = write_const(html, "/* AUTO-DATA-START */", "/* AUTO-DATA-END */", "LIVE", live)
    html = write_const(html, "/* MARKET-AUTO-START */", "/* MARKET-AUTO-END */", "MKT", mkt)
    html = write_const(html, "/* MANUAL-START */", "/* MANUAL-END */", "MANUAL", man)
    html, n = re.subn(r"기준 \d{4}-\d{2}-\d{2} \d{2}:\d{2} KST·수집", "기준 " + stamp + " KST·수집", html)
    if n != 1:
        log.append(f"기준 시각 줄을 {n}곳에서 찾음")
    open(path, "w", encoding="utf-8").write(html)
    print("갱신:", stamp, "KST · 받은 항목", changed, *log, sep="\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
