// 새 프로젝트 생성 화면의 표시 로직 테스트: 버튼 비활성 이유, 기준 문서 안내
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.resolve(__dirname, '../plugins/team-tdd/scripts/new-project');
const { blockedReason } = require(path.join(DIR, 'ui-logic.cjs'));
const { start } = require(path.join(DIR, 'server.cjs'));

test('버튼 비활성 이유: 오류가 없으면 안내 없음(null)', () => {
  assert.equal(blockedReason([]), null);
  assert.equal(blockedReason(undefined), null);
});

test('버튼 비활성 이유: 남은 오류 수와 첫 항목', () => {
  const r = blockedReason(['프로젝트 이름은 …', '백엔드나 프런트 앱을 하나 이상 고르세요.']);
  assert.equal(r.count, 2);
  assert.equal(r.first, '프로젝트 이름은 …');
  assert.match(r.text, /2/);
  assert.match(r.text, /프로젝트 이름은 …/);
  const one = blockedReason(['기능구성도 문서 이름을 하나 입력하세요.']);
  assert.equal(one.count, 1);
  assert.match(one.text, /기능구성도 문서 이름/);
});

// 화면 스크립트에서 최상위 함수 하나의 소스를 꺼낸다(다음 줄 첫 칸의 '}' 까지)
function fnSource(html, name) {
  const start = html.search(new RegExp(`^(async )?function ${name}\\(`, 'm'));
  assert.ok(start >= 0, `화면에 ${name} 함수가 있다`);
  const end = html.indexOf('\n}\n', start);
  assert.ok(end > start, `${name} 함수의 끝`);
  return html.slice(start, end + 2);
}

async function servedHtml() {
  const server = await start({ port: 0, defaultParent: fs.mkdtempSync(path.join(os.tmpdir(), 'tdd-ui-')), openBrowser: false });
  try {
    return await (await fetch(`${server.url}/?token=${server.token}`)).text();
  } finally {
    await server.close();
  }
}

test('화면: 버튼 바로 옆에 비활성 이유 자리, 미리보기가 blockedReason 으로 채운다', async () => {
  const html = await servedHtml();
  // 서버가 ui-logic 을 화면에 넣는다(외부 스크립트 없이)
  assert.doesNotMatch(html, /__UI_LOGIC__/);
  assert.match(html, /function blockedReason\(/);
  // 안내 자리는 버튼을 감싼 요소의 바로 다음 요소다(사이에 다른 요소 없음)
  assert.match(html, /<button[^>]*\bid="generate"[^>]*>[^<]*<\/button><\/p>\s*<p[^>]*\bid="generateBlocked"/, '안내는 버튼 바로 아래');
  assert.match(html, /<button[^>]*\bid="generate"[^>]*aria-describedby="generateBlocked"/);
  // 미리보기가 안내를 채우고, 누르면 확인할 것 패널로 간다
  assert.match(fnSource(html, 'preview'), /blockedReason\(/);
  assert.match(fnSource(html, 'showBlocked'), /scrollIntoView/);
});

// showBlocked 를 가짜 DOM 에서 돌린다
function runShowBlocked(html) {
  const box = { hidden: true, dataset: {}, children: [], replaced: 0, replaceChildren(...c) { this.children = c; this.replaced++; } };
  const ctx = {
    $: (id) => (id === 'generateBlocked' ? box : { firstElementChild: null }),
    el: (tag, attrs, ...children) => ({ tag, attrs, children }),
    setTimeout: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(fnSource(html, 'showBlocked'), ctx);
  return { box, show: (r) => ctx.showBlocked(r) };
}

test('화면: 비활성 이유(role=status)는 문구가 바뀔 때만 다시 그린다(스크린리더 반복 낭독 방지)', async () => {
  const html = await servedHtml();
  assert.match(html, /id="generateBlocked"[^>]*role="status"|role="status"[^>]*id="generateBlocked"/);
  const { box, show } = runShowBlocked(html);
  const a = blockedReason(['프로젝트 이름은 …']);
  show(a);
  assert.equal(box.hidden, false);
  const after = box.replaced;
  assert.ok(after >= 1, '처음에는 그린다');
  show(blockedReason(['프로젝트 이름은 …'])); // 같은 문구(입력할 때마다 미리보기가 다시 부른다)
  assert.equal(box.replaced, after, '같은 문구면 다시 그리지 않는다');
  show(blockedReason(['프로젝트 이름은 …', '백엔드나 프런트 앱을 하나 이상 고르세요.']));
  assert.equal(box.replaced, after + 1, '문구가 바뀌면 다시 그린다');
  show(null);
  assert.equal(box.hidden, true);
  assert.equal(box.children.length, 0, '오류가 없으면 비운다');
  show(a);
  assert.equal(box.hidden, false);
  assert.ok(box.children.length > 0, '다시 생기면 다시 그린다');
});

test('화면: 오류 강조 배경색은 :root 변수 하나로 둔다', async () => {
  const html = await servedHtml();
  const root = html.match(/:root\s*\{[^}]*\}/);
  assert.ok(root, ':root 변수 블록');
  const m = root[0].match(/--err-bg:\s*(#[0-9a-f]{3,8})/i);
  assert.ok(m, ':root 에 --err-bg');
  const uses = html.split(m[1]).length - 1;
  assert.equal(uses, 1, '색 값은 :root 에만 있고 나머지는 var(--err-bg)');
  assert.match(html, /\.blocked\s*\{[^}]*background:\s*var\(--err-bg\)/);
  assert.match(html, /li\.focus\s*\{[^}]*background:\s*var\(--err-bg\)/);
});

test('화면: 기준 문서는 이름만 입력하고 원본은 project-docs/specs/ 에 커밋한다고 안내', async () => {
  const html = await servedHtml();
  const legend = html.indexOf('<legend>기준 문서');
  assert.ok(legend > 0);
  const fieldset = html.slice(legend, html.indexOf('</fieldset>', legend));
  assert.match(fieldset, /이름만 입력/);
  assert.match(fieldset, /project-docs\/specs\//);
});

test('마켓플레이스 주소 입력란은 카탈로그의 기본값(표준 저장소 origin)으로 미리 채운다', () => {
  const html = fs.readFileSync(path.join(DIR, 'ui.html'), 'utf8');
  assert.match(html, /\$\('marketplaceUrl'\)\.value = data\.defaultMarketplaceUrl \|\| ''/);
});

test('만든 뒤 안내(remoteHint): 플랫폼별 원격 저장소 안내, GitHub 는 workflow 권한', () => {
  const { remoteHint } = require(path.join(DIR, 'ui-logic.cjs'));
  assert.match(remoteHint('gitlab'), /GitLab 원격 저장소는 직접 만들어/);
  assert.doesNotMatch(remoteHint('gitlab'), /GitHub/);
  assert.match(remoteHint('github'), /GitHub 원격 저장소는 직접 만들어/);
  assert.match(remoteHint('github'), /gh auth refresh -s workflow/);
  assert.match(remoteHint(undefined), /GitLab/, '없으면 GitLab');
});
