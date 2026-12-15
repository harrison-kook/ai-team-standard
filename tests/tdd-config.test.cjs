// tdd-config 공통 로직 테스트 (node --test)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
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
