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
