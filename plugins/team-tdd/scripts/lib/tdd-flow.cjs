// TDD 진행 표시: 기능 하나를 역할 에이전트(test-writer → implementer)로 진행하는 동안 남기는 표시.
// 표시가 있으면 역할 에이전트가 아닌 쪽(메인 세션·일반 서브에이전트)은 테스트·구현 파일을 고칠 수 없다(guard-tests).
// 표시 파일은 git 디렉터리 안(<gitdir>/team-tdd-flow.json)에 두어 커밋되지 않고, 만든 브랜치에서만 효력이 있다.
// hook 에서 매번 읽으므로 git 명령을 부르지 않고 파일만 읽는다.
'use strict';
const fs = require('fs');
const path = require('path');

const FLOW_FILE = 'team-tdd-flow.json';

/** 플러그인 역할 에이전트(hook 입력의 agent_type) → 역할 */
const AGENT_ROLES = {
  'team-tdd:test-writer': 'test-writer',
  'team-tdd:implementer': 'implementer',
};

/** 프로젝트의 git 디렉터리(.git 폴더, worktree 면 .git 파일이 가리키는 곳). 없으면 null */
function gitDir(projectDir) {
  const dotGit = path.join(projectDir, '.git');
  let stat;
  try {
    stat = fs.statSync(dotGit);
  } catch (e) {
    return null;
  }
  if (stat.isDirectory()) return dotGit;
  const m = fs.readFileSync(dotGit, 'utf8').match(/^gitdir:\s*(.+?)\s*$/m);
  return m ? path.resolve(projectDir, m[1]) : null;
}

/** 현재 브랜치 이름. 분리된 HEAD 나 git 저장소가 아니면 null */
function currentBranch(projectDir) {
  const dir = gitDir(projectDir);
  if (!dir) return null;
  let head;
  try {
    head = fs.readFileSync(path.join(dir, 'HEAD'), 'utf8');
  } catch (e) {
    return null;
  }
  const m = head.match(/^ref:\s*refs\/heads\/(.+?)\s*$/m);
  return m ? m[1] : null;
}

function flowPath(projectDir) {
  const dir = gitDir(projectDir);
  return dir ? path.join(dir, FLOW_FILE) : null;
}

function readRaw(projectDir) {
  const p = flowPath(projectDir);
  if (!p || !fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return null;
  }
}

/** 현재 브랜치의 진행 표시 { feature, branch, startedAt }. 없거나 다른 브랜치 표시면 null */
function readFlow(projectDir) {
  const f = readRaw(projectDir);
  if (!f) return null;
  return f.branch === currentBranch(projectDir) ? f : null;
}

/** 진행 표시를 만든다. 이미 있으면 오류 */
function startFlow(projectDir, feature) {
  if (!feature || !String(feature).trim()) throw new Error('기능ID 를 주세요(예: start OR1-1).');
  const p = flowPath(projectDir);
  if (!p) throw new Error('git 저장소가 아니라 TDD 진행 표시를 둘 수 없습니다.');
  const existing = readRaw(projectDir);
  if (existing) {
    throw new Error(`이미 진행 중인 TDD 가 있습니다: ${existing.feature} (브랜치 ${existing.branch}). 끝났으면 end 로 지우세요.`);
  }
  const f = { feature: String(feature).trim(), branch: currentBranch(projectDir), startedAt: new Date().toISOString() };
  fs.writeFileSync(p, JSON.stringify(f, null, 2) + '\n');
  return f;
}

/** 진행 표시를 지운다. 지웠으면 true, 없었으면 false */
function endFlow(projectDir) {
  const p = flowPath(projectDir);
  if (!p || !fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  return true;
}

module.exports = { AGENT_ROLES, gitDir, currentBranch, readFlow, startFlow, endFlow };
