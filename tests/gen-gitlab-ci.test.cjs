// GitLab CI 생성기 테스트: tdd.config.json 의 프로필마다 빌드·테스트 작업과 격리 검사 작업을 만든다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { generate } = require('../plugins/team-tdd/scripts/gen-gitlab-ci.cjs');
const SCRIPT = path.resolve(__dirname, '../plugins/team-tdd/scripts/gen-gitlab-ci.cjs');

const config = {
  profiles: [
    { name: 'backend', preset: 'java-gradle', dir: '.', main: ['src/main/**'], test: ['src/test/**'], buildCommand: './gradlew build' },
    {
      name: 'web',
      preset: 'js-vitest',
      dir: 'frontend/web',
      main: ['frontend/web/src/**'],
      test: ['frontend/web/**/*.test.{js,jsx,ts,tsx}'],
      buildCommand: 'npm test && npm run build',
    },
  ],
};

/** 최상위 작업 블록을 잘라 낸다(다음 최상위 키 전까지). */
function block(yaml, name) {
  const start = yaml.indexOf(`\n${name}:\n`);
  assert.ok(start >= 0, `${name} 작업이 없다`);
  const rest = yaml.slice(start + 1);
  const next = rest.slice(1).search(/\n[A-Za-z.][\w.-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test('공통: MR·기본 브랜치 파이프라인 규칙과 단계', () => {
  const yaml = generate(config);
  assert.match(yaml, /^# .*team-tdd/m);
  assert.match(yaml, /workflow:\n  rules:\n    - if: \$CI_PIPELINE_SOURCE == "merge_request_event"/);
  assert.match(yaml, /\$CI_COMMIT_BRANCH && \$CI_OPEN_MERGE_REQUESTS\n      when: never/);
  assert.match(yaml, /stages:\n  - test\n  - isolation/);
  assert.doesNotMatch(yaml, /\t/, '탭 문자가 있으면 YAML 이 깨진다');
});

test('프로필마다 빌드·테스트 작업: 이미지·폴더·캐시·바뀐 파일 규칙', () => {
  const yaml = generate(config);
  const backend = block(yaml, 'backend');
  assert.match(backend, /image: eclipse-temurin:21-jdk/);
  assert.match(backend, /- \.\/gradlew build/);
  assert.match(backend, /GRADLE_USER_HOME/);
  assert.match(backend, /files: \["build\.gradle", "gradle\/wrapper\/gradle-wrapper\.properties"\]/);
  assert.match(backend, /changes: \["src\/\*\*\/\*", "tdd\.config\.json", "\.gitlab-ci\.yml"/);
  assert.match(backend, /\$CI_COMMIT_BRANCH == \$CI_DEFAULT_BRANCH/);
  assert.match(backend, /junit/);

  const web = block(yaml, 'web');
  assert.match(web, /image: node:22/);
  assert.match(web, /- cd "frontend\/web"/);
  assert.match(web, /- npm ci --no-audit --no-fund/);
  assert.match(web, /- npm test && npm run build/);
  assert.match(web, /files: \["frontend\/web\/package-lock\.json"\]/);
  assert.match(web, /paths: \["frontend\/web\/\.npm\/"\]/);
  assert.match(web, /changes: \["frontend\/web\/\*\*\/\*"/);
});

test('격리 검사: 프로필마다 그 이미지에서 --profile 로 Red 확인, MR 에서만', () => {
  const yaml = generate(config);
  for (const name of ['backend', 'web']) {
    const job = block(yaml, `test-isolation-${name}`);
    assert.match(job, /stage: isolation/);
    assert.match(job, /needs: \[\]/);
    assert.match(job, /GIT_DEPTH: "0"/);
    assert.match(job, /merge_request_event/);
    assert.match(job, new RegExp(`node tools/tdd/check-test-isolation\\.cjs "origin/\\$CI_MERGE_REQUEST_TARGET_BRANCH_NAME" --profile ${name}`));
    assert.match(job, /command -v node/, 'node 가 없는 이미지면 설치');
  }
  assert.match(block(yaml, 'test-isolation-backend'), /image: eclipse-temurin:21-jdk/);
});

test('프로필의 ciImage 가 있으면 프리셋 이미지 대신 쓴다(언어 버전 선택)', () => {
  const yaml = generate({ profiles: [{ ...config.profiles[0], ciImage: 'eclipse-temurin:25-jdk' }] });
  assert.match(block(yaml, 'backend'), /image: eclipse-temurin:25-jdk/);
  assert.match(block(yaml, 'test-isolation-backend'), /image: eclipse-temurin:25-jdk/);
});

test('알 수 없는 프리셋이면 오류', () => {
  assert.throws(() => generate({ profiles: [{ name: 'x', preset: 'cobol', dir: '.', main: ['a/**'], test: ['b/**'] }] }), /cobol/);
});

test('명령줄: --config 로 파일을 읽어 표준 출력에 쓴다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-ci-'));
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify(config));
  const r = spawnSync(process.execPath, [SCRIPT, '--config', path.join(dir, 'tdd.config.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /test-isolation-web:/);
});

/** 최상위 variables 블록(들여쓰기 없는 `variables:`)을 잘라 낸다. */
function topVariables(yaml) {
  const all = yaml.match(/^variables:\n(?:  .*\n)*/gm) || [];
  assert.equal(all.length, 1, '최상위 variables 는 한 번만');
  return all[0];
}

test('LFS: 최상위 variables 에 GIT_LFS_SKIP_SMUDGE "1" 을 기본으로 넣는다 (tdd.config.json 에 ci.variables 가 없을 때)', () => {
  const yaml = generate(config);
  const vars = topVariables(yaml);
  assert.match(vars, /^  GIT_LFS_SKIP_SMUDGE: "1"$/m);
  // 작업보다 앞(최상위 설정)에 있고, 작업별 variables 는 그대로 남는다
  assert.ok(yaml.indexOf('\nvariables:\n') < yaml.indexOf('\nbackend:\n'));
  assert.match(block(yaml, 'backend'), /^  variables:\n    GRADLE_USER_HOME/m);
  assert.match(block(yaml, 'test-isolation-backend'), /^    GIT_DEPTH: "0"$/m);
});

test('LFS: tdd.config.json 의 ci.variables 가 있으면 최상위 variables 에 합치고, 같은 키는 프로젝트 값이 우선한다', () => {
  const withVars = { ...config, ci: { variables: { TZ: 'Asia/Seoul' } } };
  const vars = topVariables(generate(withVars));
  assert.match(vars, /^  GIT_LFS_SKIP_SMUDGE: "1"$/m);
  assert.match(vars, /^  TZ: "Asia\/Seoul"$/m);

  const override = topVariables(generate({ ...config, ci: { variables: { GIT_LFS_SKIP_SMUDGE: '0' } } }));
  assert.match(override, /^  GIT_LFS_SKIP_SMUDGE: "0"$/m);
  assert.equal((override.match(/GIT_LFS_SKIP_SMUDGE/g) || []).length, 1);
});

test('ci.variables 검증: 객체가 아니면 오류', () => {
  for (const variables of [['A'], 'A=1', null, 3]) {
    assert.throws(() => generate({ ...config, ci: { variables } }), /ci\.variables 는 객체/);
  }
});

test('ci.variables 검증: 키는 변수명 형식(영문·숫자·밑줄, 숫자로 시작하지 않음), 값은 문자열·숫자·참거짓', () => {
  for (const k of ['BAD-KEY', '1X', 'A B', '', 'A:B']) {
    assert.throws(() => generate({ ...config, ci: { variables: { [k]: '1' } } }), /ci\.variables 의 키/, k);
  }
  assert.throws(() => generate({ ...config, ci: { variables: { A: { b: 1 } } } }), /ci\.variables 의 값/);
  const ok = generate({ ...config, ci: { variables: { _A1: 'x', N: 2, B: true } } });
  assert.match(ok, /^  _A1: "x"$/m);
});
