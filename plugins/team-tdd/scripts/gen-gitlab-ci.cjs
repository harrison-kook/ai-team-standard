#!/usr/bin/env node
// 스텁: tdd.config.json 으로 .gitlab-ci.yml 생성
'use strict';
function generate() {
  throw new Error('구현 전');
}
module.exports = { generate };
if (require.main === module) process.exit(99);
