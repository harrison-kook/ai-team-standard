// 시험 문서 읽기·검사·집계(lib/qa-doc.cjs)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const { TEMPLATE_VERSION, parseQaDoc, loadQaDocs, aggregate, escapeCell, featureOfBranch } = require('../plugins/team-tdd/scripts/lib/qa-doc.cjs');

const CASE_H = '| 시험ID | 요구사항ID | 기능ID | 화면ID | 시험 항목 | 구분 | 사전조건 | 시험 절차 | 입력 데이터 | 예상 결과 | 자동화 테스트 |';
const RES_H = '| 시험ID | 실제 결과 | 판정 | 시험일 | 결함ID | 조치 | 재시험 | 증빙 |';
const DEF_H = '| 결함ID | 시험ID | 내용 | 심각도 | 조치 | 조치 커밋 | 상태 |';
const sep = (n) => '|' + '---|'.repeat(n);

/** 시험 문서 한 벌. 바꿀 부분만 넘긴다. */
function doc({ date = '2026-12-10', feature = 'OR1', cases, results, defects = [], extraFront = '', caseHeader = CASE_H, reviews = [], screens = null } = {}) {
  cases = cases || [
    `| TC-${feature}-001 | RQ-01 | ${feature} | UP-OR-001 | 주문 등록 | 정상 | 로그인 | 1. 입력<br>2. 저장 | 수량 1 | 저장된다 \\| 목록 갱신 | src/order.test.ts::주문::등록 |`,
    `| TC-${feature}-002 | | ${feature} | UP-OR-001 | 미로그인 거부 | 권한 | 미로그인 | 저장 | | 401 | 수동 |`,
  ];
  results = results || [`| TC-${feature}-001 | 저장됨 | Pass | ${date} | | | | CI:job-1 |`, `| TC-${feature}-002 | 401 | Pass | ${date} | | | | assets/${feature}/a.png |`];
  return [
    '---',
    `template: ${TEMPLATE_VERSION}`,
    `title: ${feature} 시험`,
    `date: ${date}`,
    `features: [${feature}]`,
    'screens: [UP-OR-001]',
    `branch: feature/${feature}-dev-261210`,
    'mr: "!12"',
    'testers: [작업자, QA]',
    'reviewer: PM',
    'status: 완료',
    extraFront,
    '---',
    '',
    '<!-- 설명 -->',
    '',
    '## 시험 환경',
    '',
    '| 항목 | 값 |',
    sep(2),
    '| OS | Linux |',
    '| 런타임 | Node 22 |',
    '',
    '## 시험 케이스',
    '',
    '설명 문단은 무시한다.',
    '',
    caseHeader,
    sep(caseHeader.split('|').length - 2),
    ...cases,
    '',
    '## 시험 결과',
    '',
    RES_H,
    sep(8),
    ...results,
    '',
    '## 결함',
    '',
    DEF_H,
    sep(7),
    ...defects,
    '',
    '## 격리 검사',
    '',
    '```text',
    '| 이것은 | 표가 아니다 |',
    '```',
    '',
    '## QA 리뷰',
    '',
    '| 수준 | 위치 | 지적 | 조치 |',
    sep(4),
    ...reviews,
    '',
    '## 화면 대조',
    '',
    ...(screens === null ? ['| 화면·상태 | 항목 | 설계 | 실제 | 처리 |', sep(5)] : screens),
    '',
  ]
    .filter((l) => l !== undefined)
    .join('\n');
}

const msgs = (list) => list.map((e) => e.message).join('\n');

test('qa-doc: 머리말·환경·케이스·결과를 읽고 셀의 <br> 은 줄바꿈, \\| 는 | 로 바꾼다', () => {
  const d = parseQaDoc(doc(), '20261210-OR1.md');
  assert.deepEqual(d.errors, []);
  assert.equal(d.meta.template, 'qa-v1');
  assert.deepEqual(d.meta.features, ['OR1']);
  assert.deepEqual(d.meta.testers, ['작업자', 'QA']);
  assert.equal(d.meta.mr, '!12');
  assert.deepEqual(d.env.map((r) => [r['항목'], r['값']]), [['OS', 'Linux'], ['런타임', 'Node 22']]);
  assert.equal(d.cases.length, 2);
  const c = d.cases[0];
  assert.equal(c['시험ID'], 'TC-OR1-001');
  assert.equal(c['요구사항ID'], 'RQ-01');
  assert.equal(c['시험 절차'], '1. 입력\n2. 저장');
  assert.equal(c['예상 결과'], '저장된다 | 목록 갱신');
  assert.equal(c['자동화 테스트'], 'src/order.test.ts::주문::등록');
  assert.equal(typeof c.line, 'number');
  assert.equal(d.results[1]['증빙'], 'assets/OR1/a.png');
  assert.deepEqual(d.defects, []);
  assert.deepEqual(d.reviews, []);
  assert.deepEqual(d.screens, []);
});

