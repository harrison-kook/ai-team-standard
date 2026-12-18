// 표준 모듈만으로 xlsx(zip + SpreadsheetML)를 만든다. 서식: 굵게·테두리·채우기·열 너비·머리글 고정·병합·줄바꿈·백분율·인쇄 설정.
'use strict';

/** CRC-32(IEEE) (스텁) */
function crc32(buf) {
  return 0;
}

/** [{ name, data: Buffer }] → zip Buffer (스텁) */
function zip(entries) {
  return Buffer.alloc(0);
}

/** 0 → A, 25 → Z, 26 → AA (스텁) */
function colName(i) {
  return '';
}

/** 통합 문서 정의 → { buffer, warnings } (스텁) */
function buildXlsx(book) {
  return { buffer: Buffer.alloc(0), warnings: [] };
}

module.exports = { crc32, zip, colName, buildXlsx };
