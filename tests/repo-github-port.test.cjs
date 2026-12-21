// 이 저장소(ai-team-standard)의 GitHub 이식: Actions 워크플로, PR 템플릿, 자동 머지 GitHub 갈래, 설치 안내, 사내 프로젝트 이름 정리.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const readRepo = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const GITHUB_URL = 'https://github.com/harrison-kook/ai-team-standard';
const WORKFLOW = '.github/workflows/ci.yml';
const REQUIRED_CHECK = 'team-tdd-standard';

test('GitHub Actions: .gitlab-ci.yml 의 test 잡과 같은 검사(node:22, git 사용자 설정, npm test)를 PR 과 main push 에서 돈다', () => {
  const w = readRepo(WORKFLOW);
  assert.match(w, /^on:\s*\n\s+pull_request:/m, 'PR 에서 실행');
  assert.match(w, /push:\s*\n\s+branches:\s*\[main\]/, 'main push 에서 실행');
  assert.match(w, /^\s+test:\s*$/m, '잡 이름 test(GitLab 과 같음)');
  assert.match(w, /container:\s*node:22/);
  assert.match(w, /uses:\s*actions\/checkout@[0-9a-f]{40} # v4/, 'checkout 은 v4 커밋 SHA 고정');
  assert.ok(w.includes('git config --global user.name ci && git config --global user.email ci@example.invalid'), 'git 사용자 설정');
  assert.match(w, /run:\s*npm test/);
  assert.match(w, /permissions:\s*\n\s+contents:\s*read/);
  // .gitlab-ci.yml 은 미러 기간 동안 남긴다
  assert.match(readRepo('.gitlab-ci.yml'), /npm test/);
});

test('GitHub Actions: 필수 체크용 집계 잡 하나(team-tdd-standard)가 test 결과를 모은다', () => {
  const w = readRepo(WORKFLOW);
  const i = w.indexOf(`  ${REQUIRED_CHECK}:`);
  assert.ok(i >= 0, `집계 잡 ${REQUIRED_CHECK}`);
  const job = w.slice(i);
  assert.match(job, /if:\s*always\(\)/, '앞 잡이 실패해도 돈다');
  assert.match(job, /needs:\s*\[test\]/);
  assert.match(job, /needs\.test\.result/);
  assert.ok(w.includes(`필수 체크`), '필수 체크 이름 안내 주석');
});

test('PR 템플릿: .github/pull_request_template.md 가 GitLab MR 템플릿과 같은 항목이다', () => {
  const gl = readRepo('.gitlab/merge_request_templates/Default.md');
  const gh = readRepo('.github/pull_request_template.md');
  const items = (s) => s.split('\n').filter((l) => /^## |^- \[ \] /.test(l));
  assert.ok(items(gl).length >= 10);
  assert.deepEqual(items(gh), items(gl));
});

test('CLAUDE.md: 자동 머지 예외에 GitLab(glab)과 GitHub(gh --match-head-commit, 저장소 설정·필수 체크 확인) 두 갈래', () => {
  const line = readRepo('CLAUDE.md').split('\n').find((l) => l.startsWith('- 예외(이 저장소만)'));
  assert.ok(line, '예외 줄');
  assert.ok(line.includes('glab mr merge <번호> --auto-merge'), 'GitLab 갈래');
  assert.ok(line.includes('gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>'), 'GitHub 갈래');
  assert.match(line, /자동 머지 허용/);
  assert.ok(line.includes(REQUIRED_CHECK), '필수 체크 이름');
  assert.match(line, /PR/);
});

test('결정 repo-auto-merge: GitHub 갈래(설정·필수 체크 확인 뒤 --match-head-commit, 안 맞으면 예약하지 않음)', () => {
  const d = readRepo('docs/decisions/20261211-repo-auto-merge.md');
  assert.ok(d.includes('gh pr merge <번호> --auto --merge --match-head-commit <HEAD 해시>'));
  assert.ok(d.includes(REQUIRED_CHECK));
  assert.match(d, /자동 머지 허용/);
  assert.match(d, /예약하지 않는다/);
});

test('결정 repo-github-port: GitHub 에서 작업·PR, GitLab 은 미러, 이력은 main 만 noreply·사내 프로젝트 정리', () => {
  const name = fs.readdirSync(path.join(REPO, 'docs/decisions')).find((f) => /^\d{8}-repo-github-port\.md$/.test(f));
  assert.ok(name, 'docs/decisions/YYYYMMDD-repo-github-port.md');
  const d = readRepo(`docs/decisions/${name}`);
  assert.ok(d.includes(GITHUB_URL));
  assert.match(d, /미러/);
  assert.match(d, /noreply/);
  assert.match(d, /사내 프로젝트/);
  assert.ok(d.includes(REQUIRED_CHECK));
  assert.ok(d.includes('.gitlab-ci.yml'));
});

test('설치 안내: getting-started·README 가 GitHub 주소 기준, GitLab 은 "보관 전까지" 병기', () => {
  const s = readRepo('docs/getting-started.md');
  const install = s.slice(s.indexOf('## 2. 플러그인 설치')).split('\n## ')[0];
  assert.ok(install.includes(`claude plugin marketplace add ${GITHUB_URL}.git`), '전체 주소');
  assert.doesNotMatch(install, /marketplace add harrison-kook\//, '설치 예시는 git HTTPS 형식(짧은 owner/repo 형식은 SSH 를 먼저 시도)');
  assert.match(install, /SSH/, '짧은 형식을 쓰지 않는 이유');
  assert.ok(install.includes('claude plugin marketplace list'), '설치 확인: 마켓플레이스 등록');
  assert.match(install, /보관 전까지/);
  assert.ok(install.includes('https://<gitlab-host>/<group>/<repo>.git'), 'GitLab 은 자리표시자');
  assert.doesNotMatch(s, /보통 사내 GitLab/);
  const readme = readRepo('README.md');
  const r = readme.slice(readme.indexOf('## 설치')).split('\n## ')[0];
  assert.ok(r.includes(`claude plugin marketplace add ${GITHUB_URL}.git`));
  assert.match(r, /보관 전까지/);
});

test('공개 대비: 저장소 파일에 사내 프로젝트 이름·회사 도메인·사내 호스트가 없다', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: REPO, encoding: 'utf8' }).split('\n').filter(Boolean);
  // 패턴을 쪼개 이 파일 자체가 걸리지 않게 한다
  const bad = [new RegExp('bip' + 'ams', 'i'), new RegExp('time' + 'soft', 'i'), new RegExp('mam' + 'moth', 'i'), new RegExp('ko' + 'ok05', 'i')];
  const hits = [];
  for (const f of files) {
    const p = path.join(REPO, f);
    if (!fs.existsSync(p) || fs.statSync(p).size > 2_000_000) continue;
    const text = fs.readFileSync(p, 'utf8');
    for (const re of bad) if (re.test(text)) hits.push(`${f}: ${re}`);
  }
  assert.deepEqual(hits, []);
  assert.match(readRepo('docs/decisions/20261207-standard-plugin.md'), /사내 프로젝트/);
});

