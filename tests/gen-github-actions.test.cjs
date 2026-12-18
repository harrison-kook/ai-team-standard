// GitHub Actions 생성기 테스트: 생성 YAML 을 작은 파서(이 생성기가 쓰는 부분집합: 블록 매핑·시퀀스, 따옴표 문자열)로 되읽어 구조를 본다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const GEN = path.resolve(__dirname, '../plugins/team-tdd/scripts/gen-github-actions.cjs');
const { build, generate, warnings, WORKFLOW_FILE } = require(GEN);
const { changePaths, preset, NODE_CHECK } = require('../plugins/team-tdd/scripts/lib/ci-common.cjs');

// ---------- 생성기가 쓰는 YAML 부분집합 파서 ----------
function parseYaml(text) {
  const lines = text.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l));
  let i = 0;
  const indentOf = (l) => /^ */.exec(l)[0].length;
  const strEnd = (t) => {
    for (let k = 1; k < t.length; k++) {
      if (t[k] === '\\') k++;
      else if (t[k] === '"') return k + 1;
    }
    throw new Error('닫히지 않은 문자열: ' + t);
  };
  const scalar = (s) => {
    s = s.trim();
    if (s === '{}') return {};
    if (s === '[]') return [];
    if (s.startsWith('"')) {
      assert.equal(strEnd(s), s.length, '문자열 뒤에 남은 글자: ' + s);
      return JSON.parse(s);
    }
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (/^-?\d+$/.test(s)) return Number(s);
    throw new Error('따옴표 없는 스칼라: ' + s);
  };
  const isKV = (t) => (t.startsWith('"') ? t.slice(strEnd(t)).startsWith(':') : /^[A-Za-z0-9_.\/-]+:( |$)/.test(t));
  const splitKV = (t) => {
    let k;
    let rest;
    if (t.startsWith('"')) {
      const e = strEnd(t);
      k = JSON.parse(t.slice(0, e));
      rest = t.slice(e);
    } else {
      k = /^[^:]+/.exec(t)[0];
      rest = t.slice(k.length);
    }
    return [k, rest.slice(1).trim()];
  };
  function block() {
    const ind = indentOf(lines[i]);
    return lines[i].slice(ind).startsWith('- ') ? seq(ind) : map(ind);
  }
  function map(ind) {
    const o = {};
    while (i < lines.length && indentOf(lines[i]) === ind && !lines[i].slice(ind).startsWith('- ')) {
      const [k, rest] = splitKV(lines[i].slice(ind));
      assert.ok(!(k in o), '같은 키 두 번: ' + k);
      i++;
      o[k] = rest === '' ? block() : scalar(rest);
    }
    return o;
  }
  function seq(ind) {
    const a = [];
    while (i < lines.length && indentOf(lines[i]) === ind && lines[i].slice(ind).startsWith('- ')) {
      const t = lines[i].slice(ind + 2);
      if (isKV(t)) {
        lines[i] = ' '.repeat(ind + 2) + t;
        a.push(map(ind + 2));
      } else {
        i++;
        a.push(scalar(t));
      }
    }
    return a;
  }
  const out = map(0);
  assert.equal(i, lines.length, '읽지 못한 줄: ' + lines[i]);
  return out;
}

// ---------- 표본 ----------
const backend = {
  name: 'backend',
  preset: 'java-maven',
  dir: 'backend',
  main: ['backend/src/main/**'],
  test: ['backend/src/test/**'],
  buildCommand: './mvnw -q verify',
  ci: {
    services: ['postgres:16', { name: 'bitnami/redis:7', variables: { REDIS_FLAG: 'yes' } }, { name: 'example/thing:1', alias: 'cache', options: '--health-cmd "thing-ready" --health-interval 5s' }],
    variables: { POSTGRES_PASSWORD: '$DB_PASSWORD', DB_URL: 'postgres://app:$DB_PASSWORD@postgres/app', PLAIN: 'x' },
    scriptBefore: ['echo "a: b" # 주석 아님', "printf '%s' '*'"],
    scriptAfter: ['echo done: `date`'],
    isolationImage: 'example/jdk-node:21',
  },
};
const web = { name: 'web', preset: 'js-vitest', dir: 'web', main: ['web/src/**'], test: ['web/**/*.test.*'] };
const CONFIG = { platform: 'github', profiles: [backend, web], ci: { variables: { TZ: 'Asia/Seoul', API_TOKEN: '$API_TOKEN' } } };

