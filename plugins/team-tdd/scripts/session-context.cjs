#!/usr/bin/env node
// SessionStart hook: 팀 공통 규칙(rules/core.md)을 세션 맥락에 넣는다(표준 출력이 맥락이 된다).
// 플러그인은 CLAUDE.md 를 배포할 수 없어서, 공통 규칙은 이 hook 으로 넣고 프로젝트 CLAUDE.md 에는 프로젝트 전용 내용만 둔다.
'use strict';
const fs = require('fs');
const path = require('path');
const { CONFIG_FILE, platformOf } = require('./lib/tdd-config.cjs');
const { readFlow } = require('./lib/tdd-flow.cjs');
const { missingIdentity, upstreamMismatch, identityHelp, upstreamHelp } = require('./lib/git-checks.cjs');

const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const role = process.env.AI_ROLE;
const out = [];

out.push(fs.readFileSync(path.join(__dirname, '..', 'rules', 'core.md'), 'utf8').trim());

if (!fs.existsSync(path.join(projectDir, CONFIG_FILE))) {
  out.push(
    `\n## 이 프로젝트는 아직 초기화되지 않았다\n${CONFIG_FILE} 이 없다. 기능 개발을 시작하기 전에 사용자에게 알리고 \`/team-tdd:init-project\` 스킬로 초기화한다(언어·테스트 경로·명령, CLAUDE.md, project-docs, CI).`,
  );
}

// 저장소 플랫폼: GitHub 면 어떤 도구(gh)·용어(PR)를 쓸지 바로 알게 한 줄 넣는다. 설정을 못 읽어도 세션 시작은 막지 않는다
try {
  const raw = JSON.parse(fs.readFileSync(path.join(projectDir, CONFIG_FILE), 'utf8'));
  if (platformOf(raw) === 'github') out.push('\n## 이 저장소: GitHub(PR, gh)\n규칙·스킬의 "MR"은 GitHub pull request 다. 저장소 도구는 \`glab\` 대신 \`gh\`, CI 는 GitHub Actions(\`.github/workflows/team-tdd.yml\`)다(\`write-mr-description\` GitHub 갈래).');
} catch (e) {
  // 설정 없음·깨짐: 위 초기화 안내나 다른 도구가 알린다
}

const flow = readFlow(projectDir);
if (flow) {
  out.push(
    `\n## TDD 진행 중: ${flow.feature} (브랜치 ${flow.branch})\n이 기능은 역할 에이전트로 진행 중이다. 테스트는 \`team-tdd:test-writer\`, 구현은 \`team-tdd:implementer\` 에이전트만 고친다(hook 이 막는다). \`new-feature\` 스킬의 다음 단계로 이어 하고, 끝나면 사용자 확인 후 진행 표시를 지운다(\`tdd-flow end\`).`,
  );
}

// git 점검: 작성자 누락(커밋이 막힌다), upstream 이 다른 이름(대상 없는 push 가 엉뚱한 브랜치로 간다)
const warnings = [];
const missing = missingIdentity(projectDir);
if (missing.length) warnings.push(`- ${identityHelp(missing)} 사용자에게 알리고, 설정 전에는 커밋을 시도하지 않는다.`);
const mismatch = upstreamMismatch(projectDir);
if (mismatch) warnings.push(`- ${upstreamHelp(mismatch)} 사용자에게 알린다.`);
if (warnings.length) out.push('\n## git 설정 확인 필요\n' + warnings.join('\n'));

if (role === 'test-writer') {
  out.push('\n## 역할 세션: AI_ROLE=test-writer\n이 세션은 테스트만 쓴다. 구현 코드는 수정할 수 없다(hook 이 막는다). `write-spec-tests` 스킬을 따른다.');
} else if (role === 'implementer') {
  out.push('\n## 역할 세션: AI_ROLE=implementer\n이 세션은 구현만 한다. 테스트 파일은 수정할 수 없다(hook 이 막는다). `implement-to-tests` 스킬을 따른다.');
}

process.stdout.write(out.join('\n') + '\n');
