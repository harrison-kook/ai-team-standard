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

// ---------- v0.8.0 P1-4. 생성 CI 확장 지점 ----------

const withCi = (ci) => ({ profiles: [{ ...config.profiles[0], ci }, config.profiles[1]] });

test('확장: 생성본은 .gitlab-ci.local.yml 이 있을 때만 include 한다(rules: exists)', () => {
  const yaml = generate(config);
  assert.match(yaml, /^include:\n  - local: "?\.gitlab-ci\.local\.yml"?\n    rules:\n      - exists: \["\.gitlab-ci\.local\.yml"\]\n/m);
  assert.ok(yaml.indexOf('\ninclude:\n') < yaml.indexOf('\nbackend:\n'));
});

test('확장: profiles[].ci 의 services·variables·scriptBefore·scriptAfter 를 그 프로필의 빌드·격리 검사 작업에 넣는다', () => {
  const yaml = generate(
    withCi({
      services: ['postgres:16', { name: 'redis:7', alias: 'cache' }],
      variables: { POSTGRES_DB: 'order', SPRING_PROFILES_ACTIVE: 'ci', DB_PASSWORD: '$CI_DB_PASSWORD' },
      scriptBefore: ['./scripts/wait-db.sh'],
      scriptAfter: ['echo done'],
    }),
  );
  for (const name of ['backend', 'test-isolation-backend']) {
    const job = block(yaml, name);
    assert.match(job, /^  services:\n    - "postgres:16"\n    - \{"name":"redis:7","alias":"cache"\}\n/m, name);
    assert.match(job, /^    POSTGRES_DB: "order"$/m, name);
    assert.match(job, /^    SPRING_PROFILES_ACTIVE: "ci"$/m, name);
    assert.match(job, /^    DB_PASSWORD: "\$CI_DB_PASSWORD"$/m, name);
    assert.match(job, /^    GRADLE_USER_HOME/m, `${name}: 프리셋 변수도 남는다`);
  }
  const build = block(yaml, 'backend');
  assert.ok(build.indexOf('./scripts/wait-db.sh') < build.indexOf('./gradlew build'), 'scriptBefore 는 빌드 명령 앞');
  assert.ok(build.indexOf('./gradlew build') < build.indexOf('echo done'), 'scriptAfter 는 빌드 명령 뒤');
  const iso = block(yaml, 'test-isolation-backend');
  assert.ok(iso.indexOf('./scripts/wait-db.sh') < iso.indexOf('check-test-isolation'), 'scriptBefore 는 격리 검사 앞');
  assert.ok(iso.indexOf('check-test-isolation') < iso.indexOf('echo done'));
  const web = block(yaml, 'web');
  assert.doesNotMatch(web, /services|wait-db|POSTGRES_DB/, '다른 프로필에는 넣지 않는다');
});

test('확장: profiles[].ci.isolationImage 는 격리 검사 작업만 그 이미지를 쓴다', () => {
  const yaml = generate(withCi({ isolationImage: 'registry.example.invalid/jdk21-node22:1' }));
  assert.match(block(yaml, 'test-isolation-backend'), /image: registry\.example\.invalid\/jdk21-node22:1/);
  assert.match(block(yaml, 'backend'), /image: eclipse-temurin:21-jdk/);
});

test('격리 검사 작업: node 18 미만이면 isolationImage 를 안내하며 멈춘다', () => {
  const job = block(generate(config), 'test-isolation-backend');
  const check = job.split('\n').find((l) => /process\.versions\.node/.test(l));
  assert.ok(check, job);
  assert.match(check, /18/);
  assert.match(check, /isolationImage/);
  assert.ok(job.indexOf('command -v node') < job.indexOf('process.versions.node'), '설치 뒤 확인');
});

test('확장 검증: profiles[].ci 의 형식이 틀리면 오류', () => {
  for (const [ci, re] of [
    [[], /backend.*ci 는 객체/],
    [{ services: 'postgres' }, /backend.*services/],
    [{ services: [3] }, /backend.*services/],
    [{ scriptBefore: 'x' }, /backend.*scriptBefore/],
    [{ scriptAfter: [''] }, /backend.*scriptAfter/],
    [{ isolationImage: '' }, /backend.*isolationImage/],
    [{ variables: { 'A-B': '1' } }, /backend.*variables/],
    [{ unknown: 1 }, /backend.*unknown/],
  ]) {
    assert.throws(() => generate(withCi(ci)), re, JSON.stringify(ci));
  }
});

test('비밀값 경고: PASSWORD·TOKEN·SECRET·API_KEY 같은 이름의 변수에 값이 직접 적혀 있으면 경고하고, $VAR 참조는 통과', () => {
  const { secretVariableWarnings } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const cfg = {
    ci: { variables: { NPM_TOKEN: 'abc123', TZ: 'Asia/Seoul' } },
    profiles: [{ name: 'backend', ci: { variables: { db_password: 'pw', MY_SECRET_X: 's', API_KEY: 'k', OK_PASSWORD: '$CI_DB_PASSWORD', REF_TOKEN: '${CI_JOB_TOKEN}', POSTGRES_DB: 'order' } } }],
  };
  const w = secretVariableWarnings(cfg).join('\n');
  for (const k of ['NPM_TOKEN', 'db_password', 'MY_SECRET_X', 'API_KEY']) assert.match(w, new RegExp(k), k);
  for (const k of ['TZ', 'OK_PASSWORD', 'REF_TOKEN', 'POSTGRES_DB']) assert.doesNotMatch(w, new RegExp(`\\b${k}\\b`), k);
  assert.match(w, /GitLab CI 변수/);
  assert.doesNotMatch(w, /abc123|\bpw\b/, '경고에 값을 넣지 않는다');
  assert.deepEqual(secretVariableWarnings({ profiles: [{ name: 'p' }] }), []);
});