const wf = (config = CONFIG, opts = { defaultBranch: 'main' }) => parseYaml(generate(config, opts));
const allRuns = (w) => Object.values(w.jobs).flatMap((j) => (j.steps || []).map((s) => s.run).filter(Boolean));
const stepWith = (job, pred) => job.steps.find(pred);

test('워크플로 파일 이름과 생성 YAML 을 되읽은 구조가 build() 객체와 같다', () => {
  assert.equal(WORKFLOW_FILE, '.github/workflows/team-tdd.yml');
  assert.deepEqual(wf(), JSON.parse(JSON.stringify(build(CONFIG, { defaultBranch: 'main' }))));
});

test('트리거·권한·동시 실행: PR 전체, 기본 브랜치 push(--default-branch), contents read', () => {
  const w = wf();
  assert.deepEqual(w.on.pull_request, {});
  assert.deepEqual(w.on.push.branches, ['main']);
  assert.deepEqual(wf(CONFIG, { defaultBranch: 'master' }).on.push.branches, ['master']);
  assert.deepEqual(wf(CONFIG, {}).on.push.branches, ['main'], '기본값 main');
  assert.equal(w.permissions.contents, 'read');
  assert.match(w.concurrency.group, /github\.event\.pull_request\.number \|\| github\.ref/);
  assert.equal(w.concurrency['cancel-in-progress'], true);
});

test('워크플로 env: GIT_LFS_SKIP_SMUDGE "1" + ci.variables, $NAME 은 secrets 로', () => {
  const env = wf().env;
  assert.equal(env.GIT_LFS_SKIP_SMUDGE, '1');
  assert.equal(env.TZ, 'Asia/Seoul');
  assert.equal(env.API_TOKEN, '${{ secrets.API_TOKEN }}');
});

test('job 목록: changes, 프로필, test-isolation-<프로필>, 결과 모음 team-tdd', () => {
  assert.deepEqual(Object.keys(wf().jobs).sort(), ['backend', 'changes', 'team-tdd', 'test-isolation-backend', 'test-isolation-web', 'web'].sort());
});

test('changes job: PR 에서만, 바뀐 경로 규칙(GitLab rules:changes 와 같음)을 env 로 넘겨 changed-profiles 를 돌리고 output 으로 낸다', () => {
  const j = wf().jobs.changes;
  assert.match(j.if, /github\.event_name == 'pull_request'/);
  assert.equal(j['runs-on'], 'ubuntu-latest');
  const co = stepWith(j, (s) => s.uses === 'actions/checkout@v4');
  assert.equal(co.with['fetch-depth'], 0);
  assert.equal(co.with.ref, '${{ github.event.pull_request.head.sha }}');
  const run = stepWith(j, (s) => s.id === 'changes');
  assert.equal(run.run, 'node tools/tdd/changed-profiles.cjs "origin/$BASE_REF"');
  assert.equal(run.env.BASE_REF, '${{ github.base_ref }}');
  const paths = JSON.parse(run.env.TDD_CHANGE_PATHS);
  for (const p of [backend, web]) assert.deepEqual(paths[p.name], changePaths({ dir: '.', ...p }, preset(p.preset).ci, WORKFLOW_FILE));
  assert.ok(paths.backend.includes('.github/workflows/team-tdd.yml'));
  assert.equal(j.outputs.backend, '${{ steps.changes.outputs.backend }}');
  assert.equal(j.outputs.web, '${{ steps.changes.outputs.web }}');
});

