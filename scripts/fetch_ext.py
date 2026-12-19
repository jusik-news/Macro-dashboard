#!/usr/bin/env python3
"""확장 화면(요약, 유동성, 채권, 실물, 글로벌, 섹터·테마, 시장 흐름)에 쓰는 자료를 모아
ext-data.json 으로 저장합니다. 표준 라이브러리만 씁니다.

- FRED 공개 CSV: 월평균(fq=Monthly, fam=avg), 최근 3년치. 분기 지표는 분기 그대로.
- 야후 차트(섹터 ETF 주간 종가, MOVE, 코스피): 실패하면 null 로 두고 화면은 '확인 못 함'.
- 미 재무부 국채 입찰 결과, 연준 보도자료 목록, 스테이블코인 시가총액: 실패하면 null.
값을 지어내지 않습니다. 못 받은 항목은 비워 둡니다.

사용: python fetch_ext.py ext-data.json
"""
import os, csv, io, json, sys, time, urllib.request, urllib.parse, datetime as dt
import xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fred_api

UA = {"User-Agent": "macro-dashboard-fetch/1.0"}

# id: (이름, 단위, 주기) — 주기 M=월평균, Q=분기
SERIES = {
    # 금리
    "DGS3MO": ("미 국채 3개월", "%", "M"), "DGS2": ("미 국채 2년", "%", "M"),
    "DGS5": ("미 국채 5년", "%", "M"), "DGS10": ("미 국채 10년", "%", "M"),
    "DGS30": ("미 국채 30년", "%", "M"), "DFII10": ("10년 실질금리", "%", "M"),
    "T5YIFR": ("5년 뒤 5년 기대물가", "%", "M"), "T10YIE": ("10년 기대물가", "%", "M"),
    # 위험·신용
    "VIXCLS": ("VIX", "지수", "M"), "BAMLH0A0HYM2": ("하이일드 스프레드", "%p", "M"),
    "BAMLH0A3HYC": ("CCC 이하 스프레드", "%p", "M"), "STLFSI4": ("금융 스트레스 지수", "지수", "M"),
    # 유동성·자금시장
    "WALCL": ("연준 총자산", "백만 달러", "M"), "WTREGEN": ("재무부 계좌(TGA)", "백만 달러", "M"),
    "RRPONTSYD": ("역레포 잔액", "십억 달러", "M"), "WRESBAL": ("지급준비금", "백만 달러", "M"),
    "RPONTSYD": ("연준 레포 대출", "십억 달러", "M"), "WRMFNS": ("개인 MMF 잔액", "십억 달러", "M"),
    "TOTLL": ("은행 대출 총액", "십억 달러", "M"),
    # 환율·시장
    "DEXJPUS": ("엔/달러", "엔", "M"), "DTWEXBGS": ("달러 지수(광의)", "지수", "M"),
    "DEXUSEU": ("달러/유로", "달러", "M"), "DEXUSAL": ("달러/호주달러", "달러", "M"),
    "DEXKOUS": ("원/달러", "원", "M"), "SP500": ("S&P 500", "지수", "M"),
    "NASDAQCOM": ("나스닥 종합", "지수", "M"), "DJIA": ("다우", "지수", "M"),
    "CBBTCUSD": ("비트코인", "달러", "M"),
    # 해외 금리 (OECD 월간)
    "IRLTLT01JPM156N": ("일본 10년", "%", "M"), "IRLTLT01DEM156N": ("독일 10년", "%", "M"),
    "IRLTLT01KRM156N": ("한국 10년", "%", "M"), "IRLTLT01GBM156N": ("영국 10년", "%", "M"),
    # 물가
    "CPIAUCSL": ("CPI", "지수", "M"), "CPILFESL": ("근원 CPI", "지수", "M"),
    "PCEPI": ("PCE 물가", "지수", "M"), "PCEPILFE": ("근원 PCE", "지수", "M"),
    "CPIMEDSL": ("의료 물가", "지수", "M"), "CUSR0000SEHF01": ("전기요금 물가", "지수", "M"),
    "MICH": ("미시간 1년 기대물가", "%", "M"),
    # 고용·소비
    "UNRATE": ("실업률", "%", "M"), "PAYEMS": ("비농업 고용", "천 명", "M"),
    "JTSJOL": ("구인 건수", "천 건", "M"), "TEMPHELPS": ("임시직 고용", "천 명", "M"),
    "ICSA": ("신규 실업수당 청구", "건", "M"), "CES0500000003": ("시간당 임금", "달러", "M"),
    "SAHMREALTIME": ("샴 지표", "%p", "M"), "PSAVERT": ("저축률", "%", "M"),
    "UMCSENT": ("미시간 소비심리", "지수", "M"), "RRSFS": ("실질 소매판매", "백만 달러", "M"),
    "RSAFS": ("소매판매", "백만 달러", "M"),
    # 원자재
    "DCOILWTICO": ("WTI 원유", "달러/배럴", "M"), "DCOILBRENTEU": ("브렌트 원유", "달러/배럴", "M"),
    "DHHNGSP": ("천연가스", "달러/MMBtu", "M"), "PCOPPUSDM": ("구리", "달러/톤", "M"),
    "PALUMUSDM": ("알루미늄", "달러/톤", "M"), "PWHEAMTUSDM": ("밀", "달러/톤", "M"),
    "PMAIZMTUSDM": ("옥수수", "달러/톤", "M"), "PSOYBUSDM": ("대두", "달러/톤", "M"),
    # 테마 실물 지표
    "IPG3344S": ("반도체 생산", "지수", "M"), "PCU33443344": ("반도체 생산자물가", "지수", "M"),
    "A34SNO": ("컴퓨터·전자 신규주문", "백만 달러", "M"), "IPUTIL": ("전력·유틸리티 생산", "지수", "M"),
    "PERMIT": ("주택 허가", "천 호(연율)", "M"), "HOUST": ("주택 착공", "천 호(연율)", "M"),
    "TOTALSA": ("자동차 판매", "백만 대(연율)", "M"), "ADEFNO": ("방산 신규주문", "백만 달러", "M"),
    "NEWORDER": ("핵심 설비 주문", "백만 달러", "M"), "TSIFRGHT": ("화물 운송 지수", "지수", "M"),
    # 분기
    "GDPNOW": ("애틀랜타 연은 GDPNow", "%", "Q"),
    "DRTSCILM": ("기업대출 기준 강화 은행 비율", "%", "Q"),
    "DRCCLACBS": ("신용카드 연체율", "%", "Q"),
}