test('qa-doc: 표 머리글이 템플릿과 다르면(열 추가) 파일·줄과 함께 오류', () => {
  const header = CASE_H.replace('| 자동화 테스트 |', '| 자동화 테스트 | 비고 |');
  const text = doc({ caseHeader: header, cases: ['| TC-OR1-001 | | OR1 | | a | 정상 | | | | | 수동 | x |'] });
  const d = parseQaDoc(text, 'x.md');
  const e = d.errors.find((x) => /머리글/.test(x.message));
  assert.ok(e, msgs(d.errors));
  assert.equal(e.file, 'x.md');
  assert.equal(e.line, text.split('\n').indexOf(header) + 1);
});

test('qa-doc: 정해진 값이 아니면 오류(구분·판정·심각도·상태·수준)', () => {
  const d = parseQaDoc(
    doc({
      cases: ['| TC-OR1-001 | | OR1 | | a | 보통 | | | | | 수동 |'],
      results: ['| TC-OR1-001 | x | 통과 | 2026-12-10 | DF-OR1-01 | | | |'],
      defects: ['| DF-OR1-01 | TC-OR1-001 | 깨짐 | 높음 | | | 진행 |'],
      reviews: ['| 필수 | a.ts:1 | x | |'],
    }),
    'x.md',
  );
  const m = msgs(d.errors);
  assert.match(m, /구분/);
  assert.match(m, /판정/);
  assert.match(m, /심각도/);
  assert.match(m, /상태/);
  assert.match(m, /수준/);
});

