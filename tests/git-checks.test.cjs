// git 상태 점검 테스트: 대상 없는 push, upstream 이름 불일치, 작성자(identity) 누락, push 확인 hook(guard-push)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const { barePush, upstreamMismatch, missingIdentity, defaultBranches, defaultBranchPush } = require('../plugins/team-tdd/scripts/lib/git-checks.cjs');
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

// ---------- v0.7.0 P1-2. 기본 브랜치 대상 push ----------

const ON_FEATURE = { current: 'feature/OR1-1-hong-261209', defaults: ['main'] };
const ON_MAIN = { current: 'main', defaults: ['main'] };

test('defaultBranchPush: 대상이 기본 브랜치인 push 를 찾는다(Bash·PowerShell 문법)', () => {
  for (const c of [
    'git push origin main',
    'git push -u origin main',
    'git push origin HEAD:main',
    'git push origin HEAD:refs/heads/main',
    'git push origin refs/heads/main',
    'git push origin feature/x:main',
    'git push origin +main',
    'git push --force origin main',
    'git push origin feature/x main',
    'git push origin :main',
    'git push origin --delete main',
    'git push -d origin main',
    'npm test && git push origin main',
    '& git push origin HEAD:main',
    'cd web; git push origin main',
    'git -C web push origin main',
  ]) {
    const r = defaultBranchPush(c, ON_FEATURE);
    assert.ok(r, `기본 브랜치 대상으로 봐야 한다: ${c}`);
    assert.equal(r.branch, 'main', c);
  }
});

test('defaultBranchPush: 기본 브랜치에서 대상 없는 push·HEAD push 를 찾는다', () => {
  for (const c of ['git push', 'git push origin', 'git push -u origin', 'git push origin HEAD', '& git push']) {
    assert.ok(defaultBranchPush(c, ON_MAIN), `main 에서: ${c}`);
  }
  for (const c of ['git push', 'git push origin', 'git push origin HEAD']) {
    assert.equal(defaultBranchPush(c, ON_FEATURE), null, `기능 브랜치에서는 기본 브랜치 대상이 아니다: ${c}`);
  }
  assert.equal(defaultBranchPush('git push', { current: '', defaults: ['main'] }), null, '분리된 HEAD');
});

test('defaultBranchPush: 다른 브랜치 대상·기본 브랜치에서 다른 대상·태그·push 아님은 null', () => {
  for (const c of [
    'git push -u origin feature/OR1-1-hong-261209',
    'git push origin main:feature/x',
    'git push origin mainline',
    'git push origin feature/main',
    'git push origin refs/heads/main-old',
    'git push --tags',
    'git push origin --tags',
    'git push origin v1.0',
    'git pull origin main',
    'git fetch origin main',
    'echo git push origin main',
    'git commit -m "git push origin main 금지"',
    '',
  ]) {
    assert.equal(defaultBranchPush(c, ON_FEATURE), null, c);
  }
  assert.equal(defaultBranchPush('git push -u origin feature/x', ON_MAIN), null, 'main 에 있어도 대상이 다르면 막지 않는다');
});

test('defaultBranchPush: 기본 브랜치 목록을 따른다(master, develop 등)', () => {
  const both = { current: 'feature/x', defaults: ['main', 'master'] };
  assert.equal(defaultBranchPush('git push origin master', both).branch, 'master');
  assert.equal(defaultBranchPush('git push origin main', both).branch, 'main');
  const dev = { current: 'feature/x', defaults: ['develop'] };
  assert.ok(defaultBranchPush('git push origin develop', dev));
  assert.equal(defaultBranchPush('git push origin main', dev), null, '기본 브랜치가 develop 이면 main 은 막지 않는다');
});

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-defbr-'));
}

