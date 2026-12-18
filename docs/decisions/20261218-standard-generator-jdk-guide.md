---
title: Gradle 툴체인 JDK 는 문서로 안내한다(foojay 넣지 않음, v0.9.3 B-5)
date: 2026-12-18
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

PM 결정(2026-12-18): 생성 골격에 foojay 툴체인 리졸버를 넣지 않고 문서로 안내한다.

- 생성 CLAUDE.md 기술 스택: Spring Boot(Gradle) "로컬 빌드에 JDK <java> 필요(Gradle 툴체인: 그 버전 JDK 가 PC 에 있어야 빌드된다. 확인 `java -version`, `project-docs/guide/team-setup.md`)", eGovFrame(Maven) "로컬 빌드에 JDK <java> 이상 필요(Maven `java.version`)".
- `templates/project-docs/guide/team-setup.md` 1절에 "JDK 확인 (Java 백엔드가 있는 프로젝트)" — `java -version`, 툴체인 오류 문구("No locally installed toolchains match"), CI 는 상관없음.
- 생성 notes(Gradle): 같은 안내.
- foojay(`org.gradle.toolchains.foojay-resolver-convention`)는 백로그.

## 이유

foojay 는 빌드가 외부 API·JDK 배포처에 닿아야 해서 사내망·프록시에서 막히면 원인 찾기가 더 어렵고, 생성 골격의 새 의존성을 최소로 둔다. 파일럿: Java 25 를 골랐는데 PC 에 JDK 21 만 있어 로컬 빌드가 툴체인 오류로 실패했다(CI 는 `eclipse-temurin:<java>-jdk`라 영향 없음).

## 영향

`scripts/new-project/generate.cjs`(`stackLines`, notes), `templates/project-docs/guide/team-setup.md`. 다른 JDK 만 있는 PC 는 여전히 그 JDK 를 설치해야 한다.

## 관련

`20261218-standard-generator-db-apidoc`
