#!/usr/bin/env node
// 시험 문서(project-docs/qa/*.md)를 모아 제출용 엑셀 두 파일(시험 절차서·시험 결과서)을 만든다. --check 는 형식 검사만.
// 사용법: node tools/tdd/qa-export.cjs [--version 1.0] [--out local/qa-export] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--features OR1,OR2]
//         [--project-name …] [--author …] [--reviewer …] [--doc-number …] [--date YYYY-MM-DD] [--check]
'use strict';

/** 집계 결과와 표지 정보로 두 통합 문서 정의를 만든다(스텁). */
function buildWorkbooks(agg, cover) {
  return { procedure: { sheets: [] }, result: { sheets: [] } };
}

/** 읽기·검사·엑셀 쓰기(스텁). */
function exportQa(opts) {
  return { errors: [], warnings: [], files: [] };
}

module.exports = { buildWorkbooks, exportQa };

if (require.main === module) {
  console.error('사용법: node tools/tdd/qa-export.cjs [--version <버전>] [--out <폴더>] [--check]');
  process.exit(2);
}