SECTOR_ETFS = ["SPY", "XLK", "XLF", "XLE", "XLV", "XLI", "XLY", "XLP", "XLU", "XLB", "XLRE", "XLC"]


def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def parse_csv(text):
    """FRED CSV 하나(여러 열 가능)를 {id: [[날짜, 값], ...]} 로."""
    out = {}
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        return out
    head = rows[0]
    for i in range(1, len(head)):
        out[head[i]] = []
    for row in rows[1:]:
        for i in range(1, min(len(row), len(head))):
            try:
                out[head[i]].append([row[0], round(float(row[i]), 6)])
            except ValueError:
                pass  # 빈 칸이나 "." 는 결측
    return out


def fred_series(sid, freq, start):
    api = fred_api.observations(sid, start, monthly_avg=(freq == "M"))
    if api is not None:
        return api
    q = {"id": sid, "cosd": start}
    if freq == "M":
        q.update({"fq": "Monthly", "fam": "avg"})
    url = "https://fred.stlouisfed.org/graph/fredgraph.csv?" + urllib.parse.urlencode(q)
    return parse_csv(get(url)).get(sid, [])


def yahoo_weekly(sym, start):
    p1 = int(dt.datetime.fromisoformat(start).timestamp())
    url = ("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym)
           + f"?period1={p1}&period2=9999999999&interval=1wk")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        j = json.loads(r.read().decode("utf-8"))
    res = j["chart"]["result"][0]
    ts, closes = res["timestamp"], res["indicators"]["quote"][0]["close"]
    return [[dt.datetime.utcfromtimestamp(t).strftime("%Y-%m-%d"), round(c, 4)]
            for t, c in zip(ts, closes) if c is not None]