// ---------- remote-setup.md: GitHub 이식을 실제로 따라 해 본 대조 결과 반영 ----------
const PLUGIN = path.join(REPO, 'plugins/team-tdd');
const REMOTE_SETUP = 'plugins/team-tdd/templates/project-docs/guide/remote-setup.md';
const github = () => readRepo(REMOTE_SETUP).split('\n## GitLab')[0];

test('remote-setup: gh repo create --push 는 guard-push hook 이 막지 않는다(실제 동작) — Claude 에게 시키지 않는다', () => {
  const line = github().split('\n').find((l) => l.includes('`--push`'));
  assert.ok(line, '--push 안내 줄');
  assert.match(line, /막지 않는다/);
  assert.match(line, /Claude 에게 시키지 않는다/);
});

test('remote-setup: 비공개로 만들어 확인한 뒤 공개로 바꾸는 순서(gh repo edit --visibility public, 되돌릴 수 없음)', () => {
  const s = github();
  assert.ok(s.includes('gh repo edit <owner>/<repo> --visibility public --accept-visibility-change-consequences'));
  assert.match(s, /비공개로 만들/);
  assert.match(s, /되돌릴 수 없다/);
});

test('remote-setup: 첫 push 확인은 원격 해시와 로컬 해시 비교', () => {
  const s = github();
  assert.ok(s.includes('gh api repos/<owner>/<repo>/commits/{{DEFAULT_BRANCH}} --jq .sha'));
  assert.ok(s.includes('git rev-parse {{DEFAULT_BRANCH}}'));
});

test('remote-setup: 워크플로 파일 없이 첫 push 한 경우(Actions 가 안 돌고 필수 체크가 화면 목록에 없다 → API 로 보호, 첫 PR 에서 돈다)', () => {
  const s = github();
  const i = s.indexOf('워크플로 파일 없이');
  assert.ok(i >= 0, '워크플로 없는 첫 push 안내');
  const part = s.slice(i, i + 800);
  assert.match(part, /Actions/);
  assert.match(part, /API/);
  assert.match(part, /첫 PR/);
});

test('remote-setup: PR 필수를 API 로(required_approving_review_count 0), 공개 저장소 Actions 설정(GITHUB_TOKEN 읽기 전용·포크 PR 승인)', () => {
  const s = github();
  assert.ok(s.includes('"required_pull_request_reviews":{"required_approving_review_count":0}'));
  assert.ok(s.includes('default_workflow_permissions=read'));
  assert.match(s, /포크/);
});

