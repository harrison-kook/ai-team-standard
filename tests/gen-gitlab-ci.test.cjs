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
