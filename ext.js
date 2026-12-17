/* 확장 화면: 한눈 요약 · 유동성 · 채권 · 실물경제 · 글로벌 · 섹터·테마 · 시장 흐름 · 포트폴리오 · 가이드
   자료: ext-data.json (FRED 월평균 등). 값이 없으면 '확인 못 함'으로 표시하고 지어내지 않습니다. */
(function () {
  'use strict';
  var D = null, MAP = {};
  var MISS = '<span class="x-miss">확인 못 함</span>';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function addM(d, n) { var y = +d.slice(0, 4), mo = +d.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + pad(mo + 1) + '-01'; }
  function ym(d) { return d ? d.slice(2, 4) + '.' + d.slice(5, 7) : '—'; }
  function ymK(d) { return d ? d.slice(0, 4) + '년 ' + (+d.slice(5, 7)) + '월' : '—'; }
  function S(id) { return (D && D.series && D.series[id]) || { obs: [], label: id, unit: '', src: 'FRED ' + id }; }
  function M(id) { if (!MAP[id]) { var o = {}; S(id).obs.forEach(function (p) { o[p[0]] = p[1]; }); MAP[id] = o; } return MAP[id]; }
  function v(id, d) { var x = M(id)[d]; return x == null ? null : x; }
  function vf(id, d, k) { for (var i = 0; i <= (k == null ? 2 : k); i++) { var x = v(id, addM(d, -i)); if (x != null) return x; } return null; }
  function lastObs(id) { var o = S(id).obs; return o.length ? o[o.length - 1] : null; }
  function lastD(id) { var l = lastObs(id); return l ? l[0] : null; }
  function back(id, n) { var l = lastObs(id); return l ? vf(id, addM(l[0], -n), 1) : null; }
  function avgN(id, d, n) { var s = 0, c = 0; for (var i = 0; i < n; i++) { var x = v(id, addM(d, -i)); if (x != null) { s += x; c++; } } return c ? s / c : null; }
  function pct(a, b) { return (a == null || b == null || b === 0) ? null : (a / b - 1) * 100; }
  function f(x, d) { return x == null || isNaN(x) ? '—' : Number(x).toLocaleString('ko-KR', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function sg(x, d, unit) { if (x == null || isNaN(x)) return '—'; return (x > 0 ? '+' : '') + f(x, d) + (unit || ''); }
  function src(ids, extra) {
    var parts = ids.map(function (id) { var d = lastD(id); return S(id).label + ' (' + S(id).src + (d ? ', 최신 ' + ymK(d) : ', 확인 못 함') + ')'; });
    return '<div class="x-src">출처: ' + esc(parts.join(' · ')) + (extra ? ' · ' + esc(extra) : '') + '</div>';
  }
  function card(title, body, opt) {
    opt = opt || {};
    return '<section class="card' + (opt.wide ? ' x-wide' : '') + '"' + (opt.id ? ' id="' + opt.id + '"' : '') + '><div class="card-head"><h2 class="card-title">' + esc(title) + '</h2>' +
      (opt.sub ? '<span class="card-sub">' + esc(opt.sub) + '</span>' : '') + '</div>' + body + '</section>';
  }
  function cls(state) { return state === 'good' ? 'good' : state === 'risk' ? 'bad' : 'warn'; }
  function word(state) { return state === 'good' ? '양호' : state === 'risk' ? '위험' : '주의'; }

  /* ---------- 공통: 날짜 축 ---------- */
  function months(n, endId) {
    var end = lastD(endId || 'DGS10'); if (!end) return [];
    var out = []; for (var i = n - 1; i >= 0; i--) out.push(addM(end, -i)); return out;
  }

  /* ---------- 선 그래프 (SVG) ---------- */
  var COLORS = ['var(--accent)', 'var(--hot)', 'var(--good)', 'var(--bad)', 'var(--cool)', 'var(--warn)'];
  function lineChart(lines, o) {
    o = o || {};
    var W = 640, H = o.h || 190, L = 46, R = 10, T = 10, B = 22;
    var dates = {}, vals = [];
    lines.forEach(function (ln) { ln.pts.forEach(function (p) { if (p[1] != null) { dates[p[0]] = 1; vals.push(p[1]); } }); });
    var ds = Object.keys(dates).sort();
    if (ds.length < 2) return '<p class="x-note">그래프 자료: ' + MISS + '</p>';
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (o.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi += 1; lo -= 1; }
    var padv = (hi - lo) * 0.08; lo -= padv; hi += padv;
    function X(d) { return L + (W - L - R) * ds.indexOf(d) / (ds.length - 1); }
    function Y(x) { return T + (H - T - B) * (1 - (x - lo) / (hi - lo)); }
    var g = '';
    for (var k = 0; k <= 3; k++) {
      var gv = lo + (hi - lo) * k / 3, gy = Y(gv);
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" style="stroke:var(--line)" stroke-width="1"/>' +
        '<text x="' + (L - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end">' + f(gv, o.dec == null ? 1 : o.dec) + '</text>';
    }
    if (lo < 0 && hi > 0) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" style="stroke:var(--ink-muted)" stroke-dasharray="3 3"/>';
    [0, Math.floor((ds.length - 1) / 2), ds.length - 1].forEach(function (i, j) {
      g += '<text x="' + X(ds[i]).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (j === 0 ? 'start' : j === 2 ? 'end' : 'middle') + '">' + ym(ds[i]) + '</text>';
    });
    var leg = '';
    lines.forEach(function (ln, i) {
      var col = ln.color || COLORS[i % COLORS.length], d = '', pen = false;
      ln.pts.forEach(function (p) {
        if (p[1] == null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1) + ' '; pen = true;
      });
      g += '<path d="' + d + '" fill="none" style="stroke:' + col + '" stroke-width="2"' + (ln.dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round"/>';
      var lp = ln.pts.filter(function (p) { return p[1] != null; }).pop();
      leg += '<span><i style="background:' + col + '"></i>' + esc(ln.name) + (lp ? ' <b>' + f(lp[1], o.dec == null ? 1 : o.dec) + '</b>' : '') + '</span>';
    });
    return '<svg class="x-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '추이 그래프') + '">' + g + '</svg><div class="x-legend">' + leg + '</div>';
  }
  function barChart(pts, o) {
    o = o || {};
    var W = 640, H = o.h || 170, L = 40, R = 10, T = 12, B = 22;
    if (!pts.length) return '<p class="x-note">그래프 자료: ' + MISS + '</p>';
    var vals = pts.map(function (p) { return p[1]; }), lo = Math.min(0, Math.min.apply(null, vals)), hi = Math.max(0, Math.max.apply(null, vals));
    if (hi === lo) hi = lo + 1;
    function Y(x) { return T + (H - T - B) * (1 - (x - lo) / (hi - lo)); }
    var bw = (W - L - R) / pts.length, g = '';
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" style="stroke:var(--ink-muted)"/>';
    pts.forEach(function (p, i) {
      var x = L + i * bw + bw * 0.18, y0 = Y(0), y1 = Y(p[1]);
      g += '<rect x="' + x.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" y="' + Math.min(y0, y1).toFixed(1) + '" height="' + Math.abs(y1 - y0).toFixed(1) + '" rx="2" style="fill:' + (p[1] >= 0 ? 'var(--accent)' : 'var(--bad)') + '"/>' +
        '<text x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (p[1] >= 0 ? y1 - 3 : y1 + 11).toFixed(1) + '" text-anchor="middle">' + f(p[1], 1) + '</text>' +
        '<text x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(o.lab ? o.lab(p[0]) : ym(p[0])) + '</text>';
    });
    return '<svg class="x-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '막대 그래프') + '">' + g + '</svg>';
  }
  function ser(id, n, fn) { return months(n || 24).map(function (d) { var x = v(id, d); return [d, x == null ? null : (fn ? fn(x, d) : x)]; }); }

  /* ---------- 파생 지표 ---------- */
  function netLiq(d) { var a = vf('WALCL', d, 0), t = vf('WTREGEN', d, 0), r = vf('RRPONTSYD', d, 0); return (a == null || t == null || r == null) ? null : a / 1e6 - t / 1e6 - r / 1e3; }
  function ann3(id, d) { var a = vf(id, d, 1), b = vf(id, addM(d, -3), 1); return (a == null || b == null) ? null : (Math.pow(a / b, 4) - 1) * 100; }
  function yoy(id, d) { var a = vf(id, d, 1), b = vf(id, addM(d, -12), 1); return pct(a, b); }

  /* ---------- 우리 방식의 월별 국면 판정 ----------
     성장 점수(g)와 물가 점수(p)를 각각 -4~+4 로 세고, 두 부호로 네 가지 국면을 나눕니다. */
  var REG = {
    rec: { name: '성장↑ 물가↓', desc: '성장은 나아지고 물가 오름세는 식음', cls: 'rg-rec' },
    hot: { name: '성장↑ 물가↑', desc: '성장과 물가 오름세가 함께 강해짐', cls: 'rg-hot' },
    stag: { name: '성장↓ 물가↑', desc: '성장은 약해지는데 물가 오름세는 강해짐', cls: 'rg-stag' },
    slow: { name: '성장↓ 물가↓', desc: '성장과 물가 오름세가 함께 식음', cls: 'rg-slow' }
  };
  var QN = { rec: '골디락스', hot: '리플레이션', stag: '스태그플레이션', slow: '둔화·디스인플레이션' };
  /* 국면 이름은 거시·매크로 국면 탭의 판단 하나만 씁니다. */
  function official() {
    var R = window.__RV; if (!R || !R.out || !R.out.data) return null;
    function key(o) { return o.gs == null || o.is == null ? null : (o.gs >= 0 ? (o.is >= 0 ? 'hot' : 'rec') : (o.is >= 0 ? 'stag' : 'slow')); }
    function sums(rows, ax) { var s = 0, n = 0; rows.forEach(function (r) { if (r.axis !== ax) return; var x = R.scoreRow(r); if (x != null) { s += x; n++; } }); return { s: s, n: n }; }
    return { R: R, data: R.out.data, market: R.out.market, dkey: key(R.out.data), mkey: key(R.out.market),
      g: sums(R.SCORE.data, 'g'), i: sums(R.SCORE.data, 'i') };
  }
  function regOf(g, p) { return g > 0 ? (p > 0 ? 'hot' : 'rec') : (p > 0 ? 'stag' : 'slow'); }
  function scoreMonth(d) {
    // 방향(지난 3개월과 그전 3개월 비교)으로 셉니다. 거시·매크로 국면 탭의 '발표 지표 기준'과 같은 생각입니다.
    var parts = [];
    function add(axis, name, val, s, txt) { parts.push({ axis: axis, name: name, val: val, s: s, txt: txt }); }
    var p0 = vf('PAYEMS', d, 1), p3 = vf('PAYEMS', addM(d, -3), 1), p6 = vf('PAYEMS', addM(d, -6), 1);
    if (p0 != null && p3 != null && p6 != null) {
      var a1 = (p0 - p3) / 3, a2 = (p3 - p6) / 3;
      add('g', '고용 증가 속도', a1 - a2, a1 > a2 + 15 ? 1 : a1 < a2 - 15 ? -1 : 0, '최근 3개월 월평균 ' + f(a1, 0) + '천 명, 그전 3개월 ' + f(a2, 0) + '천 명');
    }
    var u0 = avgN('UNRATE', d, 2), u3 = avgN('UNRATE', addM(d, -3), 2);
    if (u0 != null && u3 != null) add('g', '실업률 방향', u0 - u3, u0 - u3 <= -0.1 ? 1 : u0 - u3 >= 0.1 ? -1 : 0, '2개월 평균 ' + f(u3, 2) + '% → ' + f(u0, 2) + '%');
    var r0 = avgN('RRSFS', d, 3), r3 = avgN('RRSFS', addM(d, -3), 3);
    if (r0 != null && r3 != null) { var rc = pct(r0, r3); add('g', '실질 소매판매 방향', rc, rc > 0.5 ? 1 : rc < -0.2 ? -1 : 0, '3개월 평균이 그전보다 ' + sg(rc, 1, '%')); }
    var c0 = avgN('ICSA', d, 3), c3 = avgN('ICSA', addM(d, -3), 3);
    if (c0 != null && c3 != null) { var cc = pct(c0, c3); add('g', '실업수당 청구 방향', cc, cc < -3 ? 1 : cc > 3 ? -1 : 0, '3개월 평균이 그전보다 ' + sg(cc, 1, '%')); }
    var k0 = yoy('CPILFESL', d), k3 = yoy('CPILFESL', addM(d, -3));
    if (k0 != null && k3 != null) add('p', '근원 CPI 1년 상승률 방향', k0 - k3, k0 - k3 > 0.1 ? 1 : k0 - k3 < -0.1 ? -1 : 0, f(k3, 1) + '% → ' + f(k0, 1) + '% (3개월 전 대비)');
    var h0 = yoy('CPIAUCSL', d), h3 = yoy('CPIAUCSL', addM(d, -3));
    if (h0 != null && h3 != null) add('p', 'CPI 1년 상승률 방향', h0 - h3, h0 - h3 > 0.1 ? 1 : h0 - h3 < -0.1 ? -1 : 0, f(h3, 1) + '% → ' + f(h0, 1) + '%');
    var b0 = vf('T10YIE', d, 1), b3 = vf('T10YIE', addM(d, -3), 1);
    if (b0 != null && b3 != null) add('p', '기대물가 방향', b0 - b3, b0 - b3 > 0.1 ? 1 : b0 - b3 < -0.1 ? -1 : 0, f(b3, 2) + '% → ' + f(b0, 2) + '%');
    var o0 = avgN('DCOILWTICO', d, 3), o3 = avgN('DCOILWTICO', addM(d, -3), 3);
    if (o0 != null && o3 != null) { var oc = pct(o0, o3); add('p', '유가 방향', oc, oc > 5 ? 1 : oc < -5 ? -1 : 0, '3개월 평균이 그전보다 ' + sg(oc, 1, '%')); }
    var g = 0, p = 0; parts.forEach(function (x) { if (x.axis === 'g') g += x.s; else p += x.s; });
    return { d: d, g: g, p: p, reg: regOf(g, p), parts: parts };
  }
  var TL = null;
  function timeline() { if (!TL) TL = months(24, 'PAYEMS').map(scoreMonth); return TL; }

  /* ---------- 점검 항목 (신호등) ---------- */
  function st(x, goodFn, riskFn) { if (x == null) return null; return goodFn(x) ? 'good' : riskFn(x) ? 'risk' : 'caution'; }
  function CHECKS(d) {
    // d: 기준 달. 각 항목은 그 달(없으면 최대 2달 앞) 값으로 판정합니다.
    var hy = vf('BAMLH0A0HYM2', d), hy3 = vf('BAMLH0A0HYM2', addM(d, -3)),
        nl = netLiq(d) || netLiq(addM(d, -1)), nl3 = netLiq(addM(d, -3)) || netLiq(addM(d, -4)),
        cl = avgN('ICSA', d, 3), cl6 = avgN('ICSA', addM(d, -6), 3), oil = vf('DCOILWTICO', d), oil3 = vf('DCOILWTICO', addM(d, -3)),
        dx = vf('DTWEXBGS', d), dx3 = vf('DTWEXBGS', addM(d, -3)), t10 = vf('DGS10', d), t3m = vf('DGS3MO', d);
    var sl = null, q = d; for (var i = 0; i < 9 && sl == null; i++) { sl = v('DRTSCILM', q); q = addM(q, -1); }
    var nlc = pct(nl, nl3), clc = pct(cl, cl6), oc = pct(oil, oil3), dc = pct(dx, dx3), cpi3 = ann3('CPILFESL', d);
    return [
      { k: 'vix', h: 1, name: '주식 변동성(VIX)', val: vf('VIXCLS', d), txt: f(vf('VIXCLS', d), 1), rule: '18 미만 양호, 25 넘으면 위험',
        s: st(vf('VIXCLS', d), function (x) { return x < 18; }, function (x) { return x > 25; }), ids: ['VIXCLS'] },
      { k: 'hy', h: 1, name: '하이일드 스프레드', val: hy, txt: f(hy, 2) + '%p (3개월 ' + sg(hy != null && hy3 != null ? hy - hy3 : null, 2) + ')', rule: '3.5 미만이고 3개월 상승폭 0.5 미만이면 양호, 5 넘으면 위험',
        s: hy == null ? null : hy > 5 ? 'risk' : (hy >= 3.5 || (hy3 != null && hy - hy3 >= 0.5)) ? 'caution' : 'good', ids: ['BAMLH0A0HYM2'] },
      { k: 'fsi', h: 1, name: '금융 스트레스 지수', val: vf('STLFSI4', d), txt: f(vf('STLFSI4', d), 2), rule: '0 미만 양호, 1 넘으면 위험',
        s: st(vf('STLFSI4', d), function (x) { return x < 0; }, function (x) { return x > 1; }), ids: ['STLFSI4'] },
      { k: 'usd', h: 1, name: '달러 3개월 변화', val: dc, txt: sg(dc, 1, '%'), rule: '±2% 안 양호, 4% 넘게 오르면 위험',
        s: dc == null ? null : Math.abs(dc) <= 2 ? 'good' : dc > 4 ? 'risk' : 'caution', ids: ['DTWEXBGS'] },
      { k: 'curve', h: 2, name: '장단기 금리차(10년-3개월)', val: t10 != null && t3m != null ? t10 - t3m : null, txt: sg(t10 != null && t3m != null ? t10 - t3m : null, 2, '%p'), rule: '0.5%p 넘으면 양호, 0 아래(역전)면 위험',
        s: st(t10 != null && t3m != null ? t10 - t3m : null, function (x) { return x > 0.5; }, function (x) { return x < 0; }), ids: ['DGS10', 'DGS3MO'] },
      { k: 'real', h: 2, name: '10년 실질금리', val: vf('DFII10', d), txt: f(vf('DFII10', d), 2) + '%', rule: '1.5% 미만 양호, 2.5% 넘으면 위험(자금 조달 부담)',
        s: st(vf('DFII10', d), function (x) { return x < 1.5; }, function (x) { return x > 2.5; }), ids: ['DFII10'] },
      { k: 'liq', h: 2, name: '순유동성 3개월 변화', val: nlc, txt: sg(nlc, 1, '%'), rule: '1% 넘게 늘면 양호, 1% 넘게 줄면 위험',
        s: st(nlc, function (x) { return x > 1; }, function (x) { return x < -1; }), ids: ['WALCL', 'WTREGEN', 'RRPONTSYD'] },
      { k: 'oil', h: 2, name: '유가 3개월 변화', val: oc, txt: sg(oc, 1, '%'), rule: '10% 미만 양호, 25% 넘으면 위험',
        s: st(oc, function (x) { return x < 10; }, function (x) { return x > 25; }), ids: ['DCOILWTICO'] },
      { k: 'sahm', h: 3, name: '샴 지표(경기침체 신호)', val: vf('SAHMREALTIME', d), txt: f(vf('SAHMREALTIME', d), 2) + '%p', rule: '0.3 미만 양호, 0.5 이상이면 위험',
        s: st(vf('SAHMREALTIME', d), function (x) { return x < 0.3; }, function (x) { return x >= 0.5; }), ids: ['SAHMREALTIME'] },
      { k: 'claims', h: 3, name: '실업수당 청구 6개월 변화', val: clc, txt: sg(clc, 1, '%'), rule: '5% 미만 양호, 15% 넘으면 위험',
        s: st(clc, function (x) { return x < 5; }, function (x) { return x > 15; }), ids: ['ICSA'] },
      { k: 'core', h: 3, name: '근원 CPI 최근 3개월 연율', val: cpi3, txt: f(cpi3, 1) + '%', rule: '2.5% 미만 양호, 3.5% 넘으면 위험',
        s: st(cpi3, function (x) { return x < 2.5; }, function (x) { return x > 3.5; }), ids: ['CPILFESL'] },
      { k: 'exp', h: 3, name: '5년 뒤 5년 기대물가', val: vf('T5YIFR', d), txt: f(vf('T5YIFR', d), 2) + '%', rule: '2.5% 미만 양호, 2.8% 넘으면 위험',
        s: st(vf('T5YIFR', d), function (x) { return x < 2.5; }, function (x) { return x > 2.8; }), ids: ['T5YIFR'] },
      { k: 'sent', h: 3, name: '소비심리(미시간)', val: vf('UMCSENT', d), txt: f(vf('UMCSENT', d), 1), rule: '70 넘으면 양호, 55 미만이면 위험',
        s: st(vf('UMCSENT', d), function (x) { return x > 70; }, function (x) { return x < 55; }), ids: ['UMCSENT'] },
      { k: 'sloos', h: 3, name: '은행 대출 기준 강화 비율', val: sl, txt: f(sl, 1) + '%', rule: '10% 미만 양호, 30% 넘으면 위험',
        s: st(sl, function (x) { return x < 10; }, function (x) { return x > 30; }), ids: ['DRTSCILM'] }
    ];
  }

  /* ================= 1. 한눈 요약 ================= */
  function panelSummary() {
    var d = lastD('DGS10'), now = CHECKS(d), prev = CHECKS(addM(d, -3));
    var have = now.filter(function (c) { return c.s; });
    var n = { good: 0, caution: 0, risk: 0 }; have.forEach(function (c) { n[c.s]++; });
    var tot = have.length || 1;
    var top = have.filter(function (c) { return c.s === 'risk'; }).map(function (c) { return c.name; });
    var hzName = { 1: '단기 (1개월 안팎)', 2: '중기 (3개월 안팎)', 3: '길게 (6~12개월)' };
    var hzWhat = { 1: '시장 불안 지표', 2: '금리·유동성·유가', 3: '고용·물가·소비·대출' };
    function hzState(h) {
      var xs = have.filter(function (c) { return c.h === h; }), sc = 0;
      xs.forEach(function (c) { sc += c.s === 'good' ? 1 : c.s === 'risk' ? -1 : 0; });
      var s = sc >= Math.ceil(xs.length / 2) ? 'good' : sc <= -Math.ceil(xs.length / 2) ? 'risk' : 'caution';
      return { s: s, xs: xs };
    }
    var hz = [1, 2, 3].map(function (h) { var r = hzState(h); r.h = h; return r; });
    var line = '점검 ' + have.length + '개 가운데 양호 ' + n.good + ', 주의 ' + n.caution + ', 위험 ' + n.risk + '개입니다. ' +
      hz.map(function (x) { return hzName[x.h].split(' ')[0] + ' ' + word(x.s); }).join(', ') + '.';
    var lights = '<div class="x-lights">' +
      '<div class="x-light good"><span>양호</span><b>' + n.good + '</b></div>' +
      '<div class="x-light warn"><span>주의</span><b>' + n.caution + '</b></div>' +
      '<div class="x-light bad"><span>위험</span><b>' + n.risk + '</b></div></div>' +
      '<div class="x-stack" aria-hidden="true"><div class="good" style="width:' + (n.good / tot * 100) + '%"></div><div class="warn" style="width:' + (n.caution / tot * 100) + '%"></div><div class="bad" style="width:' + (n.risk / tot * 100) + '%"></div></div>' +
      '<p class="x-line1">' + esc(line) + '</p>' +
      (top.length ? '<p class="x-note">위험으로 나온 것: ' + esc(top.join(', ')) + '</p>' : '') +
      (function () { var o = official(); return o ? '<p class="x-note">국면 판단(거시·매크로 국면 탭과 같음): 발표 지표 기준 <b>' + esc(o.data.name) + '</b>, 시장가격 기준 <b>' + esc(o.market.name) + '</b>.</p>' : ''; })();
    var hzHtml = '<div class="x-hz">' + hz.map(function (x) {
      return '<div><h3><span class="x-dot ' + cls(x.s) + '"></span>' + esc(hzName[x.h]) + '</h3><p class="x-' + cls(x.s) + '"><b>' + word(x.s) + '</b></p><p>' + esc(hzWhat[x.h]) + ': ' +
        x.xs.map(function (c) { return esc(c.name) + ' <span class="x-' + cls(c.s) + '">' + word(c.s) + '</span>'; }).join(', ') + '</p></div>';
    }).join('') + '</div>';
    var changed = now.filter(function (c, i) { return c.s && prev[i].s && c.s !== prev[i].s; });
    var watch = now.filter(function (c) { return c.s && c.s !== 'good'; }).sort(function (a, b) { return (a.s === 'risk' ? 0 : 1) - (b.s === 'risk' ? 0 : 1); });
    var next = '<ul class="x-checks">' +
      changed.map(function (c, i) { var p = prev[now.indexOf(c)]; return '<li><span class="x-dot ' + cls(c.s) + '"></span><b>' + esc(c.name) + '</b>: 3개월 전 ' + word(p.s) + ' → 지금 ' + word(c.s) + ' <small>(' + esc(c.txt) + ')</small></li>'; }).join('') +
      watch.filter(function (c) { return changed.indexOf(c) < 0; }).map(function (c) { return '<li><span class="x-dot ' + cls(c.s) + '"></span><b>' + esc(c.name) + '</b>: ' + word(c.s) + ' <small>(' + esc(c.txt) + ', 기준 ' + esc(c.rule) + ')</small></li>'; }).join('') +
      '</ul>';
    var table = '<div class="x-scroll"><table class="x-tbl"><thead><tr><th>점검 항목</th><th class="n">지금</th><th>판정</th><th>3개월 전</th><th>기준</th></tr></thead><tbody>' +
      now.map(function (c, i) {
        return '<tr><td>' + esc(c.name) + '</td><td class="n">' + (c.s ? esc(c.txt) : MISS) + '</td><td>' + (c.s ? '<span class="x-dot ' + cls(c.s) + '"></span>' + word(c.s) : MISS) + '</td><td>' + (prev[i].s ? word(prev[i].s) : '—') + '</td><td><small>' + esc(c.rule) + '</small></td></tr>';
      }).join('') + '</tbody></table></div>';
    var ids = []; now.forEach(function (c) { ids = ids.concat(c.ids); });
    return card('신호등으로 본 지금', lights + '<div class="x-src">기준: ' + ymK(d) + ' 월평균. 판정 기준은 이 대시보드가 정한 것이며 아래 표와 가이드 탭에 적었습니다.</div>', { sub: ymK(d) + ' 기준' }) +
      card('기간별로 나눠 보기', hzHtml + '<div class="x-src">항목을 기간별로 묶어 다수결로 판정했습니다.</div>') +
      card('다음에 볼 것', (next.indexOf('<li>') >= 0 ? next : '<p class="x-note">주의나 위험 항목이 없습니다.</p>') + '<div class="x-src">3개월 전과 판정이 바뀐 항목을 먼저, 그다음 주의·위험 항목을 적었습니다.</div>', { wide: false }) +
      card('점검 항목 전체', table + src(['VIXCLS', 'BAMLH0A0HYM2', 'STLFSI4', 'DFII10', 'SAHMREALTIME', 'T5YIFR', 'UMCSENT', 'DRTSCILM']), { wide: true });
  }

  /* ================= 2. 유동성 · 자금시장 ================= */
  function rangeRows(items) {
    return items.map(function (it) {
      var pts = months(24).map(function (d) { return it.fn ? it.fn(d) : v(it.id, d); }).filter(function (x) { return x != null; });
      if (pts.length < 6) return '<div class="x-range"><span>' + esc(it.name) + '</span><span>' + MISS + '</span><span></span></div>';
      var lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), cur = pts[pts.length - 1], p = hi === lo ? 50 : (cur - lo) / (hi - lo) * 100;
      var w = p >= 80 ? '2년 중 높은 편' : p <= 20 ? '2년 중 낮은 편' : '2년 중 가운데';
      return '<div class="x-range" title="' + esc(w) + '"><span>' + esc(it.name) + '</span><span class="bar"><s></s><i style="left:' + p.toFixed(0) + '%"></i></span><span class="n">' + f(cur, it.dec == null ? 2 : it.dec) + '</span></div>';
    }).join('');
  }
  function panelLiquidity() {
    var nl = months(24).map(function (d) { return [d, netLiq(d)]; });
    var base = nl.filter(function (p) { return p[1] != null; })[0], spb = null;
    months(24).some(function (d) { var x = v('SP500', d); if (x != null) { spb = x; return true; } return false; });
    var idx = [{ name: '순유동성 (처음=100)', pts: nl.map(function (p) { return [p[0], p[1] == null || !base ? null : p[1] / base[1] * 100]; }) },
      { name: 'S&P 500 (처음=100)', pts: ser('SP500', 24, function (x) { return spb ? x / spb * 100 : null; }) }];
    var nlLast = nl.filter(function (p) { return p[1] != null; }).pop();
    var c1 = card('순유동성과 주가', '<p class="x-note">순유동성 = 연준 총자산 − 재무부 계좌(TGA) − 역레포. 최신 ' + (nlLast ? ymK(nlLast[0]) + ' ' + f(nlLast[1], 3) + '조 달러' : '확인 못 함') + '.</p>' +
      lineChart(idx, { label: '순유동성과 S&P 500 비교', dec: 0 }) + src(['WALCL', 'WTREGEN', 'RRPONTSYD', 'SP500']), { wide: true });
    var c2 = card('은행 지급준비금과 연준 레포', lineChart([{ name: '지급준비금(조 달러)', pts: ser('WRESBAL', 24, function (x) { return x / 1e6; }) }], { dec: 2, label: '지급준비금' }) +
      lineChart([{ name: '연준 레포 대출(십억 달러, 월평균)', pts: ser('RPONTSYD', 24), color: 'var(--hot)' }], { dec: 1, h: 130, label: '연준 레포' }) +
      '<p class="x-note">레포 대출이 늘면 단기 자금이 빠듯하다는 뜻입니다.</p>' + src(['WRESBAL', 'RPONTSYD']));
    var carry = months(24).map(function (d) { var a = v('DGS10', d), b = v('IRLTLT01JPM156N', d); return [d, a == null || b == null ? null : a - b]; });
    var c3 = card('엔 캐리 여건', lineChart([{ name: '미·일 10년 금리차(%p)', pts: carry }], { dec: 2, label: '미일 금리차' }) +
      lineChart([{ name: '엔/달러', pts: ser('DEXJPUS', 24), color: 'var(--hot)' }], { dec: 0, h: 130, label: '엔달러' }) +
      '<p class="x-note">금리차가 줄고 엔화가 강해지면(엔/달러 하락) 엔을 빌려 투자한 돈이 되돌아갈 수 있습니다. 일본 2년 금리 월자료는 확인 못 해 10년물로 비교했습니다.</p>' + src(['DGS10', 'IRLTLT01JPM156N', 'DEXJPUS']));
    var sl = S('DRTSCILM').obs.slice(-10), dc = S('DRCCLACBS').obs.slice(-10);
    var c4 = card('은행 대출 태도', barChart(sl, { label: '대출 기준 강화 은행 비율', lab: function (d) { return d.slice(2, 4) + 'Q' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1); } }) +
      '<p class="x-note">기업 대출 기준을 강화한 은행 비율(%, 분기 설문). 0보다 크면 조이는 쪽입니다. 신용카드 연체율 최신 ' + (dc.length ? f(dc[dc.length - 1][1], 2) + '% (' + ymK(dc[dc.length - 1][0]) + ' 분기)' : '확인 못 함') + '.</p>' + src(['DRTSCILM', 'DRCCLACBS']));
    var c5 = card('실질금리와 MMF', lineChart([{ name: '10년 실질금리(%)', pts: ser('DFII10') }], { dec: 2, label: '실질금리' }) +
      lineChart([{ name: '개인 MMF 잔액(조 달러)', pts: ser('WRMFNS', 24, function (x) { return x / 1e3; }), color: 'var(--good)' }], { dec: 2, h: 130, label: 'MMF' }) +
      '<p class="x-note">MMF 잔액이 계속 쌓이면 대기 자금이 많다는 뜻이고, 실질금리가 높으면 그 돈이 위험자산으로 덜 움직입니다.</p>' + src(['DFII10', 'WRMFNS']));
    var c6 = card('2년 범위 안에서 지금 위치', '<p class="x-note">막대 왼쪽 끝이 최근 2년 최저, 오른쪽 끝이 최고입니다.</p>' + rangeRows([
      { name: '순유동성(조 달러)', fn: netLiq, dec: 3 }, { name: '지급준비금(조 달러)', fn: function (d) { var x = v('WRESBAL', d); return x == null ? null : x / 1e6; } },
      { name: '역레포(십억 달러)', id: 'RRPONTSYD', dec: 1 }, { name: '10년 실질금리', id: 'DFII10' }, { name: '하이일드 스프레드', id: 'BAMLH0A0HYM2' },
      { name: '달러 지수', id: 'DTWEXBGS', dec: 1 }, { name: '엔/달러', id: 'DEXJPUS', dec: 1 }, { name: 'MMF(십억 달러)', id: 'WRMFNS', dec: 0 },
      { name: '은행 대출(십억 달러)', id: 'TOTLL', dec: 0 }, { name: 'VIX', id: 'VIXCLS', dec: 1 }]) + src(['WRESBAL', 'TOTLL', 'DTWEXBGS']));
    return c1 + c2 + c3 + c4 + c5 + c6;
  }

  /* ================= 3. 채권 ================= */
  function panelBonds() {
    var ten = ['DGS3MO', 'DGS2', 'DGS5', 'DGS10', 'DGS30'], nm = ['3개월', '2년', '5년', '10년', '30년'];
    var d = lastD('DGS10');
    var rows = [['지금', d], ['1개월 전', addM(d, -1)], ['6개월 전', addM(d, -6)], ['1년 전', addM(d, -12)]];
    var tbl = '<div class="x-scroll"><table class="x-tbl"><thead><tr><th>시점</th>' + nm.map(function (x) { return '<th class="n">' + x + '</th>'; }).join('') + '<th class="n">10년-3개월</th><th class="n">10년-2년</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var vs = ten.map(function (id) { return v(id, r[1]); });
        return '<tr><td>' + r[0] + ' <small>(' + ym(r[1]) + ')</small></td>' + vs.map(function (x) { return '<td class="n">' + f(x, 2) + '</td>'; }).join('') +
          '<td class="n">' + sg(vs[3] != null && vs[0] != null ? vs[3] - vs[0] : null, 2) + '</td><td class="n">' + sg(vs[3] != null && vs[1] != null ? vs[3] - vs[1] : null, 2) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    // 곡선 모양 그림: 만기를 가로축으로, 시점별 선
    var W = 640, H = 200, L = 40, R = 10, T = 10, B = 24, all = [];
    rows.forEach(function (r) { ten.forEach(function (id) { var x = v(id, r[1]); if (x != null) all.push(x); }); });
    var lo = Math.min.apply(null, all) - 0.1, hi = Math.max.apply(null, all) + 0.1, g = '';
    function X(i) { return L + (W - L - R) * i / 4; } function Y(x) { return T + (H - T - B) * (1 - (x - lo) / (hi - lo)); }
    nm.forEach(function (n, i) { g += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + n + '</text>'; });
    for (var k = 0; k <= 3; k++) { var gv = lo + (hi - lo) * k / 3; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(gv) + '" y2="' + Y(gv) + '" style="stroke:var(--line)"/><text x="' + (L - 5) + '" y="' + (Y(gv) + 3) + '" text-anchor="end">' + f(gv, 1) + '</text>'; }
    var leg = '';
    rows.forEach(function (r, j) {
      var col = COLORS[j], dd = '';
      ten.forEach(function (id, i) { var x = v(id, r[1]); if (x != null) dd += (dd ? 'L' : 'M') + X(i) + ' ' + Y(x).toFixed(1) + ' '; });
      g += '<path d="' + dd + '" fill="none" style="stroke:' + col + '" stroke-width="' + (j === 0 ? 3 : 1.6) + '"' + (j ? ' stroke-dasharray="4 3"' : '') + '/>';
      leg += '<span><i style="background:' + col + '"></i>' + r[0] + '</span>';
    });
    var curve = '<svg class="x-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="수익률 곡선 비교">' + g + '</svg><div class="x-legend">' + leg + '</div>';
    var sp = [{ name: '10년-3개월', pts: months(24).map(function (m) { var a = v('DGS10', m), b = v('DGS3MO', m); return [m, a == null || b == null ? null : a - b]; }) },
      { name: '10년-2년', pts: months(24).map(function (m) { var a = v('DGS10', m), b = v('DGS2', m); return [m, a == null || b == null ? null : a - b]; }) }];
    return card('수익률 곡선: 지금과 과거', curve + tbl + src(ten), { wide: true }) +
      card('장단기 금리차 흐름', lineChart(sp, { dec: 2, zero: true, label: '금리차' }) + '<p class="x-note">0 아래는 짧은 만기 금리가 더 높은 역전 상태입니다.</p>' + src(['DGS10', 'DGS3MO', 'DGS2'])) +
      card('만기별 금리 2년 흐름', lineChart(ten.map(function (id, i) { return { name: nm[i], pts: ser(id) }; }), { dec: 2, label: '만기별 금리' }) + src(ten)) +
      card('시장이 보는 물가', lineChart([{ name: '10년 기대물가', pts: ser('T10YIE') }, { name: '5년 뒤 5년', pts: ser('T5YIFR') }, { name: '미시간 소비자 1년', pts: ser('MICH'), dash: true }], { dec: 2, label: '기대물가' }) +
        '<p class="x-note">채권시장 기대물가는 국채와 물가연동채 금리 차이로 계산한 값이고, 미시간 값은 설문입니다.</p>' + src(['T10YIE', 'T5YIFR', 'MICH'])) +
      card('실질금리와 명목금리', lineChart([{ name: '10년 명목', pts: ser('DGS10') }, { name: '10년 실질', pts: ser('DFII10') }], { dec: 2, label: '명목과 실질' }) + src(['DGS10', 'DFII10']));
  }

  /* ================= 4. 실물경제 ================= */
  function chgRow(id, name, dec) {
    var l = lastObs(id);
    if (!l) return '<tr><td>' + esc(name) + '</td><td colspan="4">' + MISS + '</td></tr>';
    var c = function (n) { var b = vf(id, addM(l[0], -n), 1); var x = pct(l[1], b); return '<td class="n ' + (x == null ? '' : x >= 0 ? 'x-rise' : 'x-fall') + '">' + sg(x, 1, '%') + '</td>'; };
    return '<tr><td>' + esc(name) + ' <small>(' + esc(S(id).unit) + ', ' + ym(l[0]) + ')</small></td><td class="n">' + f(l[1], dec == null ? 2 : dec) + '</td>' + c(1) + c(6) + c(12) + '</tr>';
  }
  function panelReal() {
    var cm = [['DCOILWTICO', 'WTI 원유'], ['DCOILBRENTEU', '브렌트 원유'], ['DHHNGSP', '천연가스'], ['PCOPPUSDM', '구리', 0], ['PALUMUSDM', '알루미늄', 0], ['PWHEAMTUSDM', '밀'], ['PMAIZMTUSDM', '옥수수'], ['PSOYBUSDM', '대두']];
    var c1 = card('원자재 가격 (월평균)', '<div class="x-scroll"><table class="x-tbl"><thead><tr><th>품목</th><th class="n">최신</th><th class="n">1개월</th><th class="n">6개월</th><th class="n">1년</th></tr></thead><tbody>' +
      cm.map(function (x) { return chgRow(x[0], x[1], x[2]); }).join('') + '</tbody></table></div><p class="x-note">붉은색은 상승, 푸른색은 하락입니다. 구리 11월 값은 아직 없습니다.</p>' + src(cm.map(function (x) { return x[0]; })), { wide: true });
    // 물가 열지도: 전월 대비 상승률을 연율로
    var hm = [['CPIAUCSL', 'CPI'], ['CPILFESL', '근원 CPI'], ['PCEPI', 'PCE'], ['PCEPILFE', '근원 PCE'], ['CPIMEDSL', '의료'], ['CUSR0000SEHF01', '전기요금']];
    var ms = months(12, 'CPIAUCSL');
    var heat = '<div class="x-scroll"><table class="x-tbl x-heat"><thead><tr><th>항목</th>' + ms.map(function (m) { return '<th class="n">' + ym(m) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      hm.map(function (h) {
        return '<tr><td>' + h[1] + '</td>' + ms.map(function (m) {
          var a = v(h[0], m), b = v(h[0], addM(m, -1));
          if (a == null || b == null) return '<td class="c">—</td>';
          var x = (Math.pow(a / b, 12) - 1) * 100, c = x < 1 ? 'h0' : x < 2 ? 'h1' : x < 3 ? 'h2' : x < 4 ? 'h3' : x < 6 ? 'h4' : 'h5';
          return '<td class="c ' + c + '">' + f(x, 1) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div><p class="x-note">칸 숫자는 전월 대비 상승률을 1년으로 환산한 값(%)입니다. 푸른 칸 1% 미만, 초록 2% 미만, 노랑 3~4%, 주황 4~6%, 붉은 칸 6% 이상. 빈칸(—)은 아직 발표가 없거나 비교할 달이 없는 경우입니다.</p>';
    var c2 = card('물가 열지도', heat + src(hm.map(function (x) { return x[0]; })), { wide: true });
    var gq = S('GDPNOW').obs.slice(-8);
    var c3 = card('성장률 추정 (GDPNow)', barChart(gq, { label: 'GDPNow 분기 추정', lab: function (d) { return d.slice(2, 4) + 'Q' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1); } }) +
      '<p class="x-note">애틀랜타 연은이 발표 전 분기 성장률(연율 %)을 추정한 값입니다. 분기마다 마지막 추정치를 적었습니다.</p>' + src(['GDPNOW']));
    // 고용 단계
    var d = lastD('PAYEMS');
    var cl = pct(avgN('ICSA', lastD('ICSA'), 3), avgN('ICSA', addM(lastD('ICSA'), -6), 3)), tp = pct(vf('TEMPHELPS', d), vf('TEMPHELPS', addM(d, -6))), jo = back('JTSJOL', 0), jo6 = back('JTSJOL', 6);
    var pm3 = (vf('PAYEMS', d) - vf('PAYEMS', addM(d, -3))) / 3, ur = vf('UNRATE', d), ur6 = vf('UNRATE', addM(d, -6));
    var wg = yoy('CES0500000003', d), sahm = vf('SAHMREALTIME', d);
    function s3(a, b, c) { var sc = a + b + c; return sc >= 1 ? 'good' : sc <= -1 ? 'risk' : 'caution'; }
    var lead = s3(cl < 5 ? 1 : cl > 15 ? -1 : 0, tp > 0 ? 1 : tp < -2 ? -1 : 0, jo != null && jo6 != null ? (jo >= jo6 ? 1 : -1) : 0);
    var coin = s3(pm3 > 75 ? 1 : pm3 < 25 ? -1 : 0, ur - ur6 <= 0 ? 1 : ur - ur6 >= 0.3 ? -1 : 0, 0);
    var lag = s3(wg > 3 ? 1 : wg < 2.5 ? -1 : 0, sahm < 0.3 ? 1 : sahm >= 0.5 ? -1 : 0, 0);
    var stages = '<div class="x-stages">' +
      '<div class="' + cls(lead) + '"><h3>1단계 먼저 움직이는 것 · ' + word(lead) + '</h3><p>실업수당 청구 6개월 변화 ' + sg(cl, 1, '%') + '</p><p>임시직 고용 6개월 변화 ' + sg(tp, 1, '%') + '</p><p>구인 건수 ' + f(jo, 0) + '천 건 (6개월 전 ' + f(jo6, 0) + ')</p></div>' +
      '<div class="' + cls(coin) + '"><h3>2단계 지금을 보여 주는 것 · ' + word(coin) + '</h3><p>고용 증가 최근 3개월 월평균 ' + f(pm3, 0) + '천 명</p><p>실업률 ' + f(ur, 1) + '% (6개월 전 ' + f(ur6, 1) + '%)</p></div>' +
      '<div class="' + cls(lag) + '"><h3>3단계 늦게 따라오는 것 · ' + word(lag) + '</h3><p>시간당 임금 1년 상승률 ' + f(wg, 1) + '%</p><p>샴 지표 ' + f(sahm, 2) + '%p (0.5 이상이면 침체 신호)</p></div></div>' +
      '<p class="x-note">고용은 보통 1단계부터 나빠지기 시작합니다. 기준 ' + ymK(d) + '.</p>';
    var c4 = card('고용 단계별 점검', stages + src(['ICSA', 'TEMPHELPS', 'JTSJOL', 'PAYEMS', 'UNRATE', 'CES0500000003', 'SAHMREALTIME']), { wide: true });
    var rs = ser('RRSFS', 24, function (x, m) { return yoy('RRSFS', m); });
    var c5 = card('소비', lineChart([{ name: '실질 소매판매 1년 변화(%)', pts: rs }], { dec: 1, zero: true, label: '실질 소매판매' }) +
      lineChart([{ name: '소비심리', pts: ser('UMCSENT'), color: 'var(--hot)' }, { name: '저축률(%)', pts: ser('PSAVERT'), color: 'var(--good)' }], { dec: 1, h: 150, label: '소비심리와 저축률' }) +
      '<p class="x-note">신용카드 연체율 최신 ' + (lastObs('DRCCLACBS') ? f(lastObs('DRCCLACBS')[1], 2) + '% (' + ymK(lastD('DRCCLACBS')) + ' 분기)' : '확인 못 함') + '.</p>' + src(['RRSFS', 'UMCSENT', 'PSAVERT', 'DRCCLACBS']));
    var c6 = card('주택', lineChart([{ name: '착공(천 호, 연율)', pts: ser('HOUST') }, { name: '허가', pts: ser('PERMIT'), dash: true }], { dec: 0, label: '주택 착공과 허가' }) + src(['HOUST', 'PERMIT']));
    return c1 + c2 + c3 + c4 + c5 + c6;
  }

  /* ================= 5. 글로벌 · 코인 · 국채 입찰 ================= */
  function panelGlobal() {
    var g10 = [['DGS10', '미국'], ['IRLTLT01DEM156N', '독일'], ['IRLTLT01GBM156N', '영국'], ['IRLTLT01JPM156N', '일본'], ['IRLTLT01KRM156N', '한국']];
    var d = lastD('IRLTLT01JPM156N');
    var tbl = '<table class="x-tbl"><thead><tr><th>나라</th><th class="n">' + ym(d) + '</th><th class="n">6개월 변화</th><th class="n">1년 변화</th></tr></thead><tbody>' +
      g10.map(function (x) { var a = v(x[0], d), b = v(x[0], addM(d, -6)), c = v(x[0], addM(d, -12)); return '<tr><td>' + x[1] + '</td><td class="n">' + f(a, 2) + '%</td><td class="n">' + sg(a != null && b != null ? a - b : null, 2, '%p') + '</td><td class="n">' + sg(a != null && c != null ? a - c : null, 2, '%p') + '</td></tr>'; }).join('') + '</tbody></table>';
    var c1 = card('주요국 10년 국채 금리', lineChart(g10.map(function (x) { return { name: x[1], pts: ser(x[0]) }; }), { dec: 1, label: '주요국 10년 금리' }) + tbl + src(g10.map(function (x) { return x[0]; }), '해외 금리는 OECD 월간 자료'), { wide: true });
    var fx = [['DTWEXBGS', '달러 지수(광의)', 1], ['DEXUSEU', '달러/유로', 4], ['DEXJPUS', '엔/달러', 2], ['DEXUSAL', '달러/호주달러', 4], ['DEXKOUS', '원/달러', 1]];
    var c2 = card('환율', '<table class="x-tbl"><thead><tr><th>통화</th><th class="n">최신</th><th class="n">1개월</th><th class="n">6개월</th><th class="n">1년</th></tr></thead><tbody>' + fx.map(function (x) { return chgRow(x[0], x[1], x[2]); }).join('') + '</tbody></table>' +
      '<p class="x-note">원/달러와 엔/달러는 숫자가 오르면 원화·엔화 약세입니다.</p>' + src(fx.map(function (x) { return x[0]; })));
    var sc = D.stablecoin_bn;
    var c3 = card('코인', lineChart([{ name: '비트코인(천 달러, 월평균)', pts: ser('CBBTCUSD', 24, function (x) { return x / 1000; }) }], { dec: 0, label: '비트코인' }) +
      '<p class="x-note">스테이블코인 시가총액: ' + (sc && sc.length ? f(sc[sc.length - 1][1], 1) + '십억 달러 (' + esc(sc[sc.length - 1][0]) + ' 기준' + (sc.length > 1 ? ', 한 달 전 ' + f(sc[sc.length - 2][1], 1) + '십억 달러' : '') + ')' : MISS + ' 자동 수집(DefiLlama)이 돌면 채워집니다.') + '</p>' + src(['CBBTCUSD'], '비트코인은 코인베이스 가격'));
    var au = (D.auctions || []).filter(function (a) { return !a.tips && !a.frn; });
    var c4 = card('미 국채 입찰 결과', (au.length ? '<div class="x-scroll"><table class="x-tbl"><thead><tr><th>입찰일</th><th>만기</th><th class="n">낙찰 금리</th><th class="n">응찰 배율</th></tr></thead><tbody>' +
      au.slice(0, 10).map(function (a) { return '<tr><td>' + esc(a.date) + '</td><td>' + esc(a.term) + '</td><td class="n">' + f(a.yield, 3) + '%</td><td class="n ' + (a.btc < 2.3 ? 'x-warn' : '') + '">' + f(a.btc, 2) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="x-note">응찰 배율이 낮으면(대략 2.3 미만) 수요가 약했다는 뜻입니다. 물가연동채와 변동금리채는 뺐습니다. 이 목록은 재무부 자료 ' + esc(D.auctions_as_of || '') + ' 사본 기준이라 그 뒤 입찰은 확인 못 함이며, 자동 수집이 돌면 최신으로 바뀝니다.</p>'
      : '<p class="x-note">입찰 결과: ' + MISS + '</p>') + '<div class="x-src">출처: 미 재무부 Fiscal Data, 국채 입찰 결과(auctions_query)</div>');
    return c1 + c2 + c3 + c4;
  }

  /* ================= 6. 섹터 · 테마 ================= */
  var SECT = ['기술', '통신', '경기소비재', '필수소비재', '헬스케어', '금융', '산업재', '소재', '에너지', '유틸리티', '부동산'];
  var PREF = { // 국면별로 흔히 거론되는 경향. +1 유리, 0 중립, -1 불리
    rec: [1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0],
    hot: [0, 0, 0, -1, -1, 1, 1, 1, 1, -1, -1],
    stag: [-1, 0, -1, 1, 1, -1, -1, 0, 1, 1, -1],
    slow: [0, 1, -1, 1, 1, -1, -1, -1, -1, 1, 0]
  };
  var WHAT = [
    { k: 'infl', axis: 'p', name: '물가가 더 오른다면', hint: '근원 물가·기대물가' },
    { k: 'oil', axis: 'p', name: '유가가 더 오른다면', hint: '원유·원자재' },
    { k: 'jobs', axis: 'g', name: '고용이 더 좋아진다면', hint: '고용·실업수당 청구' },
    { k: 'cons', axis: 'g', name: '소비가 더 좋아진다면', hint: '실질 소매판매' },
    { k: 'credit', axis: 'g', name: '금리·신용 여건이 풀린다면', hint: '스프레드·대출 태도' }
  ];
  var whatState = {};
  function themeList() {
    var agri = function (d) { var a = vf('PWHEAMTUSDM', d, 1), b = vf('PMAIZMTUSDM', d, 1), c = vf('PSOYBUSDM', d, 1); return a == null || b == null || c == null ? null : (a + b + c) / 3; };
    var T = [
      ['반도체', ['IPG3344S', 'PCU33443344']], ['AI·전자 주문', ['A34SNO']], ['전력·유틸리티', ['IPUTIL', 'CUSR0000SEHF01']],
      ['방산', ['ADEFNO']], ['설비투자', ['NEWORDER']], ['주택·건설', ['HOUST', 'PERMIT']], ['자동차', ['TOTALSA']],
      ['운송·물류', ['TSIFRGHT']], ['헬스케어', ['CPIMEDSL']], ['은행·대출', ['TOTLL']], ['에너지', ['DCOILWTICO']],
      ['금속·소재', ['PCOPPUSDM', 'PALUMUSDM']], ['농산물', ['_AGRI']], ['소비', ['RRSFS']], ['코인', ['CBBTCUSD']]
    ];
    function val(id, d) { return id === '_AGRI' ? agri(d) : vf(id, d, 1); }
    function lvl3(id, d) { var s = 0, c = 0; for (var i = 0; i < 3; i++) { var x = val(id, addM(d, -i)); if (x != null) { s += x; c++; } } return c ? s / c : null; }
    function chgAt(ids, d, n) { var xs = ids.map(function (id) { return pct(lvl3(id, d), lvl3(id, addM(d, -n))); }).filter(function (x) { return x != null; }); return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null; }
    var end = lastD('IPG3344S') || lastD('DGS10');
    var rows = T.map(function (t) { return { name: t[0], ids: t[1], c6: chgAt(t[1], end, 6), c12: chgAt(t[1], end, 12), c6p: chgAt(t[1], addM(end, -3), 6) }; });
    function rank(key) { var s = rows.filter(function (r) { return r[key] != null; }).sort(function (a, b) { return b[key] - a[key]; }); s.forEach(function (r, i) { r[key + 'r'] = i + 1; }); }
    rank('c6'); rank('c6p');
    return { rows: rows, end: end };
  }
  function panelSector() {
    var tl = timeline(), cur = tl[tl.length - 1];
    var strip = '<div class="x-tl" role="list">' + tl.map(function (m, i) {
      return '<button type="button" role="listitem" class="' + REG[m.reg].cls + (i === tl.length - 1 ? ' sel' : '') + '" data-i="' + i + '" title="' + ym(m.d) + ' ' + REG[m.reg].name + '" aria-label="' + ymK(m.d) + ' ' + REG[m.reg].name + '"></button>';
    }).join('') + '</div><div class="x-tl-x">' + tl.map(function (m, i) { return '<span>' + (i % 3 === 0 || i === tl.length - 1 ? ym(m.d) : '') + '</span>'; }).join('') + '</div>' +
      '<div class="x-key">' + Object.keys(REG).map(function (k) { return '<span><i class="' + REG[k].cls + '"></i>' + REG[k].name + ': ' + REG[k].desc + '</span>'; }).join('') + '</div>' +
      '<div class="x-tl-detail" id="xTlDetail"></div>';
    var o = official();
    var c1 = card('월별 방향 띠: 최근 24개월', '<p class="x-note">한 칸이 한 달입니다. 실물 지표가 3개월 전보다 좋아졌는지 나빠졌는지 방향만 보여 줍니다. 국면 이름은 거시·매크로 국면 탭 판단 하나만 씁니다' +
      (o ? ' (지금 발표 지표 기준 <b>' + esc(o.data.name) + '</b>)' : '') + '. 칸을 누르면 그달 근거가 나옵니다.</p>' + strip +
      src(['PAYEMS', 'UNRATE', 'RRSFS', 'ICSA', 'CPILFESL', 'T10YIE', 'DCOILWTICO'], '방향 기준은 가이드 탭'), { wide: true });
    var what = '<p class="x-note">지금 판단에서 출발해, 항목마다 한두 단계 더 나빠지거나 좋아진다고 가정해 보세요.</p><div class="x-what" id="xWhat">' + WHAT.map(function (w) {
      return '<div class="row"><span><b>' + esc(w.name) + '</b><br><small>' + esc(w.hint) + '</small></span><span class="x-steps" data-k="' + w.k + '">' +
        [-2, -1, 0, 1, 2].map(function (s) { return '<button type="button" data-s="' + s + '"' + (s === 0 ? ' class="on"' : '') + '>' + (s === 0 ? '그대로' : (s > 0 ? '+' : '−') + Math.abs(s)) + '</button>'; }).join('') + '</span></div>';
    }).join('') + '</div><div id="xWhatOut"></div>';
    var c2 = card('만약에 계산', what + '<div class="x-src">거시·매크로 국면 탭의 발표 지표 점수표에서 출발합니다. 한 단계는 지표 하나가 +1 또는 −1로 바뀌는 것과 같습니다. 예측이 아니라 판단이 얼마나 쉽게 바뀌는지 보는 도구입니다.</div>');
    var c3 = card('국면별 섹터 경향', '<div class="x-scroll"><table class="x-tbl x-pref" id="xPref"></table></div><p class="x-note">+는 그 국면에서 흔히 유리하다고 꼽히는 쪽, −는 불리하다고 꼽히는 쪽입니다. 일반적인 경향일 뿐 실제 수익과 다를 수 있고 투자 권유가 아닙니다.</p><div class="x-src">출처: 경기 국면별 업종 경향에 대한 일반적인 설명을 이 대시보드가 정리</div>');
    var th = themeList();
    var mx = 0; th.rows.forEach(function (r) { [r.c6, r.c12].forEach(function (x) { if (x != null) mx = Math.max(mx, Math.abs(x)); }); });
    mx = mx || 1;
    function hb(x) { if (x == null) return '<span class="x-hbar"><s></s></span>'; var w = Math.min(50, Math.abs(x) / mx * 50); return '<span class="x-hbar" title="' + sg(x, 1, '%') + '"><s></s><i class="' + (x >= 0 ? 'p' : 'm') + '" style="' + (x >= 0 ? 'left:50%' : 'left:' + (50 - w) + '%') + ';width:' + w + '%"></i></span>'; }
    var sorted = th.rows.slice().sort(function (a, b) { return (b.c6 == null ? -999 : b.c6) - (a.c6 == null ? -999 : a.c6); });
    var c4 = card('테마별 실물 흐름', '<div class="x-theme-row"><b>테마</b><small>6개월 변화</small><small>1년 변화</small></div>' + sorted.map(function (r) {
      return '<div class="x-theme-row"><span>' + esc(r.name) + '</span><span>' + hb(r.c6) + ' <small>' + sg(r.c6, 1, '%') + '</small></span><span>' + hb(r.c12) + ' <small>' + sg(r.c12, 1, '%') + '</small></span></div>';
    }).join('') + '<p class="x-note">주가가 아니라 각 테마의 실물 지표(생산, 주문, 가격, 판매)를 3개월 평균으로 고른 뒤 비교했습니다. 기준 ' + ymK(th.end) + '.</p>' +
      src(['IPG3344S', 'A34SNO', 'IPUTIL', 'ADEFNO', 'NEWORDER', 'HOUST', 'TOTALSA', 'TSIFRGHT', 'TOTLL'], '그 밖에 물가·원자재·코인 지표'), { wide: true });
    return c1 + c2 + c3 + c4;
  }
  function renderTlDetail(i) {
    var tl = timeline(), m = tl[i], box = document.getElementById('xTlDetail'); if (!box || !m) return;
    box.innerHTML = '<b>' + ymK(m.d) + ': ' + REG[m.reg].name + '</b> (성장 ' + sg(m.g, 0) + ', 물가 ' + sg(m.p, 0) + ')<br>' +
      m.parts.map(function (x) { return (x.axis === 'g' ? '성장' : '물가') + ' · ' + esc(x.name) + ' <b class="' + (x.s > 0 ? 'x-bad' : x.s < 0 ? 'x-good' : '') + '">' + sg(x.s, 0) + '</b> <small>(' + esc(x.txt) + ')</small>'; }).join('<br>');
    if (!m.parts.length) box.innerHTML += '<br>' + MISS;
    document.querySelectorAll('.x-tl button').forEach(function (b) { b.classList.toggle('sel', +b.getAttribute('data-i') === i); });
  }
  function renderWhat() {
    var o = official(), out = document.getElementById('xWhatOut'); if (!out) return;
    if (!o || !o.g.n || !o.i.n) { out.innerHTML = '<p class="x-note">거시·매크로 국면 탭의 점수표를 읽지 못했습니다. ' + MISS + '</p>'; renderPref(null, null); return; }
    var dg = 0, di = 0;
    WHAT.forEach(function (w) { var st = whatState[w.k] || 0; if (w.axis === 'g') dg += st; else di += st; });
    function clamp(x) { return Math.max(-1, Math.min(1, x)); }
    var gs = clamp((o.g.s + dg) / o.g.n), is = clamp((o.i.s + di) / o.i.n), nv = o.R.verdict(gs, is);
    var key = gs >= 0 ? (is >= 0 ? 'hot' : 'rec') : (is >= 0 ? 'stag' : 'slow');
    function meter(lbl, x) { return '<div class="x-meter"><span>' + lbl + '</span><span class="bar"><s></s><i style="left:' + ((x + 1) / 2 * 100) + '%"></i></span><b>' + sg(x, 2) + '</b></div>'; }
    var changed = nv.name !== o.data.name;
    out.innerHTML = meter('성장', gs) + meter('물가', is) +
      '<div class="x-result">' + (changed ? '판단이 <b>' + esc(o.data.name) + '</b>에서 <b>' + esc(nv.name) + '</b>(으)로 바뀝니다.' : '판단은 그대로 <b>' + esc(nv.name) + '</b>입니다.') +
      ' 성장·물가 점수는 지표 점수의 평균이고, 0 근처(±0.2 안)면 "경계"를 붙입니다.</div>';
    renderPref(key, o.dkey);
  }
  function renderPref(reg, base) {
    var t = document.getElementById('xPref'); if (!t) return;
    var ks = ['rec', 'hot', 'stag', 'slow'];
    t.innerHTML = '<thead><tr><th>섹터</th>' + ks.map(function (k) { return '<th class="c' + (k === reg ? ' cur' : '') + '">' + QN[k] + (k === base ? ' (지금)' : '') + (k === reg && reg !== base ? ' (가정)' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      SECT.map(function (s, i) { return '<tr><td>' + s + '</td>' + ks.map(function (k) { var x = PREF[k][i]; return '<td class="c' + (k === reg ? ' cur' : '') + ' ' + (x > 0 ? 'x-good' : x < 0 ? 'x-bad' : '') + '">' + (x > 0 ? '+' : x < 0 ? '−' : '·') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
  }

  /* ================= 7. 시장 흐름 ================= */
  var TILES = [
    ['SP500', 'S&P 500', 'p', 0], ['NASDAQCOM', '나스닥', 'p', 0], ['DJIA', '다우', 'p', 0], ['CBBTCUSD', '비트코인', 'p', 0],
    ['DCOILWTICO', 'WTI 원유', 'p', 1], ['PCOPPUSDM', '구리', 'p', 0], ['DTWEXBGS', '달러 지수', 'p', 1], ['DEXJPUS', '엔/달러', 'p', 1],
    ['DEXKOUS', '원/달러', 'p', 0], ['DGS10', '미 10년 금리', 'd', 2], ['VIXCLS', 'VIX', 'd', 1], ['BAMLH0A0HYM2', '하이일드 스프레드', 'd', 2]
  ];
  var tilePeriod = 3;
  function renderTiles() {
    var box = document.getElementById('xTiles'); if (!box) return;
    box.innerHTML = TILES.map(function (t) {
      var l = lastObs(t[0]);
      if (!l) return '<div class="x-tile"><div class="nm">' + esc(t[1]) + '</div><div class="v">' + MISS + '</div></div>';
      var b = vf(t[0], addM(l[0], -tilePeriod), 1), ch = t[2] === 'p' ? pct(l[1], b) : (b == null ? null : l[1] - b);
      var mag = ch == null ? 0 : t[2] === 'p' ? Math.abs(ch) : Math.abs(ch) * 10, lv = mag >= 10 ? 3 : mag >= 4 ? 2 : mag > 0 ? 1 : 0;
      var c = ch == null || lv === 0 ? '' : (ch > 0 ? 't-up' : 't-dn') + lv;
      return '<div class="x-tile ' + c + '"><div class="nm">' + esc(t[1]) + '</div><div class="v">' + (t[2] === 'p' ? sg(ch, 1, '%') : sg(ch, 2, 'p')) + '</div><div class="lv">' + f(l[1], t[3]) + ' · ' + ym(l[0]) + '</div></div>';
    }).join('');
    document.querySelectorAll('#xTileSeg button').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-n') === tilePeriod); });
  }
  function panelFlow() {
    var c1 = card('자산별 움직임', '<div class="x-seg" id="xTileSeg" role="group" aria-label="기간 선택">' + [[1, '1개월'], [3, '3개월'], [6, '6개월'], [12, '1년']].map(function (x) { return '<button type="button" data-n="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="x-grid-tiles" id="xTiles"></div><p class="x-note">월평균끼리 비교했습니다. 붉은색은 오름, 푸른색은 내림이고, 금리·VIX·스프레드는 %가 아니라 차이(p)입니다.</p>' + src(['SP500', 'NASDAQCOM', 'CBBTCUSD', 'DGS10']), { wide: true });
    var th = themeList(), rows = th.rows.filter(function (r) { return r.c6r; }).sort(function (a, b) { return a.c6r - b.c6r; });
    var c2 = card('테마 순위 변화 (3개월 전 대비)', '<table class="x-tbl"><thead><tr><th class="n">지금</th><th>테마</th><th class="n">3개월 전</th><th>변화</th></tr></thead><tbody>' + rows.map(function (r) {
      var dlt = r.c6pr ? r.c6pr - r.c6r : null;
      return '<tr><td class="n">' + r.c6r + '</td><td>' + esc(r.name) + '</td><td class="n">' + (r.c6pr || '—') + '</td><td class="' + (dlt > 0 ? 'x-good' : dlt < 0 ? 'x-bad' : '') + '">' + (dlt == null ? '—' : dlt > 0 ? '▲ ' + dlt + '계단' : dlt < 0 ? '▼ ' + (-dlt) + '계단' : '그대로') + '</td></tr>';
    }).join('') + '</tbody></table><p class="x-note">순위는 섹터·테마 탭의 6개월 실물 지표 변화 기준입니다. 펀드 자금 유출입 자료는 아닙니다.</p><div class="x-src">출처: 섹터·테마 탭과 같은 FRED 지표, 기준 ' + ymK(th.end) + '</div>');
    var sw = D.sectors_weekly, lad;
    if (sw && sw.SPY) {
      var names = { XLK: '기술', XLC: '통신', XLY: '경기소비재', XLP: '필수소비재', XLV: '헬스케어', XLF: '금융', XLI: '산업재', XLB: '소재', XLE: '에너지', XLU: '유틸리티', XLRE: '부동산' };
      function rel(sym, endBack, n) { var a = sw[sym], s = sw.SPY; if (!a || a.length < n + endBack + 1) return null; var i = a.length - 1 - endBack, j = s.length - 1 - endBack; return pct(a[i][1], a[i - n][1]) - pct(s[j][1], s[j - n][1]); }
      var rs = Object.keys(names).map(function (k) { return { k: k, n: names[k], now: rel(k, 0, 13), mom: rel(k, 0, 4), then: rel(k, 4, 13) }; }).sort(function (a, b) { return (b.now || -99) - (a.now || -99); });
      lad = '<table class="x-tbl"><thead><tr><th>섹터</th><th class="n">13주 상대</th><th class="n">4주 전</th><th>최근 4주</th></tr></thead><tbody>' + rs.map(function (r) {
        return '<tr><td>' + r.n + ' <small>' + r.k + '</small></td><td class="n">' + sg(r.now, 1, '%p') + '</td><td class="n">' + sg(r.then, 1, '%p') + '</td><td class="' + (r.mom > 0 ? 'x-good' : 'x-bad') + '">' + (r.mom > 0 ? '▲ 강해지는 중' : '▼ 약해지는 중') + '</td></tr>';
      }).join('') + '</tbody></table><div class="x-src">출처: 섹터 ETF 주간 종가(야후), S&P 500(SPY) 대비</div>';
    } else {
      lad = '<p class="x-note">섹터 ETF 가격: ' + MISS + '</p><p class="x-note">이 환경에서는 가격 자료에 접속하지 못했습니다. 자동 수집이 GitHub에서 돌면 섹터별 13주 상대 강도와 4주 전 대비 변화를 이 자리에 사다리 표로 채웁니다.</p>';
    }
    var c3 = card('섹터 강도 사다리', lad);
    var tech = [['SP500', 'S&P 500'], ['NASDAQCOM', '나스닥'], ['DJIA', '다우'], ['CBBTCUSD', '비트코인']];
    var c4 = card('추세 점검표', '<table class="x-tbl"><thead><tr><th>지수</th><th class="n">최근 월평균</th><th>6개월 평균 대비</th><th>12개월 평균 대비</th><th class="n">3개월 변화</th></tr></thead><tbody>' + tech.map(function (t) {
      var l = lastObs(t[0]); if (!l) return '<tr><td>' + t[1] + '</td><td colspan="4">' + MISS + '</td></tr>';
      var a6 = avgN(t[0], l[0], 6), a12 = avgN(t[0], l[0], 12), c3m = pct(l[1], vf(t[0], addM(l[0], -3), 1));
      function ab(a) { var x = pct(l[1], a); return '<span class="' + (x >= 0 ? 'x-good' : 'x-bad') + '">' + (x >= 0 ? '위 ' : '아래 ') + sg(x, 1, '%') + '</span>'; }
      return '<tr><td>' + t[1] + '</td><td class="n">' + f(l[1], 0) + '</td><td>' + ab(a6) + '</td><td>' + ab(a12) + '</td><td class="n">' + sg(c3m, 1, '%') + '</td></tr>';
    }).join('') + '</tbody></table><p class="x-note">월평균 자료로 본 추세입니다. 일별 가격이 필요한 RSI, MACD, 50일·200일 이동평균은 ' + MISS + '</p>' + src(['SP500', 'NASDAQCOM', 'DJIA', 'CBBTCUSD']));
    var fn = D.fed_news || [];
    function tag(t) { return /FOMC|monetary policy|projections/i.test(t) ? '통화정책' : /capital|rule|stress|liquidity/i.test(t) ? '규제' : /enforcement|approval|application/i.test(t) ? '감독' : /minutes/i.test(t) ? '회의록' : '기타'; }
    var c5 = card('연준 발표 목록', fn.length ? '<table class="x-tbl"><tbody>' + fn.map(function (x) { return '<tr><td style="white-space:nowrap">' + esc(x[0]) + '</td><td><small class="x-warn">' + tag(x[1]) + '</small></td><td>' + esc(x[1]) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="x-note">' + MISS + '</p>',
      { wide: true }).replace('</section>', '<div class="x-src">출처: 연준 보도자료 RSS (federalreserve.gov), 제목은 원문 그대로. 분류는 제목 낱말로 자동으로 붙였습니다.</div></section>');
    return c1 + c2 + c3 + c4 + c5;
  }

  /* ================= 8. 포트폴리오 계산기 ================= */
  var PROF = [
    { n: '안정형', r: { 주식: [10, 20], 채권: [50, 60], 현금: [20, 30], '금·대체': [5, 10] } },
    { n: '안정추구형', r: { 주식: [25, 35], 채권: [40, 50], 현금: [10, 20], '금·대체': [5, 10] } },
    { n: '위험중립형', r: { 주식: [40, 50], 채권: [30, 40], 현금: [5, 15], '금·대체': [5, 10] } },
    { n: '적극투자형', r: { 주식: [55, 65], 채권: [20, 30], 현금: [5, 10], '금·대체': [5, 10] } },
    { n: '공격투자형', r: { 주식: [70, 85], 채권: [5, 15], 현금: [0, 10], '금·대체': [5, 10] } }
  ];
  function panelPortfolio() {
    var body = '<div class="x-form">' +
      '<label>투자할 금액 (만 원)<input type="number" id="pfAmt" min="0" step="100" value="1000"></label>' +
      '<div>투자 성향<div class="x-prof" id="pfProf">' + PROF.map(function (p, i) { return '<label><input type="radio" name="pfProf" value="' + i + '"' + (i === 2 ? ' checked' : '') + '>' + p.n + '</label>'; }).join('') + '</div></div>' +
      '<label>돈을 쓸 때까지 남은 기간<select id="pfTerm"><option value="0">1년 미만</option><option value="1" selected>1~3년</option><option value="2">3~5년</option><option value="3">5년 이상</option></select></label>' +
      '<label><span><input type="checkbox" id="pfOk"> 이 계산은 교육용 참고 범위이고 투자 권유가 아니라는 점을 이해했습니다</span></label>' +
      '</div><div id="pfOut" class="x-alloc"></div>';
    return card('자산 배분 범위 계산', body + '<div class="x-src">이 대시보드가 정한 일반 범위입니다. 입력값은 이 브라우저에만 저장되고 어디로도 보내지 않습니다.</div>', { wide: true });
  }
  function renderPortfolio() {
    var out = document.getElementById('pfOut'); if (!out) return;
    var amt = +document.getElementById('pfAmt').value || 0, pi = +((document.querySelector('input[name=pfProf]:checked') || {}).value || 2),
      term = +document.getElementById('pfTerm').value, ok = document.getElementById('pfOk').checked;
    try { localStorage.setItem('x_pf', JSON.stringify({ a: amt, p: pi, t: term, ok: ok })); } catch (e) {}
    if (!ok) { out.innerHTML = '<p class="x-note">위 확인란을 체크하면 결과가 나옵니다.</p>'; return; }
    var r = JSON.parse(JSON.stringify(PROF[pi].r)), notes = [];
    if (term === 0) { r['주식'] = [Math.max(0, r['주식'][0] - 10), Math.max(0, r['주식'][1] - 10)]; r['현금'] = [r['현금'][0] + 10, r['현금'][1] + 10]; notes.push('기간이 1년 미만이라 주식 범위를 10%p 낮추고 현금을 그만큼 높였습니다.'); }
    var o = official(), reg = o ? o.dkey : null, rname = o ? o.data.name : '확인 못 함';
    if (reg === 'stag' || reg === 'hot') { r['금·대체'] = [r['금·대체'][0] + 5, r['금·대체'][1] + 5]; r['채권'] = [Math.max(0, r['채권'][0] - 5), Math.max(0, r['채권'][1] - 5)]; notes.push('지금 국면 판단(발표 지표 기준 ' + rname + ')이 물가 부담 쪽이라 금·대체를 5%p 높이고 채권을 5%p 낮췄습니다.'); }
    else notes.push('지금 국면 판단(' + rname + ')으로는 따로 조정하지 않았습니다.');
    out.innerHTML = Object.keys(r).map(function (k) {
      var a = r[k];
      return '<div class="row"><span>' + k + '</span><span class="bar"><i style="left:' + a[0] + '%;width:' + Math.max(1, a[1] - a[0]) + '%"></i></span><span>' + a[0] + '~' + a[1] + '% · ' + f(amt * a[0] / 100, 0) + '~' + f(amt * a[1] / 100, 0) + '만 원</span></div>';
    }).join('') + '<p class="x-note">' + notes.map(esc).join(' ') + ' 세금, 수수료, 비상금, 대출 상황은 반영하지 않았습니다.</p>';
  }

  /* ================= 가이드 ================= */
  function panelGuide() {
    var cks = CHECKS(lastD('DGS10'));
    var sources = Object.keys(D.series).filter(function (id) { return S(id).obs.length; }).map(function (id) { return S(id).label + ' (' + id + ', 최신 ' + ym(lastD(id)) + ')'; });
    var miss = Object.keys(D.series).filter(function (id) { return !S(id).obs.length; }).map(function (id) { return S(id).label; });
    if (!D.sectors_weekly) miss.push('섹터 ETF 가격');
    if (!D.move_weekly) miss.push('채권 변동성 MOVE');
    if (!D.kospi_weekly) miss.push('코스피');
    if (!D.stablecoin_bn) miss.push('스테이블코인 시가총액');
    miss.push('RSI·MACD 등 일별 기술 지표');
    var b = '<div class="x-guide">' +
      '<h3>이 화면을 보는 순서</h3><ol><li>한눈 요약에서 신호등 칸 수와 기간별 판정을 봅니다.</li><li>주의나 위험이 나온 묶음의 탭으로 들어가 그래프를 봅니다.</li><li>섹터·테마 탭에서 만약에 계산으로 판단이 얼마나 쉽게 바뀌는지 확인합니다.</li></ol>' +
      '<h3>탭 설명</h3><dl>' +
      '<dt>거시·매크로 국면</dt><dd>지표로 본 국면과 시장 가격으로 본 국면을 나란히 보여 줍니다(기존 화면).</dd>' +
      '<dt>한눈 요약</dt><dd>14개 점검 항목을 양호·주의·위험으로 나누고, 3개월 전과 달라진 것을 먼저 보여 줍니다.</dd>' +
      '<dt>유동성·자금</dt><dd>순유동성, 지급준비금, 연준 레포, 엔 캐리, 은행 대출 태도, MMF, 2년 범위 안 위치.</dd>' +
      '<dt>채권</dt><dd>수익률 곡선 비교, 장단기 금리차, 기대물가.</dd>' +
      '<dt>실물경제</dt><dd>원자재, 물가 열지도, GDPNow, 고용 3단계, 소비, 주택.</dd>' +
      '<dt>글로벌·코인</dt><dd>주요국 10년 금리, 환율, 비트코인, 미 국채 입찰.</dd>' +
      '<dt>섹터·테마</dt><dd>월별 방향 띠, 만약에 계산, 국면별 섹터 경향, 테마별 실물 지표 흐름.</dd>' +
      '<dt>시장 흐름</dt><dd>자산별 움직임 격자, 테마 순위 변화, 섹터 강도, 추세 점검, 연준 발표.</dd>' +
      '<dt>포트폴리오</dt><dd>성향과 기간으로 자산 배분 범위를 계산합니다. 투자 권유가 아닙니다.</dd></dl>' +
      '<h3>국면 판단은 하나만</h3><p>국면 이름(골디락스, 리플레이션, 스태그플레이션, 둔화·디스인플레이션)은 거시·매크로 국면 탭의 판단만 씁니다. 그 탭은 발표 지표 기준과 시장가격 기준 두 가지를 나란히 보여 주고, 다른 탭의 요약, 만약에 계산, 포트폴리오 조정도 그 판단을 그대로 가져옵니다.</p><h3>월별 방향 띠</h3><p>달마다 최근 3개월을 그전 3개월과 비교해 방향만 셉니다. 성장: 고용 증가 속도, 실업률, 실질 소매판매, 실업수당 청구. 물가: 근원 CPI와 CPI의 1년 상승률, 기대물가, 유가. 국면 이름을 붙이지 않고 성장↑·↓, 물가↑·↓로만 표시합니다.</p>' +
      '<h3>신호등 기준</h3><table class="x-tbl"><tbody>' + cks.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.rule) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h3>용어 풀이</h3><dl><dt>순유동성</dt><dd>연준 총자산에서 재무부 계좌와 역레포를 뺀 값. 시장에 실제로 풀린 돈의 대략적인 크기입니다.</dd>' +
      '<dt>실질금리</dt><dd>물가를 뺀 금리. 높을수록 돈을 빌려 투자하기 부담스럽습니다.</dd>' +
      '<dt>하이일드 스프레드</dt><dd>신용등급 낮은 회사채 금리와 국채 금리 차이. 벌어지면 시장이 위험을 걱정한다는 뜻입니다.</dd>' +
      '<dt>샴 지표</dt><dd>실업률 3개월 평균이 지난 1년 최저보다 얼마나 올랐는지. 0.5 이상이면 과거에 대개 경기침체였습니다.</dd>' +
      '<dt>응찰 배율</dt><dd>국채 입찰에 들어온 금액을 발행 금액으로 나눈 값. 낮을수록 수요가 약합니다.</dd></dl>' +
      '<h3>자료와 갱신</h3><p>' + esc(D.note || '') + ' 자료 기준: ' + esc(D.generated_at || '') + '. 자동 수집 초안(fetch_ext.py)이 GitHub에서 돌면 매일 새로 받습니다(아직 올리지 않음).</p>' +
      '<p><b>확인 못 함:</b> ' + esc(miss.join(', ')) + '</p>' +
      '<details><summary>쓰는 지표 전체 (' + sources.length + '개)</summary><p class="x-note">' + esc(sources.join(' · ')) + '</p></details></div>';
    return card('가이드', b, { wide: true });
  }

  /* ================= 탭 연결 ================= */
  var TABS = [
    ['summary', '한눈 요약', panelSummary], ['liq', '유동성·자금', panelLiquidity], ['bond', '채권', panelBonds], ['real', '실물경제', panelReal],
    ['glob', '글로벌·코인', panelGlobal], ['sect', '섹터·테마', panelSector], ['flow', '시장 흐름', panelFlow], ['pf', '포트폴리오', panelPortfolio], ['guide', '가이드', panelGuide]
  ];
  var built = {};
  function showExt(key, base) {
    var pm = document.getElementById('panel-macro'), ps = document.getElementById('panel-stock');
    if (key) { if (pm) pm.hidden = true; if (ps) ps.hidden = true; }
    else if (base) { if (pm) pm.hidden = base !== 'macro'; if (ps) ps.hidden = base !== 'stock'; }
    TABS.forEach(function (t) {
      var p = document.getElementById('panel-x-' + t[0]); if (!p) return;
      if (t[0] === key && !built[key]) {
        try { p.innerHTML = t[2](); } catch (e) { p.innerHTML = '<section class="card x-wide"><p class="x-note">이 화면을 그리지 못했습니다: ' + esc(e.message) + '</p></section>'; }
        built[key] = true; afterBuild(key);
      }
      p.hidden = t[0] !== key;
    });
    if (key) {
      document.querySelectorAll('.tabs-main button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === 'x-' + key); });
      var h1 = document.querySelector('h1'), kick = document.querySelector('.kicker'), pill = document.getElementById('macroPill');
      var t = TABS.filter(function (x) { return x[0] === key; })[0];
      if (h1) h1.textContent = t[1];
      if (kick) kick.textContent = 'US MACRO & MARKET · ' + t[1];
      if (pill) pill.style.display = '';
    }
    try { sessionStorage.setItem('x_tab', key || ''); } catch (e) {}
  }
  function afterBuild(key) {
    if (key === 'sect') {
      renderTlDetail(timeline().length - 1); renderWhat();
      document.querySelectorAll('.x-tl button').forEach(function (b) { b.addEventListener('click', function () { renderTlDetail(+b.getAttribute('data-i')); }); });
      document.querySelectorAll('#xWhat .x-steps').forEach(function (g) {
        g.addEventListener('click', function (e) {
          var b = e.target.closest('button'); if (!b) return;
          whatState[g.getAttribute('data-k')] = +b.getAttribute('data-s');
          g.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
          renderWhat();
        });
      });
    }
    if (key === 'flow') {
      renderTiles();
      document.querySelectorAll('#xTileSeg button').forEach(function (b) { b.addEventListener('click', function () { tilePeriod = +b.getAttribute('data-n'); renderTiles(); }); });
    }
    if (key === 'pf') {
      try { var s = JSON.parse(localStorage.getItem('x_pf') || 'null'); if (s) { document.getElementById('pfAmt').value = s.a; document.getElementById('pfTerm').value = s.t; var r = document.querySelector('input[name=pfProf][value="' + s.p + '"]'); if (r) r.checked = true; document.getElementById('pfOk').checked = !!s.ok; } } catch (e) {}
      ['pfAmt', 'pfTerm', 'pfOk'].forEach(function (id) { var el = document.getElementById(id); el.addEventListener('input', renderPortfolio); el.addEventListener('change', renderPortfolio); });
      document.querySelectorAll('input[name=pfProf]').forEach(function (el) { el.addEventListener('change', renderPortfolio); });
      renderPortfolio();
    }
  }
  function themeBtn() {
    var meta = document.querySelector('.meta'); if (!meta) return;
    var modes = [['', '화면: 자동'], ['light', '화면: 밝게'], ['dark', '화면: 어둡게']], cur = '';
    try { cur = localStorage.getItem('x_theme') || ''; } catch (e) {}
    var b = document.createElement('button'); b.type = 'button'; b.className = 'x-theme-btn';
    function apply() { if (cur) document.documentElement.setAttribute('data-theme', cur); else document.documentElement.removeAttribute('data-theme'); b.textContent = modes.filter(function (m) { return m[0] === cur; })[0][1]; }
    b.addEventListener('click', function () { var i = modes.map(function (m) { return m[0]; }).indexOf(cur); cur = modes[(i + 1) % 3][0]; try { localStorage.setItem('x_theme', cur); } catch (e) {} apply(); });
    apply(); meta.appendChild(b);
  }
  function mount() {
    var nav = document.querySelector('.tabs-main'), ps = document.getElementById('panel-stock');
    if (!nav || !ps) return;
    var stockBtn = nav.querySelector('[data-tab="stock"]'), macroBtn = nav.querySelector('[data-tab="macro"]');
    TABS.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-tab', 'x-' + t[0]); b.textContent = t[1];
      b.addEventListener('click', function () { showExt(t[0]); });
      if (t[0] === 'guide') nav.appendChild(b); else nav.insertBefore(b, stockBtn);
      var p = document.createElement('div'); p.id = 'panel-x-' + t[0]; p.className = 'x-panel'; p.hidden = true;
      ps.parentNode.appendChild(p);
    });
    [macroBtn, stockBtn].forEach(function (b) { if (b) b.addEventListener('click', function () { showExt('', b.getAttribute('data-tab')); }); });
    var saved = ''; try { saved = sessionStorage.getItem('x_tab') || ''; } catch (e) {}
    if (saved && TABS.some(function (t) { return t[0] === saved; })) showExt(saved);
  }
  function start(data) {
    D = data; MAP = {}; TL = null; themeBtn(); mount();
    document.addEventListener('rv:update', function () { ['summary', 'sect', 'pf'].forEach(function (k) { if (built[k]) { built[k] = false; var p = document.getElementById('panel-x-' + k); if (p && !p.hidden) showExt(k); } }); });
  }
  window.__xExt = { start: start, _t: { CHECKS: CHECKS, timeline: timeline, themeList: themeList, panels: TABS } };
  fetch('ext-data.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(start).catch(function () {
      var nav = document.querySelector('.tabs-main');
      if (nav) { var n = document.createElement('p'); n.className = 'x-note'; n.textContent = '추가 화면 자료(ext-data.json)를 불러오지 못했습니다. 확인 못 함.'; nav.parentNode.insertBefore(n, nav.nextSibling); }
    });
})();
