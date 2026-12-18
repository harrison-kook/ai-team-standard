// 제출용 엑셀(qa-export.cjs): 시험 절차서·결과서 시트 구성, 표지 자리표시자·설정·인자, 집계, --check, 파일 쓰기
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');
const SCRIPT = path.join(PLUGIN, 'scripts/qa-export.cjs');
const { buildWorkbooks, exportQa, loadCover } = require(SCRIPT);
const { parseQaDoc, aggregate } = require('../plugins/team-tdd/scripts/lib/qa-doc.cjs');
const { STYLE } = require('../plugins/team-tdd/scripts/lib/xlsx.cjs');

const sep = (n) => '|' + '---|'.repeat(n);
function doc({ feature = 'OR1', date = '2026-12-10', cases, results, defects = [], os: osName = 'Linux' }) {
  return [
    '---',
    'template: qa-v1',
    `title: ${feature} 시험`,
    `date: ${date}`,
    `features: [${feature}]`,
    'screens: [UP-OR-001]',
    `branch: feature/${feature}-dev-261210`,
    'mr: "!3"',
    'testers: [작업자, QA]',
    'reviewer: PM',
    'status: 완료',
    '---',
    '## 시험 환경',
    '| 항목 | 값 |',
    sep(2),
    `| OS | ${osName} |`,
    '| 런타임 | Node 22 |',
    '## 시험 케이스',
    '| 시험ID | 요구사항ID | 기능ID | 화면ID | 시험 항목 | 구분 | 사전조건 | 시험 절차 | 입력 데이터 | 예상 결과 | 자동화 테스트 |',
    sep(11),
    ...cases,
    '## 시험 결과',
    '| 시험ID | 실제 결과 | 판정 | 시험일 | 결함ID | 조치 | 재시험 | 증빙 |',
    sep(8),
    ...results,
    '## 결함',
    '| 결함ID | 시험ID | 내용 | 심각도 | 조치 | 조치 커밋 | 상태 |',
    sep(7),
    ...defects,
    '',
  ].join('\n');
}
const OR1 = doc({
  cases: ['| TC-OR1-001 | RQ-01 | OR1 | UP-OR-001 | 주문 등록 | 정상 | 로그인 | 1. 입력<br>2. 저장 | 수량 1 | 저장 | a.test.ts::등록 |', '| TC-OR1-002 | RQ-01 | OR1 | UP-OR-001 | 미로그인 | 권한 | | 저장 | | 401 | 수동 |'],
  results: ['| TC-OR1-001 | 저장됨 | Pass | 2026-12-10 | | | | CI:job-1 |', '| TC-OR1-002 | 500 | Fail | 2026-12-10 | DF-OR1-01 | 수정 중 | | |'],
  defects: ['| DF-OR1-01 | TC-OR1-002 | 500 응답 | 상 | 권한 검사 추가 | | 열림 |'],
});
const OR2 = doc({
  feature: 'OR2',
  date: '2026-12-12',
  os: 'Windows 11',
  cases: ['| TC-OR2-001 | | OR2 | | 목록 | 정상 | | | | | 수동 |', '| TC-OR2-002 | | OR2 | | 엑셀 | 정상 | | | | | 수동 |'],
  results: ['| TC-OR2-001 | 보임 | Pass | 2026-12-12 | | | | |', '| TC-OR2-002 | - | N/A | 2026-12-12 | | | | |'],
});

const COVER = {
  projectName: '시험 사업',
  organization: '시험 기관',
  docNumber: { procedure: 'DOC-TP', result: 'DOC-TR' },
  version: '1.2',
  author: '작성자A',
  reviewer: '확인자B',
  date: '2026-12-18',
  revisions: [
    { version: '1.0', date: '2026-12-01', description: '최초 작성', author: '작성자A', reviewer: '확인자B' },
    { version: '1.2', date: '2026-12-18', description: 'OR2 추가', author: '작성자A', reviewer: '확인자B' },
  ],
};

