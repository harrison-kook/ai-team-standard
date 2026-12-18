---
title: 미결 추천(이유) 칸과 new-feature 안내(기준 문서 없음, 결정이 스텁 계약을 바꿀 때 순서, 역할 에이전트 동안 메인 커밋 금지)
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

PM 확정(2026-12-18, v0.9.2 B-9·B-10).

1. 미결 템플릿(`open-issues/_template.md`)에 `## 추천` 절: 추천하는 선택지와 이유, 근거가 없으면 "없음 — <이유>". 추천은 결정이 아니다. write-spec-tests·record-decision 이 미결을 쓸 때 선택지와 추천(이유)을 채운다.
2. new-feature 1단계: 기준 문서(기능구성도 등)가 `project-docs/specs/`에 없거나 기능ID 를 찾지 못하면 멈추고 묻는다. 명세 없이 스텁·테스트를 만들지 않는다. 문서 없이 진행하라고 하면 기능 범위를 결정으로 먼저 남긴다.
3. 결정이 스텁 계약(시그니처·오류 코드·문구 상수)을 바꾸면 순서는 `docs:`(결정) → `chore:`(스텁) → `test:`.
4. 역할 에이전트가 일하는 동안(부른 뒤 보고까지) 메인 세션은 커밋하지 않는다. 메인이 남길 결정·미결은 보고 뒤에 커밋한다.

## 이유

파일럿에서 미결마다 PM 이 추천을 따로 물었고, 결정·스텁·테스트 커밋 순서를 사람이 맞췄으며, 메인 세션 커밋이 에이전트 커밋 사이에 섞일 위험이 있었다.

## 영향

`templates/project-docs/open-issues/_template.md`, `skills/write-spec-tests`, `skills/record-decision`, `skills/new-feature`. 이미 적용한 프로젝트는 init-project 갱신 모드로 미결 템플릿을 받는다.

## 관련

`20261218-standard-qa-docs`
