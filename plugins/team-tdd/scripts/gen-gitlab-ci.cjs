#!/usr/bin/env node
// tdd.config.json 의 프로필로 .gitlab-ci.yml 을 만든다.
//   - 프로필마다 빌드·테스트 작업(MR 에서는 그 프로필 경로가 바뀐 경우만, 기본 브랜치는 항상)
//   - 프로필마다 격리 검사 작업(MR 에서만, 그 언어 이미지에서 --profile 로 Red 확인)
//   - 최상위 variables: GIT_LFS_SKIP_SMUDGE "1" + tdd.config.json 의 ci.variables
//   - 확장 지점: profiles[].ci(services·variables·scriptBefore·scriptAfter·isolationImage·isolationAllowEnvError)는 그 프로필 작업에 넣고,
//     .gitlab-ci.local.yml 이 있으면 include 한다(새 작업·생성 작업에 없는 키를 손으로 더할 때. 생성 작업에 있는 키는 덮어쓸 수 없다).
// 사용법: node gen-gitlab-ci.cjs [--config tdd.config.json] > .gitlab-ci.yml
'use strict';
const fs = require('fs');
const path = require('path');
const { secretVariableWarnings } = require('./lib/tdd-config.cjs');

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
  Object.assign(vars, profileCi(profile).variables || {}, extra);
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

const PROFILE_CI_KEYS = ['services', 'variables', 'scriptBefore', 'scriptAfter', 'isolationImage', 'isolationAllowEnvError'];
const VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** tdd.config.json 프로필의 ci(확장 지점) 검사. 없으면 빈 객체. */
function profileCi(profile) {
  const ci = profile.ci;
  if (ci === undefined) return {};
  const where = `tdd.config.json 의 ${profile.name} 의 ci`;
  if (!ci || typeof ci !== 'object' || Array.isArray(ci)) throw new Error(`${where} 는 객체여야 합니다(예: { "services": ["postgres:16"] })`);
  for (const k of Object.keys(ci)) if (!PROFILE_CI_KEYS.includes(k)) throw new Error(`${where} 에 모르는 항목 "${k}" 가 있습니다(쓸 수 있는 것: ${PROFILE_CI_KEYS.join(', ')})`);
  const nonEmpty = (s) => typeof s === 'string' && s.trim() !== '';
  if (ci.services !== undefined && (!Array.isArray(ci.services) || !ci.services.every((s) => nonEmpty(s) || (s && typeof s === 'object' && !Array.isArray(s) && nonEmpty(s.name)))))
    throw new Error(`${where}.services 는 이미지 이름(문자열) 또는 { "name": ... } 객체의 배열이어야 합니다`);
  for (const k of ['scriptBefore', 'scriptAfter'])
    if (ci[k] !== undefined && (!Array.isArray(ci[k]) || !ci[k].every(nonEmpty))) throw new Error(`${where}.${k} 는 빈 값이 아닌 명령 문자열의 배열이어야 합니다`);
  if (ci.isolationImage !== undefined && !nonEmpty(ci.isolationImage)) throw new Error(`${where}.isolationImage 는 빈 값이 아닌 이미지 이름이어야 합니다`);
  if (ci.isolationAllowEnvError !== undefined && typeof ci.isolationAllowEnvError !== 'boolean') throw new Error(`${where}.isolationAllowEnvError 는 참거짓(true·false)이어야 합니다`);
  if (ci.variables !== undefined) {
    if (!ci.variables || typeof ci.variables !== 'object' || Array.isArray(ci.variables)) throw new Error(`${where}.variables 는 객체여야 합니다`);
    for (const [k, v] of Object.entries(ci.variables)) {
      if (!VAR_NAME.test(k)) throw new Error(`${where}.variables 의 키 "${k}" 는 변수명 형식이어야 합니다`);
      if (!['string', 'number', 'boolean'].includes(typeof v)) throw new Error(`${where}.variables 의 값(${k})은 문자열·숫자·참거짓이어야 합니다`);
    }
  }
  return ci;
}

function servicesBlock(profile) {
  const s = profileCi(profile).services;
  return s && s.length ? ['  services:', ...s.map((x) => `    - ${typeof x === 'string' ? q(x) : JSON.stringify(x)}`)] : [];
}
const scriptLines = (profile, key) => (profileCi(profile)[key] || []).map((s) => `    - ${q(s)}`); // 사용자 명령은 YAML 문자열로(콜론·#·* 등이 매핑·주석·별칭이 되지 않게)

const cdLine = (profile) => (isRoot(profile.dir) ? [] : [`    - cd ${q(profile.dir)}`]);

