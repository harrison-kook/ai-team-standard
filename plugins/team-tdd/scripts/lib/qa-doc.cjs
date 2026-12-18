// 시험 문서(project-docs/qa/<YYYYMMDD>-<기능ID>.md) 읽기·검사·집계. 형식은 templates/project-docs/qa/_template.md(qa-v1).
// 절 제목과 표 머리글은 글자 그대로 고정이다. 셀 안 줄바꿈은 <br>, 셀 안 | 는 \| 로 쓴다.
'use strict';
const fs = require('fs');
const path = require('path');

const TEMPLATE_VERSION = 'qa-v1';

/** 표가 있는 절: 제목 → 머리글. required 이면 표가 꼭 있어야 한다. */
const SECTIONS = [
  { key: 'env', title: '시험 환경', headers: ['항목', '값'], required: false },
  { key: 'cases', title: '시험 케이스', headers: ['시험ID', '요구사항ID', '기능ID', '화면ID', '시험 항목', '구분', '사전조건', '시험 절차', '입력 데이터', '예상 결과', '자동화 테스트'], required: true },
  { key: 'results', title: '시험 결과', headers: ['시험ID', '실제 결과', '판정', '시험일', '결함ID', '조치', '재시험', '증빙'], required: true },
  { key: 'defects', title: '결함', headers: ['결함ID', '시험ID', '내용', '심각도', '조치', '조치 커밋', '상태'], required: false },
  { key: 'reviews', title: 'QA 리뷰', headers: ['수준', '위치', '지적', '조치'], required: false },
  { key: 'screens', title: '화면 대조', headers: ['화면·상태', '항목', '설계', '실제', '처리'], required: false },
];

/** 정해진 값(빈칸 허용 여부 포함) */
const ALLOWED = {
  cases: { 구분: { values: ['정상', '오류', '경계', '권한'], empty: false } },
  results: { 판정: { values: ['Pass', 'Fail', 'N/A'], empty: true } },
  defects: { 심각도: { values: ['상', '중', '하'], empty: false }, 상태: { values: ['열림', '조치', '종료'], empty: false } },
  reviews: { 수준: { values: ['Must', 'Should', 'Nit'], empty: false } },
};

const CASE_ID_RE = /^TC-(.+)-(\d{3})$/;
const DEFECT_ID_RE = /^DF-(.+)-(\d{2})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PLACEHOLDER_RE = /<[^<>\s][^<>]*>/;
const ISOLATION_TITLE = '격리 검사';

/** 실제 달력 날짜인 YYYY-MM-DD 인가(2026-13-45·2026-02-30 은 아니다) */
function isDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** 파일 이름 조각으로 쓸 수 있는 값인가(기능ID·버전): 영문·숫자·. _ - 만, .. 은 안 된다 */
const isSafeName = (s) => /^[0-9A-Za-z._-]+$/.test(String(s || '')) && !String(s).includes('..');

/** 앞의 UTF-8 BOM 을 뗀다(메모장 등이 붙인다) */
const stripBom = (s) => String(s).replace(/^\uFEFF/, '');

/** 머리말(---로 둘러싼 key: value). 배열은 [a, b] 형식만. list-docs.cjs 와 같은 규칙. */
function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    const quoted = /^(["'])(.*)\1$/.exec(v);
    if (quoted) v = quoted[2];
    if (v.startsWith('[') && v.endsWith(']')) {
      v = v
        .slice(1, -1)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    }
    data[kv[1]] = v;
  }
  return { data, lines: m[0].split(/\r?\n/).length };
}

/** 표 한 줄을 셀로 나눈다(\| 는 셀 안 글자). 셀 값은 <br> → 줄바꿈, \| → | */
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '\\|';
      i++;
    } else if (s[i] === '|') {
      cells.push(cur);
      cur = '';
    } else cur += s[i];
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}
const cellValue = (c) => c.replace(/<br\s*\/?>/gi, '\n').replace(/\\\|/g, '|');

/** 표 셀에 쓸 값(줄바꿈 → <br>, | → \|) */
function escapeCell(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');
}

const isSeparator = (line) => /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line.trim());

