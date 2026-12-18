// 테스트 격리 검사 스크립트 통합 테스트: 임시 git 저장소에서 커밋 흐름을 만들어 실행한다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '../plugins/team-tdd/scripts/check-test-isolation.cjs');

// 가짜 테스트 러너: tests/<x>.txt 에 "expect:<값>"을 쓰면 src/<x>.txt 내용이 <값>이어야 통과한다.
// 인자가 없으면 tests/ 전체를 본다(testCommand). 끝에 vitest 형식의 테스트 수 요약을 찍는다. 실행할 때마다 잡음(NOISE) 줄을 많이 찍는다(출력 요약 확인용).
const RUNNER = `
const fs = require('fs');
for (let i = 0; i < 50; i++) console.log('NOISE runner output line ' + i);
let ok = true;
let failed = 0;
let passed = 0;
const files = process.argv.length > 2 ? process.argv.slice(2) : (fs.existsSync('tests') ? fs.readdirSync('tests').map((f) => 'tests/' + f) : []);
for (const f of files) {
  const want = fs.readFileSync(f, 'utf8').trim().replace(/^expect:/, '');
  const src = f.replace(/^tests\\//, 'src/');
  const got = fs.existsSync(src) ? fs.readFileSync(src, 'utf8').trim() : null;
  if (got !== want) { console.log('FAIL ' + f); ok = false; failed++; } else passed++;
}
// vitest 형식의 테스트 단위 요약(격리 검사는 이 요약으로 테스트 실패와 실행 실패를 가른다)
console.log(failed ? '      Tests  ' + failed + ' failed | ' + passed + ' passed (' + (failed + passed) + ')' : '      Tests  ' + passed + ' passed (' + passed + ')');
process.exit(ok ? 0 : 1);
`;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function write(cwd, file, content) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), content);
}

function commit(cwd, message, files) {
  for (const [f, c] of Object.entries(files)) write(cwd, f, c);
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-q', '-m', message);
}

/** main 브랜치에 설정만 둔 저장소를 만들고 feature 브랜치로 옮긴다. */
function makeRepo(profileOverrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-iso-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 't');
  git(dir, 'config', 'user.email', 't@example.invalid');
  git(dir, 'config', 'core.autocrlf', 'false');
  const profile = {
    name: 'p',
    main: ['src/**'],
    test: ['tests/**'],
    red: 'node runner.cjs {each:{file}}',
    testCommand: 'node runner.cjs',
    ...profileOverrides,
  };
  commit(dir, 'chore: 초기 설정', {
    'tdd.config.json': JSON.stringify({ profiles: [profile] }, null, 2),
    'runner.cjs': RUNNER,
    'README.md': 'x',
  });
  git(dir, 'checkout', '-q', '-b', 'feature');
  return dir;
}

function run(dir, ...args) {
  const r = spawnSync(process.execPath, [SCRIPT, 'main', ...args], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

test('스텁 → 테스트(Red) → 구현 순서면 통과하고 Red 를 확인한다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Red 확인/);
  assert.match(r.out, /통과/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'feature', '원래 브랜치로 돌아와야 한다');
});

test('구현 커밋이 테스트 파일을 바꾸면 실패한다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello', 'tests/a.txt': 'expect:hello' + '\n' });
  const r = run(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: .*테스트 파일을 변경/);
});

test('범위가 붙은 커밋 제목(test(UB4):, chore(UB4):)도 인식한다', () => {
  const dir = makeRepo();
  commit(dir, 'chore(UB4): 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test(UB4): a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat(UB4): a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Red 확인/);
});

test('새 테스트가 구현 전에도 통과하면 실패한다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'hello' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/b.txt': 'x' });
  const r = run(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /구현 전에도 모두 통과/);
});

test('구현 커밋이 없는 MR 은 Red 확인을 생략한다', () => {
  const dir = makeRepo();
  commit(dir, 'test: 테스트 정리', { 'tests/a.txt': 'expect:nothing' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Red 확인을 생략/);
});

test('구현 이후의 테스트 변경 뒤에 구현 커밋이 없으면 경고만 한다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'test: a 테스트 보강', { 'tests/a.txt': 'expect:hello\n' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /WARN: 구현 이후 테스트 변경/);
  assert.match(r.out, /뒤에 구현 커밋이 없/);
});

const short = (dir, rev) => git(dir, 'rev-parse', '--short=8', rev);

test('구현 이후 test: 커밋이 기존 테스트를 고치거나 지우면 막지 않고 파일 목록과 함께 경고한다', () => {
  const dir = makeRepo();
  // 기준 시점(main)에 이미 있던 테스트
  git(dir, 'checkout', '-q', 'main');
  commit(dir, 'feat: 기존 기능', { 'tests/old.txt': 'expect:old', 'src/old.txt': 'old' });
  git(dir, 'checkout', '-q', 'feature');
  git(dir, 'merge', '-q', '--ff-only', 'main');
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  // 다음 순환: 이전 순환의 테스트(a)를 고치고, 기준 시점의 테스트(old)를 지우고, 새 테스트(b)를 더한다
  git(dir, 'rm', '-q', 'tests/old.txt');
  commit(dir, 'test: b 테스트, a 조건 변경', { 'tests/a.txt': 'expect:hello2', 'tests/b.txt': 'expect:world' });
  const t2 = short(dir, 'HEAD');
  commit(dir, 'feat: b 구현', { 'src/a.txt': 'hello2', 'src/b.txt': 'world' });
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  const warn = r.out.split(/\r?\n/).find((l) => /기존 테스트 변경/.test(l));
  assert.ok(warn, r.out);
  assert.match(warn, /^WARN:/);
  assert.match(warn, new RegExp(t2));
  assert.match(warn, /tests\/a\.txt/);
  assert.match(warn, /tests\/old\.txt/);
  assert.doesNotMatch(warn, /tests\/b\.txt/, '새로 더한 테스트는 기존 테스트 변경이 아니다');
  assert.match(r.out, new RegExp(`Red 확인 \\(${t2}`));
});

