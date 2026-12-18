// tdd-config 공통 로직 테스트 (node --test)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  parseTestSummary,
  globToRegExp,
  matchAny,
  loadConfig,
  classify,
  testItem,
  expandTemplate,
  redTargets,
} = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');

const javaProfile = {
  name: 'backend',
  dir: '.',
  main: ['src/main/**'],
  test: ['src/test/**'],
  classRoots: ['src/test/java/'],
  redInclude: ['**/*Test.java'],
  redExclude: ['**/*MapperTest.java'],
  red: './gradlew test {each:--tests {class}}',
};
const webProfile = {
  name: 'web',
  dir: 'frontend/web',
  main: ['frontend/web/src/**'],
  test: ['frontend/web/**/*.test.{js,jsx,ts,tsx}', 'frontend/web/**/*.spec.{js,ts}'],
  red: 'npx vitest run {each:{file}}',
};
const config = { profiles: [javaProfile, webProfile] };

test('glob: ** 는 0개 이상의 폴더, * 는 폴더 구분자를 넘지 않는다', () => {
  assert.ok(globToRegExp('src/test/**').test('src/test/java/a/BTest.java'));
  assert.ok(globToRegExp('**/*Test.java').test('BTest.java'));
  assert.ok(globToRegExp('**/*Test.java').test('src/test/java/a/BTest.java'));
  assert.ok(!globToRegExp('src/*.java').test('src/a/B.java'));
  assert.ok(globToRegExp('src/*.java').test('src/B.java'));
  assert.ok(globToRegExp('a/**/b.js').test('a/b.js'));
  assert.ok(globToRegExp('a/**/b.js').test('a/x/y/b.js'));
});

test('glob: {a,b} 선택과 ? 한 글자, 정규식 특수문자는 글자 그대로', () => {
  const re = globToRegExp('**/*.test.{js,tsx}');
  assert.ok(re.test('src/App.test.tsx'));
  assert.ok(re.test('src/App.test.js'));
  assert.ok(!re.test('src/App.test.ts'));
  assert.ok(globToRegExp('file?.txt').test('file1.txt'));
  assert.ok(!globToRegExp('a+b.txt').test('aab.txt'));
  assert.ok(globToRegExp('a+b.txt').test('a+b.txt'));
});

test('matchAny: 윈도우 경로 구분자도 받는다', () => {
  assert.ok(matchAny('src\\test\\java\\ATest.java', ['src/test/**']));
  assert.ok(!matchAny('src/main/A.java', ['src/test/**']));
  assert.ok(!matchAny('x', []));
  assert.ok(!matchAny('x', undefined));
});

test('classify: 테스트 경로를 구현 경로보다 먼저 본다', () => {
  assert.deepEqual(classify('src/test/java/a/BTest.java', config), { kind: 'test', profile: javaProfile });
  assert.deepEqual(classify('src/main/java/a/B.java', config), { kind: 'main', profile: javaProfile });
  assert.deepEqual(classify('frontend/web/src/App.test.jsx', config), { kind: 'test', profile: webProfile });
  assert.deepEqual(classify('frontend/web/src/App.jsx', config), { kind: 'main', profile: webProfile });
  assert.deepEqual(classify('README.md', config), { kind: null, profile: null });
});

test('testItem: file 은 프로필 폴더 기준, class 는 classRoots 를 뺀 점 표기, name 은 확장자 뺀 파일 이름', () => {
  assert.deepEqual(testItem('src/test/java/kr/a/BTest.java', javaProfile), {
    file: 'src/test/java/kr/a/BTest.java',
    class: 'kr.a.BTest',
    name: 'BTest',
  });
  assert.deepEqual(testItem('frontend/web/src/App.test.jsx', webProfile), {
    file: 'src/App.test.jsx',
    class: 'src.App.test',
    name: 'App.test',
  });
});