/** 마크다운 한 파일을 읽는다. 오류·경고는 { file, line, message } */
function parseQaDoc(text, file) {
  const out = { file, meta: {}, env: [], cases: [], results: [], defects: [], reviews: [], screens: [], isolation: null, errors: [], warnings: [] };
  const err = (line, message) => out.errors.push({ file, line, message });
  const warn = (line, message) => out.warnings.push({ file, line, message });
  text = stripBom(text);
  const lines = text.split(/\r?\n/);

  const fm = parseFrontMatter(text);
  if (!fm) err(1, '머리말(--- 로 둘러싼 template·date·features 등)이 없습니다');
  else {
    out.meta = fm.data;
    if (fm.data.template !== TEMPLATE_VERSION) err(1, `머리말 template 은 ${TEMPLATE_VERSION} 이어야 합니다(지금: ${fm.data.template || '없음'})`);
    if (!isDate(fm.data.date)) err(1, '머리말 date 는 실제 날짜인 YYYY-MM-DD 형식이어야 합니다');
    if (!Array.isArray(fm.data.features) || !fm.data.features.length) err(1, '머리말 features 에 기능ID 가 하나 이상 있어야 합니다(예: [OR1])');
    else if (fm.data.features.some((f) => PLACEHOLDER_RE.test(f))) err(1, '머리말 features 에 자리표시자(<기능ID>)가 남아 있습니다');
    for (const k of ['testers', 'screens']) if (typeof fm.data[k] === 'string') fm.data[k] = fm.data[k] ? [fm.data[k]] : [];
    for (const [k, v] of Object.entries(fm.data)) {
      if (k === 'template' || k === 'features') continue;
      const left = (Array.isArray(v) ? v : [v]).filter((x) => PLACEHOLDER_RE.test(String(x)));
      if (left.length) warn(1, `머리말 ${k} 에 자리표시자가 남아 있습니다: ${left.join(', ')}`);
    }
  }

  // 절 나누기(코드 블록 안의 ## 와 | 는 무시)
  const sections = new Map();
  let current = null;
  let inCode = false;
  const isoLines = []; // "## 격리 검사" 절의 코드 블록 줄
  for (let i = fm ? fm.lines : 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      if (current && current.title === ISOLATION_TITLE && sections.get(ISOLATION_TITLE) === current) isoLines.push(l);
      continue;
    }
    if (l.startsWith('## ')) {
      current = { title: l.slice(3).trim(), lines: [] };
      if (!sections.has(current.title)) sections.set(current.title, current);
      else if (SECTIONS.some((x) => x.title === current.title)) err(i + 1, `"## ${current.title}" 절이 두 번 있습니다. 한 절에 모읍니다(뒤의 절은 읽지 않는다)`);
      continue;
    }
    if (current) current.lines.push({ no: i + 1, text: l });
  }

  for (const sec of SECTIONS) {
    const s = sections.get(sec.title);
    if (!s) {
      if (sec.required) err(0, `"## ${sec.title}" 절이 없습니다(템플릿의 절 제목을 그대로 둡니다)`);
      continue;
    }
    const start = s.lines.findIndex((l) => l.text.trim().startsWith('|'));
    if (start < 0) {
      if (sec.required) err(s.lines.length ? s.lines[0].no : 0, `"## ${sec.title}" 절에 표가 없습니다`);
      continue;
    }
    const headerLine = s.lines[start];
    const header = splitRow(headerLine.text);
    if (header.join('|') !== sec.headers.join('|')) {
      err(headerLine.no, `"## ${sec.title}" 표 머리글이 템플릿과 다릅니다. 열을 더하거나 순서를 바꾸지 않습니다(기대: | ${sec.headers.join(' | ')} |)`);
      continue;
    }
    const sepLine = s.lines[start + 1];
    if (!sepLine || !isSeparator(sepLine.text)) {
      err(headerLine.no + 1, `"## ${sec.title}" 표 머리글 아래에 구분 줄(|---|)이 없습니다`);
      continue;
    }
    for (let j = start + 2; j < s.lines.length; j++) {
      const l = s.lines[j];
      if (!l.text.trim().startsWith('|')) {
        const more = s.lines.slice(j + 1).find((x) => x.text.trim().startsWith('|'));
        if (more) err(more.no, `"## ${sec.title}" 표 중간에 빈 줄(또는 표가 아닌 줄)이 있어 이 행부터 읽지 않았습니다. 표 행 사이에 빈 줄을 두지 않습니다`);
        break;
      }
      const cells = splitRow(l.text);
      if (cells.every((c) => c === '')) continue;
      if (cells.length !== sec.headers.length) {
        err(l.no, `"## ${sec.title}" 표의 열 수가 머리글과 다릅니다(${cells.length}/${sec.headers.length}). 셀 안 | 는 \\| 로 씁니다`);
        continue;
      }
      const row = { line: l.no };
      sec.headers.forEach((h, k) => (row[h] = cellValue(cells[k])));
      out[sec.key].push(row);
    }
  }

  // 격리 검사(코드 블록). 결과서 "격리 검사" 시트에 쓴다. 없거나 결과 줄이 없으면 경고만
  const iso = sections.get(ISOLATION_TITLE);
  if (!iso) warn(0, `"## ${ISOLATION_TITLE}" 절이 없습니다(결과서 격리 검사 시트가 빈칸이 된다)`);
  else {
    out.isolation = parseIsolation(isoLines);
    if (!out.isolation.verdict) warn(iso.lines.length ? iso.lines[0].no - 1 : 0, `"## ${ISOLATION_TITLE}" 절에 결과 줄(OK: 테스트 격리 검사 통과 … 또는 FAIL)이 없습니다. check-test-isolation 출력을 코드 블록에 붙입니다`);
  }

  // 값 검사
  for (const [key, cols] of Object.entries(ALLOWED)) {
    for (const row of out[key]) {
      for (const [col, rule] of Object.entries(cols)) {
        const v = row[col];
        if (v === '' && rule.empty) continue;
        if (!rule.values.includes(v)) err(row.line, `${col} 값 "${v}" 는 ${rule.values.join('·')} 중 하나여야 합니다${rule.empty ? '(빈칸 = 미시험)' : ''}`);
      }
    }
  }
  const caseIds = new Set();
  for (const c of out.cases) {
    const id = c['시험ID'];
    if (PLACEHOLDER_RE.test(id) || PLACEHOLDER_RE.test(c['기능ID'])) {
      err(c.line, `자리표시자(<…>)가 남아 있습니다: ${id}`);
      continue;
    }
    const idm = CASE_ID_RE.exec(id);
    if (!idm) err(c.line, `시험ID "${id}" 는 TC-<기능ID>-<세 자리 번호> 형식이어야 합니다(예: TC-OR1-001)`);
    else if (splitIds(c['기능ID']).length && !splitIds(c['기능ID']).includes(idm[1])) warn(c.line, `시험ID ${id} 의 기능ID 부분(${idm[1]})과 기능ID 열(${c['기능ID']})이 다릅니다`);
    if (caseIds.has(id)) err(c.line, `시험ID ${id} 가 이 문서에 두 번 있습니다`);
    caseIds.add(id);
  }
  const defectIds = new Set();
  for (const d of out.defects) {
    const id = d['결함ID'];
    if (!DEFECT_ID_RE.test(id)) err(d.line, `결함ID "${id}" 는 DF-<기능ID>-<두 자리 번호> 형식이어야 합니다(예: DF-OR1-01)`);
    if (defectIds.has(id)) err(d.line, `결함ID ${id} 가 이 문서에 두 번 있습니다`);
    defectIds.add(id);
    if (!caseIds.has(d['시험ID'])) err(d.line, `결함 ${id} 의 시험ID ${d['시험ID']} 가 시험 케이스 표에 없습니다`);
  }
  const resultIds = new Set();
  for (const r of out.results) {
    const id = r['시험ID'];
    if (PLACEHOLDER_RE.test(id)) {
      err(r.line, `자리표시자(<…>)가 남아 있습니다: ${id}`);
      continue;
    }
    if (!caseIds.has(id)) err(r.line, `결과의 시험ID ${id} 가 시험 케이스 표에 없습니다`);
    if (resultIds.has(id)) err(r.line, `결과의 시험ID ${id} 가 두 번 있습니다`);
    resultIds.add(id);
    if (r['시험일'] && !DATE_RE.test(r['시험일'])) err(r.line, `시험일 "${r['시험일']}" 는 YYYY-MM-DD 형식이어야 합니다`);
    const defect = r['결함ID'];
    if (defect) {
      for (const one of defect.split(/[,\s]+/).filter(Boolean)) {
        if (!DEFECT_ID_RE.test(one)) err(r.line, `결함ID "${one}" 는 DF-<기능ID>-<두 자리 번호> 형식이어야 합니다`);
        else if (!defectIds.has(one)) err(r.line, `결과의 결함ID ${one} 가 결함 표에 없습니다`);
      }
    } else if (r['판정'] === 'Fail') warn(r.line, `${id} 가 Fail 인데 결함ID 가 없습니다`);
  }
  return out;
}

