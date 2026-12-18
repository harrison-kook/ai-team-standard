// 시험 문서 초안(qa-draft.cjs): 기준 대비 새로 더한 테스트 이름으로 케이스·결과 표를 채운다
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');

const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');
const SCRIPT = path.join(PLUGIN, 'scripts/qa-draft.cjs');
const { draft } = require(SCRIPT);
const { parseQaDoc } = require('../plugins/team-tdd/scripts/lib/qa-doc.cjs');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function write(root, p, content) {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), content);
}

/** main: 기존 테스트 하나. feature/OR1-dev-261218: 테스트 추가·새 파일·도우미 */
function repo({ template = true, branch = 'feature/OR1-dev-261218' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-draft-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'dev@example.com');
  git(root, 'config', 'user.name', 'dev');
  git(root, 'config', 'core.autocrlf', 'false');
  write(
    root,
    'tdd.config.json',
    JSON.stringify({ profiles: [{ name: 'web', dir: '.', main: ['src/**'], test: ['src/**/*.test.ts', 'src/testing/**'], redInclude: ['**/*.test.ts'], testCommand: 'npm test' }] }),
  );
  if (template) write(root, 'project-docs/qa/_template.md', fs.readFileSync(path.join(PLUGIN, 'templates/project-docs/qa/_template.md'), 'utf8'));
  write(root, 'src/order.test.ts', "describe('주문', () => {\n  it('기존 테스트', () => {});\n});\n");
  write(root, 'src/order.ts', 'export const a = 1;\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'init');
  git(root, 'switch', '-q', '-c', branch);
  write(root, 'src/order.test.ts', "describe('주문', () => {\n  it('기존 테스트', () => {});\n  it('미로그인이면 401', () => {});\n  it.each([[0]])('수량 %s 는 거부', () => {});\n});\n");
  write(root, 'src/cancel.test.ts', "describe('취소', () => {\n  it('배송 전이면 취소된다', () => {});\n  it(`이름 ${x}`, () => {});\n});\n");
  write(root, 'src/testing/helpers.ts', "export function it2() { it('도우미 안', () => {}); }\n");
  write(root, 'src/order.ts', 'export const a = 2;\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'test: 주문');
  return root;
}

const CASE_COL = (content, col) => parseQaDoc(content, 'x.md').cases.map((c) => c[col]);

test('qa-draft: 브랜치에서 기능ID, 새로 더한 테스트만(기존 제외·redInclude 밖 제외) 파일 경로순·소스 순서로 케이스 행', () => {
  const root = repo();
  const r = draft({ root, base: 'main', date: '2026-12-18' });
  assert.equal(r.file, 'project-docs/qa/20261218-OR1.md');
  assert.equal(r.feature, 'OR1');
  assert.equal(r.skipped, 1, '기존 테스트 1개');
  assert.deepEqual(CASE_COL(r.content, '자동화 테스트'), [
    'src/cancel.test.ts::취소::배송 전이면 취소된다',
    'src/cancel.test.ts::취소::이름 ${x}',
    'src/order.test.ts::주문::미로그인이면 401',
    'src/order.test.ts::주문::수량 %s 는 거부',
  ]);
  assert.deepEqual(CASE_COL(r.content, '시험ID'), ['TC-OR1-001', 'TC-OR1-002', 'TC-OR1-003', 'TC-OR1-004']);
  assert.deepEqual(CASE_COL(r.content, '기능ID'), ['OR1', 'OR1', 'OR1', 'OR1']);
  assert.equal(r.added.length, 4);
});

test('qa-draft: 초안은 형식 검사를 통과하고, 구분은 이름으로 추정, 나머지는 확인 필요, 동적 이름·메모 표시, 머리말·기준 커밋 채움', () => {
  const root = repo();
  const r = draft({ root, base: 'main', date: '2026-12-18' });
  const d = parseQaDoc(r.content, 'x.md');
  assert.deepEqual(d.errors, []);
  assert.equal(d.meta.date, '2026-12-18');
  assert.deepEqual(d.meta.features, ['OR1']);
  assert.equal(d.meta.branch, 'feature/OR1-dev-261218');
  assert.equal(d.meta.status, '작성중');
  assert.equal(d.meta.title, 'OR1 시험');
  const byTest = (n) => d.cases.find((c) => c['자동화 테스트'].endsWith(n));
  assert.equal(byTest('미로그인이면 401')['구분'], '권한');
  assert.equal(byTest('미로그인이면 401')['시험 항목'], '미로그인이면 401');
  assert.equal(byTest('수량 %s 는 거부')['구분'], '오류');
  assert.match(byTest('수량 %s 는 거부')['시험 항목'], /동적 이름/);
  assert.match(byTest('수량 %s 는 거부')['시험 절차'], /매개변수/);
  for (const col of ['사전조건', '입력 데이터', '예상 결과']) assert.equal(byTest('배송 전이면 취소된다')[col], '확인 필요', col);
  assert.match(byTest('배송 전이면 취소된다')['시험 절차'], /확인 필요/);
  assert.match(byTest('배송 전이면 취소된다')['시험 절차'], /추정/);
  assert.deepEqual(d.results.map((x) => [x['시험ID'], x['판정']]), [['TC-OR1-001', ''], ['TC-OR1-002', ''], ['TC-OR1-003', ''], ['TC-OR1-004', '']]);
  const head = git(root, 'rev-parse', '--short', 'HEAD');
  assert.equal(d.env.find((e) => e['항목'] === '기준 커밋')['값'], head);
});

test('qa-draft: 기능ID 를 브랜치에서 못 뽑으면 --feature 를 달라는 오류, --feature 가 우선', () => {
  const root = repo({ branch: 'work/x' });
  assert.throws(() => draft({ root, base: 'main', date: '2026-12-18' }), /--feature/);
  assert.equal(draft({ root, base: 'main', date: '2026-12-18', feature: 'OR9' }).file, 'project-docs/qa/20261218-OR9.md');
});

test('qa-draft: 저장소에 템플릿이 없으면 플러그인 템플릿을 쓴다', () => {
  const root = repo({ template: false });
  const r = draft({ root, base: 'main', date: '2026-12-18' });
  assert.deepEqual(parseQaDoc(r.content, 'x.md').errors, []);
});

test('qa-draft --append: 그 기능의 최신 문서에 없는 테스트만, 번호는 이어서, 파일은 바꾸지 않는다', () => {
  const root = repo();
  const first = draft({ root, base: 'main', date: '2026-12-10' });
  // 앞의 두 행만 남긴 문서
  const lines = first.content.split('\n').filter((l) => !/TC-OR1-00[34]/.test(l));
  write(root, 'project-docs/qa/20261210-OR1.md', lines.join('\n'));
  const r = draft({ root, base: 'main', date: '2026-12-18', append: true });
  assert.equal(r.file, 'project-docs/qa/20261210-OR1.md');
  assert.equal(r.added.length, 2);
  assert.match(r.appendRows, /\| TC-OR1-003 \|.*미로그인이면 401/);
  assert.match(r.appendRows, /\| TC-OR1-004 \|.*수량 %s 는 거부/);
  assert.ok(!/배송 전이면/.test(r.appendRows));
  assert.match(r.appendRows, /## 시험 결과/);
  assert.equal(fs.readFileSync(path.join(root, 'project-docs/qa/20261210-OR1.md'), 'utf8'), lines.join('\n'));
});

test('qa-draft CLI: 파일을 만들고, 같은 파일이 있으면 덮어쓰지 않고 종료 1, --append 는 붙일 행만 출력', () => {
  const root = repo();
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, 'main', '--date', '2026-12-18', ...args], { cwd: root, encoding: 'utf8' });
  const a = run();
  assert.equal(a.status, 0, a.stderr);
  const file = path.join(root, 'project-docs/qa/20261218-OR1.md');
  assert.ok(fs.existsSync(file));
  assert.match(a.stdout, /20261218-OR1\.md/);
  assert.match(a.stdout, /4/);
  fs.appendFileSync(file, '\n<!-- 손으로 고침 -->\n');
  const before = fs.readFileSync(file, 'utf8');
  const b = run();
  assert.equal(b.status, 1);
  assert.match(b.stderr, /이미 있습니다/);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  const c = run('--append');
  assert.equal(c.status, 0, c.stderr);
  assert.match(c.stdout, /붙일 테스트가 없습니다|TC-OR1-/);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  const d = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  assert.equal(d.status, 2);
  assert.match(d.stderr, /사용법/);
});

/** Java 프로필 저장소: main 은 빈 테스트 클래스, 브랜치에서 한글 이름 테스트와 이름을 못 뽑는 테스트를 더한다 */
function javaRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-draft-java-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'dev@example.com');
  git(root, 'config', 'user.name', 'dev');
  git(root, 'config', 'core.autocrlf', 'false');
  write(root, 'tdd.config.json', JSON.stringify({ profiles: [{ name: 'api', dir: '.', main: ['src/main/**'], test: ['src/test/**'], testCommand: 'gradle test' }] }));
  write(root, 'src/test/java/OrderTest.java', 'class OrderTest {\n}\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'init');
  git(root, 'switch', '-q', '-c', 'feature/OR1-dev-261218');
  write(root, 'src/test/java/OrderTest.java', 'class OrderTest {\n  @Test\n  void 수량이_0_이면_거부() {}\n\n  @Test\n  void 1bad() {}\n}\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'test: 주문');
  return root;
}

test('qa-draft: 한글 메서드 이름 테스트를 케이스로 넣고, 이름을 못 뽑은 테스트는 파일:줄 WARN', () => {
  const root = javaRepo();
  const r = draft({ root, base: 'main', date: '2026-12-18' });
  assert.deepEqual(CASE_COL(r.content, '자동화 테스트'), ['src/test/java/OrderTest.java::OrderTest::수량이_0_이면_거부']);
  assert.deepEqual(r.warnings.map((w) => `${w.file}:${w.line}`), ['src/test/java/OrderTest.java:5']);
  const a = spawnSync(process.execPath, [SCRIPT, 'main', '--date', '2026-12-18'], { cwd: root, encoding: 'utf8' });
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stderr, /WARN: src\/test\/java\/OrderTest\.java:5: /);
});

