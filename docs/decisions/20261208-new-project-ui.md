---
title: 새 프로젝트 생성 화면(로컬)을 둔다 — 표준 파일 + 언어별 최소 골격
date: 2026-12-08
area: standard
ids: []
status: 확정
replaces: []
resolves: []
---

## 결정

사용자가 정한 것(2026-12-07):

1. start.spring.io 처럼 항목을 고르면 프로젝트를 만들어 주는 화면을 둔다. **내 PC 에서 실행하는 로컬 화면**이다(서버 호스팅 없음).
2. 만드는 것은 **표준 파일 + 언어별 최소 골격**(빌드 파일, 헬스 체크 수준의 코드, 통과하는 테스트 하나)이다.
3. 고르는 항목: DB 종류, 기준 문서 목록, 백엔드·프런트엔드 언어와 버전, 프로젝트 이름·개요, 프런트 앱 여러 개, 브랜치 규칙, 식별자 규칙, 기본 브랜치.
4. (2026-12-08) Java Maven 백엔드는 **eGovFrame**(전자정부 표준프레임워크)으로 정의한다. Spring Boot 는 3.x 도 고를 수 있게 한다.
5. (2026-12-08) 기본 브랜치는 `main`·`master` 중에서 고르거나 직접 입력한다. 생성 문서(MR 템플릿, guide/tdd.md, guide/team-setup.md, CLAUDE.md)의 격리 검사 명령은 고른 브랜치로 채우고, 플러그인 공통 규칙에는 `origin/main`을 고정하지 않는다(`origin/<기본 브랜치>`). CI 는 원래 GitLab 변수(`$CI_DEFAULT_BRANCH`, MR 대상 브랜치)를 써서 영향이 없다.
6. (2026-12-08) 브랜치 이름 규칙은 기능ID 기준 `feature/<기능ID>-<계정>-<YYMMDD>`로 정하고, 기능ID 를 2레벨만(`AN1`) 쓸지 2레벨-3레벨(`AN1-1`)까지 쓸지만 고르게 한다. 그래서 기능ID 의 기준인 **기능구성도는 필수 기준 문서**다.

내가 정한 값(브랜치 규칙):

- 레벨 기본값은 2레벨-3레벨(사내 프로젝트에서 쓰던 방식). 버그는 접두어만 `fix/`, 문서·설정은 `docs/`·`chore/` + 짧은 영문(이전과 같음). 계정은 GitLab 계정.
- 화면에서 기능구성도는 기준 문서 목록의 고정 항목(뺄 수 없음, 이름 필수, 순서는 ↑↓로 바꿈)이고 CLAUDE.md 에 "(기능ID 기준)"으로 표시된다. 화면ID 등 다른 식별자 규칙은 선택 입력으로 덧붙인다.
- 브랜치 규칙 자유 입력은 없앴다. 다른 형식이 필요하면 만든 뒤 CLAUDE.md 를 고치고 결정으로 남긴다.

내가 정한 값(eGovFrame):

- 버전은 이 PC 에서 확인한 eGovFrame 5.0.0 만 둔다(부모 POM `org.egovframe.boot:egovframe-boot-starter-parent` → Spring Boot 3.5.6, Java 17 기본). Spring Boot 버전은 eGovFrame 버전이 정하므로 따로 고르지 않는다.
- 기본 패키지는 eGovFrame 관례대로 `egovframework.<프로젝트 이름>`. 실행환경은 공통기반(`egovframe-rte-fdl-cmmn`)·화면처리(`egovframe-rte-ptl-mvc`)만 넣는다. DB 접근(`psl-dataaccess`)은 DB 설정이 필요해 넣지 않는다.
- Spring Boot 3.x 는 3.5.16(3.x 최신)을 둔다. Gradle 은 4.x 와 같은 9.9.2 로 빌드됨을 확인했다.

내가 정한 값(다르게 정하면 바꾼다):

- 실행: `new-project` 스킬이 `scripts/new-project/server.cjs`를 띄운다. 127.0.0.1 에서만 열고, 실행마다 만든 토큰이 있어야 화면·API 를 쓴다. Host 헤더가 다르면 거절한다(DNS 리바인딩 방지). 외부 CDN 을 쓰지 않는다.
- 선택지: 백엔드 Spring Boot 4.2.0·3.5.16(Gradle 9.9.2, Java 21·25·17), eGovFrame 5.0.0(Maven, Java 17·21), ASP.NET Core(.NET 8·9·10), FastAPI(Python 3.12·3.13). 프런트 React(18.3.1·19), Vue 3.5, Angular(공식 생성기 `ng new` 안내 README 만), Flutter. Node 26·24·22. DB 는 이름만 기록한다(드라이버·접속 설정은 만들지 않는다).
- 이미 있는 폴더가 비어 있지 않으면 덮어쓰지 않는다. git 저장소와 첫 커밋(`chore: team-tdd 표준으로 프로젝트 생성`)까지 하고 push 는 하지 않는다. 전역 git 사용자 설정이 없는 PC 를 위해 작성자는 화면에서 받아 그 커밋에만 쓴다.
- 선택 사항 "만든 뒤 테스트"는 npm install 과 각 프로필 테스트를 돌린 뒤 커밋한다(package-lock 포함).
- 이 프로젝트를 만든 선택은 새 프로젝트의 `project-docs/decisions/<날짜>-dev-process-team-tdd.md`로 남는다.

## 이유

새 프로젝트마다 표준 파일과 빌드 골격을 손으로 맞추면 첫 커밋부터 규칙이 어긋난다. 고른 값을 결정 기록과 CLAUDE.md 에 바로 넣어 팀원과 AI 가 같은 출발점을 읽게 한다.

## 영향

- 확인: 테스트 85개 통과. 실제 생성 후 빌드·테스트 통과 — Spring Boot 4.2.0·3.5.16 Gradle(`./gradlew test`, wrapper 자동 생성), eGovFrame 5.0.0 Maven(`mvn -q test`, 이 PC 의 Maven 캐시에 eGovFrame 라이브러리가 이미 있던 상태), React·Vue(`npm install && npm test`). 생성 저장소는 첫 커밋 후 작업 트리가 깨끗했다.
- **확인하지 못한 것**: ASP.NET Core, FastAPI, Flutter 골격(이 PC 에 dotnet·python·flutter 가 없음), Angular 생성 명령. 화면에 "(골격 미검증)"으로 표시하고 생성 결과의 참고 문구로 알린다.
- 플러그인 버전 0.2.0.

## 관련

`20261207-standard-plugin`