test('기존 테스트 변경 수위: 줄 추가만 한 수정은 INFO, 줄을 지운 수정과 삭제는 WARN, 파일별 +추가/-삭제 줄 수를 보여 준다', () => {
  const dir = makeRepo();
  git(dir, 'checkout', '-q', 'main');
  commit(dir, 'feat: 기존 기능', {
    'tests/grow.txt': 'expect:g\n',
    'tests/edit.txt': 'expect:e\nexpect:keep\n',
    'tests/gone.txt': 'expect:x\n',
    'src/grow.txt': 'g',
  });
  git(dir, 'checkout', '-q', 'feature');
  git(dir, 'merge', '-q', '--ff-only', 'main');
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  git(dir, 'rm', '-q', 'tests/gone.txt');
  commit(dir, 'test: b 테스트, 기존 테스트 손봄', {
    'tests/grow.txt': 'expect:g\nexpect:g2\nexpect:g3\n', // 추가만 (+2/-0)
    'tests/edit.txt': 'expect:e2\nexpect:keep\n', // 한 줄 바꿈 (+1/-1)
    'tests/b.txt': 'expect:world',
  });
  const t2 = short(dir, 'HEAD');
  commit(dir, 'feat: b 구현', { 'src/b.txt': 'world' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const out = r.out.split(/\r?\n/);
  const warn = out.find((l) => /^WARN:.*기존 테스트 변경/.test(l));
  const info = out.find((l) => /^INFO:.*기존 테스트/.test(l));
  assert.ok(warn, r.out);
  assert.ok(info, r.out);
  assert.match(warn, new RegExp(t2));
  assert.match(info, new RegExp(t2));
  assert.match(warn, /tests\/edit\.txt\(수정 \+1\/-1\)/, '줄을 지운 수정은 WARN');
  assert.match(warn, /tests\/gone\.txt\(삭제/, '삭제는 WARN');
  assert.doesNotMatch(warn, /grow\.txt/);
  assert.match(info, /tests\/grow\.txt\(수정 \+2\/-0\)/, '줄 추가만 한 수정은 INFO');
  assert.doesNotMatch(info, /edit\.txt|gone\.txt|b\.txt/);
  assert.doesNotMatch(warn, /b\.txt/);
});

test('기존 테스트에 줄 추가만 했으면 WARN 을 내지 않는다', () => {
  const dir = makeRepo();
  git(dir, 'checkout', '-q', 'main');
  commit(dir, 'feat: 기존 기능', { 'tests/grow.txt': 'expect:g\n', 'src/grow.txt': 'g' });
  git(dir, 'checkout', '-q', 'feature');
  git(dir, 'merge', '-q', '--ff-only', 'main');
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'test: b 테스트, 기존 테스트에 케이스 추가', { 'tests/grow.txt': 'expect:g\nexpect:g2\n', 'tests/b.txt': 'expect:world' });
  commit(dir, 'feat: b 구현', { 'src/b.txt': 'world' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /WARN:.*기존 테스트 변경/);
  assert.match(r.out, /INFO:.*tests\/grow\.txt\(수정 \+1\/-0\)/);
});

test('첫 순환의 test: 커밋은 기존 테스트 변경 경고를 내지 않는다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'test: a 테스트 수정', { 'tests/a.txt': 'expect:hello2' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello2' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /기존 테스트 변경/);
});

test('test→feat 순환을 여러 번 하면 test 커밋마다 Red 를 확인한다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub', 'src/b.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const t1 = short(dir, 'HEAD');
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'test: b 테스트', { 'tests/b.txt': 'expect:world' });
  const t2 = short(dir, 'HEAD');
  commit(dir, 'feat: b 구현', { 'src/b.txt': 'world' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.equal((r.out.match(/Red 확인 \(/g) || []).length, 2, r.out);
  assert.match(r.out, new RegExp(`Red 확인 \\(${t1}`));
  assert.match(r.out, new RegExp(`Red 확인 \\(${t2}`));
  assert.doesNotMatch(r.out, /WARN/);
});

test('보강 test 커밋의 새 테스트가 그 직전 커밋에서 이미 통과하면 실패한다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello', 'src/b.txt': 'world' });
  commit(dir, 'test: b 테스트', { 'tests/b.txt': 'expect:world' });
  const t2 = short(dir, 'HEAD');
  commit(dir, 'feat: b 구현', { 'src/c.txt': 'x' });
  const r = run(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /구현 전에도 모두 통과/);
  assert.match(r.out, new RegExp(t2));
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'feature', '원래 브랜치로 돌아와야 한다');
});

test('--green 을 주면 HEAD 에서 testCommand 가 통과하는지도 본다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const ok = run(dir, '--green');
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /Green 확인/);
  assert.doesNotMatch(run(dir).out, /Green/, '옵션이 없으면 보지 않는다');

  commit(dir, 'fix: a 망가뜨림', { 'src/a.txt': 'broken' });
  assert.equal(run(dir).code, 0, 'Green 을 보지 않으면 통과');
  const bad = run(dir, '--green');
  assert.equal(bad.code, 1, bad.out);
  assert.match(bad.out, /FAIL: \[p\] HEAD/);
  assert.match(bad.out, /FAIL tests\/a\.txt/, '실패한 테스트의 핵심 출력을 보여 준다');
});

test('출력은 기본으로 요약하고 --verbose 면 명령 출력을 모두 보여 준다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const quiet = run(dir, '--green');
  assert.equal(quiet.code, 0, quiet.out);
  assert.doesNotMatch(quiet.out, /NOISE/);
  assert.ok(quiet.out.length < 2000, `요약 출력이 너무 길다(${quiet.out.length}자)`);
  const loud = run(dir, '--green', '--verbose');
  assert.equal(loud.code, 0, loud.out);
  assert.match(loud.out, /NOISE runner output line 49/);
});

