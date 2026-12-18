#!/usr/bin/env node
// tdd.config.json 의 프로필로 GitHub Actions 워크플로(.github/workflows/team-tdd.yml)를 만든다. GitLab 판(gen-gitlab-ci)과 같은 일을 한다.
//   - changes: PR 에서 바뀐 프로필 판정(tools/tdd/changed-profiles.cjs, 규칙은 GitLab rules:changes 와 같다)
//   - <프로필>: 빌드·테스트(PR 은 그 프로필이 바뀐 경우만, 기본 브랜치 push 는 항상). ubuntu-latest + 프로필 이미지 컨테이너
//   - test-isolation-<프로필>: PR 에서만, 그 언어 이미지에서 --profile 로 Red 확인
//   - team-tdd: 결과 모음(브랜치 보호의 필수 체크로 지정할 이름 하나)
//   - checkout 은 PR head SHA(GitLab MR 파이프라인처럼 소스 브랜치 HEAD). github.* 값은 run 안에 넣지 않고 env 로 넘긴다(명령 주입 방지).
//   - 변수: $NAME → ${{ secrets.NAME }}, $CI_PROJECT_DIR → $GITHUB_WORKSPACE(변수 설정 step), 그 밖 $CI_* 는 오류.
//   - 손으로 더할 작업은 다른 워크플로 파일에 둔다(Actions 에는 include 가 없다). 생성 작업은 tdd.config.json 의 profiles[].ci 로 바꾼다.
// 사용법: node gen-github-actions.cjs [--config tdd.config.json] [--default-branch main] > .github/workflows/team-tdd.yml
'use strict';
const fs = require('fs');
const path = require('path');
const { secretVariableWarnings } = require('./lib/tdd-config.cjs');
const { preset, isRoot, inDir, changePaths, profileCi, NODE_CHECK, DEFAULT_VARIABLES, checkVariables } = require('./lib/ci-common.cjs');

const WORKFLOW_FILE = '.github/workflows/team-tdd.yml';
const PROFILE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const RESERVED = ['changes', 'team-tdd'];
const REF_RE = /\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g;
const CHECKOUT = 'actions/checkout@v4';
const HEAD_SHA = '${{ github.event.pull_request.head.sha }}';
const BASE_REF = '${{ github.base_ref }}';
const GIT_INSTALL = 'command -v git > /dev/null || (apt-get update -qq && apt-get install -y -qq git > /dev/null)';
const NODE_INSTALL = 'command -v node > /dev/null || (apt-get update -qq && apt-get install -y -qq nodejs > /dev/null)';
// 알려진 서비스 이미지의 준비 확인(GitLab 은 서비스 포트가 열릴 때까지 기다리지만 Actions 는 health 가 있어야 기다린다)
const HEALTH = [
  [/postgres/, 'pg_isready'],
  [/mariadb/, 'healthcheck.sh --connect --innodb_initialized'],
  [/mysql/, 'mysqladmin ping -h 127.0.0.1 --silent'],
  [/redis/, 'redis-cli ping'],
];

/**
 * 변수 값을 Actions 용으로 바꾼다. { env } 는 env: 에 그대로, { shell } 은 변수 설정 step 에서 셸로 확장해 $GITHUB_ENV 에 넣는다.
 */
function mapValue(value, where) {
  const s = String(value);
  if (/\$(\{CI_PROJECT_DIR\}|CI_PROJECT_DIR\b)/.test(s)) {
    const shell = s.replace(/\$\{CI_PROJECT_DIR\}|\$CI_PROJECT_DIR\b/g, '$GITHUB_WORKSPACE');
    const other = [...shell.matchAll(REF_RE)].map((m) => m[1] || m[2]).filter((n) => n !== 'GITHUB_WORKSPACE');
    if (other.length) throw new Error(`${where}: $CI_PROJECT_DIR 과 다른 변수(${other.join(', ')})를 한 값에 함께 쓸 수 없습니다(GitHub Actions)`);
    return { shell };
  }
  const env = s.replace(REF_RE, (m, a, b) => {
    const n = a || b;
    if (/^CI_/.test(n)) throw new Error(`${where}: GitHub 에 없는 GitLab 변수 $${n} 입니다. 값을 직접 쓰거나 Actions secrets 이름으로 바꾸세요`);
    return `\${{ secrets.${n} }}`;
  });
  return { env };
}

