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
