// 결정·미결 목록 도구 테스트
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '../plugins/team-tdd/scripts/list-docs.cjs');

function docs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-docs-'));
  const put = (dir, name, fm) => {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, dir, name), `---\n${fm}\n---\n\n본문\n`);
  };
  put('decisions', '20270101-auth-login.md', 'title: 로그인 방식\ndate: 2027-01-01\narea: auth\nids: [AU1, UP-AU-001]\nstatus: 확정');
  put('decisions', '20270102-file-upload.md', 'title: 파일 크기 제한\ndate: 2027-01-02\narea: file\nids: []\nstatus: 확정');
  put('open-issues', '20270103-auth-mfa.md', 'title: 2단계 인증 여부\ndate: 2027-01-03\narea: auth\nids: [AU1]\nstatus: 미결');
  put('open-issues', '20270104-file-virus.md', 'title: 바이러스 검사\ndate: 2027-01-04\narea: file\nids: []\nstatus: 해소');
  fs.writeFileSync(path.join(root, 'decisions', 'README.md'), '# 안내');
  fs.writeFileSync(path.join(root, 'decisions', '_template.md'), '---\ntitle:\n---');
  return root;
}

const run = (root, ...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });

test('기본: 결정 목록만, README·_template 은 뺀다', () => {
  const r = run(docs());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /로그인 방식/);
  assert.match(r.stdout, /파일 크기 제한/);
  assert.doesNotMatch(r.stdout, /2단계 인증/);
  assert.doesNotMatch(r.stdout, /안내/);
});

test('--open 은 해소되지 않은 미결만', () => {
  const r = run(docs(), '--open');
  assert.match(r.stdout, /2단계 인증 여부/);
  assert.doesNotMatch(r.stdout, /바이러스 검사/);
});

test('--all, --area, --id 로 거른다', () => {
  const root = docs();
  assert.match(run(root, '--all').stdout, /바이러스 검사/);
  const area = run(root, '--all', '--area', 'auth').stdout;
  assert.match(area, /로그인 방식/);
  assert.match(area, /2단계 인증/);
  assert.doesNotMatch(area, /파일 크기/);
  const id = run(root, '--all', '--id', 'UP-AU-001').stdout;
  assert.match(id, /로그인 방식/);
  assert.doesNotMatch(id, /2단계 인증/);
});

test('머리말이 없는 파일은 오류로 알린다', () => {
  const root = docs();
  fs.writeFileSync(path.join(root, 'decisions', '20270105-x.md'), '머리말 없음');
  const r = run(root);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /20270105-x/);
});
