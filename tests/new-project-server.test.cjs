// 새 프로젝트 생성 화면(로컬 서버) 테스트
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { start } = require('../plugins/team-tdd/scripts/new-project/server.cjs');
const { writeProject } = require('../plugins/team-tdd/scripts/new-project/write.cjs');
const generateMod = require('../plugins/team-tdd/scripts/new-project/generate.cjs');
const { generate } = generateMod;

// 첫 커밋 테스트가 PC·CI 의 git 작성자 설정에 따라 달라지지 않게 환경변수로 작성자를 준다.
const IDENTITY = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
Object.assign(process.env, IDENTITY);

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

// 마켓플레이스 주소 기본값: 생성 화면을 띄운 표준 저장소의 origin
const { marketplaceUrlFrom } = require('../plugins/team-tdd/scripts/new-project/write.cjs');

function tempRepo(origin) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-std-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  if (origin) execFileSync('git', ['remote', 'add', 'origin', origin], { cwd: dir });
  return dir;
}

test('마켓플레이스 주소 기본값: 표준 저장소의 origin 주소, 계정·토큰은 지운다', () => {
  assert.equal(marketplaceUrlFrom(tempRepo('https://git.example.com/std/ai-team-standard.git')), 'https://git.example.com/std/ai-team-standard.git');
  assert.equal(marketplaceUrlFrom(tempRepo('https://hong:secret-token@git.example.com/std/ai-team-standard.git')), 'https://git.example.com/std/ai-team-standard.git');
  assert.equal(marketplaceUrlFrom(tempRepo('git@git.example.com:std/ai-team-standard.git')), 'git@git.example.com:std/ai-team-standard.git');
});

