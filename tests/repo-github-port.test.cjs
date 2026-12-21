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
  assert.match(w, /actions\/checkout@v4/);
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
  assert.ok(install.includes('claude plugin marketplace add harrison-kook/ai-team-standard'), '짧은 형식');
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
  const bad = [new RegExp('bip' + 'ams', 'i'), new RegExp('time' + 'soft', 'i'), new RegExp('mam' + 'moth', 'i')];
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
