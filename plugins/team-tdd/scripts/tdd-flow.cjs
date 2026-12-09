#!/usr/bin/env node
// TDD 진행 표시 명령: new-feature 스킬이 역할 에이전트로 진행할 때 쓴다.
// 사용법: node tdd-flow.cjs start <기능ID> | end | status
//   종료 코드: 0 성공, 1 실패(이미 진행 중·git 저장소 아님 등), 2 사용법 오류
'use strict';
const { readFlow, startFlow, endFlow } = require('./lib/tdd-flow.cjs');

const USAGE = '사용법: node tdd-flow.cjs start <기능ID> | end | status';
const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const [cmd, feature] = process.argv.slice(2);

function usage() {
  process.stderr.write(USAGE + '\n');
  process.exit(2);
}

if (cmd === 'start') {
  if (!feature) usage();
  try {
    const f = startFlow(projectDir, feature);
    process.stdout.write(`TDD 진행 시작: ${f.feature} (브랜치 ${f.branch}). 끝날 때까지 테스트는 team-tdd:test-writer, 구현은 team-tdd:implementer 에이전트만 고친다.\n`);
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
} else if (cmd === 'end') {
  process.stdout.write(endFlow(projectDir) ? 'TDD 진행 표시를 지웠습니다.\n' : '진행 중인 TDD 없음\n');
} else if (cmd === 'status') {
  const f = readFlow(projectDir);
  process.stdout.write(f ? `TDD 진행 중: ${f.feature} (브랜치 ${f.branch}, 시작 ${f.startedAt})\n` : '진행 중인 TDD 없음\n');
} else {
  usage();
}
