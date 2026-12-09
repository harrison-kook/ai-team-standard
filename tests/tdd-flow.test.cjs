// TDD 진행 표시(lib/tdd-flow, tdd-flow.cjs 명령)와 역할 에이전트 정의 테스트
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');
const flow = require('../plugins/team-tdd/scripts/lib/tdd-flow.cjs');

function repo(branch = 'feature/OR1-1-hong-261209') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-flow-'));
  const r = spawnSync('git', ['init', '-q', '-b', branch], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return dir;
}
const cli = (dir, ...args) =>
  spawnSync(process.execPath, [path.join(PLUGIN, 'scripts/tdd-flow.cjs'), ...args], {
    cwd: dir,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
    encoding: 'utf8',
  });

test('gitDir·currentBranch: .git 폴더와 브랜치, git 저장소가 아니면 null', () => {
  const dir = repo('feature/OR1-1-hong-261209');
  assert.equal(path.resolve(flow.gitDir(dir)), path.resolve(dir, '.git'));
  assert.equal(flow.currentBranch(dir), 'feature/OR1-1-hong-261209');
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'no-git-'));
  assert.equal(flow.gitDir(plain), null);
  assert.equal(flow.currentBranch(plain), null);
});

test('gitDir: worktree 처럼 .git 이 파일이면 가리키는 곳을 쓴다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-'));
  const real = path.join(dir, 'real-gitdir');
  fs.mkdirSync(real);
  fs.writeFileSync(path.join(real, 'HEAD'), 'ref: refs/heads/feature/OR2-1-kim-261209\n');
  fs.mkdirSync(path.join(dir, 'work'));
  fs.writeFileSync(path.join(dir, 'work', '.git'), `gitdir: ${real}\n`);
  assert.equal(path.resolve(flow.gitDir(path.join(dir, 'work'))), path.resolve(real));
  assert.equal(flow.currentBranch(path.join(dir, 'work')), 'feature/OR2-1-kim-261209');
});

test('startFlow·readFlow·endFlow: 표시는 git 디렉터리 안에 두고 작업 트리에는 남기지 않는다', () => {
  const dir = repo();
  assert.equal(flow.readFlow(dir), null);
  flow.startFlow(dir, 'OR1-1');
  const f = flow.readFlow(dir);
  assert.equal(f.feature, 'OR1-1');
  assert.equal(f.branch, 'feature/OR1-1-hong-261209');
  assert.ok(f.startedAt);
  assert.ok(fs.existsSync(path.join(dir, '.git', 'team-tdd-flow.json')));
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }).stdout, '', '커밋할 변경이 생기면 안 된다');
  assert.throws(() => flow.startFlow(dir, 'OR1-2'), /OR1-1/, '이미 진행 중이면 오류');
  assert.equal(flow.endFlow(dir), true);
  assert.equal(flow.readFlow(dir), null);
  assert.equal(flow.endFlow(dir), false);
});

test('readFlow: 다른 브랜치에서 만든 표시는 무시한다', () => {
  const dir = repo('feature/OR1-1-hong-261209');
  flow.startFlow(dir, 'OR1-1');
  spawnSync('git', ['symbolic-ref', 'HEAD', 'refs/heads/main'], { cwd: dir });
  assert.equal(flow.readFlow(dir), null);
});

test('startFlow: git 저장소가 아니거나 기능ID 가 없으면 오류', () => {
  assert.throws(() => flow.startFlow(fs.mkdtempSync(path.join(os.tmpdir(), 'no-git-')), 'OR1-1'), /git/);
  assert.throws(() => flow.startFlow(repo(), ''), /기능ID/);
});

test('명령: start → status → end, 사용법 오류는 종료 코드 2', () => {
  const dir = repo();
  assert.equal(cli(dir, 'status').status, 0);
  assert.match(cli(dir, 'status').stdout, /진행 중인 TDD 없음/);
  const s = cli(dir, 'start', 'OR1-1');
  assert.equal(s.status, 0, s.stderr);
  assert.match(cli(dir, 'status').stdout, /OR1-1/);
  const again = cli(dir, 'start', 'OR1-2');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /OR1-1/);
  assert.equal(cli(dir, 'end').status, 0);
  assert.match(cli(dir, 'status').stdout, /진행 중인 TDD 없음/);
  assert.equal(cli(dir).status, 2);
  assert.equal(cli(dir, 'start').status, 2);
  assert.equal(cli(dir, 'oops').status, 2);
});

// ---------- 역할 에이전트 정의 ----------

function frontmatter(file) {
  const text = fs.readFileSync(file, 'utf8');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  assert.ok(m, `${file} 에 frontmatter 가 없다`);
  const fm = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+-\s+(.+)$/);
    if (item && key) {
      fm[key] = [...(Array.isArray(fm[key]) ? fm[key] : []), item[1].trim()];
      continue;
    }
    const kv = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      fm[key] = kv[2].trim();
    }
  }
  return { fm, body: m[2] };
}

const AGENTS = { 'test-writer': 'write-spec-tests', implementer: 'implement-to-tests' };

for (const [name, skill] of Object.entries(AGENTS)) {
  test(`에이전트 ${name}: 이름·역할 스킬 미리 불러오기·도구`, () => {
    const { fm, body } = frontmatter(path.join(PLUGIN, 'agents', `${name}.md`));
    assert.equal(fm.name, name);
    assert.ok(fm.description, 'description 이 필요하다');
    assert.deepEqual(fm.skills, [`team-tdd:${skill}`]);
    const tools = fm.tools.split(',').map((t) => t.trim());
    for (const t of ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash']) assert.ok(tools.includes(t), `${t} 도구가 필요하다`);
    assert.ok(!tools.includes('Agent'), '역할 에이전트는 다른 에이전트를 부르지 않는다(우회 방지)');
    assert.match(body, /보고/, '막히면 보고하고 끝낸다는 지침');
  });
}

test('hook 의 역할 표(AGENT_ROLES)가 플러그인 에이전트와 맞는다', () => {
  const files = fs.readdirSync(path.join(PLUGIN, 'agents')).filter((f) => f.endsWith('.md'));
  assert.deepEqual(
    Object.fromEntries(files.map((f) => [`team-tdd:${f.replace(/\.md$/, '')}`, f.replace(/\.md$/, '')]).sort()),
    Object.fromEntries(Object.entries(flow.AGENT_ROLES).sort()),
  );
});