/** 변수 객체 → { env: {}, shell: [[이름, 값]] } */
function mapVars(vars, where) {
  const out = { env: {}, shell: [] };
  for (const [k, v] of Object.entries(vars || {})) {
    const m = mapValue(v, `${where}.${k}`);
    if (m.shell !== undefined) out.shell.push([k, m.shell]);
    else out.env[k] = m.env;
  }
  return out;
}

/** 변수 설정 step: 셸로 확장한 값을 $GITHUB_ENV 에 쓴다 */
function setEnvStep(pairs) {
  if (!pairs.length) return [];
  const esc = (v) => v.replace(/["\\`]/g, '\\$&');
  return [{ name: '변수 설정', run: pairs.map(([k, v]) => `echo "${k}=${esc(v)}" >> "$GITHUB_ENV"`).join('\n') }];
}

/** GitLab 서비스 이미지 → 호스트 이름(GitLab 규칙: 태그를 빼고 / 를 - 로) */
function serviceKey(image) {
  return String(image).replace(/@.*$/, '').replace(/:[^/]*$/, '').replace(/\//g, '-');
}

function services(profile, profileUserVars, topUserVars = {}) {
  const list = profileCi(profile).services || [];
  if (!list.length) return undefined;
  const out = {};
  list.forEach((sv, i) => {
    const where = `tdd.config.json 의 ${profile.name} 의 ci.services[${i}]`;
    const obj = typeof sv === 'string' ? { name: sv } : sv;
    for (const k of ['command', 'entrypoint']) if (obj[k] !== undefined) throw new Error(`${where}: services 의 ${k} 는 GitHub Actions 에 대응이 없습니다`);
    const key = obj.alias || serviceKey(obj.name);
    if (!PROFILE_NAME_RE.test(key)) throw new Error(`${where}: 서비스 이름 "${key}" 를 GitHub Actions 서비스 키로 쓸 수 없습니다. { "name": "${obj.name}", "alias": "<영문 이름>" } 처럼 alias 를 주세요`);
    if (out[key]) throw new Error(`${where}: 서비스 키 "${key}" 가 겹칩니다. alias 를 주세요`);
    const own = mapVars(obj.variables, `${where}.variables`);
    if (own.shell.length) throw new Error(`${where}.variables: 서비스 변수에는 $CI_PROJECT_DIR 을 쓸 수 없습니다`);
    const env = { ...topUserVars, ...profileUserVars, ...own.env };
    let options = obj.options;
    if (options === undefined) {
      const base = serviceKey(obj.name).split('-').pop();
      const h = HEALTH.find(([re]) => re.test(base));
      if (h) options = `--health-cmd "${h[1]}" --health-interval 5s --health-timeout 5s --health-retries 20`;
    }
    out[key] = { image: obj.name, ...(Object.keys(env).length ? { env } : {}), ...(options ? { options } : {}) };
  });
  return out;
}

function cacheWith(profile, ci) {
  if (!ci.cachePaths || !ci.cachePaths.length) return null;
  const keyFiles = (ci.cacheKeyFiles || []).map((f) => inDir(profile.dir, f));
  // 키 파일이 없으면 실행마다 새 키로 저장하고 restore-keys 로 가장 최근 캐시를 복원한다(고정 키는 처음 캐시가 갱신되지 않는다)
  return keyFiles.length
    ? { path: ci.cachePaths.map((p) => inDir(profile.dir, p)).join('\n'), key: `${profile.name}-\${{ hashFiles(${keyFiles.map((f) => `'${f}'`).join(', ')}) }}`, 'restore-keys': `${profile.name}-` }
    : { path: ci.cachePaths.map((p) => inDir(profile.dir, p)).join('\n'), key: `${profile.name}-deps-\${{ github.run_id }}`, 'restore-keys': `${profile.name}-deps-` };
}

const wd = (profile) => (isRoot(profile.dir) ? {} : { 'working-directory': profile.dir });

/** 프로필 공통: 이미지·서비스·변수 */
function profileParts(profile, top) {
  const p = preset(profile.preset);
  const ci = p.ci || {};
  const presetVars = {};
  for (const [k, v] of Object.entries(ci.variables || {})) presetVars[k] = String(v).replace('$CI_PROJECT_DIR/', `$CI_PROJECT_DIR/${inDir(profile.dir, '')}`.replace(/\/\/$/, '/'));
  const where = `tdd.config.json 의 ${profile.name} 의 ci.variables`;
  const user = mapVars(profileCi(profile).variables, where);
  const pre = mapVars(presetVars, `프리셋 ${profile.preset} 의 ci.variables`);
  const env = { ...pre.env, ...user.env };
  const shellNames = new Set(user.shell.map(([k]) => k));
  const shell = [...top.shell, ...pre.shell.filter(([k]) => !(k in user.env) && !shellNames.has(k)), ...user.shell];
  return { p, ci, env, shell, services: services(profile, user.env, top.userEnv) };
}

function buildJob(profile, top, lfs) {
  const { p, ci, env, shell, services: svc } = profileParts(profile, top);
  const cache = cacheWith(profile, ci);
  const steps = [
    { name: 'git 준비', run: GIT_INSTALL },
    { uses: CHECKOUT, with: { ref: '${{ github.event.pull_request.head.sha || github.sha }}', lfs, 'persist-credentials': false } },
    ...setEnvStep(shell),
    ...(cache ? [{ uses: 'actions/cache@v4', with: cache }] : []),
    ...(ci.setup || []).map((s) => ({ name: 'setup', run: s, ...wd(profile) })),
    ...(profileCi(profile).scriptBefore || []).map((s) => ({ run: s, ...wd(profile) })),
    { name: '빌드·테스트', run: profile.buildCommand || p.buildCommand, ...wd(profile) },
    ...(profileCi(profile).scriptAfter || []).map((s) => ({ run: s, ...wd(profile) })),
  ];
  if (ci.junitReports) {
    // 결과 파일 이름에 한글 등 비 ASCII 가 있으면 업로드가 실패할 수 있어 영문 이름으로 복사한다(GitLab 판과 같다)
    steps.push(
      {
        name: '테스트 결과 모으기',
        if: '${{ always() }}',
        run: ['mkdir -p .junit', 'i=0', `for f in ${inDir(profile.dir, ci.junitReports)}; do`, '  [ -e "$f" ] || continue', '  i=$((i+1))', `  cp "$f" ".junit/${profile.name}-$i.xml"`, 'done'].join('\n'),
      },
      { name: '테스트 결과 올리기', if: '${{ always() }}', uses: 'actions/upload-artifact@v4', with: { name: `junit-${profile.name}`, path: '.junit/', 'if-no-files-found': 'ignore' } },
    );
  }
  return {
    needs: ['changes'],
    // !cancelled(): changes 가 건너뛰어진 push 에서도 돌고, 실행이 취소되면 돌지 않는다(always() 는 취소돼도 돈다)
    if: `\${{ !cancelled() && (github.event_name == 'push' || needs.changes.outputs.${profile.name} == 'true') }}`,
    'runs-on': 'ubuntu-latest',
    container: { image: profile.ciImage || ci.image },
    ...(svc ? { services: svc } : {}),
    ...(Object.keys(env).length ? { env } : {}),
    steps,
  };
}

function isolationJob(profile, top, lfs) {
  const { ci, env, shell, services: svc } = profileParts(profile, top);
  const pci = profileCi(profile);
  const cache = cacheWith(profile, ci);
  const check = `node tools/tdd/check-test-isolation.cjs "origin/$BASE_REF" --profile ${profile.name}`;
  // Actions 에는 종료 코드별 허용이 없다(continue-on-error 는 FAIL 까지 통과시킨다). 종료 2(환경 오류)만 경고로 넘긴다.
  const run = pci.isolationAllowEnvError
    ? `code=0; ${check} || code=$?; if [ "$code" = 2 ]; then echo "::warning::격리 검사 환경 오류(종료 2)를 isolationAllowEnvError 로 넘겼습니다. 로컬 Red 결과를 PR 설명에 붙이세요"; exit 0; fi; exit $code`
    : check;
  return {
    if: "${{ github.event_name == 'pull_request' }}",
    'runs-on': 'ubuntu-latest',
    container: { image: pci.isolationImage || profile.ciImage || ci.image },
    ...(svc ? { services: svc } : {}),
    env: { ...env, BASE_REF },
    steps: [
      { name: 'git 준비', run: GIT_INSTALL },
      { name: 'node 준비', run: NODE_INSTALL },
      { uses: CHECKOUT, with: { ref: HEAD_SHA, 'fetch-depth': 0, lfs } },
      { name: 'Node 버전 확인', run: NODE_CHECK },
      { run: 'git config --global --add safe.directory "$GITHUB_WORKSPACE"' },
      { run: 'git fetch -q origin "$BASE_REF"' },
      ...setEnvStep(shell),
      ...(cache ? [{ uses: 'actions/cache/restore@v4', with: cache }] : []),
      ...(ci.setup || []).map((s) => ({ name: 'setup', run: s, ...wd(profile) })),
      ...(pci.scriptBefore || []).map((s) => ({ run: s })),
      { name: '테스트 격리 검사', run },
      ...(pci.scriptAfter || []).map((s) => ({ run: s })),
    ],
  };
}

/** 워크플로 객체 */
function build(config, opts = {}) {
  const defaultBranch = opts.defaultBranch || 'main';
  const profiles = config.profiles.map((p) => ({ dir: '.', ...p }));
  for (const p of profiles) {
    if (!PROFILE_NAME_RE.test(p.name || '') || RESERVED.includes(p.name))
      throw new Error(`프로필 이름 "${p.name}" 은 GitHub Actions job 이름 형식(영문·숫자·_·-, 영문이나 _ 로 시작, ${RESERVED.join('·')} 제외)이어야 합니다`);
    preset(p.preset);
    profileCi(p);
  }
  const topVars = { ...DEFAULT_VARIABLES, ...checkVariables(config.ci && config.ci.variables) };
  const top = mapVars(topVars, 'tdd.config.json 의 ci.variables');
  // 서비스 컨테이너에 넘길 최상위 변수: 사용자가 준 ci.variables 만(기본 변수·$CI_PROJECT_DIR 쓰는 값 제외)
  const userTop = (config.ci && config.ci.variables) || {};
  top.userEnv = Object.fromEntries(Object.entries(top.env).filter(([k]) => k in userTop));
  const roots = profiles.filter((p) => isRoot(p.dir)).map((p) => p.name);
  const lfs = String(topVars.GIT_LFS_SKIP_SMUDGE) === '0';
  const paths = {};
  for (const p of profiles) paths[p.name] = changePaths(p, preset(p.preset).ci || {}, WORKFLOW_FILE);
  const jobs = {
    changes: {
      if: "${{ github.event_name == 'pull_request' }}",
      'runs-on': 'ubuntu-latest',
      outputs: Object.fromEntries(profiles.map((p) => [p.name, `\${{ steps.changes.outputs.${p.name} }}`])),
      steps: [
        { uses: CHECKOUT, with: { ref: HEAD_SHA, 'fetch-depth': 0, lfs } },
        { id: 'changes', name: '바뀐 프로필', env: { BASE_REF, TDD_CHANGE_PATHS: JSON.stringify(paths), ...(roots.length ? { TDD_ROOT_PROFILES: JSON.stringify(roots) } : {}) }, run: 'node tools/tdd/changed-profiles.cjs "origin/$BASE_REF"' },
      ],
    },
  };
  for (const p of profiles) jobs[p.name] = buildJob(p, top, lfs);
  for (const p of profiles) jobs[`test-isolation-${p.name}`] = isolationJob(p, top, lfs);
  jobs['team-tdd'] = {
    if: '${{ always() }}',
    needs: Object.keys(jobs),
    'runs-on': 'ubuntu-latest',
    steps: [
      {
        name: '결과 확인',
        env: { NEEDS: '${{ toJSON(needs) }}' },
        run: `node -e "const n = JSON.parse(process.env.NEEDS); const bad = Object.entries(n).filter(([, v]) => v.result === 'failure' || v.result === 'cancelled'); for (const [k, v] of bad) console.log('::error::' + k + ' ' + v.result); process.exit(bad.length ? 1 : 0)"`,
      },
    ],
  };
  return {
    name: 'team-tdd',
    on: { pull_request: {}, push: { branches: [defaultBranch] } },
    permissions: { contents: 'read' },
    concurrency: { group: 'team-tdd-${{ github.event.pull_request.number || github.ref }}', 'cancel-in-progress': true },
    env: top.env,
    jobs,
  };
}

// ---------- YAML 출력(블록 형식, 문자열은 모두 JSON 따옴표 문자열 — 콜론·#·* 가 든 명령도 그대로) ----------
const BARE_KEY = /^[A-Za-z_][A-Za-z0-9_.\/-]*$/;
const keyText = (k) => (BARE_KEY.test(k) ? k : JSON.stringify(k));
const scalarText = (v) => (typeof v === 'boolean' || typeof v === 'number' ? String(v) : JSON.stringify(String(v)));
const defined = (o) => Object.entries(o).filter(([, v]) => v !== undefined);

function emitMap(o, ind) {
  const pad = ' '.repeat(ind);
  const out = [];
  for (const [k, v] of defined(o)) {
    if (Array.isArray(v)) {
      if (!v.length) out.push(`${pad}${keyText(k)}: []`);
      else out.push(`${pad}${keyText(k)}:`, ...emitSeq(v, ind + 2));
    } else if (v && typeof v === 'object') {
      if (!defined(v).length) out.push(`${pad}${keyText(k)}: {}`);
      else out.push(`${pad}${keyText(k)}:`, ...emitMap(v, ind + 2));
    } else out.push(`${pad}${keyText(k)}: ${scalarText(v)}`);
  }
  return out;
}

function emitSeq(a, ind) {
  const pad = ' '.repeat(ind);
  const out = [];
  for (const v of a) {
    if (Array.isArray(v)) throw new Error('중첩 배열은 쓰지 않는다');
    if (v && typeof v === 'object') {
      const lines = emitMap(v, ind + 2);
      if (!lines.length) out.push(`${pad}- {}`);
      else {
        lines[0] = `${pad}- ${lines[0].slice(ind + 2)}`;
        out.push(...lines);
      }
    } else out.push(`${pad}- ${scalarText(v)}`);
  }
  return out;
}

/** 워크플로 YAML 문자열 */
function generate(config, opts = {}) {
  const wf = build(config, opts);
  return [
    '# GitHub Actions - team-tdd 표준으로 생성했다(gen-github-actions). 프로필·명령은 tdd.config.json 에 있다.',
    '# PR: 바뀐 프로필의 빌드·테스트 + 프로필별 테스트 격리 검사 + 결과 모음(team-tdd). 기본 브랜치 push: 모든 빌드·테스트.',
    '# 손으로 더할 작업은 다른 워크플로 파일에 둔다. 작업별 services·variables·스크립트 앞뒤는 tdd.config.json 의 profiles[].ci 로 준다(재생성해도 남는다).',
    '# 브랜치 보호의 필수 체크는 team-tdd 하나로 지정한다.',
    ...emitMap(wf, 0),
    '',
  ].join('\n');
}

/** 생성기가 내는 경고(비밀값은 Actions secrets 문구) */
function warnings(config) {
  return secretVariableWarnings({ ...config, platform: 'github' });
}

module.exports = { build, generate, warnings, WORKFLOW_FILE, mapValue, serviceKey };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const file = opt('--config') || path.join(process.cwd(), 'tdd.config.json');
  try {
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    const yaml = generate(config, { defaultBranch: opt('--default-branch') });
    for (const w of warnings(config)) console.error('WARN: ' + w);
    process.stdout.write(yaml);
  } catch (e) {
    console.error('ERROR: ' + e.message);
    process.exit(1);
  }
}
