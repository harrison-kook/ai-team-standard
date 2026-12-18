#!/usr/bin/env node
// GitHub Actions 의 changes job 이 쓴다: 기준...HEAD 에서 바뀐 파일로 프로필마다 빌드·테스트를 돌릴지 정해 $GITHUB_OUTPUT 에 쓴다. (스텁)
// 사용법: TDD_CHANGE_PATHS='{"<프로필>":["<glob>",...]}' node tools/tdd/changed-profiles.cjs origin/<기준 브랜치>
'use strict';

/** 바뀐 파일 목록과 프로필별 glob 으로 { 프로필: true|false } (스텁) */
function matchProfiles(files, pathsMap) {
  return {};
}

module.exports = { matchProfiles };

if (require.main === module) process.exitCode = 0;