test('defaultBranches: tdd.config.json 의 defaultBranch → CLAUDE.md 의 기본 브랜치 줄 → main·master', () => {
  const none = tempDir();
  assert.deepEqual(defaultBranches(none), ['main', 'master']);
  const md = tempDir();
  fs.writeFileSync(path.join(md, 'CLAUDE.md'), '# x\n\n## 협업 규칙 (이 프로젝트)\n- 기본 브랜치: `develop`\n- 브랜치 이름: feature/...\n');
  assert.deepEqual(defaultBranches(md), ['develop']);
  const cfg = tempDir();
  fs.writeFileSync(path.join(cfg, 'CLAUDE.md'), '- 기본 브랜치: `develop`\n');
  fs.writeFileSync(path.join(cfg, 'tdd.config.json'), JSON.stringify({ defaultBranch: 'trunk', profiles: [] }));
  assert.deepEqual(defaultBranches(cfg), ['trunk']);
  const broken = tempDir();
  fs.writeFileSync(path.join(broken, 'tdd.config.json'), '{ 깨진 json');
  fs.writeFileSync(path.join(broken, 'CLAUDE.md'), '- 기본 브랜치: `master`\n');
  assert.deepEqual(defaultBranches(broken), ['master'], 'tdd.config.json 을 못 읽으면 CLAUDE.md 로');
});

test('guard-push: 기본 브랜치 대상 push 를 막고(Bash·PowerShell) 브랜치·MR 로 안내한다', () => {
  const work = cloneWithBranch('feature/OR1-1-hong-261209', { track: false });
  for (const tool of ['Bash', 'PowerShell']) {
    for (const c of ['git push origin main', 'git push origin HEAD:main', 'git push origin HEAD:refs/heads/main']) {
      const r = guardPush(work, tool === 'PowerShell' ? `& ${c}` : c, process.env, tool);
      assert.equal(r.code, 2, `${tool}: ${c} ${r.err}`);
      assert.match(r.err, /기본 브랜치/);
      assert.match(r.err, /main/);
      assert.match(r.err, /MR/);
    }
  }
  assert.equal(guardPush(work, 'git push -u origin feature/OR1-1-hong-261209').code, 0);
});

test('guard-push: 기본 브랜치에서 대상 없는 push 를 막는다(upstream 이름이 같아도)', () => {
  const work = cloneWithBranch('feature/x', { track: false });
  git(work, 'checkout', '-q', 'main');
  for (const tool of ['Bash', 'PowerShell']) {
    const r = guardPush(work, 'git push', process.env, tool);
    assert.equal(r.code, 2, `${tool} ${r.err}`);
    assert.match(r.err, /기본 브랜치/);
  }
});

test('guard-push: 기본 브랜치 이름은 CLAUDE.md 를 따른다(master 프로젝트에서 main 은 막지 않음)', () => {
  const work = cloneWithBranch('feature/x', { track: false });
  fs.writeFileSync(path.join(work, 'CLAUDE.md'), '- 기본 브랜치: `master`\n');
  assert.equal(guardPush(work, 'git push origin master').code, 2);
  assert.equal(guardPush(work, 'git push origin main').code, 0);
});

// ---------- QA 반영: --all·--mirror, 따옴표로 감싼 대상 ----------

const { defaultBranchHelp } = require('../plugins/team-tdd/scripts/lib/git-checks.cjs');

test('defaultBranchPush: 기본 브랜치가 로컬에 있으면 --all·--branches·--mirror push 를 찾는다(--tags 는 아님)', () => {
  const ctx = { current: 'feature/x', defaults: ['main'], local: ['main', 'feature/x'] };
  for (const c of ['git push --all origin', 'git push origin --all', 'git push --mirror origin', 'git push --branches origin', '& git push --mirror origin', 'git push --all']) {
    const r = defaultBranchPush(c, ctx);
    assert.ok(r, `막아야 한다: ${c}`);
    assert.equal(r.branch, 'main', c);
    assert.match(r.setOpt, /^--(all|branches|mirror)$/, c);
  }
  assert.equal(defaultBranchPush('git push --tags origin', ctx), null, '--tags 는 브랜치를 보내지 않는다');
  const noLocal = { current: 'feature/x', defaults: ['main'], local: ['feature/x'] };
  assert.equal(defaultBranchPush('git push --all origin', noLocal), null, '기본 브랜치가 로컬에 없으면 막지 않는다');
  assert.equal(defaultBranchPush('git push --branches origin', noLocal), null);
});