test('expandTemplate: {each:...} 는 공백으로, {join:구분자:...} 는 구분자로 잇는다', () => {
  const items = [
    { file: 'a/BTest.java', class: 'a.BTest', name: 'BTest' },
    { file: 'a/CTest.java', class: 'a.CTest', name: 'CTest' },
  ];
  assert.equal(expandTemplate('./gradlew test {each:--tests {class}}', items), './gradlew test --tests a.BTest --tests a.CTest');
  assert.equal(expandTemplate('mvn test -Dtest={join:,:{name}}', items), 'mvn test -Dtest=BTest,CTest');
  assert.equal(
    expandTemplate('dotnet test --filter "{join:|:FullyQualifiedName~{name}}"', items),
    'dotnet test --filter "FullyQualifiedName~BTest|FullyQualifiedName~CTest"',
  );
  assert.equal(expandTemplate('pytest {each:{file}}', items), 'pytest a/BTest.java a/CTest.java');
  assert.equal(expandTemplate('npm test', items), 'npm test');
});

test('redTargets: 프로필별로 Red 확인 대상 테스트만 고른다(redInclude·redExclude)', () => {
  const files = [
    'src/test/java/a/BTest.java',
    'src/test/java/a/BMapperTest.java',
    'src/test/java/a/support/Fake.java',
    'frontend/web/src/App.test.jsx',
    'src/main/java/a/B.java',
    'README.md',
  ];
  const targets = redTargets(files, config);
  assert.equal(targets.length, 2);
  assert.equal(targets[0].profile, javaProfile);
  assert.deepEqual(targets[0].items.map((i) => i.class), ['a.BTest']);
  assert.equal(targets[1].profile, webProfile);
  assert.deepEqual(targets[1].items.map((i) => i.file), ['src/App.test.jsx']);
});

test('redTargets: 프로필에 red 명령이 없으면 대상에서 뺀다', () => {
  const noRed = { profiles: [{ ...webProfile, red: undefined }] };
  assert.deepEqual(redTargets(['frontend/web/src/App.test.jsx'], noRed), []);
});

test('loadConfig: 파일이 없으면 null, 있으면 dir 기본값을 채운다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-'));
  assert.equal(loadConfig(dir), null);
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'] }] }));
  const loaded = loadConfig(dir);
  assert.equal(loaded.profiles[0].dir, '.');
});

test('loadConfig: profiles 가 없거나 main·test 가 없으면 알기 쉬운 오류', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-'));
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({}));
  assert.throws(() => loadConfig(dir), /profiles/);
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['a/**'] }] }));
  assert.throws(() => loadConfig(dir), /p.*test/);
});

test('loadConfig: run(로컬 실행 명령)은 선택, 있으면 빈 값이 아닌 문자열', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-'));
  const write = (run) => fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'], run }] }));
  write('npm run dev');
  assert.equal(loadConfig(dir).profiles[0].run, 'npm run dev');
  write(undefined);
  assert.equal(loadConfig(dir).profiles[0].run, undefined);
  for (const bad of ['', '  ', 3, ['npm', 'start']]) {
    write(bad);
    assert.throws(() => loadConfig(dir), /p.*run/, JSON.stringify(bad));
  }
});

test('loadConfig: ci.isolationAllowEnvError(격리 검사 종료 2 허용)는 선택, 있으면 참거짓', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-'));
  const write = (v) => fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'], ci: { isolationAllowEnvError: v } }] }));
  for (const ok of [true, false, undefined]) {
    write(ok);
    assert.equal(loadConfig(dir).profiles[0].ci.isolationAllowEnvError, ok);
  }
  for (const bad of ['true', 1, null, []]) {
    write(bad);
    assert.throws(() => loadConfig(dir), /p.*isolationAllowEnvError.*참거짓/, JSON.stringify(bad));
  }
});

// ---------- parseTestSummary: 러너별 테스트 단위 실패·통과 수 ----------

