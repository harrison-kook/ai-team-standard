// 스킬·에이전트·규칙·템플릿 문서에 꼭 있어야 할 안내가 빠지지 않았는지 본다(문구가 아니라 핵심 명령·항목).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PLUGIN = path.resolve(__dirname, '../plugins/team-tdd');
const read = (p) => fs.readFileSync(path.join(PLUGIN, p), 'utf8');
/** "## 제목" 또는 번호 단계("3. **브랜치**")처럼 한 덩어리를 잘라 본다 */
const section = (text, start) => {
  const i = text.indexOf(start);
  assert.ok(i >= 0, `"${start}" 가 없다`);
  return text.slice(i);
};

// ---------- 1. 브랜치 push 대상 ----------

test('new-feature: 브랜치는 --no-track 으로 만들고 첫 push 는 대상을 준다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = section(s, '3. **브랜치**').split('\n4. ')[0];
  assert.match(step, /--no-track/);
  assert.match(step, /git push -u origin <브랜치>/);
});

test('공통 규칙: 브랜치 upstream 과 대상 없는 push 를 다룬다', () => {
  const s = read('rules/core.md');
  assert.match(s, /--no-track/);
  assert.match(s, /git push -u origin <브랜치>/);
});

test('write-mr-description·init-project: 대상 없는 git push 를 쓰지 않는다', () => {
  assert.match(read('skills/write-mr-description/SKILL.md'), /대상 없는 `git push`/);
  assert.match(read('skills/init-project/SKILL.md'), /--no-track/);
});

// ---------- 5. git 작성자 ----------

test('team-setup: git 작성자(user.name·user.email) 확인 단계가 있다', () => {
  const s = read('templates/project-docs/guide/team-setup.md');
  assert.match(s, /git config --global user\.name/);
  assert.match(s, /git config --global user\.email/);
  assert.match(s, /git config user\.email/, '확인 명령');
});

// ---------- 2. 테스트 밖 동작을 implementer 가 정하지 않는다 ----------

test('implement-to-tests: 테스트·결정에 없는 사용자 동작은 정하지 않고 미결 초안으로 남긴다', () => {
  const s = read('skills/implement-to-tests/SKILL.md');
  assert.match(s, /테스트·결정에 없는 사용자 동작/);
  assert.match(s, /최소 구현에서 멈/);
  assert.match(s, /project-docs\/open-issues\//);
  assert.match(s, /_template\.md/, '미결 형식(템플릿)을 따른다');
});

test('implementer 에이전트: 보고에 정하지 않은 동작 목록과 미결 초안 경로가 있다', () => {
  const s = read('agents/implementer.md');
  assert.match(s, /테스트·결정에 없는 사용자 동작/);
  const report = section(s, '## 끝낼 때 보고');
  assert.match(report, /정하지 않은 동작/);
  assert.match(report, /미결 초안/);
});

test('new-feature: 구현 보고의 정하지 않은 동작은 사용자에게 묻고 기록한다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = section(s, '6. **구현**').split('\n7. ')[0];
  assert.match(step, /정하지 않은 동작/);
  assert.match(step, /record-decision/);
});

// ---------- 3. 화면 기능은 실제로 띄워 확인한다 ----------

test('new-feature: 화면이 있는 기능은 실제로 띄워 확인하고 스크린샷·화면설계서 대조를 남긴다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = section(s, '7. **점검**').split('\n8. ')[0];
  assert.match(step, /실제로 띄워/);
  assert.match(step, /`run`/, 'tdd.config.json 의 실행 명령');
  assert.match(step, /스크린샷/);
  assert.match(step, /다른 포트/);
  assert.match(step, /화면설계서/);
  assert.match(step, /차이/);
});

test('review-mr·MR 템플릿: 실제 실행 확인과 화면설계서 대조 항목', () => {
  const review = read('skills/review-mr/SKILL.md');
  assert.match(review, /실제로 띄워/);
  assert.match(review, /스크린샷/);
  assert.match(review, /화면설계서/);
  const mr = read('templates/gitlab/merge_request_templates/Default.md');
  assert.match(mr, /실제로 띄워/);
  assert.match(mr, /스크린샷/);
});

test('init-project: 프로필의 실행 명령(run)을 사용자에게 확인해 넣는다', () => {
  const s = read('skills/init-project/SKILL.md');
  const sec4 = s.split('## 4. tdd.config.json')[1].split('\n## ')[0];
  assert.match(sec4, /`run`/);
  assert.match(s, /실행 명령/);
});

test('review-mr: 기존 테스트를 고치거나 지운 test: 커밋은 약하게 바꾼 것이 아닌지 본다', () => {
  const item1 = read('skills/review-mr/SKILL.md').split('\n').find((l) => l.startsWith('1. 테스트 격리'));
  assert.match(item1, /기존 테스트를 고치거나 지운 test: 커밋은 약하게 바꾼 것이 아닌지 본다/);
});

// ---------- v0.7.0 P1-1. 사람 리뷰 게이트와 재개 ----------

test('new-feature: 멈춤 지점을 나열하고, 기본안으로 진행하지 않고 질문한 뒤 턴을 끝낸다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const gate = section(s, '## 멈춤 지점').split('\n## ')[0];
  assert.match(gate, /기본안으로 진행하지 않/);
  assert.match(gate, /턴을 끝낸다/);
  for (const stop of ['미결', '스텁 시그니처', '테스트 리뷰', '정하지 않은 동작', '명세와 다르', '실제 실행', 'push']) {
    assert.ok(gate.includes(stop), `멈춤 지점 목록에 "${stop}" 가 없다`);
  }
  assert.match(gate, /답이 없다고 진행하지 않는다|답이 올 때까지/);
  // 단계 본문에서도 멈춤을 가리킨다
  assert.match(section(s, '4. **스텁**').split('\n5. ')[0], /멈춤 지점/);
});

