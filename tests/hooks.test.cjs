// 플러그인 hook 테스트: 역할별 파일 수정 차단(guard-tests), 세션 시작 안내(session-context)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPTS = path.resolve(__dirname, '../plugins/team-tdd/scripts');

function project(withConfig = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-hook-'));
  if (withConfig) {
    fs.writeFileSync(
      path.join(dir, 'tdd.config.json'),
      JSON.stringify({
        profiles: [
          { name: 'api', main: ['src/main/**'], test: ['src/test/**'] },
          { name: 'web', main: ['web/src/**'], test: ['web/**/*.test.{ts,tsx}'] },
        ],
      }),
    );
  }
  return dir;
}

function guard(dir, role, input) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: dir };
  delete env.AI_ROLE;
  if (role !== undefined) env.AI_ROLE = role;
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'guard-tests.cjs')], {
    input: JSON.stringify(input),
    env,
    encoding: 'utf8',
  });
  return { code: r.status, err: r.stderr };
}

const edit = (p) => ({ tool_name: 'Edit', tool_input: { file_path: p } });

test('역할이 없으면 아무것도 막지 않는다', () => {
  const dir = project();
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/test/ATest.java'))).code, 0);
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/main/A.java'))).code, 0);
});

test('implementer 는 테스트 파일을 고칠 수 없다(프로필마다)', () => {
  const dir = project();
  const r = guard(dir, 'implementer', edit(path.join(dir, 'src/test/ATest.java')));
  assert.equal(r.code, 2);
  assert.match(r.err, /구현 역할은 테스트를 수정할 수 없습니다/);
  assert.equal(guard(dir, 'implementer', edit(path.join(dir, 'web/src/App.test.tsx'))).code, 2);
  assert.equal(guard(dir, 'implementer', edit(path.join(dir, 'src/main/A.java'))).code, 0);
  assert.equal(guard(dir, 'implementer', edit(path.join(dir, 'web/src/App.tsx'))).code, 0);
});

test('implementer 는 project-docs/open-issues 에 미결 초안을 쓸 수 있다(역할 세션·역할 에이전트, 프리셋마다)', () => {
  const PROFILES = path.resolve(SCRIPTS, '../profiles');
  for (const f of fs.readdirSync(PROFILES).filter((x) => x.endsWith('.json'))) {
    const preset = JSON.parse(fs.readFileSync(path.join(PROFILES, f), 'utf8'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-hook-'));
    fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ profiles: [{ name: 'x', dir: '.', main: preset.main, test: preset.test }] }));
    const draft = { tool_name: 'Write', tool_input: { file_path: path.join(dir, 'project-docs/open-issues/20261215-order-cancel-rule.md'), content: 'x' } };
    assert.equal(guard(dir, 'implementer', draft).code, 0, `${f}: AI_ROLE=implementer`);
    assert.equal(guard(dir, undefined, { ...draft, agent_type: 'team-tdd:implementer' }).code, 0, `${f}: team-tdd:implementer`);
  }
});

test('test-writer 는 구현 파일을 고칠 수 없다', () => {
  const dir = project();
  const r = guard(dir, 'test-writer', edit(path.join(dir, 'src/main/A.java')));
  assert.equal(r.code, 2);
  assert.match(r.err, /테스트 역할은 구현 코드를 수정할 수 없습니다/);
  assert.equal(guard(dir, 'test-writer', edit(path.join(dir, 'src/test/ATest.java'))).code, 0);
  assert.equal(guard(dir, 'test-writer', edit(path.join(dir, 'README.md'))).code, 0);
});

test('상대 경로·NotebookEdit 경로도 판별한다', () => {
  const dir = project();
  assert.equal(guard(dir, 'implementer', edit('src/test/ATest.java')).code, 2);
  assert.equal(
    guard(dir, 'implementer', { tool_name: 'NotebookEdit', tool_input: { notebook_path: path.join(dir, 'src/test/n.ipynb') } }).code,
    2,
  );
});