test('parseTestSummary: 프리셋 러너별 실패·통과 수 요약을 찾는다', () => {
  const cases = [
    ['vitest', ' Test Files  1 failed (1)\n      Tests  4 failed | 34 passed (38)\n   Duration  1.2s', 4, 34],
    ['vitest 모두 통과', '      Tests  38 passed (38)\n', 0, 38],
    ['jest', 'Tests:       4 failed, 34 passed, 38 total\nTime: 1s', 4, 34],
    ['node --test(spec)', 'ℹ tests 38\nℹ suites 0\nℹ pass 34\nℹ fail 4\nℹ cancelled 0', 4, 34],
    ['node --test(TAP)', '# tests 38\n# pass 34\n# fail 4\n', 4, 34],
    ['pytest', 'FAILED tests/test_a.py::test_x\n========= 4 failed, 34 passed in 0.52s =========', 4, 34],
    ['gradle', '> Task :test FAILED\n38 tests completed, 4 failed\n', 4, 34],
    ['maven surefire(Failures+Errors)', '[INFO] Tests run: 10, Failures: 1, Errors: 0, Skipped: 0\n[INFO] Results:\n[ERROR] Tests run: 38, Failures: 3, Errors: 1, Skipped: 0\n', 4, 34],
    ['dotnet test', 'Failed!  - Failed:     4, Passed:    34, Skipped:     0, Total:    38, Duration: 1 s', 4, 34],
    ['flutter test', '00:03 +34 -4: Some tests failed.\n', 4, 34],
    ['karma', 'Chrome Headless: Executed 38 of 38 (4 FAILED) (0.2 secs)', 4, 34],
  ];
  for (const [name, out, failed, passed] of cases) {
    const r = parseTestSummary(out);
    assert.ok(r, `${name}: 요약을 찾아야 한다`);
    assert.equal(r.failed, failed, `${name} 실패 수`);
    assert.equal(r.passed, passed, `${name} 통과 수`);
  }
});

test('parseTestSummary: 실행 자체의 실패(모듈 없음·컴파일 오류·수집 오류)는 실패 테스트 0 또는 null', () => {
  for (const out of [
    "Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'vitest' imported from /w/vite.config.js",
    '[ERROR] COMPILATION ERROR :\n[ERROR] /w/src/A.java:[3,8] cannot find symbol',
    'error CS0246: The type or namespace name could not be found',
    'sh: 1: vitest: not found',
    '',
  ]) {
    assert.equal(parseTestSummary(out), null, out);
  }
  for (const out of [' Test Files  1 failed (1)\n      Tests  no tests\n', 'ERROR collecting tests/test_a.py\nE   ModuleNotFoundError\n=========== 1 error in 0.10s ===========']) {
    const r = parseTestSummary(out);
    assert.ok(!r || r.failed === 0, `실패 테스트로 세지 않는다: ${out}`);
  }
});

// ---------- QA 반영: 러너의 로드·환경 오류는 Red 가 아니다(loadError), 예외로만 Red(errorsOnly) ----------

// node --test(spec): 없는 모듈을 require 하는 테스트 파일 하나 — 파일 자체가 실패 1개로 잡힌다
const NODE_LOAD_FAIL = [
  "Error: Cannot find module '../src/order.cjs'",
  'Require stack:',
  '- /w/tests/order.test.cjs',
  "  code: 'MODULE_NOT_FOUND',",
  '✖ tests/order.test.cjs (84ms)',
  'ℹ tests 1',
  'ℹ pass 0',
  'ℹ fail 1',
  '',
].join('\n');

test('parseTestSummary: node --test 실패가 모듈 없음뿐이면 loadError(Red 아님)', () => {
  for (const out of [
    NODE_LOAD_FAIL,
    NODE_LOAD_FAIL.replace(/ℹ /g, '# '),
    "Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/w/src/order.mjs' imported from /w/tests/order.test.mjs\n✖ tests/order.test.mjs\nℹ pass 0\nℹ fail 1\n",
  ]) {
    const r = parseTestSummary(out);
    assert.equal(r.runner, 'node', out);
    assert.ok(r.loadError, `loadError 여야 한다: ${out}`);
  }
});

test('parseTestSummary: node --test 에 모듈 없음 말고도 실패 단정이 있으면 loadError 아님', () => {
  const out = NODE_LOAD_FAIL.replace('ℹ pass 0\nℹ fail 1', "✖ 주문 합계 (1ms)\n  AssertionError [ERR_ASSERTION]: 1 !== 2\nℹ pass 3\nℹ fail 2");
  const r = parseTestSummary(out);
  assert.equal(r.failed, 2);
  assert.ok(!r.loadError, '실제 실패가 섞이면 Red');
  assert.ok(!parseTestSummary('✖ 합계\nℹ pass 0\nℹ fail 1\n').loadError, '모듈 없음이 없으면 Red');
});

