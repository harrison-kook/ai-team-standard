#!/usr/bin/env node
// PreToolUse hook: 역할에 맞지 않는 파일 수정을 막는다(종료 코드 2 = 차단, stderr 가 Claude 에게 전달된다).
// 역할은 두 곳에서 온다. 둘 다 있으면 둘 다 적용한다(역할 세션에서 다른 역할 에이전트를 불러 우회하지 못하게).
//   - 역할 에이전트: hook 입력의 agent_type 이 team-tdd:test-writer / team-tdd:implementer
//   - 역할 세션:     환경변수 AI_ROLE=test-writer / implementer (엄격 모드)
//   implementer → 테스트 파일 수정 차단, test-writer → 구현 파일 수정 차단
// 역할이 없으면(메인 세션·일반 서브에이전트) 평소엔 막지 않는다. 단, TDD 진행 중(tdd-flow 표시)이면
// 테스트·구현 파일을 막는다: 진행 중에는 역할 에이전트만 고친다.
// 무엇이 테스트·구현인지는 프로젝트의 tdd.config.json 이 정한다.
// 한계: Edit/Write 도구만 막는다. 셸 명령으로 고치는 우회는 격리 검사(check-test-isolation)가 잡는다.
'use strict';
const path = require('path');
const { loadConfig, classify, toPosix, CONFIG_FILE } = require('./lib/tdd-config.cjs');
const { AGENT_ROLES, readFlow } = require('./lib/tdd-flow.cjs');

const ROLES = ['implementer', 'test-writer'];

function deny(message) {
  process.stderr.write(message + '\n');
  process.exit(2);
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  const envRole = process.env.AI_ROLE;
  if (envRole && !ROLES.includes(envRole)) {
    deny(`알 수 없는 AI_ROLE 값입니다: "${envRole}". ${ROLES.join(' 또는 ')} 로 지정하거나, 평소 작업이면 AI_ROLE 을 지우세요.`);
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

  const agentRole = AGENT_ROLES[input.agent_type];
  const roles = [...new Set([envRole, agentRole].filter(Boolean))];
  const flow = roles.length ? null : readFlow(projectDir);
  if (!roles.length && !flow) process.exit(0); // 평소 작업

  const who = agentRole ? `역할 에이전트(${input.agent_type})` : envRole ? `역할 세션(AI_ROLE=${envRole})` : `TDD 진행 중(${flow && flow.feature})`;
  let config;
  try {
    config = loadConfig(projectDir);
  } catch (e) {
    deny(`${who}인데 ${CONFIG_FILE} 을 읽을 수 없습니다: ${e.message}`);
  }
  if (!config) {
    deny(`${who}인데 ${CONFIG_FILE} 이 없어 테스트·구현을 구분할 수 없습니다. 평소 세션에서 /team-tdd:init-project 로 먼저 만드세요.`);
  }

  const { kind, profile } = classify(rel, config);
  if (roles.includes('implementer') && kind === 'test') {
    deny(`구현 역할은 테스트를 수정할 수 없습니다(${profile.name}: ${rel}). 테스트가 틀렸다면 이유를 보고하고 멈추세요.`);
  }
  if (roles.includes('test-writer') && kind === 'main') {
    deny(`테스트 역할은 구현 코드를 수정할 수 없습니다(${profile.name}: ${rel}). 스텁이 부족하면 보고하고 멈추세요.`);
  }
  if (flow && (kind === 'test' || kind === 'main')) {
    deny(
      `TDD 진행 중(기능 ${flow.feature})에는 테스트·구현 파일을 직접 고칠 수 없습니다(${profile.name}: ${rel}). ` +
        `테스트는 team-tdd:test-writer, 구현은 team-tdd:implementer 에이전트에게 맡기세요. ` +
        `진행을 끝냈거나 그만둘 때는 사용자 확인 후 tdd-flow end.`,
    );
  }
  process.exit(0);
});