test('프로젝트 밖의 파일은 막지 않는다', () => {
  const dir = project();
  const outside = path.join(os.tmpdir(), 'elsewhere', 'src', 'test', 'ATest.java');
  assert.equal(guard(dir, 'implementer', edit(outside)).code, 0);
});

test('역할 세션인데 tdd.config.json 이 없으면 막고 초기화를 안내한다', () => {
  const dir = project(false);
  const r = guard(dir, 'implementer', edit(path.join(dir, 'src/main/A.java')));
  assert.equal(r.code, 2);
  assert.match(r.err, /tdd\.config\.json/);
});

test('알 수 없는 역할 값은 오타로 보고 막는다', () => {
  const dir = project();
  const r = guard(dir, 'implementor', edit(path.join(dir, 'src/main/A.java')));
  assert.equal(r.code, 2);
  assert.match(r.err, /AI_ROLE/);
});

// ---------- 역할 에이전트(agent_type)와 TDD 진행 표시 ----------

/** hook 입력에 agent_type(서브에이전트 이름)을 넣어 부른다 */
const as = (agent, input) => (agent ? { ...input, agent_type: agent } : input);

/** git 저장소인 프로젝트(브랜치만 정하고 커밋은 없다) */
function gitProject(branch = 'feature/OR1-1-hong-261209') {
  const dir = project();
  const r = spawnSync('git', ['init', '-q', '-b', branch], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return dir;
}

function flowCli(dir, ...args) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: dir };
  return spawnSync(process.execPath, [path.join(SCRIPTS, 'tdd-flow.cjs'), ...args], { cwd: dir, env, encoding: 'utf8' });
}

test('implementer 에이전트(team-tdd:implementer)는 AI_ROLE 없이도 테스트를 고칠 수 없다', () => {
  const dir = project();
  const r = guard(dir, undefined, as('team-tdd:implementer', edit(path.join(dir, 'src/test/ATest.java'))));
  assert.equal(r.code, 2);
  assert.match(r.err, /구현 역할은 테스트를 수정할 수 없습니다/);
  assert.equal(guard(dir, undefined, as('team-tdd:implementer', edit(path.join(dir, 'src/main/A.java')))).code, 0);
});

test('test-writer 에이전트(team-tdd:test-writer)는 구현을 고칠 수 없다', () => {
  const dir = project();
  const r = guard(dir, undefined, as('team-tdd:test-writer', edit(path.join(dir, 'src/main/A.java'))));
  assert.equal(r.code, 2);
  assert.match(r.err, /테스트 역할은 구현 코드를 수정할 수 없습니다/);
  assert.equal(guard(dir, undefined, as('team-tdd:test-writer', edit(path.join(dir, 'src/test/ATest.java')))).code, 0);
});

test('역할 세션(AI_ROLE)의 제한은 다른 역할 에이전트를 불러도 풀리지 않는다', () => {
  const dir = project();
  // implementer 세션이 test-writer 에이전트를 불러 테스트를 고치는 우회를 막는다
  assert.equal(guard(dir, 'implementer', as('team-tdd:test-writer', edit(path.join(dir, 'src/test/ATest.java')))).code, 2);
  assert.equal(guard(dir, 'implementer', as('team-tdd:test-writer', edit(path.join(dir, 'src/main/A.java')))).code, 2);
});

test('역할 에이전트인데 tdd.config.json 이 없으면 막는다', () => {
  const dir = project(false);
  const r = guard(dir, undefined, as('team-tdd:implementer', edit(path.join(dir, 'src/main/A.java'))));
  assert.equal(r.code, 2);
  assert.match(r.err, /tdd\.config\.json/);
});

test('진행 표시가 없으면 메인 세션·다른 에이전트는 막지 않는다', () => {
  const dir = gitProject();
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/test/ATest.java'))).code, 0);
  assert.equal(guard(dir, undefined, as('general-purpose', edit(path.join(dir, 'src/main/A.java')))).code, 0);
});

