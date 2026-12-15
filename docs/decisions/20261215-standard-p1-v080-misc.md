---
title: list-docs 제목의 # 유지, java-maven 은 mvnw 가 없으면 mvn 을 제안, CLAUDE.md 에 자동 머지 예약 칸
date: 2026-12-15
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

파일럿 2차 P1(v0.8.0) 7번과 보충(자동 머지 칸).

1. `list-docs.cjs`: 머리말의 `title`은 `#`을 주석으로 자르지 않는다(예: "주문 #12 취소 규칙"). 다른 항목은 템플릿의 `  # 설명` 주석을 지금처럼 뺀다. 따옴표로 감싼 값은 벗긴다.
2. `java-maven` 프리셋에서 저장소에 `mvnw`가 없으면 init-project 가 모든 명령을 `mvn`으로 바꿔 제안하고(한 프로필 안에서 섞지 않는다), CI 이미지에 `mvn`이 없으므로 `ciImage`를 `maven:3.9-eclipse-temurin-<자바 버전>`으로 넣는다. 프리셋 `notes`와 생성기(eGovFrame 은 이미 `mvn`) 안내는 그대로다.
3. CLAUDE.md "협업 규칙"에 `- 자동 머지 예약: …` 칸. 값은 "허용 안 함(기본)" 또는 "허용 — 사용자가 MR 생성을 요청하면 파이프라인 성공 조건으로 예약(`--auto-merge --sha`)". 생성기는 `autoMerge`(`off` 기본, `pipeline`)로 채우고 생성 화면에 선택지, init-project 는 묻고 채운다(갱신 모드에서 칸이 없으면 더할지 묻는다). 공통 규칙 3절과 `write-mr-description`은 이 칸을 가리키며, 칸이 없거나 "허용 안 함"이면 예약하지 않는다.

내가 정한 값(다르게 정하면 바꾼다):

- 자동 머지 선택지는 둘뿐이다(조건 없는 즉시 머지는 표준에 두지 않는다).

## 이유

규칙(CLAUDE.md 가 허용할 때만)에 대응하는 칸이 없어 운영이 어긋났다. 제목 잘림·wrapper 없는 Maven 은 파일럿에서 바로 막힌 것들이다.

## 영향

- `list-docs.cjs`는 `tools/tdd` 복사본이라 init-project 갱신 모드로 다시 받는다.
- 이미 만든 프로젝트의 CLAUDE.md 에는 칸이 없다. 그 상태에서는 자동 머지를 예약하지 않는다(지금과 같다). 허용하려면 줄을 직접 더하거나 init-project 갱신 모드로 더한다.

## 관련

`20261211-repo-auto-merge`, `20261215-standard-undecided-behavior-run-check`