test('parseTestSummary: surefire Errors 만(스텁 예외)은 Red 로 세되 errorsOnly 로 알린다', () => {
  const out = 'java.lang.UnsupportedOperationException: 구현 전\n\tat order.OrderService.total(OrderService.java:9)\n[ERROR] Tests run: 3, Failures: 0, Errors: 3, Skipped: 0\n';
  const r = parseTestSummary(out);
  assert.equal(r.runner, 'surefire');
  assert.equal(r.failed, 3);
  assert.equal(r.errorsOnly, true);
  assert.ok(!r.loadError);
  assert.ok(!parseTestSummary('[ERROR] Tests run: 3, Failures: 1, Errors: 2, Skipped: 0\n').errorsOnly, '실패 단정이 있으면 errorsOnly 아님');
});

test('parseTestSummary: surefire·gradle 출력에 컨텍스트 로드·환경 오류가 있으면 loadError', () => {
  const env = [
    'java.lang.IllegalStateException: Failed to load ApplicationContext',
    'Caused by: java.net.ConnectException: Connection refused',
    'java.lang.ClassNotFoundException: order.OrderRepository',
    // PostgreSQL JDBC 의 실제 문구와 Spring JDBC 예외
    'Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.',
    'org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection',
  ];
  for (const line of env) {
    for (const summary of ['[ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0', '1 tests completed, 1 failed']) {
      const r = parseTestSummary(`${line}\n\tat x.y(Z.java:1)\n${summary}\n`);
      assert.ok(r, `${line} / ${summary}`);
      assert.ok(r.loadError, `loadError 여야 한다: ${line} / ${summary}`);
    }
  }
  const stub = parseTestSummary('java.lang.UnsupportedOperationException: 구현 전\n3 tests completed, 3 failed\n');
  assert.equal(stub.runner, 'gradle');
  assert.equal(stub.failed, 3);
  assert.ok(!stub.loadError, 'gradle 스텁 예외는 Red');
});

test('parseTestSummary: vitest 요약은 형식까지 맞는 줄만 본다(사용자 로그의 "Tests  …" 줄 무시)', () => {
  const r = parseTestSummary(' Test Files  1 failed (1)\n      Tests  2 failed | 1 skipped | 3 passed (6)\n   Duration  1s\n  Tests  재시도 4 failed 로그\n');
  assert.equal(r.runner, 'vitest');
  assert.equal(r.failed, 2);
  assert.equal(r.passed, 3);
  assert.equal(parseTestSummary('stdout | a.test.ts\n  Tests  3 failed earlier in setup\n'), null, '요약 형식이 아니면 요약 없음');
});

test('parseTestSummary: 출력에 다른 러너의 요약 문구가 섞여도(단정 메시지 등) 마지막에 나온 러너 요약으로 판정한다', () => {
  const out = [
    '✖ 픽스처 판정 (1ms)',
    '  AssertionError: loadError 여야 한다: java.lang.IllegalStateException: Failed to load ApplicationContext / [ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0',
    '  Tests  4 failed | 1 passed (5)',
    '  1 tests completed, 1 failed',
    'ℹ tests 9',
    'ℹ pass 7',
    'ℹ fail 2',
    '',
  ].join('\n');
  const r = parseTestSummary(out);
  assert.equal(r.runner, 'node');
  assert.equal(r.failed, 2);
  assert.equal(r.passed, 7);
  assert.ok(!r.loadError, '다른 러너 문구의 환경 오류는 보지 않는다');
  const mvn = parseTestSummary('ℹ fail 1\n[INFO] Tests run: 5, Failures: 2, Errors: 0, Skipped: 0\n[INFO] BUILD FAILURE\n');
  assert.equal(mvn.runner, 'surefire', '마지막 요약이 surefire 면 surefire');
  assert.equal(mvn.failed, 2);
});