test('new-feature: 답 대기 중 세션이 끝났을 때 재개 절차(브랜치·마지막 커밋·진행 표시·미결)', () => {
  const s = read('skills/new-feature/SKILL.md');
  const resume = section(s, '## 재개').split('\n## ')[0];
  assert.match(resume, /git branch --show-current/);
  assert.match(resume, /git log --oneline origin\/<기본 브랜치>\.\.HEAD/);
  assert.match(resume, /git status/);
  assert.match(resume, /tdd-flow\.cjs" status|tdd-flow status/);
  assert.match(resume, /list-docs\.cjs --open/);
  assert.match(resume, /chore:/);
  assert.match(resume, /test:/);
  assert.match(resume, /다시 묻/, '대기 중이던 질문을 다시 묻는다');
});

test('dev-workflow: 멈춤 지점에서 기다리는 것과 재개 요청 예시', () => {
  const s = read('templates/project-docs/guide/dev-workflow.md');
  assert.match(s, /멈춤 지점/);
  assert.match(s, /이어서 해줘|이어서 진행해줘/);
});

// ---------- v0.7.0 P1-12. 화면 대조·DB 스크립트 스킬 ----------

const frontmatterName = (s) => (/^---\n[\s\S]*?^name:\s*(\S+)/m.exec(s) || [])[1];

test('compare-screens 스킬: 실제로 띄우고(포트 충돌 시 다른 포트) 화면설계서 스크린샷과 대조해 차이 목록을 남긴다', () => {
  const s = read('skills/compare-screens/SKILL.md');
  assert.equal(frontmatterName(s), 'compare-screens');
  assert.match(s, /^description: .+/m);
  assert.match(s, /`run`/, 'tdd.config.json 의 실행 명령');
  assert.match(s, /다른 포트/);
  assert.match(s, /끄지 않는다/, '이미 떠 있는 프로세스는 끄지 않는다');
  assert.match(s, /\/api/, '프런트 프록시가 가리키는 백엔드 포트');
  assert.match(s, /스크린샷/);
  assert.match(s, /화면설계서/);
  assert.match(s, /프로토타입/);
  assert.match(s, /차이 목록/);
  assert.match(s, /local\//);
  assert.match(s, /open-issues|미결/);
  assert.match(s, /record-decision/);
});

test('db-script 스킬: project-docs/db/ 에 DDL·DML 스크립트를 쓰고 실행은 사람이 한다', () => {
  const s = read('skills/db-script/SKILL.md');
  assert.equal(frontmatterName(s), 'db-script');
  assert.match(s, /project-docs\/db\//);
  assert.match(s, /DDL/);
  assert.match(s, /DML/);
  assert.match(s, /실행은 사람이 한다/);
  assert.match(s, /실행하지 않는다/);
  assert.match(s, /되돌리기/);
  assert.match(s, /접속 정보/);
  assert.match(s, /WHERE/);
});

test('스킬 목록: README·템플릿 CLAUDE.md 에 compare-screens·db-script, new-feature 점검 단계가 화면 대조 스킬을 쓴다', () => {
  const readme = fs.readFileSync(path.join(PLUGIN, '../../README.md'), 'utf8');
  const tpl = read('templates/CLAUDE.md');
  for (const name of ['compare-screens', 'db-script']) {
    assert.match(readme.split('\n').find((l) => l.startsWith('| 스킬 |')), new RegExp(`\`${name}\``), `README 스킬 목록에 ${name}`);
    assert.match(tpl.split('\n').find((l) => l.startsWith('| 반복 절차 |')), new RegExp(`\`${name}\``), `템플릿 CLAUDE.md 반복 절차에 ${name}`);
  }
  const step7 = section(read('skills/new-feature/SKILL.md'), '7. **점검**').split('\n8. ')[0];
  assert.match(step7, /compare-screens/);
});

// ---------- v0.7.0 P1-4. 브랜치 이름 규칙 ----------

test('new-feature·init-project: 2레벨 ID 브랜치, 점(.)↔하이픈(-) 변환, 기능ID 없는 공통 작업 브랜치', () => {
  const step3 = section(read('skills/new-feature/SKILL.md'), '3. **브랜치**').split('\n4. ')[0];
  const init4 = read('skills/init-project/SKILL.md').split('\n').find((l) => l.startsWith('4. 브랜치 이름 규칙'));
  for (const [name, s] of [['new-feature 3단계', step3], ['init-project 4번', init4]]) {
    assert.match(s, /2레벨/, name);
    assert.match(s, /점\(\.\)/, name);
    assert.match(s, /하이픈\(-\)/, name);
    assert.match(s, /feature\/common-/, name);
  }
});

// ---------- v0.7.0 P1-5. 화면 기능 미결 체크리스트, 웹 접근성 ----------

test('new-feature: 화면 기능 미결 체크리스트(검색 대상·정렬·페이징·코드값·권한·노출)를 미결 확인 단계에서 쓴다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const list = section(s, '## 화면 기능 미결 체크리스트').split('\n## ')[0];
  for (const k of ['검색 대상', '정렬', '페이징', '코드값', '권한', '노출']) assert.ok(list.includes(k), `체크리스트에 ${k}`);
  assert.match(section(s, '2. **미결 확인**').split('\n3. ')[0], /화면 기능 미결 체크리스트/);
});

test('new-feature·review-mr: 웹 접근성 점검(본문 바로가기, 색 대비 4.5:1·3:1, hash 라우팅 앵커 링크)', () => {
  const s = read('skills/new-feature/SKILL.md');
  const a11y = section(s, '## 웹 접근성 점검').split('\n## ')[0];
  assert.match(a11y, /본문 바로가기/);
  assert.match(a11y, /4\.5:1/);
  assert.match(a11y, /3:1/);
  assert.match(a11y, /hash 라우팅/);
  assert.match(a11y, /앵커/);
  assert.match(a11y, /화면을 바꾸/);
  assert.match(section(s, '7. **점검**').split('\n8. ')[0], /웹 접근성 점검/);
  const review = read('skills/review-mr/SKILL.md');
  assert.match(review, /웹 접근성/);
  assert.match(review, /4\.5:1/);
  assert.match(review, /hash 라우팅/);
});

// ---------- v0.7.0 P1-6. write-spec-tests: within 영역 조회, 미결은 open-issues/ ----------

test('write-spec-tests: 화면 테스트는 within(영역) 안에서 찾고, 미결은 open-issues/ 에서 찾고 남긴다', () => {
  const s = read('skills/write-spec-tests/SKILL.md');
  assert.match(s, /within\(/);
  assert.match(s, /공통 레이아웃/);
  assert.match(s, /project-docs\/open-issues\//);
  assert.match(s, /decisions\/ 가 아니라|decisions\/ 아님|decisions\/에서 찾지 않/);
  assert.match(s, /list-docs\.cjs --open/);
  const agent = read('agents/test-writer.md');
  assert.match(agent, /project-docs\/open-issues\//);
});

// ---------- v0.7.0 P1-7. 스타일 커밋 ----------

test('스타일 커밋 규칙: style: 접두어, 담당(진행 중 implementer, 진행 표시를 지운 뒤 메인 세션), feat 뒤', () => {
  const core = read('rules/core.md');
  assert.match(core, /`style:`/);
  const tdd = read('templates/project-docs/guide/tdd.md');
  const sec = section(tdd, '## 스타일 커밋').split('\n## ')[0];
  assert.match(sec, /`style:`/);
  assert.match(sec, /implementer/);
  assert.match(sec, /메인 세션/);
  assert.match(sec, /feat/);
  assert.match(sec, /뒤/);
  assert.match(sec, /WARN/, 'test 보다 앞서면 격리 검사 WARN');
  assert.match(sec, /동작이 바뀌면/);
  assert.match(read('skills/new-feature/SKILL.md'), /`style:`/);
  assert.match(read('skills/implement-to-tests/SKILL.md'), /`style:`/);
});

// ---------- v0.7.0 P1-8. 의존성 추가 승인 ----------

test('의존성 추가·버전 변경은 사람 승인: implementer·implement-to-tests·write-spec-tests·new-feature 멈춤 지점·공통 규칙', () => {
  for (const p of ['agents/implementer.md', 'skills/implement-to-tests/SKILL.md', 'skills/write-spec-tests/SKILL.md', 'rules/core.md']) {
    assert.match(read(p), /의존성/, p);
    assert.match(read(p), /승인/, p);
  }
  const gate = section(read('skills/new-feature/SKILL.md'), '## 멈춤 지점').split('\n## ')[0];
  assert.match(gate, /의존성/);
  assert.match(section(read('agents/implementer.md'), '## 끝낼 때 보고'), /의존성/);
});

// ---------- v0.7.0 P1-10. 진행 중 스텁 수정, 가드 범위, 보강 테스트 재리뷰 ----------

test('new-feature: 진행 중 스텁 수정 절차(tdd-flow end → chore: → start), 가드 범위(빌드 파일), 보강 테스트 재리뷰 조건', () => {
  const s = read('skills/new-feature/SKILL.md');
  const stub = section(s, '## 진행 중 스텁 수정').split('\n## ')[0];
  assert.match(stub, /tdd-flow\.cjs" end|tdd-flow end/);
  assert.match(stub, /chore:/);
  assert.match(stub, /tdd-flow\.cjs" start|tdd-flow start/);
  assert.match(stub, /멈춤 지점|사용자/);
  const guard = section(s, '## 가드 범위').split('\n## ')[0];
  assert.match(guard, /`main`/);
  assert.match(guard, /`test`/);
  assert.match(guard, /빌드 파일/);
  assert.match(guard, /package\.json|build\.gradle|pom\.xml/);
  assert.match(guard, /막지 않는다/);
  const rr = section(s, '## 보강 테스트 재리뷰').split('\n## ')[0];
  assert.match(rr, /리뷰한 뒤/);
  assert.match(rr, /test:/);
  assert.match(rr, /git diff/);
  assert.match(rr, /implementer/);
});

// ---------- v0.7.0 P1-11. 머지는 사람, auto-merge 예약 조건, MR 스크린샷 첨부 ----------

test('공통 규칙·write-mr-description: 머지는 사람, auto-merge 예약은 CLAUDE.md 허용 + head_pipeline 확인 뒤 --sha', () => {
  const core = read('rules/core.md');
  assert.match(core, /머지는 사람이 한다/);
  assert.match(core, /auto-merge/);
  const s = read('skills/write-mr-description/SKILL.md');
  const am = section(s, '## 자동 머지 예약').split('\n## ')[0];
  assert.match(am, /CLAUDE\.md/);
  assert.match(am, /glab mr view <번호> -F json/);
  assert.match(am, /head_pipeline/);
  assert.match(am, /--sha/);
  assert.match(am, /--auto-merge/);
  assert.match(am, /다시 push 하지 않/);
});

test('write-mr-description: 스크린샷은 curl 멀티파트로 uploads API 에 올리고 markdown 값을 설명에 붙인다(glab api -F 금지, 토큰은 환경 변수)', () => {
  const s = read('skills/write-mr-description/SKILL.md');
  const up = section(s, '## 스크린샷 첨부').split('\n## ')[0];
  assert.match(up, /glab api -F 로 업로드하지 않는다/);
  assert.match(up, /curl 멀티파트/);
  assert.match(up, /--form "file=@/);
  assert.match(up, /\/uploads/);
  assert.match(up, /markdown/);
  assert.match(up, /GITLAB_TOKEN/);
  assert.match(up, /glab config get token/);
  assert.match(up, /PRIVATE-TOKEN/);
  assert.match(up, /400/);
  assert.match(up, /glab mr update/);
  assert.doesNotMatch(up, /glpat-[A-Za-z0-9]/, '실제 토큰 형태를 예시에 쓰지 않는다');
});

// ---------- v0.7.0 P1-12 보충. 띄운 서버는 기록한 PID 로만 끈다, tdd.md 격리 규칙 문구 ----------

test('compare-screens·new-feature: 띄운 프로세스의 PID 를 기록해 그 PID 만 끄고, 포트로 찾아 끄지 않는다', () => {
  const skill = read('skills/compare-screens/SKILL.md');
  const step7 = section(read('skills/new-feature/SKILL.md'), '7. **점검**').split('\n8. ')[0];
  for (const [name, s] of [['compare-screens', skill], ['new-feature 7단계', step7]]) {
    assert.match(s, /PID/, name);
    assert.match(s, /그 PID 만/, name);
    assert.match(s, /포트로 찾아 (끄지|종료하지) 않는다/, name);
    assert.match(s, /netstat/, name);
    assert.match(s, /lsof/, name);
    assert.match(s, /Get-NetTCPConnection/, name);
    assert.match(s, /다른 포트/, name);
  }
});

test('tdd.md: test: 가 아닌 커밋(chore: 포함)이 테스트 파일을 바꾸면 FAIL — 스크립트 동작과 같은 문구', () => {
  const s = read('templates/project-docs/guide/tdd.md');
  const iso = section(s, '## 테스트 격리 검사').split('\n## ')[0];
  assert.match(iso, /`test:`가 아닌 커밋/);
  assert.match(iso, /`chore:`/);
  assert.doesNotMatch(iso, /`chore:`가 아닌 커밋의 구현 파일 변경\)이 테스트 파일을 바꾸면/);
});

// ---------- QA 반영: guard-push 사용 안내(--all·--mirror, git -C 한계) ----------

test('README hook 안내: --all·--mirror 차단과 git -C <폴더> push 는 hook 입력의 cwd 로 판단하는 한계', () => {
  const readme = fs.readFileSync(path.join(PLUGIN, '../../README.md'), 'utf8');
  const line = readme.split('\n').find((l) => l.startsWith('| 역할 에이전트·hook |'));
  assert.ok(line, 'README hook 줄');
  assert.match(line, /--all/);
  assert.match(line, /--mirror/);
  assert.match(line, /git -C/);
  assert.match(line, /cwd/);
});

// ---------- v0.8.0 P1 ----------

test('P1-1 review-mr·MR 템플릿: 격리 검사 건너뜀 WARN 이 있으면 로컬 Red 결과를 MR 설명에 붙인다', () => {
  const review = read('skills/review-mr/SKILL.md');
  assert.match(review, /건너뜀 WARN/);
  assert.match(review, /로컬 Red 결과를 MR 설명에 붙/);
  for (const tpl of [read('templates/gitlab/merge_request_templates/Default.md'), fs.readFileSync(path.resolve(__dirname, '../.gitlab/merge_request_templates/Default.md'), 'utf8')]) {
    assert.match(tpl, /건너뜀 WARN/);
    assert.match(tpl, /로컬 Red 결과/);
  }
});

test('P1-1 tdd.md·init-project: 외부 의존 테스트 — 건너뜀 WARN, redExclude, 프로필별 격리 검사 명령(isolation)', () => {
  const tdd = read('templates/project-docs/guide/tdd.md');
  assert.match(tdd, /`isolation`/);
  assert.match(tdd, /건너뛰/);
  assert.match(tdd, /redExclude/);
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /`isolation`/);
});

test('P1-2 new-feature·tdd.md: 테스트 리뷰 게이트에서 --red-only 로 새 테스트 Red 를 확인한다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = section(s, '5. **테스트**').split('\n6. ')[0];
  assert.match(step, /check-test-isolation\.cjs origin\/<기본 브랜치> --red-only/);
  assert.match(read('templates/project-docs/guide/tdd.md'), /--red-only/);
});

test('P1-5 compare-screens: 같은 hash 로 이동하면 SPA 상태가 남으므로 reload 후 확인한다', () => {
  const s = read('skills/compare-screens/SKILL.md');
  assert.match(s, /같은 hash/);
  assert.match(s, /reload/);
});

test('P1-6 공통 규칙·tdd.md: 기반 작업(기능 아닌 작업)의 구현 커밋 접두어는 feat(<영역>):·fix:·refactor: 이고 chore: 가 아니다', () => {
  for (const s of [read('rules/core.md'), read('templates/project-docs/guide/tdd.md')]) {
    assert.match(s, /기반 작업/);
    assert.match(s, /feat\(db\):/);
    assert.match(s, /chore:.*스텁으로 (본다|세)/);
  }
});

test('P1-3 compare-screens: 백엔드를 다른 포트로 띄우면 프런트 개발 서버를 BACKEND_URL 로 띄운다(설정 파일을 고치지 않는다)', () => {
  const s = read('skills/compare-screens/SKILL.md');
  assert.match(s, /BACKEND_URL=http:\/\/localhost:<포트>/);
  assert.match(s, /\$env:BACKEND_URL/, 'PowerShell 사용법');
});

test('P1-7 init-project: java-maven 프리셋인데 mvnw 가 없으면 mvn 명령과 mvn 이 든 CI 이미지를 제안한다', () => {
  const s = section(read('skills/init-project/SKILL.md'), '## 4. tdd.config.json');
  assert.match(s, /mvnw/);
  assert.match(s, /mvn -q test/);
  assert.match(s, /ciImage/);
  assert.match(s, /maven:3\.9-eclipse-temurin-/);
});

test('P1-4 tdd.md·init-project: 생성 CI 확장 지점(profiles[].ci, .gitlab-ci.local.yml 은 생성 잡의 키를 덮어쓸 수 없음), 비밀값은 GitLab CI 변수로', () => {
  const tdd = read('templates/project-docs/guide/tdd.md');
  assert.match(tdd, /\.gitlab-ci\.local\.yml/);
  assert.match(tdd, /scriptBefore/);
  assert.match(tdd, /isolationImage/);
  assert.match(tdd, /덮어쓸 수 없/);
  assert.match(tdd, /비밀값은 GitLab CI 변수/);
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /profiles\[\]\.ci/);
  assert.match(init, /비밀값은 GitLab CI 변수/);
});

test('자동 머지 칸: 템플릿 CLAUDE.md 에 칸, init-project 가 묻고 채움, 공통 규칙이 그 칸을 가리킨다', () => {
  assert.match(read('templates/CLAUDE.md'), /- 자동 머지 예약: \{\{AUTO_MERGE\}\}/);
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /\{\{AUTO_MERGE\}\}/);
  assert.match(init, /허용 안 함\(기본\)/);
  assert.match(read('rules/core.md'), /CLAUDE\.md 의 "자동 머지 예약" 칸/);
  assert.match(read('skills/write-mr-description/SKILL.md'), /"자동 머지 예약" 칸/);
});

// ---------- v0.8.0 이월: 격리 검사 종료 2 허용(isolationAllowEnvError)은 최후 수단 ----------

test('종료 2 허용: tdd.md 는 isolation·건너뛰기를 먼저, isolationAllowEnvError 는 최후 수단(로컬 Red 첨부), init-project·MR 템플릿·review-mr 가 같은 문구', () => {
  const tdd = read('templates/project-docs/guide/tdd.md');
  assert.match(tdd, /isolationAllowEnvError/);
  assert.match(tdd, /allow_failure/);
  assert.match(tdd, /최후 수단/);
  assert.ok(tdd.indexOf('`isolation`으로 격리 검사') < tdd.indexOf('최후 수단'), '권장 순서: isolation·건너뛰기가 먼저');
  const section = tdd.slice(tdd.indexOf('최후 수단') - 400, tdd.indexOf('최후 수단') + 400);
  assert.match(section, /로컬 Red 결과를 MR 설명에/);
  const init = read('skills/init-project/SKILL.md');
  assert.match(init, /isolationAllowEnvError/);
  assert.match(init, /최후 수단/);
  assert.match(read('templates/gitlab/merge_request_templates/Default.md'), /종료 2 허용/);
  const review = read('skills/review-mr/SKILL.md');
  assert.match(review, /isolationAllowEnvError/);
  assert.match(review, /로컬 Red 결과/);
});

// ---------- v0.9.0: init-project 가 clean·isolation 을 프리셋에서 가져오고 mvnw→mvn 치환에 clean 을 넣는다 ----------

test('init-project: 프리셋에서 clean·isolation 을 가져오고 mvnw 없는 저장소는 clean 도 mvn 으로 바꾼다', () => {
  const s = read('skills/init-project/SKILL.md');
  assert.match(s, /`compile`·`clean`·`red`/);
  assert.match(s, /`isolation`/);
  assert.match(s, /`mvn -q clean`/);
  assert.match(s, /`testCommand`·`buildCommand`·`red`·`run`·`clean`/, '갱신 모드 비교 대상');
});

// ---------- v0.9.0 A(문서): 격리 검사 새 설정·옵션 안내 ----------

test('guide/tdd.md: 격리 검사 새 설정(clean·env·requirePaths·preflight·commentPrefixes)과 --green-all·test(guard)·주석만 INFO 를 안내한다', () => {
  const s = read('templates/project-docs/guide/tdd.md');
  for (const k of ['`clean`', 'isolation.env', 'requirePaths', 'preflight', 'commentPrefixes', '--green-all', 'test(guard):', 'test(OR1,guard):', '주석·공백만', 'SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS'])
    assert.ok(s.includes(k), k);
  assert.match(s, /바뀐 (파일이 있는 )?프로필만/, '--green 기본 범위');
});

test('new-feature 7단계·review-mr 1항목: --green 은 바뀐 프로필만, 전체는 --green-all', () => {
  const step = section(read('skills/new-feature/SKILL.md'), '7. **점검**').split('\n8. ')[0];
  assert.match(step, /바뀐 프로필만/);
  assert.match(step, /--green-all/);
  const r = read('skills/review-mr/SKILL.md');
  assert.match(r, /바뀐 프로필만/);
  assert.match(r, /--green-all/);
  assert.match(r, /회귀 가드/);
  assert.match(r, /주석·공백만/);
});

// ---------- v0.9.0 B: 병렬 라인 DB 규칙 ----------

test('guide/tdd.md: 병렬 라인 DB 규칙 절(마이그레이션 버전 실제 시각·머지 직전 확인·clean·공유 DB·라인별 DB·고정 ID·커넥션 풀)', () => {
  const s = section(read('templates/project-docs/guide/tdd.md'), '## 병렬 라인 DB 규칙').split('\n## ')[0];
  assert.match(s, /실제 시각/);
  assert.match(s, /정각/);
  assert.match(s, /머지 직전/);
  assert.match(s, /main 의? ?최신/);
  assert.match(s, /clean/);
  assert.match(s, /스텁 시그니처 확인 전/);
  assert.match(s, /공유 테스트 DB/);
  assert.match(s, /라인(마다|별)/);
  assert.match(s, /고정 ID/);
  assert.match(s, /커넥션 풀/);
  assert.match(s, /maximum-pool-size/);
});

test('db-script·sync-with-main·new-feature 4단계: 병렬 라인 DB 규칙을 가리킨다', () => {
  const db = read('skills/db-script/SKILL.md');
  assert.match(db, /병렬 라인 DB 규칙/);
  assert.match(db, /마이그레이션/);
  assert.match(read('skills/sync-with-main/SKILL.md'), /마이그레이션 버전/);
  const step4 = section(read('skills/new-feature/SKILL.md'), '4. **스텁**').split('\n5. ')[0];
  assert.match(step4, /공유 테스트 DB/);
});

// ---------- v0.9.0 C: new-feature 착수 ----------

test('new-feature: 저장소 전체 충돌 후보 검색, 화면 공통 기본 동작, 테스트 게이트 미정 동작', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step1 = section(s, '1. **식별자·명세 확인**').split('\n2. ')[0];
  assert.match(step1, /저장소 전체/);
  assert.match(step1, /git grep/);
  assert.match(step1, /충돌 후보/);
  const checklist = section(s, '## 화면 기능 미결 체크리스트').split('\n## ')[0];
  assert.match(checklist, /공통 기본 동작/);
  assert.match(checklist, /로딩/);
  assert.match(checklist, /포커스/);
  const step5 = section(s, '5. **테스트**').split('\n6. ')[0];
  assert.match(step5, /정하지 않은 동작/);
  assert.match(step5, /feat 전/);
  assert.match(step5, /결정 한 줄/);
  assert.match(section(s, '## 멈춤 지점'), /테스트 게이트 미정 동작/);
});

test('test-writer 에이전트: 보고에 정하지 않은 동작 목록과 미결 초안(docs: 커밋)', () => {
  const report = section(read('agents/test-writer.md'), '## 끝낼 때 보고');
  assert.match(report, /정하지 않은 동작/);
  assert.match(report, /미결 초안/);
  assert.match(report, /docs:/);
});

// ---------- v0.9.0 D: test-writer·QA 지침 ----------

test('write-spec-tests: findBy/waitFor, HTTP 결과, 결정 허용 범위, 성질 보존, 미결 초안 docs: 커밋, 프레임워크 주의(csrf)', () => {
  const s = read('skills/write-spec-tests/SKILL.md');
  assert.match(s, /findBy/);
  assert.match(s, /waitFor/);
  assert.match(s, /HTTP 결과/);
  assert.match(s, /허용 범위/);
  assert.match(s, /성질/);
  assert.match(s, /`docs:`/);
  assert.match(s, /csrf\(\)/);
  assert.match(s, /고정 ID/);
});

test('review-mr: 결정 허용 범위·테스트끼리 같은 규칙, 기대값 변경 시 성질 보존', () => {
  const s = read('skills/review-mr/SKILL.md');
  assert.match(s, /허용 범위/);
  assert.match(s, /성질/);
});

// ---------- v0.9.0 E: MR 템플릿·review-mr ----------

test('MR 템플릿: 새 필수 환경변수, 구현 뒤 test 커밋과 이유, 기존 테스트 변경 종류와 근거 결정', () => {
  const s = read('templates/gitlab/merge_request_templates/Default.md');
  assert.match(s, /^## 새 필수 환경변수/m);
  assert.match(s, /알릴 대상/);
  assert.match(s, /구현 뒤 test 커밋과 그 이유/);
  assert.match(s, /기존 테스트 변경.*대기 방식.*기대값.*근거 결정/);
  assert.match(read('skills/write-mr-description/SKILL.md'), /새 필수 환경변수/);
});

test('review-mr: 격리 확인 HEAD 와 MR HEAD 가 다를 때 규칙(--no-merges, 재사용)', () => {
  const s = read('skills/review-mr/SKILL.md');
  assert.match(s, /git log --no-merges <확인 HEAD>\.\.<MR HEAD>/);
  assert.match(s, /재사용/);
  assert.match(s, /충돌 해결/);
});

// ---------- v0.9.0: 팀원 시작 안내 문서(docs/getting-started.md) ----------

const REPO = path.resolve(__dirname, '..');
const readRepo = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

test('시작 안내: README 맨 위에 "처음이면 여기부터" 링크', () => {
  const head = readRepo('README.md').split('\n').slice(0, 5).join('\n');
  assert.match(head, /처음이면 여기부터/);
  assert.match(head, /docs\/getting-started\.md/);
});

test('시작 안내: 준비물부터 첫 기능 MR·여러 라인·자주 막히는 곳·Orca(선택)까지 절이 있다', () => {
  const s = readRepo('docs/getting-started.md');
  for (const h of ['준비물', '플러그인 설치', '프로젝트 시작', '첫 기능', '매일 쓰는 규칙', '여러 사람', '자주 막히는 곳', 'Orca']) assert.match(s, new RegExp(`^## .*${h}`, 'm'), h);
  assert.match(s, /^## .*Orca.*선택/m, 'Orca 는 선택');
});

test('시작 안내: 설치·확인 명령과 v0.9.0 옵션이 실제 이름으로 있다', () => {
  const s = readRepo('docs/getting-started.md');
  for (const k of [
    'claude plugin marketplace add',
    'claude plugin install team-tdd@ai-team-standard',
    'claude plugin list',
    'glab auth login',
    'git config --global user.name',
    'node --version',
    '--red-only',
    '--green-all',
    'test(guard):',
    '--auto-merge',
    'GIT_LFS_SKIP_SMUDGE',
    'SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS',
    'curl',
    'tdd.config.json',
  ])
    assert.ok(s.includes(k), k);
  assert.match(s, /사람이 할 일/);
  assert.match(s, /Claude 가 할 일/);
});

test('시작 안내: 언급한 /team-tdd: 스킬이 모두 실제로 있다', () => {
  const s = readRepo('docs/getting-started.md');
  const names = [...new Set([...s.matchAll(/\/team-tdd:([a-z-]+)/g)].map((m) => m[1]))];
  assert.ok(names.length >= 8, `스킬 언급이 적다: ${names.join(',')}`);
  for (const n of names) assert.ok(fs.existsSync(path.join(PLUGIN, 'skills', n, 'SKILL.md')), n);
});

test('시작 안내: 실제 주소 대신 자리표시자를 쓴다', () => {
  const s = readRepo('docs/getting-started.md');
  assert.match(s, /<gitlab-host>/);
  assert.match(s, /<group>\/<repo>/);
  // 예외: 표준 저장소 자신의 공개 GitHub 주소(2절 설치)
  assert.doesNotMatch(s.replaceAll('https://github.com/harrison-kook/ai-team-standard', ''), /https?:\/\/(?!127\.0\.0\.1|localhost|<)[A-Za-z0-9]/, '실제 호스트 주소');
});

// ---------- v0.9.0 GitHub 지원(문서·스킬) ----------

test('GitHub: 공통 규칙이 MR 을 GitLab MR·GitHub PR 로 한 번 정의하고 자동 머지에 gh 갈래(--match-head-commit)', () => {
  const core = read('rules/core.md');
  const git = section(core, '## 3.').split('\n## ')[0];
  assert.match(git, /MR.*GitLab merge request.*GitHub pull request/);
  assert.match(git, /gh pr create/);
  assert.match(git, /gh pr merge --auto/);
  assert.match(git, /--match-head-commit/);
  assert.match(git, /glab mr create/, 'GitLab 갈래는 그대로');
});

test('GitHub: write-mr-description GitHub 갈래 — gh pr create --body-file, gh pr edit, 열린 PR 확인, 트리거에 PR', () => {
  const s = read('skills/write-mr-description/SKILL.md');
  const desc = s.split('\n---')[0];
  assert.match(desc, /PR 만들어줘/);
  assert.match(desc, /gh pr create/);
  const gh = section(s, '## GitHub 갈래');
  for (const k of ['gh auth status', 'gh pr list --head', 'gh pr create --base', '--body-file', 'gh pr edit', '.github/pull_request_template.md', 'Automatically delete head branches']) assert.ok(gh.includes(k), k);
  assert.doesNotMatch(gh.split('\n## ')[0], /--description "\$\(cat/, 'GitHub 는 파일로 넘긴다');
});

test('GitHub: write-mr-description 스크린샷은 올리지 않고 "확인 필요"와 파일 목록', () => {
  const gh = section(read('skills/write-mr-description/SKILL.md'), '## GitHub 갈래');
  const shot = section(gh, '### 스크린샷').split('\n### ')[0];
  assert.match(shot, /업로드.*API 가 없/);
  assert.match(shot, /끌어다 놓기 — 확인 필요/);
  assert.match(shot, /파일 (경로 )?목록/);
  assert.doesNotMatch(shot, /git add|커밋해 링크/, '스크린샷을 저장소에 커밋하지 않는다');
});

test('GitHub: write-mr-description 자동 머지 안전 확인 1~5 와 결과 한 줄, 하나라도 안 맞으면 예약하지 않는다', () => {
  const gh = section(read('skills/write-mr-description/SKILL.md'), '## GitHub 갈래');
  const am = section(gh, '### 자동 머지 예약').split('\n### ')[0];
  for (const k of [
    'allow_auto_merge',
    'required_status_checks',
    'rules/branches/',
    'team-tdd',
    'headRefOid',
    'statusCheckRollup',
    'gh pr merge <번호> --auto',
    '--match-head-commit <HEAD 해시>',
    'autoMergeRequest',
    'MERGED',
  ])
    assert.ok(am.includes(k), k);
  assert.match(am, /예약하지 않고/);
  assert.match(am, /--merge/, '머지 방식이 없으면 merge commit');
  assert.match(am, /다시 push 하지 않/);
  assert.match(am, /자동 머지 확인: auto-merge 허용 (예|아니오), 방식 \S+ 허용 (예|아니오), 필수 체크 team-tdd (있음|없음), head <8자리> 체크 시작, 예약 결과 \S+/);
  assert.match(am, /CLAUDE\.md/);
});

test('GitHub: init-project 가 origin 호스트로 플랫폼을 추정하고 모르면 묻는다, 파일 표·검사가 플랫폼별', () => {
  const s = read('skills/init-project/SKILL.md');
  assert.match(s.split('\n---')[0], /GitHub Actions|\.github/);
  const step1 = section(s, '## 1.').split('\n## ')[0];
  assert.match(step1, /git remote get-url origin/);
  assert.match(step1, /github\.com/);
  assert.match(step1, /gitlab/);
  assert.match(step1, /묻는다/);
  assert.match(step1, /"platform"/);
  const files = section(s, '## 6.').split('\n## ')[0];
  assert.match(files, /gen-github-actions\.cjs --default-branch/);
  assert.match(files, /\.github\/workflows\/team-tdd\.yml/);
  assert.match(files, /\.github\/pull_request_template\.md/);
  assert.match(files, /\{\{PLATFORM\}\}/);
  assert.match(files, /glab ci lint.*GitLab/);
  assert.match(s, /gh pr merge <번호> --auto --merge --match-head-commit/, '자동 머지 칸 GitHub 문구');
});

test('GitHub: team-setup 3장이 glab·gh 두 갈래(gh 설치·로그인·workflow 권한)', () => {
  const s = read('templates/project-docs/guide/team-setup.md');
  const tools = section(s, '## 3.').split('\n## ')[0];
  assert.match(tools, /GitLab/);
  assert.match(tools, /glab auth login/);
  assert.match(tools, /winget install --id GitHub\.CLI|winget install --id GitHub\.cli/);
  assert.match(tools, /gh auth login/);
  assert.match(tools, /gh auth refresh -s workflow/);
  assert.match(tools, /PR 만들어줘/);
});

test('GitHub: tdd.md 생성 CI 가 두 갈래(.github/workflows/team-tdd.yml, 손 작업은 다른 워크플로 파일), 비밀값은 Actions secrets, $CI_* 는 GitHub 에서 오류', () => {
  const tdd = read('templates/project-docs/guide/tdd.md');
  const ci = section(tdd, '## 생성 CI 확장 지점').split('\n## ')[0];
  assert.match(ci, /\.github\/workflows\/team-tdd\.yml/);
  assert.match(ci, /다른 워크플로 파일/);
  assert.match(ci, /Actions secrets/);
  assert.match(ci, /\$\{\{ secrets\./);
  assert.match(ci, /\$CI_PROJECT_DIR/);
  assert.match(ci, /team-tdd.*필수 체크|필수 체크.*team-tdd/);
  assert.match(ci, /options/, '서비스 준비 확인 options(GitHub 전용)');
  assert.match(ci, /실제 GitHub에서 S1~S8 확인함\(2026-12-18\)/, '실제 GitHub 실행 확인(Q13) 날짜');
  assert.doesNotMatch(ci, /확인 전/);
  assert.doesNotMatch(ci, /\[Q13-자리\]/);
});

test('GitHub: 시작 안내가 두 갈래(gh 준비물·설치·로그인·workflow 권한, PR 만들기·자동 머지, 스크린샷)', () => {
  const s = readRepo('docs/getting-started.md');
  for (const k of ['gh (GitHub CLI)', 'winget install --id GitHub.cli', 'brew install gh', 'gh auth login', 'gh auth status', 'gh auth refresh -s workflow', 'gh pr create', '--match-head-commit', '.github/workflows/team-tdd.yml', 'Actions secrets'])
    assert.ok(s.includes(k), k);
  assert.match(s, /표준\(플러그인\) 저장소.*프로젝트 저장소|프로젝트 저장소.*표준\(플러그인\) 저장소/, '두 저장소 자리를 나눈다');
  assert.match(s, /GitHub.*스크린샷|스크린샷.*GitHub/);
  assert.match(s, /실제 GitHub에서 S1~S8 확인함\(2026-12-18\)/);
  assert.doesNotMatch(s, /\*\*확인 전\*\*/);
  assert.doesNotMatch(s, /\[Q13-자리\]/);
});

test('GitHub: sync-with-main·after-merge·review-mr·new-project·dev-workflow 문구가 GitLab 전용이 아니다', () => {
  assert.match(read('skills/sync-with-main/SKILL.md').split('\n---')[0], /This branch is out-of-date/);
  assert.match(read('skills/after-merge/SKILL.md').split('\n---')[0], /MR\(PR\)/);
  assert.match(read('skills/review-mr/SKILL.md').split('\n---')[0], /MR\(PR\)/);
  assert.match(read('skills/new-project/SKILL.md'), /GitLab 또는 GitHub/);
  assert.match(read('templates/project-docs/guide/dev-workflow.md'), /GitHub 는 PR 의 Actions|PR 의 GitHub Actions/);
});

test('GitHub 결정: 실제 GitHub 실행 확인(Q13)은 S1~S8, 확인 날짜 2026-12-18', () => {
  const s = readRepo('docs/decisions/20261218-standard-github-support.md');
  const q13 = s.split('\n').find((l) => /Q13/.test(l) && /실제 GitHub 실행 확인/.test(l));
  assert.ok(q13, 'Q13 줄');
  assert.match(q13, /실제 GitHub에서 S1~S8 확인함\(2026-12-18\)/);
  assert.doesNotMatch(q13, /\*\*확인 전\*\*/);
  assert.doesNotMatch(s, /\[Q13-자리\]/);
});

test('GitHub 자동 머지(실제 확인 반영): 3단계는 이 SHA 의 첫 job 이 생기면 예약, team-tdd 체크는 앞 job 이 끝난 뒤 생긴다, 5단계 MERGED 는 team-tdd 가 이미 성공이었으면 정상', () => {
  const gh = section(read('skills/write-mr-description/SKILL.md'), '## GitHub 갈래');
  const am = section(gh, '### 자동 머지 예약').split('\n### ')[0];
  const step3 = am.split('\n3. ')[1].split('\n4. ')[0];
  assert.match(step3, /changes/);
  assert.match(step3, /team-tdd.*(끝난 뒤|마지막에) 생긴다/);
  const step5 = am.split('\n5. ')[1].split('\n\n')[0];
  assert.match(step5, /MERGED/);
  assert.match(step5, /이미 성공/);
  assert.match(step5, /정상/);
  assert.match(am, /예약 결과 (예약됨|즉시 머지됨)/);
  assert.match(am, /즉시 머지됨/);
});

// ---------- v0.9.0 QA 문서 ----------

test('QA M2·S1·S3·M3: 시작 안내 3절은 원격 만들기 → remote add → 사람이 첫 push, 의존성 설치·lock 파일, 폴더 열기·기준 문서 커밋 순서', () => {
  const s = readRepo('docs/getting-started.md');
  const start = section(s, '## 3.').split('\n## 4.')[0];
  assert.doesNotMatch(start, /Claude 에게 허락해서 시킨다/, 'hook 이 Claude 의 기본 브랜치 push 를 막는다');
  const iRemote = start.indexOf('원격 저장소를 만든다');
  const iAdd = start.indexOf('git remote add origin');
  const iPush = start.indexOf('git push -u origin <기본 브랜치>');
  assert.ok(iRemote >= 0 && iRemote < iAdd && iAdd < iPush, '원격 만들기 → remote add → 첫 push 순서');
  assert.match(start, /첫 push 는 사람이 직접/);
  assert.match(start, /hook 이 Claude 의 기본 브랜치 push 를 막/);
  assert.match(start, /필수 체크.*정하기 전/);
  assert.match(start, /npm install/);
  assert.match(start, /package-lock\.json/);
  // 0.9.2 부터 lock 은 "만든 뒤 테스트" 옵션과 상관없이 항상 만든다. 실패 경고가 나면 npm install 로 만들어 커밋
  const step3 = start.slice(start.indexOf('프로필 폴더마다 의존성')).split('\n4. ')[0];
  assert.doesNotMatch(step3, /만든 뒤 테스트를 돌려 본다/, '0.9.2 이전 lock 동작(옵션을 켰을 때만)을 적지 않는다');
  assert.match(step3, /항상/);
  assert.match(step3, /경고/);
  assert.match(step3, /git add <폴더>\/package-lock\.json/);
  assert.match(start, /프로필 폴더마다 의존성/);
  assert.match(start, /cd <폴더>/);
  assert.match(start, /project-docs\/specs\//);
  assert.match(start, /\.claude\/settings\.json.*마켓플레이스 주소가 있을 때만/, 'N3');
});

test('QA M2: 시작 안내 4절 앞머리에 선행 조건(원격·첫 push·의존성 설치)', () => {
  const s = readRepo('docs/getting-started.md');
  const head = section(s, '## 4.').split('| 단계 |')[0];
  assert.match(head, /먼저/);
  assert.match(head, /원격/);
  assert.match(head, /첫 push/);
  assert.match(head, /의존성/);
});

test('QA S2: Node 버전은 hook·스크립트 18 이상과 JS 프런트(생성 때 고른 버전, 22 이상)로 나눠 적는다', () => {
  const s = readRepo('docs/getting-started.md');
  const prep = section(s, '## 1.').split('\n## 2.')[0];
  assert.match(prep, /18 이상/);
  assert.match(prep, /22 이상/);
  assert.match(prep, /engines/);
});

test('QA PM2: team-setup 에 빈 원격 저장소의 첫 push 는 사람이 직접(hook), 필수 체크 전에', () => {
  const s = read('templates/project-docs/guide/team-setup.md');
  assert.match(s, /첫 push 는 사람이 직접/);
  assert.match(s, /hook 이 Claude 의 기본 브랜치 push 를 막/);
  assert.match(s, /필수 체크.*정하기 전/);
});

test('QA S7: review-mr 15번·결정 E2 — 격리 확인 HEAD 재사용은 Red 에만, Green 은 MR HEAD 의 CI 결과나 --green 재실행', () => {
  const r = read('skills/review-mr/SKILL.md');
  const item = r.split('\n').find((l) => l.startsWith('15.'));
  assert.match(item, /Red/);
  assert.match(item, /Green 은 MR HEAD/);
  assert.match(item, /--green/);
  const d = readRepo('docs/decisions/20261218-standard-mr-template-v090.md');
  assert.match(d, /재사용은 Red 에만/);
  assert.match(d, /Green 은 MR HEAD/);
});

test('QA S8: 주석 기본 접두어에 * 와 -- 가 없고(* 는 /* 블록 안만) SQL 은 commentPrefixes 로 — guide·결정, skip·Disabled 추가 WARN 은 다음 판 후보', () => {
  const tdd = read('templates/project-docs/guide/tdd.md');
  assert.match(tdd, /SQL.*commentPrefixes.*"--"|commentPrefixes.*"--".*SQL/);
  assert.match(tdd, /\/\* 블록 안/);
  const d = readRepo('docs/decisions/20261218-standard-isolation-v090.md');
  assert.doesNotMatch(d, /기본 `\/\/` `\/\*` `\*` /);
  assert.match(d, /\/\* 블록 안/);
  assert.match(d, /skip.*Disabled.*다음 판/);
});

test('QA S6·M1: 결정 4번 — 루트 프로필은 어느 프로필에도 속하지 않는 파일, 옮긴 파일은 옛 경로도', () => {
  const d = readRepo('docs/decisions/20261218-standard-isolation-v090.md');
  const item = d.split('\n').find((l) => l.startsWith('4. '));
  assert.match(item, /루트 프로필/);
  assert.match(item, /어느 프로필에도 속하지 않는/);
  assert.match(item, /옛 경로/);
});

test('QA PM1·S5·N1·S4·N2: GitHub 결정 — Node 20 경고와 다음 주 버전 후속, 서비스 env 에 최상위 변수, 캐시 키, !cancelled, persist-credentials', () => {
  const d = readRepo('docs/decisions/20261218-standard-github-support.md');
  assert.match(d, /Node 20/);
  assert.match(d, /다음 주 버전/);
  const item5 = d.split('\n').find((l) => l.startsWith('5. '));
  assert.match(item5, /최상위 `ci\.variables`/);
  assert.match(item5, /서비스 > 프로필 > 최상위/);
  assert.match(d, /restore-keys/);
  assert.match(d, /!cancelled\(\)/);
  assert.match(d, /persist-credentials: false/);
  assert.match(d, /TDD_ROOT_PROFILES/);
  const tdd = read('templates/project-docs/guide/tdd.md');
  assert.match(tdd, /최상위 `ci\.variables`/);
});

// ---------- v0.9.2 B-9: 미결에 추천(이유) ----------

test('B-9 미결 템플릿: 선택지 다음에 "추천" 절(추천과 이유, 근거가 없으면 없음과 이유)', () => {
  const t = read('templates/project-docs/open-issues/_template.md');
  assert.match(t, /^## 추천$/m);
  assert.ok(t.indexOf('## 선택지') < t.indexOf('## 추천'), '선택지 뒤');
  const body = t.split('## 추천')[1].split('\n## ')[0];
  assert.match(body, /이유/);
});

test('B-9 write-spec-tests·record-decision: 미결 초안에 선택지와 추천(이유)을 적는다', () => {
  const w = read('skills/write-spec-tests/SKILL.md').split('\n').find((l) => l.includes('미결 초안을'));
  assert.match(w, /추천/);
  assert.match(w, /이유/);
  assert.match(read('skills/record-decision/SKILL.md'), /추천.*이유|이유.*추천/);
});

// ---------- v0.9.2 B-10: new-feature 안내 ----------

test('B-10 new-feature 1단계: 기준 문서(기능구성도 등)가 없거나 기능ID 를 찾지 못하면 멈추고 묻는다(명세 없이 스텁·테스트를 만들지 않는다)', () => {
  const step = section(read('skills/new-feature/SKILL.md'), '1. **식별자·명세 확인**').split('\n2. ')[0];
  assert.match(step, /기준 문서/);
  assert.match(step, /project-docs\/specs\//);
  assert.match(step, /멈추/);
  assert.match(step, /명세 없이/);
});

test('B-10 new-feature: 결정이 스텁 계약을 바꾸면 docs:(결정) → chore:(스텁) → test: 순서', () => {
  const s = section(read('skills/new-feature/SKILL.md'), '## 진행 중 스텁 수정').split('\n## ')[0];
  assert.match(s, /결정이 스텁 계약/);
  assert.match(s, /`docs:`.*`chore:`.*`test:`/);
});

test('B-10 new-feature: 역할 에이전트가 일하는 동안 메인 세션은 커밋하지 않는다', () => {
  const s = read('skills/new-feature/SKILL.md');
  assert.match(s, /역할 에이전트가 (일하는|작업하는) 동안.*메인 세션은 커밋하지 않는다/);
});

// ---------- v0.9.2 B-7: init-project 영역 규칙 예시 ----------

test('B-7 init-project: 영역 규칙 예시의 paths 를 tdd.config.json 프로필 폴더 기준으로 고친다', () => {
  const row = read('skills/init-project/SKILL.md').split('\n').find((l) => l.startsWith('| `.claude/rules/_example.md`'));
  assert.match(row, /paths/);
  assert.match(row, /프로필 폴더/);
});

// ---------- v0.9.3: 외부 연동 실제 키 확인 ----------

test('new-feature 점검: 외부 연동 기능은 머지 전 실제 키(개발용 앱)로 정상 흐름을 한 번 확인, 키는 사람이 환경변수로(AI 는 받거나 출력하지 않는다), QA 결과에 남긴다', () => {
  const s = read('skills/new-feature/SKILL.md');
  const step = section(s, '7. **점검**').split('\n## ')[0];
  assert.match(step, /실제 키/);
  assert.match(step, /환경변수/);
  assert.match(step, /키 값을 받거나 출력하지 않는다/);
  assert.match(step, /guide\/env\.md/);
  assert.match(step, /실제 키 확인/);
});

test('env.md 템플릿: 외부 공급자 콘솔 설정 절(콜백 주소·동의항목, 메뉴 경로, 키는 환경변수 이름만)', () => {
  const s = read('templates/project-docs/guide/env.md');
  assert.match(s, /^## 외부 공급자 콘솔 설정/m);
  assert.match(s, /콜백/);
  assert.match(s, /메뉴 경로/);
  assert.match(s, /키 값/);
});

test('guide/qa.md: 외부 연동 실제 키 확인을 결과 표에 남기는 법(날짜·확인자 역할·결과, 못 했으면 이유)', () => {
  const s = section(read('templates/project-docs/guide/qa.md'), '### 외부 연동 실제 키 확인').split('\n## ')[0];
  assert.match(s, /확인자/);
  assert.match(s, /이유/);
  assert.match(s, /수동/);
});