def treasury_auctions():
    url = ("https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/"
           "auctions_query?sort=-auction_date&filter=security_type:in:(Note,Bond)&page[size]=30")
    rows = []
    for r in json.loads(get(url))["data"]:
        if r.get("high_yield") in (None, "null") or r.get("bid_to_cover_ratio") in (None, "null"):
            continue
        rows.append({"date": r["auction_date"], "type": r["security_type"], "term": r["security_term"],
                     "tips": r.get("inflation_index_security") == "Yes",
                     "frn": r.get("floating_rate") == "Yes",
                     "yield": float(r["high_yield"]), "btc": float(r["bid_to_cover_ratio"])})
    return rows


def fed_news():
    root = ET.fromstring(get("https://www.federalreserve.gov/feeds/press_all.xml"))
    items = []
    for it in root.iter("item"):
        pub = it.findtext("pubDate") or ""
        try:
            d = dt.datetime.strptime(pub[:16], "%a, %d %b %Y").strftime("%Y-%m-%d")
        except ValueError:
            d = pub
        items.append([d, (it.findtext("title") or "").strip()])
    return items[:12]


def stablecoins():
    j = json.loads(get("https://stablecoins.llama.fi/stablecoincharts/all", timeout=60))
    by_month = {}
    for p in j:
        d = dt.datetime.utcfromtimestamp(int(p["date"])).strftime("%Y-%m-01")
        v = (p.get("totalCirculatingUSD") or {}).get("peggedUSD")
        if v:
            by_month[d] = round(v / 1e9, 2)  # 십억 달러, 그 달 마지막 값
    return sorted(by_month.items())[-36:]


def assemble(series_obs, extras, generated_at, note):
    out = {"generated_at": generated_at, "note": note, "series": {}}
    for sid, (label, unit, freq) in SERIES.items():
        out["series"][sid] = {"label": label, "unit": unit, "freq": freq,
                              "src": "FRED " + sid, "obs": series_obs.get(sid, [])}
    out.update(extras)
    return out


def safe(fn, *a):
    try:
        return fn(*a)
    except Exception as e:  # noqa: BLE001
        print("실패:", fn.__name__, a[:1], e, file=sys.stderr)
        return None


def main(path, prev="ext-data.json"):
    today = dt.date.today()
    start = (today.replace(day=1) - dt.timedelta(days=3 * 366)).replace(day=1).isoformat()
    obs = {}
    for sid, (_, _, freq) in SERIES.items():
        obs[sid] = safe(fred_series, sid, freq, start) or []
        time.sleep(0.4)
    etf = {}
    for s in SECTOR_ETFS:
        etf[s] = safe(yahoo_weekly, s, (today - dt.timedelta(days=400)).isoformat())
    extras = {
        "sectors_weekly": etf if all(etf.values()) else None,
        "move_weekly": safe(yahoo_weekly, "^MOVE", (today - dt.timedelta(days=400)).isoformat()),
        "kospi_weekly": safe(yahoo_weekly, "^KS11", (today - dt.timedelta(days=400)).isoformat()),
        "auctions": safe(treasury_auctions),
        "auctions_as_of": today.isoformat(),
        "fed_news": safe(fed_news),
        "stablecoin_bn": safe(stablecoins),
    }
    # 못 받은 항목은 기존 파일의 값을 그대로 둡니다(있을 때만). 하나도 못 받으면 파일을 만들지 않습니다.
    if not any(obs.values()):
        print("FRED 자료를 하나도 받지 못해 파일을 만들지 않습니다.", file=sys.stderr)
        sys.exit(1)
    old = {}
    if prev and os.path.exists(prev):
        try:
            old = json.load(open(prev, encoding="utf-8"))
        except ValueError:
            old = {}
    for sid in obs:
        if not obs[sid]:
            obs[sid] = ((old.get("series") or {}).get(sid) or {}).get("obs") or []
    for k in ("sectors_weekly", "move_weekly", "kospi_weekly", "auctions", "fed_news", "stablecoin_bn"):
        if extras.get(k) is None and old.get(k) is not None:
            extras[k] = old[k]
            if k == "auctions":
                extras["auctions_as_of"] = old.get("auctions_as_of")
    data = assemble(obs, extras, dt.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC"),
                    "자동 수집. 못 받은 항목은 직전 값을 두거나 비워 두었습니다.")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("저장:", path)


if __name__ == "__main__":
    main(*(sys.argv[1:] or ["ext-data.json"]))