test('parseTestSummary: node --test 요약 뒤의 "failing tests" 재출력과 줄 중간의 다른 러너 요약 문구는 보지 않는다', () => {
  const out = [
    '✖ 픽스처 판정 (1ms)',
    'ℹ tests 9',
    'ℹ pass 2',
    'ℹ fail 7',
    'ℹ duration_ms 120',
    '',
    '✖ failing tests:',
    '',
    'test at tests/tdd-config.test.cjs:237:1',
    '✖ 픽스처 판정 (1ms)',
    '  AssertionError [ERR_ASSERTION]: loadError 여야 한다: Failed to load ApplicationContext / [ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0',
    '  AssertionError [ERR_ASSERTION]: x / 1 tests completed, 1 failed',
    '[ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0',
    '',
  ].join('\n');
  const r = parseTestSummary(out);
  assert.equal(r.runner, 'node');
  assert.equal(r.failed, 7);
  assert.equal(r.passed, 2);
  assert.ok(!r.loadError);
});

// ---------- v0.8.0 P1-1. 건너뜀(skipped)은 실패·통과와 따로 센다 ----------

test('parseTestSummary: 러너별 건너뜀(skipped) 수를 실패·통과와 따로 센다', () => {
  const cases = [
    ['vitest 모두 건너뜀', ' Test Files  1 skipped (1)\n      Tests  3 skipped (3)\n', 0, 0, 3],
    ['vitest 섞임', '      Tests  2 failed | 1 skipped | 3 passed (6)\n', 2, 3, 1],
    ['surefire 모두 건너뜀', '[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 3\n[INFO] BUILD SUCCESS\n', 0, 0, 3],
    ['surefire 섞임', '[ERROR] Tests run: 6, Failures: 1, Errors: 1, Skipped: 2\n', 2, 2, 2],
    ['gradle 섞임', '> Task :test FAILED\n6 tests completed, 2 failed, 3 skipped\n', 2, 1, 3],
    ['gradle 건너뜀 없음', '38 tests completed, 4 failed\n', 4, 34, 0],
    ['node --test(spec) 모두 건너뜀', 'ℹ tests 2\nℹ suites 0\nℹ pass 0\nℹ fail 0\nℹ cancelled 0\nℹ skipped 2\nℹ todo 0\n', 0, 0, 2],
    ['node --test(TAP) 섞임', '# tests 4\n# pass 1\n# fail 1\n# cancelled 0\n# skipped 2\n# todo 0\n', 1, 1, 2],
    ['jest 모두 건너뜀', 'Tests:       3 skipped, 3 total\n', 0, 0, 3],
    ['pytest 모두 건너뜀', '========= 3 skipped in 0.10s =========', 0, 0, 3],
    ['pytest 섞임', '===== 1 failed, 2 passed, 3 skipped in 0.52s =====', 1, 2, 3],
    ['dotnet 모두 건너뜀', 'Passed!  - Failed:     0, Passed:     0, Skipped:     3, Total:     3, Duration: 1 s', 0, 0, 3],
    ['flutter 섞임', '00:03 +1 ~2 -1: Some tests failed.\n', 1, 1, 2],
    ['karma 섞임', 'Chrome Headless: Executed 3 of 5 (1 FAILED) (skipped 2) (0.2 secs)', 1, 2, 2],
  ];
  for (const [name, out, failed, passed, skipped] of cases) {
    const r = parseTestSummary(out);
    assert.ok(r, `${name}: 요약을 찾아야 한다`);
    assert.equal(r.failed, failed, `${name} 실패 수`);
    assert.equal(r.passed, passed, `${name} 통과 수`);
    assert.equal(r.skipped, skipped, `${name} 건너뜀 수`);
  }
});