const books = () => {
  const docs = [parseQaDoc(OR1, '20261210-OR1.md'), parseQaDoc(OR2, '20261212-OR2.md')];
  return buildWorkbooks(aggregate(docs), COVER, docs);
};
const sheet = (book, name) => {
  const s = book.sheets.find((x) => x.name === name);
  assert.ok(s, `${name} 시트가 없다: ${book.sheets.map((x) => x.name).join(', ')}`);
  return s;
};
const val = (c) => (c === null || c === undefined ? null : typeof c === 'object' ? c.v : c);
const texts = (s) => s.rows.map((r) => (r || []).map(val));
const flat = (s) => texts(s).flat().filter((x) => x !== null && x !== undefined);
/** 첫 칸이 first 인 머리글 행 번호와 그 아래 데이터 행 */
function table(s, first) {
  const rows = texts(s);
  const h = rows.findIndex((r) => r[0] === first);
  assert.ok(h >= 0, `${s.name}: "${first}" 머리글 행`);
  const data = [];
  for (let i = h + 1; i < rows.length && rows[i].length && rows[i][0] !== null && rows[i][0] !== ''; i++) data.push(rows[i]);
  return { header: rows[h], index: h, data };
}

test('buildWorkbooks: 시험 절차서 시트 = 표지·개정 이력·시험 개요·시험 케이스·요구사항 추적, 결과서 = 표지·개정 이력·결과 요약·시험 결과·결함 목록', () => {
  const b = books();
  assert.deepEqual(b.procedure.sheets.map((s) => s.name), ['표지', '개정 이력', '시험 개요', '시험 케이스', '요구사항 추적']);
  assert.deepEqual(b.result.sheets.map((s) => s.name), ['표지', '개정 이력', '결과 요약', '격리 검사', '시험 결과', '결함 목록'], 'B-14: 결과 요약 뒤 격리 검사');
  assert.equal(b.procedure.creator, '작성자A');
  assert.equal(b.procedure.created, '2026-12-18');
});

test('표지: 사업명·문서명·문서 번호·버전·작성일·작성자·확인자·작성 기관·로고 자리', () => {
  const b = books();
  const p = flat(sheet(b.procedure, '표지'));
  for (const v of ['시험 사업', '시험 절차서', 'DOC-TP', '1.2', '2026-12-18', '작성자A', '확인자B', '시험 기관', '<로고>']) assert.ok(p.includes(v), v);
  const r = flat(sheet(b.result, '표지'));
  assert.ok(r.includes('시험 결과서') && r.includes('DOC-TR'));
});

test('개정 이력: 버전·일자·내용·작성자·확인자', () => {
  const t = table(sheet(books().procedure, '개정 이력'), '버전');
  assert.deepEqual(t.header, ['버전', '일자', '내용', '작성자', '확인자']);
  assert.deepEqual(t.data, [['1.0', '2026-12-01', '최초 작성', '작성자A', '확인자B'], ['1.2', '2026-12-18', 'OR2 추가', '작성자A', '확인자B']]);
});

test('시험 개요: 범위(기능ID·케이스 수), 시험 환경(문서마다 다른 값은 모두), 진입·종료·판정 기준', () => {
  const f = flat(sheet(books().procedure, '시험 개요'));
  const all = f.join('\n');
  assert.match(all, /OR1, OR2/);
  assert.match(all, /4건/);
  assert.match(all, /Linux/);
  assert.match(all, /Windows 11/);
  for (const k of ['목적', '범위', '시험 환경', '진입 기준', '종료 기준', '판정 기준']) assert.ok(f.includes(k), k);
  assert.match(all, /Pass/);
});

test('시험 케이스 시트: 고정 열 + 출처, 줄바꿈 그대로, 머리글 고정·자동 필터·가로 인쇄·열 너비', () => {
  const s = sheet(books().procedure, '시험 케이스');
  const t = table(s, '시험ID');
  assert.deepEqual(t.header, ['시험ID', '요구사항ID', '기능ID', '화면ID', '시험 항목', '구분', '사전조건', '시험 절차', '입력 데이터', '예상 결과', '자동화 테스트', '출처']);
  assert.deepEqual(t.data.map((r) => r[0]), ['TC-OR1-001', 'TC-OR1-002', 'TC-OR2-001', 'TC-OR2-002']);
  assert.equal(t.data[0][7], '1. 입력\n2. 저장');
  assert.equal(t.data[0][11], '20261210-OR1.md');
  assert.equal(s.freeze, t.index + 1);
  assert.equal(s.autoFilter, `A${t.index + 1}:L${t.index + 1 + t.data.length}`);
  assert.equal(s.landscape, true);
  assert.equal(s.columns.length, 12);
  assert.equal(s.rows[t.index][0].s, 'header');
  assert.equal(s.rows[t.index + 1][0].s, 'body');
});