/** 폴더의 시험 문서를 모두 읽는다(README.md·_ 로 시작하는 파일 제외). 증빙 assets/… 파일이 없으면 경고. */
function loadQaDocs(dir) {
  const res = { docs: [], errors: [], warnings: [] };
  if (!fs.existsSync(dir)) return res;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_'))
    .sort();
  const docs = files.map((f) => parseQaDoc(stripBom(fs.readFileSync(path.join(dir, f), 'utf8')), f));
  docs.sort((a, b) => String(a.meta.date || '').localeCompare(String(b.meta.date || '')) || a.file.localeCompare(b.file));
  const defectSeen = new Map(); // 결함ID → 처음 나온 문서
  for (const d of docs) {
    for (const x of d.defects) {
      const id = x['결함ID'];
      if (defectSeen.has(id) && defectSeen.get(id) !== d.file) d.warnings.push({ file: d.file, line: x.line, message: `결함ID ${id} 가 ${defectSeen.get(id)} 에도 있습니다(문서 사이 중복). 같은 결함이면 최신 문서 것을 쓴다` });
      else if (!defectSeen.has(id)) defectSeen.set(id, d.file);
    }
    for (const r of d.results) {
      for (const ev of String(r['증빙'] || '').split(/[\n,]+/).map((x) => x.trim())) {
        if (ev.startsWith('assets/') && !fs.existsSync(path.join(dir, ev))) d.warnings.push({ file: d.file, line: r.line, message: `증빙 파일 ${ev} 가 없습니다` });
      }
    }
    res.docs.push(d);
    res.errors.push(...d.errors);
    res.warnings.push(...d.warnings);
  }
  return res;
}