test('명령줄: 비밀값으로 보이는 변수는 표준 오류로 경고한다(생성은 한다)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-ci-'));
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify(withCi({ variables: { DB_PASSWORD: 'pw' } })));
  const r = spawnSync(process.execPath, [SCRIPT, '--config', path.join(dir, 'tdd.config.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /WARN: .*DB_PASSWORD/);
  assert.match(r.stdout, /test-isolation-backend:/);
});

// ---------- v0.8.0 이월: 격리 검사 종료 2(환경 오류) 허용 — profiles[].ci.isolationAllowEnvError ----------

test('isolationAllowEnvError true: 그 프로필의 격리 검사 작업만 allow_failure exit_codes [2]', () => {
  const yaml = generate(withCi({ isolationAllowEnvError: true }));
  const iso = block(yaml, 'test-isolation-backend');
  assert.match(iso, /^  allow_failure:\n    exit_codes: \[2\]$/m);
  assert.doesNotMatch(block(yaml, 'backend'), /allow_failure/, '빌드 작업에는 넣지 않는다');
  assert.doesNotMatch(block(yaml, 'test-isolation-web'), /allow_failure/, '다른 프로필 격리 검사에는 넣지 않는다');
});

test('isolationAllowEnvError false 또는 없음: allow_failure 를 넣지 않는다', () => {
  assert.doesNotMatch(generate(withCi({ isolationAllowEnvError: false })), /allow_failure/);
  assert.doesNotMatch(generate(config), /allow_failure/);
});

test('isolationAllowEnvError 가 참거짓이 아니면 오류', () => {
  for (const bad of ['true', 1, null, [], {}]) {
    assert.throws(() => generate(withCi({ isolationAllowEnvError: bad })), /backend.*isolationAllowEnvError.*참거짓/, JSON.stringify(bad));
  }
});

// ---------- v0.8.0 QA: scriptBefore·scriptAfter 는 YAML 문자열(따옴표)로 쓴다 ----------

test('scriptBefore·scriptAfter 줄은 "- \\"…\\"" 형태로 쓰고 JSON.parse 한 값이 원래 문자열과 같다(콜론·#·*·따옴표·%·@·백틱·> 안전)', () => {
  const tricky = ['echo "wait: db"', 'echo a: b', 'echo hi # note', '*.sh', '"quoted" arg', '%x', '@x', 'echo `date`', '> x', "echo 'single'"];
  const cfg = withCi({ scriptBefore: tricky.slice(0, 5), scriptAfter: tricky.slice(5) });
  const yaml = generate(cfg);
  for (const name of ['backend', 'test-isolation-backend']) {
    const lines = block(yaml, name).split('\n').filter((l) => /^    - /.test(l));
    const values = lines.map((l) => l.slice(6)).map((v) => { try { return JSON.parse(v); } catch { return undefined; } });
    for (const s of tricky) {
      assert.ok(values.includes(s), `${name}: ${s} 가 따옴표 문자열 줄로 없다\n${lines.join('\n')}`);
      assert.ok(!lines.includes(`    - ${s}`), `${name}: ${s} 가 따옴표 없이 쓰였다`);
    }
  }
});

test('비밀값 경고: 변수 값 안의 사용자정보(://…:…@)를 이름과 상관없이 찾고, services 객체의 variables 도 본다(경고에 값 없음)', () => {
  const { secretVariableWarnings } = require('../plugins/team-tdd/scripts/lib/tdd-config.cjs');
  const cfg = {
    ci: { variables: { DATABASE_URL: 'postgres://app:s3cr3t@db:5432/order', PLAIN_URL: 'postgres://db:5432/order' } },
    profiles: [
      {
        name: 'backend',
        ci: {
          variables: { REPO_URL: 'https://acct:tok9@git.example.invalid/a.git', REF_URL: 'postgres://app:$CI_DB_PASSWORD@db/order' },
          services: ['postgres:16', { name: 'postgres:16', alias: 'db', variables: { POSTGRES_PASSWORD: 'pw1', SVC_URL: 'redis://u:pw2@cache:6379', POSTGRES_DB: 'order' } }],
        },
      },
    ],
  };
  const w = secretVariableWarnings(cfg).join('\n');
  for (const k of ['DATABASE_URL', 'REPO_URL', 'POSTGRES_PASSWORD', 'SVC_URL']) assert.match(w, new RegExp(`\\b${k}\\b`), k);
  for (const k of ['PLAIN_URL', 'REF_URL', 'POSTGRES_DB']) assert.doesNotMatch(w, new RegExp(`\\b${k}\\b`), k);
  assert.match(w, /services/, 'services 위치를 알려 준다');
  assert.doesNotMatch(w, /s3cr3t|tok9|pw1|pw2|acct|app:/, '경고에 값을 넣지 않는다');
});

test('services 객체의 GitHub 전용 options 는 GitLab CI 에 넣지 않고 경고한다', () => {
  const { generate, warnings } = require('../plugins/team-tdd/scripts/gen-gitlab-ci.cjs');
  const cfg = { profiles: [{ name: 'api', preset: 'java-gradle', main: ['src/main/**'], test: ['src/test/**'], ci: { services: [{ name: 'example/db:1', alias: 'db', options: '--health-cmd "x"' }] } }] };
  const yml = generate(cfg);
  assert.doesNotMatch(yml, /options|health-cmd/);
  assert.match(yml, /"alias":"db"/);
  assert.match(warnings(cfg).join('\n'), /options.*GitLab 에는 없는 키/);
});
