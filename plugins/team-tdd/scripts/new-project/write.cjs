// 생성기 결과(generate.cjs)를 디스크에 쓴다: 파일 → 후속 단계(gradle wrapper) → 선택 검증 → git 첫 커밋.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const { stripUrlCredentials } = require('./url.cjs');
const { missingIdentity, identityHelp } = require('../lib/git-checks.cjs');

class ProjectError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/** 프로필 명령은 POSIX 셸로 돌린다(check-test-isolation.cjs 와 같은 방식). */
function shell() {
  if (process.platform !== 'win32') return { file: '/bin/sh', args: ['-c'] };
  try {
    const execPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
    const bash = path.join(execPath, '..', '..', '..', 'bin', 'bash.exe');
    if (fs.existsSync(bash)) return { file: bash, args: ['-c'] };
  } catch (e) {
    /* 아래로 */
  }
  return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c'] };
}

function sh(command, cwd) {
  const s = shell();
  const r = spawnSync(s.file, [...s.args, command], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const output = `${r.stdout || ''}${r.stderr || ''}${r.error ? String(r.error) : ''}`;
  return { ok: r.status === 0, output: output.slice(-4000) };
}

/** PATH 의 gradle, 없으면 ~/.gradle/wrapper/dists 에 받아 둔 같은 버전 gradle */
function findGradle(version) {
  const exe = process.platform === 'win32' ? 'gradle.bat' : 'gradle';
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const p = dir && path.join(dir, exe);
    if (p && fs.existsSync(p)) return p;
  }
  const home = process.env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle');
  const dist = path.join(home, 'wrapper', 'dists', `gradle-${version}-bin`);
  if (fs.existsSync(dist)) {
    for (const h of fs.readdirSync(dist)) {
      const p = path.join(dist, h, `gradle-${version}`, 'bin', exe);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

/** 빈 임시 폴더에서 gradle wrapper 를 만들어 gradlew·gradle/wrapper 를 복사한다. */
function gradleWrapper(target, version) {
  const gradle = findGradle(version);
  if (!gradle) {
    return { ok: false, message: `gradle ${version} 을 찾지 못해 wrapper 를 만들지 않았다. ${target} 에서 \`gradle wrapper --gradle-version ${version}\` 을 실행하세요.` };
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-wrapper-'));
  try {
    fs.writeFileSync(path.join(tmp, 'settings.gradle'), '');
    const args = ['wrapper', '--gradle-version', version, '-q'];
    // Windows 의 gradle.bat 은 cmd 로 실행해야 한다(경로에 공백이 있을 수 있어 통째로 따옴표).
    const r =
      process.platform === 'win32'
        ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${gradle}" ${args.join(' ')}"`], { cwd: tmp, encoding: 'utf8', windowsVerbatimArguments: true })
        : spawnSync(gradle, args, { cwd: tmp, encoding: 'utf8' });
    if (r.status !== 0) return { ok: false, message: `gradle wrapper 실패: ${(r.stderr || r.stdout || '').slice(-1000)}` };
    for (const f of ['gradlew', 'gradlew.bat']) fs.copyFileSync(path.join(tmp, f), path.join(target, f));
    fs.mkdirSync(path.join(target, 'gradle', 'wrapper'), { recursive: true });
    for (const f of fs.readdirSync(path.join(tmp, 'gradle', 'wrapper'))) {
      fs.copyFileSync(path.join(tmp, 'gradle', 'wrapper', f), path.join(target, 'gradle', 'wrapper', f));
    }
    fs.chmodSync(path.join(target, 'gradlew'), 0o755);
    return { ok: true, message: `gradle wrapper ${version} 생성` };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * git add 뒤 gradle wrapper 의 gradlew 를 인덱스에 실행 파일(100755)로 올린다.
 * Windows 는 chmod 가 git 에 반영되지 않아(core.fileMode=false) update-index 로 한다.
 * @returns 실행 비트를 준 경로(저장소 기준) 목록
 */
function markExecutable(dir, gen) {
  const marked = [];
  for (const p of gradlewPaths(gen)) {
    if (!fs.existsSync(path.join(dir, p))) continue;
    git(dir, 'update-index', '--chmod=+x', p);
    marked.push(p);
  }
  return marked;
}

/** gradle wrapper 후처리 폴더의 gradlew(저장소 기준, / 구분) */
function gradlewPaths(gen) {
  return (gen.postSteps || []).filter((s) => s.kind === 'gradle-wrapper').map((s) => `${s.dir}/gradlew`);
}

/**
 * JS 프로필(package.json 있고 package-lock.json 없음)마다 `<npm> install --package-lock-only` 로 lock 파일을 만든다.
 * CI 는 npm ci 라 lock 이 첫 커밋에 있어야 한다. 실패해도 생성은 계속한다(단계 실패로 보이고 안내한다).
 * @param opts { lock: false 면 건너뜀, npm: npm 명령(기본 환경변수 TEAM_TDD_NPM, 없으면 npm) }
 * @returns 단계 목록 [{ name, ok, message }]
 */
function ensurePackageLock(dir, gen, opts = {}) {
  if (opts.lock === false) return [];
  const npm = opts.npm || process.env.TEAM_TDD_NPM || 'npm';
  const steps = [];
  for (const p of gen.config.profiles) {
    const cwd = path.join(dir, p.dir);
    if (!fs.existsSync(path.join(cwd, 'package.json')) || fs.existsSync(path.join(cwd, 'package-lock.json'))) continue;
    const r = sh(`${npm} install --package-lock-only --no-audit --no-fund`, cwd);
    const made = r.ok && fs.existsSync(path.join(cwd, 'package-lock.json'));
    steps.push({
      name: `package-lock (${p.dir})`,
      ok: made,
      message: made
        ? 'package-lock.json 생성(npm install --package-lock-only)'
        : `package-lock.json 을 만들지 못했다(CI 의 npm ci 에 필요). 네트워크·레지스트리를 확인하고 ${p.dir} 에서 npm install 을 돌려 package-lock.json 을 커밋한다(첫 push 전).\n${r.output}`,
    });
  }
  return steps;
}

function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/**
 * @param gen generate() 결과
 * @param opts { parentDir, git, verify }
 * @returns { dir, steps:[{name, ok, message}] }
 */
function writeProject(gen, opts) {
  const parentDir = path.resolve(opts.parentDir || '');
  if (!opts.parentDir || !fs.existsSync(parentDir) || !fs.statSync(parentDir).isDirectory()) {
    throw new ProjectError(`상위 폴더가 없습니다: ${parentDir}`, 400);
  }
  const dir = path.join(parentDir, gen.options.projectName);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
    throw new ProjectError(`폴더가 이미 있고 비어 있지 않습니다: ${dir} (덮어쓰지 않습니다)`, 409);
  }
  const steps = [];

  for (const f of gen.files) {
    const p = path.join(dir, f.path);
    if (!p.startsWith(dir + path.sep)) throw new ProjectError(`잘못된 경로: ${f.path}`, 500);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, f.content);
  }
  steps.push({ name: '파일 쓰기', ok: true, message: `${gen.files.length}개` });

  for (const s of gen.postSteps) {
    if (s.kind === 'gradle-wrapper') {
      const r = gradleWrapper(path.join(dir, s.dir), s.version);
      steps.push({ name: `gradle wrapper (${s.dir})`, ...r });
    }
  }

  // CI 는 npm ci 라 lock 이 첫 커밋에 있어야 한다(verify 와 상관없이)
  steps.push(...ensurePackageLock(dir, gen, opts));

  if (opts.verify) {
    for (const p of gen.config.profiles) {
      const cwd = path.join(dir, p.dir);
      const command = fs.existsSync(path.join(cwd, 'package.json')) ? `npm install --no-audit --no-fund && ${p.testCommand}` : p.testCommand;
      const r = sh(command, cwd);
      steps.push({ name: `검증 ${p.name}: ${command}`, ok: r.ok, message: r.ok ? '통과' : r.output });
    }
  }

  if (!opts.git) {
    const gw = gradlewPaths(gen); // wrapper 를 못 만들었으면 사람이 만든 뒤에도 필요하다
    if (gw.length) steps.push({ name: 'gradlew 실행 권한', ok: true, message: `git 저장소를 만들지 않았다. 커밋할 때 git add 뒤 ${gw.map((p) => `\`git update-index --chmod=+x ${p}\``).join(', ')} 로 실행 권한을 준다(Windows 는 파일 권한이 git 에 반영되지 않는다).` });
  }

  if (opts.git) {
    const branch = gen.options.defaultBranch;
    git(dir, 'init', '-q', '-b', branch);
    git(dir, 'add', '-A');
    markExecutable(dir, gen); // Windows 는 chmod 가 인덱스에 반영되지 않는다
    // 전역 user.name·email 이 없는 PC 를 위해 화면에서 받은 작성자를 이 커밋에만 쓴다(설정 파일은 바꾸지 않는다).
    const a = opts.author || {};
    const who = a.name && a.email ? ['-c', `user.name=${a.name}`, '-c', `user.email=${a.email}`] : [];
    const missing = who.length ? [] : missingIdentity(dir);
    if (missing.length) {
      steps.push({ name: 'git', ok: false, message: `첫 커밋을 하지 않았다(저장소와 파일은 만들었다). 화면의 "첫 커밋 작성자"를 채우거나, ${identityHelp(missing)} 그 뒤 ${dir} 에서 \`git commit -m "chore: team-tdd 표준으로 프로젝트 생성"\`.` });
      return { dir, steps };
    }
    try {
      git(dir, ...who, 'commit', '-q', '-m', 'chore: team-tdd 표준으로 프로젝트 생성');
      steps.push({ name: 'git', ok: true, message: `${branch} 브랜치 첫 커밋` });
    } catch (e) {
      steps.push({ name: 'git', ok: false, message: `커밋 실패(git user.name·user.email 설정 확인): ${String(e.stderr || e.message).slice(-500)}` });
    }
  }
  return { dir, steps };
}

/** 서버를 띄운 폴더 기준 git 작성자(저장소 설정 → 전역 설정). 없으면 빈 값. */
function gitAuthor(cwd) {
  const get = (k) => {
    try {
      return execFileSync('git', ['config', k], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch (e) {
      return '';
    }
  };
  return { name: get('user.name'), email: get('user.email') };
}

/** 표준 저장소(dir)의 origin 주소를 마켓플레이스 주소 기본값으로 쓴다. 계정·토큰은 지운다. 없으면 ''. */
function marketplaceUrlFrom(dir) {
  let url;
  try {
    // 표준 저장소 폴더 자체가 git 최상위일 때만 쓴다(플러그인 설치본처럼 다른 저장소 안에 있으면 그 저장소 주소가 나온다)
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const same = (p) => fs.realpathSync.native(path.resolve(p)).toLowerCase();
    if (same(top) !== same(dir)) return '';
    url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    return '';
  }
  try {
    return stripUrlCredentials(url);
  } catch (e) {
    return ''; // 정화할 수 없는 주소는 기본값으로 쓰지 않는다
  }
}

/**
 * 설치본(~/.claude/plugins/cache/<마켓플레이스>/<플러그인>/<버전>)에서 띄웠을 때 마켓플레이스 주소 기본값.
 * 같은 plugins 폴더의 known_marketplaces.json 에서 그 마켓플레이스의 source 를 읽는다(git → url, github → https://github.com/<repo>.git).
 * 계정·토큰은 지운다. 설치본이 아니거나 읽을 수 없으면 ''.
 */
function marketplaceFromInstall(pluginRoot) {
  const root = path.resolve(pluginRoot);
  const mkt = path.basename(path.dirname(path.dirname(root)));
  const cache = path.dirname(path.dirname(path.dirname(root)));
  if (path.basename(cache) !== 'cache') return '';
  try {
    const known = JSON.parse(fs.readFileSync(path.join(path.dirname(cache), 'known_marketplaces.json'), 'utf8'));
    const src = known && known[mkt] && known[mkt].source;
    if (!src) return '';
    const url = src.source === 'git' ? src.url : src.source === 'github' && src.repo ? `https://github.com/${src.repo}.git` : '';
    return url ? stripUrlCredentials(String(url)) : '';
  } catch (e) {
    return ''; // 파일 없음·깨진 JSON·정화 불가(비밀값을 기본값으로 쓰지 않는다)
  }
}

module.exports = { writeProject, ProjectError, findGradle, gitAuthor, marketplaceUrlFrom, marketplaceFromInstall, markExecutable, ensurePackageLock };
