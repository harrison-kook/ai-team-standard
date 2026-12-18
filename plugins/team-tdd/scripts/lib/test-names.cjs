// 테스트 소스에서 테스트 이름을 정적으로 뽑는다(JUnit·Vitest/Jest/Jasmine·pytest·xUnit/NUnit/MSTest·Flutter·node --test).
'use strict';

/** 파일 확장자로 언어를 골라 테스트 목록을 돌려준다(스텁). */
function extractTests(source, file) {
  return [];
}

/** 테스트 이름의 낱말로 구분(정상·오류·경계·권한)을 추정한다(스텁). */
function guessKind(name) {
  return '정상';
}

module.exports = { extractTests, guessKind };
