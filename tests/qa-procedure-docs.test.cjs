// 시험 문서 절차 반영: 가이드(guide/qa.md)·스킬·MR(PR) 템플릿·CLAUDE 템플릿·시작 안내에 시험 문서 단계가 빠지지 않았는지 본다(핵심 명령·항목).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');
const REPO = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(PLUGIN, p), 'utf8');
const readRepo = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

test('guide/qa.md: 파일 규칙·고정 머리글·셀 규칙·정해진 값, 초안·엑셀·형식 검사 명령, 단위시험, 판정 근거, 스크린샷, 이름 규칙, 엑셀 사람 확인', () => {
  const s = read('templates/project-docs/guide/qa.md');
  assert.match(s, /project-docs\/qa\/<YYYYMMDD>-<기능ID>\.md/);
  assert.match(s, /_template\.md/);
  assert.match(s, /머리글/);
  assert.match(s, /<br>/);
  assert.match(s, /\\\|/);
  for (const v of ['정상·오류·경계·권한', 'Pass·Fail·N/A', 'TC-<기능ID>-', 'DF-<기능ID>-']) assert.ok(s.includes(v), v);
  assert.match(s, /node tools\/tdd\/qa-draft\.cjs origin\/<기본 브랜치>/);
  assert.match(s, /--append/);
  assert.match(s, /node tools\/tdd\/qa-export\.cjs/);
  assert.match(s, /--check/);
  assert.match(s, /qa-docs\.json/);
  assert.match(s, /local\/qa-export\//);
  assert.match(s, /단위시험/);
  assert.match(s, /CI:</, '자동 테스트 증빙');
  assert.match(s, /assets\/<기능ID>\//);
  assert.match(s, /500KB/);
  assert.match(s, /조건 \+ 결과/);
  assert.match(s, /Excel/);
  assert.match(s, /재시험/);
  assert.match(s, /동적 이름/, '이름 추출 한계');
});

test('new-project·init-project: guide/qa.md 와 project-docs/qa 를 만든다, CLAUDE 템플릿 상세 문서 표에 시험 문서 줄', () => {
  const { generate } = require('../plugins/team-tdd/scripts/new-project/generate.cjs');
  const r = generate({
    projectName: 'order-portal', displayName: '주문', overview: '', defaultBranch: 'main', branchLevel: '2-3', idRule: '', db: 'none',
    docs: [{ name: '기능구성도', purpose: '', featureIds: true }], backend: { stack: 'none' }, frontends: [{ stack: 'react', name: 'web' }],
  });
  const f = r.files.find((x) => x.path === 'project-docs/guide/qa.md');
  assert.ok(f, 'guide/qa.md');
  assert.equal(f.content, read('templates/project-docs/guide/qa.md'));
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /`project-docs\/qa\/_template\.md`/);
  assert.match(init, /qa-docs\.json/);
  assert.match(init, /guide\/qa\.md/);
  assert.match(init, /qa-draft\.cjs/);
  const claude = read('templates/CLAUDE.md');
  const table = claude.slice(claude.indexOf('## 상세 문서'));
  assert.match(table, /시험 문서.*project-docs\/guide\/qa\.md/);
});

test('new-feature 점검: 시험 문서 초안을 만들고 결과 표·격리 검사·화면 대조를 채운다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = s.slice(s.indexOf('7. **점검**'), s.indexOf('8. '));
  assert.match(step, /node tools\/tdd\/qa-draft\.cjs origin\/<기본 브랜치>/);
  assert.match(step, /project-docs\/qa\//);
  assert.match(step, /결과 표/);
  assert.match(step, /화면 대조/);
});

test('compare-screens: 차이 표와 핵심 스크린샷을 시험 문서(화면 대조 절, assets)로 옮긴다', () => {
  const s = read('skills/compare-screens/SKILL.md');
  assert.match(s, /project-docs\/qa\/assets\/<기능ID>\//);
  assert.match(s, /"화면 대조"/);
  assert.match(s, /핵심/);
  assert.match(s, /500KB/);
});

test('write-mr-description: 시험 문서가 있는지·결과 판정 빈칸을 확인하고, 없으면 확인 필요, 커밋한 스크린샷은 저장소 링크', () => {
  const s = read('skills/write-mr-description/SKILL.md');
  assert.match(s, /project-docs\/qa\//);
  assert.match(s, /판정/);
  assert.match(s, /빈칸/);
  assert.match(s, /시험 문서 — 확인 필요/);
  assert.match(s, /project-docs\/qa\/assets\//);
});

test('review-mr: 시험 문서 점검 항목 — 문서 유무, 형식 검사(qa-export --check), 판정 빈칸, Fail 결함ID, 화면 대조', () => {
  const s = read('skills/review-mr/SKILL.md');
  const item = s.split('\n').find((l) => /^16\. /.test(l));
  assert.ok(item, '16번 항목');
  assert.match(item, /시험 문서/);
  assert.match(item, /node tools\/tdd\/qa-export\.cjs --check/);
  assert.match(item, /빈칸/);
  assert.match(item, /결함ID/);
  assert.match(item, /화면 대조/);
});

test('MR(PR) 템플릿: 테스트 절에 시험 문서 결과 표 체크 줄', () => {
  const s = read('templates/gitlab/merge_request_templates/Default.md');
  const t = s.slice(s.indexOf('## 테스트'), s.indexOf('## 화면 확인'));
  assert.match(t, /- \[ \] 시험 문서\(`project-docs\/qa\/<날짜>-<기능ID>\.md`\)의 결과 표를 채웠다/);
});

test('write-spec-tests: 테스트 이름 규칙(조건 + 결과, @DisplayName·DisplayName) — 시험 문서 초안이 이름에서 나온다', () => {
  const s = read('skills/write-spec-tests/SKILL.md');
  assert.match(s, /조건 \+ 결과/);
  assert.match(s, /@DisplayName/);
  assert.match(s, /DisplayName/);
  assert.match(s, /qa-draft/);
});

test('시작 안내: 첫 기능 표에 시험 문서 단계, 만들어지는 파일에 project-docs/qa, 자주 막히는 곳에 형식 오류', () => {
  const s = readRepo('docs/getting-started.md');
  const steps = s.slice(s.indexOf('## 4.'), s.indexOf('## 5.'));
  assert.match(steps, /시험 문서/);
  assert.match(steps, /qa-draft\.cjs/);
  const files = s.slice(s.indexOf('### 만들어지는 파일'), s.indexOf('## 4.'));
  assert.match(files, /project-docs\/qa\//);
  assert.match(files, /qa-export\.cjs/);
  const faq = s.slice(s.indexOf('## 7.'), s.indexOf('## 8.'));
  assert.match(faq, /qa-export\.cjs --check/);
  assert.match(faq, /머리글/);
});

test('머리말 status 는 자유 값(예: 작성중·완료·검토완료)이라고 guide/qa.md 와 템플릿에 밝힌다', () => {
  const g = read('templates/project-docs/guide/qa.md');
  assert.match(g.split('\n').find((l) => l.includes('`status`')) || '', /자유 값.*작성중·완료·검토완료/);
  assert.match(read('templates/project-docs/qa/_template.md'), /status.*자유 값.*작성중·완료·검토완료/);
});