test('요구사항 추적: 요구사항ID → 기능ID → 시험ID, 요구사항ID 가 빈 케이스는 (없음)', () => {
  const t = table(sheet(books().procedure, '요구사항 추적'), '요구사항ID');
  assert.deepEqual(t.header, ['요구사항ID', '기능ID', '시험ID', '건수']);
  assert.deepEqual(t.data, [['RQ-01', 'OR1', 'TC-OR1-001\nTC-OR1-002', 2], ['(없음)', 'OR2', 'TC-OR2-001\nTC-OR2-002', 2]]);
});

test('결과 요약: 전체·Pass·Fail·N/A·미시험(숫자)·통과율(백분율), 기능별, 결함 심각도×상태', () => {
  const s = sheet(books().result, '결과 요약');
  const rows = s.rows;
  const find = (label) => rows.find((r) => r && val(r[0]) === label);
  assert.equal(val(find('전체')[1]), 4);
  assert.equal(val(find('Pass')[1]), 2);
  assert.equal(val(find('Fail')[1]), 1);
  assert.equal(val(find('N/A')[1]), 1);
  assert.equal(val(find('미시험')[1]), 0);
  const rate = find('통과율')[1];
  assert.equal(rate.v, 2 / 3);
  assert.equal(rate.s, 'percent');
  const f = table(s, '기능ID');
  assert.deepEqual(f.header, ['기능ID', '전체', 'Pass', 'Fail', 'N/A', '미시험', '통과율']);
  assert.deepEqual(f.data.map((r) => r.slice(0, 6)), [['OR1', 2, 1, 1, 0, 0], ['OR2', 2, 1, 0, 1, 0]]);
  assert.equal(f.data[0][6], 0.5);
  assert.equal(f.data[1][6], 1);
  const d = table(s, '심각도');
  assert.deepEqual(d.header, ['심각도', '열림', '조치', '종료', '계']);
  assert.deepEqual(d.data, [['상', 1, 0, 0, 1], ['중', 0, 0, 0, 0], ['하', 0, 0, 0, 0]]);
});

test('결과 요약: 통과율 바로 아래 줄에 정의(Pass ÷ (전체 − N/A), 미시험은 분모에 포함)', () => {
  const rows = sheet(books().result, '결과 요약').rows;
  const i = rows.findIndex((r) => r && val(r[0]) === '통과율');
  const note = String(val(rows[i + 1][0]));
  assert.match(note, /통과율/);
  assert.ok(note.includes('Pass ÷ (전체 − N/A)'), note);
  assert.match(note, /미시험은 분모에 포함/);
});

test('결과 요약: 통과율을 낼 수 없으면(모두 N/A) "해당 없음"', () => {
  const only = parseQaDoc(doc({ cases: ['| TC-OR1-001 | | OR1 | | a | 정상 | | | | | 수동 |'], results: ['| TC-OR1-001 | - | N/A | 2026-12-10 | | | | |'] }), 'a.md');
  const b = buildWorkbooks(aggregate([only]), COVER, [only]);
  const row = sheet(b.result, '결과 요약').rows.find((r) => r && val(r[0]) === '통과율');
  assert.equal(val(row[1]), '해당 없음');
});