test('마켓플레이스 주소 기본값: origin 이 없거나 git 저장소가 아니면 빈 값', () => {
  assert.equal(marketplaceUrlFrom(tempRepo()), '');
  assert.equal(marketplaceUrlFrom(fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-nogit-'))), '');
});

test('카탈로그는 마켓플레이스 주소 기본값을 준다(화면이 미리 채운다)', async () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-new-'));
  const server = await start({ port: 0, defaultParent: parent, openBrowser: false, standardDir: tempRepo('https://git.example.com/std/ai-team-standard.git') });
  try {
    const body = await (await call(server, '/api/catalog')).json();
    assert.equal(body.defaultMarketplaceUrl, 'https://git.example.com/std/ai-team-standard.git');
  } finally {
    await server.close();
  }
});

// 주소의 계정·토큰 제거(화면 기본값과 화면 입력값에 같이 쓴다)
const { stripUrlCredentials } = require('../plugins/team-tdd/scripts/new-project/url.cjs');

test('주소 정화: http 계열은 사용자정보를 통째로 지운다(첫 / 앞의 마지막 @ 까지)', () => {
  assert.equal(stripUrlCredentials('https://u:p@ss@git.example.com/std/a.git'), 'https://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('https://oauth2:tok@git.example.com/std/a.git'), 'https://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('HTTP://u@git.example.com/std/a.git'), 'HTTP://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('git+https://u:tok@git.example.com/std/a.git'), 'git+https://git.example.com/std/a.git');
});

test('주소 정화: ssh 는 사용자명만 남기고 비밀번호를 지운다', () => {
  assert.equal(stripUrlCredentials('ssh://u:tok@git.example.com/std/a.git'), 'ssh://u@git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('ssh://git@git.example.com:2222/std/a.git'), 'ssh://git@git.example.com:2222/std/a.git');
  assert.equal(stripUrlCredentials('git+ssh://u:tok@git.example.com/std/a.git'), 'git+ssh://u@git.example.com/std/a.git');
});

test('주소 정화: 쿼리 문자열(private_token 등)을 지운다', () => {
  assert.equal(stripUrlCredentials('https://git.example.com/std/a.git?private_token=tok123'), 'https://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('https://u:tok@git.example.com?private_token=tok123'), 'https://git.example.com');
});

test('주소 정화: scp 형식·로컬 경로·계정 없는 주소는 그대로 둔다', () => {
  for (const u of ['git@git.example.com:std/a.git', 'https://git.example.com/std/a.git', 'C:\\std\\ai-team-standard', '/srv/std/a.git', '']) {
    assert.equal(stripUrlCredentials(u), u);
  }
});

test('마켓플레이스 주소 기본값도 같은 정화를 쓴다(ssh 비밀번호, 쿼리 토큰)', () => {
  assert.equal(marketplaceUrlFrom(tempRepo('ssh://u:tok@git.example.com/std/a.git')), 'ssh://u@git.example.com/std/a.git');
  assert.equal(marketplaceUrlFrom(tempRepo('https://git.example.com/std/a.git?private_token=tok123')), 'https://git.example.com/std/a.git');
});

test('첫 커밋: git 작성자가 없으면 커밋하지 않고 설정 방법을 알려 준다(저장소·파일은 만든다)', () => {
  const saved = { ...process.env };
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-home-'));
  try {
    for (const k of [...Object.keys(IDENTITY), 'EMAIL']) delete process.env[k];
    process.env.GIT_CONFIG_GLOBAL = path.join(home, 'gitconfig');
    fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, '');
    process.env.GIT_CONFIG_NOSYSTEM = '1';
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-new-'));
    const r = writeProject(generate(options), { parentDir: parent, git: true, verify: false });
    const step = r.steps.find((s) => s.name === 'git');
    assert.equal(step.ok, false);
    assert.match(step.message, /user\.name/);
    assert.match(step.message, /user\.email/);
    assert.match(step.message, /git config --global user\.email/);
    assert.match(step.message, /작성자/);
    assert.ok(fs.existsSync(path.join(r.dir, '.git')), 'git 저장소는 만든다');
    assert.ok(fs.existsSync(path.join(r.dir, 'CLAUDE.md')));
    // 화면에서 작성자를 주면 설정 없이도 커밋한다
    const parent2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-new-'));
    const r2 = writeProject(generate(options), { parentDir: parent2, git: true, verify: false, author: { name: 'h', email: 'h@example.invalid' } });
    assert.equal(r2.steps.find((s) => s.name === 'git').ok, true, JSON.stringify(r2.steps));
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

// ---------- v0.7.0 P1-9. 정화 뒤 :…@ 가 남으면 오류로 멈춘다 ----------

const { leftoverCredentials } = require('../plugins/team-tdd/scripts/new-project/url.cjs');
const LEFTOVER = [
  ['인코딩 안 한 / 가 든 비밀번호', 'https://hong:pa/ss99@git.example.com/std/a.git', 'pa/ss99'],
  ['# 가 든 비밀번호', 'https://hong:pa#ss99@git.example.com/std/a.git', 'pa#ss99'],
  ['scp 형식 user:토큰@', 'hong:tok99x@git.example.com:std/a.git', 'tok99x'],
  ['? 가 든 비밀번호(정화하면 https://hong:pa 가 남는다)', 'https://hong:pa?ss99@git.example.com/std/a.git', 'pa?ss99'],
  ['숫자 비밀번호 뒤 ?(정화하면 포트처럼 보인다)', 'https://hong:1234?x9@git.example.com/std/a.git', '1234?x9'],
];

test('leftoverCredentials: 스킴 뒤에 :…@ 가 남은 주소를 찾는다(포트·scp git@·로컬 경로는 아님)', () => {
  for (const [, url] of LEFTOVER) assert.equal(leftoverCredentials(url), true, url);
  for (const u of ['https://git.example.com/std/a.git', 'ssh://git@git.example.com:2222/std/a.git', 'git@git.example.com:std/a.git', 'https://git.example.com:8443/std/a.git', 'C:\\std\\ai-team-standard', '/srv/std/a.git', '']) {
    assert.equal(leftoverCredentials(u), false, u);
  }
});

test('주소 정화: 지운 뒤에도 :…@ 가 남으면 오류로 멈추고, 오류 메시지에 비밀값을 넣지 않는다', () => {
  for (const [name, url, secret] of LEFTOVER) {
    assert.throws(
      () => stripUrlCredentials(url),
      (e) => {
        assert.match(e.message, /계정·토큰/, name);
        assert.ok(!e.message.includes(secret), `${name}: 오류 메시지에 비밀값`);
        return true;
      },
      name,
    );
  }
});

test('생성 화면 입력: 정화할 수 없는 마켓플레이스 주소는 검증 오류(비밀값 없이), 생성하지 않는다', () => {
  for (const [name, marketplaceUrl, secret] of LEFTOVER) {
    const input = { projectName: 'order-portal', docs: [{ name: '기능구성도', featureIds: true }], frontends: [{ stack: 'react', name: 'web' }], marketplaceUrl };
    const errors = generateMod.validate(input);
    assert.ok(errors.some((e) => /마켓플레이스 주소/.test(e) && /계정·토큰/.test(e)), `${name}: ${errors.join(' / ')}`);
    assert.ok(!errors.join(' ').includes(secret), `${name}: 검증 오류에 비밀값`);
    assert.throws(() => generate(input), name);
  }
});

test('마켓플레이스 주소 기본값: origin 주소를 정화할 수 없으면 빈 값', () => {
  for (const [name, url] of LEFTOVER) assert.equal(marketplaceUrlFrom(tempRepo(url)), '', name);
});

test('leftoverCredentials: 정화 결과 호스트에 숫자가 아닌 포트(:비밀번호)가 남으면 찾는다(숫자 포트·IPv6 는 아님)', () => {
  assert.equal(leftoverCredentials('https://hong:pa'), true);
  assert.equal(leftoverCredentials('https://hong:pa/std/a.git'), true);
  for (const u of ['https://git.example.com:8443', 'https://git.example.com:8443/std/a.git', 'https://[::1]:8443/std/a.git', 'https://[::1]/std/a.git', 'ssh://git@git.example.com:2222/std/a.git']) {
    assert.equal(leftoverCredentials(u), false, u);
  }
  assert.equal(stripUrlCredentials('https://git.example.com:8443/std/a.git?private_token=t'), 'https://git.example.com:8443/std/a.git', '포트가 있는 주소의 쿼리 토큰은 지운다');
});

// ---------- QA 재리뷰: ':' 없는 토큰 사용자정보가 ? # / 뒤 @ 로 밀려난 주소 ----------

const TOKEN_ONLY = [
  ['? 가 든 토큰(정화하면 https://tok99q 가 남는다)', 'https://tok99q?x@git.example.com/std/a.git', 'tok99q'],
  ['# 가 든 토큰', 'https://tok99q#x@git.example.com/std/a.git', 'tok99q'],
  ['/ 가 든 토큰', 'https://tok99q/x@git.example.com/std/a.git', 'tok99q'],
];

test('주소 정화: ":" 없는 토큰 사용자정보도 ? # / 뒤에 @ 가 오면 오류로 멈추고, 오류 메시지에 비밀값을 넣지 않는다', () => {
  for (const [name, url, secret] of TOKEN_ONLY) {
    assert.throws(
      () => stripUrlCredentials(url),
      (e) => {
        assert.equal(e.name, 'UrlCredentialError', name);
        assert.ok(!e.message.includes(secret), `${name}: 오류 메시지에 비밀값`);
        return true;
      },
      name,
    );
    const errors = generateMod.validate({ projectName: 'order-portal', docs: [{ name: '기능구성도', featureIds: true }], frontends: [{ stack: 'react', name: 'web' }], marketplaceUrl: url });
    assert.ok(errors.some((e) => /마켓플레이스 주소/.test(e)), `${name}: ${errors.join(' / ')}`);
    assert.ok(!errors.join(' ').includes(secret), `${name}: 검증 오류에 비밀값`);
    assert.equal(marketplaceUrlFrom(tempRepo(url)), '', name);
  }
});

test('주소 정화: 경로 뒤 쿼리의 @ 와 인코딩된 %40 은 그대로 정화한다(오류 아님)', () => {
  assert.equal(stripUrlCredentials('https://git.example.com/std/a.git?ref=a@b'), 'https://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('https://u%40x:tok@git.example.com/std/a.git'), 'https://git.example.com/std/a.git');
  assert.equal(stripUrlCredentials('https://git.example.com/std/a%40b.git'), 'https://git.example.com/std/a%40b.git');
  assert.equal(stripUrlCredentials('https://tok@git.example.com/std/a.git'), 'https://git.example.com/std/a.git');
});
