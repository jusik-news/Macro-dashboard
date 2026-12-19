#!/usr/bin/env python3
"""FRED 공개 CSV에서 거시 지표를 모아 macro-data.json 으로 저장합니다.
표준 라이브러리만 씁니다. API 키가 없어도 됩니다.
값을 못 가져온 지표는 obs 를 빈 목록으로 두고, 지어내지 않습니다."""
import csv, io, json, os, sys, urllib.request, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fred_api

YEARS = 5
SERIES = {
    # 유동성 · 단기자금
    "WALCL": ("연준 총자산", "백만 달러"),
    "WTREGEN": ("재무부 일반계정 (TGA)", "백만 달러"),
    "RRPONTSYD": ("역레포", "십억 달러"),
    "WRESBAL": ("지급준비금", "백만 달러"),
    "SOFR": ("SOFR", "%"),
    "IORB": ("지준금 이자율 (IORB)", "%"),
    # 신용 · 스트레스 · 변동성
    "BAMLH0A0HYM2": ("하이일드 스프레드", "%p"),
    "BAMLH0A3HYC": ("CCC 이하 스프레드", "%p"),
    "STLFSI4": ("세인트루이스 금융 스트레스", "지수"),
    "VIXCLS": ("VIX", "지수"),
    # 금리 · 기대인플레
    "T10YIE": ("10년 기대인플레 (BEI)", "%"),
    "DFII10": ("10년 실질금리", "%"),
    "DGS2": ("미 국채 2년", "%"),
    "DGS10": ("미 국채 10년", "%"),
    "T10Y2Y": ("10년−2년", "%p"),
    # 물가 · 고용 · 기타
    "CPIAUCSL": ("CPI", "지수"),
    "CPILFESL": ("근원 CPI", "지수"),
    "PCEPI": ("PCE 물가", "지수"),
    "PCEPILFE": ("근원 PCE 물가", "지수"),
    "PPIFIS": ("PPI 최종수요", "지수"),
    "PAYEMS": ("비농업 고용", "천 명"),
    "UNRATE": ("실업률", "%"),
    "ICSA": ("신규 실업수당 청구", "건"),
    "DCOILWTICO": ("WTI 현물", "달러"),
    "DTWEXBGS": ("달러 지수 (광의)", "지수"),
}

def fetch_csv(sid, start):
    api = fred_api.observations(sid, start)
    if api is not None:
        return api
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={start}"
    req = urllib.request.Request(url, headers={"User-Agent": "macro-dashboard-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        text = r.read().decode("utf-8")
    obs = []
    for row in csv.reader(io.StringIO(text)):
        if len(row) < 2 or row[0] in ("DATE", "observation_date"):
            continue
        try:
            obs.append([row[0], float(row[1])])
        except ValueError:
            continue  # "." 는 결측
    return obs

def fetch_move(start):
    """MOVE 지수는 FRED에 없습니다. 야후 차트 주소로 시도하고, 실패하면 빈 목록."""
    try:
        p1 = int(dt.datetime.fromisoformat(start).timestamp())
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/%5EMOVE?period1={p1}&period2=9999999999&interval=1d"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            j = json.load(r)
        res = j["chart"]["result"][0]
        ts, cl = res["timestamp"], res["indicators"]["quote"][0]["close"]
        return [[dt.datetime.utcfromtimestamp(t).date().isoformat(), round(c, 2)] for t, c in zip(ts, cl) if c is not None]
    except Exception as e:
        print("MOVE 실패:", e, file=sys.stderr)
        return []

def main(out="macro-data.json", prev="macro-data.json"):
    today = dt.date.today()
    start = (today - dt.timedelta(days=365 * YEARS + 7)).isoformat()
    series, failed = {}, []
    for sid, (name, unit) in SERIES.items():
        try:
            obs = fetch_csv(sid, start)
        except Exception as e:
            print(sid, "실패:", e, file=sys.stderr)
            if getattr(e, "code", None) and not failed:  # 첫 실패 한 번만 응답 내용을 남깁니다(차단 원인 확인용).
                try:
                    hdr = {k: v for k, v in e.headers.items() if k.lower() in ("server", "content-type", "retry-after", "x-cache", "via", "cf-ray")}
                    body = e.read()[:400].decode("utf-8", "replace").replace("\n", " ")
                    print("  응답 머리:", hdr, file=sys.stderr)
                    print("  응답 본문:", body, file=sys.stderr)
                except Exception:  # noqa: BLE001
                    pass
            obs = []
        if not obs:
            failed.append(sid)
        series[sid] = {"name": name, "unit": unit, "src": f"FRED {sid}", "obs": obs}
    # 못 받은 지표는 기존 파일의 관측치를 그대로 둡니다(있을 때만).
    try:
        old = json.load(open(prev, encoding="utf-8")).get("series", {})
    except (OSError, ValueError):
        old = {}
    for sid in list(failed):
        if (old.get(sid) or {}).get("obs"):
            series[sid]["obs"] = old[sid]["obs"]
            series[sid]["stale"] = True
    move = fetch_move(start)
    if not move and (old.get("MOVE") or {}).get("obs"):
        move = old["MOVE"]["obs"]
    if not move:
        failed.append("MOVE")
    series["MOVE"] = {"name": "MOVE 채권 변동성", "unit": "지수", "src": "Yahoo ^MOVE", "obs": move}
    data = {"as_of": today.isoformat(), "note": "자동 수집. 빈 obs 는 확인 못 함.", "failed": failed, "series": series}
    # 핵심 지표를 하나도 새로 받지 못하면 파일을 만들지 않고 실패로 끝냅니다(기존 파일 유지).
    if all(k in failed for k in ("WALCL", "DGS10", "BAMLH0A0HYM2")):
        print("핵심 지표를 받지 못해 파일을 만들지 않습니다.", file=sys.stderr)
        sys.exit(1)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("저장:", out, "실패:", failed or "없음")

if __name__ == "__main__":
    main(*sys.argv[1:])
