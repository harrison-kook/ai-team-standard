// 시험 문서(project-docs/qa/<YYYYMMDD>-<기능ID>.md) 읽기·검사·집계. 형식은 templates/project-docs/qa/_template.md(qa-v1).
'use strict';

const TEMPLATE_VERSION = 'qa-v1';

/** 마크다운 한 파일을 읽는다(스텁). */
function parseQaDoc(text, file) {
  return { file, meta: {}, env: [], cases: [], results: [], defects: [], reviews: [], screens: [], errors: [], warnings: [] };
}

/** 폴더의 시험 문서를 모두 읽는다(스텁). */
function loadQaDocs(dir) {
  return { docs: [], errors: [], warnings: [] };
}

/** 여러 문서를 모아 절차서·결과서용으로 집계한다(스텁). */
function aggregate(docs, opts = {}) {
  return { cases: [], results: [], defects: [], summary: {}, byFeature: [], errors: [] };
}

/** 표 셀에 쓸 값(줄바꿈 → <br>, | → \|) (스텁) */
function escapeCell(s) {
  return String(s);
}

/** 브랜치 이름에서 기능ID 를 뽑는다(스텁). */
function featureOfBranch(branch) {
  return null;
}

module.exports = { TEMPLATE_VERSION, parseQaDoc, loadQaDocs, aggregate, escapeCell, featureOfBranch };