test('시험 결과 시트: 열 구성, 판정 Pass·Fail 은 채우기 스타일, 시험자는 쉼표로', () => {
  const s = sheet(books().result, '시험 결과');
  const t = table(s, '시험ID');
  assert.deepEqual(t.header, ['시험ID', '기능ID', '화면ID', '시험 항목', '구분', '예상 결과', '실제 결과', '판정', '시험일', '시험자', '확인자', '결함ID', '조치', '재시험', '증빙', '출처']);
  assert.deepEqual(t.data[1].slice(0, 9), ['TC-OR1-002', 'OR1', 'UP-OR-001', '미로그인', '권한', '401', '500', 'Fail', '2026-12-10']);
  assert.equal(t.data[1][9], '작업자, QA');
  assert.equal(t.data[1][10], 'PM');
  assert.equal(t.data[1][11], 'DF-OR1-01');
  assert.equal(s.rows[t.index + 1][7].s, 'pass');
  assert.equal(s.rows[t.index + 2][7].s, 'fail');
  assert.equal(s.rows[t.index + 4][7].s, 'body', 'N/A 는 본문');
  assert.equal(s.freeze, t.index + 1);
  assert.ok(s.autoFilter);
});

test('결함 목록 시트: 결함 표 + 출처, 결함이 없으면 "없음" 한 줄', () => {
  const t = table(sheet(books().result, '결함 목록'), '결함ID');
  assert.deepEqual(t.header, ['결함ID', '시험ID', '내용', '심각도', '조치', '조치 커밋', '상태', '출처']);
  assert.deepEqual(t.data, [['DF-OR1-01', 'TC-OR1-002', '500 응답', '상', '권한 검사 추가', '', '열림', '20261210-OR1.md']]);
  const none = parseQaDoc(OR2, 'b.md');
  const s = sheet(buildWorkbooks(aggregate([none]), COVER, [none]).result, '결함 목록');
  assert.ok(flat(s).includes('없음'));
});

function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-export-'));
  for (const [p, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    fs.writeFileSync(path.join(root, p), c);
  }
  return root;
}

test('loadCover: qa-docs.json 이 없으면 자리표시자와 경고, 있으면 그 값, 인자가 덮어쓴다(문서 번호는 -TP·-TR)', () => {
  const none = loadCover(path.join(os.tmpdir(), 'qa-none-' + process.pid), { date: '2026-12-18' });
  assert.equal(none.cover.projectName, '<사업명>');
  assert.equal(none.cover.author, '<작성자>');
  assert.equal(none.cover.docNumber.procedure, '<문서 번호>-TP');
  assert.equal(none.cover.version, '1.0');
  assert.ok(none.warnings.some((w) => /qa-docs\.json/.test(w)));
  const dir = project({ 'qa-docs.json': JSON.stringify(COVER) });
  const got = loadCover(dir, {});
  assert.equal(got.cover.projectName, '시험 사업');
  assert.equal(got.cover.version, '1.2');
  assert.deepEqual(got.warnings, []);
  const over = loadCover(dir, { projectName: '다른 사업', version: '2.0', author: 'A', reviewer: 'B', docNumber: 'X-01', date: '2027-01-02' });
  assert.equal(over.cover.projectName, '다른 사업');
  assert.equal(over.cover.version, '2.0');
  assert.equal(over.cover.author, 'A');
  assert.equal(over.cover.reviewer, 'B');
  assert.deepEqual(over.cover.docNumber, { procedure: 'X-01-TP', result: 'X-01-TR' });
  assert.equal(over.cover.date, '2027-01-02');
  // 자리표시자가 남은 값은 경고
  const ph = loadCover(project({ 'qa-docs.json': JSON.stringify({ projectName: '<사업명>' }) }), {});
  assert.ok(ph.warnings.some((w) => /자리표시자/.test(w)));
});