/**
 * 여러 문서를 모아 절차서·결과서용으로 집계한다.
 * 같은 시험ID 는 최신(머리말 date, 같으면 파일 이름) 문서의 정의·결과를 쓰고, 이전 결과는 재시험 칸에 "<날짜> <판정> → …" 이력으로 붙인다.
 * opts: { features: [기능ID], from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }
 */
function aggregate(docs, opts = {}) {
  const inRange = (d) => (!opts.from || String(d.meta.date) >= opts.from) && (!opts.to || String(d.meta.date) <= opts.to);
  const ordered = docs
    .filter(inRange)
    .slice()
    .sort((a, b) => String(a.meta.date || '').localeCompare(String(b.meta.date || '')) || String(a.file).localeCompare(String(b.file)));
  // 기능ID 칸이 "AC1, AC3" 처럼 여럿이면 하나라도 맞으면 넣는다
  const want = (cell) => !opts.features || !opts.features.length || splitIds(cell).some((f) => opts.features.includes(f));

  const cases = new Map(); // 시험ID → 최신 케이스
  const history = new Map(); // 시험ID → [{date, verdict, row, doc}]
  const defects = new Map();
  for (const d of ordered) {
    const date = String(d.meta.date || '');
    for (const c of d.cases) {
      if (!want(c['기능ID'])) continue;
      if (cases.has(c['시험ID'])) cases.delete(c['시험ID']); // 다시 넣어 순서를 최신 기준으로 하지 않고, 아래에서 ID 순으로 정렬한다
      cases.set(c['시험ID'], { ...c, source: d.file, meta: d.meta });
    }
    for (const r of d.results) {
      const c = d.cases.find((x) => x['시험ID'] === r['시험ID']);
      if (!c || !want(c['기능ID'])) continue;
      if (!history.has(r['시험ID'])) history.set(r['시험ID'], []);
      history.get(r['시험ID']).push({ date: r['시험일'] || date, verdict: r['판정'], row: r, doc: d });
    }
    for (const x of d.defects) {
      const c = d.cases.find((y) => y['시험ID'] === x['시험ID']);
      if (c && !want(c['기능ID'])) continue;
      defects.set(x['결함ID'], { ...x, source: d.file });
    }
  }

  const byId = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const caseList = [...cases.keys()].sort(byId).map((id) => {
    const { meta, ...c } = cases.get(id);
    return c;
  });
  const results = [...cases.keys()].sort(byId).map((id) => {
    const { meta, ...c } = cases.get(id);
    const h = history.get(id) || [];
    const last = h[h.length - 1];
    const row = last ? last.row : {};
    const own = row['재시험'] || '';
    const trail = h.length > 1 ? h.map((x) => `${x.date} ${x.verdict || '미시험'}`).join(' → ') : '';
    return {
      ...c,
      '실제 결과': row['실제 결과'] || '',
      판정: row['판정'] || '',
      시험일: row['시험일'] || '',
      결함ID: row['결함ID'] || '',
      조치: row['조치'] || '',
      재시험: [trail, own].filter(Boolean).join('; '),
      증빙: row['증빙'] || '',
      testers: (last ? last.doc.meta.testers : meta.testers) || [],
      reviewer: (last ? last.doc.meta.reviewer : meta.reviewer) || '',
      source: last ? last.doc.file : c.source,
    };
  });

  const count = (list) => {
    const s = { total: list.length, pass: 0, fail: 0, na: 0, untested: 0, rate: null };
    for (const r of list) {
      if (r['판정'] === 'Pass') s.pass++;
      else if (r['판정'] === 'Fail') s.fail++;
      else if (r['판정'] === 'N/A') s.na++;
      else s.untested++;
    }
    const denom = s.total - s.na;
    s.rate = denom > 0 ? s.pass / denom : null;
    return s;
  };
  // 기능별 집계: 케이스 하나를 한 기능ID 에만 센다(summaryFeature, 합계 = 전체). 공통은 끝에
  const features = [...new Set(results.map(summaryFeature))].sort((a, b) => (a === '공통') - (b === '공통') || byId(a, b));
  const byFeature = features.map((f) => ({ feature: f, ...count(results.filter((r) => summaryFeature(r) === f)) }));
  const defectList = [...defects.keys()].sort(byId).map((k) => defects.get(k));
  return { cases: caseList, results, defects: defectList, summary: count(results), byFeature, errors: [] };
}