test('TDD 진행 중에는 메인 세션·다른 에이전트가 테스트·구현을 고칠 수 없다', () => {
  const dir = gitProject();
  assert.equal(flowCli(dir, 'start', 'OR1-1').status, 0);
  const r = guard(dir, undefined, edit(path.join(dir, 'src/test/ATest.java')));
  assert.equal(r.code, 2);
  assert.match(r.err, /TDD 진행 중/);
  assert.match(r.err, /OR1-1/);
  assert.match(r.err, /team-tdd:test-writer/);
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/main/A.java'))).code, 2);
  assert.equal(guard(dir, undefined, as('general-purpose', edit(path.join(dir, 'src/test/ATest.java')))).code, 2);
  // 테스트·구현이 아닌 파일(문서·설정)은 고칠 수 있다
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'README.md'))).code, 0);
  // 역할 에이전트는 자기 몫을 고칠 수 있다
  assert.equal(guard(dir, undefined, as('team-tdd:test-writer', edit(path.join(dir, 'src/test/ATest.java')))).code, 0);
  assert.equal(guard(dir, undefined, as('team-tdd:implementer', edit(path.join(dir, 'src/main/A.java')))).code, 0);
  // 끝내면 다시 고칠 수 있다
  assert.equal(flowCli(dir, 'end').status, 0);
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/test/ATest.java'))).code, 0);
});

test('진행 표시는 만든 브랜치에서만 효력이 있다', () => {
  const dir = gitProject('feature/OR1-1-hong-261209');
  assert.equal(flowCli(dir, 'start', 'OR1-1').status, 0);
  assert.equal(spawnSync('git', ['symbolic-ref', 'HEAD', 'refs/heads/feature/OR2-1-kim-261209'], { cwd: dir }).status, 0);
  assert.equal(guard(dir, undefined, edit(path.join(dir, 'src/test/ATest.java'))).code, 0);
});

function sessionContext(dir, role) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: dir };
  delete env.AI_ROLE;
  if (role) env.AI_ROLE = role;
  return spawnSync(process.execPath, [path.join(SCRIPTS, 'session-context.cjs')], { env, encoding: 'utf8' });
}

test('세션 시작 안내: 공통 규칙을 출력한다', () => {
  const r = sessionContext(project());
  assert.equal(r.status, 0);
  assert.match(r.stdout, /공통 규칙/);
  assert.match(r.stdout, /가정하지 않는다/);
  assert.doesNotMatch(r.stdout, /init-project/);
});

test('세션 시작 안내: 설정이 없으면 초기화 스킬을, 역할 세션이면 역할을 알린다', () => {
  const r1 = sessionContext(project(false));
  assert.match(r1.stdout, /init-project/);
  const r2 = sessionContext(project(), 'test-writer');
  assert.match(r2.stdout, /AI_ROLE=test-writer/);
  assert.match(r2.stdout, /write-spec-tests/);
});

test('세션 시작 안내: TDD 진행 중이면 기능과 이어 하는 방법을 알린다', () => {
  const dir = gitProject();
  assert.equal(flowCli(dir, 'start', 'OR1-1').status, 0);
  const r = sessionContext(dir);
  assert.match(r.stdout, /TDD 진행 중/);
  assert.match(r.stdout, /OR1-1/);
  assert.doesNotMatch(sessionContext(gitProject()).stdout, /TDD 진행 중/);
});

test('세션 시작 안내: tdd.config.json 의 platform 이 github 면 "이 저장소: GitHub(PR, gh)" 한 줄, 아니면 없다', () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'tdd.config.json'), 'utf8'));
  assert.doesNotMatch(sessionContext(dir).stdout, /이 저장소: GitHub/);
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), JSON.stringify({ ...cfg, platform: 'github' }));
  const r = sessionContext(dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /이 저장소: GitHub\(PR, gh\)/);
  // 설정이 깨져 있어도 세션 시작은 막지 않는다
  fs.writeFileSync(path.join(dir, 'tdd.config.json'), '{ 깨진');
  assert.equal(sessionContext(dir).status, 0);
});