test('parseTestSummary: 건너뛴 테스트 이름을 찾을 수 있으면 skippedNames 로 준다(node·vitest·jest·surefire·pytest·gradle)', () => {
  const cases = [
    ['node', '﹣ 주문 DB 저장 (0.1ms) # SKIP\n﹣ 주문 DB 조회 (0.1ms) # SKIP\nℹ pass 0\nℹ fail 0\nℹ skipped 2\n', ['주문 DB 저장', '주문 DB 조회']],
    ['vitest', ' ↓ src/order.test.ts > 주문 > DB 저장\n      Tests  1 skipped (1)\n', ['src/order.test.ts > 주문 > DB 저장']],
    ['jest', '    ○ skipped DB 저장\nTests:       1 skipped, 1 total\n', ['DB 저장']],
    ['surefire', '[WARNING] Tests run: 2, Failures: 0, Errors: 0, Skipped: 2, Time elapsed: 0.01 s - in order.OrderRepositoryTest\n[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 2\n', ['order.OrderRepositoryTest']],
    ['pytest', 'SKIPPED [1] tests/test_order.py:10: DB 없음\n===== 1 skipped in 0.10s =====', ['tests/test_order.py:10']],
    ['gradle', 'OrderRepositoryTest > saves() SKIPPED\n2 tests completed, 1 failed, 1 skipped\n', ['OrderRepositoryTest > saves()']],
  ];
  for (const [name, out, names] of cases) {
    const r = parseTestSummary(out);
    assert.deepEqual(r.skippedNames, names, name);
  }
  assert.deepEqual(parseTestSummary('      Tests  3 skipped (3)\n').skippedNames, [], '못 찾으면 빈 배열');
});

test('loadConfig: isolation(격리 검사 전용 명령 덮어쓰기)은 선택, 있으면 객체이고 red·testCommand·compile 은 빈 값이 아닌 문자열', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-'));
  const write = (isolation) =>
    fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'], isolation }] }));
  write({ testCommand: './mvnw -B test -Pno-db', red: './mvnw -B test -Pno-db -Dtest={join:,:{name}}' });
  assert.equal(loadConfig(dir).profiles[0].isolation.testCommand, './mvnw -B test -Pno-db');
  write(undefined);
  assert.equal(loadConfig(dir).profiles[0].isolation, undefined);
  for (const bad of ['./mvnw test', [], { testCommand: '' }, { red: 3 }, { compile: ' ' }, { test: 'x' }]) {
    write(bad);
    assert.throws(() => loadConfig(dir), /p.*isolation/, JSON.stringify(bad));
  }
});

test('parseTestSummary: node spec 의 건너뜀 이유가 붙은 줄("﹣ 이름 (…ms) # 이유")도 이름을 찾는다', () => {
  const out = '﹣ add first (0.9ms) # SKIP\n﹣ add second (0.2ms) # no db\n﹣ third (0.1ms) # later: 외부 API\n✔ ok one (0.1ms)\nℹ pass 1\nℹ fail 0\nℹ skipped 3\n';
  assert.deepEqual(parseTestSummary(out).skippedNames, ['add first', 'add second', 'third']);
  assert.deepEqual(parseTestSummary('ok 2 - add second # SKIP no db\n# pass 0\n# fail 0\n# skipped 1\n').skippedNames, ['add second'], 'TAP 이유');
});

// ---------- v0.9.0: 격리 검사 새 항목(clean·env·requirePaths·preflight·commentPrefixes) ----------

function isoConfigDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-iso-'));
  const write = (isolation, extra = {}) =>
    fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'], isolation, ...extra }] }));
  return { dir, write };
}

test('loadConfig: isolation.env 는 객체이고 키는 변수명 형식, 값은 문자열·숫자·참거짓', () => {
  const { dir, write } = isoConfigDir();
  write({ env: { SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS: '*:missing,*:future', N: 2, B: true } });
  assert.equal(loadConfig(dir).profiles[0].isolation.env.N, 2);
  for (const bad of ['A=1', ['A'], { '1BAD': 'x' }, { 'A-B': 'x' }, { A: { x: 1 } }, { A: null }, { A: [] }]) {
    write({ env: bad });
    assert.throws(() => loadConfig(dir), /p.*isolation\.env/, JSON.stringify(bad));
  }
});

