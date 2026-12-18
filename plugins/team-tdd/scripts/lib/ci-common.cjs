// CI 생성기 공통부(GitLab: gen-gitlab-ci, GitHub: gen-github-actions). 프리셋 읽기, 경로, 프로필 ci(확장 지점) 검사, 변수 검사.
'use strict';
const fs = require('fs');
const path = require('path');

const PRESETS = path.join(__dirname, '..', '..', 'profiles');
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

/** MR 에서 이 작업을 돌릴 경로: 프로필 폴더(루트면 main·test 의 첫 폴더) + 설정 파일(tdd.config.json·CI 파일) + 빌드 설정 파일 */
function changePaths(profile, ci, ciFile = '.gitlab-ci.yml') {
  const paths = [];
  if (isRoot(profile.dir)) {
    for (const g of [...profile.main, ...profile.test]) {
      const seg = g.split('/')[0];
      if (seg && !/[*?{]/.test(seg) && g.includes('/')) paths.push(`${seg}/**/*`);
    }
  } else {
    paths.push(`${profile.dir.replace(/\/$/, '')}/**/*`);
  }
  paths.push('tdd.config.json', ciFile);
  for (const f of ci.cacheKeyFiles || []) paths.push(inDir(profile.dir, f));
  return [...new Set(paths)];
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

const NODE_CHECK =
  'node -e "process.exit(Number(process.versions.node.split(\'.\')[0]) >= 18 ? 0 : 1)" || { echo "ERROR - 격리 검사는 Node 18 이상이 필요합니다(지금 $(node --version)). tdd.config.json 의 profiles[].ci.isolationImage 로 Node 18+ 가 든 이미지를 주세요"; exit 1; }';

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


module.exports = { PRESETS, q, list, preset, isRoot, inDir, changePaths, PROFILE_CI_KEYS, VAR_NAME, profileCi, NODE_CHECK, DEFAULT_VARIABLES, VAR_NAME_RE, checkVariables };
