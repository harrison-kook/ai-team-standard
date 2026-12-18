// 시험 문서 템플릿(project-docs/qa): 절 제목·표 머리글이 고정 형식 그대로인지, 정해진 값·ID 규칙·자리표시자가 있는지 본다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const QA = path.resolve(__dirname, '../plugins/team-tdd/templates/project-docs/qa');
const read = (p) => fs.readFileSync(path.join(QA, p), 'utf8');

// 기계가 다시 읽는 고정 머리글(결정 20261218-standard-qa-docs.md 3번)
const HEADERS = {
  '## 시험 환경': '| 항목 | 값 |',
  '## 시험 케이스': '| 시험ID | 요구사항ID | 기능ID | 화면ID | 시험 항목 | 구분 | 사전조건 | 시험 절차 | 입력 데이터 | 예상 결과 | 자동화 테스트 |',
  '## 시험 결과': '| 시험ID | 실제 결과 | 판정 | 시험일 | 결함ID | 조치 | 재시험 | 증빙 |',
  '## 결함': '| 결함ID | 시험ID | 내용 | 심각도 | 조치 | 조치 커밋 | 상태 |',
  '## QA 리뷰': '| 수준 | 위치 | 지적 | 조치 |',
  '## 화면 대조': '| 화면·상태 | 항목 | 설계 | 실제 | 처리 |',
};
const ORDER = ['## 시험 환경', '## 시험 케이스', '## 시험 결과', '## 결함', '## 격리 검사', '## QA 리뷰', '## 화면 대조'];

/** "## 제목" 다음부터 다음 "## " 앞까지 */
function sectionOf(text, title) {
  const lines = text.split(/\r?\n/);
  const i = lines.indexOf(title);
  assert.ok(i >= 0, `"${title}" 절이 없다`);
  const rest = lines.slice(i + 1);
  const end = rest.findIndex((l) => l.startsWith('## '));
  return end < 0 ? rest : rest.slice(0, end);
}

test('QA 템플릿: 머리말에 template qa-v1 과 머리 항목(기능ID·화면ID·브랜치·MR·시험일·시험자·확인자·상태)', () => {
  const t = read('_template.md');
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(t);
  assert.ok(fm, '머리말');
  for (const key of ['template', 'title', 'date', 'features', 'screens', 'branch', 'mr', 'testers', 'reviewer', 'status']) {
    assert.match(fm[1], new RegExp(`^${key}:`, 'm'), key);
  }
  assert.match(fm[1], /^template: qa-v1$/m);
  assert.match(fm[1], /^date: YYYY-MM-DD$/m);
  assert.match(fm[1], /^status: 작성중$/m);
  assert.match(fm[1], /^testers: \[<작업자 역할명>, <QA 역할명>\]$/m, '시험자는 사람 이름·계정이 아닌 역할명');
});

test('QA 템플릿: 절이 정해진 순서로 있다', () => {
  const lines = read('_template.md').split(/\r?\n/);
  const found = lines.filter((l) => l.startsWith('## '));
  assert.deepEqual(found, ORDER);
});

test('QA 템플릿: 표가 있는 절은 머리글 줄이 글자 그대로이고 바로 아래 구분 줄이 있다', () => {
  const t = read('_template.md');
  for (const [title, header] of Object.entries(HEADERS)) {
    const body = sectionOf(t, title);
    const i = body.indexOf(header);
    assert.ok(i >= 0, `${title} 머리글: ${header}`);
    const cols = header.split('|').length - 2;
    assert.equal(body[i + 1], '|' + '---|'.repeat(cols), `${title} 구분 줄`);
  }
});

test('QA 템플릿: 케이스·결과 표의 예시 행은 시험ID 규칙(TC-<기능ID>-001)과 자리표시자', () => {
  const t = read('_template.md');
  assert.ok(sectionOf(t, '## 시험 케이스').some((l) => l.startsWith('| TC-<기능ID>-001 |')));
  assert.ok(sectionOf(t, '## 시험 결과').some((l) => l.startsWith('| TC-<기능ID>-001 |')));
  // 결함 표는 비어 있다(결함이 없으면 행이 없다)
  const defects = sectionOf(t, '## 결함');
  const h = defects.indexOf(HEADERS['## 결함']);
  assert.ok(!defects.slice(h + 2).some((l) => l.startsWith('|')), '결함 표 예시 행 없음');
});

test('QA 템플릿: 형식 규칙 주석에 정해진 값·ID 규칙·줄바꿈·비밀값 금지·초안 명령', () => {
  const t = read('_template.md');
  for (const v of ['정상·오류·경계·권한', 'Pass·Fail·N/A', '빈칸 = 미시험', '상·중·하', 'Must·Should·Nit', '열림·조치·종료']) assert.ok(t.includes(v), v);
  assert.match(t, /TC-<기능ID>-<세 자리 번호>/);
  assert.match(t, /DF-<기능ID>-<두 자리 번호>/);
  assert.match(t, /<br>/);
  assert.match(t, /\\\|/);
  assert.match(t, /<파일 경로>::<테스트 이름>/);
  assert.match(t, /비밀번호·토큰·운영 주소·개인 연락처/);
  assert.match(t, /node tools\/tdd\/qa-draft\.cjs origin\/<기본 브랜치>/);
});

test('QA 템플릿: 격리 검사 절에 --green 명령, 화면 대조 절에 assets 스크린샷 자리', () => {
  const t = read('_template.md');
  assert.ok(sectionOf(t, '## 격리 검사').join('\n').includes('node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치> --green'));
  assert.match(sectionOf(t, '## 화면 대조').join('\n'), /assets\/<기능ID>\//);
});

test('QA README: 파일 이름 규칙, 초안·엑셀·형식 검사 명령, assets 규칙, 엑셀 출력은 local/', () => {
  const r = read('README.md');
  assert.match(r, /<YYYYMMDD>-<기능ID>\.md/);
  assert.match(r, /node tools\/tdd\/qa-draft\.cjs origin\/<기본 브랜치>/);
  assert.match(r, /node tools\/tdd\/qa-export\.cjs/);
  assert.match(r, /--check/);
  assert.match(r, /assets\/<기능ID>\//);
  assert.match(r, /500KB/);
  assert.match(r, /local\/qa-export\//);
  assert.match(r, /qa-docs\.json/);
});

test('qa-docs.json: 표지·개정 이력 키가 있고 값은 자리표시자(회사·사업 이름 없음)', () => {
  const j = JSON.parse(read('qa-docs.json'));
  for (const k of ['projectName', 'organization', 'docNumber', 'version', 'author', 'reviewer', 'revisions']) assert.ok(k in j, k);
  assert.equal(j.projectName, '<사업명>');
  assert.equal(j.organization, '<작성 기관>');
  assert.equal(j.author, '<작성자>');
  assert.equal(j.reviewer, '<확인자>');
  assert.match(j.docNumber.procedure, /^<문서 번호>/);
  assert.match(j.docNumber.result, /^<문서 번호>/);
  assert.ok(Array.isArray(j.revisions) && j.revisions.length === 1);
  for (const k of ['version', 'date', 'description', 'author', 'reviewer']) assert.ok(k in j.revisions[0], `revisions[0].${k}`);
});
