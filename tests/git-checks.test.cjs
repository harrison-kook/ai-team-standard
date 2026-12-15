// git 상태 점검 테스트: 대상 없는 push, upstream 이름 불일치, 작성자(identity) 누락, push 확인 hook(guard-push)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const { barePush, upstreamMismatch, missingIdentity } = require('../plugins/team-tdd/scripts/lib/git-checks.cjs');
const SCRIPTS = path.resolve(__dirname, '../plugins/team-tdd/scripts');

// 이 PC 의 전역·시스템 git 설정과 무관하게: 전역 설정 파일을 빈 임시 파일로, 시스템 설정은 끈다.
function isolatedEnv(extra = {}) {
  const env = { ...process.env };
  for (const k of ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL', 'EMAIL']) delete env[k];
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-home-'));
  env.GIT_CONFIG_GLOBAL = path.join(home, 'gitconfig');
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '');
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.HOME = home;
  env.USERPROFILE = home;
  return { ...env, ...extra };
}

const IDENTITY = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...IDENTITY } }).trim();
}

/** origin(bare 저장소)에 main 이 있고, 로컬에서 origin/main 을 기준으로 브랜치를 만든 저장소 */
function cloneWithBranch(branch, { track }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-push-'));
  const origin = path.join(root, 'origin.git');
  const work = path.join(root, 'work');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, 'clone', '-q', origin, work);
  git(work, 'symbolic-ref', 'HEAD', 'refs/heads/main');
  fs.writeFileSync(path.join(work, 'README.md'), 'x');
  git(work, 'add', '-A');
  git(work, 'commit', '-q', '-m', 'chore: 초기');
  git(work, 'push', '-q', '-u', 'origin', 'main');
  git(work, 'checkout', '-q', track ? '--track' : '--no-track', '-b', branch, 'origin/main');
  return work;
}

// ---------- barePush ----------

test('barePush: 대상 브랜치가 없는 git push 를 찾는다', () => {
  for (const c of ['git push', 'git push origin', 'git push -u origin', '  git push --force-with-lease', 'git -C web push', 'git -c push.default=upstream push', 'npm test && git push', 'git commit -m x; git push origin']) {
    assert.ok(barePush(c), `대상 없음으로 봐야 한다: ${c}`);
  }
});

test('barePush: 대상을 준 push·push 가 아닌 명령은 빈 값', () => {
  for (const c of [
    'git push -u origin feature/OR1-1-hong-261209',
    'git push origin HEAD',
    'git push origin main:main',
    'git push -o ci.skip origin feature/x',
    'git push --tags',
    'git push origin --tags',
    'git push --all',
    'git pull',
    'git status && git log',
    'echo git push',
    'git commit -m "git push 하지 말 것"',
    '',
  ]) {
    assert.equal(barePush(c), '', `대상 없는 push 가 아니다: ${c}`);
  }
});

test('barePush: PowerShell 문법(호출 연산자 &, ; 로 이은 명령)에서도 대상 없는 push 를 찾는다', () => {
  for (const c of ['& git push', '& git.exe push origin', 'git push; Write-Host done', 'cd web; git push', 'Set-Location web; & git push -u origin', 'git push 2>&1 | Out-String']) {
    assert.ok(barePush(c), `대상 없음으로 봐야 한다: ${c}`);
  }
  for (const c of ['& git push -u origin feature/x', 'cd web; git push origin feature/x', 'Write-Host "git push"']) {
    assert.equal(barePush(c), '', `대상 없는 push 가 아니다: ${c}`);
  }
});

// ---------- upstreamMismatch ----------

test('upstreamMismatch: origin/main 을 추적하는 기능 브랜치를 찾는다', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: true });
  assert.deepEqual(upstreamMismatch(work), { branch: 'feature/OR1-1-hong-261209', upstream: 'origin/main' });
});

test('upstreamMismatch: upstream 이 없거나 이름이 같으면 null', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: false });
  assert.equal(upstreamMismatch(work), null, 'upstream 없음');
  git(work, 'checkout', '-q', 'main');
  assert.equal(upstreamMismatch(work), null, 'main → origin/main 은 같은 이름');
  assert.equal(upstreamMismatch(fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-nogit-'))), null, 'git 저장소가 아님');
});

// ---------- missingIdentity ----------

test('missingIdentity: 설정도 환경변수도 없으면 user.name·user.email 둘 다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-id-'));
  assert.deepEqual(missingIdentity(dir, isolatedEnv()), ['user.name', 'user.email']);
});

