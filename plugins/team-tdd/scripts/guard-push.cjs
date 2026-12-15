#!/usr/bin/env node
// PreToolUse(Bash·PowerShell) hook: 대상 브랜치 없이 `git push`를 하는데 현재 브랜치의 upstream 이 다른 이름의 브랜치(예: origin/main)이면 막는다.
// 브랜치를 origin/<기본 브랜치>에서 --no-track 없이 만들면 upstream 이 기본 브랜치가 되어, 그냥 `git push`가 기본 브랜치로 갈 수 있다.
// 종료 코드 2 = 차단(stderr 가 Claude 에게 전달된다). 그 밖의 경우는 아무것도 하지 않는다.
// 한계: `git -C <폴더> push`의 폴더는 따로 보지 않고 hook 입력의 cwd 로 판단한다.
'use strict';
const { barePush, upstreamMismatch, upstreamHelp } = require('./lib/git-checks.cjs');

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw || '{}');
  } catch (e) {
    process.exit(0);
  }
  const command = (input.tool_input || {}).command;
  if (typeof command !== 'string' || !barePush(command)) process.exit(0);
  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const mismatch = upstreamMismatch(cwd);
  if (!mismatch) process.exit(0);
  process.stderr.write(`push 를 막았습니다. ${upstreamHelp(mismatch)}\n`);
  process.exit(2);
});
