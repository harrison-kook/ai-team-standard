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
