#!/usr/bin/env node
// PreToolUse hook: 역할 세션에서 맞지 않는 파일 수정을 막는다(종료 코드 2 = 차단, stderr 가 Claude 에게 전달된다).
//   AI_ROLE=implementer → 테스트 파일 수정 차단
//   AI_ROLE=test-writer → 구현 파일 수정 차단
//   AI_ROLE 없음        → 아무것도 막지 않음(평소 작업)
// 무엇이 테스트·구현인지는 프로젝트의 tdd.config.json 이 정한다.
// 한계: Edit/Write 도구만 막는다. 셸 명령으로 고치는 우회는 격리 검사(check-test-isolation)가 잡는다.
'use strict';
const path = require('path');
const { loadConfig, classify, toPosix, CONFIG_FILE } = require('./lib/tdd-config.cjs');

const ROLES = ['implementer', 'test-writer'];

function deny(message) {
  process.stderr.write(message + '\n');
  process.exit(2);
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  const role = process.env.AI_ROLE;
  if (!role) process.exit(0);
  if (!ROLES.includes(role)) {
    deny(`알 수 없는 AI_ROLE 값입니다: "${role}". ${ROLES.join(' 또는 ')} 로 지정하거나, 평소 작업이면 AI_ROLE 을 지우세요.`);
  }

  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch (e) {
    process.exit(0);
  }
  const toolInput = input.tool_input || {};
  const target = toolInput.file_path || toolInput.notebook_path;
  if (!target) process.exit(0);

  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const relNative = path.relative(projectDir, path.resolve(projectDir, target));
  if (relNative.startsWith('..') || path.isAbsolute(relNative)) process.exit(0); // 프로젝트 밖
  const rel = toPosix(relNative);

  let config;
  try {
    config = loadConfig(projectDir);
  } catch (e) {
    deny(`역할 세션인데 ${CONFIG_FILE} 을 읽을 수 없습니다: ${e.message}`);
  }
  if (!config) {
    deny(`역할 세션(AI_ROLE=${role})인데 ${CONFIG_FILE} 이 없어 테스트·구현을 구분할 수 없습니다. 평소 세션에서 /team-tdd:init-project 로 먼저 만드세요.`);
  }

  const { kind, profile } = classify(rel, config);
  if (role === 'implementer' && kind === 'test') {
    deny(`구현 역할은 테스트를 수정할 수 없습니다(${profile.name}: ${rel}). 테스트가 틀렸다면 이유를 보고하고 멈추세요.`);
  }
  if (role === 'test-writer' && kind === 'main') {
    deny(`테스트 역할은 구현 코드를 수정할 수 없습니다(${profile.name}: ${rel}). 스텁이 부족하면 보고하고 멈추세요.`);
  }
  process.exit(0);
});
