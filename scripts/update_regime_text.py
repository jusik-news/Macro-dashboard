#!/usr/bin/env python3
"""상단 국면 배지(macroPill)와 요약 문장(rvSum)에 화면과 같은 판정 문구를 미리 적어 둡니다.

화면은 스크립트가 국면 점수를 계산해 이 두 곳을 다시 씁니다. 그런데 스크립트를 돌리지 않고
글자만 읽는 도구(검색, 다른 AI 앱의 읽기 기능)는 HTML에 처음 적힌 문구를 그대로 봅니다.
그래서 매시 갱신 때 index.html 안의 계산(SCORE, verdict, renderScores)을 그대로 옮긴 이 스크립트로
같은 문구를 만들어 HTML에 적습니다. 계산 규칙을 바꾸면 이 파일도 함께 바꿔야 합니다.

사용법: python scripts/update_regime_text.py [index.html] [macro-data.json]
"""
import html as H, json, re, sys

def read_const(src, start, end, name):
    i, j = src.index(start), src.index(end)
    m = re.search(r"const " + name + r"\s*=\s*(\{.*\});", src[i + len(start):j], re.S)
    return json.loads(m.group(1)) if m else {}

def g(o, k):
    return o.get(k) if isinstance(o, dict) and o.get(k) is not None else None

# index.html 의 시장가격 기준 행과 같은 값 (이름, FRED id, 방향, 허용 오차)
MARKET = [("g", "BAMLH0A0HYM2", -1, 0.05), ("g", "BAMLH0A3HYC", -1, 0.1),
          ("g", "VIXCLS", -1, 1), ("g", "DGS2", 1, 0.05)]
QUAD = {"-+": "스태그플레이션", "++": "리플레이션", "--": "둔화 · 디스인플레이션", "+-": "골디락스"}
NA = "확인 못 함"

def live_row(r, LV):
    x = dict(r)
    if not r.get("live"):
        return x
    o = LV.get(r["live"]) or {}
    dv = r.get("div") or 1
    if o.get("value") is not None:
        x["now"] = o["value"] / dv
    pk = r.get("prevKey") or "prev"
    if o.get(pk) is not None:
        x["prev"] = o[pk] / dv
    return x

def score_row(r):
    if r.get("skip"):
        return None
    if r.get("fixed") is not None:
        return r["fixed"]
    if r.get("now") is None or r.get("prev") is None:
        return None
    d = r["now"] - r["prev"]
    return 0 if abs(d) <= r["tol"] else (r["dir"] if d > 0 else -r["dir"])

def axis_avg(rows, ax):
    s = [v for v in (score_row(r) for r in rows if r.get("axis") == ax) if v is not None]
    return sum(s) / len(s) if s else None

def verdict(gs, i_s):
    if gs is None or i_s is None:
        return {"name": NA, "g": "down", "i": "down"}
    name = QUAD[("+" if gs >= 0 else "-") + ("+" if i_s >= 0 else "-")]
    edge = abs(gs) <= 0.2 or abs(i_s) <= 0.2
    return {"name": name + (" 경계" if edge else ""), "g": "up" if gs >= 0 else "down", "i": "up" if i_s >= 0 else "down"}

def compute(src, data):
    LV = read_const(src, "/* AUTO-DATA-START */", "/* AUTO-DATA-END */", "LIVE")
    MAN = read_const(src, "/* MANUAL-START */", "/* MANUAL-END */", "MANUAL")
    series = (data or {}).get("series") or {}
    rows_data = [live_row(r, LV) for r in (MAN.get("score_data") or [])]
    rows_mkt = []
    for ax, sid, dr, tol in MARKET:
        r = {"axis": ax, "dir": dr, "tol": tol}
        o = (series.get(sid) or {}).get("obs") or []
        if len(o) >= 2:
            r["prev"], r["now"] = o[max(0, len(o) - 5)][1], o[-1][1]
        rows_mkt.append(r)
    bei = LV.get("bei") or {}
    rows_mkt.append({"axis": "i", "dir": 1, "tol": 0.03,
                     "now": g(bei, "value") if g(bei, "value") is not None else 2.07,
                     "prev": g(bei, "m1") if g(bei, "m1") is not None else 2.21})
    a = verdict(axis_avg(rows_data, "g"), axis_avg(rows_data, "i"))
    b = verdict(axis_avg(rows_mkt, "g"), axis_avg(rows_mkt, "i"))
    split = a["g"] != b["g"] or a["i"] != b["i"]
    if a["name"] == NA or b["name"] == NA:
        summ = "발표 지표 기준 " + a["name"] + ", 시장가격 기준 " + b["name"] + "입니다."
    else:
        summ = ("발표 지표로 보면 지금은 " + a["name"] + ", 시장가격으로 보면 " + b["name"] + "입니다. " +
                ("발표 지표는 지난달까지의 실물을, 시장가격은 앞으로의 기대를 담기 때문에 두 판단이 엇갈릴 수 있습니다."
                 if split else "두 기준이 같은 방향을 가리킵니다."))
    if MAN.get("rv_comment"):
        summ += " " + MAN["rv_comment"]
    pill = None
    if a["name"] != NA:
        pill = a["name"] + " · 시장은 " + b["name"] + (" (판단 엇갈림)" if split else " (두 판단 일치)")
    return pill, summ

def main(path="index.html", data_path="macro-data.json"):
    src = open(path, encoding="utf-8").read()
    try:
        data = json.load(open(data_path, encoding="utf-8"))
    except Exception as e:
        print("국면 문구: 시장 자료를 읽지 못해 그대로 둡니다 -", e)
        return
    pill, summ = compute(src, data)
    out = src
    if pill:
        out, n1 = re.subn(r'(<span class="pill" id="macroPill"><span class="dot"></span>)[^<]*(</span>)',
                          lambda m: m.group(1) + H.escape(pill, quote=False) + m.group(2), out, count=1)
    else:
        n1 = 0
    out, n2 = re.subn(r'(<p class="rv-sum" id="rvSum">)[^<]*(</p>)',
                      lambda m: m.group(1) + H.escape(summ, quote=False) + m.group(2), out, count=1)
    if out != src:
        open(path, "w", encoding="utf-8").write(out)
    print("국면 문구:", pill or "(발표 지표 판정 없음, 배지 그대로)", f"· 배지 {n1}곳 · 요약 {n2}곳")

if __name__ == "__main__":
    main(*sys.argv[1:])
