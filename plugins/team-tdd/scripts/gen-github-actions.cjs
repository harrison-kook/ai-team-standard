#!/usr/bin/env node
// tdd.config.json 의 프로필로 GitHub Actions 워크플로(.github/workflows/team-tdd.yml)를 만든다. (스텁: 아직 비어 있다)
// 사용법: node gen-github-actions.cjs [--config tdd.config.json] [--default-branch main] > .github/workflows/team-tdd.yml
'use strict';

const WORKFLOW_FILE = '.github/workflows/team-tdd.yml';

/** 워크플로 객체(스텁) */
function build(config, opts = {}) {
  return {};
}

/** 워크플로 YAML 문자열(스텁) */
function generate(config, opts = {}) {
  return '';
}

/** 생성기가 내는 경고(스텁) */
function warnings(config) {
  return [];
}

module.exports = { build, generate, warnings, WORKFLOW_FILE };