test('qa-draft CLI: --feature 와 브랜치에서 추정한 기능ID 는 파일 이름에 쓸 수 있는 값만([0-9A-Za-z._-], .. 금지), 아니면 사용법 오류 종료 2와 이유', () => {
  const root = repo();
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, 'main', '--date', '2026-12-18', ...args], { cwd: root, encoding: 'utf8' });
  for (const bad of ['../x', 'a:b', 'a/b', 'a\\b', '..', 'OR 1']) {
    const r = run('--feature', bad);
    assert.equal(r.status, 2, `${bad}: ${r.stderr}`);
    assert.match(r.stderr, /기능ID/, bad);
  }
  assert.ok(!fs.existsSync(path.join(root, 'project-docs/qa/20261218-..md')));
  assert.equal(run('--feature', 'OR1.2_a-b').status, 0);
  // 하위 폴더가 될 브랜치 이름(feature/a/b-<계정>-<YYMMDD>)
  const sub = repo({ branch: 'feature/a/b-dev-261218' });
  const b = spawnSync(process.execPath, [SCRIPT, 'main', '--date', '2026-12-18'], { cwd: sub, encoding: 'utf8' });
  assert.equal(b.status, 2, b.stderr);
  assert.match(b.stderr, /a\/b/);
  assert.ok(!fs.existsSync(path.join(sub, 'project-docs/qa/20261218-a')));
});