test('compile 명령이 실패하면 "컴파일되지 않습니다"로 실패하고 명령 출력의 끝부분을 보여 준다', () => {
  const dir = makeRepo({ compile: 'node -e "console.log(\'COMPILE-ERR-DETAIL\'); process.exit(3)"' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /컴파일되지 않습니다/);
  assert.match(r.out, /COMPILE-ERR-DETAIL/);
});

test('커밋하지 않은 변경이 있으면 시작하지 않는다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  write(dir, 'README.md', 'changed');
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /커밋하지 않은 변경/);
});

test('tdd.config.json 이 없으면 알려 주고 실패한다', () => {
  const dir = makeRepo();
  git(dir, 'rm', '-q', 'tdd.config.json');
  git(dir, 'commit', '-q', '-m', 'chore: 설정 삭제');
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /tdd\.config\.json/);
});

test('--profile 을 주면 그 프로필만 Red 확인한다(CI 에서 언어별 이미지로 나눠 돌릴 때)', () => {
  const dir = makeRepo();
  // 두 번째 프로필: Red 명령이 항상 통과 → 확인하면 FAIL 이 나야 한다
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'tdd.config.json'), 'utf8'));
  cfg.profiles.push({ name: 'q', main: ['lib/**'], test: ['spec/**'], red: 'node -e "process.exit(0)"' });
  commit(dir, 'chore: 프로필 추가', { 'tdd.config.json': JSON.stringify(cfg) });
  commit(dir, 'test: 두 프로필 테스트', { 'tests/a.txt': 'expect:hello', 'spec/b.txt': 'x' });
  commit(dir, 'feat: 구현', { 'src/a.txt': 'hello', 'lib/b.txt': 'x' });

  const all = run(dir);
  assert.equal(all.code, 1, all.out);
  assert.match(all.out, /\[q\] 새 테스트가 구현 전에도 모두 통과/);

  const onlyP = run(dir, '--profile', 'p');
  assert.equal(onlyP.code, 0, onlyP.out);
  assert.match(onlyP.out, /\[p\] Red 확인/);
  assert.doesNotMatch(onlyP.out, /\[q\]/);

  const unknown = run(dir, '--profile', 'zzz');
  assert.equal(unknown.code, 2, unknown.out);
  assert.match(unknown.out, /zzz/);
});

test('기준 브랜치를 주지 않으면 사용법을 알려 준다', () => {
  const dir = makeRepo();
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /사용법/);
});

// ---------- v0.7.0 13. 실행 실패는 Red 가 아니다, 테스트 단위 수 표시 ----------

/** Red 명령을 가짜 러너 출력(픽스처)으로 바꾼 저장소: fake-red.cjs 가 OUTPUT 을 찍고 EXIT 로 끝난다 */
function repoWithRedOutput(output, exit = 1) {
  const dir = makeRepo({ red: 'node fake-red.cjs {each:{file}}' });
  commit(dir, 'chore: 가짜 Red 러너', { 'fake-red.cjs': `process.stdout.write(${JSON.stringify(output)}); process.exit(${exit});\n` });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  return dir;
}

test('Red 명령이 테스트를 실행하지 못하면(모듈 없음) Red 로 세지 않고 오류(종료 코드 2)', () => {
  const dir = repoWithRedOutput(
    "failed to load config from vite.config.js\nError [ERR_MODULE_NOT_FOUND]: Cannot find package 'vitest' imported from /w/web/vite.config.js\n",
  );
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.doesNotMatch(r.out, /OK: \[p\] Red 확인/);
  assert.match(r.out, /테스트를 실행하지 못했/);
  assert.match(r.out, /ERR_MODULE_NOT_FOUND/, '출력 끝부분을 보여 준다');
  assert.doesNotMatch(r.out, /테스트 격리 검사 통과/);
});

test('러너 요약을 찾았어도 실패한 테스트가 0개면(로드 실패 등) Red 가 아니라 오류', () => {
  const dir = repoWithRedOutput(' Test Files  1 failed (1)\n      Tests  no tests\n');
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /테스트를 실행하지 못했/);
});

test('일부만 실패해도 Red 로 보고 테스트 단위 실패·통과 수를 보여 준다', () => {
  const dir = repoWithRedOutput(' Test Files  1 failed (1)\n      Tests  4 failed | 34 passed (38)\n');
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인 \([0-9a-f]{8}, .*실패 4 \/ 통과 34/);
  assert.match(r.out, /구현 전에도 통과한 테스트 34개/, '파일 단위 판정 한계를 알린다');
});

test('--verbose 여도 러너 요약으로 판정한다(모듈 없음은 오류)', () => {
  const dir = repoWithRedOutput("Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'vitest'\n");
  const r = run(dir, '--verbose');
  assert.equal(r.code, 2, r.out);
});

// ---------- v0.7.0 P1-7. style: 커밋 ----------