test('remote-setup: 플러그인(마켓플레이스) 설치 확인 단계 — 등록·설치 목록 확인, 체크리스트', () => {
  const s = readRepo(REMOTE_SETUP);
  assert.match(s, /^### \d+\. .*설치 확인/m);
  for (const x of ['claude plugin marketplace list', 'claude plugin list', 'team-tdd@ai-team-standard']) assert.ok(s.includes(x), x);
  assert.match(s, /^- \[ \] .*설치 확인/m, '체크리스트');
});

test('버전: 템플릿을 바꿨으니 0.9.4, README 변경 기록', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin/plugin.json'), 'utf8')).version, '0.9.4');
  assert.match(readRepo('README.md'), /^- 0\.9\.4: /m);
});

// ---------- 공개 전 독립 확인 반영: 워크플로 보안, 판 고정, 보호 JSON, 문서 정정 ----------

test('워크플로 보안: pull_request_target 없음, secrets 참조 없음, write 권한 없음(contents: read 명시)', () => {
  const w = readRepo(WORKFLOW);
  assert.doesNotMatch(w, /pull_request_target/, '포크 PR 에 쓰기 토큰·비밀값을 주는 트리거 금지');
  assert.doesNotMatch(w, /secrets\./, 'secrets 참조 금지');
  assert.doesNotMatch(w, /:\s*write\b/, 'write 권한 금지');
  assert.doesNotMatch(w, /write-all/, 'write-all 금지');
  assert.match(w, /^permissions:\s*\n\s+contents:\s*read\s*$/m, '최상위 permissions 에 contents: read 명시');
  const perms = w.split('\n').filter((l) => /^\s*permissions:/.test(l));
  assert.equal(perms.length, 1, 'permissions 는 최상위 한 곳만(잡별로 넓히지 않는다)');
});

test('워크플로 판 고정: 모든 uses 는 40자 커밋 SHA + 버전 태그 주석, checkout 은 persist-credentials: false', () => {
  const w = readRepo(WORKFLOW);
  const uses = w.split('\n').filter((l) => /^\s*-?\s*uses:/.test(l));
  assert.ok(uses.length >= 1);
  for (const l of uses) assert.match(l, /uses:\s*[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+(\.\d+)*\s*$/, l);
  const i = w.indexOf('actions/checkout@');
  const step = w.slice(i, i + 200);
  assert.match(step, /with:\s*\n\s+persist-credentials:\s*false/, 'checkout 이 토큰을 .git/config 에 남기지 않는다');
});

test('remote-setup 5단계: 보호 JSON 은 checks(context + GitHub Actions 앱 id 15368), .github/ 변경은 사람이 확인, 포크 PR 승인은 all outside collaborators', () => {
  const s = github();
  assert.ok(s.includes('"required_status_checks":{"strict":false,"checks":[{"context":"team-tdd","app_id":15368}]}'), 'checks 형태');
  assert.doesNotMatch(s, /"contexts":\[/, 'contexts 형태(앱 무관 이름 일치)는 쓰지 않는다');
  assert.match(s, /15368.*GitHub Actions|GitHub Actions.*15368/, '15368 이 무엇인지');
  assert.ok(s.includes(".required_status_checks.checks"), '확인 명령');
  assert.match(s, /`\.github\/`.*사람이 확인/, '.github/ 변경은 사람이 확인');
  assert.match(s, /all outside collaborators/i, '포크 PR 실행 승인 권장값');
});

test('문서 정정: getting-started 표준 버전은 현재 plugin.json 값, PR·MR 템플릿 격리 검사 경로는 이 저장소 실제 경로', () => {
  const ver = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin/plugin.json'), 'utf8')).version;
  assert.ok(readRepo('docs/getting-started.md').includes(`- 표준 버전: team-tdd ${ver}.`), `표준 버전 ${ver}`);
  const iso = 'node plugins/team-tdd/scripts/check-test-isolation.cjs origin/main';
  assert.ok(fs.existsSync(path.join(REPO, 'plugins/team-tdd/scripts/check-test-isolation.cjs')));
  for (const f of ['.github/pull_request_template.md', '.gitlab/merge_request_templates/Default.md']) {
    const t = readRepo(f);
    assert.ok(t.includes(`(\`${iso}\`)`), `${f}: ${iso}`);
    assert.doesNotMatch(t, /tools\/tdd\/check-test-isolation/, `${f}: 이 저장소에 없는 경로`);
  }
});

test('GitHub Actions: 컨테이너(root) 안에서 git 이 작업 폴더를 믿도록 체크아웃 직후 safe.directory 를 더한다(다른 git 단계보다 먼저)', () => {
  const w = readRepo(WORKFLOW);
  const job = w.slice(w.indexOf('  test:'), w.indexOf(`  ${REQUIRED_CHECK}:`));
  const safe = job.indexOf('git config --global --add safe.directory "$GITHUB_WORKSPACE"');
  assert.ok(safe >= 0, 'safe.directory 단계');
  assert.ok(job.indexOf('actions/checkout@') < safe, '체크아웃 뒤');
  for (const later of ['git config --global user.name', 'npm test']) {
    const i = job.indexOf(later);
    assert.ok(i > safe, `${later} 보다 먼저`);
  }
});
