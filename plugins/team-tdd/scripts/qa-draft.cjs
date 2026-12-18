#!/usr/bin/env node
// 시험 문서 초안: 기준 브랜치 대비 새로 더한 테스트의 이름으로 project-docs/qa/<YYYYMMDD>-<기능ID>.md 의 시험 케이스·결과 표를 채운다.
// 사용법: node tools/tdd/qa-draft.cjs origin/<기본 브랜치> [--feature <기능ID>] [--append] [--date YYYY-MM-DD]
'use strict';

/** 초안을 만든다(스텁). */
function draft(opts) {
  return { file: null, content: '', added: [], skipped: 0, appendRows: '' };
}

module.exports = { draft };

if (require.main === module) {
  console.error('사용법: node tools/tdd/qa-draft.cjs origin/<기본 브랜치> [--feature <기능ID>] [--append] [--date YYYY-MM-DD]');
  process.exit(2);
}