test('빌드 job: push 는 항상·PR 은 바뀐 경우만, 프로필 이미지 컨테이너, git 준비가 checkout 앞, head SHA·lfs false, 폴더에서 setup·앞뒤 스크립트·buildCommand', () => {
  const j = wf().jobs.backend;
  assert.deepEqual(j.needs, ['changes']);
  assert.match(j.if, /!cancelled\(\)/, '취소되면 돌지 않는다(QA S4)');
  assert.match(j.if, /github\.event_name == 'push'/);
  assert.match(j.if, /needs\.changes\.outputs\.backend == 'true'/);
  assert.equal(j['runs-on'], 'ubuntu-latest');
  assert.equal(j.container.image, 'eclipse-temurin:21-jdk');
  const iGit = j.steps.findIndex((s) => s.run && /command -v git/.test(s.run));
  const iCo = j.steps.findIndex((s) => s.uses === 'actions/checkout@v4');
  assert.ok(iGit >= 0 && iGit < iCo, 'git 준비가 checkout 앞');
  const co = j.steps[iCo];
  assert.equal(co.with.ref, '${{ github.event.pull_request.head.sha || github.sha }}');
  assert.equal(co.with.lfs, false);
  const runs = j.steps.filter((s) => s.run).map((s) => s.run);
  const iBefore = runs.indexOf(backend.ci.scriptBefore[0]);
  const iBuild = runs.indexOf('./mvnw -q verify');
  const iAfter = runs.indexOf(backend.ci.scriptAfter[0]);
  assert.ok(iBefore >= 0 && iBefore < iBuild && iBuild < iAfter, '앞 스크립트 → 빌드 → 뒤 스크립트, 원래 문자열 그대로');
  assert.ok(runs.includes(backend.ci.scriptBefore[1]));
  const buildStep = stepWith(j, (s) => s.run === './mvnw -q verify');
  assert.equal(buildStep['working-directory'], 'backend');
  const w = wf().jobs.web;
  assert.equal(w.container.image, 'node:22');
  assert.equal(stepWith(w, (s) => s.run === 'npm ci --no-audit --no-fund')['working-directory'], 'web');
});

test('ciImage 가 있으면 프리셋 이미지 대신 쓴다', () => {
  const cfg = { ...CONFIG, profiles: [{ ...web, ciImage: 'node:24' }] };
  assert.equal(wf(cfg).jobs.web.container.image, 'node:24');
});

test('변수: $CI_PROJECT_DIR 은 변수 설정 step 에서 $GITHUB_WORKSPACE(프로필 폴더 보정)로 $GITHUB_ENV 에, 프로필 변수의 $NAME 은 secrets', () => {
  const j = wf().jobs.backend;
  const set = stepWith(j, (s) => s.run && s.run.includes('$GITHUB_ENV'));
  assert.ok(set, '변수 설정 step');
  assert.ok(set.run.includes('MAVEN_OPTS=-Dmaven.repo.local=$GITHUB_WORKSPACE/backend/.m2/repository'), set.run);
  assert.ok(!set.run.includes('CI_PROJECT_DIR'));
  assert.equal(j.env.POSTGRES_PASSWORD, '${{ secrets.DB_PASSWORD }}');
  assert.equal(j.env.DB_URL, 'postgres://app:${{ secrets.DB_PASSWORD }}@postgres/app');
  assert.equal(j.env.PLAIN, 'x');
  assert.equal(j.env.MAVEN_OPTS, undefined, '$CI_PROJECT_DIR 값은 env 에 그대로 넣지 않는다');
});

test('변수: 그 밖의 $CI_* 는 GitHub 에 없는 GitLab 변수라 생성 오류', () => {
  const cfg = { profiles: [{ ...web, ci: { variables: { SHA: '$CI_COMMIT_SHA' } } }] };
  assert.throws(() => generate(cfg), /GitHub 에 없는 GitLab 변수.*CI_COMMIT_SHA/);
  assert.throws(() => generate({ profiles: [web], ci: { variables: { X: 'a-${CI_JOB_ID}' } } }), /CI_JOB_ID/);
});

