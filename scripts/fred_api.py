"""FRED 공식 API로 관측치를 받습니다.

깃허브 실행 서버에서 fredgraph.csv 주소가 FRED 보안 서버(Akamai)에 막혀(2026-12-19부터 403 Access Denied),
저장소 비밀값 FRED_API_KEY가 있으면 이 공식 API를 씁니다. 키가 없으면 None을 돌려주고, 부른 쪽이 예전 주소로 받습니다.
키 값은 화면이나 기록에 남기지 않습니다.
"""
import json, os, time, urllib.error, urllib.parse, urllib.request

API = "https://api.stlouisfed.org/fred/series/observations"
_last = [0.0]


def key():
    return (os.environ.get("FRED_API_KEY") or "").strip() or None


def observations(sid, start, monthly_avg=False, tries=3):
    """[[날짜, 값], ...] 날짜순. 키가 없으면 None."""
    k = key()
    if not k:
        return None
    q = {"series_id": sid, "api_key": k, "file_type": "json", "observation_start": start}
    if monthly_avg:
        q.update({"frequency": "m", "aggregation_method": "avg"})
    url = API + "?" + urllib.parse.urlencode(q)
    for i in range(tries):
        # FRED API 한도(분당 120회)를 넘지 않도록 요청 사이를 띄웁니다.
        wait = 0.6 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "macro-dashboard-fetch/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                j = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < tries - 1:
                time.sleep(5 * (i + 1))
                continue
            raise RuntimeError(f"FRED API HTTP {e.code}") from None  # 주소(키 포함)를 오류 문장에 넣지 않습니다.
        except urllib.error.URLError as e:
            if i < tries - 1:
                time.sleep(3)
                continue
            raise RuntimeError(f"FRED API 연결 실패: {e.reason}") from None
    out = []
    for o in j.get("observations", []):
        try:
            out.append([o["date"], float(o["value"])])
        except (KeyError, ValueError):
            continue  # "." 는 결측
    return sorted(out)