test('style: 커밋은 구현 커밋으로 본다 — feat 뒤 구현 파일만 바꾸면 통과, 테스트 파일을 바꾸면 FAIL', () => {
  const ok = makeRepo();
  commit(ok, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(ok, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(ok, 'style: 여백 조정', { 'src/a.css': 'p{margin:0}' });
  const r = run(ok);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /WARN/);
  const bad = makeRepo();
  commit(bad, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(bad, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(bad, 'style: 테스트 정렬', { 'tests/a.txt': 'expect:hello\n' });
  const b = run(bad);
  assert.equal(b.code, 1, b.out);
  assert.match(b.out, /FAIL: .*style: 테스트 정렬.*테스트 파일을 변경/);
});

// ---------- QA 반영: 러너 로드·환경 오류는 오류, 예외로만 Red 는 INFO ----------

test('node --test 실패가 모듈 없음뿐이면 Red 로 세지 않고 오류(종료 코드 2)', () => {
  const dir = repoWithRedOutput("Error: Cannot find module '../src/a.cjs'\n  code: 'MODULE_NOT_FOUND',\n✖ tests/a.test.cjs\nℹ tests 1\nℹ pass 0\nℹ fail 1\n");
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /테스트를 실행하지 못했/);
  assert.match(r.out, /Cannot find module/, '원인을 보여 준다');
  assert.doesNotMatch(r.out, /OK: \[p\] Red 확인/);
});

test('surefire ApplicationContext 로드 실패(Errors 만)는 Red 가 아니라 오류(종료 코드 2)', () => {
  const dir = repoWithRedOutput('java.lang.IllegalStateException: Failed to load ApplicationContext\n[ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0\n');
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /테스트를 실행하지 못했/);
  assert.match(r.out, /Failed to load ApplicationContext/);
});

test('surefire DB 연결 실패(PostgreSQL "Connection to … refused", CannotGetJdbcConnectionException, Errors 만)는 Red 가 아니라 오류(종료 코드 2)', () => {
  for (const line of [
    'org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.',
    'org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection',
  ]) {
    const dir = repoWithRedOutput(`${line}\n[ERROR] Tests run: 2, Failures: 0, Errors: 2, Skipped: 0\n`);
    const r = run(dir);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /테스트를 실행하지 못했/);
    assert.ok(r.out.includes(line.split(':')[0]), r.out);
  }
});

test('surefire 스텁 예외(Errors 만)는 Red 로 인정하고 "실패 단정 없이 예외로만 Red" INFO', () => {
  const dir = repoWithRedOutput('java.lang.UnsupportedOperationException: 구현 전\n[ERROR] Tests run: 3, Failures: 0, Errors: 3, Skipped: 0\n');
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인 .*실패 3 \/ 통과 0/);
  assert.match(r.out, /INFO: \[p\] .*실패 단정 없이 예외로만 Red/);
});

// ---------- v0.8.0 P1-1. 외부 의존 테스트 건너뜀(skipped) ----------

test('새 테스트가 모두 건너뛰어졌으면(종료 0, 실패·통과 0) FAIL 이 아니라 WARN 으로 건너뛴 테스트 이름을 보여 준다', () => {
  const dir = repoWithRedOutput(
    '[WARNING] Tests run: 2, Failures: 0, Errors: 0, Skipped: 2, Time elapsed: 0.01 s - in order.OrderRepositoryTest\n[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 2\n[INFO] BUILD SUCCESS\n',
    0,
  );
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /FAIL/);
  assert.doesNotMatch(r.out, /OK: \[p\] Red 확인/, '건너뜀은 Red 가 아니다');
  const warn = r.out.split(/\r?\n/).find((l) => /^WARN: \[p\].*건너뛰/.test(l));
  assert.ok(warn, r.out);
  assert.match(warn, /건너뜀 2/);
  assert.match(warn, /order\.OrderRepositoryTest/, '건너뛴 테스트 이름');
  assert.match(warn, /Red 를 확인하지 못했/);
});

test('건너뛴 테스트 이름을 못 찾으면 WARN 에 대상 파일을 보여 준다', () => {
  const dir = repoWithRedOutput('      Tests  1 skipped (1)\n', 0);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const warn = r.out.split(/\r?\n/).find((l) => /^WARN: \[p\].*건너뛰/.test(l));
  assert.ok(warn, r.out);
  assert.match(warn, /tests\/a\.txt/);
});

test('건너뜀과 통과가 섞이고 실패가 없으면(종료 0) 지금처럼 "구현 전에도 모두 통과" FAIL', () => {
  const dir = repoWithRedOutput('      Tests  1 skipped | 2 passed (3)\n', 0);
  const r = run(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /구현 전에도 모두 통과/);
});

test('실패와 건너뜀이 섞이면 Red 로 보고 건너뜀 수를 줄에 보이고 INFO 로 알린다', () => {
  const dir = repoWithRedOutput('      Tests  2 failed | 1 skipped (3)\n');
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인 \([0-9a-f]{8}, .*실패 2 \/ 통과 0 \/ 건너뜀 1/);
  assert.match(r.out, /INFO: \[p\] .*건너뛴 테스트 1개/);
});

test('건너뜀이 없으면 Red 줄에 건너뜀을 보이지 않는다', () => {
  const dir = repoWithRedOutput('      Tests  2 failed (2)\n');
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /건너뜀/);
});

// ---------- v0.8.0 보충: 프로필별 격리 검사 명령 덮어쓰기(isolation) ----------

test('프로필의 isolation.red·isolation.testCommand 가 있으면 Red 확인과 --green 에 그 명령을 쓴다(없으면 red·testCommand)', () => {
  // 평소 명령은 외부 의존(DB)이 없어 실패하는 상황: red 는 실행 오류, testCommand 는 실패
  const dir = makeRepo({
    red: 'node -e "console.log(\'Connection refused\'); process.exit(1)"',
    testCommand: 'node -e "console.log(\'DB-LESS-FAIL\'); process.exit(1)"',
    isolation: { red: 'node runner.cjs {each:{file}}', testCommand: 'node runner.cjs' },
  });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인/);
  assert.match(r.out, /OK: \[p\] Green 확인/);
  assert.doesNotMatch(r.out, /DB-LESS-FAIL/);
});

test('isolation 에 testCommand 만 있으면 Red 는 red 를 그대로 쓴다', () => {
  const dir = makeRepo({ testCommand: 'node -e "process.exit(1)"', isolation: { testCommand: 'node runner.cjs' } });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인/);
  assert.match(r.out, /OK: \[p\] Green 확인/);
});

// ---------- v0.8.0 P1-2. 사람 리뷰 게이트용 Red 확인(--red-only) ----------

