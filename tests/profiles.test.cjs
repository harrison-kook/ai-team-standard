// 언어 프리셋 검사: 필수 항목, 경로 판별, Red 명령 만들기
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { classify, redTargets, expandTemplate } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');

const DIR = path.resolve(__dirname, '../plugins/team-tdd/profiles');
const load = (name) => ({ name, dir: '.', ...JSON.parse(fs.readFileSync(path.join(DIR, name + '.json'), 'utf8')) });

// 프리셋마다 [테스트 파일, 구현 파일, Red 명령에 들어가야 할 문자열]
const SAMPLES = {
  'java-gradle': ['src/test/java/kr/shop/OrderServiceTest.java', 'src/main/java/kr/shop/OrderService.java', '--tests kr.shop.OrderServiceTest'],
  'kotlin-gradle': ['src/test/kotlin/kr/shop/OrderServiceTest.kt', 'src/main/kotlin/kr/shop/OrderService.kt', '--tests kr.shop.OrderServiceTest'],
  'java-maven': ['src/test/java/kr/shop/OrderServiceTest.java', 'src/main/java/kr/shop/OrderService.java', '-Dtest=OrderServiceTest'],
  dotnet: ['tests/Shop.Tests/OrderServiceTests.cs', 'src/Shop/OrderService.cs', 'FullyQualifiedName~OrderServiceTests'],
  'python-pytest': ['tests/test_order_service.py', 'src/shop/order_service.py', 'tests/test_order_service.py'],
  'js-vitest': ['src/pages/OrderPage.test.tsx', 'src/pages/OrderPage.tsx', 'vitest run src/pages/OrderPage.test.tsx'],
  'js-jest': ['src/components/Order.test.jsx', 'src/components/Order.jsx', 'jest src/components/Order.test.jsx'],
  angular: ['src/app/order/order.component.spec.ts', 'src/app/order/order.component.ts', '--include=src/app/order/order.component.spec.ts'],
  'angular-vitest': ['src/app/order/order.spec.ts', 'src/app/order/order.ts', '--include=src/app/order/order.spec.ts'],
  flutter: ['test/order_page_test.dart', 'lib/order_page.dart', 'flutter test test/order_page_test.dart'],
};

const presets = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));

test('모든 프리셋에 표본이 있다(새 프리셋을 추가하면 표본도 추가한다)', () => {
  assert.deepEqual(presets.sort(), Object.keys(SAMPLES).sort());
});