/** 기능ID 칸 값("AC1, AC3")을 나눈 목록(앞뒤 공백·빈 값 제외) */
function splitIds(v) {
  return String(v === null || v === undefined ? '' : v)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * 결과 요약에서 이 케이스를 셀 기능ID 하나. 기능ID 칸이 비면 "공통",
 * 여럿이면 시험ID 의 기능ID 부분(칸에 있으면), 아니면 칸의 첫 값.
 */
function summaryFeature(c) {
  const ids = splitIds(c['기능ID']);
  if (!ids.length) return '공통';
  const m = CASE_ID_RE.exec(String(c['시험ID'] || ''));
  return m && ids.includes(m[1]) ? m[1] : ids[0];
}

/**
 * "## 격리 검사" 절의 코드 블록 줄들에서 명령·판정·해시를 뽑는다.
 * @returns { command, verdict: 'PASS'|'FAIL'|'ERROR'|'', head, base, raw }
 */
function parseIsolation(lines) {
  const ls = (lines || []).map((l) => String(l));
  const command = ls.filter((l) => l.startsWith('$ ')).map((l) => l.slice(2).trim()).join('\n');
  const has = (re) => ls.some((l) => re.test(l.trim()));
  const verdict = has(/^FAIL\b/) ? 'FAIL' : has(/^ERROR\b/) ? 'ERROR' : has(/^OK: 테스트 격리 검사 통과/) ? 'PASS' : '';
  let head = '';
  let base = '';
  for (const l of ls) {
    const m = /HEAD ([0-9a-f]{7,40}), 기준 (.+?) ([0-9a-f]{7,40})\)/.exec(l);
    if (m) [head, base] = [m[1], `${m[2]} ${m[3]}`];
  }
  return { command, verdict, head, base, raw: ls.join('\n') };
}

/** 브랜치 이름(<접두어>/<기능ID>-<계정>-<YYMMDD>)에서 기능ID. 공통 작업(common-…)·규칙 밖은 null */
function featureOfBranch(branch) {
  const m = /^(?:feature|fix)\/(.+)-[^-/]+-\d{6}$/.exec(String(branch || ''));
  if (!m || /^common-/.test(m[1])) return null;
  return m[1];
}

module.exports = { TEMPLATE_VERSION, SECTIONS, parseQaDoc, loadQaDocs, aggregate, escapeCell, featureOfBranch, parseFrontMatter, isDate, isSafeName, stripBom, splitIds, summaryFeature, parseIsolation };