test('--red-only: HEAD 가 test: 커밋이면 구현 커밋 없이도 그 순환의 새 테스트 Red 를 확인한다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const t1 = short(dir, 'HEAD');
  assert.match(run(dir).out, /Red 확인을 생략/, '옵션이 없으면 지금처럼 생략');
  const r = run(dir, '--red-only');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`OK: \\[p\\] Red 확인 \\(${t1}`));
  assert.doesNotMatch(r.out, /생략/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'feature', '원래 브랜치로 돌아와야 한다');
});

test('--red-only: 새 테스트가 이미 통과하면 FAIL(종료 코드 1)', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'hello' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const r = run(dir, '--red-only');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /구현 전에도 모두 통과/);
});

test('--red-only: 구현 뒤 다음 순환이면 마지막 구현 이후 test: 커밋들의 테스트만 확인한다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const t1 = short(dir, 'HEAD');
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'chore: b 스텁', { 'src/b.txt': 'stub' });
  commit(dir, 'test: b 테스트', { 'tests/b.txt': 'expect:world' });
  commit(dir, 'test: b 테스트 보강', { 'tests/c.txt': 'expect:more' });
  const t3 = short(dir, 'HEAD');
  const r = run(dir, '--red-only');
  assert.equal(r.code, 0, r.out);
  assert.equal((r.out.match(/Red 확인 \(/g) || []).length, 1, r.out);
  assert.match(r.out, new RegExp(`Red 확인 \\(${t3}, 대상 2개`));
  assert.doesNotMatch(r.out, new RegExp(t1));
  assert.doesNotMatch(r.out, /WARN: 구현 이후 테스트 변경.*뒤에 구현 커밋이 없/, '--red-only 는 지금 Red 를 확인하므로 생략 경고를 내지 않는다');
});

test('--red-only: HEAD 가 test: 커밋이 아니면 오류(종료 코드 2)', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir, '--red-only');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /HEAD 가 test: 커밋이 아닙니다/);
});

test('--red-only 는 커밋 규칙도 검사하고, --green 과 함께 쓸 수 없다', () => {
  const dir = makeRepo();
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello', 'tests/x.txt': 'expect:x' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const bad = run(dir, '--red-only');
  assert.equal(bad.code, 1, bad.out);
  assert.match(bad.out, /FAIL: .*테스트 파일을 변경/);
  const both = run(dir, '--red-only', '--green');
  assert.equal(both.code, 2, both.out);
  assert.match(both.out, /사용법/);
});

// ---------- v0.8.0 P1-6. 기반 작업(기능 아닌 작업)의 구현 커밋 접두어 ----------

test('기반 작업의 구현 커밋 feat(db):·refactor: 는 구현 커밋으로 보고 Red 를 확인한다', () => {
  for (const prefix of ['feat(db):', 'refactor:', 'fix(db):']) {
    const dir = makeRepo();
    commit(dir, 'chore(db): 스텁', { 'src/a.txt': 'stub' });
    commit(dir, 'test(db): a 테스트', { 'tests/a.txt': 'expect:hello' });
    commit(dir, `${prefix} a 구현`, { 'src/a.txt': 'hello' });
    const r = run(dir);
    assert.equal(r.code, 0, `${prefix}\n${r.out}`);
    assert.match(r.out, /OK: \[p\] Red 확인/, prefix);
  }
});

test('test: 뒤의 chore: 커밋이 구현 파일을 바꾸고 뒤에 구현 커밋이 없으면 Red 확인 생략을 WARN 으로 알린다(구현 접두어 안내)', () => {
  const dir = makeRepo();
  commit(dir, 'test(db): a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'chore(db): a 구현', { 'src/a.txt': 'hello' });
  const c = short(dir, 'HEAD');
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const warn = r.out.split(/\r?\n/).find((l) => /^WARN:.*chore/.test(l));
  assert.ok(warn, r.out);
  assert.match(warn, new RegExp(c));
  assert.match(warn, /구현 파일/);
  assert.match(warn, /feat\(<영역>\):/);
});

test('test: 사이의 chore: 스텁 수정(뒤에 test: 가 더 있음)은 경고하지 않는다', () => {
  const dir = makeRepo();
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'chore: 스텁 보완', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트 보강', { 'tests/b.txt': 'expect:x' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /WARN/);
});

test('tdd.config.json 의 CI 변수에 비밀값으로 보이는 값이 직접 적혀 있으면 격리 검사도 WARN 을 낸다', () => {
  const dir = makeRepo({ ci: { variables: { DB_PASSWORD: 'pw' } } });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /WARN: .*DB_PASSWORD.*GitLab CI 변수/);
});

// ---------- v0.8.0 QA: 건너뛴 테스트 이름을 일부만 찾았을 때 ----------

test('건너뛴 테스트 이름 수가 건너뜀 수보다 적으면 WARN 에 "(이름 일부만)" 을 보인다', () => {
  const dir = repoWithRedOutput('﹣ add second (0.1ms) # no db\nℹ pass 0\nℹ fail 0\nℹ skipped 2\n', 0);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const warn = r.out.split(/\r?\n/).find((l) => /^WARN: \[p\].*건너뛰/.test(l));
  assert.ok(warn, r.out);
  assert.match(warn, /add second/);
  assert.match(warn, /\(이름 일부만\)/);
});

test('건너뛴 테스트 이름을 모두 찾았으면 "(이름 일부만)" 을 보이지 않고, 실패와 섞인 INFO 에서도 일부면 보인다', () => {
  const all = run(repoWithRedOutput('﹣ a1 (0.1ms) # no db\n﹣ a2 (0.1ms) # SKIP\nℹ pass 0\nℹ fail 0\nℹ skipped 2\n', 0));
  assert.match(all.out, /WARN: \[p\].*a1.*a2/);
  assert.doesNotMatch(all.out, /이름 일부만/);
  const mixed = run(repoWithRedOutput('✖ b1 (0.1ms)\n﹣ a1 (0.1ms) # no db\nℹ pass 0\nℹ fail 1\nℹ skipped 2\n'));
  assert.match(mixed.out, /OK: \[p\] Red 확인/, mixed.out);
  assert.match(mixed.out, /INFO: \[p\] .*건너뛴 테스트 2개.*a1.*\(이름 일부만\)/);
});