test('defaultBranchHelp: --all·--mirror 차단 안내는 브랜치를 지정한 push 를 알려 준다', () => {
  const msg = defaultBranchHelp({ branch: 'main', setOpt: '--all' });
  assert.match(msg, /--all/);
  assert.match(msg, /git push -u origin <브랜치>/);
  assert.match(msg, /main/);
});

test('defaultBranchPush: 따옴표로 감싼 대상도 기본 브랜치로 본다', () => {
  for (const c of ['git push origin "main"', "git push origin 'main'", 'git push origin "HEAD:main"', "& git push origin 'refs/heads/main'", 'git push "origin" "main"']) {
    const r = defaultBranchPush(c, ON_FEATURE);
    assert.ok(r, `막아야 한다: ${c}`);
    assert.equal(r.branch, 'main', c);
  }
  assert.equal(defaultBranchPush('git push origin "feature/x"', ON_FEATURE), null);
});

test('guard-push: 기본 브랜치가 로컬에 있으면 --all·--mirror 를 막고 브랜치 지정 push 를 안내한다', () => {
  const work = cloneWithBranch('feature/x', { track: false });
  for (const tool of ['Bash', 'PowerShell']) {
    for (const c of ['git push --all origin', 'git push --mirror origin']) {
      const r = guardPush(work, tool === 'PowerShell' ? `& ${c}` : c, process.env, tool);
      assert.equal(r.code, 2, `${tool}: ${c} ${r.err}`);
      assert.match(r.err, /git push -u origin <브랜치>/);
    }
  }
  git(work, 'branch', '-q', '-D', 'main');
  assert.equal(guardPush(work, 'git push --all origin').code, 0, '로컬에 기본 브랜치가 없으면 통과');
});

test('guard-push: 따옴표로 감싼 기본 브랜치 대상도 막는다', () => {
  const work = cloneWithBranch('feature/x', { track: false });
  for (const c of ['git push origin "main"', "git push origin 'main'"]) {
    const r = guardPush(work, c);
    assert.equal(r.code, 2, `${c} ${r.err}`);
    assert.match(r.err, /기본 브랜치/);
  }
});

// ---------- QA 재리뷰: --mirror 는 로컬 기본 브랜치 유무와 관계없이 막는다 ----------

test('defaultBranchPush: --mirror 는 로컬에 기본 브랜치가 없어도 찾는다(원격에만 있는 기본 브랜치를 지운다)', () => {
  const noLocal = { current: 'feature/x', defaults: ['main'], local: ['feature/x'] };
  for (const c of ['git push --mirror origin', 'git push origin --mirror', '& git push --mirror origin', 'git push --mirror']) {
    const r = defaultBranchPush(c, noLocal);
    assert.ok(r, `막아야 한다: ${c}`);
    assert.equal(r.branch, 'main', c);
    assert.equal(r.setOpt, '--mirror', c);
  }
  const msg = defaultBranchHelp(defaultBranchPush('git push --mirror origin', noLocal));
  assert.match(msg, /--mirror/);
  assert.match(msg, /지울/, '원격 브랜치를 지울 수 있다고 알린다');
  assert.match(msg, /git push -u origin <브랜치>/);
});

test('guard-push: 로컬에 기본 브랜치가 없는 저장소에서도 git push --mirror origin 을 막는다', () => {
  const work = cloneWithBranch('feature/x', { track: false });
  git(work, 'branch', '-q', '-D', 'main');
  for (const tool of ['Bash', 'PowerShell']) {
    const c = 'git push --mirror origin';
    const r = guardPush(work, tool === 'PowerShell' ? `& ${c}` : c, process.env, tool);
    assert.equal(r.code, 2, `${tool}: ${c} ${r.err}`);
    assert.match(r.err, /--mirror/);
  }
  assert.equal(guardPush(work, 'git push --branches origin').code, 0, '--branches 는 지금 규칙(로컬에 기본 브랜치가 없으면 통과)');
});
