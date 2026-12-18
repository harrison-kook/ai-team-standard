---
title: 생성기 골격 v0.9.2 — gradlew 실행 비트, group 계산, 영역 규칙 예시 paths, 범위(0.9.3 으로 미룬 것)
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

오너 결정(2026-12-18): v0.9.2 는 빠른 수정만 한다. A-4(DB·API 문서 골격), B-8(env.md·테스트 스키마 칸), B-5(JDK 안내)는 v0.9.3.

1. **gradlew 실행 비트(A-2)**: 첫 커밋 때 `git add` 뒤 gradle wrapper 후처리 폴더의 `gradlew`에 `git update-index --chmod=+x`를 한다(모든 OS). git 을 끄고 만들면 커밋할 때 줄 명령을 결과 단계로 알린다.
2. **group 계산(B-6)**: Gradle `group`·Maven `groupId`는 기본 패키지의 마지막 칸이 프로젝트 이름에서 만든 칸(영숫자만)과 같을 때만 그 칸을 빼고, 아니면 기본 패키지 전체다. 예: `com.example.orderportal`(기본값) → `com.example`, `kr.co.acme` → `kr.co.acme`, `com.example.order`(프로젝트 order-portal) → `com.example.order`.
3. **영역 규칙 예시 paths(B-7)**: `.claude/rules/_example.md`의 `paths:`를 프로필 글롭에서 와일드카드 앞 폴더(프로필 폴더보다 깊은 것)마다 `<폴더>/**/order/**`로 만든다(예: `backend/src/main/**/order/**`, `frontend/web/src/**/order/**`, FastAPI `backend/app/**/order/**`). 그런 폴더가 없는 프로필은 `<프로필 폴더>/**/order/**`. init-project 는 같은 기준으로 고치라고 안내한다.

## 이유

파일럿: Windows 에서 만든 `gradlew`가 `100644`로 커밋돼 Linux CI 에서 실행되지 않았고(chmod 는 Windows 에서 git 에 반영되지 않는다), `kr.co.<이름>` 패키지에서 group 이 `kr.co`가 됐으며, 규칙 예시 paths 가 단일 저장소 기준(`src/main/...`)이라 `backend/` 아래 코드에 읽히지 않았다.

## 영향

- `scripts/new-project/write.cjs`(`markExecutable`), `skeletons.cjs`(`groupOf`), `generate.cjs`(`rulesExample`), `skills/init-project/SKILL.md`.
- 기본 패키지를 직접 준 기존 생성 결과와 group 이 달라질 수 있다(새로 만드는 프로젝트만 해당).
- 확인(2026-12-18): Windows 에서 만든 표본의 `git ls-files -s backend/gradlew` = `100755`, `git archive` 를 Linux 컨테이너에 풀면 실행 가능.

## 관련

`20261218-standard-generator-package-lock`, `20261218-standard-generator-marketplace-url`