// ---------- v0.9.0 A-6·A-7: 지운 테스트 파일의 fatal 메시지, checkout 훅(LFS) ----------

test('한 순환에서 더했다가 지운 테스트 파일이 있어도 fatal: path ... does not exist 가 찍히지 않는다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub', 'src/b.txt': 'stub' });
  commit(dir, 'test: a·b 테스트', { 'tests/a.txt': 'expect:hello', 'tests/b.txt': 'expect:bye' });
  fs.rmSync(path.join(dir, 'tests/b.txt'));
  commit(dir, 'test: b 테스트는 빼기', {});
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인/);
  assert.doesNotMatch(r.out, /fatal:/);
});

test('checkout 훅(예: git-lfs 없는 환경의 LFS post-checkout 훅)이 실패해도 격리 검사의 checkout 은 훅을 돌리지 않는다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const hook = path.join(dir, '.git', 'hooks', 'post-checkout');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, "#!/bin/sh\necho \"This repository is configured for Git LFS but 'git-lfs' was not found on your path.\" >&2\nexit 1\n");
  fs.chmodSync(hook, 0o755);
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인/);
  assert.match(r.out, /OK: \[p\] Green 확인/);
  assert.doesNotMatch(r.out, /configured for Git LFS/);
  assert.equal(git(dir, 'branch', '--show-current'), 'feature', '원래 브랜치로 돌아온다');
});

// ---------- v0.9.0 A-1·A-2·A-5: 격리 검사 환경변수, clean, 시작 점검 ----------

/** 스텁 → 테스트 → 구현 한 순환 */
function oneCycle(dir) {
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
}

test('isolation.env 는 Red 단계 명령에만 환경변수로 넘기고(--green 에는 넣지 않는다) 출력에는 이름만 보인다', () => {
  const dir = makeRepo({
    red: `node -e "process.exit(process.env.ISO_FLAG === 'on-xyz' ? 0 : 5)" && node runner.cjs {each:{file}}`,
    testCommand: `node -e "process.exit(process.env.ISO_FLAG ? 7 : 0)" && node runner.cjs`,
    isolation: { env: { ISO_FLAG: 'on-xyz' } },
  });
  oneCycle(dir);
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인/);
  assert.match(r.out, /OK: \[p\] Green 확인/);
  assert.match(r.out, /ISO_FLAG/, '적용한 환경변수 이름');
  assert.doesNotMatch(r.out, /on-xyz/, '값은 보이지 않는다');
});

const CLEAN_LOG = `node -e "require('fs').appendFileSync('clean.log', 'x\\n')"`;
const cleanCount = (dir) => (fs.existsSync(path.join(dir, 'clean.log')) ? fs.readFileSync(path.join(dir, 'clean.log'), 'utf8').trim().split('\n').length : 0);

test('clean 은 Red checkout 마다 compile 앞에, --green 에서는 testCommand 앞에 돈다', () => {
  const dir = makeRepo({ clean: CLEAN_LOG, compile: `node -e "process.exit(require('fs').existsSync('clean.log') ? 0 : 9)"` });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.equal(cleanCount(dir), 1, 'Red 순환 1개');
  const g = run(dir, '--green');
  assert.equal(g.code, 0, g.out);
  assert.equal(cleanCount(dir), 3, 'Red 1 + Green 1 더');
});

test('isolation.clean 이 있으면 프로필 clean 대신 쓴다', () => {
  const dir = makeRepo({ clean: 'node -e "process.exit(1)"', isolation: { clean: CLEAN_LOG } });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.equal(cleanCount(dir), 1);
});

const RED_MARK = `node -e "require('fs').writeFileSync('red-ran', '')" && node runner.cjs {each:{file}}`;

test('clean 실행기를 찾을 수 없으면 이유를 보이고 Red 를 돌리지 않고 종료 2', () => {
  const dir = makeRepo({ clean: 'no-such-cleaner-xyz -q clean', red: RED_MARK });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /clean 실행기 no-such-cleaner-xyz.*찾을 수 없습니다/);
  assert.ok(!fs.existsSync(path.join(dir, 'red-ran')), 'Red 명령을 돌리지 않는다');
});

test('clean 이 실패하면 ERROR(환경 오류) 종료 2', () => {
  const dir = makeRepo({ clean: 'node -e "process.exit(1)"', red: RED_MARK });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /ERROR: \[p\] clean 실패/);
  assert.ok(!fs.existsSync(path.join(dir, 'red-ran')));
});

test('시작 점검: isolation.requirePaths 의 경로가 없으면 checkout·Red 전에 종료 2, 있으면 통과', () => {
  const dir = makeRepo({ red: RED_MARK, isolation: { requirePaths: ['node_modules'] } });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /ERROR: \[p\] 시작 점검.*node_modules/);
  assert.ok(!fs.existsSync(path.join(dir, 'red-ran')), 'Red 명령을 돌리지 않는다');
  fs.mkdirSync(path.join(dir, 'node_modules'));
  const ok = run(dir);
  assert.equal(ok.code, 0, ok.out);
});

test('시작 점검: isolation.preflight 명령이 실패하면 Red 전에 종료 2, 성공하면 통과', () => {
  const dir = makeRepo({ red: RED_MARK, isolation: { preflight: ['node -e "process.exit(0)"', 'node -e "process.exit(3)"'] } });
  oneCycle(dir);
  const r = run(dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /ERROR: \[p\] 시작 점검 실패/);
  assert.ok(!fs.existsSync(path.join(dir, 'red-ran')));
  const dir2 = makeRepo({ isolation: { preflight: ['node -e "process.exit(0)"'] } });
  oneCycle(dir2);
  assert.equal(run(dir2).code, 0);
});