test('qa-doc: 시험ID·결함ID 형식, 남은 자리표시자, 같은 시험ID 두 번은 오류', () => {
  const bad = parseQaDoc(doc({ cases: ['| OR1-1 | | OR1 | | a | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  assert.match(msgs(bad.errors), /시험ID/);
  const ph = parseQaDoc(doc({ cases: ['| TC-<기능ID>-001 | | <기능ID> | | a | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  assert.match(msgs(ph.errors), /자리표시자/);
  const dup = parseQaDoc(doc({ cases: ['| TC-OR1-001 | | OR1 | | a | 정상 | | | | | 수동 |', '| TC-OR1-001 | | OR1 | | b | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  assert.match(msgs(dup.errors), /TC-OR1-001/);
  const defId = parseQaDoc(doc({ results: ['| TC-OR1-001 | x | Fail | 2026-12-10 | D1 | | | |'], defects: ['| D1 | TC-OR1-001 | x | 상 | | | 열림 |'] }), 'x.md');
  assert.match(msgs(defId.errors), /결함ID/);
});

test('qa-doc: 결과·결함의 시험ID 가 케이스 표에 없으면 오류, Fail 인데 결함ID 가 없으면 경고', () => {
  const d = parseQaDoc(
    doc({
      results: ['| TC-OR1-009 | x | Pass | 2026-12-10 | | | | |', '| TC-OR1-001 | x | Fail | 2026-12-10 | | | | |'],
      defects: ['| DF-OR1-01 | TC-OR1-008 | x | 상 | | | 열림 |'],
    }),
    'x.md',
  );
  assert.match(msgs(d.errors), /TC-OR1-009/);
  assert.match(msgs(d.errors), /TC-OR1-008/);
  assert.match(msgs(d.warnings), /TC-OR1-001.*결함ID|결함ID.*TC-OR1-001/);
});

test('qa-doc: 결과의 결함ID 가 결함 표에 없으면 오류', () => {
  const d = parseQaDoc(doc({ results: ['| TC-OR1-001 | x | Fail | 2026-12-10 | DF-OR1-07 | | | |'] }), 'x.md');
  assert.match(msgs(d.errors), /DF-OR1-07/);
});

test('qa-doc: 시험 케이스 절이 없거나 템플릿 버전이 다르면 오류, 화면 대조 표는 "해당 없음"이면 없어도 된다', () => {
  const noCase = doc().replace('## 시험 케이스', '## 케이스');
  assert.match(msgs(parseQaDoc(noCase, 'x.md').errors), /시험 케이스/);
  const oldVer = doc().replace('template: qa-v1', 'template: qa-v0');
  assert.match(msgs(parseQaDoc(oldVer, 'x.md').errors), /qa-v1/);
  const noScreens = parseQaDoc(doc({ screens: ['해당 없음'] }), 'x.md');
  assert.deepEqual(noScreens.errors, []);
  assert.deepEqual(noScreens.screens, []);
  const noFront = parseQaDoc(doc().replace(/^---[\s\S]*?\n---\n/, ''), 'x.md');
  assert.match(msgs(noFront.errors), /머리말/);
});

test('qa-doc: 날짜·기능ID 머리말 검사', () => {
  assert.match(msgs(parseQaDoc(doc({ date: '2026/12/10' }), 'x.md').errors), /date/);
  const noFeature = doc().replace('features: [OR1]', 'features: []');
  assert.match(msgs(parseQaDoc(noFeature, 'x.md').errors), /features/);
});

test('qa-doc: 화면 대조·QA 리뷰 표의 행을 읽는다', () => {
  const d = parseQaDoc(doc({ reviews: ['| Must | src/a.ts:10 | 권한 확인이 화면에만 있다 | 서버에 추가 |'], screens: ['| 화면·상태 | 항목 | 설계 | 실제 | 처리 |', sep(5), '| UP-OR-001 정상 | 버튼 | 오른쪽 | 아래 | 고침 |'] }), 'x.md');
  assert.deepEqual(d.errors, []);
  assert.equal(d.reviews[0]['수준'], 'Must');
  assert.equal(d.screens[0]['처리'], '고침');
});

function tmpDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-doc-'));
  for (const [p, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), c);
  }
  return dir;
}

test('loadQaDocs: README·_template 을 빼고 날짜순으로 읽고, 없는 증빙 파일은 경고, 오류에 파일 이름', () => {
  const dir = tmpDir({
    'README.md': '# x',
    '_template.md': '---\ntemplate: qa-v1\n---',
    '20261210-OR1.md': doc(),
    '20261201-OR2.md': doc({ feature: 'OR2', date: '2026-12-01', results: ['| TC-OR2-001 | x | Pass | 2026-12-01 | | | | assets/OR2/a.png |'] }),
    '20261211-OR3.md': doc({ feature: 'OR3', date: '2026-12-11', cases: ['| TC-OR3-001 | | OR3 | | a | 이상 | | | | | 수동 |'], results: [] }),
    'assets/OR2/a.png': 'png',
  });
  const r = loadQaDocs(dir);
  assert.deepEqual(r.docs.map((d) => d.file), ['20261201-OR2.md', '20261210-OR1.md', '20261211-OR3.md']);
  assert.ok(r.warnings.some((w) => /assets\/OR1\/a\.png/.test(w.message) && w.file === '20261210-OR1.md'), msgs(r.warnings));
  assert.ok(!r.warnings.some((w) => /assets\/OR2/.test(w.message)));
  assert.ok(r.errors.some((e) => e.file === '20261211-OR3.md' && /구분/.test(e.message)));
});

test('loadQaDocs: 폴더가 없으면 빈 목록', () => {
  assert.deepEqual(loadQaDocs(path.join(os.tmpdir(), 'qa-doc-none-' + process.pid)).docs, []);
});

test('aggregate: 같은 시험ID 는 최신 날짜 결과를 쓰고 이전 결과는 재시험 이력으로, 요약·기능별 집계', () => {
  const older = parseQaDoc(
    doc({
      date: '2026-12-01',
      results: ['| TC-OR1-001 | 실패 | Fail | 2026-12-01 | DF-OR1-01 | 수정 | | |', '| TC-OR1-002 | 401 | Pass | 2026-12-01 | | | | |'],
      defects: ['| DF-OR1-01 | TC-OR1-001 | 저장 안 됨 | 상 | 수정 | abc123 | 열림 |'],
    }),
    '20261201-OR1.md',
  );
  const newer = parseQaDoc(
    doc({
      date: '2026-12-10',
      cases: ['| TC-OR1-001 | RQ-01 | OR1 | UP-OR-001 | 주문 등록(수정) | 정상 | | | | 저장 | 수동 |'],
      results: ['| TC-OR1-001 | 저장됨 | Pass | 2026-12-10 | | | 재확인 | |'],
      defects: ['| DF-OR1-01 | TC-OR1-001 | 저장 안 됨 | 상 | 수정 | abc123 | 종료 |'],
    }),
    '20261210-OR1.md',
  );
  const other = parseQaDoc(
    doc({
      feature: 'OR2',
      date: '2026-12-05',
      cases: ['| TC-OR2-001 | | OR2 | | a | 정상 | | | | | 수동 |', '| TC-OR2-002 | | OR2 | | b | 경계 | | | | | 수동 |', '| TC-OR2-003 | | OR2 | | c | 오류 | | | | | 수동 |'],
      results: ['| TC-OR2-001 | x | N/A | 2026-12-05 | | | | |', '| TC-OR2-002 | x | Fail | 2026-12-05 | DF-OR2-01 | | | |'],
      defects: ['| DF-OR2-01 | TC-OR2-002 | 경계 오류 | 중 | | | 열림 |'],
    }),
    '20261205-OR2.md',
  );
  const a = aggregate([newer, other, older]);
  assert.deepEqual(a.errors, []);
  assert.deepEqual(a.cases.map((c) => c['시험ID']), ['TC-OR1-001', 'TC-OR1-002', 'TC-OR2-001', 'TC-OR2-002', 'TC-OR2-003']);
  assert.equal(a.cases[0]['시험 항목'], '주문 등록(수정)', '절차서는 최신 정의');
  assert.equal(a.cases[0].source, '20261210-OR1.md');
  const r1 = a.results.find((r) => r['시험ID'] === 'TC-OR1-001');
  assert.equal(r1['판정'], 'Pass');
  assert.equal(r1['시험 항목'], '주문 등록(수정)');
  assert.equal(r1['재시험'], '2026-12-01 Fail → 2026-12-10 Pass; 재확인');
  assert.deepEqual(r1.testers, ['작업자', 'QA']);
  assert.equal(r1.reviewer, 'PM');
  const r3 = a.results.find((r) => r['시험ID'] === 'TC-OR2-003');
  assert.equal(r3['판정'], '', '결과 행이 없으면 미시험');
  assert.deepEqual(a.summary, { total: 5, pass: 2, fail: 1, na: 1, untested: 1, rate: 2 / 4 });
  assert.deepEqual(a.byFeature.map((f) => [f.feature, f.total, f.pass, f.fail, f.na, f.untested]), [['OR1', 2, 2, 0, 0, 0], ['OR2', 3, 0, 1, 1, 1]]);
  assert.deepEqual(a.defects.map((d) => [d['결함ID'], d['상태']]), [['DF-OR1-01', '종료'], ['DF-OR2-01', '열림']]);
});

test('aggregate: 기능·기간으로 거른다, N/A 만 있으면 통과율 null', () => {
  const a = parseQaDoc(doc({ date: '2026-12-01' }), '20261201-OR1.md');
  const b = parseQaDoc(doc({ feature: 'OR2', date: '2026-12-10', results: ['| TC-OR2-001 | x | N/A | 2026-12-10 | | | | |', '| TC-OR2-002 | x | N/A | 2026-12-10 | | | | |'] }), '20261210-OR2.md');
  assert.deepEqual(aggregate([a, b], { features: ['OR2'] }).cases.map((c) => c['시험ID']), ['TC-OR2-001', 'TC-OR2-002']);
  assert.deepEqual(aggregate([a, b], { from: '2026-12-05' }).cases.map((c) => c['기능ID']), ['OR2', 'OR2']);
  assert.deepEqual(aggregate([a, b], { to: '2026-12-05' }).cases.map((c) => c['기능ID']), ['OR1', 'OR1']);
  assert.equal(aggregate([b]).summary.rate, null);
});

test('aggregate: 문서가 없으면 모두 0 건, 통과율 null', () => {
  const d = aggregate([]);
  assert.deepEqual(d.summary, { total: 0, pass: 0, fail: 0, na: 0, untested: 0, rate: null });
});

test('escapeCell: 줄바꿈은 <br>, | 는 \\| 로', () => {
  assert.equal(escapeCell('a|b\nc'), 'a\\|b<br>c');
  assert.equal(escapeCell('a\r\nb'), 'a<br>b');
});

test('featureOfBranch: feature/<기능ID>-<계정>-<YYMMDD> 에서 기능ID, 공통 작업·규칙 밖은 null', () => {
  assert.equal(featureOfBranch('feature/OR1-dev-261208'), 'OR1');
  assert.equal(featureOfBranch('feature/AN1-1-dev-261208'), 'AN1-1');
  assert.equal(featureOfBranch('fix/OR2-dev2-261209'), 'OR2');
  assert.equal(featureOfBranch('feature/common-layout-dev-261208'), null);
  assert.equal(featureOfBranch('main'), null);
  assert.equal(featureOfBranch('dev/v0.9.1-qa-docs'), null);
});

test('qa-doc: 앞의 UTF-8 BOM 은 무시한다(parseQaDoc·loadQaDocs)', () => {
  const d = parseQaDoc('\uFEFF' + doc(), 'x.md');
  assert.deepEqual(d.errors, []);
  assert.equal(d.meta.template, TEMPLATE_VERSION);
  const dir = tmpDir({ '20261210-OR1.md': '\uFEFF' + doc() });
  const r = loadQaDocs(dir);
  assert.deepEqual(r.errors, []);
  assert.equal(r.docs[0].cases.length, 2);
});

test('qa-doc: 같은 절이 두 번 있으면 오류(파일:줄), 표 중간 빈 줄 뒤에 표 행이 더 있으면 오류', () => {
  const twice = doc() + '\n## 시험 케이스\n\n' + CASE_H + '\n' + sep(11) + '\n| TC-OR1-003 | | OR1 | | c | 정상 | | | | | 수동 |\n';
  const t = parseQaDoc(twice, 'x.md');
  const lineNo = twice.split('\n').lastIndexOf('## 시험 케이스') + 1;
  assert.ok(t.errors.some((e) => e.line === lineNo && /시험 케이스/.test(e.message) && /두 번/.test(e.message)), msgs(t.errors));
  const gap = doc({ cases: ['| TC-OR1-001 | | OR1 | | a | 정상 | | | | | 수동 |', '', '| TC-OR1-002 | | OR1 | | b | 정상 | | | | | 수동 |'], results: [] });
  const g = parseQaDoc(gap, 'x.md');
  const rowNo = gap.split('\n').findIndex((l) => l.startsWith('| TC-OR1-002')) + 1;
  assert.ok(g.errors.some((e) => e.line === rowNo && /빈 줄/.test(e.message)), msgs(g.errors));
});

test('qa-doc: 머리말에 자리표시자(<…>)가 남으면 경고(testers·reviewer·screens·mr 등), date 는 실제 달력 날짜', () => {
  const ph = doc().replace('reviewer: PM', 'reviewer: <확인자, 없으면 "확인 필요">').replace('screens: [UP-OR-001]', 'screens: [<화면ID>]').replace('testers: [작업자, QA]', 'testers: [<작업자 역할명>, QA]');
  const d = parseQaDoc(ph, 'x.md');
  assert.deepEqual(d.errors, []);
  for (const k of ['reviewer', 'screens', 'testers']) assert.ok(d.warnings.some((w) => w.line === 1 && w.message.includes(k) && /자리표시자/.test(w.message)), `${k}: ${msgs(d.warnings)}`);
  assert.deepEqual(parseQaDoc(doc(), 'x.md').warnings.filter((w) => /자리표시자/.test(w.message)), []);
  assert.match(msgs(parseQaDoc(doc({ date: '2026-13-45' }), 'x.md').errors), /date/);
  assert.match(msgs(parseQaDoc(doc({ date: '2026-02-30' }), 'x.md').errors), /date/);
  assert.deepEqual(parseQaDoc(doc({ date: '2028-02-29' }), 'x.md').errors, []);
});

test('qa-doc: 시험ID 의 기능ID 부분과 기능ID 열이 다르면 경고, GFM 짧은 구분 줄(|-|-|)도 표로 읽는다', () => {
  const d = parseQaDoc(doc({ cases: ['| TC-OR2-001 | | OR1 | | a | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  assert.ok(d.warnings.some((w) => /TC-OR2-001/.test(w.message) && /OR1/.test(w.message)), msgs(d.warnings));
  assert.ok(!parseQaDoc(doc(), 'x.md').warnings.some((w) => /기능ID/.test(w.message)));
  const gfm = doc().replace(sep(11), '|' + '-|'.repeat(11)).replace(sep(8), '|:-|' + '-|'.repeat(7));
  const g = parseQaDoc(gfm, 'x.md');
  assert.deepEqual(g.errors, []);
  assert.equal(g.cases.length, 2);
  assert.equal(g.results.length, 2);
});

test('loadQaDocs: 문서 사이에 결함ID 가 겹치면 경고', () => {
  const def = (f, date) => doc({ feature: f, date, results: [`| TC-${f}-001 | x | Fail | ${date} | DF-OR1-01 | | | |`, `| TC-${f}-002 | x | Pass | ${date} | | | | |`], defects: [`| DF-OR1-01 | TC-${f}-001 | x | 상 | | | 열림 |`] });
  const dir = tmpDir({ '20261210-OR1.md': def('OR1', '2026-12-10'), '20261211-OR3.md': def('OR3', '2026-12-11') });
  const r = loadQaDocs(dir);
  assert.ok(r.warnings.some((w) => /DF-OR1-01/.test(w.message) && /20261210-OR1\.md/.test(w.message) && w.file === '20261211-OR3.md'), msgs(r.warnings));
});

// ---------- v0.9.2 B-12·B-13·B-14 ----------

const { splitIds, summaryFeature, parseIsolation } = require('../plugins/team-tdd/scripts/lib/qa-doc.cjs');

test('B-12 splitIds: 쉼표로 나누고 공백·빈 값을 뺀다', () => {
  assert.deepEqual(splitIds('AC1, AC3'), ['AC1', 'AC3']);
  assert.deepEqual(splitIds(' AC1 ,, '), ['AC1']);
  assert.deepEqual(splitIds(''), []);
  assert.deepEqual(splitIds(undefined), []);
});

test('B-12 qa-doc: 기능ID 칸이 여럿이면 포함 여부로 보고, 빈 칸은 경고하지 않는다(시험ID·기능ID 비교 오탐)', () => {
  const d = parseQaDoc(doc({ cases: ['| TC-AC1-001 | | AC1, AC3 | | a | 정상 | | | | | 수동 |', '| TC-AC1-002 | | | | b | 정상 | | | | | 수동 |', '| TC-AC1-003 | | AC2, AC3 | | c | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  const w = d.warnings.filter((x) => /기능ID 부분/.test(x.message));
  assert.equal(w.length, 1, msgs(d.warnings));
  assert.match(w[0].message, /TC-AC1-003/);
});

test('B-12 aggregate: 기능 거르기는 나눈 기능ID 중 하나라도 맞으면 넣는다', () => {
  const d = parseQaDoc(doc({ cases: ['| TC-AC1-001 | | AC1, AC3 | | a | 정상 | | | | | 수동 |', '| TC-AC2-001 | | AC2 | | b | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  assert.deepEqual(aggregate([d], { features: ['AC3'] }).cases.map((c) => c['시험ID']), ['TC-AC1-001']);
});

test('B-13 summaryFeature: 빈 칸은 공통, 여럿이면 시험ID 의 기능ID(칸에 있으면), 아니면 칸의 첫 값', () => {
  assert.equal(summaryFeature({ 시험ID: 'TC-AC3-001', 기능ID: 'AC1, AC3' }), 'AC3');
  assert.equal(summaryFeature({ 시험ID: 'TC-AC9-001', 기능ID: 'AC1, AC3' }), 'AC1');
  assert.equal(summaryFeature({ 시험ID: 'TC-AC1-001', 기능ID: '' }), '공통');
  assert.equal(summaryFeature({ 시험ID: 'TC-AC1-001', 기능ID: 'AC1' }), 'AC1');
});

test('B-13 aggregate: 기능별 집계는 케이스를 한 기능ID 에만 세서 합계가 전체와 같고, 묶음 줄·이름 없는 줄이 없다(빈 칸은 공통)', () => {
  const d = parseQaDoc(doc({ cases: ['| TC-AC1-001 | | AC1, AC3 | | a | 정상 | | | | | 수동 |', '| TC-AC1-002 | | | | b | 정상 | | | | | 수동 |', '| TC-AC3-001 | | AC3 | | c | 정상 | | | | | 수동 |'], results: [] }), 'x.md');
  const a = aggregate([d]);
  assert.deepEqual(a.byFeature.map((f) => [f.feature, f.total]), [['AC1', 1], ['AC3', 1], ['공통', 1]]);
  assert.equal(a.byFeature.reduce((n, f) => n + f.total, 0), a.summary.total);
});

const ISO_OK = ['$ node tools/tdd/check-test-isolation.cjs origin/main --green', 'OK: [backend] Red 확인 (abc1234, 대상 2개, 실패 2 / 통과 0)', 'OK: 테스트 격리 검사 통과 (HEAD 1a2b3c4d, 기준 origin/main 5e6f7a8b)'];

test('B-14 parseIsolation: 명령($ 줄)·판정·HEAD·기준·원문', () => {
  assert.deepEqual(parseIsolation(ISO_OK), { command: 'node tools/tdd/check-test-isolation.cjs origin/main --green', verdict: 'PASS', head: '1a2b3c4d', base: 'origin/main 5e6f7a8b', raw: ISO_OK.join('\n') });
  assert.equal(parseIsolation(['$ node x', 'FAIL: [web] HEAD 에서 테스트가 실패합니다 (npm test)']).verdict, 'FAIL');
  assert.equal(parseIsolation(['$ node x', 'ERROR: 기준 없음']).verdict, 'ERROR');
  const none = parseIsolation(['$ node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치> --green']);
  assert.equal(none.verdict, '');
  assert.equal(none.head, '');
  assert.equal(none.base, '');
  assert.equal(parseIsolation([]).command, '');
});

test('B-14 qa-doc: "## 격리 검사" 절의 코드 블록을 읽어 isolation 에 두고, 결과 줄이 없거나 절이 없으면 경고(오류 아님)', () => {
  const withIso = doc().replace('```text\n| 이것은 | 표가 아니다 |\n```', '```text\n' + ISO_OK.join('\n') + '\n```');
  const d = parseQaDoc(withIso, 'x.md');
  assert.deepEqual(d.errors, []);
  assert.equal(d.isolation.verdict, 'PASS');
  assert.equal(d.isolation.head, '1a2b3c4d');
  assert.ok(!d.warnings.some((w) => /격리 검사/.test(w.message)), msgs(d.warnings));

  const noResult = parseQaDoc(doc(), 'x.md');
  assert.deepEqual(noResult.errors, []);
  assert.ok(noResult.warnings.some((w) => /격리 검사/.test(w.message) && /결과 줄/.test(w.message)), msgs(noResult.warnings));

  const noSection = parseQaDoc(doc().replace(/## 격리 검사[\s\S]*?```\n\n/, ''), 'x.md');
  assert.deepEqual(noSection.errors, []);
  assert.ok(noSection.warnings.some((w) => /격리 검사/.test(w.message) && /절이 없/.test(w.message)), msgs(noSection.warnings));
});

// ---------- v0.9.3: 외부 연동 실제 키 확인(수동 케이스 한 행) ----------

test('외부 연동 실제 키 확인: guide/qa.md 의 예시 행(확인·미확인)을 시험 문서에 넣어도 형식 오류·경고가 없다', () => {
  const qa = fs.readFileSync(path.resolve(__dirname, '../plugins/team-tdd/templates/project-docs/guide/qa.md'), 'utf8');
  const i = qa.indexOf('### 외부 연동 실제 키 확인');
  assert.ok(i >= 0, 'qa.md 에 "외부 연동 실제 키 확인" 절');
  const part = qa.slice(i).split('\n## ')[0];
  const rows = part.split('\n').filter((l) => l.startsWith('| TC-OR1-'));
  const cases = rows.filter((l) => l.split('|').length - 2 === 11);
  const results = rows.filter((l) => l.split('|').length - 2 === 8);
  assert.ok(cases.length >= 1, '시험 케이스 예시 행');
  assert.ok(results.some((l) => /실제 키 확인: /.test(l)) && results.some((l) => /실제 키 미확인: /.test(l)), '결과 예시: 확인·미확인');
  const baseCases = [`| TC-OR1-001 | RQ-01 | OR1 | UP-OR-001 | 주문 등록 | 정상 | 로그인 | 저장 | 수량 1 | 저장된다 | src/order.test.ts::주문::등록 |`];
  for (const r of results) {
    const d = parseQaDoc(doc({ cases: [...baseCases, ...cases], results: [`| TC-OR1-001 | 저장됨 | Pass | 2026-12-10 | | | | CI:job-1 |`, r] }), '20261210-OR1.md');
    assert.deepEqual(d.errors, [], r);
    const lineOf = (l) => d.cases.concat(d.results).map((x) => x.line);
    const mine = d.warnings.filter((w) => lineOf().includes(w.line));
    assert.deepEqual(mine, [], r);
  }
});
