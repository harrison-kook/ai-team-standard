#!/usr/bin/env node
// 테스트 격리 검사: 구현 커밋이 테스트를 바꾸지 않았는지, 구현 전 테스트가 Red(실패)였는지 확인한다.
// 언어와 무관하다. 무엇이 테스트·구현인지, Red 를 어떻게 확인하는지는 프로젝트 루트의 tdd.config.json 이 정한다.
//
// 사용법: node tools/tdd/check-test-isolation.cjs origin/<기본 브랜치> [--profile <이름>]
//   - 작업 변경은 먼저 커밋한다(Red 확인 때 커밋을 checkout 한다).
//   - 종료 코드: 0 통과, 1 규칙 위반, 2 실행 불가(설정 없음·사용법 오류·커밋 안 한 변경)
'use strict';
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { loadConfig, classify, redTargets, expandTemplate, CONFIG_FILE } = require('./lib/tdd-config.cjs');

const TEST_RE = /^test(\([^)]*\))?:/;
const STUB_RE = /^chore(\([^)]*\))?:/;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const lines = (s) => s.split(/\r?\n/).filter(Boolean);

/** 프로필 명령은 POSIX 셸로 돌린다. Windows 에서는 Git for Windows 의 bash 를 찾아 쓴다(PATH 의 bash 는 WSL 일 수 있다). */
function shell() {
  if (process.platform !== 'win32') return { file: '/bin/sh', args: ['-c'] };
  try {
    const execPath = git('--exec-path'); // 예: C:/Program Files/Git/mingw64/libexec/git-core
    const bash = path.join(execPath, '..', '..', '..', 'bin', 'bash.exe');
    if (require('fs').existsSync(bash)) return { file: bash, args: ['-c'] };
  } catch (e) {
    /* 아래로 */
  }
  return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c'] };
}

function run(command, cwd) {
  const sh = shell();
  console.log(`$ ${command}`);
  const r = spawnSync(sh.file, [...sh.args, command], { cwd, stdio: 'inherit' });
  return r.status === null ? 1 : r.status;
}

function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--profile');
  const onlyProfile = pi >= 0 ? args[pi + 1] : undefined;
  if (pi >= 0) args.splice(pi, 2);
  const base = args[0];
  if (!base || (pi >= 0 && !onlyProfile)) {
    console.error('사용법: node check-test-isolation.cjs <기준 브랜치> [--profile <프로필 이름>]  (예: origin/<기본 브랜치>, CLAUDE.md 참고)');
    return 2;
  }
  const root = git('rev-parse', '--show-toplevel');
  let config;
  try {
    config = loadConfig(root);
  } catch (e) {
    console.error('ERROR: ' + e.message);
    return 2;
  }
  if (!config) {
    console.error(`ERROR: ${CONFIG_FILE} 이 없습니다. Claude Code 에서 /team-tdd:init-project 로 만드세요.`);
    return 2;
  }
  if (onlyProfile && !config.profiles.some((p) => p.name === onlyProfile)) {
    console.error(`ERROR: ${CONFIG_FILE} 에 "${onlyProfile}" 프로필이 없습니다 (있는 것: ${config.profiles.map((p) => p.name).join(', ')})`);
    return 2;
  }
  if (git('status', '--porcelain', '--untracked-files=no')) {
    console.error('ERROR: 커밋하지 않은 변경이 있습니다. 먼저 커밋한 뒤 실행하세요(Red 확인 때 checkout 합니다).');
    return 2;
  }

  let seenImpl = false;
  let redCommit = '';
  let status = 0;
  for (const sha of lines(git('rev-list', '--reverse', `${base}..HEAD`))) {
    const subject = git('log', '-1', '--format=%s', sha);
    const files = lines(git('diff-tree', '--no-commit-id', '--name-only', '-r', sha));
    const short = sha.slice(0, 8);
    if (TEST_RE.test(subject)) {
      if (seenImpl) console.log(`WARN: 구현 이후 테스트 변경 ${short} (${subject}) - 리뷰어 확인 필요`);
      else redCommit = sha;
      continue;
    }
    if (files.some((f) => classify(f, config).kind === 'test')) {
      console.log(`FAIL: ${short} (${subject}) 가 테스트 파일을 변경했습니다`);
      status = 1;
    }
    // 스텁(chore:)은 구현 코드를 건드려도 구현으로 세지 않는다
    if (!STUB_RE.test(subject) && files.some((f) => classify(f, config).kind === 'main')) seenImpl = true;
  }
  if (status !== 0) return status;

  // 구현 커밋이 없는 MR(테스트 정리·기존 기능 테스트 보강)은 Red 확인을 하지 않는다
  if (redCommit && !seenImpl) {
    console.log('OK: 구현 커밋이 없어 Red 확인을 생략합니다');
    redCommit = '';
  }

  if (redCommit) {
    const mergeBase = git('merge-base', base, redCommit);
    const changed = lines(git('diff', '--name-only', '--diff-filter=AM', mergeBase, redCommit));
    // --profile 이면 그 프로필만 Red 확인한다(CI 에서 언어별 이미지로 나눠 돌릴 때). 커밋 규칙 검사는 항상 전체.
    const targets = redTargets(changed, config).filter((t) => !onlyProfile || t.profile.name === onlyProfile);
    if (targets.length) {
      let original;
      try {
        original = git('symbolic-ref', '-q', '--short', 'HEAD');
      } catch (e) {
        original = git('rev-parse', 'HEAD'); // 분리된 HEAD(CI)
      }
      git('checkout', '-q', redCommit);
      try {
        for (const { profile, items } of targets) {
          const cwd = path.join(root, profile.dir || '.');
          if (profile.compile && run(profile.compile, cwd) !== 0) {
            console.log(`FAIL: [${profile.name}] 테스트 커밋이 컴파일되지 않습니다 (스텁 누락?)`);
            return 1;
          }
          if (run(expandTemplate(profile.red, items), cwd) === 0) {
            console.log(`FAIL: [${profile.name}] 새 테스트가 구현 전에도 모두 통과합니다 (의미 없는 테스트일 수 있음)`);
            return 1;
          }
          console.log(`OK: [${profile.name}] Red 확인 (${redCommit.slice(0, 8)}, 테스트 ${items.length}개)`);
        }
      } finally {
        git('checkout', '-q', original);
      }
    }
  }
  console.log('OK: 테스트 격리 검사 통과');
  return 0;
}

process.exitCode = main();