test('캐시: 빌드는 actions/cache@v4(경로·key 는 프로필 폴더 기준), 격리는 actions/cache/restore@v4', () => {
  const w = wf();
  const c = stepWith(w.jobs.backend, (s) => s.uses === 'actions/cache@v4');
  assert.match(String(c.with.path), /backend\/\.m2\/repository\//);
  assert.match(c.with.key, /^backend-\$\{\{ hashFiles\('backend\/pom\.xml'\) \}\}$/);
  assert.ok(stepWith(w.jobs['test-isolation-backend'], (s) => s.uses === 'actions/cache/restore@v4'));
});

test('JUnit 결과: junitReports 가 있으면 if always() 로 영문 이름 복사 뒤 upload-artifact@v4', () => {
  const j = wf().jobs.backend;
  const up = stepWith(j, (s) => s.uses === 'actions/upload-artifact@v4');
  assert.ok(up);
  assert.equal(up.if, '${{ always() }}');
  const copy = stepWith(j, (s) => s.run && s.run.includes('backend/target/surefire-reports/TEST-*.xml'));
  assert.ok(copy && copy.if === '${{ always() }}');
  assert.equal(stepWith(wf().jobs.web, (s) => s.uses === 'actions/upload-artifact@v4'), undefined, 'junitReports 없으면 없음');
});

test('격리 job: PR 에서만, isolationImage, fetch-depth 0·head SHA, Node 확인·safe.directory·기준 fetch, --profile 로 격리 검사, BASE_REF 는 env', () => {
  const j = wf().jobs['test-isolation-backend'];
  assert.match(j.if, /github\.event_name == 'pull_request'/);
  assert.equal(j.container.image, 'example/jdk-node:21');
  assert.equal(wf().jobs['test-isolation-web'].container.image, 'node:22');
  const co = stepWith(j, (s) => s.uses === 'actions/checkout@v4');
  assert.equal(co.with['fetch-depth'], 0);
  assert.equal(co.with.ref, '${{ github.event.pull_request.head.sha }}');
  assert.equal(co.with.lfs, false);
  const runs = j.steps.filter((s) => s.run).map((s) => s.run);
  assert.ok(runs.some((r) => r.includes('command -v node')));
  assert.ok(runs.includes(NODE_CHECK));
  assert.ok(runs.includes('git config --global --add safe.directory "$GITHUB_WORKSPACE"'));
  assert.ok(runs.includes('git fetch -q origin "$BASE_REF"'));
  assert.ok(runs.includes('node tools/tdd/check-test-isolation.cjs "origin/$BASE_REF" --profile backend'));
  assert.equal(j.env.BASE_REF, '${{ github.base_ref }}');
  assert.ok(runs.includes(backend.ci.scriptBefore[0]));
});

test('isolationAllowEnvError: 종료 2 만 경고 주석과 함께 통과로 감싼다', () => {
  const plain = wf().jobs['test-isolation-web'].steps.map((s) => s.run).filter(Boolean);
  assert.ok(plain.includes('node tools/tdd/check-test-isolation.cjs "origin/$BASE_REF" --profile web'));
  const cfg = { profiles: [{ ...web, ci: { isolationAllowEnvError: true } }] };
  const runs = wf(cfg).jobs['test-isolation-web'].steps.map((s) => s.run).filter(Boolean);
  const r = runs.find((x) => x.includes('check-test-isolation.cjs'));
  assert.match(r, /code=\$\?/);
  assert.match(r, /"\$code" = 2/);
  assert.match(r, /::warning::/);
  assert.match(r, /exit \$code/);
});

test('명령 주입 방지: run 안에 github.base_ref·head_ref·PR 제목 식이 없다', () => {
  for (const r of allRuns(wf())) assert.doesNotMatch(r, /\$\{\{\s*github\.(base_ref|head_ref|event\.pull_request\.(title|body))/, r);
});

test('LFS: ci.variables.GIT_LFS_SKIP_SMUDGE 가 "0" 이면 checkout lfs: true', () => {
  const w = wf({ profiles: [web], ci: { variables: { GIT_LFS_SKIP_SMUDGE: '0' } } });
  for (const j of Object.values(w.jobs)) for (const s of j.steps || []) if (s.uses === 'actions/checkout@v4') assert.equal(s.with.lfs, true);
});

test('services: 키는 GitLab 호스트 이름 또는 alias, 알려진 이미지는 health-cmd, options 그대로, env 에 서비스 변수와 프로필 변수(프리셋·$CI_PROJECT_DIR 제외)', () => {
  const s = wf().jobs.backend.services;
  assert.deepEqual(Object.keys(s).sort(), ['bitnami-redis', 'cache', 'postgres']);
  assert.equal(s.postgres.image, 'postgres:16');
  assert.match(s.postgres.options, /--health-cmd/);
  assert.match(s.postgres.options, /pg_isready/);
  assert.equal(s.postgres.env.POSTGRES_PASSWORD, '${{ secrets.DB_PASSWORD }}');
  assert.equal(s.postgres.env.MAVEN_OPTS, undefined);
  assert.equal(s['bitnami-redis'].env.REDIS_FLAG, 'yes');
  assert.match(s['bitnami-redis'].options, /redis-cli/);
  assert.equal(s.cache.image, 'example/thing:1');
  assert.equal(s.cache.options, '--health-cmd "thing-ready" --health-interval 5s');
  assert.deepEqual(wf().jobs['test-isolation-backend'].services, s, '격리 job 도 같은 services');
});

test('services: 키에 . 이 들어가면 alias 를 달라는 오류, command·entrypoint 는 GitHub 에서 오류', () => {
  const withSvc = (svc) => ({ profiles: [{ ...web, ci: { services: [svc] } }] });
  assert.throws(() => generate(withSvc('mcr.microsoft.com/mssql/server:2022')), /alias/);
  assert.doesNotThrow(() => generate(withSvc({ name: 'mcr.microsoft.com/mssql/server:2022', alias: 'mssql' })));
  assert.throws(() => generate(withSvc({ name: 'postgres:16', command: ['postgres', '-c', 'x=1'] })), /command/);
  assert.throws(() => generate(withSvc({ name: 'postgres:16', entrypoint: ['sh'] })), /entrypoint/);
});

test('프로필 이름이 job id 형식이 아니면 생성 오류', () => {
  assert.throws(() => generate({ profiles: [{ ...web, name: 'my.app' }] }), /프로필 이름/);
  assert.doesNotThrow(() => generate({ profiles: [{ ...web, name: 'my-app_2' }] }));
});

test('결과 모음 team-tdd: 늘 돌고 모든 job 을 기다리며 실패·취소가 있으면 실패', () => {
  const j = wf().jobs['team-tdd'];
  assert.equal(j.if, '${{ always() }}');
  assert.deepEqual([...j.needs].sort(), ['backend', 'changes', 'test-isolation-backend', 'test-isolation-web', 'web'].sort());
  assert.equal(j.steps[0].env.NEEDS, '${{ toJSON(needs) }}');
  assert.match(j.steps[0].run, /failure/);
  assert.match(j.steps[0].run, /cancelled/);
});

test('warnings: 비밀값 경고는 Actions secrets 문구', () => {
  const w = warnings({ platform: 'github', profiles: [{ ...web, ci: { variables: { DB_PASSWORD: 'plain' } } }] }).join('\n');
  assert.match(w, /DB_PASSWORD/);
  assert.match(w, /Actions secrets/);
});

test('명령줄: --config·--default-branch 로 워크플로를 출력한다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gha-'));
  const file = path.join(dir, 'tdd.config.json');
  fs.writeFileSync(file, JSON.stringify(CONFIG));
  const r = spawnSync(process.execPath, [GEN, '--config', file, '--default-branch', 'develop'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(parseYaml(r.stdout).on.push.branches, ['develop']);
  fs.writeFileSync(file, JSON.stringify({ profiles: [{ ...web, ci: { variables: { X: '$CI_COMMIT_SHA' } } }] }));
  const bad = spawnSync(process.execPath, [GEN, '--config', file], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /ERROR: .*CI_COMMIT_SHA/);
});

// ---------- v0.9.0 QA: 취소(S4), 최상위 변수의 서비스 전달(S5), 루트 프로필(S6), 캐시 키(N1), persist-credentials(N2) ----------

test('빌드 job 조건은 !cancelled() — always() 를 쓰지 않아 취소된 실행에서 돌지 않는다, 결과 모음 team-tdd 만 always()', () => {
  const w = wf();
  for (const p of ['backend', 'web']) {
    assert.match(w.jobs[p].if, /^\$\{\{ !cancelled\(\) && \(github\.event_name == 'push' \|\| needs\.changes\.outputs\.[a-z]+ == 'true'\) \}\}$/);
    assert.doesNotMatch(w.jobs[p].if, /always\(\)/);
  }
  assert.equal(w.jobs['team-tdd'].if, '${{ always() }}');
});

test('services env: 최상위 ci.variables 도 넣고 우선순위는 서비스 > 프로필 > 최상위(기본 변수 GIT_LFS_SKIP_SMUDGE 는 넣지 않는다)', () => {
  const s = wf().jobs.backend.services;
  assert.equal(s.postgres.env.TZ, 'Asia/Seoul');
  assert.equal(s.postgres.env.API_TOKEN, '${{ secrets.API_TOKEN }}');
  assert.equal(s.postgres.env.GIT_LFS_SKIP_SMUDGE, undefined);
  const cfg = {
    platform: 'github',
    ci: { variables: { SAME: 'top', TOPONLY: 't' } },
    profiles: [{ ...backend, ci: { services: [{ name: 'postgres:16', variables: { SAME: 'service' } }, 'redis:7'], variables: { SAME: 'profile' } } }],
  };
  const sv = wf(cfg).jobs.backend.services;
  assert.equal(sv.postgres.env.SAME, 'service');
  assert.equal(sv.redis.env.SAME, 'profile');
  assert.equal(sv.redis.env.TOPONLY, 't');
});

test('changes job: 루트 프로필(dir ".")이 있으면 TDD_ROOT_PROFILES 로 이름을 넘긴다(어느 프로필에도 안 드는 파일은 루트 프로필 변경)', () => {
  const root = { name: 'app', preset: 'js-vitest', main: ['src/**'], test: ['src/**/*.test.*'] };
  const w = wf({ platform: 'github', profiles: [root, web] });
  const step = stepWith(w.jobs.changes, (s) => s.id === 'changes');
  assert.deepEqual(JSON.parse(step.env.TDD_ROOT_PROFILES), ['app']);
  const noRoot = stepWith(wf().jobs.changes, (s) => s.id === 'changes');
  assert.equal(noRoot.env.TDD_ROOT_PROFILES, undefined);
});

test('캐시: 키 파일이 있으면 restore-keys 로 앞부분 복원, 키 파일이 없으면 실행마다 새 키(github.run_id) + restore-keys', () => {
  const c = stepWith(wf().jobs.backend, (s) => s.uses === 'actions/cache@v4');
  assert.equal(c.with['restore-keys'], 'backend-');
  const api = { name: 'api', preset: 'dotnet', dir: 'api', main: ['api/src/**'], test: ['api/tests/**'] };
  const d = stepWith(wf({ platform: 'github', profiles: [api] }).jobs.api, (s) => s.uses === 'actions/cache@v4');
  assert.equal(d.with.key, 'api-deps-${{ github.run_id }}');
  assert.equal(d.with['restore-keys'], 'api-deps-');
});

test('빌드 job checkout 은 persist-credentials: false, 격리 job(기준 fetch 가 필요)은 그대로', () => {
  const w = wf();
  assert.equal(stepWith(w.jobs.backend, (s) => s.uses === 'actions/checkout@v4').with['persist-credentials'], false);
  assert.equal(stepWith(w.jobs['test-isolation-backend'], (s) => s.uses === 'actions/checkout@v4').with['persist-credentials'], undefined);
});
