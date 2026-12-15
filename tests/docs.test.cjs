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