// ---------- v0.9.0 A-3·E-2: --green 은 바뀐 프로필만, --green-all, 확인한 HEAD 출력 ----------

/** 프로필 여러 개로 main 에 설정을 두고 feature 브랜치로 옮긴다 */
function makeRepoProfiles(profiles) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-iso-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 't');
  git(dir, 'config', 'user.email', 't@example.invalid');
  git(dir, 'config', 'core.autocrlf', 'false');
  commit(dir, 'chore: 초기 설정', {
    'tdd.config.json': JSON.stringify({ profiles }, null, 2),
    'runner.cjs': RUNNER,
    'README.md': 'x',
    'web/README.md': 'web',
  });
  git(dir, 'checkout', '-q', '-b', 'feature');
  return dir;
}
const PA = { name: 'a', main: ['src/**'], test: ['tests/**'], red: 'node runner.cjs {each:{file}}', testCommand: 'node runner.cjs' };
const PB = { name: 'b', dir: 'web', main: ['web/src/**'], test: ['web/tests/**'], red: 'node -e "process.exit(1)"', testCommand: 'node -e "process.exit(1)"' };

test('--green 은 바뀐 파일이 있는 프로필만 Green 을 돌리고 건너뛴 프로필은 INFO 로 알린다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  oneCycle(dir);
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[a\] Green 확인/);
  assert.match(r.out, /INFO: \[b\] .*Green 확인을 건너뜁니다/);
  assert.doesNotMatch(r.out, /FAIL: \[b\]/);
});

test('--green-all 은 모든 프로필의 Green 을 돈다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  oneCycle(dir);
  const r = run(dir, '--green-all');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /OK: \[a\] Green 확인/);
  assert.match(r.out, /FAIL: \[b\] HEAD 에서 테스트가 실패합니다/);
});

test('--green-all 과 --red-only 를 함께 쓰면 사용법 오류', () => {
  const dir = makeRepoProfiles([PA, PB]);
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  const r = run(dir, '--green-all', '--red-only');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /사용법/);
});

test('--green: 루트가 아닌 프로필은 폴더 아래 파일(glob 밖 빌드 파일 등)이 바뀌어도 바뀐 것으로 본다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  commit(dir, 'chore: web 빌드 설정', { 'web/package.json': '{}' });
  const r = run(dir, '--green');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: \[b\]/);
  assert.match(r.out, /INFO: \[a\] .*Green 확인을 건너뜁니다/);
});

test('--green: tdd.config.json 이 바뀌면 모든 프로필의 Green 을 돈다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  commit(dir, 'chore: 설정 변경', { 'tdd.config.json': JSON.stringify({ profiles: [PA, PB] }) });
  const r = run(dir, '--green');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: \[b\]/);
});

test('--green --profile 은 바뀜과 상관없이 그 프로필을 돈다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  oneCycle(dir);
  const r = run(dir, '--green', '--profile', 'b');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: \[b\]/);
});

test('통과 줄에 확인한 HEAD 와 기준의 짧은 해시를 적는다', () => {
  const dir = makeRepo();
  oneCycle(dir);
  const head = git(dir, 'rev-parse', 'HEAD').slice(0, 8);
  const base = git(dir, 'rev-parse', 'main').slice(0, 8);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`OK: 테스트 격리 검사 통과 \\(HEAD ${head}, 기준 main ${base}\\)`));
  commit(dir, 'test: b 테스트', { 'tests/b.txt': 'expect:bye' });
  const ro = run(dir, '--red-only');
  assert.match(ro.out, new RegExp(`HEAD ${git(dir, 'rev-parse', 'HEAD').slice(0, 8)}`));
});

// ---------- v0.9.0 A-4: 주석·공백만 바뀐 기존 테스트, 회귀 가드 test(guard) ----------

function cycleWithNote(dir) {
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello\n# 메모 하나\n' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
}

