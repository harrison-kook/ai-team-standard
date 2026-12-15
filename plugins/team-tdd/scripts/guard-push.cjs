#!/usr/bin/env node
// PreToolUse(Bash·PowerShell) hook:
// 1) 기본 브랜치로 가는 push(`git push origin main`, `HEAD:main`, `refs/heads/main`, 기본 브랜치에서 대상 없는 push,
//    기본 브랜치가 로컬에 있을 때 `--all`·`--branches`, 늘 `--mirror`)를 막는다. 대상의 앞뒤 따옴표("main")는 벗겨 본다.
//    기본 브랜치 이름은 tdd.config.json 의 defaultBranch → CLAUDE.md 의 "기본 브랜치" 줄 → main·master.
// 2) 대상 브랜치 없이 `git push`를 하는데 현재 브랜치의 upstream 이 다른 이름의 브랜치(예: origin/main)이면 막는다.
// 브랜치를 origin/<기본 브랜치>에서 --no-track 없이 만들면 upstream 이 기본 브랜치가 되어, 그냥 `git push`가 기본 브랜치로 갈 수 있다.
// 종료 코드 2 = 차단(stderr 가 Claude 에게 전달된다). 그 밖의 경우는 아무것도 하지 않는다.
// 한계: `git -C <폴더> push`의 폴더는 따로 보지 않고 hook 입력의 cwd 로 판단한다.
'use strict';
const { barePush, upstreamMismatch, upstreamHelp, defaultBranchPush, defaultBranches, defaultBranchHelp } = require('./lib/git-checks.cjs');
const { execFileSync } = require('child_process');

function currentBranch(cwd) {
  try {
    return execFileSync('git', ['symbolic-ref', '-q', '--short', 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    return '';
  }
}

function localBranches(cwd) {
  try {
    return execFileSync('git', ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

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
  if (typeof command !== 'string' || !/\bpush\b/.test(command)) process.exit(0);
  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const toDefault = defaultBranchPush(command, { current: currentBranch(cwd), defaults: defaultBranches(cwd), local: localBranches(cwd) });
  if (toDefault) {
    process.stderr.write(`push 를 막았습니다. ${defaultBranchHelp(toDefault)}\n`);
    process.exit(2);
  }
  if (!barePush(command)) process.exit(0);
  const mismatch = upstreamMismatch(cwd);
  if (!mismatch) process.exit(0);
  process.stderr.write(`push 를 막았습니다. ${upstreamHelp(mismatch)}\n`);
  process.exit(2);
});
