// 새 프로젝트 생성 화면(로컬 서버) 테스트
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { start } = require('../plugins/team-tdd/scripts/new-project/server.cjs');

const options = {
  projectName: 'demo-app',
  displayName: '데모',
  overview: '시험용',
  defaultBranch: 'main',
  branchLevel: '2',
  idRule: '없음',
  db: 'none',
  docs: [{ name: '기능구성도 v1.0', featureIds: true }],
  backend: { stack: 'none' },
  frontends: [{ stack: 'react', name: 'web' }],
};

async function withServer(fn) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-new-'));
  const server = await start({ port: 0, defaultParent: parent, openBrowser: false });
  try {
    await fn(server, parent);
  } finally {
    await server.close();
  }
}

const call = (server, p, body, token = server.token) =>
  fetch(server.url + p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { 'x-token': token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('127.0.0.1 에서만 열고, 화면은 토큰이 맞아야 연다', async () => {
  await withServer(async (server) => {
    assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const ok = await fetch(`${server.url}/?token=${server.token}`);
    assert.equal(ok.status, 200);
    const html = await ok.text();
    assert.match(html, /<form/);
    assert.match(html, /프로젝트/);
    // 기본 브랜치는 main·master 중에서 고르거나 직접 입력한다
    assert.match(html, /<select id="defaultBranchSelect"/);
    assert.match(html, /직접 입력/);
    // 브랜치 규칙은 기능ID 기준, 레벨만 고른다. 기능구성도는 필수 문서
    assert.match(html, /<select id="branchLevel"/);
    assert.match(html, /기능구성도/);
    assert.equal((await fetch(`${server.url}/`)).status, 403);
    assert.equal((await fetch(`${server.url}/?token=wrong`)).status, 403);
  });
});

test('API 는 x-token 헤더가 없으면 403', async () => {
  await withServer(async (server) => {
    assert.equal((await call(server, '/api/catalog', undefined, null)).status, 403);
    assert.equal((await call(server, '/api/generate', { options }, null)).status, 403);
  });
});

test('카탈로그와 기본 폴더를 준다', async () => {
  await withServer(async (server, parent) => {
    const r = await call(server, '/api/catalog');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(body.catalog.backends.length > 0);
    assert.equal(body.defaultParent, parent);
  });
});

test('미리보기: 만들 파일 목록과 검증 오류', async () => {
  await withServer(async (server) => {
    const good = await (await call(server, '/api/preview', { options })).json();
    assert.deepEqual(good.errors, []);
    assert.ok(good.files.includes('CLAUDE.md'));
    assert.ok(good.files.includes('frontend/web/package.json'));
    const bad = await (await call(server, '/api/preview', { options: { ...options, frontends: [] } })).json();
    assert.match(bad.errors.join(), /백엔드나 프런트/);
  });
});

test('생성: 폴더에 파일을 쓰고 git 저장소와 첫 커밋을 만든다', async () => {
  await withServer(async (server, parent) => {
    const r = await call(server, '/api/generate', { options, parentDir: parent, git: true, verify: false });
    const body = await r.json();
    assert.equal(r.status, 200, JSON.stringify(body));
    const dir = path.join(parent, 'demo-app');
    assert.equal(body.dir, dir);
    assert.ok(fs.existsSync(path.join(dir, 'CLAUDE.md')));
    assert.ok(fs.existsSync(path.join(dir, 'tools/tdd/check-test-isolation.cjs')));
    const log = execFileSync('git', ['log', '--format=%s'], { cwd: dir, encoding: 'utf8' });
    assert.match(log, /chore: team-tdd 표준으로 프로젝트 생성/);
    assert.equal(execFileSync('git', ['branch', '--show-current'], { cwd: dir, encoding: 'utf8' }).trim(), 'main');
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }).trim(), '');
  });
});

test('같은 이름의 폴더에 파일이 있으면 덮어쓰지 않는다(409)', async () => {
  await withServer(async (server, parent) => {
    fs.mkdirSync(path.join(parent, 'demo-app'));
    fs.writeFileSync(path.join(parent, 'demo-app', 'keep.txt'), 'x');
    const r = await call(server, '/api/generate', { options, parentDir: parent, git: false, verify: false });
    assert.equal(r.status, 409);
    assert.equal(fs.readFileSync(path.join(parent, 'demo-app', 'keep.txt'), 'utf8'), 'x');
  });
});

test('잘못된 입력이면 400 과 오류 목록', async () => {
  await withServer(async (server, parent) => {
    const r = await call(server, '/api/generate', { options: { ...options, projectName: '../evil' }, parentDir: parent });
    assert.equal(r.status, 400);
    assert.match((await r.json()).errors.join(), /프로젝트 이름/);
  });
});

// 한 줄 실행: npm run new-project (기본 위치는 저장소의 상위 폴더, 뒤에 준 --parent 가 이긴다)
const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'plugins/team-tdd/scripts/new-project/server.cjs');

function runCli(args) {
  const { spawn } = require('node:child_process');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER, ...args], { cwd: ROOT });
    let out = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`주소 출력 없음: ${out}`));
    }, 10000);
    child.stdout.on('data', async (d) => {
      out += d;
      const m = out.match(/(http:\/\/127\.0\.0\.1:\d+)\/\?token=([0-9a-f]+)/);
      if (!m) return;
      clearTimeout(timer);
      try {
        const r = await fetch(`${m[1]}/api/catalog`, { headers: { 'x-token': m[2] } });
        resolve((await r.json()).defaultParent);
      } catch (e) {
        reject(e);
      } finally {
        child.kill();
      }
    });
  });
}

test('package.json 의 new-project 스크립트: 저장소 상위 폴더를 기본 위치로 서버를 띄운다', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const script = pkg.scripts['new-project'];
  assert.ok(script, 'scripts.new-project');
  assert.match(script, /plugins\/team-tdd\/scripts\/new-project\/server\.cjs/);
  const args = script.split(/\s+/).slice(2); // node <server.cjs> 뒤의 인자
  assert.equal(await runCli([...args, '--no-open']), path.dirname(ROOT));
});

test('CLI 인자는 뒤에 준 값이 이긴다(npm run new-project -- --parent <폴더>)', async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-parent-'));
  assert.equal(await runCli(['--parent', '..', '--parent', other, '--no-open']), other);
});