test('exportQa: 두 파일을 local/qa-export 에 쓰고(xlsx), 형식 오류가 있으면 쓰지 않는다, check 는 검사만', () => {
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/20261212-OR2.md': OR2, 'project-docs/qa/qa-docs.json': JSON.stringify(COVER) });
  const r = exportQa({ root, date: '2026-12-18' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.files.map((f) => path.relative(root, f).replace(/\\/g, '/')), ['local/qa-export/시험절차서-1.2.xlsx', 'local/qa-export/시험결과서-1.2.xlsx']);
  for (const f of r.files) assert.equal(fs.readFileSync(f).readUInt32LE(0), 0x04034b50, 'zip');
  const out = path.join(root, 'out');
  assert.equal(exportQa({ root, out, version: '9.9', date: '2026-12-18' }).files[0], path.join(out, '시험절차서-9.9.xlsx'));
  const checkOnly = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  const c = exportQa({ root: checkOnly, check: true });
  assert.deepEqual(c.files, []);
  assert.ok(!fs.existsSync(path.join(checkOnly, 'local')));
  const bad = project({ 'project-docs/qa/20261210-OR1.md': OR1.replace('| 정상 |', '| 보통 |') });
  const e = exportQa({ root: bad });
  assert.ok(e.errors.length > 0);
  assert.deepEqual(e.files, []);
  assert.ok(!fs.existsSync(path.join(bad, 'local')));
});

test('exportQa: 기능·기간으로 거른다', () => {
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/20261212-OR2.md': OR2 });
  const r = exportQa({ root, features: ['OR2'], check: true });
  assert.deepEqual(r.aggregate.cases.map((c) => c['기능ID']), ['OR2', 'OR2']);
  assert.deepEqual(exportQa({ root, from: '2026-12-11', check: true }).aggregate.cases.map((c) => c['기능ID']), ['OR2', 'OR2']);
});

test('qa-export CLI: --check 는 오류를 파일:줄로 보이고 종료 1, 정상이면 0, 내보내기는 파일 경로를 출력', () => {
  const bad = project({ 'project-docs/qa/20261210-OR1.md': OR1.replace('| 정상 |', '| 보통 |') });
  const a = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: bad, encoding: 'utf8' });
  assert.equal(a.status, 1);
  assert.match(a.stderr, /20261210-OR1\.md:\d+/);
  const good = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  const b = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: good, encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  const c = spawnSync(process.execPath, [SCRIPT, '--version', '1.0', '--date', '2026-12-18'], { cwd: good, encoding: 'utf8' });
  assert.equal(c.status, 0, c.stderr);
  assert.match(c.stdout, /시험절차서-1\.0\.xlsx/);
  assert.match(c.stdout, /시험결과서-1\.0\.xlsx/);
  assert.match(c.stderr, /qa-docs\.json/, '자리표시자 경고');
  const d = spawnSync(process.execPath, [SCRIPT, '--from'], { cwd: good, encoding: 'utf8' });
  assert.equal(d.status, 2);
});

test('xlsx 스타일 이름이 lib/xlsx 에 있다(절차서·결과서가 쓰는 것)', () => {
  const used = new Set();
  const b = books();
  for (const s of [...b.procedure.sheets, ...b.result.sheets]) for (const r of s.rows) for (const c of r || []) if (c && typeof c === 'object' && c.s) used.add(c.s);
  for (const s of used) assert.ok(s in STYLE, s);
  assert.ok(used.has('title') && used.has('header') && used.has('label'));
});

test('qa-export CLI: --version 은 파일 이름에 쓸 수 있는 값만([0-9A-Za-z._-], .. 금지), 아니면 사용법 오류 종료 2와 이유. qa-docs.json 의 version 도 같다', () => {
  const good = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  for (const bad of ['../1', '1.0/x', 'a:b', '..']) {
    const r = spawnSync(process.execPath, [SCRIPT, '--version', bad, '--date', '2026-12-18'], { cwd: good, encoding: 'utf8' });
    assert.equal(r.status, 2, `${bad}: ${r.stderr}`);
    assert.match(r.stderr, /버전|version/, bad);
  }
  assert.ok(!fs.existsSync(path.join(good, 'local')));
  const json = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/qa-docs.json': JSON.stringify({ ...COVER, version: '../../x' }) });
  const j = spawnSync(process.execPath, [SCRIPT, '--date', '2026-12-18'], { cwd: json, encoding: 'utf8' });
  assert.equal(j.status, 2, j.stderr);
  assert.match(j.stderr, /version|버전/);
});

test('loadCover: qa-docs.json 앞의 UTF-8 BOM 은 무시한다', () => {
  const dir = project({ 'qa-docs.json': '\uFEFF' + JSON.stringify(COVER) });
  assert.equal(loadCover(dir, {}).cover.projectName, '시험 사업');
});

