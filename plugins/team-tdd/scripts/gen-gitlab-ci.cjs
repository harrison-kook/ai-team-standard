#!/usr/bin/env node
// tdd.config.json 의 프로필로 .gitlab-ci.yml 을 만든다.
//   - 프로필마다 빌드·테스트 작업(MR 에서는 그 프로필 경로가 바뀐 경우만, 기본 브랜치는 항상)
//   - 프로필마다 격리 검사 작업(MR 에서만, 그 언어 이미지에서 --profile 로 Red 확인)
//   - 최상위 variables: GIT_LFS_SKIP_SMUDGE "1" + tdd.config.json 의 ci.variables
// 사용법: node gen-gitlab-ci.cjs [--config tdd.config.json] > .gitlab-ci.yml
'use strict';
const fs = require('fs');
const path = require('path');

const PRESETS = path.join(__dirname, '..', 'profiles');
const q = (s) => JSON.stringify(String(s));
const list = (arr) => '[' + arr.map(q).join(', ') + ']';

function preset(name) {
  const file = path.join(PRESETS, `${name}.json`);
  if (!name || !fs.existsSync(file)) {
    const known = fs.readdirSync(PRESETS).map((f) => f.replace(/\.json$/, '')).join(', ');
    throw new Error(`알 수 없는 프리셋 "${name}" (있는 것: ${known})`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const isRoot = (dir) => !dir || dir === '.' || dir === './';
const inDir = (dir, p) => (isRoot(dir) ? p : `${dir.replace(/\/$/, '')}/${p}`);

/** MR 에서 이 작업을 돌릴 경로: 프로필 폴더(루트면 main·test 의 첫 폴더) + 설정 파일 + 빌드 설정 파일 */
function changePaths(profile, ci) {
  const paths = [];
  if (isRoot(profile.dir)) {
    for (const g of [...profile.main, ...profile.test]) {
      const seg = g.split('/')[0];
      if (seg && !/[*?{]/.test(seg) && g.includes('/')) paths.push(`${seg}/**/*`);
    }
  } else {
    paths.push(`${profile.dir.replace(/\/$/, '')}/**/*`);
  }
  paths.push('tdd.config.json', '.gitlab-ci.yml');
  for (const f of ci.cacheKeyFiles || []) paths.push(inDir(profile.dir, f));
  return [...new Set(paths)];
}

function variablesBlock(profile, ci, extra = {}) {
  const vars = { ...(ci.variables || {}) };
  for (const k of Object.keys(vars)) {
    vars[k] = String(vars[k]).replace('$CI_PROJECT_DIR/', `$CI_PROJECT_DIR/${inDir(profile.dir, '')}`.replace(/\/\/$/, '/'));
  }
  Object.assign(vars, extra);
  const keys = Object.keys(vars);
  if (!keys.length) return [];
  return ['  variables:', ...keys.map((k) => `    ${k}: ${q(vars[k])}`)];
}

function cacheBlock(profile, ci, policy) {
  if (!ci.cachePaths || !ci.cachePaths.length) return [];
  const out = ['  cache:'];
  const keyFiles = (ci.cacheKeyFiles || []).slice(0, 2).map((f) => inDir(profile.dir, f));
  if (keyFiles.length) out.push('    key:', `      files: ${list(keyFiles)}`, `      prefix: ${profile.name}`);
  else out.push(`    key: ${q(profile.name + '-deps')}`);
  out.push(`    paths: ${list(ci.cachePaths.map((p) => inDir(profile.dir, p)))}`);
  if (policy) out.push(`    policy: ${policy}`);
  return out;
}

const cdLine = (profile) => (isRoot(profile.dir) ? [] : [`    - cd ${q(profile.dir)}`]);

function buildJob(profile) {
  const p = preset(profile.preset);
  const ci = p.ci || {};
  const command = profile.buildCommand || p.buildCommand;
  const out = [
    `${profile.name}:`,
    '  stage: test',
    `  image: ${profile.ciImage || ci.image}`, // 언어 버전을 고르면 프로필에 ciImage 가 있다
    ...variablesBlock(profile, ci),
    ...cacheBlock(profile, ci),
    '  rules:',
    '    - if: $CI_PIPELINE_SOURCE == "merge_request_event"',
    `      changes: ${list(changePaths(profile, ci))}`,
    '    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH',
    '  script:',
    ...cdLine(profile),
    ...(ci.setup || []).map((s) => `    - ${s}`),
    `    - ${command}`,
  ];
  if (ci.junitReports) {
    // 결과 파일 이름에 한글 등 비 ASCII 가 있으면 Runner 업로드가 실패할 수 있어 영문 이름으로 복사한다
    out.push(
      '  after_script:',
      '    - |',
      '      mkdir -p .junit',
      '      i=0',
      `      for f in ${inDir(profile.dir, ci.junitReports)}; do`,
      '        [ -e "$f" ] || continue',
      '        i=$((i+1))',
      `        cp "$f" ".junit/${profile.name}-$i.xml"`,
      '      done',
      '  artifacts:',
      '    when: always',
      '    expire_in: 1 week',
      '    reports:',
      `      junit: .junit/${profile.name}-*.xml`,
    );
  }
  return out.join('\n');
}

function isolationJob(profile) {
  const p = preset(profile.preset);
  const ci = p.ci || {};
  const setup = (ci.setup || []).map((s) => (isRoot(profile.dir) ? `    - ${s}` : `    - (cd ${q(profile.dir)} && ${s})`));
  return [
    `test-isolation-${profile.name}:`,
    '  stage: isolation',
    `  image: ${profile.ciImage || ci.image}`,
    '  needs: []',
    ...variablesBlock(profile, ci, { GIT_DEPTH: '0' }),
    ...cacheBlock(profile, ci, 'pull'),
    '  rules:',
    '    - if: $CI_PIPELINE_SOURCE == "merge_request_event"',
    '  before_script:',
    '    - command -v git > /dev/null || (apt-get update -qq && apt-get install -y -qq git > /dev/null)',
    '    - command -v node > /dev/null || (apt-get update -qq && apt-get install -y -qq nodejs > /dev/null)',
    '    - git config --global --add safe.directory "$CI_PROJECT_DIR"',
    '    - git fetch -q origin "$CI_MERGE_REQUEST_TARGET_BRANCH_NAME"',
    ...setup,
    '  script:',
    `    - node tools/tdd/check-test-isolation.cjs "origin/$CI_MERGE_REQUEST_TARGET_BRANCH_NAME" --profile ${profile.name}`,
  ].join('\n');
}

// 모든 작업에 적용하는 최상위 변수. LFS 파일은 받지 않는다(git-lfs 없는 이미지에서 LFS 파일이 변경으로 보이는 것을 막는다.
// LFS 를 안 쓰면 아무 영향이 없다). tdd.config.json 의 ci.variables 로 더하거나 바꾼다(예: CI 에서 LFS 가 필요하면 "0").
const DEFAULT_VARIABLES = { GIT_LFS_SKIP_SMUDGE: '1' };

const VAR_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** tdd.config.json 의 ci.variables 검사: 객체, 키는 변수명 형식, 값은 문자열·숫자·참거짓. */
function checkVariables(v) {
  if (v === undefined) return {};
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error('tdd.config.json 의 ci.variables 는 객체여야 합니다(예: { "TZ": "Asia/Seoul" })');
  for (const [k, val] of Object.entries(v)) {
    if (!VAR_NAME_RE.test(k)) throw new Error(`tdd.config.json 의 ci.variables 의 키 "${k}" 는 변수명 형식(영문·숫자·밑줄, 숫자로 시작하지 않음)이어야 합니다`);
    if (!['string', 'number', 'boolean'].includes(typeof val)) throw new Error(`tdd.config.json 의 ci.variables 의 값(${k})은 문자열·숫자·참거짓이어야 합니다`);
  }
  return v;
}

function topVariables(config) {
  const vars = { ...DEFAULT_VARIABLES, ...checkVariables(config.ci && config.ci.variables) };
  return ['variables:', ...Object.keys(vars).map((k) => `  ${k}: ${q(vars[k])}`), ''];
}

function generate(config) {
  const profiles = config.profiles.map((p) => ({ dir: '.', ...p }));
  profiles.forEach((p) => preset(p.preset)); // 프리셋 확인(없으면 오류)
  return [
    '# GitLab CI - team-tdd 표준으로 생성했다(gen-gitlab-ci). 프로필·명령은 tdd.config.json 에 있다.',
    '# MR 파이프라인: 바뀐 프로필의 빌드·테스트 + 프로필별 테스트 격리 검사. 기본 브랜치: 모든 빌드·테스트.',
    '',
    'workflow:',
    '  rules:',
    '    - if: $CI_PIPELINE_SOURCE == "merge_request_event"',
    '    - if: $CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS',
    '      when: never',
    '    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH',
    '',
    ...topVariables(config),
    'stages:',
    '  - test',
    '  - isolation',
    '',
    ...profiles.map((p) => buildJob(p) + '\n'),
    ...profiles.map((p) => isolationJob(p) + '\n'),
  ].join('\n');
}

module.exports = { generate };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--config');
  const file = i >= 0 ? args[i + 1] : path.join(process.cwd(), 'tdd.config.json');
  try {
    process.stdout.write(generate(JSON.parse(fs.readFileSync(file, 'utf8'))));
  } catch (e) {
    console.error('ERROR: ' + e.message);
    process.exit(1);
  }
}
