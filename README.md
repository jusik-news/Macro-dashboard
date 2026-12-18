# US Macro & 2×2 Regime Dashboard

미국 거시 지표 실측치와 2×2 매크로 국면 표, 경기 순환 4단계를 한 화면에 정리한 정적 대시보드입니다.
기준 시점: **2026-12-09 15:35 KST** (`notes/fetch_macro.py`가 매일 08:00 KST에 갱신)

- **2×2 매크로 국면 표**(가로축 성장 / 세로축 물가) — 골디락스 · 리플레이션 · 스태그플레이션 · 디플레이션
  - 현재 위치: 리플레이션(성장 ↑ × 물가 ↑), 경계: 스태그플레이션
  - 각 칸을 누르면 정의·주요 경제 특징·유리한 자산군이 상세 패널에 표시됩니다.
- **경기 순환 4단계**(회복기 → 확장기 → 둔화기 → 침체기) — 단계별 성장·물가·금리·유리 자산 요약과
  "지금 어느 시점인지 + 그 이유"를 실측 지표 인용으로 표시 (현재: 확장 후반 ~ 둔화 초입 / Late Cycle)
- 이번 주·연말 핵심 일정 (FOMC 12/10, CPI 12/10, PPI 12/15, 미시간대 12/18, PCE 12/23)
- 5개 탭(전체 / 물가 / 성장·고용 / 금리·신용 / 시장·원자재)으로 보는 지표 27개

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 사이트 전체 (외부 의존성 없는 단일 HTML/CSS/JS) |
| `.nojekyll` | GitHub Pages의 Jekyll 처리 생략 |
| `manual.json` | 판단·월간 발표 값 (사람이나 매일 루틴이 고치는 유일한 해석 파일) |
| `scripts/`, `.github/workflows/fetch-macro.yml` | 자동 갱신 |
| `deploy.sh` | 푸시 → Pages 활성화 → 배포 검증까지 한 번에 수행 |

GitHub Pages: `main` 브랜치 `/` 루트, 주소 `https://jusik-news.github.io/Macro-dashboard/` (대문자 `M`)

## 수치 갱신 방법

### 자동 (GitHub Actions `fetch-macro`, 매시 17분 · manual.json이 올라오면 바로)

- `macro-data.json`, `ext-data.json`: FRED·재무부·야후 등에서 받아 갱신 (`scripts/fetch_fred.py`, `scripts/fetch_ext.py`)
- `index.html`의 `LIVE`·`MKT` 블록과 '기준 … KST·수집' 시각: `scripts/update_live.py`가 갱신. 바뀐 값이 없으면 커밋하지 않음
- `index.html`의 `MANUAL` 블록: `scripts/update_live.py`가 `manual.json`을 그대로 복사
- 화면에서 자동 계산: 발표 지표·시장가격 두 국면 판단, 위쪽 국면 배지, 요약 문장, 기준일, 2×2의 '현재 위치'·'전환 경계',
  경기 순환 상자 속 숫자, 지난 일정 숨기기

`LIVE`·`MKT`·`MANUAL` 블록은 손으로 고치지 않습니다.

깃허브의 매시 예약 실행은 `.github/workflows/fetch-macro.yml`의 예약 줄을 마지막으로 고친 계정으로 돕니다.
이 줄은 저장소 소유자 계정(깃허브 웹 화면)으로만 고칩니다. Claude 계정으로 고치면 예약 실행이 멈출 수 있습니다.

### 사람이나 매일 루틴이 고치는 파일

- `manual.json` (판단·월간 발표 값)
  - `as_of`: 이 파일을 확인한 날짜 (화면의 '발표 지표 판단 기준'에 표시)
  - `keys`, `cards`: CPI·PPI·PCE·미시간·GDP·고용·실업률·GDPNow·엠파이어·기준금리·CNN 공포탐욕 카드
  - `live`: ISM 제조업·서비스업, NFIB
  - `score_data`: 발표 지표 점수표 행 (값·직전·점수)
  - `data_why`, `signals`, `rv_comment`: 해석 문장
  - `regime2x2`: `current`/`watch`를 `refl`·`gold`·`stag`·`defl`로 적으면 자동 표시 대신 그 칸을 표시 (null이면 자동)
  - `cycle`: 경기 순환 단계(1~4)와 설명. `{hy}`, `{gdp}`, `{ism_mfg}` 같은 표시는 화면에서 최신 숫자로 바뀜
  - `schedule`: 다가오는 일정 (`date`, 기간이면 `end`). 지난 일정은 자동으로 숨김
- `stocks.json`: 종목 탭 (실적·2027~29E 컨센서스 등)

## 참고

- 수치는 수집 시점 기준이며 실시간 연동이 아닙니다.