test('missingIdentity: git 설정이나 GIT_AUTHOR_*·GIT_COMMITTER_* 환경변수가 있으면 채워진 것으로 본다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-id-'));
  assert.deepEqual(missingIdentity(dir, isolatedEnv(IDENTITY)), []);
  const env = isolatedEnv();
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = t\n');
  assert.deepEqual(missingIdentity(dir, env), ['user.email']);
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = t\n\temail = t@example.invalid\n');
  assert.deepEqual(missingIdentity(dir, env), []);
});

// ---------- guard-push hook ----------

function guardPush(cwd, command, env = process.env, toolName = 'Bash') {
  const input = { tool_name: toolName, tool_input: { command }, cwd };
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'guard-push.cjs')], {
    input: JSON.stringify(input),
    env: { ...env, CLAUDE_PROJECT_DIR: cwd },
    encoding: 'utf8',
  });
  return { code: r.status, err: r.stderr };
}

test('guard-push: upstream 이 다른 이름(origin/main)인데 대상 없이 push 하면 막고 올바른 명령을 알려 준다', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: true });
  const r = guardPush(work, 'git push');
  assert.equal(r.code, 2, r.err);
  assert.match(r.err, /origin\/main/);
  assert.match(r.err, /git push -u origin feature\/OR1-1-hong-261209/);
  assert.match(r.err, /--unset-upstream/);
  assert.equal(guardPush(work, 'git push origin').code, 2);
});

test('guard-push: PowerShell 도구로 실행한 대상 없는 push 도 막는다', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: true });
  assert.equal(guardPush(work, '& git push', process.env, 'PowerShell').code, 2);
  assert.equal(guardPush(work, 'cd .; git push', process.env, 'PowerShell').code, 2);
  assert.equal(guardPush(work, 'git push -u origin feature/OR1-1-hong-261209', process.env, 'PowerShell').code, 0);
});

test('guard-push: 대상을 주었거나 upstream 이 문제없으면 막지 않는다', () => {
  const tracked = cloneWithBranch('feature/OR1-1-hong-261209', { track: true });
  assert.equal(guardPush(tracked, 'git push -u origin feature/OR1-1-hong-261209').code, 0);
  assert.equal(guardPush(tracked, 'git status').code, 0);
  const fresh = cloneWithBranch('feature/OR1-1-hong-261209', { track: false });
  assert.equal(guardPush(fresh, 'git push').code, 0, 'upstream 이 없으면 git 이 스스로 멈춘다');
});

test('guard-push: Bash 가 아닌 입력·잘못된 입력은 통과시킨다', () => {
  const work = cloneWithBranch('feature/x', { track: true });
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'guard-push.cjs')], { input: 'not json', encoding: 'utf8', cwd: work });
  assert.equal(r.status, 0);
  const r2 = spawnSync(process.execPath, [path.join(SCRIPTS, 'guard-push.cjs')], {
    input: JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: 'a' }, cwd: work }),
    encoding: 'utf8',
  });
  assert.equal(r2.status, 0);
});

test('hooks.json: Bash·PowerShell 도구에 guard-push hook 이 걸려 있다', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(SCRIPTS, '..', 'hooks', 'hooks.json'), 'utf8')).hooks;
  for (const tool of ['Bash', 'PowerShell']) {
    const entry = hooks.PreToolUse.find((h) => h.matcher.split('|').includes(tool) && h.hooks.some((x) => (x.args || []).join(' ').includes('guard-push.cjs')));
    assert.ok(entry, `PreToolUse 에 ${tool} matcher 의 guard-push 가 없다`);
  }
});

// ---------- 세션 시작 안내 ----------

function sessionContext(dir, env) {
  return spawnSync(process.execPath, [path.join(SCRIPTS, 'session-context.cjs')], { env: { ...env, CLAUDE_PROJECT_DIR: dir }, cwd: dir, encoding: 'utf8' });
}

test('세션 시작 안내: git 작성자(user.email)가 없으면 설정 방법과 함께 경고한다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-id-'));
  const r = sessionContext(dir, isolatedEnv());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /user\.email/);
  assert.match(r.stdout, /git config --global user\.email/);
  assert.match(r.stdout, /커밋이 막히거나 잘못된 작성자로 남을 수 있습니다/);
  assert.doesNotMatch(r.stdout, /커밋할 수 없습니다/);
  assert.doesNotMatch(sessionContext(dir, isolatedEnv(IDENTITY)).stdout, /git config --global user\.email/);
});

test('세션 시작 안내: 현재 브랜치의 upstream 이 다른 이름이면 경고한다', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: true });
  const r = sessionContext(work, isolatedEnv(IDENTITY));
  assert.match(r.stdout, /origin\/main/);
  assert.match(r.stdout, /--unset-upstream/);
  const fresh = cloneWithBranch('feature/OR1-1-hong-261209', { track: false });
  assert.doesNotMatch(sessionContext(fresh, isolatedEnv(IDENTITY)).stdout, /--unset-upstream/);
});