test('loadCover·--check: 개정 이력에 YYYY-MM-DD·자리표시자가 남으면 경고, 머리말 자리표시자도 --check 에서 WARN', () => {
  const left = loadCover(project({ 'qa-docs.json': JSON.stringify({ ...COVER, revisions: [{ version: '1.0', date: 'YYYY-MM-DD', description: '최초 작성', author: '<작성자>', reviewer: '확인자B' }] }) }), {});
  assert.ok(left.warnings.some((w) => /개정 이력/.test(w) && /YYYY-MM-DD/.test(w)), left.warnings.join('\n'));
  assert.ok(left.warnings.some((w) => /개정 이력/.test(w) && /자리표시자|작성자/.test(w)), left.warnings.join('\n'));
  assert.ok(!loadCover(project({ 'qa-docs.json': JSON.stringify(COVER) }), {}).warnings.some((w) => /개정 이력/.test(w)));
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1.replace('reviewer: PM', 'reviewer: <확인자>'), 'project-docs/qa/qa-docs.json': JSON.stringify(COVER) });
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /WARN: 20261210-OR1\.md:1: .*reviewer/);
});

/** fs 함수를 잠시 바꿔 쓰기 실패를 흉내 낸다 */
function withFsFailure(name, when, fn) {
  const orig = fs[name];
  fs[name] = function (...a) {
    if (when(...a)) {
      const e = new Error('EBUSY: resource busy or locked');
      e.code = 'EBUSY';
      throw e;
    }
    return orig.apply(this, a);
  };
  try {
    return fn();
  } finally {
    fs[name] = orig;
  }
}

test('exportQa: 엑셀 쓰기 실패(EBUSY 등)는 파일 이름과 함께 별도 오류(exitCode 3), 두 파일은 임시 이름으로 쓴 뒤 바꿔 한쪽만 바뀌지 않는다', () => {
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/qa-docs.json': JSON.stringify(COVER) });
  const out = path.join(root, 'local/qa-export');
  fs.mkdirSync(out, { recursive: true });
  const proc = path.join(out, '시험절차서-1.2.xlsx');
  const res = path.join(out, '시험결과서-1.2.xlsx');
  fs.writeFileSync(proc, 'old-proc');
  fs.writeFileSync(res, 'old-res');
  const expectFail = (name, when) => {
    let err;
    try {
      withFsFailure(name, when, () => exportQa({ root, date: '2026-12-18' }));
    } catch (e) {
      err = e;
    }
    assert.ok(err, `${name}: 오류가 나야 한다`);
    assert.equal(err.exitCode, 3);
    assert.match(err.message, /시험결과서-1\.2\.xlsx/);
    assert.match(err.message, /다른 프로그램에서 열려 있으면 닫고 다시/);
    assert.equal(fs.readFileSync(proc, 'utf8'), 'old-proc', `${name}: 절차서는 그대로`);
    assert.equal(fs.readFileSync(res, 'utf8'), 'old-res', `${name}: 결과서는 그대로`);
    assert.deepEqual(fs.readdirSync(out).sort(), ['시험결과서-1.2.xlsx', '시험절차서-1.2.xlsx'], `${name}: 임시 파일이 남지 않는다`);
  };
  // 결과서 임시 파일 쓰기 실패
  expectFail('writeFileSync', (f) => String(f).includes('시험결과서'));
  // 열려 있는 결과서(이름 바꾸기 실패)
  expectFail('renameSync', (a, b) => String(a) === res || String(b) === res);
  // 실패가 없으면 둘 다 바뀐다
  const ok = exportQa({ root, date: '2026-12-18' });
  assert.equal(ok.files.length, 2);
  for (const f of [proc, res]) assert.equal(fs.readFileSync(f).readUInt32LE(0), 0x04034b50);
  assert.deepEqual(fs.readdirSync(out).sort(), ['시험결과서-1.2.xlsx', '시험절차서-1.2.xlsx']);
});

