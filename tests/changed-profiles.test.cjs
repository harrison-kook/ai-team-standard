// 바뀐 프로필 판정(GitHub Actions changes job): glob 판정과 명령줄($GITHUB_OUTPUT)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '../plugins/team-tdd/scripts/changed-profiles.cjs');
const { matchProfiles } = require(SCRIPT);

const PATHS = { backend: ['backend/**/*', 'tdd.config.json', '.github/workflows/team-tdd.yml', 'backend/pom.xml'], web: ['web/**/*', 'tdd.config.json'] };

test('matchProfiles: 프로필마다 바뀐 파일이 glob 에 들면 true', () => {
  assert.deepEqual(matchProfiles(['backend/src/main/A.java', 'README.md'], PATHS), { backend: true, web: false });
  assert.deepEqual(matchProfiles(['tdd.config.json'], PATHS), { backend: true, web: true });
  assert.deepEqual(matchProfiles(['docs/x.md'], PATHS), { backend: false, web: false });
  assert.deepEqual(matchProfiles(['web/package.json'], PATHS), { backend: false, web: true });
});

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chg-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 't');
  git('config', 'user.email', 't@example.invalid');
  fs.writeFileSync(path.join(dir, 'README.md'), 'x');
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  git('checkout', '-q', '-b', 'feature');
  fs.mkdirSync(path.join(dir, 'web'));
  fs.writeFileSync(path.join(dir, 'web', 'a.js'), '1');
  git('add', '-A');
  git('commit', '-q', '-m', 'web');
  return dir;
}

test('명령줄: 기준...HEAD 의 바뀐 파일로 판정해 $GITHUB_OUTPUT 에 <프로필>=true|false 를 쓴다', () => {
  const dir = repo();
  const out = path.join(dir, 'gh-output.txt');
  const r = spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: dir, encoding: 'utf8', env: { ...process.env, TDD_CHANGE_PATHS: JSON.stringify(PATHS), GITHUB_OUTPUT: out } });
  assert.equal(r.status, 0, r.stderr);
  const lines = fs.readFileSync(out, 'utf8').trim().split(/\r?\n/);
  assert.deepEqual(lines.sort(), ['backend=false', 'web=true']);
  assert.match(r.stdout, /web: 바뀜/);
});

test('명령줄: $GITHUB_OUTPUT 이 없으면 표준 출력에 쓴다, 규칙(TDD_CHANGE_PATHS)·기준이 없으면 종료 2', () => {
  const dir = repo();
  const env = { ...process.env, TDD_CHANGE_PATHS: JSON.stringify(PATHS) };
  delete env.GITHUB_OUTPUT;
  const r = spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^web=true$/m);
  const noPaths = { ...process.env };
  delete noPaths.TDD_CHANGE_PATHS;
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: dir, encoding: 'utf8', env: noPaths }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8', env }).status, 2);
});

// ---------- v0.9.0 QA: 파일 이동(M1), 루트 프로필(S6) ----------

test('matchProfiles: 루트 프로필은 어느 프로필 glob 에도 안 드는 파일(루트 빌드 파일 등)이 바뀌면 true', () => {
  const paths = { app: ['src/**/*', 'tdd.config.json'], web: ['web/**/*', 'tdd.config.json'] };
  assert.deepEqual(matchProfiles(['pom.xml'], paths, ['app']), { app: true, web: false });
  assert.deepEqual(matchProfiles(['web/vite.config.js'], paths, ['app']), { app: false, web: true });
  assert.deepEqual(matchProfiles(['pom.xml'], paths), { app: false, web: false }, '루트 프로필이 없으면 그대로');
});

test('명령줄: 옮긴 파일(rename)은 옛 경로도 보고 옛 프로필을 바뀐 것으로 본다, TDD_ROOT_PROFILES 를 읽는다', () => {
  const dir = repo();
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('checkout', '-q', 'main');
  fs.mkdirSync(path.join(dir, 'backend', 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'backend', 'src', 'A.java'), 'class A { /* 내용이 충분히 길어 rename 으로 잡힌다 */ }\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'backend');
  git('checkout', '-q', '-b', 'move');
  fs.mkdirSync(path.join(dir, 'docs'));
  git('mv', 'backend/src/A.java', 'docs/A.java');
  git('commit', '-q', '-m', 'move');
  const env = { ...process.env, TDD_CHANGE_PATHS: JSON.stringify(PATHS) };
  delete env.GITHUB_OUTPUT;
  const r = spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^backend=true$/m);
  const root = spawnSync(process.execPath, [SCRIPT, 'main'], { cwd: dir, encoding: 'utf8', env: { ...env, TDD_CHANGE_PATHS: JSON.stringify({ app: ['src/**/*'], backend: ['backend/**/*'] }), TDD_ROOT_PROFILES: '["app"]' } });
  assert.match(root.stdout, /^app=true$/m, 'docs/A.java 는 어느 프로필에도 안 든다');
});
