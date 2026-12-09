// TDD 진행 표시: 기능 하나를 역할 에이전트(test-writer → implementer)로 진행하는 동안 남기는 표시.
// 표시가 있으면 역할 에이전트가 아닌 쪽(메인 세션·일반 서브에이전트)은 테스트·구현 파일을 고칠 수 없다(guard-tests).
// 표시 파일은 git 디렉터리 안(<gitdir>/team-tdd-flow.json)에 두어 커밋되지 않고, 만든 브랜치에서만 효력이 있다.
'use strict';

const todo = () => {
  throw new Error('구현 전');
};

/** 플러그인 역할 에이전트(hook 입력의 agent_type) → 역할 */
const AGENT_ROLES = {};

/** 프로젝트의 git 디렉터리(.git 폴더, worktree 면 .git 파일이 가리키는 곳). 없으면 null */
function gitDir(projectDir) {
  return todo(projectDir);
}

/** 현재 브랜치 이름. 분리된 HEAD 나 git 저장소가 아니면 null */
function currentBranch(projectDir) {
  return todo(projectDir);
}

/** 현재 브랜치의 진행 표시 { feature, branch, startedAt }. 없거나 다른 브랜치 표시면 null */
function readFlow(projectDir) {
  return todo(projectDir);
}

/** 진행 표시를 만든다. 이미 있으면 오류 */
function startFlow(projectDir, feature) {
  return todo(projectDir, feature);
}

/** 진행 표시를 지운다. 지웠으면 true, 없었으면 false */
function endFlow(projectDir) {
  return todo(projectDir);
}

module.exports = { AGENT_ROLES, gitDir, currentBranch, readFlow, startFlow, endFlow };