test('loadConfig: isolation.requirePaths·preflight·commentPrefixes 는 빈 값이 아닌 문자열 배열', () => {
  const { dir, write } = isoConfigDir();
  write({ requirePaths: ['node_modules'], preflight: ['./scripts/check-db.sh'], commentPrefixes: ['//', '#'] });
  const iso = loadConfig(dir).profiles[0].isolation;
  assert.deepEqual(iso.requirePaths, ['node_modules']);
  assert.deepEqual(iso.preflight, ['./scripts/check-db.sh']);
  for (const k of ['requirePaths', 'preflight', 'commentPrefixes']) {
    for (const bad of ['node_modules', [''], [' '], [3], {}, ['ok', null]]) {
      write({ [k]: bad });
      assert.throws(() => loadConfig(dir), new RegExp(`p.*isolation\\.${k}`), `${k} ${JSON.stringify(bad)}`);
    }
  }
});

test('loadConfig: clean 은 프로필·isolation 어디든 빈 값이 아닌 문자열, isolationCommands 가 isolation 값을 먼저 쓴다', () => {
  const { isolationCommands } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const { dir, write } = isoConfigDir();
  write({ clean: 'mvn -q clean' }, { clean: './mvnw -q clean' });
  const p = loadConfig(dir).profiles[0];
  assert.equal(isolationCommands(p).clean, 'mvn -q clean');
  write(undefined, { clean: './mvnw -q clean' });
  assert.equal(isolationCommands(loadConfig(dir).profiles[0]).clean, './mvnw -q clean');
  for (const bad of ['', ' ', 3, ['x']]) {
    write(undefined, { clean: bad });
    assert.throws(() => loadConfig(dir), /p.*clean/, JSON.stringify(bad));
    write({ clean: bad });
    assert.throws(() => loadConfig(dir), /p.*isolation\.clean/, JSON.stringify(bad));
  }
});

test('secretVariableWarnings: isolation.env 의 비밀값으로 보이는 값·주소 사용자정보도 경고한다(값은 넣지 않는다)', () => {
  const { secretVariableWarnings } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const cfg = {
    profiles: [
      { name: 'be', isolation: { env: { DB_PASSWORD: 'plain-secret-1', DB_URL: 'postgres://app:pw-xyz@db/order', OK_REF: '$CI_DB_PASSWORD', SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS: '*:missing' } } },
    ],
  };
  const w = secretVariableWarnings(cfg).join('\n');
  assert.match(w, /profiles\[be\]\.isolation\.env\.DB_PASSWORD/);
  assert.match(w, /profiles\[be\]\.isolation\.env\.DB_URL/);
  assert.doesNotMatch(w, /OK_REF|FLYWAY/);
  assert.doesNotMatch(w, /plain-secret-1|pw-xyz/);
});

// ---------- v0.9.0 GitHub: platform ----------

test('loadConfig·platformOf: platform 은 gitlab·github, 없으면 gitlab, 다른 값은 오류', () => {
  const { platformOf } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-config-pf-'));
  const write = (platform) => fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ platform, profiles: [{ name: 'p', main: ['src/**'], test: ['tests/**'] }] }));
  write('github');
  assert.equal(platformOf(loadConfig(dir)), 'github');
  write('gitlab');
  assert.equal(platformOf(loadConfig(dir)), 'gitlab');
  write(undefined);
  assert.equal(platformOf(loadConfig(dir)), 'gitlab');
  for (const bad of ['bitbucket', 'GitHub', '', 1]) {
    write(bad);
    assert.throws(() => loadConfig(dir), /platform.*gitlab.*github/, JSON.stringify(bad));
  }
});

test('secretVariableWarnings: GitHub 이면 Actions secrets, GitLab 이면 GitLab CI 변수 문구', () => {
  const { secretVariableWarnings } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const profiles = [{ name: 'p', ci: { variables: { DB_PASSWORD: 'plain', DB_URL: 'postgres://a:b@h/d' } } }];
  const gh = secretVariableWarnings({ platform: 'github', profiles }).join('\n');
  assert.match(gh, /Actions secrets/);
  assert.doesNotMatch(gh, /GitLab CI 변수/);
  const gl = secretVariableWarnings({ profiles }).join('\n');
  assert.match(gl, /GitLab CI 변수/);
  assert.doesNotMatch(gl, /Actions secrets/);
});