test('구현 이후 test: 가 기존 테스트의 주석·공백만 고치면 WARN 이 아니라 INFO', () => {
  const dir = makeRepo();
  cycleWithNote(dir);
  commit(dir, 'test: 주석 고침', { 'tests/a.txt': 'expect:hello\n#   메모 둘\n\n' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /WARN: 기존 테스트 변경/);
  assert.match(r.out, /INFO: 기존 테스트 주석·공백만 변경 .*tests\/a\.txt/);
});

test('주석이 아닌 줄을 고치면 여전히 WARN', () => {
  const dir = makeRepo();
  cycleWithNote(dir);
  commit(dir, 'test: 기대값 고침', { 'tests/a.txt': 'expect:bye\n# 메모 하나\n' });
  const r = run(dir);
  assert.match(r.out, /WARN: 기존 테스트 변경 .*tests\/a\.txt/);
  assert.doesNotMatch(r.out, /주석·공백만/);
});

test('isolation.commentPrefixes 로 주석 접두어를 바꾼다', () => {
  const dir = makeRepo({ isolation: { commentPrefixes: [';'] } });
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello\n; 메모\n' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'test: 주석 고침', { 'tests/a.txt': 'expect:hello\n; 메모 둘\n' });
  const r = run(dir);
  assert.match(r.out, /INFO: 기존 테스트 주석·공백만 변경/);
  assert.doesNotMatch(r.out, /WARN: 기존 테스트 변경/);
});

test('회귀 가드 test(guard): 는 Red 대상이 아니다 — 뒤에 구현이 없으면 WARN 없이 INFO', () => {
  const dir = makeRepo();
  oneCycle(dir);
  commit(dir, 'test(guard): a 회귀 가드', { 'tests/g.txt': 'expect:hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /INFO: 회귀 가드 test .*tests\/g\.txt/);
  assert.doesNotMatch(r.out, /WARN/);
});

test('회귀 가드 test(OR1,guard): 뒤에 구현 커밋이 오면 FAIL 이 아니라 Red 확인할 test 가 없다는 WARN', () => {
  const dir = makeRepo();
  oneCycle(dir);
  commit(dir, 'test(OR1,guard): a 회귀 가드', { 'tests/g.txt': 'expect:hello' });
  commit(dir, 'feat: b 구현', { 'src/b.txt': 'b' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /FAIL/);
  assert.match(r.out, /INFO: 회귀 가드 test/);
  assert.match(r.out, /WARN: 회귀 가드 test 뒤 구현 커밋 .*Red 를 확인할 test 가 없습니다/);
});

test('구현 전 순환의 가드 test 는 Red 대상에서 빠진다', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub', 'src/k.txt': 'keep' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello' });
  commit(dir, 'test(guard): k 가드', { 'tests/k.txt': 'expect:keep' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[p\] Red 확인 \([0-9a-f]{8}, 대상 1개, 실패 1 \/ 통과 0\)/);
});

test('가드 표시여도 기존 테스트의 줄을 지우거나 고치면 WARN 은 그대로', () => {
  const dir = makeRepo();
  cycleWithNote(dir);
  commit(dir, 'test(guard): 가드인 척', { 'tests/a.txt': 'expect:anything\n' });
  const r = run(dir);
  assert.match(r.out, /WARN: 기존 테스트 변경 .*tests\/a\.txt/);
});

// ---------- v0.9.0 QA: 파일 이동(M1), 기준 없음(M2), 루트 빌드 파일(S6), 주석 판정(S8), --green·--green-all(N5) ----------

test('--green: 프로필 밖으로 옮긴 파일(rename)도 옛 경로의 프로필을 바뀐 것으로 본다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  git(dir, 'mv', 'web/README.md', 'docs/README.md');
  git(dir, 'commit', '-q', '-m', 'chore: 문서 옮김');
  const r = run(dir, '--green');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: \[b\]/);
  assert.doesNotMatch(r.out, /INFO: \[b\] .*건너뜁니다/);
});

test('기준 브랜치가 없으면 스택 트레이스 없이 원격·첫 push 를 확인하라는 ERROR 와 종료 2', () => {
  const dir = makeRepo();
  oneCycle(dir);
  const r = spawnSync(process.execPath, [SCRIPT, 'origin/main'], { cwd: dir, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  assert.equal(r.status, 2, out);
  assert.match(out, /ERROR: 기준 origin\/main 가 없습니다/);
  assert.match(out, /첫 push/);
  assert.match(out, /git fetch/);
  assert.doesNotMatch(out, /\n\s+at /, '스택 트레이스');
});

test('--green: 어느 프로필 glob·다른 프로필 폴더에도 없는 파일(루트 빌드 파일)은 루트 프로필 변경으로 본다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  commit(dir, 'chore: 루트 빌드 설정', { 'pom.xml': '<project/>' });
  const r = run(dir, '--green');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /OK: \[a\] Green 확인/);
  assert.match(r.out, /INFO: \[b\] .*건너뜁니다/);
});

test('--green: 다른 프로필 폴더 아래 파일은 루트 프로필 변경이 아니다', () => {
  const dir = makeRepoProfiles([PA, PB]);
  commit(dir, 'chore: web 빌드 설정', { 'web/vite.config.js': 'x' });
  const r = run(dir, '--green');
  assert.match(r.out, /INFO: \[a\] .*건너뜁니다/);
});

test('--green 과 --green-all 을 함께 쓰면 사용법 오류(종료 2), 사용법에 함께 쓸 수 없다고 적는다', () => {
  const dir = makeRepo();
  oneCycle(dir);
  const r = run(dir, '--green', '--green-all');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /사용법/);
  assert.match(r.out, /--green.*--green-all.*함께 쓸 수 없/);
});

test('주석 판정 기본값: "--" 로 시작하는 줄 변경은 주석으로 보지 않는다(WARN, SQL 은 commentPrefixes 로)', () => {
  const dir = makeRepo();
  commit(dir, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(dir, 'test: a 테스트', { 'tests/a.txt': 'expect:hello\n--count\n' });
  commit(dir, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(dir, 'test: 줄 고침', { 'tests/a.txt': 'expect:hello\n--count=2\n' });
  const r = run(dir);
  assert.match(r.out, /WARN: 기존 테스트 변경 .*tests\/a\.txt/);
  assert.doesNotMatch(r.out, /주석·공백만/);
});

test('주석 판정: "*" 로 시작하는 줄은 /* 블록 안일 때만 주석(블록 밖 "* 항목" 변경은 WARN)', () => {
  const inside = makeRepo();
  commit(inside, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(inside, 'test: a 테스트', { 'tests/a.txt': 'expect:hello\n/*\n * 메모 하나\n */\n' });
  commit(inside, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(inside, 'test: 주석 고침', { 'tests/a.txt': 'expect:hello\n/*\n * 메모 둘\n */\n' });
  const ri = run(inside);
  assert.match(ri.out, /INFO: 기존 테스트 주석·공백만 변경/, ri.out);
  assert.doesNotMatch(ri.out, /WARN: 기존 테스트 변경/);

  const outside = makeRepo();
  commit(outside, 'chore: 스텁', { 'src/a.txt': 'stub' });
  commit(outside, 'test: a 테스트', { 'tests/a.txt': 'expect:hello\n* 항목 하나\n' });
  commit(outside, 'feat: a 구현', { 'src/a.txt': 'hello' });
  commit(outside, 'test: 항목 고침', { 'tests/a.txt': 'expect:hello\n* 항목 둘\n' });
  const ro = run(outside);
  assert.match(ro.out, /WARN: 기존 테스트 변경 .*tests\/a\.txt/);
});