for (const name of presets) {
  test(`${name}: 필수 항목`, () => {
    const p = load(name);
    for (const key of ['preset', 'description', 'detect', 'main', 'test', 'testCommand', 'buildCommand', 'red', 'ci']) {
      assert.ok(p[key], `${name} 에 ${key} 가 없다`);
    }
    assert.equal(p.preset, name);
    assert.ok(p.ci.image, `${name} 에 ci.image 가 없다`);
  });

  test(`${name}: 테스트·구현 경로 판별과 Red 명령`, () => {
    const p = load(name);
    const [testFile, mainFile, expected] = SAMPLES[name];
    const config = { profiles: [p] };
    assert.equal(classify(testFile, config).kind, 'test', testFile);
    assert.equal(classify(mainFile, config).kind, 'main', mainFile);
    const targets = redTargets([testFile, mainFile], config);
    assert.equal(targets.length, 1, '테스트 파일이 Red 대상이어야 한다');
    const cmd = expandTemplate(p.red, targets[0].items);
    assert.ok(cmd.includes(expected), `${cmd} 에 ${expected} 가 없다`);
    assert.doesNotMatch(cmd, /\{(each|join|file|class|name)/, '치환되지 않은 자리표시자');
  });

  // CI 빌드 작업은 buildCommand 하나만 돌린다. 그래서 buildCommand 가 테스트도 돌려야 한다.
  test(`${name}: CI 빌드 명령(buildCommand)이 테스트도 돌린다`, () => {
    const p = load(name);
    if (BUILD_INCLUDES_TEST[name]) {
      assert.equal(p.buildCommand, BUILD_INCLUDES_TEST[name]);
      return;
    }
    assert.ok(p.buildCommand.includes(p.testCommand), `buildCommand "${p.buildCommand}" 에 testCommand "${p.testCommand}" 가 없다`);
  });
}

test('angular(Karma): CI 컨테이너는 root 라 Chrome 을 --no-sandbox 래퍼로 띄운다', () => {
  // root 에서 ChromeHeadless 가 뜨지 않으면 테스트가 못 돌고, Red 확인은 그 실패를 Red 로 잘못 본다
  const p = load('angular');
  const bin = p.ci.variables.CHROME_BIN;
  assert.notEqual(bin, '/usr/bin/chromium', 'chromium 을 그대로 쓰면 root 에서 뜨지 않는다');
  const setup = p.ci.setup.join('\n');
  assert.ok(setup.includes(bin), `setup 이 ${bin} 래퍼를 만들어야 한다`);
  assert.match(setup, /--no-sandbox/);
});

// 빌드 도구의 빌드 단계가 테스트를 포함해서 testCommand 를 따로 넣지 않는 프리셋
const BUILD_INCLUDES_TEST = {
  'java-gradle': './gradlew build', // build → check → test
  'kotlin-gradle': './gradlew build',
  'java-maven': './mvnw -q verify', // verify 는 test 단계 뒤
};

// 로컬 실행 명령(run). 실행할 프로젝트 경로·진입점이 프로젝트마다 다른 프리셋(dotnet, python-pytest)은 비워 두고 init-project 가 묻는다.
const RUN = {
  'java-gradle': './gradlew bootRun',
  'kotlin-gradle': './gradlew bootRun',
  'java-maven': './mvnw spring-boot:run',
  'js-vitest': 'npm run dev',
  'js-jest': 'npm start',
  angular: 'npm start',
  'angular-vitest': 'npm start',
  flutter: 'flutter run',
  dotnet: undefined,
  'python-pytest': undefined,
};

// 실행 명령은 testCommand 와 같은 빌드 도구 실행 파일을 쓴다(./mvnw 와 mvn 을 섞지 않는다)
const launcher = (cmd) => cmd.split(/\s+/)[0];

test('프리셋 실행 명령(run): testCommand 와 같은 실행 파일(wrapper)을 쓴다', () => {
  for (const name of presets) {
    const p = load(name);
    if (!p.run || !/^(\.\/)?(mvnw?|gradlew?)$/.test(launcher(p.testCommand))) continue;
    assert.equal(launcher(p.run), launcher(p.testCommand), name);
  }
});

test('java-maven: wrapper(mvnw)가 없는 저장소는 명령을 mvn 으로 바꾸라는 안내가 있다', () => {
  const notes = (load('java-maven').notes || []).join('\n');
  assert.match(notes, /mvnw/);
  assert.match(notes, /mvn spring-boot:run/);
});

test('프리셋 실행 명령(run): 정해진 값이거나 없음', () => {
  assert.deepEqual(Object.keys(RUN).sort(), presets.sort());
  for (const name of presets) assert.equal(load(name).run, RUN[name], name);
});

// ---------- v0.9.0: clean·시작 점검 기본값 ----------

test('clean: java-maven 프리셋에만 있고 testCommand 와 같은 실행기를 쓴다(Gradle 프리셋에는 없다)', () => {
  assert.equal(load('java-maven').clean, './mvnw -q clean');
  for (const name of presets) {
    const p = load(name);
    if (name !== 'java-maven') assert.equal(p.clean, undefined, name);
    if (p.clean) assert.equal(launcher(p.clean), launcher(p.testCommand), name);
  }
  const notes = (load('java-maven').notes || []).join('\n');
  assert.match(notes, /mvn -q clean/, 'mvnw 없는 저장소의 치환 목록에 clean');
});

test('시작 점검: JS 프리셋은 isolation.requirePaths 기본값 node_modules, 다른 프리셋은 없다', () => {
  const JS = ['js-vitest', 'js-jest', 'angular', 'angular-vitest'];
  for (const name of presets) {
    const iso = load(name).isolation;
    if (JS.includes(name)) assert.deepEqual(iso && iso.requirePaths, ['node_modules'], name);
    else assert.equal(iso && iso.requirePaths, undefined, name);
  }
});