function buildJob(profile) {
  const p = preset(profile.preset);
  const ci = p.ci || {};
  const command = profile.buildCommand || p.buildCommand;
  const out = [
    `${profile.name}:`,
    '  stage: test',
    `  image: ${profile.ciImage || ci.image}`, // 언어 버전을 고르면 프로필에 ciImage 가 있다
    ...servicesBlock(profile),
    ...variablesBlock(profile, ci),
    ...cacheBlock(profile, ci),
    '  rules:',
    '    - if: $CI_PIPELINE_SOURCE == "merge_request_event"',
    `      changes: ${list(changePaths(profile, ci))}`,
    '    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH',
    '  script:',
    ...cdLine(profile),
    ...(ci.setup || []).map((s) => `    - ${s}`),
    ...scriptLines(profile, 'scriptBefore'),
    `    - ${command}`,
    ...scriptLines(profile, 'scriptAfter'),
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

const NODE_CHECK =
  'node -e "process.exit(Number(process.versions.node.split(\'.\')[0]) >= 18 ? 0 : 1)" || { echo "ERROR - 격리 검사는 Node 18 이상이 필요합니다(지금 $(node --version)). tdd.config.json 의 profiles[].ci.isolationImage 로 Node 18+ 가 든 이미지를 주세요"; exit 1; }';

function isolationJob(profile) {
  const p = preset(profile.preset);
  const ci = p.ci || {};
  const setup = (ci.setup || []).map((s) => (isRoot(profile.dir) ? `    - ${s}` : `    - (cd ${q(profile.dir)} && ${s})`));
  return [
    `test-isolation-${profile.name}:`,
    '  stage: isolation',
    `  image: ${profileCi(profile).isolationImage || profile.ciImage || ci.image}`,
    ...servicesBlock(profile),
    '  needs: []',
    // 최후 수단: 격리 검사의 환경 오류(종료 2)만 허용한다. FAIL(종료 1)은 그대로 막는다.
    ...(profileCi(profile).isolationAllowEnvError ? ['  allow_failure:', '    exit_codes: [2]'] : []),
    ...variablesBlock(profile, ci, { GIT_DEPTH: '0' }),
    ...cacheBlock(profile, ci, 'pull'),
    '  rules:',
    '    - if: $CI_PIPELINE_SOURCE == "merge_request_event"',
    '  before_script:',
    '    - command -v git > /dev/null || (apt-get update -qq && apt-get install -y -qq git > /dev/null)',
    '    - command -v node > /dev/null || (apt-get update -qq && apt-get install -y -qq nodejs > /dev/null)',
    // apt 로 깐 nodejs 버전은 이미지마다 다르다. 격리 검사 스크립트는 Node 18+ 가 필요하다.
    `    - ${q(NODE_CHECK)}`,
    '    - git config --global --add safe.directory "$CI_PROJECT_DIR"',
    '    - git fetch -q origin "$CI_MERGE_REQUEST_TARGET_BRANCH_NAME"',
    ...setup,
    ...scriptLines(profile, 'scriptBefore'),
    '  script:',
    `    - node tools/tdd/check-test-isolation.cjs "origin/$CI_MERGE_REQUEST_TARGET_BRANCH_NAME" --profile ${profile.name}`,
    ...scriptLines(profile, 'scriptAfter'),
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
  profiles.forEach((p) => {
    preset(p.preset); // 프리셋 확인(없으면 오류)
    profileCi(p); // 확장 지점 형식 확인
  });
  return [
    '# GitLab CI - team-tdd 표준으로 생성했다(gen-gitlab-ci). 프로필·명령은 tdd.config.json 에 있다.',
    '# MR 파이프라인: 바뀐 프로필의 빌드·테스트 + 프로필별 테스트 격리 검사. 기본 브랜치: 모든 빌드·테스트.',
    '',
    '# 손으로 더할 것(새 작업, 생성 작업에 없는 키)은 .gitlab-ci.local.yml 에 둔다. 생성 작업에 있는 키는 그 파일로 덮어쓸 수 없다.',
    '# 작업별 services·variables·스크립트 앞뒤는 tdd.config.json 의 profiles[].ci 로 준다(재생성해도 남는다).',
    'include:',
    '  - local: ".gitlab-ci.local.yml"',
    '    rules:',
    '      - exists: [".gitlab-ci.local.yml"]',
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
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    const yaml = generate(config);
    for (const w of secretVariableWarnings(config)) console.error('WARN: ' + w);
    process.stdout.write(yaml);
  } catch (e) {
    console.error('ERROR: ' + e.message);
    process.exit(1);
  }
}