test('qa-export CLI: 쓰기 실패는 종료 3, 파일 이름과 닫고 다시 하라는 안내, 사용법에 종료 코드 3', () => {
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  const hook = path.join(root, 'fail-hook.cjs');
  fs.writeFileSync(hook, "const fs = require('fs'); const o = fs.renameSync; fs.renameSync = function (a, b) { if (String(b).includes('시험결과서')) { const e = new Error('EBUSY: resource busy or locked'); e.code = 'EBUSY'; throw e; } return o.apply(this, arguments); };\n");
  const r = spawnSync(process.execPath, ['-r', hook, SCRIPT, '--date', '2026-12-18'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /시험결과서-1\.0\.xlsx/);
  assert.match(r.stderr, /다른 프로그램에서 열려 있으면 닫고 다시/);
  assert.ok(!fs.existsSync(path.join(root, 'local/qa-export/시험절차서-1.0.xlsx')), '한쪽만 남지 않는다');
  const u = spawnSync(process.execPath, [SCRIPT, '--nope'], { cwd: root, encoding: 'utf8' });
  assert.equal(u.status, 2);
  assert.match(u.stderr, /3/);
  assert.match(fs.readFileSync(SCRIPT, 'utf8'), /종료 코드:.*3 /);
});

test('loadCover·CLI: qa-docs.json 이 객체가 아니면(null 등) 형식 오류, --from 이 --to 보다 늦으면 사용법 오류', () => {
  for (const bad of ['null', '[]', '"x"']) assert.throws(() => loadCover(project({ 'qa-docs.json': bad }), {}), /qa-docs\.json.*형식/, bad);
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/qa-docs.json': 'null' });
  const a = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: root, encoding: 'utf8' });
  assert.equal(a.status, 2);
  assert.match(a.stderr, /qa-docs\.json.*형식/);
  assert.doesNotMatch(a.stderr, /TypeError|Cannot read/);
  const good = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  const b = spawnSync(process.execPath, [SCRIPT, '--check', '--from', '2026-12-20', '--to', '2026-12-10'], { cwd: good, encoding: 'utf8' });
  assert.equal(b.status, 2);
  assert.match(b.stderr, /--from/);
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--check', '--from', '2026-12-10', '--to', '2026-12-10'], { cwd: good, encoding: 'utf8' }).status, 0);
});

// ---------- v0.9.2 B-11·B-13·B-14 ----------

const { isolationSheet } = require(SCRIPT);

test('B-11 qa-export CLI: --check 도 qa-docs.json 의 version 을 검사한다(파일 이름에 못 쓰면 종료 2)', () => {
  const json = project({ 'project-docs/qa/20261210-OR1.md': OR1, 'project-docs/qa/qa-docs.json': JSON.stringify({ ...COVER, version: '../x' }) });
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: json, encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /qa-docs\.json 의 version/);
  assert.ok(!fs.existsSync(path.join(json, 'local')));
});

const MULTI = doc({
  feature: 'AC1',
  cases: ['| TC-AC1-001 | | AC1, AC3 | | a | 정상 | | | | | 수동 |', '| TC-AC1-002 | | | | b | 정상 | | | | | 수동 |', '| TC-AC3-001 | | AC3 | | c | 정상 | | | | | 수동 |', '| TC-AC1-003 | | AC1 | | d | 정상 | | | | | 수동 |'],
  results: ['| TC-AC1-001 | ok | Pass | 2026-12-10 | | | | |'],
});

test('B-13 시험 개요 범위: 기능ID 를 나눠 중복 없이 정렬, 빈 기능ID 는 끝에 "공통"', () => {
  const docs = [parseQaDoc(MULTI, '20261210-AC1.md')];
  const all = flat(sheet(buildWorkbooks(aggregate(docs), COVER, docs).procedure, '시험 개요')).join('\n');
  assert.match(all, /기능ID: AC1, AC3, 공통\n/);
});