test('qa-draft: 이름을 바꾼(R) 테스트 파일은 옛 경로와 비교해 더한 테스트만 새 케이스로 센다', () => {
  const root = repo();
  // 기준에 테스트가 많은 파일을 두고(브랜치에서 git 이 이름 바꾸기로 알아보게), 브랜치에서 옮기며 하나를 더한다
  const many = Array.from({ length: 8 }, (_, i) => `  it('기존 ${i + 1}', () => {});`);
  git(root, 'switch', '-q', 'main');
  write(root, 'src/pay.test.ts', ["describe('결제', () => {", ...many, '});', ''].join('\n'));
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'test: 결제');
  git(root, 'switch', '-q', 'feature/OR1-dev-261218');
  git(root, 'merge', '-q', '--no-edit', 'main');
  git(root, 'mv', 'src/pay.test.ts', 'src/payment.test.ts');
  write(root, 'src/payment.test.ts', ["describe('결제', () => {", ...many, "  it('한도 초과면 거부', () => {});", '});', ''].join('\n'));
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'test: 결제 파일 이름 바꾸고 한도');
  const r = draft({ root, base: 'main', date: '2026-12-18' });
  const cols = CASE_COL(r.content, '자동화 테스트').filter((c) => c.startsWith('src/payment'));
  assert.deepEqual(cols, ['src/payment.test.ts::결제::한도 초과면 거부']);
});