test('B-13 결과 요약 기능별 표: "AC1, AC3" 묶음 줄·이름 없는 줄이 없고 빈 기능ID 는 "공통", 합계 = 전체', () => {
  const docs = [parseQaDoc(MULTI, '20261210-AC1.md')];
  const s = sheet(buildWorkbooks(aggregate(docs), COVER, docs).result, '결과 요약');
  const t = table(s, '기능ID');
  assert.deepEqual(t.data.map((r) => r[0]), ['AC1', 'AC3', '공통']);
  assert.equal(t.data.reduce((n, r) => n + r[1], 0), 4);
  assert.match(flat(s).join('\n'), /시험ID 의 기능ID/, '여러 기능ID 케이스를 세는 기준 안내');
});

test('B-13 시험 환경: 공백만 다른 값은 하나로 합치고, 정말 다른 값은 " / " 로 나눠 모두 보인다', () => {
  const a = parseQaDoc(doc({ feature: 'OR1', os: 'Windows  11 ', cases: ['| TC-OR1-001 | | OR1 | | 등록 | 정상 | | | | | 수동 |'], results: [] }), '20261210-OR1.md');
  const b = parseQaDoc(doc({ feature: 'OR2', date: '2026-12-12', os: 'Windows 11', cases: ['| TC-OR2-001 | | OR2 | | 목록 | 정상 | | | | | 수동 |'], results: [] }), '20261212-OR2.md');
  const c = parseQaDoc(doc({ feature: 'OR3', date: '2026-12-13', os: 'Linux', cases: ['| TC-OR3-001 | | OR3 | | 목록 | 정상 | | | | | 수동 |'], results: [] }), '20261213-OR3.md');
  const all = flat(sheet(buildWorkbooks(aggregate([a, b]), COVER, [a, b]).procedure, '시험 개요')).join('\n');
  assert.match(all, /OS: Windows 11(\n|$)/);
  assert.match(all, /런타임: Node 22/);
  const three = flat(sheet(buildWorkbooks(aggregate([a, b, c]), COVER, [a, b, c]).procedure, '시험 개요')).join('\n');
  assert.match(three, /OS: Windows 11 \/ Linux/);
});

const ISO = (verdictLine) => ['## 격리 검사', '', '```text', '$ node tools/tdd/check-test-isolation.cjs origin/main --green', verdictLine, '```', ''].join('\n');

test('B-14 결과서: 결과 요약 뒤 "격리 검사" 시트(문서당 한 행: 문서·기능ID·명령·판정·HEAD·기준·원문), 결과 요약에 한 줄', () => {
  const a = parseQaDoc(OR1 + ISO('OK: 테스트 격리 검사 통과 (HEAD 1a2b3c4d, 기준 origin/main 5e6f7a8b)'), '20261210-OR1.md');
  const b = parseQaDoc(OR2, '20261212-OR2.md');
  const book = buildWorkbooks(aggregate([a, b]), COVER, [a, b]).result;
  assert.deepEqual(book.sheets.map((s) => s.name), ['표지', '개정 이력', '결과 요약', '격리 검사', '시험 결과', '결함 목록']);
  const t = table(sheet(book, '격리 검사'), '문서');
  assert.deepEqual(t.header, ['문서', '기능ID', '명령', '판정', 'HEAD', '기준', '원문']);
  assert.deepEqual(t.data[0].slice(0, 6), ['20261210-OR1.md', 'OR1', 'node tools/tdd/check-test-isolation.cjs origin/main --green', 'PASS', '1a2b3c4d', 'origin/main 5e6f7a8b']);
  assert.match(t.data[0][6], /OK: 테스트 격리 검사 통과/);
  assert.deepEqual(t.data[1].slice(0, 4), ['20261212-OR2.md', 'OR2', '', '']);
  assert.match(flat(sheet(book, '결과 요약')).join('\n'), /격리 검사: 문서 2개 중 PASS 1/);
});

test('B-14 isolationSheet: 문서가 없으면 "해당 없음" 한 줄', () => {
  const s = isolationSheet([]);
  assert.equal(s.name, '격리 검사');
  assert.ok(flat(s).includes('해당 없음'));
});

test('B-14 qa-export CLI: --check 는 격리 검사 결과 줄이 없는 문서를 경고만 하고 종료 0', () => {
  const root = project({ 'project-docs/qa/20261210-OR1.md': OR1 });
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /WARN.*격리 검사/);
});
